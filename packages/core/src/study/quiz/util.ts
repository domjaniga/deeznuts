import type { Rng } from '../random';

export const int = (rng: Rng, lo: number, hi: number): number =>
  lo + Math.floor(rng() * (hi - lo + 1));

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** n distinct values from the list, in random order. */
export const sample = <T>(items: readonly T[], n: number, rng: Rng): T[] =>
  shuffle(items, rng).slice(0, n);
