import { describe, expect, it } from 'vitest';
import { buildHand, type Seat, type Step } from '../../tests/helpers/handBuilder';
import {
  aggregateStats,
  handStats,
  statValue,
  statsByPosition,
  weekStart,
  weeklyTrend,
  type HandStats,
} from './stats';

const seats = (
  pos: Seat['position'] = 'BTN',
  vpos: Seat['position'] = 'BB',
  vcards?: string,
): Seat[] => [
  { name: 'Hero', position: pos, cards: 'Ac Kd' },
  { name: 'V', position: vpos, ...(vcards ? { cards: vcards } : {}) },
];
const stat = (s: Seat[], steps: Step[], board = '') =>
  handStats(buildHand(s, steps, board), 'Hero')!;

describe('VPIP and PFR', () => {
  it('a raise is VPIP and PFR', () => {
    const s = stat(seats(), [
      ['PRE', 'Hero', 'raise', 3],
      ['PRE', 'V', 'fold'],
    ]);
    expect(s.vpip).toEqual({ opp: 1, did: 1 });
    expect(s.pfr).toEqual({ opp: 1, did: 1 });
  });
  it('a limp is VPIP but not PFR, and counts as a limp', () => {
    const s = stat(seats('SB', 'BB'), [
      ['PRE', 'Hero', 'postSB'],
      ['PRE', 'V', 'postBB'],
      ['PRE', 'Hero', 'call'],
      ['PRE', 'V', 'check'],
    ]);
    expect(s.vpip.did).toBe(1);
    expect(s.pfr.did).toBe(0);
    expect(s.limp).toEqual({ opp: 1, did: 1 });
  });
  it('checking the big blind is not VPIP, and posting blinds is not VPIP', () => {
    const s = stat(seats('BB', 'SB'), [
      ['PRE', 'V', 'postSB'],
      ['PRE', 'Hero', 'postBB'],
      ['PRE', 'V', 'call'],
      ['PRE', 'Hero', 'check'],
    ]);
    expect(s.vpip).toEqual({ opp: 1, did: 0 });
    expect(s.limp.opp).toBe(0);
  });
  it('folding preflop is an opportunity without the action', () => {
    const s = stat(seats(), [
      ['PRE', 'V', 'raise', 3],
      ['PRE', 'Hero', 'fold'],
    ]);
    expect(s.vpip).toEqual({ opp: 1, did: 0 });
    expect(s.pfr).toEqual({ opp: 1, did: 0 });
  });
  it('an all-in that only calls is not a raise', () => {
    const s = stat(seats(), [
      ['PRE', 'V', 'raise', 50],
      ['PRE', 'Hero', 'allin', 30],
    ]);
    expect(s.vpip.did).toBe(1);
    expect(s.pfr.did).toBe(0);
  });
});

describe('3-bet and fold to 3-bet', () => {
  it('3-bet opportunity only when facing exactly one raise', () => {
    const open = stat(seats(), [
      ['PRE', 'Hero', 'raise', 3],
      ['PRE', 'V', 'fold'],
    ]);
    expect(open.threeBet.opp).toBe(0);
    const facing1 = stat(seats('BB', 'UTG'), [
      ['PRE', 'V', 'raise', 3],
      ['PRE', 'Hero', 'raise', 10],
      ['PRE', 'V', 'fold'],
    ]);
    expect(facing1.threeBet).toEqual({ opp: 1, did: 1 });
    const call = stat(seats('BB', 'UTG'), [
      ['PRE', 'V', 'raise', 3],
      ['PRE', 'Hero', 'call'],
    ]);
    expect(call.threeBet).toEqual({ opp: 1, did: 0 });
    const facing2 = stat(seats('BB', 'UTG'), [
      ['PRE', 'Hero', 'raise', 3],
      ['PRE', 'V', 'raise', 9],
      ['PRE', 'Hero', 'raise', 25],
    ]);
    expect(facing2.threeBet.opp).toBe(0);
  });
  it('fold to 3-bet counts when the hero opened and was re-raised', () => {
    const folded = stat(seats(), [
      ['PRE', 'Hero', 'raise', 3],
      ['PRE', 'V', 'raise', 10],
      ['PRE', 'Hero', 'fold'],
    ]);
    expect(folded.foldTo3Bet).toEqual({ opp: 1, did: 1 });
    const called = stat(seats(), [
      ['PRE', 'Hero', 'raise', 3],
      ['PRE', 'V', 'raise', 10],
      ['PRE', 'Hero', 'call'],
    ]);
    expect(called.foldTo3Bet).toEqual({ opp: 1, did: 0 });
    const none = stat(seats(), [
      ['PRE', 'Hero', 'raise', 3],
      ['PRE', 'V', 'call'],
    ]);
    expect(none.foldTo3Bet.opp).toBe(0);
  });
});

