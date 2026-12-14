import type { EquityResult } from './equity';
import { createEquityHandler, type WorkerIn, type WorkerOut } from './worker';

/** The part of a Web Worker the client needs, so tests can supply their own. */
export interface WorkerLike {
  postMessage(m: WorkerIn): void;
  terminate(): void;
  onmessage: ((e: { data: WorkerOut }) => void) | null;
}

export class CancelledError extends Error {
  constructor() {
    super('Cancelled');
    this.name = 'CancelledError';
  }
}

export type EquityRequest = Omit<Extract<WorkerIn, { type: 'run' }>, 'type' | 'id'>;

export interface EquityJob {
  promise: Promise<EquityResult>;
  /** Stops the work now. The promise rejects with CancelledError and no result or progress follows. */
  cancel(): void;
}

/**
 * Runs equity jobs in a worker, one worker per job. Cancelling terminates the worker, so it stops
 * at once however long the current slice would have taken.
 */
export function createEquityClient(spawn: () => WorkerLike): {
  run(req: EquityRequest, onProgress?: (fraction: number) => void): EquityJob;
} {
  let nextId = 1;
  return {
    run(req, onProgress) {
      const id = nextId++;
      const worker = spawn();
      let settle: { resolve(r: EquityResult): void; reject(e: Error): void };
      const promise = new Promise<EquityResult>((resolve, reject) => {
        settle = { resolve, reject };
      });
      let done = false;
      const finish = (): void => {
        done = true;
        worker.onmessage = null;
        worker.terminate();
      };
      worker.onmessage = ({ data }) => {
        if (done || data.id !== id) return;
        if (data.type === 'progress') onProgress?.(data.fraction);
        else if (data.type === 'result') {
          finish();
          settle.resolve(data.result);
        } else {
          finish();
          settle.reject(new Error(data.message));
        }
      };
      worker.postMessage({ type: 'run', id, ...req });
      return {
        promise,
        cancel() {
          if (done) return;
          finish();
          settle.reject(new CancelledError());
        },
      };
    },
  };
}

/**
 * A stand-in for a Web Worker that runs the same handler in the current thread, for places without
 * workers (tests, old browsers). It still works in slices, so the page stays responsive.
 */
export function createInlineWorker(): WorkerLike {
  let dead = false;
  const w: WorkerLike = {
    onmessage: null,
    postMessage(m) {
      setTimeout(() => {
        if (!dead) handler.receive(m);
      }, 0);
    },
    terminate() {
      dead = true;
    },
  };
  const handler = createEquityHandler((out) => {
    if (!dead) w.onmessage?.({ data: out });
  });
  return w;
}
