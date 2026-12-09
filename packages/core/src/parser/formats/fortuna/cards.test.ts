import { describe, expect, it } from 'vitest';
import { cardToString } from '../../../engine/cards';
import { parseFortunaCard, parseFortunaCards, parseFortunaCardsPartial } from './cards';

describe('P14: Fortuna card notation (suit letter first)', () => {
  it.each([
    ['HJ', 'Jh'],
    ['DJ', 'Jd'],
    ['S8', '8s'],
    ['CK', 'Kc'],
    ['D10', 'Td'],
    ['H2', '2h'],
    ['SA', 'As'],
  ])('%s is %s', (text, expected) => {
    expect(cardToString(parseFortunaCard(text))).toBe(expected);
  });

  it('parses a pair of hole cards', () => {
    expect(parseFortunaCards('HJ DJ')?.map(cardToString)).toEqual(['Jh', 'Jd']);
  });

  it('P7: hidden cards "X X" give undefined, never a fake card', () => {
    expect(parseFortunaCards('X X')).toBeUndefined();
    expect(parseFortunaCards('X')).toBeUndefined();
  });

  it('parses a flop', () => {
    expect(parseFortunaCards('C3 S5 D8')?.map(cardToString)).toEqual(['3c', '5s', '8d']);
  });

  it.each(['', 'ZZ', 'H', '10', 'H1', 'HJJ', 'XJ'])('rejects invalid card %j', (bad) => {
    expect(() => parseFortunaCard(bad)).toThrow(/invalid card/i);
  });

  it('a card list that mixes hidden and real cards is an error', () => {
    expect(() => parseFortunaCards('X HJ')).toThrow(/invalid card/i);
  });
});

describe('partially shown hole cards (a player shows only one card)', () => {
  it('keeps the shown card and leaves the hidden one undefined', () => {
    const shown = parseFortunaCardsPartial('X S8');
    expect(shown.map((c) => (c ? cardToString(c) : undefined))).toEqual([undefined, '8s']);
    const other = parseFortunaCardsPartial('CJ X');
    expect(other.map((c) => (c ? cardToString(c) : undefined))).toEqual(['Jc', undefined]);
  });

  it('all hidden gives all undefined; all shown gives all cards', () => {
    expect(parseFortunaCardsPartial('X X')).toEqual([undefined, undefined]);
    expect(parseFortunaCardsPartial('HJ DJ').map((c) => (c ? cardToString(c) : '?'))).toEqual([
      'Jh',
      'Jd',
    ]);
  });

  it('still rejects garbage', () => {
    expect(() => parseFortunaCardsPartial('X ZZ')).toThrow(/invalid card/i);
  });
});
