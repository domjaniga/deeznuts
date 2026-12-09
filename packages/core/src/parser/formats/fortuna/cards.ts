import { parseCard, type Card } from '../../../engine/cards';

/**
 * Fortuna writes a card as suit letter + rank: "HJ" = jack of hearts, "D10" = ten of diamonds,
 * "S8" = eight of spades. Hidden cards are "X".
 */
export function parseFortunaCard(text: string): Card {
  const m = /^([SHDC])(10|[2-9JQKA])$/.exec(text);
  if (!m) throw new Error(`Invalid card in Fortuna notation: ${JSON.stringify(text)}`);
  return parseCard(`${m[2]}${m[1]}`);
}

/**
 * Parse a space-separated card list. All-hidden cards ("X X") give undefined so a hidden card is
 * never mistaken for a real one. A list that mixes hidden and real cards is an error.
 */
export function parseFortunaCards(text: string): Card[] | undefined {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  if (tokens.length > 0 && tokens.every((t) => t === 'X')) return undefined;
  return tokens.map(parseFortunaCard);
}

/**
 * Like parseFortunaCards, but a hidden card ("X") becomes undefined at its position, so a player
 * who shows only one card at showdown ("X S8") keeps what is known.
 */
export function parseFortunaCardsPartial(text: string): (Card | undefined)[] {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => (token === 'X' ? undefined : parseFortunaCard(token)));
}
