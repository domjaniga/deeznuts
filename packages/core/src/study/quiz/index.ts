import type { Rng } from '../random';
import { makeOddsQuiz } from './odds';
import { makeOutsQuiz } from './outs';
import { makePositionsQuiz } from './positions';
import { makeTermsQuiz } from './terms';
import type { QuizQuestion } from './types';

export * from './types';
export * from './outs';
export * from './odds';
export * from './positions';
export * from './glossary';
export * from './terms';
export * from './flagged';

export type QuizTopic = 'outs' | 'odds' | 'positions' | 'terms';

export const QUIZ_TOPICS: { id: QuizTopic; title: string; intro: string }[] = [
  {
    id: 'outs',
    title: 'Count outs',
    intro: 'Count the cards that complete your draw, then turn outs into a percentage.',
  },
  {
    id: 'odds',
    title: 'Odds vs outs',
    intro: 'Compare the price of a bet with your chance of hitting, then call or fold.',
  },
  {
    id: 'positions',
    title: 'Positions',
    intro: 'Learn the seats: who acts first, who acts last, and why it matters.',
  },
  {
    id: 'terms',
    title: 'Poker terms',
    intro: 'Test the words: gutshot, nut flush draw, open-ended, equity and more.',
  },
];

export function makeQuiz(topic: QuizTopic, count: number, rng: Rng): QuizQuestion[] {
  switch (topic) {
    case 'outs':
      return makeOutsQuiz(count, rng);
    case 'odds':
      return makeOddsQuiz(count, rng);
    case 'positions':
      return makePositionsQuiz(count, rng);
    case 'terms':
      return makeTermsQuiz(count, rng);
  }
}
