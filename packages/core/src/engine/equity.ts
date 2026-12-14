import type { Card } from './cards';
import { evaluate } from './evaluator';
import type { Combo } from './ranges';
import type { Rng } from '../study/random';

export interface EquityResult {
  win: number;
  tie: number;
  lose: number;
  /** Win plus half of the ties, from 0 to 1. */
  equity: number;
  /** True when every run-out was counted, false for a random sample. */
  exact: boolean;
  runs: number;
}

export interface EquityOptions {
  rng?: Rng;
  samples?: number;
  /** Count every run-out when there are no more than this many. */
  maxExact?: number;
}

const id = (c: Card): number => c.suit * 13 + c.rank;
const choose = (n: number, k: number): number => {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
};

/** Hero's range against one opposing range, on a board of 0 to 5 cards. */
export function equity(
  hero: readonly Combo[],
  villain: readonly Combo[],
  board: readonly Card[],
  options: EquityOptions = {},
): EquityResult {
  const run = equitySteps(hero, villain, board, options);
  for (;;) {
    const next = run.next();
    if (next.done) return next.value;
  }
}

/** How many run-outs are counted between two pauses of {@link equitySteps}. */
const SLICE = 4000;

/**
 * The same calculation as {@link equity}, as a generator that pauses about every few thousand
 * run-outs and yields how far it is (0 to 1). A caller can await between steps to report progress,
 * to let a cancel message in, or simply stop calling it. Same inputs and seed, same result.
 */
export function* equitySteps(
  hero: readonly Combo[],
  villain: readonly Combo[],
  board: readonly Card[],
  options: EquityOptions = {},
): Generator<number, EquityResult, undefined> {
  const pairs: [Combo, Combo][] = [];
  for (const h of hero)
    for (const v of villain) {
      const ids = new Set([id(h[0]), id(h[1]), id(v[0]), id(v[1])]);
      if (ids.size === 4) pairs.push([h, v]);
    }
  if (pairs.length === 0)
    throw new Error('No hands left to compare: the ranges use the same cards');
  const need = 5 - board.length;
  const boardIds = new Set(board.map(id));
  const deckAll: Card[] = [];
  for (let i = 0; i < 52; i++)
    if (!boardIds.has(i)) deckAll.push({ rank: i % 13, suit: Math.floor(i / 13) });
  const perPair = choose(deckAll.length - 4, need);
  const maxExact = options.maxExact ?? 600_000;

  let win = 0;
  let tie = 0;
  let lose = 0;
  let sinceYield = 0;
  const settle = (h: Combo, v: Combo, extra: readonly Card[]): void => {
    sinceYield++;
    const hs = evaluate([h[0], h[1], ...board, ...extra]).score;
    const vs = evaluate([v[0], v[1], ...board, ...extra]).score;
    if (hs > vs) win++;
    else if (hs === vs) tie++;
    else lose++;
  };

  const exact = pairs.length * perPair <= maxExact;
  if (exact) {
    for (let pi = 0; pi < pairs.length; pi++) {
      const [h, v] = pairs[pi] as [Combo, Combo];
      const used = new Set([id(h[0]), id(h[1]), id(v[0]), id(v[1])]);
      const deck = deckAll.filter((c) => !used.has(id(c)));
      const pick: Card[] = [];
      const go = (start: number): void => {
        if (pick.length === need) return settle(h, v, pick);
        for (let i = start; i < deck.length; i++) {
          pick.push(deck[i] as Card);
          go(i + 1);
          pick.pop();
        }
      };
      go(0);
      if (sinceYield >= SLICE) {
        sinceYield = 0;
        yield (pi + 1) / pairs.length;
      }
    }
  } else {
    const rng = options.rng ?? Math.random;
    const samples = options.samples ?? 60_000;
    for (let n = 0; n < samples; n++) {
      const [h, v] = pairs[Math.floor(rng() * pairs.length)] as [Combo, Combo];
      const used = new Set([id(h[0]), id(h[1]), id(v[0]), id(v[1])]);
      const pick: Card[] = [];
      while (pick.length < need) {
        const c = deckAll[Math.floor(rng() * deckAll.length)] as Card;
        if (used.has(id(c))) continue;
        used.add(id(c));
        pick.push(c);
      }
      settle(h, v, pick);
      if (sinceYield >= SLICE) {
        sinceYield = 0;
        yield (n + 1) / samples;
      }
    }
  }
  const total = win + tie + lose;
  return {
    win: win / total,
    tie: tie / total,
    lose: lose / total,
    equity: (win + tie / 2) / total,
    exact,
    runs: total,
  };
}
