import type { Card } from '../engine/cards';
import { evaluate } from '../engine/evaluator';
import type { Rng } from '../study/random';
import type { Hand, Street } from '../model/types';
import type { GraphPoint } from './sessionStats';

/**
 * All-in EV (plan M8.1). When every chip that can go in has gone in and cards are still to come, the
 * result of the hand is down to the run-out. We average the hero's share of the pot over all run-outs
 * (side pots included) and compare it with what the hero actually got; the difference is luck.
 * Only hands where all live hands are known, and nobody could bet again, are adjusted.
 */

export interface AllInContender {
  name: string;
  cards: readonly [Card, Card];
  /** Share of the whole pot this hand wins on average, ties split (ignores side pots). Adds to 1. */
  equity: number;
}

export interface AllInEV {
  handId: string;
  street: Street;
  /** Index of the action that closed the betting. */
  step: number;
  boardAtLock: readonly Card[];
  contenders: AllInContender[];
  heroEquity: number;
  potBB: number;
  /** Expected net result of the hero in bb (expected return minus the amount put in). */
  evBB: number;
  actualBB: number;
  /** Actual minus expected, in bb: positive means the cards were kind. */
  luckBB: number;
  exact: boolean;
}

export interface AllInOptions {
  rng?: Rng;
  /** Run-outs to sample when too many to count (a preflop all-in). Default 20000. */
  samples?: number;
}

const BOARD_AT: Record<Street, number> = { PRE: 0, FLOP: 3, TURN: 4, RIVER: 5 };
const cid = (c: Card): number => c.suit * 13 + c.rank;

interface Lock {
  step: number;
  street: Street;
  live: string[];
}

/** The first moment where at least two players are live, someone is all in, and nobody can bet again. */
function findLock(hand: Hand): Lock | undefined {
  const participants = new Set(hand.actions.map((a) => a.player));
  const folded = new Set<string>();
  const allIn = new Set<string>();
  let street: Street = 'PRE';
  let committed = new Map<string, number>();
  let highest = 0;
  for (let i = 0; i < hand.actions.length; i++) {
    const a = hand.actions[i]!;
    if (a.street !== street) {
      street = a.street;
      committed = new Map();
      highest = 0;
    }
    const total = (committed.get(a.player) ?? 0) + a.amount;
    committed.set(a.player, total);
    highest = Math.max(highest, total);
    if (a.type === 'fold') folded.add(a.player);
    if (a.allIn || a.type === 'allin') allIn.add(a.player);
    const live = [...participants].filter((p) => !folded.has(p));
    if (live.length < 2) return undefined;
    if (!live.some((p) => allIn.has(p))) continue;
    const open = live.filter((p) => !allIn.has(p));
    if (open.length <= 1 && open.every((p) => (committed.get(p) ?? 0) >= highest))
      return { step: i, street: a.street, live };
  }
  return undefined;
}

export function allinEV(
  hand: Hand,
  heroName: string,
  bb: number,
  options: AllInOptions = {},
): AllInEV | undefined {
  const lock = findLock(hand);
  if (!lock || !lock.live.includes(heroName)) return undefined;
  const count = BOARD_AT[lock.street];
  if (count >= 5) return undefined;
  const boardAtLock = hand.board.slice(0, count);
  if (boardAtLock.length < count) return undefined;

  const contenders = lock.live.map((name) => ({
    name,
    cards: hand.players.find((p) => p.name === name)?.cards,
  }));
  if (contenders.some((c) => !c.cards || c.cards.length !== 2)) return undefined;
  const holes = contenders.map((c) => c.cards as readonly [Card, Card]);

  // Money in per player, and the pots it forms (main pot and side pots).
  const put = new Map<string, number>();
  for (const a of hand.actions) put.set(a.player, (put.get(a.player) ?? 0) + a.amount);
  const potTotal = [...put.values()].reduce((n, v) => n + v, 0);
  const levels = [...new Set(lock.live.map((p) => put.get(p) ?? 0))]
    .filter((v) => v > 0)
    .sort((a, b) => a - b);
  const layers = levels.map((level, j) => {
    const prev = j === 0 ? 0 : (levels[j - 1] as number);
    let amount = 0;
    for (const v of put.values()) amount += Math.min(v, level) - Math.min(v, prev);
    return {
      amount,
      eligible: lock.live
        .filter((p) => (put.get(p) ?? 0) >= level)
        .map((p) => lock.live.indexOf(p)),
    };
  });
  const heroIdx = lock.live.indexOf(heroName);
  const heroPut = put.get(heroName) ?? 0;
  const won = hand.players.reduce((n, p) => n + p.win, 0);
  const rakeFactor = won > 0 && potTotal > 0 ? Math.min(1, won / potTotal) : 1;

  const used = new Set<number>([...boardAtLock.map(cid), ...holes.flatMap((h) => h.map(cid))]);
  const deck: Card[] = [];
  for (let i = 0; i < 52; i++)
    if (!used.has(i)) deck.push({ rank: i % 13, suit: Math.floor(i / 13) });
  const need = 5 - count;

  const share = new Array<number>(contenders.length).fill(0);
  let heroReturn = 0;
  let runs = 0;
  const settle = (extra: readonly Card[]): void => {
    const scores = holes.map((h) => evaluate([h[0], h[1], ...boardAtLock, ...extra]).score);
    const best = Math.max(...scores);
    const winners = scores.filter((s) => s === best).length;
    scores.forEach((s, i) => {
      if (s === best) share[i] = (share[i] as number) + 1 / winners;
    });
    for (const layer of layers) {
      const top = Math.max(...layer.eligible.map((i) => scores[i] as number));
      const tied = layer.eligible.filter((i) => scores[i] === top);
      if (tied.includes(heroIdx)) heroReturn += layer.amount / tied.length;
    }
    runs++;
  };

  const exact = need <= 2;
  if (exact) {
    const pick: Card[] = [];
    const go = (start: number): void => {
      if (pick.length === need) return settle(pick);
      for (let i = start; i < deck.length; i++) {
        pick.push(deck[i] as Card);
        go(i + 1);
        pick.pop();
      }
    };
    go(0);
  } else {
    const rng = options.rng ?? Math.random;
    for (let n = 0; n < (options.samples ?? 20_000); n++) {
      const chosen = new Set<number>();
      const pick: Card[] = [];
      while (pick.length < need) {
        const k = Math.floor(rng() * deck.length);
        if (chosen.has(k)) continue;
        chosen.add(k);
        pick.push(deck[k] as Card);
      }
      settle(pick);
    }
  }

  const evBB = ((heroReturn / runs) * rakeFactor - heroPut) / bb;
  const actualBB = (hand.heroNet ?? 0) / bb;
  return {
    handId: hand.id,
    street: lock.street,
    step: lock.step,
    boardAtLock,
    contenders: contenders.map((c, i) => ({
      name: c.name,
      cards: c.cards as readonly [Card, Card],
      equity: (share[i] as number) / runs,
    })),
    heroEquity: (share[heroIdx] as number) / runs,
    potBB: potTotal / bb,
    evBB,
    actualBB,
    luckBB: actualBB - evBB,
    exact,
  };
}

/** The results line with luck taken out: each hand's luck is removed from that hand onward. */
export function adjustCurve(
  points: readonly GraphPoint[],
  luckByHand: Readonly<Record<string, number>>,
): GraphPoint[] {
  let luck = 0;
  return points.map((p) => {
    luck += luckByHand[p.handId] ?? 0;
    return { ...p, bb: p.bb - luck };
  });
}
