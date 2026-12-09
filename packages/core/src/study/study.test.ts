import { describe, expect, it } from 'vitest';
import { cardToString, parseCard } from '../engine/cards';
import { allClasses, classCombos, classOf, parseRange, cardsForClass } from './handClass';
import { RFI_CHARTS, RFI_POSITIONS, chartFor } from './rfiCharts';
import { lookup, validateChart, bestAction, type Chart } from './charts';
import { mulberry32 } from './random';
import { grade, makeQuestion, makeSession } from './drill';
import { newSrs, review } from './srs';

const DAY = 86_400_000;

describe('hand classes', () => {
  it('there are 169 classes and 1326 combos', () => {
    const all = allClasses();
    expect(all).toHaveLength(169);
    expect(new Set(all).size).toBe(169);
    expect(all.reduce((n, c) => n + classCombos(c), 0)).toBe(1326);
  });
  it('names a hand by its class', () => {
    expect(classOf(parseCard('Ah'), parseCard('Kh'))).toBe('AKs');
    expect(classOf(parseCard('Kd'), parseCard('As'))).toBe('AKo');
    expect(classOf(parseCard('7c'), parseCard('7d'))).toBe('77');
    expect(classOf(parseCard('Td'), parseCard('9d'))).toBe('T9s');
  });
  it('builds real cards for a class', () => {
    const rng = mulberry32(1);
    for (const c of allClasses()) {
      const [a, b] = cardsForClass(c, rng);
      expect(cardToString(a)).not.toBe(cardToString(b));
      expect(classOf(a, b)).toBe(c);
    }
  });
});

describe('range text', () => {
  it('expands pairs, suited and offsuit plus-ranges and single hands', () => {
    expect(parseRange('22+').size).toBe(13);
    expect(parseRange('77+').size).toBe(8);
    expect([...parseRange('A2s+')].sort()).toHaveLength(12);
    expect([...parseRange('AJo+')].sort()).toEqual(['AJo', 'AKo', 'AQo']);
    expect([...parseRange('KTs+')].sort()).toEqual(['KJs', 'KQs', 'KTs']);
    expect([...parseRange('T9s, 98s')].sort()).toEqual(['98s', 'T9s']);
  });
  it('rejects nonsense', () => {
    expect(() => parseRange('AKx')).toThrow();
    expect(() => parseRange('KAs')).toThrow();
    expect(() => parseRange('')).not.toThrow();
  });
});

describe('TR1: chart validation', () => {
  it('every shipped chart is valid and covers all 169 hands', () => {
    expect(RFI_POSITIONS).toEqual(['UTG', 'HJ', 'CO', 'BTN', 'SB']);
    for (const chart of RFI_CHARTS) {
      expect(validateChart(chart), chart.id).toEqual([]);
      expect(Object.keys(chart.hands)).toHaveLength(169);
    }
  });
  it('reports gaps, bad sums and out-of-range frequencies', () => {
    const base = chartFor('CO');
    const broken: Chart = {
      ...base,
      hands: {
        ...base.hands,
        AA: { raise: 50, limp: 0, fold: 40 },
        KK: { raise: 120, limp: -20, fold: 0 },
      },
    };
    delete (broken.hands as Record<string, unknown>)['72o'];
    const errors = validateChart(broken).join('\n');
    expect(errors).toMatch(/72o/);
    expect(errors).toMatch(/AA/);
    expect(errors).toMatch(/KK/);
  });
});

describe('opening ranges from the study guide', () => {
  const act = (pos: Parameters<typeof chartFor>[0], hand: string) =>
    bestAction(lookup(chartFor(pos), hand));
  it('never limps with anything', () => {
    for (const c of RFI_CHARTS) for (const h of allClasses()) expect(lookup(c, h).limp).toBe(0);
  });
  it('UTG and HJ', () => {
    for (const p of ['UTG', 'HJ'] as const) {
      expect(act(p, '22')).toBe('raise');
      expect(act(p, 'A2s')).toBe('raise');
      expect(act(p, 'KTs')).toBe('raise');
      expect(act(p, 'AJo')).toBe('raise');
      expect(act(p, 'KQo')).toBe('raise');
      expect(act(p, 'K9s')).toBe('fold');
      expect(act(p, 'ATo')).toBe('fold');
      expect(act(p, '76s')).toBe('fold');
    }
  });
  it('the CO adds the listed hands and nothing else', () => {
    for (const h of ['K9s', 'Q9s', 'J9s', '87s', '76s', 'ATo', 'KJo', 'QJo'])
      expect(act('CO', h)).toBe('raise');
    expect(act('CO', 'A8o')).toBe('fold');
    expect(act('CO', '65s')).toBe('fold');
  });
  it('the BTN is wider, the SB matches the CO, and trash is a fold everywhere', () => {
    for (const h of ['K2s', 'A2s', '54s', 'A8o', 'KTo', 'QTo', 'JTo'])
      expect(act('BTN', h)).toBe('raise');
    expect(act('BTN', 'A7o')).toBe('fold');
    expect(
      new Set(
        Object.entries(chartFor('SB').hands)
          .filter(([, f]) => f.raise > 0)
          .map(([h]) => h),
      ),
    ).toEqual(
      new Set(
        Object.entries(chartFor('CO').hands)
          .filter(([, f]) => f.raise > 0)
          .map(([h]) => h),
      ),
    );
    for (const c of RFI_CHARTS)
      expect(act(c.position as (typeof RFI_POSITIONS)[number], '72o')).toBe('fold');
  });
  it('ranges get wider towards the button', () => {
    const size = (p: Parameters<typeof chartFor>[0]) =>
      Object.values(chartFor(p).hands).filter((f) => f.raise > 0).length;
    expect(size('UTG')).toBe(size('HJ'));
    expect(size('CO')).toBeGreaterThan(size('HJ'));
    expect(size('BTN')).toBeGreaterThan(size('CO'));
  });
});

