import { describe, expect, it } from 'vitest';
import { buildHand, BB, type Seat } from '../../tests/helpers/handBuilder';
import type { Hand } from '../model/types';
import { decisionContexts } from './context';
import { DEFAULT_LEAK_CONFIG, resolveConfig, type LeakConfig } from './leakConfig';
import { ALL_RULES, analyseHand } from './leaks/rules';

const seats = (
  heroCards: string,
  heroPos: Seat['position'] = 'BTN',
  villainPos: Seat['position'] = 'BB',
): Seat[] => [
  { name: 'Hero', position: heroPos, cards: heroCards },
  { name: 'V', position: villainPos },
];
const ids = (hand: Hand, cfg: LeakConfig = DEFAULT_LEAK_CONFIG): string[] =>
  analyseHand(hand, 'Hero', BB, cfg).map((f) => f.ruleId);
const has = (hand: Hand, rule: string, cfg?: LeakConfig): boolean => ids(hand, cfg).includes(rule);

describe('H8: decision context', () => {
  it('3-bet pot where the hero faces a flop raise: prices are right', () => {
    const hand = buildHand(
      seats('Ac Kd'),
      [
        ['PRE', 'V', 'raise', 3],
        ['PRE', 'Hero', 'raise', 9],
        ['PRE', 'V', 'call'],
        ['FLOP', 'V', 'check'],
        ['FLOP', 'Hero', 'bet', 6],
        ['FLOP', 'V', 'raise', 20],
        ['FLOP', 'Hero', 'fold'],
      ],
      'As 7h 2d',
    );
    const last = decisionContexts(hand, 'Hero', BB).at(-1)!;
    expect(last.finalPotType).toBe('3bet');
    expect(last.heroIsPreflopRaiser).toBe(true);
    expect(last.toCallBB).toBeCloseTo(14);
    expect(last.potBB).toBeCloseTo(18 + 6 + 20);
    expect(last.potOdds).toBeCloseTo(44 / 14);
    expect(last.heroBetEarlier).toBe(true);
    expect(last.strength.made).toBe('top pair');
  });
  it('limped pot where the hero is not the raiser', () => {
    const hand = buildHand(
      seats('Jc Td', 'BB', 'BTN'),
      [
        ['PRE', 'V', 'call'],
        ['PRE', 'Hero', 'check'],
        ['FLOP', 'Hero', 'check'],
        ['FLOP', 'V', 'bet', 1],
        ['FLOP', 'Hero', 'call'],
      ],
      'Ks 9h 2d',
    );
    const last = decisionContexts(hand, 'Hero', BB).at(-1)!;
    expect(last.finalPotType).toBe('limped');
    expect(last.heroIsPreflopRaiser).toBe(false);
    expect(last.preflopRaiser).toBeUndefined();
  });
});

describe('L1: big preflop call outside the strict range', () => {
  const jam = (cards: string, size = 84): Hand =>
    buildHand(seats(cards), [
      ['PRE', 'V', 'raise', size],
      ['PRE', 'Hero', 'call'],
    ]);
  it('flags 77 calling an 84 bb jam, not AA or KK', () => {
    expect(has(jam('7c 7d'), 'L1')).toBe(true);
    expect(has(jam('Ac Ad'), 'L1')).toBe(false);
    expect(has(jam('Kc Kd'), 'L1')).toBe(false);
  });
  it('G9: the threshold is config, per-stakes overrides apply to that stake only, and bb scaling is neutral', () => {
    const h = jam('7c 7d', 35);
    expect(has(h, 'L1')).toBe(false);
    expect(has(h, 'L1', { ...DEFAULT_LEAK_CONFIG, bigCallBB: 30 })).toBe(true);
    const stakes = { sb: 50, bb: 100, ante: 0, unit: 'cents' as const };
    const other = { sb: 1, bb: 2, ante: 0, unit: 'cents' as const };
    const overrides = { '50/100': { bigCallBB: 30 } };
    expect(has(h, 'L1', resolveConfig({}, overrides, stakes))).toBe(true);
    expect(has(h, 'L1', resolveConfig({}, overrides, other))).toBe(false);
    // the same hand at 100x the stakes gets the same flags
    const scaled: Hand = {
      ...h,
      players: h.players.map((p) => ({ ...p, startStack: p.startStack * 100, bet: p.bet * 100 })),
      actions: h.actions.map((a) => ({
        ...a,
        amount: a.amount * 100,
        ...(a.toAmount !== undefined ? { toAmount: a.toAmount * 100 } : {}),
      })),
      pot: h.pot * 100,
    };
    const cfg = { ...DEFAULT_LEAK_CONFIG, bigCallBB: 30 };
    expect(analyseHand(scaled, 'Hero', BB * 100, cfg).map((f) => f.ruleId)).toEqual(ids(h, cfg));
  });
});

