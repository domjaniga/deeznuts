import type { Hand, Street } from '../../model/types';
import { parseRange } from '../../study/handClass';
import { decisionContexts, type DecisionContext } from '../context';
import type { LeakConfig } from '../leakConfig';

export interface FlagResult {
  ruleId: string;
  version: number;
  /** 1 = worth a look, 2 = a likely mistake, 3 = costly. */
  severity: 1 | 2 | 3;
  street: Street | undefined;
  /** Index of the hero action in the hand; undefined for a whole-hand flag. */
  step: number | undefined;
  message: string;
  /** Hero's total investment in the hand, in bb; ranks the study queue. */
  bbAtRisk: number;
}

export interface RuleInput {
  hand: Hand;
  heroName: string;
  bb: number;
  decisions: DecisionContext[];
  cfg: LeakConfig;
}

type Hit = { step: number | undefined; street: Street | undefined; message: string };

export interface Rule {
  id: string;
  /** Bump when the rule's logic changes: every stored hand is re-checked for this rule. */
  version: number;
  severity: 1 | 2 | 3;
  title: string;
  check(input: RuleInput): Hit[];
}

const bbs = (n: number): string => `${n.toFixed(1)} bb`;
const strictSet = (cfg: LeakConfig): Set<string> => {
  const s = new Set<string>();
  for (const part of cfg.strictRange) for (const h of parseRange(part)) s.add(h);
  return s;
};
const hit = (c: DecisionContext, message: string): Hit => ({
  step: c.step,
  street: c.street,
  message,
});
const AGGRESSIVE = new Set(['bet', 'raise', 'allin']);
const WEAK = new Set(['none', 'weak pair', 'underpair']);

