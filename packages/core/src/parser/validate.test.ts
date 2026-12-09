import { describe, expect, it } from 'vitest';
import { parseCard } from '../engine/cards';
import type { Action, Hand, Player } from '../model/types';
import { validateHand } from './validate';

const cards = (...c: string[]) => c.map(parseCard);

const player = (over: Partial<Player> & { name: string; seat: number }): Player => ({
  startStack: 1000,
  bet: 0,
  win: 0,
  rake: 0,
  ...over,
});

const action = (over: Partial<Action> & Pick<Action, 'player' | 'type'>): Action => ({
  street: 'PRE',
  amount: 0,
  allIn: false,
  ...over,
});

/** A valid 3-handed hand: BTN folds, SB 5 and BB 10 play, BB wins 19 (rake 1). */
function validHand(over: Partial<Hand> = {}): Hand {
  return {
    id: 'test:1',
    sessionId: 'test:s',
    start: '2026-01-01 00:00:00',
    buttonSeat: 1,
    players: [
      player({ name: 'Btn', seat: 1, position: 'BTN' }),
      player({ name: 'Sb', seat: 2, position: 'SB', bet: 10, win: 0 }),
      player({ name: 'Bb', seat: 3, position: 'BB', bet: 10, win: 19, rake: 1 }),
    ],
    actions: [
      action({ player: 'Sb', type: 'postSB', amount: 5 }),
      action({ player: 'Bb', type: 'postBB', amount: 10 }),
      action({ player: 'Btn', type: 'fold' }),
      action({ player: 'Sb', type: 'call', amount: 5 }),
    ],
    board: [],
    pot: 20,
    rake: 1,
    warnings: [],
    ...over,
  };
}

describe('M1.8 / test plan 1.4: invariants', () => {
  it('a valid hand has no problems', () => {
    expect(validateHand(validHand())).toEqual([]);
  });

  it('chip conservation: nets plus rake sum to zero (within one unit of rounding)', () => {
    const bad = validHand({
      players: [
        player({ name: 'Btn', seat: 1, position: 'BTN' }),
        player({ name: 'Sb', seat: 2, position: 'SB', bet: 10 }),
        player({ name: 'Bb', seat: 3, position: 'BB', bet: 10, win: 50, rake: 1 }),
      ],
    });
    expect(validateHand(bad).some((m) => /chip conservation/i.test(m))).toBe(true);

    const rounding = validHand({
      players: [
        player({ name: 'Sb', seat: 2, position: 'SB', bet: 10 }),
        player({ name: 'Bb', seat: 3, position: 'BB', bet: 10, win: 20, rake: 0 }),
        player({ name: 'Btn', seat: 1, position: 'BTN', win: 1 }),
      ],
      rake: 0,
    });
    expect(validateHand(rounding).some((m) => /chip conservation/i.test(m))).toBe(false);
  });

  it('at most one player can be the button', () => {
    const bad = validHand({
      players: [
        player({ name: 'A', seat: 1, position: 'BTN' }),
        player({ name: 'B', seat: 2, position: 'BTN', bet: 10 }),
        player({ name: 'C', seat: 3, position: 'BB', bet: 10, win: 19, rake: 1 }),
      ],
    });
    expect(validateHand(bad).some((m) => /button/i.test(m))).toBe(true);
  });

  it('a dead button (nobody is BTN) is allowed', () => {
    const dead = validHand({
      players: [
        player({ name: 'A', seat: 2, position: 'SB', bet: 10 }),
        player({ name: 'B', seat: 3, position: 'BB', bet: 10, win: 19, rake: 1 }),
      ],
    });
    expect(validateHand(dead).filter((m) => /button/i.test(m))).toEqual([]);
  });

  it('blinds must be posted by the SB and BB seats', () => {
    const bad = validHand({
      actions: [
        action({ player: 'Btn', type: 'postSB', amount: 5 }),
        action({ player: 'Bb', type: 'postBB', amount: 10 }),
      ],
    });
    expect(validateHand(bad).some((m) => /small blind/i.test(m))).toBe(true);
  });

  it('heads-up: the BTN posts the small blind', () => {
    const hu = validHand({
      players: [
        player({ name: 'A', seat: 1, position: 'BTN', bet: 10, win: 0 }),
        player({ name: 'B', seat: 2, position: 'BB', bet: 10, win: 19, rake: 1 }),
      ],
      actions: [
        action({ player: 'A', type: 'postSB', amount: 5 }),
        action({ player: 'B', type: 'postBB', amount: 10 }),
      ],
    });
    expect(validateHand(hu).filter((m) => /small blind/i.test(m))).toEqual([]);
  });

  it('no card appears twice across the board and known hole cards', () => {
    const bad = validHand({
      board: cards('As', 'Kd', '2c'),
      players: [
        player({ name: 'Btn', seat: 1, position: 'BTN', cards: cards('As', 'Qh') }),
        player({ name: 'Sb', seat: 2, position: 'SB', bet: 10 }),
        player({ name: 'Bb', seat: 3, position: 'BB', bet: 10, win: 19, rake: 1 }),
      ],
    });
    expect(validateHand(bad).some((m) => /duplicate card/i.test(m))).toBe(true);
  });

  it('partially shown cards are included in the duplicate check', () => {
    const bad = validHand({
      board: cards('Ad', 'Kd', '2c'),
      players: [
        player({ name: 'Btn', seat: 1, position: 'BTN', knownCards: cards('Ad') }),
        player({ name: 'Sb', seat: 2, position: 'SB', bet: 10 }),
        player({ name: 'Bb', seat: 3, position: 'BB', bet: 10, win: 19, rake: 1 }),
      ],
    });
    expect(validateHand(bad).some((m) => /duplicate card/i.test(m))).toBe(true);
  });

  it.each([1, 2, 6])('board length %i is invalid', (n) => {
    const board = cards('2c', '3c', '4c', '5c', '6c', '7c').slice(0, n);
    expect(validateHand(validHand({ board })).some((m) => /board/i.test(m))).toBe(true);
  });

  it.each([0, 3, 4, 5])('board length %i is valid', (n) => {
    const board = cards('2c', '3c', '4c', '5c', '6c').slice(0, n);
    expect(validateHand(validHand({ board })).filter((m) => /board/i.test(m))).toEqual([]);
  });

  it('nobody puts in more than their starting stack', () => {
    const bad = validHand({
      players: [
        player({ name: 'Btn', seat: 1, position: 'BTN' }),
        player({ name: 'Sb', seat: 2, position: 'SB', bet: 10, startStack: 8 }),
        player({ name: 'Bb', seat: 3, position: 'BB', bet: 10, win: 19, rake: 1 }),
      ],
    });
    expect(validateHand(bad).some((m) => /stack/i.test(m))).toBe(true);
  });

  it('every message is plain text and does not repeat the whole hand', () => {
    const msgs = validateHand(validHand({ board: cards('2c', '3c') }));
    for (const m of msgs) expect(m.length).toBeLessThan(160);
  });
});

