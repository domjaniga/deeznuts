import { describe, expect, it } from 'vitest';
import { cardToString, type Card } from '../../engine/cards';
import { mulberry32 } from '../random';
import {
  DRAW_KINDS,
  actsFirstPreflop,
  dealDraw,
  drawOuts,
  gradeAnswer,
  hitChance,
  identifyDraw,
  inPosition,
  makeOddsQuiz,
  makeOutsQuiz,
  makePositionsQuiz,
  makeQuiz,
  makeTermsQuiz,
  oddsDecision,
  playersAfter,
  priceNeeded,
  GLOSSARY,
  QUIZ_TOPICS,
  type DrawKind,
  type QuizQuestion,
} from './index';

const KINDS = Object.keys(DRAW_KINDS) as DrawKind[];
const ids = (cards: readonly Card[]): string[] => cards.map(cardToString);

describe('dealing draws', () => {
  for (const kind of KINDS) {
    it(`${kind}: the brute-force count matches the textbook number on 40 deals`, () => {
      const rng = mulberry32(11);
      for (let i = 0; i < 40; i++) {
        const street = i % 2 === 0 ? 'FLOP' : 'TURN';
        const d = dealDraw(kind, street, rng);
        expect(d.hole).toHaveLength(2);
        expect(d.board).toHaveLength(street === 'FLOP' ? 3 : 4);
        expect(new Set(ids([...d.hole, ...d.board])).size).toBe(d.hole.length + d.board.length);
        expect(d.outs).toHaveLength(DRAW_KINDS[kind].outs);
        expect(identifyDraw(d.hole, d.board)).toBe(kind);
      }
    });
  }
  it('is repeatable for the same seed', () => {
    const a = dealDraw('gutshot', 'FLOP', mulberry32(5));
    const b = dealDraw('gutshot', 'FLOP', mulberry32(5));
    expect(ids(a.hole)).toEqual(ids(b.hole));
    expect(ids(a.board)).toEqual(ids(b.board));
  });
  it('never gives a made hand for a draw', () => {
    const d = dealDraw('flush draw', 'TURN', mulberry32(2));
    expect(drawOuts(d.hole, d.board).flush).toHaveLength(9);
  });
});

describe('hit chance', () => {
  it('matches the exact figures', () => {
    expect(hitChance(9, 3)).toBeCloseTo(34.97, 1);
    expect(hitChance(9, 4)).toBeCloseTo(19.57, 1);
    expect(hitChance(15, 3)).toBeCloseTo(54.1, 1);
    expect(hitChance(4, 4)).toBeCloseTo(8.7, 1);
    expect(hitChance(0, 3)).toBe(0);
  });
});

const checkQuiz = (quiz: QuizQuestion[], n: number): void => {
  expect(quiz).toHaveLength(n);
  expect(new Set(quiz.map((q) => q.id)).size).toBe(n);
  for (const q of quiz) {
    expect(q.prompt.length).toBeGreaterThan(10);
    expect(q.explain.length).toBeGreaterThan(0);
    if (q.input.type === 'choice') {
      const optionIds = q.input.options.map((o) => o.id);
      expect(new Set(optionIds).size).toBe(optionIds.length);
      expect(optionIds).toContain(q.answer);
      for (const a of q.accept ?? []) expect(optionIds).toContain(a);
    } else {
      expect(typeof q.answer).toBe('number');
    }
  }
};

describe('outs quiz', () => {
  const quiz = makeOutsQuiz(30, mulberry32(3));
  it('makes the asked number of well-formed questions', () => checkQuiz(quiz, 30));
  it('count questions: the answer is the real number of outs', () => {
    const counts = quiz.filter((q) => q.meta?.['type'] === 'count');
    expect(counts.length).toBeGreaterThan(5);
    for (const q of counts) {
      const kind = identifyDraw(q.hero!, q.board!)!;
      expect(q.answer).toBe(DRAW_KINDS[kind].outs);
      expect(q.input).toMatchObject({ type: 'number', tolerance: 0 });
      expect(q.explain.join(' ')).toMatch(/outs/i);
    }
  });
  it('percent questions: the answer is the exact chance and the rule of 4 and 2 is explained', () => {
    const pcts = quiz.filter((q) => q.meta?.['type'] === 'percent');
    expect(pcts.length).toBeGreaterThan(5);
    for (const q of pcts) {
      const outs = q.meta!['outs'] as number;
      const board = q.meta!['board'] as number;
      expect(q.answer as number).toBeCloseTo(hitChance(outs, board), 5);
      expect(q.input).toMatchObject({ type: 'number', tolerance: 3 });
      expect(q.explain.join(' ')).toMatch(board === 3 ? /× 4/ : /× 2/);
    }
  });
  it('is repeatable', () => {
    expect(makeOutsQuiz(5, mulberry32(9)).map((q) => q.id)).toEqual(
      makeOutsQuiz(5, mulberry32(9)).map((q) => q.id),
    );
  });
});

