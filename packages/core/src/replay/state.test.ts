import { describe, expect, it } from 'vitest';
import { act, board, gameXml, pocket, round, sessionXml } from '../../tests/helpers/fortunaXml';
import { cardToString } from '../engine/cards';
import { fortunaAdapter } from '../parser/formats/fortuna';
import {
  decisionKind,
  decisionOptions,
  firstPlayStep,
  heroDecisionSteps,
  stateAt,
  toCallAt,
} from './state';

// Hero (BTN) raises to 30, SB folds, BB calls; flop: BB checks, Hero bets 40, BB folds.
const xml = sessionXml({
  games: [
    gameXml({
      code: '7100001',
      players: [
        { name: 'Hero', seat: 1, dealer: true, bet: '€0.70', chips: '€10', win: '€0.65' },
        { name: 'SB', seat: 2, bet: '€0.05', chips: '€10', win: '€0' },
        { name: 'BB', seat: 3, bet: '€0.30', chips: '€10', win: '€0' },
      ],
      rounds: [
        round(0, act(1, 'SB', '€0.05', 1), act(2, 'BB', '€0.10', 2)),
        round(
          1,
          pocket('Hero', 'HA SK'),
          pocket('SB', 'X X'),
          pocket('BB', 'DQ DJ'),
          act(3, 'Hero', '€0.30', 23),
          act(4, 'SB', '€0', 0),
          act(5, 'BB', '€0.20', 3),
        ),
        round(
          2,
          act(6, 'BB', '€0', 4),
          act(7, 'Hero', '€0.40', 5),
          act(8, 'BB', '€0', 0),
          board('Flop', 'C3 S5 D8'),
        ),
      ],
    }),
  ],
});
const result = fortunaAdapter.parse(xml, { heroNames: ['Hero'] });
const hand = result.hands[0]!;
const at = (step: number) => stateAt(hand, step, 'Hero');
const by = (s: ReturnType<typeof at>, name: string) => s.players.find((p) => p.name === name)!;

describe('R1: state after every step', () => {
  it('step 0: nothing posted yet', () => {
    const s = at(0);
    expect(s.pot).toBe(0);
    expect(s.board).toEqual([]);
    expect(by(s, 'Hero').stack).toBe(1000);
    expect(s.toAct).toBe('SB');
  });

  it('after the blinds: stacks reduced, bets in front, pot is their sum', () => {
    const s = at(2);
    expect(by(s, 'SB')).toMatchObject({ stack: 995, bet: 5 });
    expect(by(s, 'BB')).toMatchObject({ stack: 990, bet: 10 });
    expect(s.pot).toBe(15);
    expect(s.street).toBe('PRE');
    expect(s.toAct).toBe('Hero');
  });

  it('after the raise and the fold, the bets are still in front', () => {
    const s = at(4);
    expect(by(s, 'Hero')).toMatchObject({ stack: 970, bet: 30, folded: false });
    expect(by(s, 'SB')).toMatchObject({ folded: true, bet: 5 });
    expect(by(s, 'BB')).toMatchObject({ stack: 990, bet: 10 });
    expect(s.pot).toBe(45);
    expect(s.toAct).toBe('BB');
  });

  it('once the street is over, bets are swept into the pot and the flop shows', () => {
    const s = at(5);
    expect(s.street).toBe('FLOP');
    expect(s.board.map(cardToString)).toEqual(['3c', '5s', '8d']);
    expect(s.players.every((p) => p.bet === 0)).toBe(true);
    expect(by(s, 'BB').stack).toBe(970);
    expect(s.pot).toBe(65);
    expect(s.toAct).toBe('BB');
  });

  it('shows a bet in front mid-street', () => {
    expect(at(6).pot).toBe(65);
    expect(at(6).toAct).toBe('Hero');
    const s = at(7);
    expect(by(s, 'Hero')).toMatchObject({ bet: 40, stack: 930 });
    expect(s.pot).toBe(105);
  });

  it('the board never shows more than the street reached', () => {
    expect(at(4).board).toHaveLength(0);
    expect(at(5).board).toHaveLength(3);
  });
});
describe('R2: final stacks', () => {
  it('the last step pays out: uncalled bet back, pot to the winner, nothing left in the pot', () => {
    const s = at(hand.actions.length);
    expect(s.final).toBe(true);
    expect(s.pot).toBe(0);
    expect(by(s, 'Hero').stack).toBe(1000 + hand.heroNet!);
    expect(by(s, 'Hero').stack).toBe(1035);
    expect(by(s, 'BB').stack).toBe(970);
    expect(by(s, 'SB').stack).toBe(995);
    expect(s.toAct).toBeUndefined();
  });

  it('stepping past the end stays at the end', () => {
    expect(stateAt(hand, 99, 'Hero').step).toBe(hand.actions.length);
  });
});

