import { describe, expect, it } from 'vitest';
import { buildHand, BB, type Seat, type Step } from '../../tests/helpers/handBuilder';
import { mulberry32 } from '../study/random';
import { adjustCurve, allinEV } from './allinEV';

const opts = { rng: mulberry32(7), samples: 20000 };
const heads = (hero: string, villain: string): Seat[] => [
  { name: 'Hero', position: 'BTN', cards: hero },
  { name: 'V', position: 'BB', cards: villain },
];
const ev = (hand: ReturnType<typeof buildHand>) => allinEV(hand, 'Hero', BB, opts);

describe('finding the all-in', () => {
  const flopJam: Step[] = [
    ['PRE', 'Hero', 'raise', 3],
    ['PRE', 'V', 'call'],
    ['FLOP', 'V', 'bet', 5],
    ['FLOP', 'Hero', 'allin', 97],
    ['FLOP', 'V', 'call'],
  ];
  it('99 against AA on Qs 9c Td: the hero is a big favourite (88.4%, checked against the heads-up engine) and EV is positive', () => {
    const hand = {
      ...buildHand(heads('9c 9d', 'Ac Ad'), flopJam, 'Qs 9s Td 2h 3c'),
      heroNet: -100 * BB,
    };
    const r = ev(hand)!;
    expect(r.street).toBe('FLOP');
    expect(r.exact).toBe(true);
    expect(r.heroEquity).toBeCloseTo(0.8838, 3);
    expect(r.evBB).toBeGreaterThan(70);
    expect(r.actualBB).toBeCloseTo(-100);
    expect(r.luckBB).toBeCloseTo(r.actualBB - r.evBB);
    expect(r.luckBB).toBeLessThan(-150);
    expect(r.potBB).toBeCloseTo(200);
  });
  it('winning an all-in as an underdog is good luck', () => {
    const hand = {
      ...buildHand(
        heads('Ac Kd', 'Qs Qh'),
        [
          ['PRE', 'Hero', 'allin', 100],
          ['PRE', 'V', 'call'],
        ],
        'Ks 7d 2c 9h 4s',
      ),
      heroNet: 100 * BB,
    };
    const r = ev(hand)!;
    expect(r.street).toBe('PRE');
    expect(r.exact).toBe(false);
    expect(r.heroEquity).toBeGreaterThan(0.4);
    expect(r.heroEquity).toBeLessThan(0.47);
    expect(r.luckBB).toBeGreaterThan(50);
  });
  it('has nothing to adjust when nobody was all-in', () => {
    const hand = buildHand(
      heads('Ac Kd', 'Qs Qh'),
      [
        ['PRE', 'Hero', 'raise', 3],
        ['PRE', 'V', 'call'],
        ['FLOP', 'V', 'check'],
        ['FLOP', 'Hero', 'bet', 4],
        ['FLOP', 'V', 'fold'],
      ],
      '2s 7h 3d',
    );
    expect(ev(hand)).toBeUndefined();
  });
  it('has nothing to adjust when the all-in was on the river', () => {
    const hand = buildHand(
      heads('Ac Kd', 'Qs Qh'),
      [
        ['PRE', 'Hero', 'raise', 3],
        ['PRE', 'V', 'call'],
        ['FLOP', 'V', 'check'],
        ['FLOP', 'Hero', 'check'],
        ['TURN', 'V', 'check'],
        ['TURN', 'Hero', 'check'],
        ['RIVER', 'V', 'bet', 5],
        ['RIVER', 'Hero', 'allin', 97],
        ['RIVER', 'V', 'call'],
      ],
      '2s 7h 3d 9c Jc',
    );
    expect(ev(hand)).toBeUndefined();
  });
  it('cannot be computed when the opponent never showed their cards', () => {
    const hand = buildHand(
      [
        { name: 'Hero', position: 'BTN', cards: 'Ac Kd' },
        { name: 'V', position: 'BB' },
      ],
      flopJam,
      'Qs 9s Td 2h 3c',
    );
    expect(ev(hand)).toBeUndefined();
  });
  it('is not for a hero who folded before the all-in', () => {
    const hand = buildHand(
      heads('Ac Kd', 'Qs Qh'),
      [
        ['PRE', 'Hero', 'raise', 3],
        ['PRE', 'V', 'raise', 10],
        ['PRE', 'Hero', 'fold'],
      ],
      '',
    );
    expect(ev(hand)).toBeUndefined();
  });
  it('uses the board that was out when the money went in, even if a call came later', () => {
    const turnJam: Step[] = [
      ['PRE', 'Hero', 'raise', 3],
      ['PRE', 'V', 'call'],
      ['FLOP', 'V', 'check'],
      ['FLOP', 'Hero', 'check'],
      ['TURN', 'V', 'allin', 97],
      ['TURN', 'Hero', 'call'],
    ];
    const hand = {
      ...buildHand(heads('Ac Kd', 'Qs Qh'), turnJam, 'Ks 7d 2c 9h 4s'),
      heroNet: 100 * BB,
    };
    const r = ev(hand)!;
    expect(r.street).toBe('TURN');
    expect(r.boardAtLock).toHaveLength(4);
    expect(r.exact).toBe(true);
  });
});

describe('EV5: multiway and side pots', () => {
  const seats3 = (h: string, a: string, b: string): Seat[] => [
    { name: 'Hero', position: 'BTN', cards: h, stack: 100 },
    { name: 'A', position: 'SB', cards: a, stack: 50 },
    { name: 'B', position: 'BB', cards: b, stack: 100 },
  ];
  const steps: Step[] = [
    ['PRE', 'A', 'allin', 50],
    ['PRE', 'B', 'allin', 100],
    ['PRE', 'Hero', 'call'],
  ];
  it('equities of all live hands add up to 100%', () => {
    const hand = {
      ...buildHand(seats3('Ac Ad', 'Kc Kd', 'Qc Qd'), steps, '2s 7h 3d 9c Jc'),
      heroNet: 150 * BB,
    };
    const r = ev(hand)!;
    expect(r.contenders).toHaveLength(3);
    expect(r.contenders.reduce((n, c) => n + c.equity, 0)).toBeCloseTo(1, 5);
    expect(r.heroEquity).toBeGreaterThan(0.6);
    expect(r.heroEquity).toBeLessThan(0.76);
  });
  it('the short stack cannot win the side pot, so the hero EV counts the layers', () => {
    const hand = {
      ...buildHand(seats3('Qc Qd', 'Ac Ad', 'Kc Kd'), steps, '2s 7h 3d 9c Jc'),
      heroNet: -100 * BB,
    };
    const r = ev(hand)!;
    // Hero (QQ) has ~12% of the 250 bb pot at most: well below the 100 bb invested.
    expect(r.evBB).toBeLessThan(-60);
    expect(r.potBB).toBeCloseTo(250);
  });
});

describe('EV4: the adjusted line', () => {
  const points = [
    { index: 1, handId: 'a', bb: 5 },
    { index: 2, handId: 'b', bb: -45 },
    { index: 3, handId: 'c', bb: -40 },
  ];
  it('equals the real line when there are no all-ins', () => {
    expect(adjustCurve(points, {})).toEqual(points);
  });
  it('takes the luck out from the hand it happened and keeps it out after', () => {
    const adj = adjustCurve(points, { b: -40 });
    expect(adj.map((p) => p.bb)).toEqual([5, -5, 0]);
  });
});