describe('drill', () => {
  it('is deterministic for a seed and mixes raises and folds', () => {
    const a = makeSession(RFI_CHARTS, 20, mulberry32(7), []);
    const b = makeSession(RFI_CHARTS, 20, mulberry32(7), []);
    expect(a.map((q) => q.id)).toEqual(b.map((q) => q.id));
    expect(new Set(a.map((q) => q.id)).size).toBe(20);
    const raises = a.filter((q) => q.best === 'raise').length;
    expect(raises).toBeGreaterThanOrEqual(6);
    expect(raises).toBeLessThanOrEqual(14);
  });
  it('shows cards that match the hand class and offers raise, limp and fold', () => {
    const q = makeQuestion(chartFor('CO'), mulberry32(3), 'AKo');
    expect(classOf(q.cards[0], q.cards[1])).toBe('AKo');
    expect(q.options).toEqual(['raise', 'limp', 'fold']);
    expect(q.best).toBe('raise');
  });
  it('scores against the chart; a mixed hand accepts both actions; limp is never right here', () => {
    const q = makeQuestion(chartFor('UTG'), mulberry32(3), 'AKo');
    expect(grade(q, 'raise').correct).toBe(true);
    expect(grade(q, 'limp').correct).toBe(false);
    expect(grade(q, 'fold').correct).toBe(false);
    const mixed: Chart = {
      ...chartFor('UTG'),
      hands: { ...chartFor('UTG').hands, '98s': { raise: 60, limp: 0, fold: 40 } },
    };
    const m = makeQuestion(mixed, mulberry32(3), '98s');
    expect(grade(m, 'raise').correct).toBe(true);
    expect(grade(m, 'fold').correct).toBe(true);
    expect(grade(m, 'limp').correct).toBe(false);
  });
  it('puts hands that are due for review first', () => {
    const s = makeSession(RFI_CHARTS, 20, mulberry32(1), ['rfi:CO:AKo', 'rfi:BTN:72o']);
    expect(
      s
        .slice(0, 2)
        .map((q) => q.id)
        .sort(),
    ).toEqual(['rfi:BTN:72o', 'rfi:CO:AKo']);
    expect(s).toHaveLength(20);
  });
});

describe('spaced repetition', () => {
  const t0 = new Date('2026-12-09T10:00:00Z');
  it('a wrong answer is due tomorrow', () => {
    const s = review(undefined, false, t0);
    expect(s.due).toBe(t0.getTime() + DAY);
    expect(s.reps).toBe(0);
  });
  it('a right streak grows the interval 1, 3, 7, 16 days', () => {
    let s = newSrs();
    const days: number[] = [];
    let now = t0.getTime();
    for (let i = 0; i < 4; i++) {
      s = review(s, true, new Date(now));
      days.push(Math.round((s.due - now) / DAY));
      now = s.due;
    }
    expect(days).toEqual([1, 3, 7, 16]);
    s = review(s, true, new Date(now));
    expect(Math.round((s.due - now) / DAY)).toBeGreaterThan(30);
  });
  it('a miss resets the streak', () => {
    let s = review(review(review(undefined, true, t0), true, t0), true, t0);
    expect(s.reps).toBe(3);
    s = review(s, false, t0);
    expect(s.reps).toBe(0);
    expect(s.due).toBe(t0.getTime() + DAY);
    expect(s.ease).toBeLessThan(2.5);
    expect(s.ease).toBeGreaterThanOrEqual(1.3);
  });
});
