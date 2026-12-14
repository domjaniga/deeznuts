import { expandRange, formatRange } from '../engine/ranges';
import { allClasses, classCombos, classOf, RANK_ORDER } from './handClass';

/** A range on the 13x13 grid: hand class ("AA", "AKs", "AKo") to weight 1-100 (absent = 0). */
export type Grid = Readonly<Record<string, number>>;

/** Combos in the range; 50% on AKo counts as 6. */
export function comboCount(grid: Grid): number {
  let n = 0;
  for (const [cls, w] of Object.entries(grid)) n += (classCombos(cls) * w) / 100;
  return n;
}

const position = (cls: string): [number, number] => {
  const a = RANK_ORDER.indexOf(cls[0] as string);
  const b = RANK_ORDER.indexOf(cls[1] as string);
  // Pairs on the diagonal, suited above it (row = higher rank), offsuit below.
  return cls.endsWith('o') ? [b, a] : [a, b];
};

/** Sets the weight of every cell in the rectangle between two cells; weight 0 erases. */
export function paintRect(grid: Grid, from: string, to: string, weight: number): Grid {
  const [r1, c1] = position(from);
  const [r2, c2] = position(to);
  const out: Record<string, number> = { ...grid };
  for (const cls of allClasses()) {
    const [r, c] = position(cls);
    if (r < Math.min(r1, r2) || r > Math.max(r1, r2)) continue;
    if (c < Math.min(c1, c2) || c > Math.max(c1, c2)) continue;
    if (weight > 0) out[cls] = weight;
    else delete out[cls];
  }
  return out;
}

const SPECIFIC = /^[AKQJT2-9][shdc][AKQJT2-9][shdc]$/;

/**
 * Reads range text into the grid. Same syntax as the calculator (pairs, "+", dashes, suited and
 * offsuit, "random"), plus an optional weight after a colon: "AKo:50". The grid shows whole hand
 * classes, so a single suited combo like AhKh is refused rather than widened silently.
 */
export function gridFromText(text: string): Grid {
  const out: Record<string, number> = {};
  for (const raw of text.split(/[\s,]+/).filter(Boolean)) {
    const [token, w, extra] = raw.split(':') as [string, string | undefined, string | undefined];
    if (extra !== undefined) throw new Error(`Cannot read "${raw}".`);
    const weight = w === undefined ? 100 : Number(w);
    if (!Number.isFinite(weight) || weight <= 0 || weight > 100)
      throw new Error(`A weight must be between 0 and 100: "${raw}".`);
    if (SPECIFIC.test(token))
      throw new Error(`The grid shows whole hand classes; "${token}" is one specific combo.`);
    const combos = expandRange(token);
    if (combos.length === 0) throw new Error(`Cannot read "${raw}".`);
    for (const [a, b] of combos) out[classOf(a, b)] = weight;
  }
  return out;
}

/** The shortest text for the grid; the inverse of {@link gridFromText}. */
export function gridToText(grid: Grid): string {
  const byWeight = new Map<number, string[]>();
  for (const [cls, w] of Object.entries(grid))
    if (w > 0) byWeight.set(w, [...(byWeight.get(w) ?? []), cls]);
  const parts: string[] = [];
  for (const w of [...byWeight.keys()].sort((a, b) => b - a)) {
    const text = formatRange(byWeight.get(w) as string[]);
    parts.push(...(w === 100 ? text.split(', ') : text.split(', ').map((t) => `${t}:${w}`)));
  }
  return parts.filter(Boolean).join(', ');
}