describe('L2: stack-off after a 4-bet or 5-bet with less than QQ+/AK', () => {
  const fiveBet = (cards: string): Hand =>
    buildHand(seats(cards), [
      ['PRE', 'V', 'raise', 3],
      ['PRE', 'Hero', 'raise', 9],
      ['PRE', 'V', 'raise', 24],
      ['PRE', 'Hero', 'allin', 100],
    ]);
  it('flags A3s, not QQ or AK', () => {
    expect(has(fiveBet('Ac 3c'), 'L2')).toBe(true);
    expect(has(fiveBet('Qc Qd'), 'L2')).toBe(false);
    expect(has(fiveBet('Ac Kd'), 'L2')).toBe(false);
  });
});

const BOARD5 = 'Ks 7d 2c 9h 4s';
const toRiver = (cards: string, board = BOARD5): Hand =>
  buildHand(
    seats(cards),
    [
      ['PRE', 'V', 'raise', 3],
      ['PRE', 'Hero', 'call'],
      ['FLOP', 'V', 'bet', 4],
      ['FLOP', 'Hero', 'call'],
      ['TURN', 'V', 'bet', 10],
      ['TURN', 'Hero', 'call'],
      ['RIVER', 'V', 'bet', 20],
      ['RIVER', 'Hero', 'call'],
    ],
    board,
  );

describe('L3: river call with no pair', () => {
  it('flags ten-high, not a pair', () => {
    expect(has(toRiver('Tc 8c'), 'L3')).toBe(true);
    expect(has(toRiver('Kc 5d'), 'L3')).toBe(false);
    expect(has(toRiver('7c 5d'), 'L3')).toBe(false);
  });
});

describe('L4: called a raise with ace-high or a gutshot only', () => {
  const raised = (cards: string, board: string): Hand =>
    buildHand(
      seats(cards),
      [
        ['PRE', 'Hero', 'raise', 3],
        ['PRE', 'V', 'call'],
        ['FLOP', 'V', 'check'],
        ['FLOP', 'Hero', 'bet', 4],
        ['FLOP', 'V', 'raise', 12],
        ['FLOP', 'Hero', 'call'],
      ],
      board,
    );
  it('flags AJo on 3-7-3, not a nut flush draw', () => {
    expect(has(raised('Ac Jd', '3s 7h 3d'), 'L4')).toBe(true);
    expect(has(raised('Ah 5h', 'Kh 7h 2c'), 'L4')).toBe(false);
  });
});

describe('L5: barrelling with nothing after being called', () => {
  const barrel = (cards: string): Hand =>
    buildHand(
      seats(cards),
      [
        ['PRE', 'Hero', 'raise', 3],
        ['PRE', 'V', 'call'],
        ['FLOP', 'V', 'check'],
        ['FLOP', 'Hero', 'bet', 4],
        ['FLOP', 'V', 'call'],
        ['TURN', 'V', 'check'],
        ['TURN', 'Hero', 'bet', 9],
      ],
      '2s 7h 3d 9c',
    );
  it('flags QJ high on the turn, not top pair', () => {
    expect(has(barrel('Qc Jd'), 'L5')).toBe(true);
    expect(has(barrel('Ac 9d'), 'L5')).toBe(false);
  });
});

