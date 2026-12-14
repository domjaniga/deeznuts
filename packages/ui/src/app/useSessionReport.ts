import { useEffect, useState } from 'react';
import {
  buildSessionReport,
  heroPlayed,
  mulberry32,
  reviewHand,
  type Hand,
  type HandReviewInput,
  type Session,
  type SessionReport,
} from '@felt/core';

export interface Rating {
  report: SessionReport | undefined;
  done: number;
  total: number;
}

/** Same hands, same numbers: kept for the life of the page so going back to a session is instant. */
const cache = new Map<string, SessionReport>();
const yieldToUi = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

/**
 * Reviews every hand the hero played and builds the session report. Runs in small chunks so the page
 * stays usable, and uses a fixed random seed per hand so the grade does not change between visits.
 */
export function useSessionReport(
  session: Session | undefined,
  hands: readonly Hand[],
  version: number,
): Rating {
  const mine = session ? hands.filter((h) => heroPlayed(h, session.heroName)) : [];
  const key = session ? `${session.id}:${mine.length}:${version}` : '';
  const [state, setState] = useState<Rating>({ report: undefined, done: 0, total: mine.length });

  useEffect(() => {
    if (!session) return;
    const hit = cache.get(key);
    if (hit) {
      setState({ report: hit, done: mine.length, total: mine.length });
      return;
    }
    let live = true;
    setState({ report: undefined, done: 0, total: mine.length });
    void (async () => {
      const inputs: HandReviewInput[] = [];
      for (let i = 0; i < mine.length; i++) {
        const h = mine[i]!;
        inputs.push({
          handId: h.id,
          resultBB: h.heroNetBB ?? 0,
          potBB: h.pot / (h.bigBlind ?? session.stakes.bb),
          reviews: reviewHand(h, session.heroName, h.bigBlind ?? session.stakes.bb, {
            rng: mulberry32(i + 1),
            samples: 1500,
            maxExact: 20_000,
          }),
        });
        if (i % 4 === 3) {
          await yieldToUi();
          if (!live) return;
          setState({ report: undefined, done: i + 1, total: mine.length });
        }
      }
      const report = buildSessionReport(inputs, { limit: 10 });
      cache.set(key, report);
      if (live) setState({ report, done: mine.length, total: mine.length });
    })();
    return () => {
      live = false;
    };
    // `key` covers the session, its hand count and the data version.
  }, [key]);

  return state;
}
