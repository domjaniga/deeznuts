import { describe, expect, it } from 'vitest';
import { parseCard, type Card } from './cards';
import { CATEGORY_NAMES, evaluate } from './evaluator';

const hand = (text: string): Card[] => text.split(' ').map(parseCard);
const score = (text: string): number => evaluate(hand(text)).score;
const cat = (text: string): string => CATEGORY_NAMES[evaluate(hand(text)).category] as string;

describe('evaluator categories', () => {
  it('ranks the nine categories in order', () => {
    const ladder = [
      '2c 5d 7h 9s Jc', // high card
      '2c 2d 7h 9s Jc', // pair
      '2c 2d 7h 7s Jc', // two pair
      '2c 2d 2h 9s Jc', // trips
      '5c 6d 7h 8s 9c', // straight
      '2c 5c 7c 9c Jc', // flush
      '2c 2d 2h 9s 9c', // full house
      '2c 2d 2h 2s Jc', // quads
      '5c 6c 7c 8c 9c', // straight flush
    ];
    const scores = ladder.map(score);
    expect([...scores].sort((a, b) => a - b)).toEqual(scores);
    expect(new Set(scores).size).toBe(9);
    expect(ladder.map(cat)).toEqual(CATEGORY_NAMES);
  });
  it('wheel is a 5-high straight and loses to a 6-high straight', () => {
    expect(cat('Ac 2d 3h 4s 5c')).toBe('straight');
    expect(score('6c 2d 3h 4s 5c')).toBeGreaterThan(score('Ac 2d 3h 4s 5c'));
    expect(cat('Ac Kd Qh Js Tc')).toBe('straight');
    expect(score('Ac Kd Qh Js Tc')).toBeGreaterThan(score('Kc Qd Jh Ts 9c'));
    expect(cat('Ac 2c 3c 4c 5c')).toBe('straight flush');
  });
  it('flushes compare by kickers, pairs by kicker, two pair by best kicker', () => {
    expect(score('Ac 9c 7c 5c 3c')).toBeGreaterThan(score('Kc Qc Jc 9c 7c'));
    expect(score('Ac Kc 7c 5c 3c')).toBeGreaterThan(score('Ac Qc 7c 5c 3c'));
    expect(score('Kc Kd Ah 5s 3c')).toBeGreaterThan(score('Kc Kd Qh Js 9c'));
    expect(score('Kc Kd 5h 5s Ac')).toBeGreaterThan(score('Kc Kd 5h 5s Qc'));
  });
  it('picks the best five of seven', () => {
    expect(cat('Ah Kh 2h 7h 9h Td Tc')).toBe('flush');
    expect(cat('Ts Td 2s Jc Th Js Ah')).toBe('full house'); // JT on TT2JA... trips tens + pair jacks
    // JT on T-T-2-J-A beats 22 on the same board
    expect(score('Jd Tc Ts Th 2s Jc Ac')).toBeGreaterThan(score('2d 2c Ts Th 2h Jc Ac'));
    expect(cat('2c 2d 2h 2s Ac Kd Kh')).toBe('quads');
    expect(cat('3c 3d 4h 4s 5c 5d Kh')).toBe('two pair');
    expect(score('3c 3d 4h 4s 5c 5d Kh')).toBeGreaterThan(score('3c 3d 4h 4s 5c 5d 2h')); // the best kicker counts
    expect(score('3c 3d 4h 4s 5c 5d 2h')).toBe(score('3c 3d 4h 4s 5c 5d 2d'));
    expect(cat('2c 2d 2h 3c 3d 3h As')).toBe('full house');
  });
  it('board plays: equal scores', () => {
    const board = 'Ac Kd Qh Js Tc';
    expect(score(`${board} 2c 3d`)).toBe(score(`${board} 4c 5d`));
  });
  it('straight flush beats a higher flush in the same seven cards', () => {
    expect(cat('5h 6h 7h 8h 9h Ah Kh')).toBe('straight flush');
    expect(cat('6c 7c 8c 9c Tc 2d 3d')).toBe('straight flush');
  });
});

describe('exhaustive five-card check', () => {
  it('produces the known category counts over all 2,598,960 hands', () => {
    const deck = Array.from({ length: 52 }, (_, id) => ({
      rank: id % 13,
      suit: Math.floor(id / 13),
    }));
    const counts = new Array<number>(9).fill(0);
    const h: Card[] = new Array<Card>(5);
    for (let a = 0; a < 48; a++)
      for (let b = a + 1; b < 49; b++)
        for (let c = b + 1; c < 50; c++)
          for (let d = c + 1; d < 51; d++)
            for (let e = d + 1; e < 52; e++) {
              h[0] = deck[a] as Card;
              h[1] = deck[b] as Card;
              h[2] = deck[c] as Card;
              h[3] = deck[d] as Card;
              h[4] = deck[e] as Card;
              counts[evaluate(h).category]!++;
            }
    expect(counts).toEqual([1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 40]);
  }, 120_000);
});
