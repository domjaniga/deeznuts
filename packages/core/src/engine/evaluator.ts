import type { Card } from './cards';

/** 0 high card ... 8 straight flush. */
export const CATEGORY_NAMES = [
  'high card',
  'pair',
  'two pair',
  'trips',
  'straight',
  'flush',
  'full house',
  'quads',
  'straight flush',
] as const;

export interface HandValue {
  category: number;
  /** Comparable: a bigger score always beats a smaller one; equal scores split. */
  score: number;
}

const BASE = 13;
const pack = (category: number, ranks: number[]): number => {
  let s = category;
  for (let i = 0; i < 5; i++) s = s * BASE + (ranks[i] ?? 0);
  return s;
};

/** Highest rank of a straight inside the rank bit mask (bit r = rank r, ace also counts low), or -1. */
export function straightHigh(mask: number): number {
  for (let high = 12; high >= 4; high--) {
    const need = 0b11111 << (high - 4);
    if ((mask & need) === need) return high;
  }
  // wheel: A 2 3 4 5
  if ((mask & 0b1000000001111) === 0b1000000001111) return 3;
  return -1;
}

/** Best five-card value of 5 to 7 cards. */
export function evaluate(cards: readonly Card[]): HandValue {
  const counts = new Array<number>(13).fill(0);
  const suitCount = [0, 0, 0, 0];
  const suitMask = [0, 0, 0, 0];
  let mask = 0;
  for (const c of cards) {
    counts[c.rank]!++;
    suitCount[c.suit]!++;
    suitMask[c.suit]! |= 1 << c.rank;
    mask |= 1 << c.rank;
  }
  const flushSuit = suitCount.findIndex((n) => n >= 5);
  if (flushSuit >= 0) {
    const sf = straightHigh(suitMask[flushSuit] as number);
    if (sf >= 0) return { category: 8, score: pack(8, [sf]) };
  }
  const quads: number[] = [];
  const trips: number[] = [];
  const pairs: number[] = [];
  const singles: number[] = [];
  for (let r = 12; r >= 0; r--) {
    const n = counts[r] as number;
    if (n === 4) quads.push(r);
    else if (n === 3) trips.push(r);
    else if (n === 2) pairs.push(r);
    else if (n === 1) singles.push(r);
  }
  if (quads.length > 0) {
    const kicker = Math.max(-1, ...[...trips, ...pairs, ...singles, ...quads.slice(1)]);
    return { category: 7, score: pack(7, [quads[0] as number, kicker]) };
  }
  if (trips.length > 0 && (trips.length > 1 || pairs.length > 0)) {
    const pairRank = Math.max(trips[1] ?? -1, pairs[0] ?? -1);
    return { category: 6, score: pack(6, [trips[0] as number, pairRank]) };
  }
  if (flushSuit >= 0) {
    const top: number[] = [];
    for (let r = 12; r >= 0 && top.length < 5; r--)
      if (((suitMask[flushSuit] as number) >> r) & 1) top.push(r);
    return { category: 5, score: pack(5, top) };
  }
  const sh = straightHigh(mask);
  if (sh >= 0) return { category: 4, score: pack(4, [sh]) };
  if (trips.length > 0)
    return {
      category: 3,
      score: pack(3, [
        trips[0] as number,
        ...singles
          .concat(pairs)
          .sort((a, b) => b - a)
          .slice(0, 2),
      ]),
    };
  if (pairs.length >= 2) {
    const rest = [...pairs.slice(2), ...singles].sort((a, b) => b - a);
    return { category: 2, score: pack(2, [pairs[0] as number, pairs[1] as number, rest[0] ?? 0]) };
  }
  if (pairs.length === 1)
    return { category: 1, score: pack(1, [pairs[0] as number, ...singles.slice(0, 3)]) };
  return { category: 0, score: pack(0, singles.slice(0, 5)) };
}
