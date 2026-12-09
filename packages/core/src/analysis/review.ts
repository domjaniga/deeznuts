import { cardToString, type Card } from '../engine/cards';
import { equity as computeEquity } from '../engine/equity';
import { expandRange } from '../engine/ranges';
import type { Hand, Street } from '../model/types';
import { lookup, bestAction } from '../study/charts';
import { chartFor } from '../study/rfiCharts';
import type { Rng } from '../study/random';
import { decisionContexts, type DecisionContext } from './context';
import { DEFAULT_LEAK_CONFIG, type LeakConfig } from './leakConfig';
import { analyseHand } from './leaks/rules';
import { needEquity } from './potOdds';
import { estimateVillain, rfiPosition } from './villainRange';

export type Verdict = 'good' | 'bad' | 'close' | 'neutral';
export type Kind = 'fold' | 'check' | 'call' | 'bet' | 'raise';

export interface DecisionReview {
  step: number;
  street: Street;
  kind: Kind;
  actionText: string;
  potBB: number;
  toCallBB: number;
  /** Break-even equity in percent, when there was a bet to call. */
  needPct?: number;
  /** Hero equity (0 to 1) against the estimated range. */
  equity?: number;
  /** Equity against the opponent's real hand, only when it was shown (hindsight, not used for the verdict). */
  equityVsActual?: number;
  villain?: string;
  rangeLabel?: string;
  /** Average result of calling, in bb, compared with folding (0). Only when facing a bet. */
  evBB?: number;
  evLabel?: '+EV' | '-EV' | '~0 EV';
  verdict: Verdict;
  headline: string;
  why: string[];
  should: string;
  spot: string[];
  flagIds: string[];
}

export interface ReviewOptions {
  rng?: Rng;
  samples?: number;
  /** Most boards to enumerate exactly before sampling (default 300000). */
  maxExact?: number;
  cfg?: LeakConfig;
}

const MARGIN = 0.03;
const PREFLOP_REALISATION = 0.8;
const f1 = (n: number): string => n.toFixed(1);
const pct = (n: number): string => `${(n * 100).toFixed(0)}%`;

function kindOf(c: DecisionContext, bb: number): Kind {
  const t = c.action.type;
  if (t === 'fold' || t === 'check' || t === 'call' || t === 'bet' || t === 'raise') return t;
  if (t === 'allin')
    return c.toCallBB > 0 ? (c.action.amount <= c.toCallBB * bb + 1 ? 'call' : 'raise') : 'bet';
  return 'check';
}

function describeAction(c: DecisionContext, kind: Kind, bb: number): string {
  const to = (c.action.toAmount ?? c.action.amount) / bb;
  if (c.action.type === 'allin') return `All in for ${f1(to)} bb`;
  if (kind === 'call') return `Call ${f1(c.toCallBB)} bb`;
  if (kind === 'bet') return `Bet ${f1(c.action.amount / bb)} bb`;
  if (kind === 'raise') return `Raise to ${f1(to)} bb`;
  return kind === 'fold' ? 'Fold' : 'Check';
}

const HEADLINE: Record<Verdict, string> = {
  good: 'Good decision',
  bad: 'Bad decision',
  close: 'Close call',
  neutral: 'Judgement call',
};

function handName(c: DecisionContext): string {
  const m = c.strength.made;
  if (c.board.length === 0) return c.handClass;
  if (m === 'none') return c.strength.hasRealDraw ? 'a draw' : `no pair (${c.handClass})`;
  return m === 'top pair' && c.strength.kicker ? `top pair, ${c.strength.kicker} kicker` : m;
}

function spotTips(c: DecisionContext, need: number | undefined, kind: Kind): string[] {
  const tips: string[] = [];
  if (need !== undefined) {
    tips.push(
      `Price check, in five seconds: call ÷ (pot + call) = ${f1(c.toCallBB)} ÷ ${f1(c.potBB + c.toCallBB)} = ${(need * 100).toFixed(0)}%. If you win more often than that, calling makes money.`,
    );
  }
  if (c.strength.outs > 0) {
    const mult = c.board.length === 3 ? 4 : 2;
    tips.push(
      `You had ${c.strength.outs} outs. Rule of thumb: outs × ${mult} ≈ ${Math.min(99, c.strength.outs * mult)}% to hit${c.board.length === 3 ? ' by the river' : ' on the next card'}.`,
    );
  }
  if (c.board.length > 0 && c.strength.made === 'none' && !c.strength.hasRealDraw) {
    tips.push(
      'Ask yourself what you beat. With no pair and no draw you only win if the other player is bluffing, so you need a price of roughly 2 to 1 or better and a villain who bluffs a lot.',
    );
  }
  if (c.board.length > 0 && kind !== 'fold')
    tips.push(
      'Ask what worse hands would bet or call here. If the answer is "almost none", the opponent usually has you beaten.',
    );
  tips.push(
    "Before every big decision, say the opponent's likely range out loud. Their earlier bets and calls tell you which hands are still possible.",
  );
  return tips;
}

