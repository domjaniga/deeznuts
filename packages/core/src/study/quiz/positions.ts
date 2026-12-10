import type { Position } from '../../model/types';
import type { Rng } from '../random';
import type { QuizQuestion } from './types';
import { int, sample } from './util';

/** Six-handed seats, in the order they act before the flop. */
export const SEATS: Position[] = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
const POSTFLOP: Position[] = ['SB', 'BB', 'UTG', 'HJ', 'CO', 'BTN'];

const PLAIN: Record<string, string> = {
  UTG: 'under the gun, first to act before the flop',
  HJ: 'hijack, two seats right of the button',
  CO: 'cutoff, the seat right of the button',
  BTN: 'the button, the dealer seat',
  SB: 'small blind, left of the button',
  BB: 'big blind, left of the small blind',
};
const label = (p: Position): string => `${p} (${PLAIN[p]})`;

/** The seat that acts last after the flop. */
export function inPosition(a: Position, b: Position): Position {
  return POSTFLOP.indexOf(a) > POSTFLOP.indexOf(b) ? a : b;
}

/** The seat that acts first before the flop. */
export function actsFirstPreflop(a: Position, b: Position): Position {
  return SEATS.indexOf(a) < SEATS.indexOf(b) ? a : b;
}

/** How many seats act after this one before the flop (the big blind acts last). */
export const playersAfter = (p: Position): number => SEATS.length - 1 - SEATS.indexOf(p);

const choice = (ids: Position[]): QuizQuestion['input'] => ({
  type: 'choice',
  options: ids.map((p) => ({ id: p, label: label(p) })),
});

function pair(rng: Rng): [Position, Position] {
  const [a, b] = sample(SEATS, 2, rng) as [Position, Position];
  return [a, b];
}

function inPositionQuestion(rng: Rng, i: number): QuizQuestion {
  const [a, b] = pair(rng);
  const winner = inPosition(a, b);
  const loser = winner === a ? b : a;
  return {
    id: `positions-inpos-${i}-${a}-${b}`,
    prompt: `Only you (${a}) and the ${b} see the flop. Who acts last on the flop, turn and river (who is "in position")?`,
    input: choice([a, b]),
    answer: winner,
    explain: [
      'After the flop the action starts with the small blind and goes round to the button, which acts last.',
      `So the ${winner} acts after the ${loser} and sees what they do first. Acting last is a big advantage.`,
    ],
    meta: { type: 'in-position', a, b },
  };
}

function firstPreflopQuestion(rng: Rng, i: number): QuizQuestion {
  const [a, b] = pair(rng);
  const first = actsFirstPreflop(a, b);
  return {
    id: `positions-first-${i}-${a}-${b}`,
    prompt: `Before the flop, who has to act first: the ${a} or the ${b}?`,
    input: choice([a, b]),
    answer: first,
    explain: [
      'Before the flop the order is UTG, hijack, cutoff, button, small blind, big blind.',
      `The ${first} comes earlier in that order, so they act first.`,
    ],
    meta: { type: 'first-preflop', a, b },
  };
}

function afterQuestion(rng: Rng, i: number): QuizQuestion {
  const pos = SEATS[int(rng, 0, SEATS.length - 1)] as Position;
  const n = playersAfter(pos);
  return {
    id: `positions-after-${i}-${pos}`,
    prompt: `You are on the ${pos}. Before the flop, how many players still act after you?`,
    input: { type: 'number', unit: 'players', tolerance: 0 },
    answer: n,
    explain: [
      'Six players act in this order before the flop: UTG, hijack, cutoff, button, small blind, big blind.',
      `After the ${pos} there ${n === 1 ? 'is' : 'are'} ${n} left${n === 0 ? ': the big blind acts last before the flop' : ''}. The fewer players behind you, the better.`,
    ],
    meta: { type: 'after', pos },
  };
}

const SEAT_FACTS: { q: string; a: Position; why: string }[] = [
  {
    q: 'Which seat is directly to the right of the button (one seat before it)?',
    a: 'CO',
    why: 'The cutoff sits right before the button.',
  },
  {
    q: 'Which seat is directly to the left of the button?',
    a: 'SB',
    why: 'The small blind is the first seat left of the dealer button.',
  },
  {
    q: 'Which seat posts the big blind?',
    a: 'BB',
    why: 'The big blind sits two seats left of the button, after the small blind.',
  },
  {
    q: 'Which seat acts first on the flop when everyone is still in the hand?',
    a: 'SB',
    why: 'After the flop the small blind acts first, because it is the first seat left of the button.',
  },
  {
    q: 'Which seat acts last on the flop, turn and river?',
    a: 'BTN',
    why: 'The button acts last after the flop, which is why it is the best seat.',
  },
  {
    q: 'Which seat is first to act before the flop in a six-player game?',
    a: 'UTG',
    why: 'Under the gun is the first seat left of the big blind.',
  },
];

function seatQuestion(rng: Rng, i: number): QuizQuestion {
  const f = SEAT_FACTS[int(rng, 0, SEAT_FACTS.length - 1)]!;
  const others = sample(
    SEATS.filter((s) => s !== f.a),
    3,
    rng,
  );
  const options = sample([f.a, ...others], 4, rng);
  return {
    id: `positions-seat-${i}-${f.a}-${f.q.length}`,
    prompt: f.q,
    input: choice(options),
    answer: f.a,
    explain: [f.why],
    meta: { type: 'seat', answerSeat: f.a },
  };
}

export function makePositionsQuiz(count: number, rng: Rng): QuizQuestion[] {
  const makers = [inPositionQuestion, firstPreflopQuestion, afterQuestion, seatQuestion];
  return Array.from({ length: count }, (_, i) =>
    (makers[i % 4] as typeof inPositionQuestion)(rng, i),
  );
}
