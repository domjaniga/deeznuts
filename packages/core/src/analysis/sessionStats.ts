import { heroPlayed } from '../model/hero';
import type { Hand, Session } from '../model/types';

/** Numbers for the sessions list and session detail (plan M2.6). */

export interface SessionSummary {
  sessionId: string;
  /** Hands the hero was dealt into; only these count toward results. */
  handsDealt: number;
  /** All hands in the file, including those the hero sat out. */
  handsTotal: number;
  /** Net in the session's units (cents or chips). */
  netUnits: number;
  netBB: number;
  bbPer100: number;
  durationSec?: number;
}

const dealt = (hands: readonly Hand[], hero: string): Hand[] =>
  hands.filter((h) => heroPlayed(h, hero) && h.heroNet !== undefined);

/** Play order: by start time, then id (ids rise with time on every site we read). */
const inPlayOrder = (a: Hand, b: Hand): number =>
  a.start.localeCompare(b.start) || a.id.localeCompare(b.id, 'en', { numeric: true });

export function summariseSession(session: Session, hands: readonly Hand[]): SessionSummary {
  const mine = dealt(hands, session.heroName);
  const netUnits = mine.reduce((n, h) => n + (h.heroNet ?? 0), 0);
  const netBB = mine.reduce((n, h) => n + (h.heroNetBB ?? 0), 0);
  return {
    sessionId: session.id,
    handsDealt: mine.length,
    handsTotal: hands.length,
    netUnits,
    netBB,
    bbPer100: mine.length === 0 ? 0 : (netBB / mine.length) * 100,
    ...(session.durationSec !== undefined ? { durationSec: session.durationSec } : {}),
  };
}

export interface GraphPoint {
  /** 1-based number of the hand in play order. */
  index: number;
  handId: string;
  /** Cumulative result in big blinds after this hand. */
  bb: number;
}

export function cumulativeBB(hands: readonly Hand[], heroName: string): GraphPoint[] {
  let total = 0;
  return dealt(hands, heroName)
    .sort(inPlayOrder)
    .map((h, i) => {
      total += h.heroNetBB ?? 0;
      return { index: i + 1, handId: h.id, bb: total };
    });
}

export interface HourBucket {
  /** 0-23, from the start time written in the file. */
  hour: number;
  hands: number;
  netBB: number;
}

export function timeOfDay(hands: readonly Hand[], heroName: string): HourBucket[] {
  const buckets = new Map<number, HourBucket>();
  for (const h of dealt(hands, heroName)) {
    const hour = Number(h.start.slice(11, 13));
    if (!Number.isInteger(hour)) continue;
    const b = buckets.get(hour) ?? { hour, hands: 0, netBB: 0 };
    b.hands++;
    b.netBB += h.heroNetBB ?? 0;
    buckets.set(hour, b);
  }
  return [...buckets.values()].sort((a, b) => a.hour - b.hour);
}

export type HandSortKey = 'time' | 'net' | 'pot';

export function sortHands(
  hands: readonly Hand[],
  key: HandSortKey,
  direction: 'asc' | 'desc',
): Hand[] {
  const sign = direction === 'asc' ? 1 : -1;
  const value = (h: Hand): number =>
    key === 'net' ? (h.heroNetBB ?? 0) : key === 'pot' ? h.pot : 0;
  return [...hands].sort((a, b) =>
    key === 'time' ? sign * inPlayOrder(a, b) : sign * (value(a) - value(b)) || inPlayOrder(a, b),
  );
}

export interface HandFilter {
  result?: 'won' | 'lost';
  sawFlop?: boolean;
  /** Needs `bigBlind` so the pot can be expressed in big blinds. */
  minPotBB?: number;
  bigBlind?: number;
}

export function filterHands(hands: readonly Hand[], filter: HandFilter): Hand[] {
  return hands.filter((h) => {
    if (filter.result === 'won' && !((h.heroNetBB ?? 0) > 0)) return false;
    if (filter.result === 'lost' && !((h.heroNetBB ?? 0) < 0)) return false;
    if (filter.sawFlop && h.board.length < 3) return false;
    const bb = h.bigBlind ?? filter.bigBlind;
    if (filter.minPotBB !== undefined && bb) {
      if (h.pot / bb < filter.minPotBB) return false;
    }
    return true;
  });
}
