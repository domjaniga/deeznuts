import { useEffect, useState } from 'react';
import { allinEV, heroPlayed, mulberry32, type AllInEV, type Hand, type Session } from '@felt/core';

export interface AllInLuck {
  finished: boolean;
  done: number;
  total: number;
  /** Hands with an all-in before the river whose result could be adjusted, by hand id. */
  byHand: Record<string, AllInEV>;
}

const cache = new Map<string, Record<string, AllInEV>>();
const yieldToUi = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

/** Finds the all-ins before the river in a session and works out the luck of each one. */
export function useAllInLuck(
  session: Session | undefined,
  hands: readonly Hand[],
  version: number,
): AllInLuck {
  const mine = session ? hands.filter((h) => heroPlayed(h, session.heroName)) : [];
  const key = session ? `${session.id}:${mine.length}:${version}` : '';
  const [state, setState] = useState<AllInLuck>({
    finished: false,
    done: 0,
    total: mine.length,
    byHand: {},
  });

  useEffect(() => {
    if (!session) return;
    const hit = cache.get(key);
    if (hit) {
      setState({ finished: true, done: mine.length, total: mine.length, byHand: hit });
      return;
    }
    let live = true;
    setState({ finished: false, done: 0, total: mine.length, byHand: {} });
    void (async () => {
      const byHand: Record<string, AllInEV> = {};
      for (let i = 0; i < mine.length; i++) {
        const h = mine[i]!;
        const r = allinEV(h, session.heroName, h.bigBlind ?? session.stakes.bb, {
          rng: mulberry32(i + 1),
          samples: 3000,
        });
        if (r) byHand[h.id] = r;
        if (i % 10 === 9) {
          await yieldToUi();
          if (!live) return;
          setState({ finished: false, done: i + 1, total: mine.length, byHand: { ...byHand } });
        }
      }
      cache.set(key, byHand);
      if (live) setState({ finished: true, done: mine.length, total: mine.length, byHand });
    })();
    return () => {
      live = false;
    };
    // `key` covers the session, its hand count and the data version.
  }, [key]);

  return state;
}