describe('all-in cashout and dead blinds', () => {
  it('skips chip conservation when a player took an all-in cashout (the site paid them)', () => {
    const cashoutHand = validHand({
      players: [
        player({ name: 'Btn', seat: 1, position: 'BTN' }),
        player({ name: 'Sb', seat: 2, position: 'SB', bet: 100, win: 0 }),
        player({ name: 'Bb', seat: 3, position: 'BB', bet: 100, win: 123, cashout: true }),
      ],
      rake: 0,
    });
    expect(validateHand(cashoutHand).filter((m) => /chip conservation/i.test(m))).toEqual([]);
  });

  it('still checks conservation when nobody cashed out', () => {
    const noCashout = validHand({
      players: [
        player({ name: 'Btn', seat: 1, position: 'BTN' }),
        player({ name: 'Sb', seat: 2, position: 'SB', bet: 100, win: 0 }),
        player({ name: 'Bb', seat: 3, position: 'BB', bet: 100, win: 123 }),
      ],
      rake: 0,
    });
    expect(validateHand(noCashout).some((m) => /chip conservation/i.test(m))).toBe(true);
  });

  it('counts dead blinds as dead money, not as an uncalled bet', () => {
    const dead = validHand({
      players: [
        player({ name: 'Joiner', seat: 1, position: 'CO', bet: 6, dead: 2 }),
        player({ name: 'Sb', seat: 2, position: 'SB', bet: 2 }),
        player({ name: 'Bb', seat: 3, position: 'BB', bet: 4, win: 12 }),
      ],
      actions: [],
      rake: 0,
    });
    expect(validateHand(dead).filter((m) => /chip conservation/i.test(m))).toEqual([]);
  });
});
