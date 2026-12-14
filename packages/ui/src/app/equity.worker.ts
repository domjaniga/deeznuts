import { createEquityHandler, type WorkerIn, type WorkerOut } from '@felt/core';

// Runs inside the Web Worker: all the maths happens here so the page never freezes.
const scope = self as unknown as {
  postMessage(m: WorkerOut): void;
  onmessage: ((e: MessageEvent<WorkerIn>) => void) | null;
};
const handler = createEquityHandler((m) => scope.postMessage(m));
scope.onmessage = (e) => handler.receive(e.data);
