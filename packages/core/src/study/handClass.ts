import { cardToString, parseCard, type Card } from '../engine/cards';
import { pick, type Rng } from './random';

/** The 169 starting-hand classes: "AA", "AKs", "AKo". */
export const RANK_ORDER = 'AKQJT98765432';

export function classOf(a: Card, b: Card): string {
  const x = cardToString(a);
  const y = cardToString(b);
  const [hi, lo] =
    RANK_ORDER.indexOf(x[0] as string) <= RANK_ORDER.indexOf(y[0] as string) ? [x, y] : [y, x];
  if (hi[0] === lo[0]) return `${hi[0]}${lo[0]}`;
  return `${hi[0]}${lo[0]}${hi[1] === lo[1] ? 's' : 'o'}`;
}

/** Classes in grid order: row = first rank, column = second; suited above the diagonal. */
export function allClasses(): string[] {
  const out: string[] = [];
  for (let i = 0; i < 13; i++)
    for (let j = 0; j < 13; j++) {
      const a = RANK_ORDER[i] as string;
      const b = RANK_ORDER[j] as string;
      out.push(i === j ? a + b : i < j ? `${a}${b}s` : `${b}${a}o`);
    }
  return out;
}

export const classCombos = (cls: string): number =>
  cls.length === 2 ? 6 : cls.endsWith('s') ? 4 : 12;

const SUITS = ['s', 'h', 'd', 'c'] as const;

export function cardsForClass(cls: string, rng: Rng): [Card, Card] {
  const [first, second] = [cls[0] as string, cls[1] as string];
  const s1 = pick(SUITS, rng);
  const others = SUITS.filter((s) => s !== s1);
  const s2 = cls.length === 2 || cls.endsWith('o') ? pick(others, rng) : s1;
  return [parseCard(first + s1), parseCard(second + s2)];
}

/** Expands "22+, A2s+, KTs+, AJo+, T9s" into a set of classes. A "+" raises the second card up to just below the first. */
export function parseRange(text: string): Set<string> {
  const out = new Set<string>();
  for (const token of text.split(/[\s,]+/).filter(Boolean)) {
    const m = /^([AKQJT98765432])([AKQJT98765432])([so]?)(\+?)$/.exec(token);
    if (!m) throw new Error(`Cannot read range part "${token}"`);
    const [, a, b, kind, plus] = m as unknown as [string, string, string, string, string];
    const ia = RANK_ORDER.indexOf(a);
    const ib = RANK_ORDER.indexOf(b);
    if (a === b) {
      if (kind !== '') throw new Error(`A pair has no suited/offsuit part: "${token}"`);
      for (let i = plus ? 0 : ia; i <= ia; i++) out.add((RANK_ORDER[i] as string).repeat(2));
    } else {
      if (ia > ib) throw new Error(`Write the higher card first: "${token}"`);
      if (kind === '') throw new Error(`Say suited (s) or offsuit (o): "${token}"`);
      // second card goes from b upwards (towards the first card) when "+" is given
      for (let i = plus ? ia + 1 : ib; i <= ib; i++)
        out.add(`${a}${RANK_ORDER[i] as string}${kind}`);
    }
  }
  return out;
}
