import { cardToString } from '../engine/cards';
import type { DecisionReview } from '../analysis/review';
import type { SessionReport } from '../analysis/sessionReport';
import { ALL_RULES } from '../analysis/leaks/rules';
import type { Hand, Player } from '../model/types';

/**
 * AI review of one session (plan M13.10). Pure: builds the text that would be sent to a language
 * model and reads the answer back. It never calls the network; a provider in @felt/platform does.
 * The model is only asked to explain the app's own numbers, so every figure in the prompt comes from
 * the engine and every hand it may mention has a short reference (H1, H2, ...) that is mapped back
 * to a real hand id here, never trusted from the answer.
 */

export const DEFAULT_REVIEW_MODEL = 'claude-opus-5-5';
/** Hard limits, so one click can never become an expensive request. */
export const MAX_REVIEW_HANDS = 8;
export const MAX_INPUT_TOKENS = 24_000;
export const MAX_OUTPUT_TOKENS = 6_000;

/** USD per million tokens (input, output), as published when this was written; shown as an estimate. */
export const MODEL_PRICES: Record<string, { input: number; output: number }> = {
  'claude-opus-5-5': { input: 4, output: 20 },
  'claude-sonnet-5-5': { input: 2, output: 10 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
};

export interface ReviewHandInput {
  hand: Hand;
  reviews: readonly DecisionReview[];
  resultBB: number;
  potBB: number;
  /** Why the app flagged this hand (HandToReview.reason). */
  reason: string;
}

export interface ReviewSessionFacts {
  stakesLabel: string;
  handsDealt: number;
  netBB: number;
  bbPer100: number;
}

export interface ReviewSource {
  heroName: string;
  /** Big blind in the session's units, to turn amounts into bb. */
  bb: number;
  facts: ReviewSessionFacts;
  report: SessionReport;
  /** Flagged hands, worst first. */
  flagged: readonly ReviewHandInput[];
}

export interface ReviewRequestOptions {
  model?: string;
  /** Add the anonymised action log of each flagged hand. Off by default: decisions and numbers only. */
  includeActionLog?: boolean;
  maxHands?: number;
}

export interface ReviewRequest {
  model: string;
  system: string;
  user: string;
  maxOutputTokens: number;
  /** "H1" -> real hand id. */
  refs: Readonly<Record<string, string>>;
  handsIncluded: number;
  includesActionLog: boolean;
  inputTokensEstimate: number;
  /** Upper bound: all input plus a full-length answer. */
  maxCostUsd: number;
  /** False when the prompt is over MAX_INPUT_TOKENS; the UI must not send it. */
  withinLimits: boolean;
}

export const REVIEW_SYSTEM_PROMPT = `You are a poker coach reviewing one finished online no-limit hold'em session for a player who studies away from the table.

You are given numbers computed by the player's study app: a decision grade, counts per street, estimated bb lost on bad calls and folds, leak-finder counts and a list of flagged hands with each decision's price, equity estimate and verdict. The opponent ranges behind the equity numbers are estimates, so treat them as guidance, not as truth.

Rules:
- Ground every claim in the numbers you were given. Do not invent hands, cards, results or statistics.
- Refer to a hand only by its reference (H1, H2, ...) from the input. Never mention a reference that is not in the input.
- Do not give advice for a hand in progress; this is a review of finished hands.
- If the sample is small, say so and keep conclusions modest. Results over a few hundred hands are mostly variance.
- Be specific and brief. Write in plain language for an improving amateur. Explain pot odds and equity in one sentence when you use them.
- Reply with JSON only, matching the requested schema.`;

/** JSON schema for the answer (used for structured outputs and documented in the design note). */
export const REVIEW_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['summary', 'mistakes', 'leaks', 'strengths', 'study'],
  properties: {
    summary: { type: 'string' },
    mistakes: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['hand', 'title', 'explanation', 'fix'],
        properties: {
          hand: { type: 'string' },
          title: { type: 'string' },
          explanation: { type: 'string' },
          fix: { type: 'string' },
        },
      },
    },
    leaks: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'evidence', 'advice'],
        properties: {
          name: { type: 'string' },
          evidence: { type: 'string' },
          advice: { type: 'string' },
        },
      },
    },
    strengths: { type: 'array', items: { type: 'string' } },
    study: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['topic', 'why', 'drill'],
        properties: {
          topic: { type: 'string' },
          why: { type: 'string' },
          drill: { type: 'string' },
        },
      },
    },
  },
} as const;

const f1 = (n: number): string => n.toFixed(1);
const sgn = (n: number): string => `${n >= 0 ? '+' : ''}${n.toFixed(1)}`;
const STREET_NAME = { PRE: 'Preflop', FLOP: 'Flop', TURN: 'Turn', RIVER: 'River' } as const;

/** Rough token count: 1 token per 3.5 characters, rounded up (errs on the high side). */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 3.5);
}

