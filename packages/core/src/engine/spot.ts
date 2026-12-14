import type { Hand } from '../model/types';
import { stateAt, toCallAt } from '../replay/state';
import { cardToString, parseCard, type Card } from './cards';
import { expandRange } from './ranges';

/**
 * One decision to study: what the hero holds, the board, the money, and the range to play against.
 * Amounts are in the units of the game they came from; `bigBlind` converts to bb. Shared by the
 * equity tool and the solver, and it can be typed in without any hand history.
 */
export interface Spot {
  version: 1;
  heroCards: readonly [Card, Card];
  board: readonly Card[];
  pot: number;
  toCall: number;
  heroStack: number;
  villainStack: number;
  bigBlind: number;
  /** Range text in the same syntax as the equity calculator. */
  villainRange: string;
  /** Who the villain was, when the spot came from a hand. */
  villainName?: string;
}

/**
 * The spot at a step of an imported hand (the state before that action). Against the opponent still
 * in the hand who has put the most in this street; undefined when the hero has no known cards, has
 * folded, or nobody else is left.
 */
export function spotFromHand(
  hand: Hand,
  step: number,
  heroName: string,
  villainRange: string,
): Spot | undefined {
  const s = stateAt(hand, step, heroName);
  const hero = s.players.find((p) => p.isHero);
  if (!hero || hero.folded || !hero.cards || hero.cards.length !== 2) return undefined;
  const rivals = s.players.filter((p) => !p.isHero && !p.folded);
  if (rivals.length === 0) return undefined;
  const villain = [...rivals].sort((a, b) => b.bet - a.bet || b.stack - a.stack)[0]!;
  return {
    version: 1,
    heroCards: [hero.cards[0]!, hero.cards[1]!],
    board: s.board,
    pot: s.pot,
    toCall: toCallAt(hand, step, heroName),
    heroStack: hero.stack,
    villainStack: villain.stack,
    bigBlind: hand.bigBlind ?? 0,
    villainRange,
    villainName: villain.name,
  };
}

/** Every problem with the spot, in plain words; empty when it is usable. */
export function validateSpot(spot: Spot): string[] {
  const errors: string[] = [];
  const all = [...spot.heroCards, ...spot.board].map(cardToString);
  if (new Set(all).size !== all.length) errors.push('A card is used more than once.');
  if (![0, 3, 4, 5].includes(spot.board.length))
    errors.push('The board must have 0, 3, 4 or 5 cards.');
  for (const [label, v] of [
    ['hero stack', spot.heroStack],
    ['villain stack', spot.villainStack],
    ['pot', spot.pot],
    ['amount to call', spot.toCall],
  ] as const)
    if (!Number.isFinite(v) || v < 0) errors.push(`The ${label} cannot be negative.`);
  if (!(spot.bigBlind > 0) && spot.bigBlind !== 0) errors.push('The big blind cannot be negative.');
  try {
    if (expandRange(spot.villainRange, [...spot.heroCards, ...spot.board]).length === 0)
      errors.push('The villain range is empty once the cards you can see are removed.');
  } catch (e) {
    errors.push(`The villain range cannot be read: ${(e as Error).message}`);
  }
  return errors;
}

export const spotToJson = (spot: Spot): string =>
  JSON.stringify({
    ...spot,
    heroCards: spot.heroCards.map(cardToString),
    board: spot.board.map(cardToString),
  });

export type SpotResult = { ok: true; spot: Spot } | { ok: false; errors: string[] };

/** Reads a spot back from JSON. Never throws: bad input comes back as messages. */
export function spotFromJson(text: string): SpotResult {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { ok: false, errors: ['This is not valid JSON.'] };
  }
  const num = (k: string): number => (typeof raw[k] === 'number' ? (raw[k] as number) : NaN);
  try {
    const hero = raw['heroCards'];
    const board = raw['board'];
    if (!Array.isArray(hero) || hero.length !== 2 || !Array.isArray(board))
      return { ok: false, errors: ['The spot needs two hero cards and a board list.'] };
    if (raw['version'] !== 1 || typeof raw['villainRange'] !== 'string')
      return { ok: false, errors: ['This is not a spot file this version understands.'] };
    const spot: Spot = {
      version: 1,
      heroCards: [parseCard(String(hero[0])), parseCard(String(hero[1]))],
      board: board.map((c) => parseCard(String(c))),
      pot: num('pot'),
      toCall: num('toCall'),
      heroStack: num('heroStack'),
      villainStack: num('villainStack'),
      bigBlind: num('bigBlind'),
      villainRange: raw['villainRange'],
      ...(typeof raw['villainName'] === 'string' ? { villainName: raw['villainName'] } : {}),
    };
    const errors = validateSpot(spot);
    if (
      errors.length > 0 ||
      [spot.pot, spot.toCall, spot.heroStack, spot.villainStack, spot.bigBlind].some(Number.isNaN)
    )
      return {
        ok: false,
        errors: errors.length > 0 ? errors : ['An amount is missing or not a number.'],
      };
    return { ok: true, spot };
  } catch (e) {
    return { ok: false, errors: [(e as Error).message] };
  }
}