describe('L6: open-limp', () => {
  it('flags a first-in limp, not a BB check', () => {
    const limp = buildHand(seats('Qc Qd', 'BTN', 'BB'), [
      ['PRE', 'V', 'postBB'],
      ['PRE', 'Hero', 'call'],
    ]);
    expect(has(limp, 'L6')).toBe(true);
    const check = buildHand(seats('Qc Qd', 'BB', 'BTN'), [
      ['PRE', 'V', 'call'],
      ['PRE', 'Hero', 'check'],
    ]);
    expect(has(check, 'L6')).toBe(false);
  });
});

describe('L7: small 3-bet or 4-bet', () => {
  it('flags 3-betting to 1.7x, not 3x', () => {
    const small = buildHand(seats('Kc Kd'), [
      ['PRE', 'V', 'raise', 3],
      ['PRE', 'Hero', 'raise', 5],
    ]);
    const normal = buildHand(seats('Kc Kd'), [
      ['PRE', 'V', 'raise', 3],
      ['PRE', 'Hero', 'raise', 9],
    ]);
    expect(has(small, 'L7')).toBe(true);
    expect(has(normal, 'L7')).toBe(false);
  });
});

describe('L8: folded getting better than 8:1', () => {
  const folded = (bet: number): Hand =>
    buildHand(
      seats('Kc Kd'),
      [
        ['PRE', 'Hero', 'raise', 10],
        ['PRE', 'V', 'call'],
        ['FLOP', 'V', 'bet', bet],
        ['FLOP', 'Hero', 'fold'],
      ],
      '2s 7h 3d',
    );
  it('flags folding to a tiny bet into a big pot, not getting 2:1', () => {
    expect(has(folded(1), 'L8')).toBe(true);
    expect(has(folded(10), 'L8')).toBe(false);
  });
});

describe('L9: donk lead as the preflop caller', () => {
  it('flags the caller leading into the raiser, not the raiser c-betting', () => {
    const donk = buildHand(
      seats('Jc 7d', 'BB', 'BTN'),
      [
        ['PRE', 'V', 'raise', 3],
        ['PRE', 'Hero', 'call'],
        ['FLOP', 'Hero', 'bet', 2],
      ],
      'Js 9h 2d',
    );
    const cbet = buildHand(
      seats('Jc 7d', 'BTN', 'BB'),
      [
        ['PRE', 'Hero', 'raise', 3],
        ['PRE', 'V', 'call'],
        ['FLOP', 'V', 'check'],
        ['FLOP', 'Hero', 'bet', 2],
      ],
      'Js 9h 2d',
    );
    expect(has(donk, 'L9')).toBe(true);
    expect(has(cbet, 'L9')).toBe(false);
  });
});

describe('L10: pot of 50 bb or more', () => {
  it('flags 50 bb, not 49 bb', () => {
    const pot = (bb: number): Hand =>
      buildHand(seats('Ac Kd'), [
        ['PRE', 'Hero', 'raise', bb],
        ['PRE', 'V', 'call'],
      ]);
    expect(has(pot(25), 'L10')).toBe(true);
    expect(has(pot(24.5), 'L10')).toBe(false);
  });
});

describe('flag details', () => {
  it('every flag has a message, severity, street and bb at risk, and rules have versions', () => {
    const flags = analyseHand(toRiver('Tc 8c'), 'Hero', BB, DEFAULT_LEAK_CONFIG);
    expect(flags.length).toBeGreaterThan(0);
    for (const f of flags) {
      expect(f.message.length).toBeGreaterThan(10);
      expect([1, 2, 3]).toContain(f.severity);
      expect(f.bbAtRisk).toBeGreaterThan(0);
    }
    expect(ALL_RULES.map((r) => r.id)).toEqual([
      'L1',
      'L2',
      'L3',
      'L4',
      'L5',
      'L6',
      'L7',
      'L8',
      'L9',
      'L10',
    ]);
    expect(ALL_RULES.every((r) => r.version >= 1)).toBe(true);
  });
  it('hands the hero did not play produce no flags', () => {
    const hand = buildHand(
      [
        { name: 'Hero', position: 'BTN' },
        { name: 'V', position: 'BB' },
      ],
      [
        ['PRE', 'Hero', 'raise', 25],
        ['PRE', 'V', 'call'],
      ],
    );
    expect(ids(hand)).toEqual([]);
  });
});
