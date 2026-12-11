import { describe, expect, it } from 'vitest';
import { buildHand } from '../../tests/helpers/handBuilder';
import { mulberry32 } from '../study/random';
import { reviewHand } from '../analysis/review';
import { buildSessionReport } from '../analysis/sessionReport';
import {
  MAX_INPUT_TOKENS,
  MAX_REVIEW_HANDS,
  buildSessionReviewRequest,
  estimateCostUsd,
  parseSessionReview,
  type ReviewSource,
} from './sessionReview';

function source(n = 1): ReviewSource {
  const hands = Array.from({ length: n }, (_, i) => {
    const hand = {
      ...buildHand(
        [
          { name: 'SecretHero', position: 'BTN', cards: 'Tc 8c' },
          { name: 'Alice99', position: 'BB' },
        ],
        [
          ['PRE', 'Alice99', 'raise', 3],
          ['PRE', 'SecretHero', 'call'],
          ['FLOP', 'Alice99', 'bet', 4],
          ['FLOP', 'SecretHero', 'call'],
          ['TURN', 'Alice99', 'bet', 10],
          ['TURN', 'SecretHero', 'call'],
          ['RIVER', 'Alice99', 'bet', 20],
          ['RIVER', 'SecretHero', 'call'],
        ],
        'Ks 7d 2c 9h 4s',
      ),
      id: `site:${1000 + i}`,
    };
    const reviews = reviewHand(hand, 'SecretHero', 100, { rng: mulberry32(3), samples: 2000 });
    return {
      hand,
      reviews,
      resultBB: -30,
      potBB: 60,
      reason: 'River: Call 20.0 bb (Alice99 bets)',
    };
  });
  const report = buildSessionReport(
    hands.map((h) => ({
      handId: h.hand.id,
      resultBB: h.resultBB,
      potBB: h.potBB,
      reviews: h.reviews,
    })),
  );
  return {
    heroName: 'SecretHero',
    bb: 100,
    facts: { stakesLabel: '0.50/1', handsDealt: 120, netBB: -12.5, bbPer100: -10.4 },
    report,
    flagged: hands,
  };
}

describe('SR1: session review prompt', () => {
  it('contains the app numbers and hand references but no names or ids', () => {
    const req = buildSessionReviewRequest(source(), { includeActionLog: true });
    expect(req.user).toContain('H1');
    expect(req.user).toContain('Session: 0.50/1, 120 hands dealt');
    expect(req.user).toMatch(/needs \d+% equity/);
    expect(req.user).toContain('Action log');
    for (const secret of ['SecretHero', 'Alice99', 'site:1000', '1000'])
      expect(req.user).not.toContain(secret);
    expect(req.refs).toEqual({ H1: 'site:1000' });
    expect(req.model).toBe('claude-opus-5-5');
  });

  it('leaves out the action log unless asked', () => {
    const req = buildSessionReviewRequest(source());
    expect(req.includesActionLog).toBe(false);
    expect(req.user).not.toContain('Action log');
  });

  it('caps the number of hands and is stable between calls', () => {
    const a = buildSessionReviewRequest(source(20));
    expect(a.handsIncluded).toBe(MAX_REVIEW_HANDS);
    expect(Object.keys(a.refs)).toHaveLength(MAX_REVIEW_HANDS);
    expect(buildSessionReviewRequest(source(20)).user).toBe(a.user);
    expect(a.system).toBe(buildSessionReviewRequest(source(1)).system);
  });

  it('estimates tokens and a worst-case cost, and flags oversized prompts', () => {
    const req = buildSessionReviewRequest(source());
    expect(req.inputTokensEstimate).toBeGreaterThan(300);
    expect(req.withinLimits).toBe(req.inputTokensEstimate <= MAX_INPUT_TOKENS);
    expect(req.maxCostUsd).toBeCloseTo(
      estimateCostUsd('claude-opus-5-5', req.inputTokensEstimate, 6000)!,
    );
    expect(estimateCostUsd('unknown-model', 1, 1)).toBeUndefined();
  });
});

const good = {
  summary: 'Too many river calls.',
  mistakes: [
    { hand: 'H1', title: 'Hero call', explanation: 'No pair.', fix: 'Fold.' },
    { hand: 'H9', title: 'Invented', explanation: 'x', fix: 'y' },
  ],
  leaks: [{ name: 'Calling stations', evidence: 'L3 fired', advice: 'Fold more' }],
  strengths: ['Preflop discipline'],
  study: [{ topic: 'Pot odds', why: 'Bad calls', drill: 'Odds quiz' }],
};

describe('SR2: parsing the answer', () => {
  const refs = { H1: 'site:1000' };

  it('maps references to hand ids and drops hands that were not sent', () => {
    const r = parseSessionReview(JSON.stringify(good), refs);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.review.mistakes).toEqual([
      {
        hand: 'H1',
        handId: 'site:1000',
        title: 'Hero call',
        explanation: 'No pair.',
        fix: 'Fold.',
      },
    ]);
    expect(r.review.droppedMistakes).toBe(1);
    expect(r.review.study[0]?.topic).toBe('Pot odds');
  });

  it('accepts a code fence around the JSON', () => {
    const r = parseSessionReview('```json\n' + JSON.stringify(good) + '\n```', refs);
    expect(r.ok).toBe(true);
  });

  it('rejects invalid JSON and answers without a summary', () => {
    expect(parseSessionReview('Sure! Here is my review', refs)).toEqual({
      ok: false,
      error: 'The answer was not valid JSON.',
    });
    expect(parseSessionReview('{"mistakes":[]}', refs).ok).toBe(false);
  });

  it('ignores inherited keys like "toString" as hand references', () => {
    const r = parseSessionReview(
      JSON.stringify({
        ...good,
        mistakes: [{ hand: 'toString', title: 'a', explanation: 'b', fix: 'c' }],
      }),
      refs,
    );
    expect(r.ok && r.review.mistakes).toEqual([]);
  });
});