describe('c-bet, aggression and showdown', () => {
  const pf: Step[] = [
    ['PRE', 'Hero', 'raise', 3],
    ['PRE', 'V', 'call'],
  ];
  it('c-bet: the preflop aggressor bets first on the flop', () => {
    const bet = stat(
      seats(),
      [...pf, ['FLOP', 'V', 'check'], ['FLOP', 'Hero', 'bet', 4], ['FLOP', 'V', 'fold']],
      '2s 7h 3d',
    );
    expect(bet.cbet).toEqual({ opp: 1, did: 1 });
    const check = stat(
      seats(),
      [...pf, ['FLOP', 'V', 'check'], ['FLOP', 'Hero', 'check']],
      '2s 7h 3d',
    );
    expect(check.cbet).toEqual({ opp: 1, did: 0 });
  });
  it('no c-bet chance when the opponent bets first or the hero was not the aggressor', () => {
    const donked = stat(
      seats(),
      [...pf, ['FLOP', 'V', 'bet', 4], ['FLOP', 'Hero', 'call']],
      '2s 7h 3d',
    );
    expect(donked.cbet.opp).toBe(0);
    const caller = stat(
      seats('BB', 'UTG'),
      [
        ['PRE', 'V', 'raise', 3],
        ['PRE', 'Hero', 'call'],
        ['FLOP', 'Hero', 'check'],
        ['FLOP', 'V', 'bet', 4],
        ['FLOP', 'Hero', 'fold'],
      ],
      '2s 7h 3d',
    );
    expect(caller.cbet.opp).toBe(0);
  });
  it('aggression factor counts bets and raises against calls after the flop', () => {
    const s = stat(
      seats(),
      [
        ...pf,
        ['FLOP', 'V', 'check'],
        ['FLOP', 'Hero', 'bet', 4],
        ['FLOP', 'V', 'raise', 12],
        ['FLOP', 'Hero', 'call'],
        ['TURN', 'V', 'check'],
        ['TURN', 'Hero', 'bet', 10],
        ['TURN', 'V', 'fold'],
      ],
      '2s 7h 3d 9c',
    );
    expect(s.aggro).toBe(2);
    expect(s.calls).toBe(1);
  });
  it('went to showdown and won at showdown', () => {
    const steps: Step[] = [
      ...pf,
      ['FLOP', 'V', 'check'],
      ['FLOP', 'Hero', 'check'],
      ['TURN', 'V', 'check'],
      ['TURN', 'Hero', 'check'],
      ['RIVER', 'V', 'check'],
      ['RIVER', 'Hero', 'check'],
    ];
    const h = { ...buildHand(seats('BTN', 'BB', 'Qs Qd'), steps, '2s 7h 3d 9c Jc'), heroNet: 600 };
    const s = handStats(h, 'Hero')!;
    expect(s.wtsd).toEqual({ opp: 1, did: 1 });
    expect(s.wsd).toEqual({ opp: 1, did: 1 });
    const lost = handStats({ ...h, heroNet: -300 }, 'Hero')!;
    expect(lost.wsd).toEqual({ opp: 1, did: 0 });
  });
  it('folding to a bet is a flop seen but no showdown', () => {
    const s = stat(seats(), [...pf, ['FLOP', 'V', 'bet', 4], ['FLOP', 'Hero', 'fold']], '2s 7h 3d');
    expect(s.wtsd).toEqual({ opp: 1, did: 0 });
    expect(s.wsd.opp).toBe(0);
  });
  it('no flop seen means no showdown opportunity', () => {
    const s = stat(seats(), [
      ['PRE', 'Hero', 'raise', 3],
      ['PRE', 'V', 'fold'],
    ]);
    expect(s.wtsd.opp).toBe(0);
  });
});

