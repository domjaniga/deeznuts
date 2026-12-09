import { describe, expect, it } from 'vitest';
import type { DecisionReview, Verdict } from './review';
import { buildSessionReport, gradeFor, MIN_DECISIONS, type HandReviewInput } from './sessionReport';

const dec = (verdict: Verdict, over: Partial<DecisionReview> = {}): DecisionReview => ({
  step: 3,
  street: 'FLOP',
  kind: 'call',
  actionText: 'Call 4.0 bb',
  potBB: 10,
  toCallBB: 4,
  verdict,
  headline:
    verdict === 'good' ? 'Good decision' : verdict === 'bad' ? 'Bad decision' : 'Close call',
  why: [],
  should: '',
  spot: [],
  flagIds: [],
  ...over,
});
const hand = (handId: string, resultBB: number, reviews: DecisionReview[]): HandReviewInput => ({
  handId,
  resultBB,
  potBB: 10,
  reviews,
});
const many = (n: number, v: Verdict): HandReviewInput[] =>
  Array.from({ length: n }, (_, i) => hand(`h${v}${i}`, 0, [dec(v)]));

describe('gradeFor', () => {
  it('maps scores to S through F', () => {
    expect(gradeFor(97)).toBe('S');
    expect(gradeFor(90)).toBe('A');
    expect(gradeFor(80)).toBe('B');
    expect(gradeFor(70)).toBe('C');
    expect(gradeFor(60)).toBe('D');
    expect(gradeFor(30)).toBe('F');
  });
});

describe('buildSessionReport grade', () => {
  it('all good decisions grade S with score 100', () => {
    const r = buildSessionReport(many(20, 'good'));
    expect(r.grade).toBe('S');
    expect(r.score).toBe(100);
    expect(r.decisions).toBe(20);
  });
  it('mostly bad decisions grade F', () => {
    const r = buildSessionReport([...many(15, 'bad'), ...many(5, 'good')]);
    expect(r.grade).toBe('F');
  });
  it('a mix grades in between and counts each verdict', () => {
    const r = buildSessionReport([...many(16, 'good'), ...many(2, 'close'), ...many(2, 'bad')]);
    expect(['A', 'B']).toContain(r.grade);
    expect([r.good, r.close, r.bad, r.neutral]).toEqual([16, 2, 2, 0]);
  });
  it('gives no grade below the minimum number of decisions', () => {
    const r = buildSessionReport(many(MIN_DECISIONS - 1, 'good'));
    expect(r.grade).toBeUndefined();
    expect(r.lowSample).toBe(true);
    expect(r.conclusions.join(' ')).toMatch(/not enough/i);
  });
  it('big pots weigh more than small pots', () => {
    const big = hand('big', 0, [dec('bad', { potBB: 80 })]);
    const small = hand('small', 0, [dec('good', { potBB: 4 })]);
    const filler = many(10, 'good');
    const withBigBad = buildSessionReport([big, ...filler]);
    const withSmallBad = buildSessionReport([
      hand('small', 0, [dec('bad', { potBB: 4 })]),
      ...filler,
    ]);
    expect(withBigBad.score!).toBeLessThan(withSmallBad.score!);
    expect(small.reviews).toHaveLength(1);
  });
  it('an empty session has no grade and no hands to review', () => {
    const r = buildSessionReport([]);
    expect(r.grade).toBeUndefined();
    expect(r.handsToReview).toEqual([]);
  });
});

describe('buildSessionReport hands to review', () => {
  it('lists hands with bad decisions first, worst first, and never perfect hands', () => {
    const r = buildSessionReport([
      hand('fine', 2, [dec('good')]),
      hand('meh', 0, [dec('close')]),
      hand('ouch', -40, [
        dec('bad', {
          evBB: -12,
          evLabel: '-EV',
          actionText: 'Call 20.0 bb',
          street: 'RIVER',
          step: 9,
        }),
      ]),
      ...many(10, 'good'),
    ]);
    expect(r.handsToReview.map((h) => h.handId).slice(0, 2)).toEqual(['ouch', 'meh']);
    expect(r.handsToReview.some((h) => h.handId === 'fine')).toBe(false);
    const top = r.handsToReview[0]!;
    expect(top.step).toBe(9);
    expect(top.reason).toMatch(/River/);
    expect(top.reason).toMatch(/Call 20\.0 bb/);
  });
  it('respects the limit', () => {
    expect(buildSessionReport(many(30, 'bad'), { limit: 5 }).handsToReview).toHaveLength(5);
  });
  it('marks a bad decision in a won hand as lucky', () => {
    const r = buildSessionReport([hand('lucky', 30, [dec('bad')]), ...many(10, 'good')]);
    expect(r.handsToReview[0]!.reason).toMatch(/won anyway/i);
  });
  it('returns a per-hand summary with the worst verdict', () => {
    const r = buildSessionReport([
      hand('a', 0, [dec('good'), dec('bad')]),
      hand('b', 0, [dec('good')]),
    ]);
    expect(r.perHand['a']).toMatchObject({ worst: 'bad', bad: 1, good: 1 });
    expect(r.perHand['b']).toMatchObject({ worst: 'good' });
  });
});