describe('R5: cards are revealed only when the hand is over', () => {
  it('shows the hero cards throughout and hides villain cards until the end', () => {
    expect(by(at(3), 'Hero').cards?.map(cardToString)).toEqual(['Ah', 'Ks']);
    expect(by(at(3), 'BB').cards).toBeUndefined();
    // The file records the BB's cards here, so they appear at the end; never earlier.
    expect(by(at(hand.actions.length), 'BB').cards?.map(cardToString)).toEqual(['Qd', 'Jd']);
  });

  it('reveals shown cards at the last step only', () => {
    const shown = fortunaAdapter.parse(
      sessionXml({
        games: [
          gameXml({
            code: '7100002',
            players: [
              { name: 'Hero', seat: 1, dealer: true, bet: '€0.10', win: '€0' },
              { name: 'V', seat: 2, bet: '€0.10', win: '€0.20' },
            ],
            rounds: [
              round(0, act(1, 'Hero', '€0.05', 1), act(2, 'V', '€0.10', 2)),
              round(
                1,
                pocket('Hero', 'HA SK'),
                pocket('V', 'DQ CQ'),
                act(3, 'Hero', '€0.05', 3),
                act(4, 'V', '€0', 4),
              ),
            ],
          }),
        ],
      }),
      { heroNames: ['Hero'] },
    ).hands[0]!;
    const mid = stateAt(shown, 2, 'Hero');
    expect(mid.players.find((p) => p.name === 'V')?.cards).toBeUndefined();
    const end = stateAt(shown, shown.actions.length, 'Hero');
    expect(end.players.find((p) => p.name === 'V')?.cards?.map(cardToString)).toEqual(['Qd', 'Qc']);
  });
});

describe('decisions (M3.4)', () => {
  it('first play step is the first non-blind action', () => {
    expect(firstPlayStep(hand)).toBe(2);
  });

  it('lists the hero actions that are real decisions, not blinds', () => {
    expect(heroDecisionSteps(hand, 'Hero')).toEqual([2, 6]);
  });

  it('computes what the hero must call', () => {
    expect(toCallAt(hand, 2, 'Hero')).toBe(10);
    expect(toCallAt(hand, 7, 'Hero')).toBe(0);
    expect(toCallAt(hand, 4, 'BB')).toBe(20);
  });

  it('offers fold/call/raise when facing a bet and check/bet when not', () => {
    expect(decisionOptions(hand, 2, 'Hero')).toEqual(['fold', 'call', 'raise']);
    expect(decisionOptions(hand, 6, 'Hero')).toEqual(['check', 'bet']);
  });

  it('classifies an action to compare with the answer', () => {
    expect(decisionKind(hand.actions[2]!)).toBe('raise');
    expect(decisionKind(hand.actions[3]!)).toBe('fold');
    expect(decisionKind(hand.actions[4]!)).toBe('call');
    expect(decisionKind(hand.actions[5]!)).toBe('call');
    expect(decisionKind(hand.actions[6]!)).toBe('raise');
  });
});