describe('hands the hero did not play', () => {
  it('have no stats', () => {
    const h = buildHand(
      [
        { name: 'Hero', position: 'BTN' },
        { name: 'V', position: 'BB' },
      ],
      [['PRE', 'V', 'raise', 3]],
    );
    expect(handStats(h, 'Hero')).toBeUndefined();
  });
});

describe('aggregate, value and position', () => {
  const mk = (steps: Step[], pos: Seat['position'] = 'BTN'): HandStats => stat(seats(pos), steps);
  const list = [
    mk(
      [
        ['PRE', 'Hero', 'raise', 3],
        ['PRE', 'V', 'fold'],
      ],
      'BTN',
    ),
    mk(
      [
        ['PRE', 'V', 'raise', 3],
        ['PRE', 'Hero', 'fold'],
      ],
      'BTN',
    ),
    mk(
      [
        ['PRE', 'Hero', 'raise', 3],
        ['PRE', 'V', 'fold'],
      ],
      'CO',
    ),
    mk(
      [
        ['PRE', 'V', 'raise', 3],
        ['PRE', 'Hero', 'fold'],
      ],
      'CO',
    ),
  ];
  it('adds up the counters', () => {
    const t = aggregateStats(list);
    expect(t.hands).toBe(4);
    expect(t.counters.vpip).toEqual({ opp: 4, did: 2 });
    expect(statValue(t.counters.vpip)).toBe(50);
  });
  it('a stat with no opportunities has no value', () => {
    expect(statValue({ opp: 0, did: 0 })).toBeUndefined();
  });
  it('groups by the hero position', () => {
    const by = statsByPosition(list);
    expect(Object.keys(by).sort()).toEqual(['BTN', 'CO']);
    expect(by.BTN!.hands).toBe(2);
    expect(statValue(by.CO!.counters.pfr)).toBe(50);
  });
  it('returns net bb and hands for bb/100 on a known fixture', () => {
    const withNet = list.map((s, i) => ({ ...s, netBB: i === 0 ? 10 : -1 }));
    const t = aggregateStats(withNet);
    expect(t.netBB).toBe(7);
    expect(t.bbPer100).toBeCloseTo(175);
  });
});

describe('weekly buckets (ST1)', () => {
  it('weeks start on Monday', () => {
    expect(weekStart('2026-12-07 12:53:10')).toBe('2026-12-07');
    expect(weekStart('2026-12-13 23:59:59')).toBe('2026-12-07');
    expect(weekStart('2026-12-14 00:00:00')).toBe('2026-12-14');
  });
  it('a session crossing midnight belongs to the day it started', () => {
    const a = stat(seats(), [
      ['PRE', 'Hero', 'raise', 3],
      ['PRE', 'V', 'fold'],
    ]);
    const trend = weeklyTrend([
      { start: '2026-12-06 23:50:00', stats: [a, a] },
      { start: '2026-12-07 00:10:00', stats: [a] },
    ]);
    expect(trend.map((w) => [w.week, w.totals.hands])).toEqual([
      ['2026-11-30', 2],
      ['2026-12-07', 1],
    ]);
  });
});
