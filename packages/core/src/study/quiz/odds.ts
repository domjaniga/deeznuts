import type { Rng } from '../random';
import { DRAW_KINDS, dealDraw, hitChance, showCards, withArticle, type DrawKind } from './outs';
import type { QuizQuestion } from './types';
import { int } from './util';

/** Share of the time you must win to break even when calling `bet` into `pot` (the pot before the bet). */
export const priceNeeded = (pot: number, bet: number): number => bet / (pot + 2 * bet);

export interface DecisionInput {
  outs: number;
  /** Board cards showing: 3 on the flop, 4 on the turn. */
  boardCount: number;
  /** All in: no more betting, so you will see every card still to come. */
  allIn: boolean;
  /** Pot before the bet. */
  pot: number;
  bet: number;
}

export interface Decision {
  /** Your chance to hit, in percent, for the cards you will really get to see. */
  chance: number;
  /** The break-even chance, in percent. */
  need: number;
  cardsLeft: 1 | 2;
  answer: 'call' | 'fold' | 'close';
  diff: number;
}

/** Within this many points of the price the answer is "close": either choice is fine. */
const CLOSE = 2;

export function oddsDecision(d: DecisionInput): Decision {
  const cardsLeft = d.allIn && d.boardCount === 3 ? 2 : 1;
  const chance = cardsLeft === 2 ? hitChance(d.outs, 3) : (d.outs / (52 - 2 - d.boardCount)) * 100;
  const need = priceNeeded(d.pot, d.bet) * 100;
  const diff = chance - need;
  return {
    chance,
    need,
    cardsLeft,
    diff,
    answer: diff >= CLOSE ? 'call' : diff <= -CLOSE ? 'fold' : 'close',
  };
}

const FRACTIONS: [number, string][] = [
  [1 / 3, 'a third of the pot'],
  [1 / 2, 'half the pot'],
  [2 / 3, 'two thirds of the pot'],
  [1, 'the whole pot'],
  [2, 'twice the pot'],
];
const POTS = [6, 12, 18, 24, 30];

const pick = <T>(items: readonly T[], rng: Rng): T => items[int(rng, 0, items.length - 1)] as T;

export function priceQuestion(rng: Rng, index: number): QuizQuestion {
  const pot = pick(POTS, rng);
  const [fraction, words] = pick(FRACTIONS, rng);
  const bet = Math.round(pot * fraction);
  const need = priceNeeded(pot, bet) * 100;
  return {
    id: `odds-price-${index}-${pot}-${bet}`,
    prompt: `The pot is ${pot} bb and your opponent bets ${bet} bb (${words}). What chance, in percent, must you have to break even by calling?`,
    facts: [`Pot before the bet: ${pot} bb`, `Bet you must call: ${bet} bb`],
    input: { type: 'number', unit: '%', tolerance: 2 },
    answer: need,
    explain: [
      `After their bet the pot is ${pot + bet} bb. Your call of ${bet} bb makes it ${pot + 2 * bet} bb.`,
      `You need ${bet} ÷ ${pot + 2 * bet} = ${need.toFixed(1)}%.`,
      'Shortcuts: a half-pot bet needs 25%, a pot-sized bet needs 33%, a double-pot bet needs 40%.',
    ],
    meta: { type: 'price', pot, bet },
  };
}

const DECISION_KINDS: DrawKind[] = [
  'flush draw',
  'nut flush draw',
  'open-ended straight draw',
  'gutshot',
  'flush draw + open-ended',
  'flush draw + gutshot',
  'two overcards',
  'pocket pair',
];

export function decisionQuestion(rng: Rng, index: number): QuizQuestion {
  const kind = pick(DECISION_KINDS, rng);
  const street = rng() < 0.6 ? 'FLOP' : 'TURN';
  const d = dealDraw(kind, street, rng);
  const pot = pick(POTS, rng);
  const [fraction] = pick(FRACTIONS, rng);
  const bet = Math.round(pot * fraction);
  const allIn = street === 'FLOP' && rng() < 0.25;
  const outs = DRAW_KINDS[kind].outs;
  const r = oddsDecision({ outs, boardCount: d.board.length, allIn, pot, bet });
  const answer = r.answer === 'close' ? (r.diff >= 0 ? 'call' : 'fold') : r.answer;
  const info = DRAW_KINDS[kind];
  return {
    id: `odds-decision-${index}-${showCards(d.hole)}-${showCards(d.board)}-${pot}-${bet}`.replace(
      / /g,
      '',
    ),
    prompt: `You hold ${showCards(d.hole)} on a board of ${showCards(d.board)}. Do you call or fold?`,
    hero: d.hole,
    board: d.board,
    facts: [
      `Pot before the bet: ${pot} bb`,
      `Your opponent bets: ${bet} bb${allIn ? ' and is all in' : ''}`,
      allIn
        ? 'They are all in, so there is no more betting: you will see every card still to come.'
        : 'More betting is possible, so count only the next card.',
    ],
    input: {
      type: 'choice',
      options: [
        { id: 'call', label: 'Call' },
        { id: 'fold', label: 'Fold' },
      ],
    },
    answer,
    ...(r.answer === 'close' ? { accept: ['call', 'fold'] } : {}),
    explain: [
      `You have ${withArticle(info.label.toLowerCase())}: ${info.outs} outs.`,
      `Chance to hit with ${r.cardsLeft === 2 ? 'two cards to come' : 'one card to come'}: about ${r.chance.toFixed(0)}%.`,
      `Price: ${bet} ÷ ${pot + 2 * bet} = ${r.need.toFixed(0)}% needed.`,
      r.answer === 'close'
        ? 'These are within 2 points, so this is a close decision. Extra value you win when you hit (implied odds) can tip it to a call.'
        : r.answer === 'call'
          ? `${r.chance.toFixed(0)}% is more than ${r.need.toFixed(0)}%, so calling makes money over time.`
          : `${r.chance.toFixed(0)}% is less than ${r.need.toFixed(0)}%, so calling loses money over time.`,
    ],
    meta: { type: 'decision', pot, bet, allIn: allIn ? 1 : 0, outs },
  };
}

export function makeOddsQuiz(count: number, rng: Rng): QuizQuestion[] {
  return Array.from({ length: count }, (_, i) =>
    i % 5 < 2 ? priceQuestion(rng, i) : decisionQuestion(rng, i),
  );
}