/**
 * Reviews every decision the hero made in a hand: price, equity against an estimated range,
 * the average result (EV) of calling, a verdict and a plain explanation. The opponent range is
 * an estimate built from position and betting, so verdicts are guidance, not proof.
 */
export function reviewHand(
  hand: Hand,
  heroName: string,
  bb: number,
  options: ReviewOptions = {},
): DecisionReview[] {
  const cfg = options.cfg ?? DEFAULT_LEAK_CONFIG;
  const contexts = decisionContexts(hand, heroName, bb);
  if (contexts.length === 0) return [];
  const flags = analyseHand(hand, heroName, bb, cfg);
  const out: DecisionReview[] = [];

  for (const c of contexts) {
    const kind = kindOf(c, bb);
    const base = {
      step: c.step,
      street: c.street,
      kind,
      actionText: describeAction(c, kind, bb),
      potBB: c.potBB,
      toCallBB: c.toCallBB,
      flagIds: flags.filter((f) => f.step === c.step).map((f) => f.ruleId),
    };
    const flagMessages = flags
      .filter((f) => f.step === c.step)
      .map((f) => `Leak finder (${f.ruleId}): ${f.message}`);
    const firstIn =
      c.street === 'PRE' &&
      c.raisesBefore === 0 &&
      !hand.actions
        .slice(0, c.step)
        .some(
          (a) =>
            a.type !== 'postSB' &&
            a.type !== 'postBB' &&
            a.type !== 'postAnte' &&
            a.type !== 'fold',
        );
    const pos = rfiPosition(c.position);

    // Preflop, first in: compare with the opening chart.
    if (firstIn && pos && c.toCallBB >= 0) {
      const f = lookup(chartFor(pos), c.handClass);
      const inRange = bestAction(f) === 'raise';
      const limp = kind === 'call';
      let verdict: Verdict;
      let why: string;
      let should: string;
      if (kind === 'raise' || (c.action.type === 'allin' && kind !== 'call')) {
        verdict = inRange ? 'good' : 'bad';
        why = inRange
          ? `${c.handClass} is in the ${pos} opening range, so raising first in is standard.`
          : `${c.handClass} is not in the ${pos} opening range on your chart.`;
        should = inRange
          ? 'Raising was right. Keep the size to 2.5 to 3 bb.'
          : `Fold. Hands outside the ${pos} range lose money over time when opened.`;
      } else if (limp) {
        verdict = 'bad';
        why = `Limping ${c.handClass} from ${c.position} gives the blinds a cheap flop and makes your hand easy to read.`;
        should = inRange
          ? `Raise to 2.5 to 3 bb. ${c.handClass} is in the ${pos} opening range, so it should always be a raise, never a limp.`
          : 'Fold. If it is not strong enough to raise, it is not strong enough to limp.';
      } else {
        verdict = inRange ? 'close' : 'good';
        why = inRange
          ? `${c.handClass} is in the ${pos} opening range, so folding it gives up a small, regular profit.`
          : `${c.handClass} is outside the ${pos} opening range, so folding is right.`;
        should = inRange
          ? 'Raise to 2.5 to 3 bb. A fold is not a disaster, but this hand belongs in the range.'
          : 'Folding was right.';
      }
      out.push({
        ...base,
        verdict,
        headline: HEADLINE[verdict],
        why: [why, ...flagMessages],
        should,
        spot: [
          `Open your chart beside the table. Your position (${c.position}) decides how wide you can go: UTG and HJ are tight, CO is wider, BTN and SB widest.`,
          'Never limp first in: the choice is always raise or fold.',
        ],
      });
      continue;
    }

    // Everything else: equity against an estimated range.
    const hero = c.hole;
    const dead = [...hero, ...c.board];
    const est = estimateVillain(hand, c.step, heroName, dead);
    let eq: number | undefined;
    let vsActual: number | undefined;
    if (est && est.combos.length > 0) {
      const opts = {
        ...(options.rng ? { rng: options.rng } : {}),
        samples: options.samples ?? 20_000,
        maxExact: options.maxExact ?? 300_000,
      };
      eq = computeEquity([[hero[0], hero[1]]], est.combos, c.board, opts).equity;
      const real = hand.players.find((p) => p.name === est.name)?.cards;
      if (real && real.length === 2) {
        const r = real as readonly [Card, Card];
        const dup = [...hero, ...c.board].some((x) =>
          r.some((y) => y.rank === x.rank && y.suit === x.suit),
        );
        if (!dup)
          vsActual = computeEquity(
            [[hero[0], hero[1]]],
            expandRange(r.map(cardToString).join(''), c.board),
            c.board,
            { ...opts, samples: 4000 },
          ).equity;
      }
    }
    const facing = c.toCallBB > 0;
    const need = facing ? needEquity({ pot: c.potBB, toCall: c.toCallBB }) : undefined;
    const realisation = c.street === 'PRE' && !c.allInAfter ? PREFLOP_REALISATION : 1;
    const eqAdj = eq === undefined ? undefined : eq * realisation;
    let ev: number | undefined;
    if (facing && eqAdj !== undefined) ev = eqAdj * c.potBB - (1 - eqAdj) * c.toCallBB;
    const evLabel = ev === undefined ? undefined : ev > 0.05 ? '+EV' : ev < -0.05 ? '-EV' : '~0 EV';

    let verdict: Verdict = 'neutral';
    if (facing && need !== undefined && eqAdj !== undefined) {
      if (kind === 'call')
        verdict = eqAdj >= need + MARGIN ? 'good' : eqAdj >= need - MARGIN ? 'close' : 'bad';
      else if (kind === 'fold')
        verdict = eqAdj <= need - MARGIN ? 'good' : eqAdj >= need + MARGIN ? 'bad' : 'close';
      else if (eqAdj < need - MARGIN && c.strength.made === 'none' && !c.strength.hasRealDraw)
        verdict = 'close';
    } else if (eq !== undefined) {
      if (kind === 'bet' && eq < 0.2 && !c.strength.hasRealDraw) verdict = 'close';
      if (kind === 'check' && eq > 0.75) verdict = 'close';
    }
    const flagged = flags.some((f) => f.step === c.step && f.severity >= 2);
    if (flagged && (verdict === 'neutral' || verdict === 'close')) verdict = 'bad';

    const hn = handName(c);
    const range = est ? `${est.name}'s likely hands (${est.label})` : undefined;
    const why: string[] = [];
    if (facing && need !== undefined)
      why.push(
        `The pot was ${f1(c.potBB)} bb including the bet and it cost ${f1(c.toCallBB)} bb to continue, so you needed ${(need * 100).toFixed(0)}% equity to break even.`,
      );
    if (eq !== undefined && range) {
      why.push(
        `With ${hn}, you had about ${pct(eq)} equity against ${range}.${realisation < 1 ? ` Before the flop we count only ${(realisation * 100).toFixed(0)}% of that, because you will not always see all five cards in position.` : ''}`,
      );
    } else why.push('There was not enough information to estimate what the opponent held.');
    if (ev !== undefined)
      why.push(
        `On average, calling here ${ev >= 0 ? 'wins' : 'loses'} about ${f1(Math.abs(ev))} bb compared with folding (${evLabel}).`,
      );
    if (vsActual !== undefined)
      why.push(
        `In hindsight: against the hand they actually showed you had ${pct(vsActual)}. That does not make a decision good or bad, since you could not know it.`,
      );
    if (!facing && kind === 'bet')
      why.push(
        'A bet makes money from worse hands that call and better hands that fold, so its value depends on how this opponent reacts, not on a single number.',
      );
    if (!facing && kind === 'check' && eq !== undefined && eq > 0.75)
      why.push(
        'You checked a very strong hand; opponents that bet after a check would have paid you more.',
      );
    if (kind === 'raise' && facing)
      why.push(
        'A raise also wins when the opponent folds, which the equity number cannot show. Judge it by what you expect them to do.',
      );
    why.push(...flagMessages);

    let should: string;
    if (verdict === 'good')
      should = `Your ${kind === 'call' ? 'call' : kind === 'fold' ? 'fold' : kind} was right here. Keep making this decision.`;
    else if (facing && kind === 'call')
      should =
        verdict === 'bad'
          ? `Fold. You needed ${need !== undefined ? (need * 100).toFixed(0) : '?'}% and had about ${eq !== undefined ? pct(eq) : '?'}, so calling lost money on average.`
          : 'This was marginal. Either action is close; folding saves variance, calling is fine if you read a bluff.';
    else if (facing && kind === 'fold')
      should =
        verdict === 'bad'
          ? `Call (or raise as a bluff-catcher). The price was good enough that you only needed ${need !== undefined ? (need * 100).toFixed(0) : '?'}%.`
          : 'This was marginal. Folding was acceptable.';
    else if (kind === 'bet' && verdict === 'close')
      should =
        'Betting with so little equity only works as a bluff. Prefer to check unless you have a clear reason it will fold out better hands.';
    else if (kind === 'check' && verdict === 'close')
      should = 'Bet for value. A hand this strong should usually build the pot.';
    else if (verdict === 'bad')
      should =
        'The leak finder marked this spot as a likely mistake; see its note above for the better line.';
    else
      should =
        'No clear mistake. Judge it by whether the plan (value, bluff or pot control) made sense against this opponent.';

    out.push({
      ...base,
      ...(need !== undefined ? { needPct: need * 100 } : {}),
      ...(eq !== undefined ? { equity: eq } : {}),
      ...(vsActual !== undefined ? { equityVsActual: vsActual } : {}),
      ...(est ? { villain: est.name, rangeLabel: est.label } : {}),
      ...(ev !== undefined ? { evBB: ev } : {}),
      ...(evLabel ? { evLabel } : {}),
      verdict,
      headline: HEADLINE[verdict],
      why,
      should,
      spot: spotTips(c, need, kind),
    });
  }
  return out;
}
