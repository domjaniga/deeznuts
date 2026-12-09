import { describe, expect, it } from 'vitest';
import { parseMoney } from '../../money';
import type { RawAction, RawRound } from './xml';
import { convertRounds } from './actions';

const act = (no: number, player: string, sum: string, type: number): RawAction => ({
  kind: 'action',
  no,
  player,
  sum,
  type: String(type),
});
const round = (no: number, ...items: RawAction[]): RawRound => ({ no, items });
const ctx = (stacks: Record<string, string> = {}) => ({
  parseAmount: parseMoney,
  startStacks: new Map(Object.entries(stacks).map(([k, v]) => [k, parseMoney(v)])),
});

describe('P1: rounds map to streets', () => {
  it('round 0 (blinds) and round 1 are preflop; rounds 2-4 are flop, turn, river', () => {
    const { actions } = convertRounds(
      [
        round(0, act(1, 'A', 'â‚¬0.05', 1), act(2, 'B', 'â‚¬0.10', 2)),
        round(1, act(3, 'A', 'â‚¬0.05', 3), act(4, 'B', 'â‚¬0', 4)),
        round(2, act(5, 'B', 'â‚¬0', 4)),
        round(3, act(6, 'B', 'â‚¬0.10', 5)),
        round(4, act(7, 'B', 'â‚¬0', 4)),
      ],
      ctx(),
    );
    expect(actions.map((a) => a.street)).toEqual([
      'PRE',
      'PRE',
      'PRE',
      'PRE',
      'FLOP',
      'TURN',
      'RIVER',
    ]);
  });
});

describe('P5: basic action types', () => {
  it('maps 0/1/2/3/4/5 to fold, postSB, postBB, call, check, bet', () => {
    const { actions } = convertRounds(
      [
        round(0, act(1, 'A', 'â‚¬0.05', 1), act(2, 'B', 'â‚¬0.10', 2)),
        round(1, act(3, 'C', 'â‚¬0', 0), act(4, 'A', 'â‚¬0.05', 3)),
        round(2, act(5, 'A', 'â‚¬0', 4), act(6, 'B', 'â‚¬0.20', 5)),
      ],
      ctx(),
    );
    expect(actions.map((a) => [a.player, a.type, a.amount])).toEqual([
      ['A', 'postSB', 5],
      ['B', 'postBB', 10],
      ['C', 'fold', 0],
      ['A', 'call', 5],
      ['A', 'check', 0],
      ['B', 'bet', 20],
    ]);
  });

  it('keeps the raw action code', () => {
    const { actions } = convertRounds([round(1, act(1, 'A', 'â‚¬0', 0))], ctx());
    expect(actions[0]?.rawType).toBe('0');
  });
});

describe('P3: raise (type 23) is "raise to"', () => {
  it('toAmount = sum and the amount added = sum minus what is already in on the street', () => {
    const { actions } = convertRounds(
      [
        round(0, act(1, 'A', 'â‚¬0.01', 1), act(2, 'B', 'â‚¬0.02', 2)),
        round(1, act(3, 'C', 'â‚¬0.06', 23), act(4, 'A', 'â‚¬0.20', 23), act(5, 'B', 'â‚¬0', 0)),
      ],
      ctx(),
    );
    const raises = actions.filter((a) => a.type === 'raise');
    expect(raises.map((a) => [a.player, a.toAmount, a.amount])).toEqual([
      ['C', 6, 6], // nothing in yet
      ['A', 20, 19], // had the 1c small blind in
    ]);
  });
});

describe('P4: all-in (type 7) amount is the amount added', () => {
  it('amount = sum, allIn = true, toAmount computed from what was already in', () => {
    const { actions } = convertRounds(
      [
        round(0, act(1, 'A', 'â‚¬0.05', 1), act(2, 'B', 'â‚¬0.10', 2)),
        round(1, act(3, 'A', 'â‚¬0.45', 7)),
      ],
      ctx(),
    );
    const allIn = actions.find((a) => a.type === 'allin');
    expect(allIn).toMatchObject({ player: 'A', amount: 45, toAmount: 50, allIn: true });
  });
});

describe('P15: amounts added across one street', () => {
  it('bet 0.10, raise to 0.30, re-raise to 0.90, call', () => {
    const { actions, invested } = convertRounds(
      [
        round(
          2,
          act(1, 'A', 'â‚¬0.10', 5),
          act(2, 'B', 'â‚¬0.30', 23),
          act(3, 'A', 'â‚¬0.90', 23),
          act(4, 'B', 'â‚¬0.60', 3),
        ),
      ],
      ctx(),
    );
    expect(actions.map((a) => [a.player, a.type, a.amount, a.toAmount])).toEqual([
      ['A', 'bet', 10, 10],
      ['B', 'raise', 30, 30],
      ['A', 'raise', 80, 90],
      ['B', 'call', 60, 90],
    ]);
    expect(invested.get('A')).toBe(90);
    expect(invested.get('B')).toBe(90);
  });

  it('street totals restart on each new street', () => {
    const { actions } = convertRounds(
      [
        round(2, act(1, 'A', 'â‚¬0.10', 5), act(2, 'B', 'â‚¬0.10', 3)),
        round(3, act(3, 'A', 'â‚¬0.05', 5)),
      ],
      ctx(),
    );
    expect(actions[2]).toMatchObject({ street: 'TURN', amount: 5, toAmount: 5 });
  });

  it('invested adds up across streets', () => {
    const { invested } = convertRounds(
      [round(1, act(1, 'A', 'â‚¬0.20', 23)), round(2, act(2, 'A', 'â‚¬0.30', 5))],
      ctx(),
    );
    expect(invested.get('A')).toBe(50);
  });
});

describe('all-in detection from the starting stack', () => {
  it('a raise or call that uses the whole stack is flagged all-in', () => {
    const { actions } = convertRounds(
      [round(1, act(1, 'A', 'â‚¬1.26', 23), act(2, 'B', 'â‚¬1.06', 3))],
      ctx({ A: 'â‚¬1.26', B: 'â‚¬1.06' }),
    );
    expect(actions[0]).toMatchObject({ type: 'raise', allIn: true });
    expect(actions[1]).toMatchObject({ type: 'call', allIn: true });
  });

  it('is false when chips remain', () => {
    const { actions } = convertRounds([round(1, act(1, 'A', 'â‚¬0.20', 23))], ctx({ A: 'â‚¬5' }));
    expect(actions[0]?.allIn).toBe(false);
  });
});

describe('P6: unknown action types', () => {
  it('are kept as "unknown" with a warning, and do not crash', () => {
    const { actions, warnings } = convertRounds(
      [round(1, act(1, 'A', 'â‚¬0.10', 99), act(2, 'B', 'â‚¬0', 0))],
      ctx(),
    );
    expect(actions[0]).toMatchObject({ type: 'unknown', rawType: '99', player: 'A' });
    expect(actions).toHaveLength(2);
    expect(warnings.some((w) => /unknown action type 99/i.test(w))).toBe(true);
  });

  it('unknown rounds are reported, not guessed', () => {
    const { actions, warnings } = convertRounds([round(9, act(1, 'A', 'â‚¬0', 4))], ctx());
    expect(actions).toHaveLength(0);
    expect(warnings.some((w) => /round 9/i.test(w))).toBe(true);
  });

  it('unreadable amounts are reported', () => {
    const { warnings } = convertRounds([round(1, act(1, 'A', 'oops', 5))], ctx());
    expect(warnings.some((w) => /amount/i.test(w))).toBe(true);
  });
});
