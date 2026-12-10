import type { Rng } from '../random';
import { GLOSSARY, type GlossaryEntry } from './glossary';
import { DRAW_KINDS, dealDraw, showCards, type DrawKind } from './outs';
import type { QuizQuestion } from './types';
import { int, sample, shuffle } from './util';

/** The terms for the glossary entry, with wrong answers taken from the same group where possible. */
function distractors(entry: GlossaryEntry, rng: Rng): GlossaryEntry[] {
  const same = GLOSSARY.filter((g) => g.group === entry.group && g.term !== entry.term);
  const rest = GLOSSARY.filter((g) => g.group !== entry.group);
  const near = sample(same, Math.min(2, same.length), rng);
  const far = sample(rest, 3 - near.length, rng);
  return [...near, ...far];
}

function meaningQuestion(entry: GlossaryEntry, i: number, rng: Rng): QuizQuestion {
  const options = shuffle([entry, ...distractors(entry, rng)], rng).map((g) => ({
    id: g.term,
    label: g.plain,
  }));
  return {
    id: `terms-meaning-${i}-${entry.term}`,
    prompt: `What does "${entry.term}" mean?`,
    input: { type: 'choice', options },
    answer: entry.term,
    explain: [
      `${entry.term}: ${entry.plain}`,
      ...(entry.example ? [`Example: ${entry.example}`] : []),
    ],
    meta: { type: 'meaning', term: entry.term },
  };
}

function nameQuestion(entry: GlossaryEntry, i: number, rng: Rng): QuizQuestion {
  const options = shuffle([entry, ...distractors(entry, rng)], rng).map((g) => ({
    id: g.term,
    label: g.term,
  }));
  return {
    id: `terms-name-${i}-${entry.term}`,
    prompt: `Which poker word means: "${entry.plain}"`,
    input: { type: 'choice', options },
    answer: entry.term,
    explain: [
      `${entry.term}: ${entry.plain}`,
      ...(entry.example ? [`Example: ${entry.example}`] : []),
    ],
    meta: { type: 'name', term: entry.term },
  };
}

const SPOT_KINDS: DrawKind[] = [
  'flush draw',
  'nut flush draw',
  'open-ended straight draw',
  'gutshot',
  'flush draw + open-ended',
  'flush draw + gutshot',
  'two overcards',
  'pocket pair',
];

function spotQuestion(i: number, rng: Rng): QuizQuestion {
  const kind = SPOT_KINDS[int(rng, 0, SPOT_KINDS.length - 1)] as DrawKind;
  const d = dealDraw(kind, rng() < 0.65 ? 'FLOP' : 'TURN', rng);
  const wrong = sample(
    SPOT_KINDS.filter((k) => k !== kind),
    3,
    rng,
  );
  const options = shuffle([kind, ...wrong], rng).map((k) => ({
    id: k,
    label: DRAW_KINDS[k].label,
  }));
  const info = DRAW_KINDS[kind];
  return {
    id: `terms-spot-${i}-${showCards(d.hole)}-${showCards(d.board)}`.replace(/ /g, ''),
    prompt: `You hold ${showCards(d.hole)} and the board is ${showCards(d.board)}. What do you have?`,
    hero: d.hole,
    board: d.board,
    input: { type: 'choice', options },
    answer: kind,
    explain: [`${info.label}: ${info.plain}.`, `${info.how} That is ${info.outs} outs.`],
    meta: { type: 'spot', kind },
  };
}

export function makeTermsQuiz(count: number, rng: Rng): QuizQuestion[] {
  const order = shuffle(GLOSSARY, rng);
  let next = 0;
  const take = (): GlossaryEntry => order[next++ % order.length] as GlossaryEntry;
  return Array.from({ length: count }, (_, i) => {
    if (i % 3 === 0) return meaningQuestion(take(), i, rng);
    if (i % 3 === 1) return nameQuestion(take(), i, rng);
    return spotQuestion(i, rng);
  });
}
