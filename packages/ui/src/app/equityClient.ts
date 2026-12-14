import { createEquityClient, createInlineWorker, type WorkerLike } from '@felt/core';

/** One client for the page: a real Web Worker when the browser has one, otherwise the same code in-thread. */
export const equityClient = createEquityClient((): WorkerLike => {
  if (typeof Worker === 'undefined') return createInlineWorker();
  return new Worker(new URL('./equity.worker.ts', import.meta.url), {
    type: 'module',
  }) as unknown as WorkerLike;
});