export function estimateCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number,
): number | undefined {
  const p = MODEL_PRICES[model];
  return p ? (inputTokens * p.input + outputTokens * p.output) / 1_000_000 : undefined;
}

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Replaces every player name in a string with its alias, longest names first. */
function scrubber(aliases: ReadonlyMap<string, string>): (text: string) => string {
  const names = [...aliases.keys()].filter((n) => n !== '').sort((a, b) => b.length - a.length);
  if (names.length === 0) return (t) => t;
  const re = new RegExp(names.map(escapeRe).join('|'), 'g');
  return (t) => t.replace(re, (m) => aliases.get(m) ?? 'player');
}

function aliasesFor(hand: Hand, heroName: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const p of hand.players) {
    if (p.name === heroName) map.set(p.name, 'Hero');
    else map.set(p.name, p.position ? `Villain(${p.position})` : `Villain(seat ${p.seat})`);
  }
  return map;
}

const seatLabel = (p: Player | undefined, alias: string): string =>
  p?.position ? `${alias === 'Hero' ? 'Hero' : p.position}` : alias;

function actionLog(hand: Hand, heroName: string, bb: number): string[] {
  const byName = new Map(hand.players.map((p) => [p.name, p]));
  const lines: string[] = [];
  let street = '';
  for (const a of hand.actions) {
    if (a.type === 'postAnte') continue;
    if (a.street !== street) {
      street = a.street;
      const board = hand.board.slice(0, { PRE: 0, FLOP: 3, TURN: 4, RIVER: 5 }[a.street]);
      lines.push(
        `${STREET_NAME[a.street]}${board.length ? ` [${board.map(cardToString).join(' ')}]` : ''}:`,
      );
    }
    const who = seatLabel(byName.get(a.player), a.player === heroName ? 'Hero' : 'Villain');
    const to = (a.toAmount ?? a.amount) / bb;
    const verb =
      a.type === 'call'
        ? `calls ${f1(a.amount / bb)}`
        : a.type === 'bet'
          ? `bets ${f1(a.amount / bb)}`
          : a.type === 'raise'
            ? `raises to ${f1(to)}`
            : a.type === 'allin'
              ? `all-in ${f1(to)}`
              : a.type === 'postSB'
                ? `posts SB ${f1(a.amount / bb)}`
                : a.type === 'postBB'
                  ? `posts BB ${f1(a.amount / bb)}`
                  : a.type;
    lines.push(`  ${who} ${verb}`);
  }
  return lines;
}

function describeHand(
  ref: string,
  h: ReviewHandInput,
  src: ReviewSource,
  includeLog: boolean,
): string {
  const aliases = aliasesFor(h.hand, src.heroName);
  const clean = scrubber(aliases);
  const me = h.hand.players.find((p) => p.name === src.heroName);
  const lines = [
    `${ref}: Hero ${me?.position ?? '?'} with ${(me?.cards ?? []).map(cardToString).join(' ') || 'unknown cards'}` +
      `${h.hand.board.length ? `, board ${h.hand.board.map(cardToString).join(' ')}` : ''}; ` +
      `pot ${f1(h.potBB)} bb, hero result ${sgn(h.resultBB)} bb. Flagged: ${clean(h.reason)}`,
  ];
  for (const d of h.reviews) {
    if (d.verdict === 'good' || d.verdict === 'neutral') continue;
    const nums = [
      d.needPct !== undefined ? `needs ${d.needPct.toFixed(0)}% equity` : '',
      d.equity !== undefined ? `has ~${(d.equity * 100).toFixed(0)}% vs estimated range` : '',
      d.evBB !== undefined ? `EV of calling ${sgn(d.evBB)} bb` : '',
    ].filter((s) => s !== '');
    lines.push(
      `  ${STREET_NAME[d.street]}, ${clean(d.actionText)} -> ${d.verdict.toUpperCase()}: ${clean(d.headline)}` +
        `${nums.length ? ` (${nums.join(', ')})` : ''}. App advice: ${clean(d.should)}`,
    );
    if (d.flagIds.length > 0) lines.push(`    Leak rules fired: ${d.flagIds.join(', ')}`);
  }
  if (includeLog) {
    lines.push('  Action log (bb):');
    for (const l of actionLog(h.hand, src.heroName, src.bb)) lines.push(`  ${clean(l)}`);
  }
  return lines.join('\n');
}

function describeSession(src: ReviewSource): string {
  const r = src.report;
  const lines = [
    `Session: ${src.facts.stakesLabel}, ${src.facts.handsDealt} hands dealt, result ${sgn(src.facts.netBB)} bb (${sgn(src.facts.bbPer100)} bb/100).`,
    r.grade
      ? `App grade: ${r.grade} (${r.score}/100) over ${r.decisions} decisions: ${r.good} good, ${r.close} close, ${r.bad} bad, ${r.neutral} judgement calls.`
      : `No grade (${r.decisions} decisions, too few).`,
    `Estimated bb lost on bad calls: ${f1(r.lostOnCallsBB)}; bb missed on bad folds: ${f1(r.missedOnFoldsBB)}.`,
    'By street (good % of judged decisions / bad count):',
    ...(['PRE', 'FLOP', 'TURN', 'RIVER'] as const).map((s) => {
      const st = r.byStreet[s];
      return `  ${STREET_NAME[s]}: ${st.judged ? `${st.goodPct}%` : 'n/a'} of ${st.judged} judged, ${st.bad} bad`;
    }),
  ];
  if (r.leakCounts.length > 0) {
    lines.push('Leak finder (rule: times fired):');
    for (const l of r.leakCounts.slice(0, 8)) {
      const rule = ALL_RULES.find((x) => x.id === l.ruleId);
      lines.push(`  ${l.ruleId} ${rule?.title ?? ''}: ${l.count}`);
    }
  }
  lines.push('App conclusions:', ...r.conclusions.map((c) => `  - ${c}`));
  return lines.join('\n');
}

