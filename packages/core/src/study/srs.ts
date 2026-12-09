/** Spaced repetition (SM-2 style) with the clock passed in, so tests can use fake dates. */
const DAY = 86_400_000;
const STEPS = [1, 3, 7, 16];

export interface SrsState {
  /** Days until the next review. */
  interval: number;
  ease: number;
  /** Right answers in a row. */
  reps: number;
  /** Epoch ms when it is next due. */
  due: number;
}

export const newSrs = (): SrsState => ({ interval: 0, ease: 2.5, reps: 0, due: 0 });

export function review(state: SrsState | undefined, correct: boolean, now: Date): SrsState {
  const s = state ?? newSrs();
  if (!correct)
    return { interval: 1, ease: Math.max(1.3, s.ease - 0.2), reps: 0, due: now.getTime() + DAY };
  const reps = s.reps + 1;
  const interval =
    reps <= STEPS.length ? (STEPS[reps - 1] as number) : Math.round(s.interval * s.ease);
  return { interval, ease: s.ease, reps, due: now.getTime() + interval * DAY };
}
