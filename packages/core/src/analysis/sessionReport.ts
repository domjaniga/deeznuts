import type { Street } from '../model/types';
import { ALL_RULES } from './leaks/rules';
import type { DecisionReview, Verdict } from './review';

export type Grade = 'S' | 'A' | 'B' | 'C' | 'D' | 'F';

/** Fewer decisions than this are too few to grade fairly. */
export const MIN_DECISIONS = 10;

export interface HandReviewInput {
  handId: string;
  /** Hero result in big blinds. */
  resultBB: number;
  potBB: number;
  reviews: readonly DecisionReview[];
}

export interface HandToReview {
  handId: string;
  /** Step of the worst decision, to open the replay there. */
  step: number;
  priority: number;
  worst: Verdict;
  resultBB: number;
  reason: string;
}

export interface HandSummary {
  good: number;
  close: number;
  bad: number;
  neutral: number;
  worst: Verdict;
}

export interface StreetStats {
  decisions: number;
  /** Decisions with a clear verdict; bets and checks with no single right answer are left out. */
  judged: number;
  good: number;
  bad: number;
  /** Share of judged decisions that were good, 0 to 100. */
  goodPct: number;
}

export interface SessionReport {
  grade?: Grade;
  /** 0 to 100, weighted so mistakes in big pots count more. */
  score?: number;
  lowSample: boolean;
  decisions: number;
  good: number;
  close: number;
  bad: number;
  neutral: number;
  byStreet: Record<Street, StreetStats>;
  /** Estimated bb lost on bad calls plus bb missed on bad folds. A rough guide, not an exact figure. */
  leakedBB: number;
  lostOnCallsBB: number;
  missedOnFoldsBB: number;
  leakCounts: { ruleId: string; count: number }[];
  conclusions: string[];
  handsToReview: HandToReview[];
  perHand: Record<string, HandSummary>;
}

export interface ReportOptions {
  /** Most hands to put in the review list (default 10). */
  limit?: number;
}

const POINTS: Record<Verdict, number> = { good: 1, neutral: 0.8, close: 0.55, bad: 0 };
const SEVERITY: Record<Verdict, number> = { bad: 3, close: 1, neutral: 0, good: 0 };
const ORDER: Verdict[] = ['bad', 'close', 'neutral', 'good'];
const STREETS: Street[] = ['PRE', 'FLOP', 'TURN', 'RIVER'];
const STREET_NAME: Record<Street, string> = {
  PRE: 'Preflop',
  FLOP: 'Flop',
  TURN: 'Turn',
  RIVER: 'River',
};

export function gradeFor(score: number): Grade {
  if (score >= 94) return 'S';
  if (score >= 87) return 'A';
  if (score >= 78) return 'B';
  if (score >= 68) return 'C';
  if (score >= 55) return 'D';
  return 'F';
}

const weight = (d: DecisionReview): number => 1 + Math.min(2, d.potBB / 25);
const f1 = (n: number): string => n.toFixed(1);
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/**
 * Rates a session from the review of each hand. Pure: feed it the output of reviewHand for every
 * hand the hero played. The grade is only as good as the opponent-range estimate behind the reviews.
 */