/** Builds the full request. Names, table names and hand ids never appear in it. */
export function buildSessionReviewRequest(
  src: ReviewSource,
  options: ReviewRequestOptions = {},
): ReviewRequest {
  const model = options.model ?? DEFAULT_REVIEW_MODEL;
  const includesActionLog = options.includeActionLog === true;
  const flagged = src.flagged.slice(
    0,
    Math.min(options.maxHands ?? MAX_REVIEW_HANDS, MAX_REVIEW_HANDS),
  );
  const refs: Record<string, string> = {};
  const blocks = flagged.map((h, i) => {
    const ref = `H${i + 1}`;
    refs[ref] = h.hand.id;
    return describeHand(ref, h, src, includesActionLog);
  });
  const user = [
    describeSession(src),
    '',
    flagged.length > 0
      ? `Flagged hands (worst first, ${flagged.length}):\n${blocks.join('\n\n')}`
      : 'No hands were flagged.',
    '',
    'Review this session: the biggest mistakes (only hands listed above, by reference), the leaks the numbers point to, what went well, and what to study next.',
  ].join('\n');

  const inputTokensEstimate = estimateTokens(REVIEW_SYSTEM_PROMPT) + estimateTokens(user);
  return {
    model,
    system: REVIEW_SYSTEM_PROMPT,
    user,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    refs,
    handsIncluded: flagged.length,
    includesActionLog,
    inputTokensEstimate,
    maxCostUsd: estimateCostUsd(model, inputTokensEstimate, MAX_OUTPUT_TOKENS) ?? 0,
    withinLimits: inputTokensEstimate <= MAX_INPUT_TOKENS,
  };
}

export interface AiReview {
  summary: string;
  mistakes: { hand: string; handId: string; title: string; explanation: string; fix: string }[];
  leaks: { name: string; evidence: string; advice: string }[];
  strengths: string[];
  study: { topic: string; why: string; drill: string }[];
  /** Mistakes the model attached to a hand that was not in the input; dropped, counted here. */
  droppedMistakes: number;
}

export type ParsedReview = { ok: true; review: AiReview } | { ok: false; error: string };

const str = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim() ? v.trim() : undefined;
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const obj = (v: unknown): Record<string, unknown> =>
  typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {};

/**
 * Reads the model's answer. Tolerates a code fence around the JSON, rejects anything that is not the
 * expected shape, and drops mistakes that point at a hand the app did not send, so a link in the UI
 * can never lead to a hand that was invented.
 */
export function parseSessionReview(
  text: string,
  refs: Readonly<Record<string, string>>,
): ParsedReview {
  const body = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch {
    return { ok: false, error: 'The answer was not valid JSON.' };
  }
  const o = obj(raw);
  const summary = str(o['summary']);
  if (summary === undefined) return { ok: false, error: 'The answer has no summary.' };

  let dropped = 0;
  const mistakes: AiReview['mistakes'] = [];
  for (const m of arr(o['mistakes'])) {
    const x = obj(m);
    const hand = str(x['hand']);
    const title = str(x['title']);
    const explanation = str(x['explanation']);
    const fix = str(x['fix']);
    if (!title || !explanation || !fix) continue;
    const handId = hand ? (Object.hasOwn(refs, hand) ? refs[hand] : undefined) : undefined;
    if (hand === undefined || handId === undefined) {
      dropped++;
      continue;
    }
    mistakes.push({ hand, handId, title, explanation, fix });
  }
  const leaks = arr(o['leaks']).flatMap((l) => {
    const x = obj(l);
    const name = str(x['name']);
    const evidence = str(x['evidence']);
    const advice = str(x['advice']);
    return name && evidence && advice ? [{ name, evidence, advice }] : [];
  });
  const study = arr(o['study']).flatMap((l) => {
    const x = obj(l);
    const topic = str(x['topic']);
    const why = str(x['why']);
    const drill = str(x['drill']);
    return topic && why && drill ? [{ topic, why, drill }] : [];
  });
  const strengths = arr(o['strengths']).flatMap((s) => {
    const t = str(s);
    return t ? [t] : [];
  });
  return {
    ok: true,
    review: { summary, mistakes, leaks, strengths, study, droppedMistakes: dropped },
  };
}
