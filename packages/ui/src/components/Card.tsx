import { cardToString, type Card } from '@felt/core';

type Suit = 's' | 'h' | 'd' | 'c';

/** Four-colour deck: spades grey, hearts red, diamonds blue, clubs green (plan R10). */
export const SUIT_COLOR_VARS: Record<Suit, string> = {
  s: 'var(--suit-s)',
  h: 'var(--suit-h)',
  d: 'var(--suit-d)',
  c: 'var(--suit-c)',
};
const GLYPH: Record<Suit, string> = { s: '♠', h: '♥', d: '♦', c: '♣' };
const SUIT_NAME: Record<Suit, string> = { s: 'spades', h: 'hearts', d: 'diamonds', c: 'clubs' };
const RANK_NAME: Record<string, string> = {
  '2': 'Two',
  '3': 'Three',
  '4': 'Four',
  '5': 'Five',
  '6': 'Six',
  '7': 'Seven',
  '8': 'Eight',
  '9': 'Nine',
  T: 'Ten',
  J: 'Jack',
  Q: 'Queen',
  K: 'King',
  A: 'Ace',
};

export function CardView({ card }: { card?: Card | undefined }) {
  if (!card) return <span className="card back" role="img" aria-label="Hidden card" />;
  const text = cardToString(card);
  const rank = text[0] as string;
  const suit = text[1] as Suit;
  return (
    <span
      className="card"
      role="img"
      aria-label={`${RANK_NAME[rank]} of ${SUIT_NAME[suit]}`}
      data-suit={suit}
      style={{ color: SUIT_COLOR_VARS[suit] }}
    >
      <span className="face">
        {rank === 'T' ? '10' : rank}
        {GLYPH[suit]}
      </span>
    </span>
  );
}
