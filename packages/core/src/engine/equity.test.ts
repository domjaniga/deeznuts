import { describe, expect, it } from 'vitest';
import { parseCard, type Card } from './cards';
import { equity } from './equity';
import { expandRange, formatRange } from './ranges';
import { needEquity, potOddsVerdict } from '../analysis/potOdds';
import { mulberry32 } from '../study/random';

const cards = (t: string): Card[] => (t === '' ? [] : t.split(' ').map(parseCard));
const eq = (hero: string, villain: string, board = '', samples = 60_000): number => {
  const b = cards(board);
  const r = equity(expandRange(hero, b), expandRange(villain, b), b, {
    rng: mulberry32(5),
    samples,
  });
  return r.equity * 100;
};

describe('ranges (M5.2)', () => {
  it('expands pairs, plus, dashes, bare ranks and specific combos', () => {
    expect(expandRange('AA').length).toBe(6);
    expect(expandRange('AKs').length).toBe(4);
    expect(expandRange('AKo').length).toBe(12);
    expect(expandRange('AK').length).toBe(16);
    expect(expandRange('QQ+').length).toBe(18);
    expect(expandRange('JJ-88').length).toBe(24);
    expect(expandRange('ATs-A7s').length).toBe(16);
    expect(expandRange('AhKh').length).toBe(1);
    expect(expandRange('random').length).toBe(1326);
    expect(expandRange('QQ+, AK').length).toBe(34);
  });
  it('removes cards that are already used (card removal)', () => {
    expect(expandRange('AA', cards('Ah')).length).toBe(3);
    expect(expandRange('AK', cards('Ah Kd')).length).toBe(16 - 4 - 4 + 1);
    expect(expandRange('AKs', cards('Ah Kh Ad')).length).toBe(2);
  });
  it('rejects nonsense with a clear message', () => {
    expect(() => expandRange('ZZ')).toThrow(/ZZ/);
    expect(() => expandRange('AhAh')).toThrow();
  });
  it('writes a range back as short text', () => {
    expect(formatRange(['AA', 'KK', 'QQ', 'AKs', 'AKo'])).toBe('QQ+, AK');
    expect(formatRange(['AKs', 'AQs', 'AJs'])).toBe('AJs+');
    expect(formatRange([])).toBe('');
  });
});

describe('equity reference values (M5.3)', () => {
  it('E1 AA vs KK is about 82%', () => expect(Math.abs(eq('AA', 'KK') - 82.4)).toBeLessThan(0.7));
  it('E2 AKo vs 22 is about 47%', () => expect(Math.abs(eq('AKo', '22') - 47.3)).toBeLessThan(0.7));
  it('E3 JJ vs KK+ is about 18.5%', () =>
    expect(Math.abs(eq('JJ', 'KK+') - 18.5)).toBeLessThan(0.8));
  it('E4 AQo vs 88 on a turn is 13.6% (exact)', () => {
    const b = cards('Jh 3c 6h 2d');
    const r = equity(expandRange('AQo', b), expandRange('88', b), b);
    expect(r.exact).toBe(true);
    expect(Math.abs(r.equity * 100 - 13.6)).toBeLessThan(0.1);
  });
  // The plan says about 33%; 400,000 samples settle at 34.1% (hand check: pairs ~19%, AK/AQ ~54%).
  it('E5 77 vs 88+, AQ+ is about 34%', () =>
    expect(Math.abs(eq('77', '88+, AQ+') - 34.1)).toBeLessThan(0.8));
  it('E6 the same hand against itself is 50%', () =>
    expect(Math.abs(eq('AhKh', 'AsKs') - 50)).toBeLessThan(0.7));
  it('E7 the nuts on the river is 100%', () =>
    expect(eq('AhKh', 'random', 'Qh Jh Th 2c 3d')).toBe(100));
  it('E8 drawing dead on the river is 0%', () =>
    expect(eq('3c4d', 'KcKd', 'Ah Ad Ac As 2h')).toBe(0));
  it('E9 range vs range adds to 100% (exact on a turn)', () => {
    const b = cards('Ts 5h 2d 9c');
    const a = equity(expandRange('QQ, AK', b), expandRange('88-JJ', b), b);
    const c = equity(expandRange('88-JJ', b), expandRange('QQ, AK', b), b);
    expect(a.exact && c.exact).toBe(true);
    expect(Math.abs(a.equity + c.equity - 1)).toBeLessThan(1e-9);
  });
  it('win, tie and lose add up to 1 and the same seed gives the same answer', () => {
    const b: Card[] = [];
    const r1 = equity(expandRange('AKo'), expandRange('QQ+'), b, {
      rng: mulberry32(1),
      samples: 5000,
    });
    const r2 = equity(expandRange('AKo'), expandRange('QQ+'), b, {
      rng: mulberry32(1),
      samples: 5000,
    });
    expect(r1.win + r1.tie + r1.lose).toBeCloseTo(1, 9);
    expect(r1.equity).toBe(r2.equity);
    expect(r1.exact).toBe(false);
  });
  it('is exact on the river and says when ranges have no combos left', () => {
    const b = cards('Ks 7d 2c 9h 4s');
    expect(equity(expandRange('AA', b), expandRange('KK', b), b).exact).toBe(true);
    expect(() => equity([], expandRange('KK'), b)).toThrow(/no hands/i);
  });
});

describe('pot odds (M5.5)', () => {
  it('need = call / (pot including the bet + call)', () => {
    expect(needEquity({ pot: 6, toCall: 3 })).toBeCloseTo(1 / 3);
    expect(needEquity({ pot: 10, toCall: 0 })).toBe(0);
  });
  it('verdict: call, close or fold', () => {
    expect(potOddsVerdict(0.5, { pot: 6, toCall: 3 })).toBe('call');
    expect(potOddsVerdict(0.34, { pot: 6, toCall: 3 })).toBe('close');
    expect(potOddsVerdict(0.1, { pot: 6, toCall: 3 })).toBe('fold');
    expect(potOddsVerdict(0.1, { pot: 6, toCall: 0 })).toBe('free');
  });
});