describe('price and decisions', () => {
  it('the price is call ÷ (pot after the bet + call)', () => {
    expect(priceNeeded(12, 6)).toBeCloseTo(0.25);
    expect(priceNeeded(12, 4)).toBeCloseTo(0.2);
    expect(priceNeeded(12, 12)).toBeCloseTo(1 / 3);
    expect(priceNeeded(12, 24)).toBeCloseTo(0.4);
  });
  it('a flush draw facing a half-pot bet with one card to come is a fold, but a call all-in on the flop', () => {
    expect(oddsDecision({ outs: 9, boardCount: 3, allIn: false, pot: 12, bet: 6 }).answer).toBe(
      'fold',
    );
    expect(oddsDecision({ outs: 9, boardCount: 3, allIn: true, pot: 12, bet: 6 }).answer).toBe(
      'call',
    );
  });
  it('counts only the next card unless the money is all in, and the river card on the turn', () => {
    expect(
      oddsDecision({ outs: 9, boardCount: 3, allIn: false, pot: 12, bet: 6 }).chance,
    ).toBeCloseTo(hitChance(9, 4), 0);
    expect(
      oddsDecision({ outs: 9, boardCount: 4, allIn: false, pot: 12, bet: 6 }).chance,
    ).toBeCloseTo(19.57, 1);
  });
  it('a result within two points of the price is close and either answer is fine', () => {
    const d = oddsDecision({ outs: 8, boardCount: 4, allIn: false, pot: 12, bet: 4 }); // 17.4% against 20%
    expect(['close', 'fold']).toContain(d.answer);
    const near = oddsDecision({ outs: 9, boardCount: 4, allIn: false, pot: 12, bet: 4 }); // 19.6% against 20%
    expect(near.answer).toBe('close');
  });
  const quiz = makeOddsQuiz(24, mulberry32(4));
  it('makes well-formed questions', () => checkQuiz(quiz, 24));
  it('price questions have the right number', () => {
    const price = quiz.filter((q) => q.meta?.['type'] === 'price');
    expect(price.length).toBeGreaterThan(3);
    for (const q of price) {
      expect(q.answer as number).toBeCloseTo(
        priceNeeded(q.meta!['pot'] as number, q.meta!['bet'] as number) * 100,
        5,
      );
      expect(q.input).toMatchObject({ type: 'number', tolerance: 2 });
    }
  });
  it('decision questions are consistent with the cards and the price', () => {
    const decisions = quiz.filter((q) => q.meta?.['type'] === 'decision');
    expect(decisions.length).toBeGreaterThan(5);
    for (const q of decisions) {
      const kind = identifyDraw(q.hero!, q.board!)!;
      const d = oddsDecision({
        outs: DRAW_KINDS[kind].outs,
        boardCount: q.board!.length,
        allIn: q.meta!['allIn'] === 1,
        pot: q.meta!['pot'] as number,
        bet: q.meta!['bet'] as number,
      });
      if (d.answer === 'close') expect(['call', 'fold']).toContain(q.answer);
      else expect(q.answer).toBe(d.answer);
      expect(q.facts!.join(' ')).toMatch(/pot/i);
    }
  });
});

describe('positions', () => {
  it('who is in position after the flop', () => {
    expect(inPosition('BTN', 'BB')).toBe('BTN');
    expect(inPosition('BB', 'SB')).toBe('BB');
    expect(inPosition('CO', 'BTN')).toBe('BTN');
    expect(inPosition('UTG', 'SB')).toBe('UTG');
    expect(inPosition('HJ', 'CO')).toBe('CO');
  });
  it('who acts first before the flop', () => {
    expect(actsFirstPreflop('UTG', 'BTN')).toBe('UTG');
    expect(actsFirstPreflop('SB', 'BB')).toBe('SB');
    expect(actsFirstPreflop('BTN', 'SB')).toBe('BTN');
    expect(actsFirstPreflop('BB', 'CO')).toBe('CO');
  });
  it('how many players still act after you before the flop', () => {
    expect(playersAfter('UTG')).toBe(5);
    expect(playersAfter('BTN')).toBe(2);
    expect(playersAfter('SB')).toBe(1);
    expect(playersAfter('BB')).toBe(0);
  });
  const quiz = makePositionsQuiz(24, mulberry32(6));
  it('makes well-formed questions with short explanations', () => checkQuiz(quiz, 24));
  it('the answers agree with the order of play', () => {
    for (const q of quiz.filter((x) => x.meta?.['type'] === 'in-position')) {
      expect(q.answer).toBe(inPosition(q.meta!['a'] as never, q.meta!['b'] as never));
    }
    for (const q of quiz.filter((x) => x.meta?.['type'] === 'first-preflop')) {
      expect(q.answer).toBe(actsFirstPreflop(q.meta!['a'] as never, q.meta!['b'] as never));
    }
    for (const q of quiz.filter((x) => x.meta?.['type'] === 'after')) {
      expect(q.answer).toBe(playersAfter(q.meta!['pos'] as never));
    }
  });
  it('covers more than one kind of question', () => {
    expect(new Set(quiz.map((q) => q.meta?.['type'])).size).toBeGreaterThanOrEqual(3);
  });
});

