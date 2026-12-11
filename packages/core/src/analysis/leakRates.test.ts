import { describe, expect, it } from 'vitest';
import { leakRates, type LeakSession } from './leakRates';

// Week of Mon 2026-03-02: 4 hands (L1 x2, L3 x1). Week of Mon 2026-03-09: 6 hands (L1 x1).
const sessions: LeakSession[] = [
  { start: '2026-03-03 20:00:00', hands: [['L1', 'L3'], [], ['L1'], []] },
  { start: '2026-03-10 20:00:00', hands: [[], [], [], ['L1'], [], []] },
];

describe('ST2: leak rate per 100 hands, per week', () => {
  it('overall rate is flags / hands x 100', () => {
    const r = leakRates(sessions);
    expect(r.hands).toBe(10);
    expect(r.overall.L1).toEqual({ flags: 3, per100: 30 });
    expect(r.overall.L3).toEqual({ flags: 1, per100: 10 });
  });
  it('splits by the Monday of the week, oldest first', () => {
    const r = leakRates(sessions);
    expect(r.weeks.map((w) => w.week)).toEqual(['2026-03-02', '2026-03-09']);
    expect(r.weeks[0]!.hands).toBe(4);
    expect(r.weeks[0]!.rates.L1).toBe(50);
    expect(r.weeks[1]!.rates.L1).toBeCloseTo(100 / 6);
    expect(r.weeks[1]!.rates.L3).toBe(0);
  });
  it('a rule with no flags is listed at 0 when asked for; no hands gives no rates', () => {
    expect(leakRates(sessions, ['L1', 'L9']).overall.L9).toEqual({ flags: 0, per100: 0 });
    expect(leakRates([]).hands).toBe(0);
    expect(leakRates([]).weeks).toEqual([]);
  });
});
