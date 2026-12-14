import { describe, expect, it } from 'vitest';
import { parseCard, type Card } from './cards';
import { expandRange } from './ranges';
import { createEquityClient, CancelledError, type WorkerLike } from './client';
import { createEquityHandler, type WorkerIn, type WorkerOut } from './worker';

/** A worker that runs the real message handler in this thread, one macro-task per message. */
function fakeWorker(): WorkerLike & { terminated: boolean } {
  let dead = false;
  const w: WorkerLike & { terminated: boolean } = {
    terminated: false,
    onmessage: null,
    postMessage(m: WorkerIn) {
      setTimeout(() => {
        if (!dead) handler.receive(m);
      }, 0);
    },
    terminate() {
      dead = true;
      w.terminated = true;
    },
  };
  const handler = createEquityHandler((out: WorkerOut) => {
    if (!dead) setTimeout(() => !dead && w.onmessage?.({ data: out }), 0);
  });
  return w;
}

const cards = (t: string): Card[] => t.split(' ').filter(Boolean).map(parseCard);
const board = cards('Qs 9c Td');
const hero = expandRange('AhKh', board);
const villain = expandRange('random', [...hero.flat(), ...board]);
const request = (extra = {}) => ({ hero, villain, board, samples: 120_000, ...extra });

describe('W2: progress events', () => {
  it('strictly increase and end at 100%, then the result arrives', async () => {
    const client = createEquityClient(fakeWorker);
    const seen: number[] = [];
    const r = await client.run(request({ seed: 1 }), (p) => seen.push(p)).promise;
    expect(seen.length).toBeGreaterThan(2);
    for (let i = 1; i < seen.length; i++) expect(seen[i]!).toBeGreaterThan(seen[i - 1]!);
    expect(seen.at(-1)).toBe(1);
    expect(r.equity).toBeGreaterThan(0.3);
  });
});

describe('W3: seeded Monte Carlo', () => {
  it('the same seed gives the identical result; different seeds agree within tolerance', async () => {
    const client = createEquityClient(fakeWorker);
    const run = (seed: number) => client.run(request({ seed, samples: 40_000 }), () => {}).promise;
    const [a, b, c] = await Promise.all([run(7), run(7), run(8)]);
    expect(a).toEqual(b);
    expect(Math.abs(a.equity - c.equity)).toBeLessThan(0.02);
    expect(a.exact).toBe(false);
  });
});

describe('W1: cancel', () => {
  it('stops at once, rejects as cancelled, and nothing is delivered afterwards', async () => {
    const workers: ReturnType<typeof fakeWorker>[] = [];
    const client = createEquityClient(() => {
      const w = fakeWorker();
      workers.push(w);
      return w;
    });
    let after = 0;
    const job = client.run(request({ seed: 1, samples: 5_000_000 }), () => {
      if (workers[0]!.terminated) after++;
    });
    const started = Date.now();
    setTimeout(() => job.cancel(), 20);
    await expect(job.promise).rejects.toBeInstanceOf(CancelledError);
    expect(Date.now() - started).toBeLessThan(1000);
    expect(workers[0]!.terminated).toBe(true);
    await new Promise((r) => setTimeout(r, 100));
    expect(after).toBe(0);
  });
});
