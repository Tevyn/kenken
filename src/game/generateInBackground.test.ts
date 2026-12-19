import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SAMPLE_PUZZLE } from '../fixtures/samplePuzzle';
import type { GenerateRequest, GenerateResponse } from '../engine/generate.worker';

/*
 * The wrapper keeps one worker for the life of the page, so every test loads a
 * fresh copy of the module (`vi.resetModules`) to start with no worker and no
 * memory of an earlier failure.
 */
const generatePuzzle = vi.hoisted(() => vi.fn());
vi.mock('../engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../engine')>();
  return { ...actual, generatePuzzle };
});

async function load() {
  vi.resetModules();
  return (await import('./generateInBackground')).generateInBackground;
}

interface FakeWorkerHandle {
  respond(response: GenerateResponse): void;
  fail(): void;
  terminated: boolean;
}

/** A stand-in Worker that answers each request the way `reply` says. */
function stubWorker(reply: (request: GenerateRequest, worker: FakeWorkerHandle) => void) {
  const created: FakeWorkerHandle[] = [];
  class FakeWorker implements FakeWorkerHandle {
    onmessage: ((event: MessageEvent<GenerateResponse>) => void) | null = null;
    onerror: ((event: { preventDefault(): void }) => void) | null = null;
    onmessageerror: (() => void) | null = null;
    terminated = false;
    constructor() {
      created.push(this);
    }
    postMessage(request: GenerateRequest) {
      queueMicrotask(() => reply(request, this));
    }
    respond(response: GenerateResponse) {
      this.onmessage?.({ data: response } as MessageEvent<GenerateResponse>);
    }
    fail() {
      this.onerror?.({ preventDefault() {} });
    }
    terminate() {
      this.terminated = true;
    }
  }
  vi.stubGlobal('Worker', FakeWorker);
  return created;
}

describe('generateInBackground', () => {
  beforeEach(() => {
    generatePuzzle.mockReset();
    generatePuzzle.mockReturnValue(SAMPLE_PUZZLE);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('generates on the main thread where there are no workers', async () => {
    vi.stubGlobal('Worker', undefined);
    const generate = await load();
    await expect(generate({ size: 4, difficulty: 'easy' })).resolves.toBe(SAMPLE_PUZZLE);
    expect(generatePuzzle).toHaveBeenCalledWith({ size: 4, difficulty: 'easy' });
  });

  it('reports a main-thread failure as a rejection', async () => {
    vi.stubGlobal('Worker', undefined);
    generatePuzzle.mockImplementation(() => {
      throw new Error('no luck');
    });
    const generate = await load();
    await expect(generate({ size: 4, difficulty: 'easy' })).rejects.toThrow('no luck');
  });

  it('hands the work to one worker and matches answers to requests', async () => {
    const workers = stubWorker((request, worker) =>
      worker.respond({
        id: request.id,
        ok: true,
        puzzle: { ...SAMPLE_PUZZLE, size: request.options.size },
      }),
    );
    const generate = await load();
    const [a, b] = await Promise.all([
      generate({ size: 5, difficulty: 'hard' }),
      generate({ size: 6, difficulty: 'hard' }),
    ]);
    expect(a.size).toBe(5);
    expect(b.size).toBe(6);
    expect(workers).toHaveLength(1);
    expect(generatePuzzle).not.toHaveBeenCalled();
  });

  it("passes the worker's error message through", async () => {
    stubWorker((request, worker) =>
      worker.respond({ id: request.id, ok: false, message: 'Could not generate a puzzle.' }),
    );
    const generate = await load();
    await expect(generate({ size: 4, difficulty: 'easy' })).rejects.toThrow(
      'Could not generate a puzzle.',
    );
  });

  it('falls back to the main thread for good when the worker cannot run', async () => {
    const workers = stubWorker((_request, worker) => worker.fail());
    const generate = await load();
    await expect(generate({ size: 4, difficulty: 'easy' })).resolves.toBe(SAMPLE_PUZZLE);
    expect(workers[0].terminated).toBe(true);

    // The next request skips the broken worker entirely.
    await expect(generate({ size: 4, difficulty: 'easy' })).resolves.toBe(SAMPLE_PUZZLE);
    expect(workers).toHaveLength(1);
    expect(generatePuzzle).toHaveBeenCalledTimes(2);
  });
});
