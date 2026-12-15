import { describe, expect, it } from 'vitest';
import { buildGamePlan, type GamePlanInput } from './gamePlan';

const rules = [
  { id: 'L2', title: 'Stacked off after a 4-bet with less than QQ+/AK', severity: 3 as const },
  { id: 'L6', title: 'Open-limp', severity: 1 as const },
  { id: 'L3', title: 'Called the river with no pair', severity: 3 as const },
  { id: 'L10', title: 'Big pot', severity: 1 as const },
];
const base = (over: Partial<GamePlanInput> = {}): GamePlanInput => ({
  hands: 500,
  mode: 'cash',
  rules,
  leaks: {},
  stats: [],
  ...over,
});
const leak = (flags: number, hands = 500) => ({ flags, per100: (flags / hands) * 100 });

describe('GP1: game plan ranking', () => {
  it('ranks a frequent severe leak above a rare mild one and keeps at most three', () => {
    const plan = buildGamePlan(
      base({
        leaks: { L2: leak(10), L6: leak(12), L3: leak(8), L10: leak(60) },
        stats: [
          { id: 'vpip', value: 40, status: 'high', opp: 500 },
          { id: 'pfr', value: 10, status: 'low', opp: 500 },
        ],
      }),
    );
    expect(plan.items.length).toBeLessThanOrEqual(3);
    expect(plan.items[0]?.id).toBe('L2');
    expect(plan.items.map((i) => i.id)).not.toContain('L10');
    expect(plan.items.every((i) => i.tip.length > 10 && i.evidence.length > 0)).toBe(true);
  });

  it('ignores a leak with fewer than 3 flags and a stat with fewer than 30 chances', () => {
    const plan = buildGamePlan(
      base({
        leaks: { L2: leak(2) },
        stats: [{ id: 'vpip', value: 50, status: 'few', opp: 20 }],
      }),
    );
    expect(plan.items).toEqual([]);
  });

  it('gives a tip that matches the direction of an out-of-band stat', () => {
    const high = buildGamePlan(
      base({ stats: [{ id: 'vpip', value: 40, status: 'high', opp: 500 }] }),
    ).items[0];
    const low = buildGamePlan(base({ stats: [{ id: 'vpip', value: 12, status: 'low', opp: 500 }] }))
      .items[0];
    expect(high?.kind).toBe('stat');
    expect(high?.evidence).toContain('40');
    expect(high?.tip).not.toEqual(low?.tip);
  });
});

describe('GP2: game plan edge cases', () => {
  it('is empty with no hands', () => {
    const plan = buildGamePlan(base({ hands: 0 }));
    expect(plan.items).toEqual([]);
    expect(plan.caution).toBeUndefined();
  });

  it('adds a small-sample caution under 100 hands', () => {
    expect(buildGamePlan(base({ hands: 60 })).caution).toMatch(/60 hands/);
    expect(buildGamePlan(base({ hands: 400 })).caution).toBeUndefined();
  });

  it('has different reminders for tournaments and cash, and always says to pick one thing', () => {
    const t = buildGamePlan(base({ mode: 'tournament' })).reminders.join(' ');
    const c = buildGamePlan(base({ mode: 'cash' })).reminders.join(' ');
    expect(t).toMatch(/big blinds|bubble/i);
    expect(t).not.toEqual(c);
    expect(c).toMatch(/one/i);
    expect(t).toMatch(/one/i);
  });
});