describe('buildSessionReport conclusions', () => {
  it('reports leaked bb for bad calls and missed bb for bad folds', () => {
    const r = buildSessionReport([
      hand('c', -10, [dec('bad', { kind: 'call', evBB: -6 })]),
      hand('f', 0, [dec('bad', { kind: 'fold', evBB: 3 })]),
      ...many(10, 'good'),
    ]);
    expect(r.leakedBB).toBeCloseTo(9);
    const text = r.conclusions.join(' ');
    expect(text).toMatch(/1 call/);
    expect(text).toMatch(/1 fold/);
  });
  it('names the weakest street when it is clearly below the rest', () => {
    const turn = (v: Verdict) => hand(`t${Math.random()}`, 0, [dec(v, { street: 'TURN' })]);
    const r = buildSessionReport([
      ...Array.from({ length: 5 }, () => turn('bad')),
      ...Array.from({ length: 15 }, () =>
        hand(`g${Math.random()}`, 0, [dec('good', { street: 'FLOP' })]),
      ),
    ]);
    expect(r.conclusions.join(' ')).toMatch(/weakest street.*turn/i);
    expect(r.byStreet.TURN.decisions).toBe(5);
    expect(r.byStreet.FLOP.goodPct).toBe(100);
  });
  it('names the leak rule that fired most', () => {
    const r = buildSessionReport([
      ...Array.from({ length: 3 }, (_, i) => hand(`l${i}`, -5, [dec('bad', { flagIds: ['L3'] })])),
      ...many(10, 'good'),
    ]);
    expect(r.conclusions.join(' ')).toMatch(/L3.*river with no pair/i);
    expect(r.leakCounts).toEqual([{ ruleId: 'L3', count: 3 }]);
  });
  it('says losing with good decisions is variance', () => {
    const r = buildSessionReport([
      ...many(18, 'good').map((h) => ({ ...h, resultBB: -5 })),
      ...many(2, 'close'),
    ]);
    expect(r.conclusions.join(' ')).toMatch(/variance/i);
  });
  it('warns when winning despite poor decisions', () => {
    const r = buildSessionReport(many(20, 'bad').map((h) => ({ ...h, resultBB: 5 })));
    expect(r.conclusions.join(' ')).toMatch(/lucky|results are hiding/i);
  });
  it('always starts with the overall verdict line', () => {
    expect(buildSessionReport(many(20, 'good')).conclusions[0]).toMatch(/Grade S/);
  });
});

describe('buildSessionReport street percentages', () => {
  it('only counts decisions that could be judged, so neutral bets do not dilute them', () => {
    const r = buildSessionReport([
      ...Array.from({ length: 8 }, (_, i) =>
        hand(`n${i}`, 0, [dec('neutral', { street: 'FLOP', kind: 'bet' })]),
      ),
      hand('g1', 0, [dec('good', { street: 'FLOP' })]),
      hand('g2', 0, [dec('good', { street: 'FLOP' })]),
      hand('b1', 0, [dec('bad', { street: 'FLOP' })]),
      ...Array.from({ length: 10 }, (_, k) => hand(`p${k}`, 0, [dec('good', { street: 'PRE' })])),
    ]);
    expect(r.byStreet.FLOP.decisions).toBe(11);
    expect(r.byStreet.FLOP.judged).toBe(3);
    expect(r.byStreet.FLOP.goodPct).toBe(67);
  });
  it('reports bb lost on calls and bb missed on folds separately', () => {
    const r = buildSessionReport([
      hand('c', 0, [dec('bad', { kind: 'call', evBB: -6 })]),
      hand('f', 0, [dec('bad', { kind: 'fold', evBB: 3 })]),
      ...many(10, 'good'),
    ]);
    expect(r.lostOnCallsBB).toBeCloseTo(6);
    expect(r.missedOnFoldsBB).toBeCloseTo(3);
    expect(r.leakedBB).toBeCloseTo(9);
    const text = r.conclusions.join(' ');
    expect(text).toMatch(/1 call.*6\.0 bb/);
    expect(text).toMatch(/1 fold.*3\.0 bb/);
  });
});
