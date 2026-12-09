import { describe, expect, it } from 'vitest';
import { cardId, cardToString, cardFromId, fullDeck, parseCard } from './cards';

describe('P14: card notation', () => {
  it('parses rank + suit strings (case-insensitive, T or 10)', () => {
    expect(cardToString(parseCard('As'))).toBe('As');
    expect(cardToString(parseCard('td'))).toBe('Td');
    expect(cardToString(parseCard('10h'))).toBe('Th');
    expect(cardToString(parseCard('2c'))).toBe('2c');
  });

  it('maps ranks 2..A to 0..12 and suits s,h,d,c to 0..3', () => {
    expect(parseCard('2s')).toEqual({ rank: 0, suit: 0 });
    expect(parseCard('Ac')).toEqual({ rank: 12, suit: 3 });
    expect(parseCard('Jh')).toEqual({ rank: 9, suit: 1 });
  });

  it('has exactly 52 distinct cards that round-trip through string and id', () => {
    const deck = fullDeck();
    expect(deck).toHaveLength(52);
    expect(new Set(deck.map(cardToString)).size).toBe(52);
    for (const c of deck) {
      expect(parseCard(cardToString(c))).toEqual(c);
      expect(cardFromId(cardId(c))).toEqual(c);
    }
    expect(deck.map(cardId).sort((a, b) => a - b)).toEqual([...Array(52).keys()]);
  });

  it.each(['', 'A', 'Ax', '1s', '11s', 'Kk', 'As ', 'AsKs', '10', 'Z9'])(
    'rejects invalid card %j with an error, never a wrong card',
    (bad) => {
      expect(() => parseCard(bad)).toThrow(/invalid card/i);
    },
  );

  it('rejects out-of-range ids', () => {
    expect(() => cardFromId(-1)).toThrow();
    expect(() => cardFromId(52)).toThrow();
  });
});