export function buildSessionReport(
  hands: readonly HandReviewInput[],
  options: ReportOptions = {},
): SessionReport {
  const limit = options.limit ?? 10;
  const counts: Record<Verdict, number> = { good: 0, close: 0, bad: 0, neutral: 0 };
  const byStreet = Object.fromEntries(
    STREETS.map((s) => [s, { decisions: 0, judged: 0, good: 0, bad: 0, goodPct: 0 }]),
  ) as Record<Street, StreetStats>;
  const flagTally = new Map<string, number>();
  const perHand: Record<string, HandSummary> = {};
  const toReview: HandToReview[] = [];
  let earned = 0;
  let possible = 0;
  let lostOnCallsBB = 0;
  let missedOnFoldsBB = 0;
  let badCalls = 0;
  let badFolds = 0;
  let badPre = 0;
  let net = 0;

  for (const h of hands) {
    net += h.resultBB;
    const sum: HandSummary = { good: 0, close: 0, bad: 0, neutral: 0, worst: 'good' };
    let worst: DecisionReview | undefined;
    let priority = 0;
    for (const d of h.reviews) {
      counts[d.verdict]++;
      sum[d.verdict]++;
      const st = byStreet[d.street];
      st.decisions++;
      if (d.verdict !== 'neutral') st.judged++;
      if (d.verdict === 'good') st.good++;
      if (d.verdict === 'bad') st.bad++;
      const w = weight(d);
      earned += w * POINTS[d.verdict];
      possible += w;
      for (const id of d.flagIds) flagTally.set(id, (flagTally.get(id) ?? 0) + 1);
      if (d.verdict === 'bad') {
        if (d.street === 'PRE') badPre++;
        if (d.kind === 'call') {
          badCalls++;
          if (d.evBB !== undefined) lostOnCallsBB += Math.abs(d.evBB);
        }
        if (d.kind === 'fold') {
          badFolds++;
          if (d.evBB !== undefined) missedOnFoldsBB += Math.abs(d.evBB);
        }
      }
      priority +=
        SEVERITY[d.verdict] * w +
        (d.verdict === 'bad' ? Math.min(6, Math.abs(d.evBB ?? 0) / 2) : 0);
      if (!worst || ORDER.indexOf(d.verdict) < ORDER.indexOf(worst.verdict)) worst = d;
      if (ORDER.indexOf(d.verdict) < ORDER.indexOf(sum.worst)) sum.worst = d.verdict;
    }
    perHand[h.handId] = sum;
    if (worst && (worst.verdict === 'bad' || worst.verdict === 'close')) {
      const won = h.resultBB > 0 && worst.verdict === 'bad';
      toReview.push({
        handId: h.handId,
        step: worst.step,
        priority,
        worst: worst.verdict,
        resultBB: h.resultBB,
        reason: `${STREET_NAME[worst.street]}: ${worst.actionText} (${worst.headline.toLowerCase()})${won ? ', and you won anyway' : ''}`,
      });
    }
  }
  toReview.sort((a, b) => b.priority - a.priority || a.handId.localeCompare(b.handId));

  const decisions = hands.reduce((n, h) => n + h.reviews.length, 0);
  const leakedBB = lostOnCallsBB + missedOnFoldsBB;
  for (const st of Object.values(byStreet))
    st.goodPct = st.judged === 0 ? 0 : Math.round((st.good / st.judged) * 100);
  const lowSample = decisions < MIN_DECISIONS;
  const score = possible === 0 ? undefined : Math.round((earned / possible) * 100);
  const grade = lowSample || score === undefined ? undefined : gradeFor(score);

  const leakCounts = [...flagTally.entries()]
    .map(([ruleId, count]) => ({ ruleId, count }))
    .sort((a, b) => b.count - a.count || a.ruleId.localeCompare(b.ruleId));

  const conclusions: string[] = [];
  if (grade === undefined || score === undefined) {
    conclusions.push(
      decisions === 0
        ? 'No decisions to rate in this session.'
        : `Not enough decisions to grade fairly (${decisions}, need ${MIN_DECISIONS}).`,
    );
  } else {
    conclusions.push(
      `Grade ${grade} (${score}/100): ${counts.good} of ${decisions} decisions were good, ${counts.close} close and ${counts.bad} bad.`,
    );
    const totals = STREETS.filter((s) => byStreet[s].judged >= 3);
    const judgedTotal = counts.good + counts.close + counts.bad;
    if (totals.length >= 2) {
      const weak = [...totals].sort((a, b) => byStreet[a].goodPct - byStreet[b].goodPct)[0]!;
      const strong = [...totals].sort((a, b) => byStreet[b].goodPct - byStreet[a].goodPct)[0]!;
      const overall = Math.round((counts.good / judgedTotal) * 100);
      if (byStreet[weak].goodPct <= overall - 10)
        conclusions.push(
          `Weakest street: ${STREET_NAME[weak].toLowerCase()}, only ${byStreet[weak].goodPct}% good over ${byStreet[weak].judged} judged decisions. Start your review there.`,
        );
      if (strong !== weak && byStreet[strong].goodPct >= overall + 5)
        conclusions.push(
          `Strongest street: ${STREET_NAME[strong].toLowerCase()}, ${byStreet[strong].goodPct}% good.`,
        );
    }
    if (badCalls > 0)
      conclusions.push(
        `${plural(badCalls, 'call')} lost money on average${lostOnCallsBB > 0 ? `, about ${f1(lostOnCallsBB)} bb in total` : ''}. Before calling, compare your equity with the price.`,
      );
    if (badFolds > 0)
      conclusions.push(
        `${plural(badFolds, 'fold')} gave up a profitable call${missedOnFoldsBB > 0 ? `, about ${f1(missedOnFoldsBB)} bb in total` : ''}. The price was better than your hand looked.`,
      );
    if (badPre > 0)
      conclusions.push(
        `${plural(badPre, 'preflop decision')} went against your chart (loose opens, limps or folds of range hands).`,
      );
    const top = leakCounts[0];
    if (top) {
      const rule = ALL_RULES.find((r) => r.id === top.ruleId);
      conclusions.push(
        `The leak finder fired most on ${top.ruleId}${rule ? `: ${rule.title.toLowerCase()}` : ''} (${plural(top.count, 'time')}).`,
      );
    }
    if (net < 0 && score >= 78)
      conclusions.push(
        `You lost ${f1(-net)} bb but your decisions were mostly good. That is variance, not a leak. Keep making the same choices.`,
      );
    else if (net > 0 && score < 68)
      conclusions.push(
        `You won ${f1(net)} bb despite weak decisions. Results are hiding the problem; you were probably lucky.`,
      );
  }

  return {
    ...(grade ? { grade } : {}),
    ...(score !== undefined ? { score } : {}),
    lowSample,
    decisions,
    ...counts,
    byStreet,
    leakedBB,
    lostOnCallsBB,
    missedOnFoldsBB,
    leakCounts,
    conclusions,
    handsToReview: toReview.slice(0, limit),
    perHand,
  };
}
