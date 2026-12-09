import type { Card } from '../engine/cards';
import type { Action, Hand, Position, Street } from '../model/types';

/**
 * Pure replay engine (plan M3.1). `stateAt(hand, step)` is the table after the first `step`
 * actions of the hand: step 0 is before the blinds, the last step is after the pot is paid out.
 * Everything is derived from the hand's own actions, so it can be tested for every stored hand.
 */

export interface PlayerState {
  name: string;
  seat: number;
  position?: Position;
  stack: number;
  /** Chips in front of the player on the current street. */
  bet: number;
  folded: boolean;
  allIn: boolean;
  isHero: boolean;
  /** Hole cards that may be shown now: the hero's always, others only once the hand is over. */
  cards?: readonly Card[];
  knownCards?: readonly (Card | undefined)[];
}

export interface ReplayState {
  step: number;
  totalSteps: number;
  street: Street;
  board: readonly Card[];
  players: PlayerState[];
  /** Everything in the middle, bets in front included; 0 once the pot has been paid out. */
  pot: number;
  /** The player who acts next; undefined when the hand is over. */
  toAct: string | undefined;
  /** True at the last step, when the pot has been paid out and cards are shown. */
  final: boolean;
}

const BOARD_CARDS: Record<Street, number> = { PRE: 0, FLOP: 3, TURN: 4, RIVER: 5 };
const POSTS = new Set(['postSB', 'postBB', 'postAnte']);

export const isPost = (a: Action): boolean => POSTS.has(a.type);

export function stateAt(hand: Hand, step: number, heroName: string): ReplayState {
  const total = hand.actions.length;
  const k = Math.max(0, Math.min(step, total));
  const seats = hand.players.map((p) => ({
    name: p.name,
    seat: p.seat,
    ...(p.position ? { position: p.position } : {}),
    stack: p.startStack,
    bet: 0,
    totalIn: 0,
    folded: false,
    allIn: false,
  }));
  const byName = new Map(seats.map((s) => [s.name, s]));

  let collected = 0;
  let street: Street = 'PRE';
  const sweep = (): void => {
    for (const s of seats) {
      collected += s.bet;
      s.bet = 0;
    }
  };

  for (let i = 0; i < k; i++) {
    const a = hand.actions[i] as Action;
    if (a.street !== street) {
      sweep();
      street = a.street;
    }
    const s = byName.get(a.player);
    if (!s) continue;
    if (a.type === 'fold') s.folded = true;
    s.stack -= a.amount;
    s.bet += a.amount;
    s.totalIn += a.amount;
    if (s.stack <= 0 || a.allIn) s.allIn = true;
  }
  const upcoming = hand.actions[k];
  if (upcoming && upcoming.street !== street) {
    sweep();
    street = upcoming.street;
  }

  const final = k === total;
  if (final) {
    sweep();
    // A bet nobody matched goes back to its owner, then the winners are paid.
    const live = (name: string): number => {
      const s = byName.get(name) as (typeof seats)[number];
      return s.totalIn - (hand.players.find((p) => p.name === name)?.dead ?? 0);
    };
    for (const p of hand.players) {
      const s = byName.get(p.name) as (typeof seats)[number];
      const maxOpponent = Math.max(
        0,
        ...hand.players.filter((o) => o.name !== p.name).map((o) => live(o.name)),
      );
      const returned = hand.players.length > 1 ? Math.max(0, live(p.name) - maxOpponent) : 0;
      s.stack += returned + p.win;
    }
    collected = 0;
  }

  const boardLength = final ? hand.board.length : BOARD_CARDS[street];
  const pot = final ? 0 : collected + seats.reduce((n, s) => n + s.bet, 0);
  return {
    step: k,
    totalSteps: total,
    street,
    board: hand.board.slice(0, boardLength),
    players: seats
      .map((s): PlayerState => {
        const p = hand.players.find((x) => x.name === s.name);
        const showCards = s.name === heroName || final;
        return {
          name: s.name,
          seat: s.seat,
          ...(s.position ? { position: s.position } : {}),
          stack: s.stack,
          bet: s.bet,
          folded: s.folded,
          allIn: s.allIn,
          isHero: s.name === heroName,
          ...(showCards && p?.cards ? { cards: p.cards } : {}),
          ...(showCards && !p?.cards && p?.knownCards ? { knownCards: p.knownCards } : {}),
        };
      })
      .sort((a, b) => a.seat - b.seat),
    pot,
    toAct: upcoming?.player,
    final,
  };
}

/** The step to start at: after the blinds and antes are posted. */
export function firstPlayStep(hand: Hand): number {
  const i = hand.actions.findIndex((a) => !isPost(a));
  return i === -1 ? hand.actions.length : i;
}

/** Action indices (steps) at which the hero has to decide. */
export function heroDecisionSteps(hand: Hand, heroName: string): number[] {
  const out: number[] = [];
  hand.actions.forEach((a, i) => {
    if (a.player === heroName && !isPost(a)) out.push(i);
  });
  return out;
}

/** Chips the player must add to continue at this step (0 when they can check). */
export function toCallAt(hand: Hand, step: number, player: string): number {
  const s = stateAt(hand, step, '');
  const me = s.players.find((p) => p.name === player);
  if (!me) return 0;
  const highest = Math.max(0, ...s.players.map((p) => p.bet));
  return Math.max(0, Math.min(highest - me.bet, me.stack));
}

export type DecisionOption = 'fold' | 'call' | 'raise' | 'check' | 'bet';
export type DecisionKind = 'fold' | 'call' | 'raise';

export function decisionOptions(hand: Hand, step: number, player: string): DecisionOption[] {
  return toCallAt(hand, step, player) > 0 ? ['fold', 'call', 'raise'] : ['check', 'bet'];
}

/** Check counts as passive like a call; bets, raises and all-ins as aggressive. */
export function decisionKind(a: Action): DecisionKind {
  if (a.type === 'fold') return 'fold';
  if (a.type === 'bet' || a.type === 'raise') return 'raise';
  if (a.type === 'allin') return a.toAmount !== undefined && a.amount > 0 ? 'raise' : 'call';
  return 'call';
}

export const optionKind = (o: DecisionOption): DecisionKind =>
  o === 'fold' ? 'fold' : o === 'call' || o === 'check' ? 'call' : 'raise';
