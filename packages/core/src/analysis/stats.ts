import { heroPlayed } from '../model/hero';
import type { Action, Hand, Position } from '../model/types';

/**
 * Player statistics (plan M6.1). Every stat is counted as opportunities and times done, per hand, so
 * any set of hands can be added up. Definitions follow the usual tracker conventions:
 *  - VPIP: the hero put money in on purpose before the flop. Posting a blind or checking the big
 *    blind does not count.
 *  - PFR: the hero raised before the flop. A limp is VPIP but not PFR.
 *  - 3-bet: the hero's chance to raise when facing exactly one raise.
 *  - Fold to 3-bet: the hero opened, was re-raised and had to answer.
 *  - C-bet: the preflop aggressor's chance to bet first on the flop.
 *  - WTSD / W$SD: of the flops the hero saw, how often the hand reached showdown; of those, how often won.
 */

export type StatId = 'vpip' | 'pfr' | 'limp' | 'threeBet' | 'foldTo3Bet' | 'cbet' | 'wtsd' | 'wsd';
export interface Counter {
  opp: number;
  did: number;
}

export interface HandStats extends Record<StatId, Counter> {
  handId: string;
  position?: Position;
  /** Bets and raises after the flop. */
  aggro: number;
  /** Calls after the flop. */
  calls: number;
  netBB: number;
}

const none = (): Counter => ({ opp: 0, did: 0 });
const AGGRESSIVE = new Set(['bet', 'raise', 'allin']);
const POST = new Set(['postSB', 'postBB', 'postAnte']);

export function handStats(hand: Hand, heroName: string): HandStats | undefined {
  if (!heroPlayed(hand, heroName)) return undefined;
  const hero = hand.players.find((p) => p.name === heroName);
  const out: HandStats = {
    handId: hand.id,
    ...(hero?.position ? { position: hero.position } : {}),
    vpip: { opp: 1, did: 0 },
    pfr: { opp: 1, did: 0 },
    limp: none(),
    threeBet: none(),
    foldTo3Bet: none(),
    cbet: none(),
    wtsd: none(),
    wsd: none(),
    aggro: 0,
    calls: 0,
    netBB: hand.heroNetBB ?? 0,
  };

  let street = 'PRE';
  let committed = new Map<string, number>();
  let highest = 0;
  let raises = 0;
  let lastRaiser: string | undefined;
  let heroOpened = false;
  let reraisedAfterOpen = false;
  let heroFoldedPre = false;
  let heroFolded = false;
  let heroActedPre = false;
  let betBeforeHeroOnFlop = false;
  let heroActedFlop = false;
  const flopCbetChance = (): boolean => lastRaiser === heroName;

  for (const a of hand.actions as readonly Action[]) {
    if (a.street !== street) {
      street = a.street;
      committed = new Map();
      highest = 0;
    }
    const before = committed.get(a.player) ?? 0;
    const after = before + a.amount;
    committed.set(a.player, after);
    const raised = AGGRESSIVE.has(a.type) && after > highest;
    const mine = a.player === heroName;

    if (a.street === 'PRE') {
      if (POST.has(a.type)) {
        highest = Math.max(highest, after);
        continue;
      }
      if (mine) {
        const first = !heroActedPre;
        heroActedPre = true;
        if (a.type === 'fold') heroFoldedPre = true;
        if (a.type !== 'fold' && a.type !== 'check') out.vpip.did = 1;
        if (raised) {
          out.pfr.did = 1;
        }
        if (first && raises === 0 && before < highest) {
          out.limp.opp = 1;
          if (a.type === 'call') out.limp.did = 1;
        }
        // The first time the hero faces exactly one raise, before raising themselves.
        if (raises === 1 && !heroOpened && out.threeBet.opp === 0) {
          out.threeBet.opp = 1;
          if (raised) out.threeBet.did = 1;
        }
        if (heroOpened && reraisedAfterOpen && out.foldTo3Bet.opp === 0) {
          out.foldTo3Bet.opp = 1;
          if (a.type === 'fold') out.foldTo3Bet.did = 1;
        }
        if (raised && raises === 0) heroOpened = true;
      } else if (raised && heroOpened) reraisedAfterOpen = true;
      if (raised) {
        raises++;
        lastRaiser = a.player;
      }
      highest = Math.max(highest, after);
      continue;
    }

    // After the flop.
    if (mine && a.type === 'fold') heroFolded = true;
    if (mine) {
      if (raised) out.aggro++;
      else if (a.type === 'call') out.calls++;
    }
    if (a.street === 'FLOP') {
      if (mine && !heroActedFlop) {
        heroActedFlop = true;
        if (flopCbetChance() && !betBeforeHeroOnFlop && !heroFoldedPre) {
          out.cbet.opp = 1;
          if (AGGRESSIVE.has(a.type)) out.cbet.did = 1;
        }
      } else if (!mine && !heroActedFlop && AGGRESSIVE.has(a.type)) betBeforeHeroOnFlop = true;
    }
    highest = Math.max(highest, after);
  }

  const sawFlop = !heroFoldedPre && hand.board.length >= 3;
  if (sawFlop) {
    out.wtsd.opp = 1;
    const folded = new Set(hand.actions.filter((a) => a.type === 'fold').map((a) => a.player));
    const shown = hand.players.some(
      (p) => p.name !== heroName && !folded.has(p.name) && p.cards !== undefined,
    );
    if (!heroFolded && shown) {
      out.wtsd.did = 1;
      out.wsd.opp = 1;
      if ((hand.heroNet ?? 0) > 0) out.wsd.did = 1;
    }
  }
  return out;
}

