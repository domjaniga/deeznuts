/** Card primitives shared by the parser, evaluator, equity engine and solver. */

export const RANKS = '23456789TJQKA';
export const SUITS = 'shdc';

export interface Card {
  /** 0 = deuce ... 12 = ace */
  readonly rank: number;
  /** 0 = spades, 1 = hearts, 2 = diamonds, 3 = clubs */
  readonly suit: number;
}

/**
 * Parse a card like "As", "td" or "10h". Throws on anything else so bad input is
 * reported and never silently turned into a wrong card.
 */
export function parseCard(text: string): Card {
  const m = /^(10|[2-9TJQKAtjqka])([shdcSHDC])$/.exec(text);
  if (!m) throw new Error(`Invalid card: ${JSON.stringify(text)}`);
  const rankText = m[1] === '10' ? 'T' : (m[1] as string).toUpperCase();
  return { rank: RANKS.indexOf(rankText), suit: SUITS.indexOf((m[2] as string).toLowerCase()) };
}

export function cardToString(card: Card): string {
  return `${RANKS[card.rank]}${SUITS[card.suit]}`;
}

/** Stable 0..51 id (suit * 13 + rank), handy for bitsets and lookup tables. */
export function cardId(card: Card): number {
  return card.suit * 13 + card.rank;
}

export function cardFromId(id: number): Card {
  if (!Number.isInteger(id) || id < 0 || id > 51) throw new Error(`Invalid card id: ${id}`);
  return { rank: id % 13, suit: Math.floor(id / 13) };
}

export function fullDeck(): Card[] {
  return Array.from({ length: 52 }, (_, id) => cardFromId(id));
}
