import { describe, expect, it } from 'vitest';
import { buildHand, type Seat, type Step } from '../../tests/helpers/handBuilder';
import { mulberry32 } from '../study/random';
import { reviewHand, type DecisionReview } from './review';

const seats = (
  cards: string,
  pos: Seat['position'] = 'BTN',
  vpos: Seat['position'] = 'BB',
  vcards?: string,
): Seat[] => [
  { name: 'Hero', position: pos, cards },
  { name: 'V', position: vpos, ...(vcards ? { cards: vcards } : {}) },
];
const review = (s: Seat[], steps: Step[], board = ''): DecisionReview[] =>
  reviewHand(buildHand(s, steps, board), 'Hero', 100, { rng: mulberry32(3), samples: 6000 });

const BOARD5 = 'Ks 7d 2c 9h 4s';
const river = (cards: string, vcards?: string) =>
  review(
    seats(cards, 'BTN', 'BB', vcards),
    [
      ['PRE', 'V', 'raise', 3],
      ['PRE', 'Hero', 'call'],
      ['FLOP', 'V', 'bet', 4],
      ['FLOP', 'Hero', 'call'],
      ['TURN', 'V', 'bet', 10],
      ['TURN', 'Hero', 'call'],
      ['RIVER', 'V', 'bet', 20],
      ['RIVER', 'Hero', 'call'],
    ],
    BOARD5,
  );

describe('review: facing a bet', () => {
  it('a river call with ten-high is -EV and a bad decision, with the price and equity shown', () => {
    const r = river('Tc 8c').at(-1)!;
    expect(r.street).toBe('RIVER');
    expect(r.actionText).toBe('Call 20.0 bb');
    expect(r.toCallBB).toBeCloseTo(20);
    expect(r.potBB).toBeCloseTo(54);
    expect(r.needPct).toBeCloseTo(27.0, 0);
    expect(r.equity!).toBeLessThan(0.15);
    expect(r.evBB!).toBeLessThan(0);
    expect(r.evLabel).toBe('-EV');
    expect(r.verdict).toBe('bad');
    expect(r.should).toMatch(/Fold/);
  });

  it('folding to a tiny bet into a big pot is a bad decision and says to call', () => {
    const [d] = review(
      seats('Ac Kd'),
      [
        ['PRE', 'Hero', 'raise', 10],
        ['PRE', 'V', 'call'],
        ['FLOP', 'V', 'bet', 1],
        ['FLOP', 'Hero', 'fold'],
      ],
      '2s 7h 3d',
    ).slice(-1);
    expect(d!.needPct).toBeCloseTo(4.5, 0);
    expect(d!.equity!).toBeGreaterThan(0.15);
    expect(d!.evLabel).toBe('+EV');
    expect(d!.verdict).toBe('bad');
    expect(d!.should).toMatch(/Call/);
  });

  it('calling that same bet is a good decision', () => {
    const d = review(
      seats('Ac Kd'),
      [
        ['PRE', 'Hero', 'raise', 10],
        ['PRE', 'V', 'call'],
        ['FLOP', 'V', 'bet', 1],
        ['FLOP', 'Hero', 'call'],
      ],
      '2s 7h 3d',
    ).at(-1)!;
    expect(d.verdict).toBe('good');
    expect(d.headline).toMatch(/Good/);
  });

  it('shows how the hero fares against the real hand when it was shown', () => {
    const r = river('Tc 8c', 'Kc Qd').at(-1)!;
    expect(r.equityVsActual).toBe(0);
    expect(river('Tc 8c').at(-1)!.equityVsActual).toBeUndefined();
  });
});

describe('review: preflop opening uses the chart', () => {
  const open = (cards: string, pos: Seat['position'], type: Step[2] = 'raise') =>
    review(seats(cards, pos, 'BB'), [['PRE', 'Hero', type, 3]])[0]!;
  it('raising AKo from UTG is good, 72o is outside the range, limping is bad', () => {
    expect(open('Ac Kd', 'UTG').verdict).toBe('good');
    const trash = open('7c 2d', 'UTG');
    expect(trash.verdict).toBe('bad');
    expect(trash.should).toMatch(/Fold/);
    const limp = review(seats('Qc Qd', 'BTN'), [
      ['PRE', 'V', 'postBB'],
      ['PRE', 'Hero', 'call'],
    ])[0]!;
    expect(limp.verdict).toBe('bad');
    expect(limp.should).toMatch(/Raise/);
    expect(open('Qc Qd', 'UTG').spot.join(' ')).toMatch(/chart/i);
  });
});

describe('review: betting and raising', () => {
  it('a value bet is not called wrong, and a bet is never given a made-up EV', () => {
    const d = review(
      seats('Ac 9d'),
      [
        ['PRE', 'Hero', 'raise', 3],
        ['PRE', 'V', 'call'],
        ['FLOP', 'V', 'check'],
        ['FLOP', 'Hero', 'bet', 4],
      ],
      '9s 7h 2d',
    ).at(-1)!;
    expect(d.kind).toBe('bet');
    expect(d.verdict).not.toBe('bad');
    expect(d.evBB).toBeUndefined();
  });
});

describe('review: explanations and flags', () => {
  it('every decision has a why, a what-to-do and a how-to-spot-it', () => {
    for (const d of river('Tc 8c')) {
      expect(d.why.length).toBeGreaterThan(0);
      expect(d.should.length).toBeGreaterThan(10);
      expect(d.spot.length).toBeGreaterThan(0);
      expect(['good', 'bad', 'close', 'neutral']).toContain(d.verdict);
    }
  });
  it('links the leak rules that fired on the same decision', () => {
    const d = river('Tc 8c').at(-1)!;
    expect(d.flagIds).toContain('L3');
    expect(d.why.join(' ')).toMatch(/no pair/i);
  });
  it('hands the hero did not play have no reviews', () => {
    expect(
      reviewHand(
        buildHand(
          [
            { name: 'Hero', position: 'BTN' },
            { name: 'V', position: 'BB' },
          ],
          [['PRE', 'Hero', 'raise', 3]],
        ),
        'Hero',
        100,
      ),
    ).toEqual([]);
  });
});
