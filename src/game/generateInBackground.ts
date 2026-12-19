/**
 * Generate a puzzle without blocking the page.
 *
 * Uses one long-lived module worker (`engine/generate.worker.ts`) when the
 * platform has workers, and falls back to the old path, a `setTimeout(0)` and
 * then a synchronous `generatePuzzle`, when it does not (jsdom in the tests,
 * or a worker that failed to load). The fallback still lets the browser paint
 * the loading state before the work starts; it just can't keep painting.
 *
 * Every call resolves or rejects exactly once. The worker is created lazily on
 * the first call, so the cover screen never pays for it.
 */

import { generatePuzzle } from '../engine';
import type { GenerateOptions, Puzzle } from '../engine/types';
import type { GenerateRequest, GenerateResponse } from '../engine/generate.worker';

interface Pending {
  resolve: (puzzle: Puzzle) => void;
  reject: (error: Error) => void;
  options: GenerateOptions;
}

let worker: Worker | null = null;
/** Set once a worker has failed to start, so later calls go straight to the fallback. */
let workerBroken = false;
let nextId = 1;
const pending = new Map<number, Pending>();

function generateOnMainThread(options: GenerateOptions): Promise<Puzzle> {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      try {
        resolve(generatePuzzle(options));
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Failed to generate puzzle.'));
      }
    }, 0);
  });
}

/**
 * The worker could not run (a load or script error, not a generation failure,
 * which comes back as a message). Retire it and finish every outstanding
 * request on the main thread so no caller is left waiting.
 */
function abandonWorker(): void {
  workerBroken = true;
  worker?.terminate();
  worker = null;
  const stranded = [...pending.values()];
  pending.clear();
  for (const request of stranded) {
    generateOnMainThread(request.options).then(request.resolve, request.reject);
  }
}

function getWorker(): Worker | null {
  if (workerBroken || typeof Worker === 'undefined') return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('../engine/generate.worker.ts', import.meta.url), {
      type: 'module',
    });
  } catch {
    workerBroken = true;
    return null;
  }
  worker.onmessage = (event: MessageEvent<GenerateResponse>) => {
    const response = event.data;
    const request = pending.get(response.id);
    if (!request) return;
    pending.delete(response.id);
    if (response.ok) request.resolve(response.puzzle);
    else request.reject(new Error(response.message));
  };
  worker.onerror = (event) => {
    event.preventDefault();
    abandonWorker();
  };
  worker.onmessageerror = () => abandonWorker();
  return worker;
}

export function generateInBackground(options: GenerateOptions): Promise<Puzzle> {
  const target = getWorker();
  if (!target) return generateOnMainThread(options);
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, options });
    const request: GenerateRequest = { id, options };
    target.postMessage(request);
  });
}