export interface StatsTotals {
  hands: number;
  counters: Record<StatId, Counter>;
  aggro: number;
  calls: number;
  /** Aggression factor: bets and raises divided by calls, after the flop. */
  af: number | undefined;
  netBB: number;
  bbPer100: number;
}

const IDS: StatId[] = ['vpip', 'pfr', 'limp', 'threeBet', 'foldTo3Bet', 'cbet', 'wtsd', 'wsd'];

export function aggregateStats(list: readonly HandStats[]): StatsTotals {
  const counters = Object.fromEntries(IDS.map((id) => [id, none()])) as Record<StatId, Counter>;
  let aggro = 0;
  let calls = 0;
  let netBB = 0;
  for (const s of list) {
    for (const id of IDS) {
      counters[id].opp += s[id].opp;
      counters[id].did += s[id].did;
    }
    aggro += s.aggro;
    calls += s.calls;
    netBB += s.netBB;
  }
  return {
    hands: list.length,
    counters,
    aggro,
    calls,
    af: calls === 0 ? undefined : aggro / calls,
    netBB,
    bbPer100: list.length === 0 ? 0 : (netBB / list.length) * 100,
  };
}

/** The stat as a percentage, or undefined when there was never a chance to do it. */
export function statValue(c: Counter): number | undefined {
  return c.opp === 0 ? undefined : (c.did / c.opp) * 100;
}

export function statsByPosition(
  list: readonly HandStats[],
): Partial<Record<Position, StatsTotals>> {
  const groups = new Map<Position, HandStats[]>();
  for (const s of list) {
    if (!s.position) continue;
    groups.set(s.position, [...(groups.get(s.position) ?? []), s]);
  }
  return Object.fromEntries([...groups].map(([p, l]) => [p, aggregateStats(l)]));
}

/** The Monday on or before the date written at the start of the string (YYYY-MM-DD ...). */
export function weekStart(start: string): string {
  const [y, m, d] = start.slice(0, 10).split('-').map(Number) as [number, number, number];
  const day = new Date(Date.UTC(y, m - 1, d));
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}

export interface WeekBucket {
  week: string;
  totals: StatsTotals;
}

/** One bucket per week. A session belongs to the week of the day it started. */
export function weeklyTrend(
  sessions: readonly { start: string; stats: readonly HandStats[] }[],
): WeekBucket[] {
  const weeks = new Map<string, HandStats[]>();
  for (const s of sessions) {
    const w = weekStart(s.start);
    weeks.set(w, [...(weeks.get(w) ?? []), ...s.stats]);
  }
  return [...weeks]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([week, list]) => ({ week, totals: aggregateStats(list) }));
}