describe('poker terms', () => {
  it('has a plain-language glossary with the words you asked about', () => {
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(30);
    expect(new Set(GLOSSARY.map((g) => g.term)).size).toBe(GLOSSARY.length);
    const names = GLOSSARY.map((g) => g.term.toLowerCase()).join(' | ');
    for (const word of [
      'gutshot',
      'nut flush draw',
      'open-ended straight draw',
      'flush draw',
      'outs',
      'overcards',
      'backdoor',
      'pot odds',
      'equity',
      'kicker',
      'implied odds',
      'semi-bluff',
      'c-bet',
      '3-bet',
      'limp',
    ])
      expect(names).toContain(word);
    for (const g of GLOSSARY) {
      expect(g.plain.length).toBeGreaterThan(25);
      expect(g.plain).not.toMatch(new RegExp(`^${g.term}\\b`, 'i'));
    }
  });
  const quiz = makeTermsQuiz(30, mulberry32(8));
  it('makes well-formed questions', () => checkQuiz(quiz, 30));
  it('meaning questions have one right definition and three different wrong ones', () => {
    const meaning = quiz.filter((q) => q.meta?.['type'] === 'meaning');
    expect(meaning.length).toBeGreaterThan(5);
    for (const q of meaning) {
      expect(q.input.type === 'choice' && q.input.options).toHaveLength(4);
      const entry = GLOSSARY.find((g) => g.term === q.meta!['term'])!;
      const right = (q.input as { options: { id: string; label: string }[] }).options.find(
        (o) => o.id === q.answer,
      )!;
      expect(right.label).toBe(entry.plain);
    }
  });
  it('name-the-term questions hide the term in the question', () => {
    const name = quiz.filter((q) => q.meta?.['type'] === 'name');
    expect(name.length).toBeGreaterThan(5);
    for (const q of name) {
      const entry = GLOSSARY.find((g) => g.term === q.meta!['term'])!;
      expect(q.prompt.toLowerCase()).not.toContain(entry.term.toLowerCase());
    }
  });
  it('spot-the-draw questions name the draw that is really there', () => {
    const spot = quiz.filter((q) => q.meta?.['type'] === 'spot');
    expect(spot.length).toBeGreaterThan(5);
    for (const q of spot) expect(q.answer).toBe(identifyDraw(q.hero!, q.board!));
  });
});

describe('all quizzes and grading', () => {
  it('has the four topics', () => {
    expect(QUIZ_TOPICS.map((t) => t.id)).toEqual(['outs', 'odds', 'positions', 'terms']);
    for (const t of QUIZ_TOPICS) checkQuiz(makeQuiz(t.id, 10, mulberry32(1)), 10);
  });
  it('grades a choice, an accepted alternative and a number with tolerance', () => {
    const base = { id: 'x', prompt: 'a long enough prompt', explain: ['e'] };
    const choice: QuizQuestion = {
      ...base,
      input: {
        type: 'choice',
        options: [
          { id: 'a', label: 'A' },
          { id: 'b', label: 'B' },
        ],
      },
      answer: 'a',
      accept: ['b'],
    };
    expect(gradeAnswer(choice, 'a')).toEqual({ correct: true, exact: true });
    expect(gradeAnswer(choice, 'b')).toEqual({ correct: true, exact: false });
    const number: QuizQuestion = {
      ...base,
      input: { type: 'number', unit: '%', tolerance: 3 },
      answer: 35,
    };
    expect(gradeAnswer(number, 35)).toEqual({ correct: true, exact: true });
    expect(gradeAnswer(number, 37)).toEqual({ correct: true, exact: false });
    expect(gradeAnswer(number, 39).correct).toBe(false);
    expect(gradeAnswer(number, Number.NaN).correct).toBe(false);
  });
});
