import { describe, expect, it } from 'vitest';
import { buildQueue, type QueueInput } from './queue';

const entry = (
  id: string,
  start: string,
  flags: { severity: number; bbAtRisk: number }[],
  extra: Partial<QueueInput['session']> = {},
): QueueInput => ({
  hand: { id, start },
  session: {
    id: 's1',
    start: '2026-12-07 10:00:00',
    table: 'T1',
    site: 'fortuna',
    stakesLabel: '0.02/0.04',
    type: 'cash',
    ...extra,
  },
  flags: flags.map((f, i) => ({ ruleId: `L${i + 1}`, message: 'm', ...f })),
});

describe('study queue', () => {
  it('ranks by bb at risk times severity, biggest first', () => {
    const q = buildQueue([
      entry('a', '2026-12-07 10:01:00', [{ severity: 1, bbAtRisk: 50 }]), // 50
      entry('b', '2026-12-07 10:02:00', [{ severity: 3, bbAtRisk: 20 }]), // 60
      entry('c', '2026-12-07 10:03:00', [
        { severity: 2, bbAtRisk: 10 },
        { severity: 1, bbAtRisk: 10 },
      ]), // 20
    ]);
    expect(q.map((e) => e.handId)).toEqual(['b', 'a', 'c']);
    expect(q.map((e) => e.score)).toEqual([60, 50, 20]);
  });
  it('newest first on ties, and hands without flags are left out', () => {
    const q = buildQueue([
      entry('old', '2026-12-01 10:00:00', [{ severity: 2, bbAtRisk: 10 }]),
      entry('new', '2026-12-05 10:00:00', [{ severity: 2, bbAtRisk: 10 }]),
      entry('none', '2026-12-06 10:00:00', []),
    ]);
    expect(q.map((e) => e.handId)).toEqual(['new', 'old']);
  });
  it('filters by session, dates, site, stakes, table and game type', () => {
    const base = [{ severity: 1, bbAtRisk: 10 }];
    const inputs = [
      entry('a', '2026-12-01 10:00:00', base, { id: 's1' }),
      entry('b', '2026-12-05 10:00:00', base, {
        id: 's2',
        table: 'T2',
        stakesLabel: '0.05/0.10',
        type: 'tournament',
        site: 'other',
      }),
    ];
    expect(buildQueue(inputs, { sessionIds: ['s2'] }).map((e) => e.handId)).toEqual(['b']);
    expect(buildQueue(inputs, { from: '2026-12-03' }).map((e) => e.handId)).toEqual(['b']);
    expect(buildQueue(inputs, { to: '2026-12-03' }).map((e) => e.handId)).toEqual(['a']);
    expect(buildQueue(inputs, { site: 'other' }).map((e) => e.handId)).toEqual(['b']);
    expect(buildQueue(inputs, { stakesLabel: '0.02/0.04' }).map((e) => e.handId)).toEqual(['a']);
    expect(buildQueue(inputs, { table: 'T2' }).map((e) => e.handId)).toEqual(['b']);
    expect(buildQueue(inputs, { type: 'cash' }).map((e) => e.handId)).toEqual(['a']);
  });
  it('limits to the top N', () => {
    const inputs = ['a', 'b', 'c'].map((id, i) =>
      entry(id, `2026-12-0${i + 1} 10:00:00`, [{ severity: 1, bbAtRisk: 10 + i }]),
    );
    expect(buildQueue(inputs, { limit: 2 }).map((e) => e.handId)).toEqual(['c', 'b']);
  });
});
