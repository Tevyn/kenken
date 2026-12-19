/**
 * Puzzle generation off the main thread.
 *
 * A 9x9 expert takes a few hundred milliseconds of solid CPU on a desktop, and
 * several times that on a budget phone. On the main thread that freezes the
 * "Generating…" state mid-paint; here the page keeps animating and stays
 * responsive while the generator works.
 *
 * Protocol: the page posts `{ id, options }`; the worker answers with the same
 * `id` and either the puzzle or the error message. `id` lets the page discard
 * an answer to a request it has since replaced.
 */

import { generatePuzzle } from './generator';
import type { GenerateOptions, Puzzle } from './types';

export interface GenerateRequest {
  id: number;
  options: GenerateOptions;
}

export type GenerateResponse =
  { id: number; ok: true; puzzle: Puzzle } | { id: number; ok: false; message: string };

self.onmessage = (event: MessageEvent<GenerateRequest>) => {
  const { id, options } = event.data;
  let response: GenerateResponse;
  try {
    response = { id, ok: true, puzzle: generatePuzzle(options) };
  } catch (err) {
    response = {
      id,
      ok: false,
      message: err instanceof Error ? err.message : 'Failed to generate puzzle.',
    };
  }
  self.postMessage(response);
};
