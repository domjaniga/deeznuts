import type { Card } from '../../engine/cards';

/** One question of any of the plain-language quizzes (outs, odds, positions, terms). */
export type QuizInput =
  | { type: 'choice'; options: { id: string; label: string }[] }
  | { type: 'number'; unit: string; tolerance: number };

export interface QuizQuestion {
  id: string;
  prompt: string;
  /** Cards to show, if the question is about a hand. */
  hero?: Card[];
  board?: Card[];
  /** Extra facts to show under the prompt, e.g. the pot and the bet. */
  facts?: string[];
  input: QuizInput;
  /** Option id for a choice, the number for a number question. */
  answer: string | number;
  /** Other option ids that are also fine (a close decision). */
  accept?: string[];
  /** Shown after answering: why, in plain words. */
  explain: string[];
  /** Details for tests and for the page, not shown as such. */
  meta?: Record<string, string | number>;
}

export interface QuizGrade {
  correct: boolean;
  /** True when the answer is the exact one, not just an accepted or in-tolerance one. */
  exact: boolean;
}

export function gradeAnswer(q: QuizQuestion, given: string | number): QuizGrade {
  if (q.input.type === 'choice') {
    if (given === q.answer) return { correct: true, exact: true };
    return { correct: typeof given === 'string' && (q.accept ?? []).includes(given), exact: false };
  }
  if (typeof given !== 'number' || !Number.isFinite(given)) return { correct: false, exact: false };
  const diff = Math.abs(given - (q.answer as number));
  return { correct: diff <= q.input.tolerance + 1e-9, exact: diff < 0.5 };
}
