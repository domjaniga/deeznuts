import { RANKS, parseCard, type Card } from './cards';
import { RANK_ORDER } from '../study/handClass';

export type Combo = readonly [Card, Card];

const R = '[2-9TJQKA]';
const idx = (r: string): number => RANK_ORDER.indexOf(r);
const rankChar = (i: number): string => RANK_ORDER[i] as string;
const key = (a: Card, b: Card): string =>
  `${Math.min(a.suit * 13 + a.rank, b.suit * 13 + b.rank)}-${Math.max(a.suit * 13 + a.rank, b.suit * 13 + b.rank)}`;

function classCombos(hi: number, lo: number, kind: 's' | 'o' | 'p'): Combo[] {
  const a = RANKS.indexOf(rankChar(hi));
  const b = RANKS.indexOf(rankChar(lo));
  const out: Combo[] = [];
  for (let s1 = 0; s1 < 4; s1++)
    for (let s2 = 0; s2 < 4; s2++) {
      if (kind === 'p' && !(s1 < s2)) continue;
      if (kind === 's' && s1 !== s2) continue;
      if (kind === 'o' && s1 === s2) continue;
      out.push([
        { rank: a, suit: s1 },
        { rank: b, suit: s2 },
      ]);
    }
  return out;
}

/** The ranks (as order indices) a "plus" or dash range covers, high first. */
function span(from: number, to: number): number[] {
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
}

/**
 * Expands range text such as "QQ+, AKs, AJo+, JJ-88, ATs-A7s, AK, AhKh" or "random" into every
 * two-card combination, leaving out combinations that use a dead card (card removal).
 */
export function expandRange(text: string, dead: readonly Card[] = []): Combo[] {
  const out = new Map<string, Combo>();
  const add = (cs: readonly Combo[]): void => {
    for (const c of cs) out.set(key(c[0], c[1]), c);
  };
  for (const token of text.split(/[\s,]+/).filter(Boolean)) {
    let m: RegExpExecArray | null;
    if (/^(random|any)$/i.test(token)) {
      for (let a = 0; a < 13; a++)
        for (let b = a; b < 13; b++)
          add(
            b === a
              ? classCombos(a, b, 'p')
              : [...classCombos(a, b, 's'), ...classCombos(a, b, 'o')],
          );
    } else if ((m = new RegExp(`^(${R})([shdc])(${R})([shdc])$`).exec(token))) {
      const a = parseCard((m[1] as string) + m[2]);
      const b = parseCard((m[3] as string) + m[4]);
      if (a.rank === b.rank && a.suit === b.suit)
        throw new Error(`"${token}" uses the same card twice`);
      out.set(key(a, b), [a, b]);
    } else if ((m = new RegExp(`^(${R})\\1(\\+)?$`).exec(token))) {
      const top = idx(m[1] as string);
      for (const i of span(top, m[2] ? 0 : top)) add(classCombos(i, i, 'p'));
    } else if ((m = new RegExp(`^(${R})\\1-(${R})\\2$`).exec(token))) {
      for (const i of span(idx(m[1] as string), idx(m[2] as string))) add(classCombos(i, i, 'p'));
    } else if ((m = new RegExp(`^(${R})(${R})([so]?)(\\+)?$`).exec(token)) && m[1] !== m[2]) {
      const hi = idx(m[1] as string);
      const lo = idx(m[2] as string);
      if (lo < hi) throw new Error(`Write the higher card first in "${token}"`);
      for (const l of span(lo, m[4] ? hi + 1 : lo)) addKinds(add, hi, l, m[3] as string);
    } else if (
      (m = new RegExp(`^(${R})(${R})([so]?)-(${R})(${R})([so]?)$`).exec(token)) &&
      m[1] === m[4] &&
      m[3] === m[6]
    ) {
      const hi = idx(m[1] as string);
      for (const l of span(idx(m[2] as string), idx(m[5] as string)))
        addKinds(add, hi, l, m[3] as string);
    } else throw new Error(`Cannot read "${token}" in the range`);
  }
  const deadKeys = new Set(dead.map((c) => c.suit * 13 + c.rank));
  return [...out.values()].filter(
    (c) => !deadKeys.has(c[0].suit * 13 + c[0].rank) && !deadKeys.has(c[1].suit * 13 + c[1].rank),
  );
}

function addKinds(add: (cs: readonly Combo[]) => void, hi: number, lo: number, kind: string): void {
  if (hi === lo) throw new Error('A pair has no suited or offsuit part');
  if (kind !== 'o') add(classCombos(hi, lo, 's'));
  if (kind !== 's') add(classCombos(hi, lo, 'o'));
}

/** Writes hand classes ("AA", "AKs", "AKo") back as short range text. */
export function formatRange(classes: readonly string[]): string {
  const set = new Set(classes);
  const parts: string[] = [];
  const pairs = [...Array(13).keys()].filter((i) => set.has(rankChar(i).repeat(2)));
  for (const run of runs(pairs)) {
    const top = rankChar(run[0] as number);
    const bottom = rankChar(run.at(-1) as number);
    parts.push(
      run.length === 1
        ? top + top
        : run[0] === 0
          ? `${bottom}${bottom}+`
          : `${top}${top}-${bottom}${bottom}`,
    );
  }
  for (let hi = 0; hi < 12; hi++) {
    const lows = (kind: string): number[] =>
      [...Array(13).keys()].filter(
        (l) => l > hi && set.has(`${rankChar(hi)}${rankChar(l)}${kind}`),
      );
    const s = lows('s');
    const o = lows('o');
    const both = s.filter((l) => o.includes(l));
    for (const [kind, list] of [
      ['', both],
      ['s', s.filter((l) => !both.includes(l))],
      ['o', o.filter((l) => !both.includes(l))],
    ] as const)
      for (const run of runs(list)) {
        const H = rankChar(hi);
        const top = rankChar(run[0] as number);
        const bottom = rankChar(run.at(-1) as number);
        parts.push(
          run.length === 1
            ? `${H}${top}${kind}`
            : run[0] === hi + 1
              ? `${H}${bottom}${kind}+`
              : `${H}${top}${kind}-${H}${bottom}${kind}`,
        );
      }
  }
  return parts.join(', ');
}

function runs(sorted: number[]): number[][] {
  const out: number[][] = [];
  for (const n of sorted) {
    const last = out.at(-1);
    if (last && (last.at(-1) as number) + 1 === n) last.push(n);
    else out.push([n]);
  }
  return out;
}