export const ALL_RULES: Rule[] = [
  {
    id: 'L1',
    version: 1,
    severity: 3,
    title: 'Big preflop call with a hand outside the strict range',
    check: ({ decisions, cfg, bb }) => {
      const strict = strictSet(cfg);
      return decisions
        .filter(
          (c) => c.street === 'PRE' && c.toCallBB >= cfg.bigCallBB && !strict.has(c.handClass),
        )
        .filter(
          (c) =>
            c.action.type === 'call' ||
            (c.action.type === 'allin' && c.action.amount <= c.toCallBB * bb + 1),
        )
        .map((c) =>
          hit(
            c,
            `Called ${bbs(c.toCallBB)} preflop with ${c.handClass}. Calls this big are for ${cfg.strictRange.join(', ')} only; most of the time this is a fold.`,
          ),
        );
    },
  },
  {
    id: 'L2',
    version: 1,
    severity: 3,
    title: 'Stacked off after a 4-bet or 5-bet with less than QQ+/AK',
    check: ({ decisions, cfg }) => {
      const strict = strictSet(cfg);
      return decisions
        .filter(
          (c) =>
            c.street === 'PRE' &&
            c.allInAfter &&
            c.raisesBefore >= 2 &&
            c.action.type !== 'fold' &&
            !strict.has(c.handClass),
        )
        .map((c) =>
          hit(
            c,
            `Got all in for about ${bbs(c.effectiveStackBB)} in a pot with ${c.raisesBefore} raises already, holding ${c.handClass}. Only ${cfg.strictRange.join(', ')} belong here.`,
          ),
        );
    },
  },
  {
    id: 'L3',
    version: 1,
    severity: 2,
    title: 'Called the river with no pair',
    check: ({ decisions }) =>
      decisions
        .filter(
          (c) => c.street === 'RIVER' && c.action.type === 'call' && c.strength.made === 'none',
        )
        .map((c) =>
          hit(
            c,
            `Called ${bbs(c.toCallBB)} on the river with no pair. With no pair you only beat a bluff, and few players bluff enough to make this call pay.`,
          ),
        ),
  },
  {
    id: 'L4',
    version: 1,
    severity: 2,
    title: 'Called a raise with ace-high or a gutshot only',
    check: ({ decisions }) =>
      decisions
        .filter(
          (c) =>
            c.street !== 'PRE' &&
            c.action.type === 'call' &&
            c.heroBetEarlier &&
            c.strength.made === 'none',
        )
        .filter((c) => c.strength.draws.flush !== 'draw' && c.strength.draws.straight !== 'oesd')
        .map((c) =>
          hit(
            c,
            `Bet and then called a raise of ${bbs(c.toCallBB)} with no pair and ${c.strength.draws.straight === 'gutshot' ? 'only a gutshot' : 'no real draw'}. A raise here is usually strong.`,
          ),
        ),
  },
  {
    id: 'L5',
    version: 1,
    severity: 2,
    title: 'Barrelled with no pair or a weak pair after being called',
    check: ({ decisions }) =>
      decisions
        .filter(
          (c) =>
            (c.street === 'TURN' || c.street === 'RIVER') &&
            AGGRESSIVE.has(c.action.type) &&
            c.heroWasCalledLastStreet,
        )
        .filter((c) => WEAK.has(c.strength.made) && !c.strength.hasRealDraw)
        .map((c) =>
          hit(
            c,
            `Bet the ${c.street.toLowerCase()} with ${c.strength.made === 'none' ? 'no pair' : c.strength.made} after the earlier bet was called. Someone who calls has something; giving up is often better.`,
          ),
        ),
  },
  {
    id: 'L6',
    version: 1,
    severity: 2,
    title: 'Open-limp',
    check: ({ decisions }) =>
      decisions
        .filter(
          (c) =>
            c.street === 'PRE' &&
            c.action.type === 'call' &&
            c.raisesBefore === 0 &&
            c.position !== 'BB',
        )
        .map((c) =>
          hit(
            c,
            `Limped ${c.handClass} from ${c.position ?? 'the table'}. Raise or fold: limping gives the blinds a cheap flop and tells everyone your hand.`,
          ),
        ),
  },
  {
    id: 'L7',
    version: 1,
    severity: 1,
    title: '3-bet or 4-bet smaller than the minimum multiple',
    check: ({ decisions, cfg }) =>
      decisions
        .filter(
          (c) =>
            c.street === 'PRE' && c.action.type === 'raise' && c.raisesBefore >= 1 && !c.allInAfter,
        )
        .filter((c) => c.raiseRatio !== undefined && c.raiseRatio < cfg.minRaiseRatio)
        .map((c) =>
          hit(
            c,
            `Re-raised to only ${(c.raiseRatio as number).toFixed(1)}x the bet in front. Make it at least ${cfg.minRaiseRatio}x (3x in position, 4x out of position).`,
          ),
        ),
  },
  {
    id: 'L8',
    version: 1,
    severity: 2,
    title: 'Folded getting very good odds',
    check: ({ decisions, cfg }) =>
      decisions
        .filter((c) => c.action.type === 'fold' && c.toCallBB > 0 && c.potOdds > cfg.foldOddsRatio)
        .map((c) =>
          hit(
            c,
            `Folded ${c.handClass} when ${bbs(c.toCallBB)} won a pot of ${bbs(c.potBB)} (${c.potOdds.toFixed(0)} to 1). You only need to win a tiny share of the time.`,
          ),
        ),
  },
  {
    id: 'L9',
    version: 1,
    severity: 1,
    title: 'Donk-led as the preflop caller',
    check: ({ decisions }) =>
      decisions
        .filter(
          (c) =>
            c.street === 'FLOP' &&
            c.action.type === 'bet' &&
            c.firstToBet &&
            !c.heroIsPreflopRaiser &&
            c.preflopRaiser !== undefined &&
            c.raiserStillIn,
        )
        .map((c) =>
          hit(
            c,
            `Led into the preflop raiser on the flop. As the caller, check to the raiser by default.`,
          ),
        ),
  },
  {
    id: 'L10',
    version: 1,
    severity: 1,
    title: 'Big pot',
    check: ({ hand, heroName, bb, cfg }) => {
      const hero = hand.players.find((p) => p.name === heroName);
      if (!hero || hero.bet <= 0 || hand.pot / bb < cfg.bigPotBB) return [];
      return [
        {
          step: undefined,
          street: undefined,
          message: `Pot of ${bbs(hand.pot / bb)}. Always worth a look.`,
        },
      ];
    },
  },
];

/** Run the rules on one hand. A hand the hero did not play gives no flags. */
export function analyseHand(
  hand: Hand,
  heroName: string,
  bb: number,
  cfg: LeakConfig,
  rules: readonly Rule[] = ALL_RULES,
): FlagResult[] {
  const hero = hand.players.find((p) => p.name === heroName);
  if (!hero?.cards || bb <= 0) return [];
  const decisions = decisionContexts(hand, heroName, bb);
  const invested = Math.max(1, hero.bet / bb);
  const out: FlagResult[] = [];
  for (const rule of rules)
    for (const h of rule.check({ hand, heroName, bb, decisions, cfg }))
      out.push({
        ruleId: rule.id,
        version: rule.version,
        severity: rule.severity,
        street: h.street,
        step: h.step,
        message: h.message,
        bbAtRisk: invested,
      });
  return out;
}
