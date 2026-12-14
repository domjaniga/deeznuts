import { describe, expect, it } from 'vitest';
import { buildHand, BB, type Seat, type Step } from '../../../tests/helpers/handBuilder';
import { cardToString } from '../../engine/cards';
import { reviewHand } from '../../analysis/review';
import { mulberry32 } from '../random';
import { gradeAnswer } from './types';
import { quizFromHand } from './flagged';

const seats: Seat[] = [
  { name: 'Hero', position: 'BTN', cards: 'Ac Kd' },
  { name: 'V', position: 'BB', cards: 'Qs Qd' },
];
const FLOP = '2s 7h 3d';
const cards = (heroLast: Step[], board = `${FLOP} 9c Jh`) => {
  const hand = buildHand(
    seats,
    [['PRE', 'Hero', 'raise', 10], ['PRE', 'V', 'call'], ['FLOP', 'V', 'bet', 1], ...heroLast],
    board,
  );
  const reviews = reviewHand(hand, 'Hero', BB, { rng: mulberry32(3), samples: 4000 });
  return quizFromHand(hand, 'Hero', reviews);
};

describe('M7.3: a quiz card from a flagged hand', () => {
  it('asks what to do at the decision, and the right answer follows the review', () => {
    const [q] = cards([['FLOP', 'Hero', 'fold']]);
    expect(q!.input.type).toBe('choice');
    expect(q!.answer).toBe('call'); // folding was a mistake: the price was tiny
    expect(gradeAnswer(q!, 'call').correct).toBe(true);
    expect(gradeAnswer(q!, 'fold').correct).toBe(false);
    expect(q!.explain.length).toBeGreaterThan(0);
  });
  it('a good call is the answer too', () => {
    const [q] = cards([['FLOP', 'Hero', 'call']]);
    expect(q!.answer).toBe('call');
  });
  it('shows only what was known at the decision: no turn or river, no villain cards', () => {
    const [q] = cards([['FLOP', 'Hero', 'fold']]);
    expect(q!.hero!.map(cardToString)).toEqual(['Ac', 'Kd']);
    expect(q!.board!.map(cardToString)).toEqual(['2s', '7h', '3d']);
    const shown = [q!.prompt, ...(q!.facts ?? [])].join(' ').toLowerCase();
    expect(shown).not.toMatch(/qs|qd|9c|jh/);
  });
  it('makes no card from a decision with no bet to face', () => {
    const hand = buildHand(
      seats,
      [
        ['PRE', 'Hero', 'raise', 3],
        ['PRE', 'V', 'call'],
        ['FLOP', 'V', 'check'],
        ['FLOP', 'Hero', 'bet', 2],
      ],
      FLOP,
    );
    const reviews = reviewHand(hand, 'Hero', BB, { rng: mulberry32(3), samples: 1000 });
    expect(quizFromHand(hand, 'Hero', reviews)).toEqual([]);
  });
});
