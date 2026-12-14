import type { Card } from './cards';
import { equitySteps, type EquityResult } from './equity';
import type { Combo } from './ranges';
import { mulberry32 } from '../study/random';

/** What the page sends to the worker. A seed makes a Monte Carlo run repeatable. */
export type WorkerIn =
  | {
      type: 'run';
      id: number;
      hero: Combo[];
      villain: Combo[];
      board: Card[];
      samples?: number;
      maxExact?: number;
      seed?: number;
    }
  | { type: 'cancel'; id: number };

/** What the worker sends back. Progress is 0 to 1 and only ever goes up. */
export type WorkerOut =
  | { type: 'progress'; id: number; fraction: number }
  | { type: 'result'; id: number; result: EquityResult }
  | { type: 'error'; id: number; message: string };

const pause = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

/**
 * The worker's brain, kept free of worker globals so it can be tested in one thread: give it a way
 * to post messages and feed it what arrives. It pauses between slices of work so a cancel message
 * can get in; after a cancel nothing more is posted for that job.
 */
export function createEquityHandler(post: (m: WorkerOut) => void): {
  receive(m: WorkerIn): void;
} {
  const cancelled = new Set<number>();
  async function run(m: Extract<WorkerIn, { type: 'run' }>): Promise<void> {
    try {
      const steps = equitySteps(m.hero, m.villain, m.board, {
        ...(m.seed !== undefined ? { rng: mulberry32(m.seed) } : {}),
        ...(m.samples !== undefined ? { samples: m.samples } : {}),
        ...(m.maxExact !== undefined ? { maxExact: m.maxExact } : {}),
      });
      let last = 0;
      for (;;) {
        const next = steps.next();
        if (cancelled.has(m.id)) return;
        if (next.done) {
          if (last < 1) post({ type: 'progress', id: m.id, fraction: 1 });
          post({ type: 'result', id: m.id, result: next.value });
          return;
        }
        if (next.value > last && next.value < 1) {
          last = next.value;
          post({ type: 'progress', id: m.id, fraction: last });
        }
        await pause();
        if (cancelled.has(m.id)) return;
      }
    } catch (e) {
      if (!cancelled.has(m.id))
        post({ type: 'error', id: m.id, message: e instanceof Error ? e.message : String(e) });
    } finally {
      cancelled.delete(m.id);
    }
  }
  return {
    receive(m) {
      if (m.type === 'cancel') cancelled.add(m.id);
      else void run(m);
    },
  };
}
