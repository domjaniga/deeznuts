import { describe, expect, it } from 'vitest';
import { computeNets, sumNets } from './net';

const p = (name: string, bet: number, win: number) => ({ name, bet, win });

describe('N1: uncalled bet is returned, not lost', () => {
  it('net = win - min(bet, largest opponent bet)', () => {
    // Hero overbets 100 into a 16 all-in call and loses the 32 pot: hero loses 16, not 100.
    const nets = computeNets([p('Hero', 100, 0), p('Villain', 16, 32)]);
    expect(nets.get('Hero')).toBe(-16);
    expect(nets.get('Villain')).toBe(16);
  });

  it('a bet nobody calls wins only the blinds, not the uncalled raise', () => {
    // Hero raised to 60, the 10 big blind and 5 small blind fold: pot is 10 + 10 + 5 = 25.
    const nets = computeNets([p('Hero', 60, 25), p('BB', 10, 0), p('SB', 5, 0)]);
    expect(nets.get('Hero')).toBe(15);
    expect(nets.get('BB')).toBe(-10);
    expect(nets.get('SB')).toBe(-5);
  });
});

describe('N2: split pot', () => {
  it('each winner gets their share', () => {
    const nets = computeNets([p('A', 50, 50), p('B', 50, 50), p('C', 20, 0)]);
    expect(nets.get('A')).toBe(0);
    expect(nets.get('B')).toBe(0);
    expect(nets.get('C')).toBe(-20);
  });

  it('odd chip splits stay integers', () => {
    const nets = computeNets([p('A', 25, 26), p('B', 25, 25), p('C', 25, 0)]);
    expect(nets.get('A')).toBe(1);
    expect(nets.get('B')).toBe(0);
    for (const v of nets.values()) expect(Number.isInteger(v)).toBe(true);
  });
});

describe('N3: rake', () => {
  it('win is already net of rake, so rake shows up as a small total loss', () => {
    const nets = computeNets([p('Hero', 50, 95), p('Villain', 50, 0)]);
    expect(nets.get('Hero')).toBe(45);
    expect(nets.get('Villain')).toBe(-50);
    expect(sumNets(nets)).toBe(-5); // the 5 of rake
  });
});

describe('N4: multiway all-in with a side pot', () => {
  it('short stack wins the main pot, another player wins the side pot', () => {
    // A all-in for 40, B and C put in 100 each.
    // Main pot 3x40 = 120 -> A. Side pot 2x60 = 120 -> C. B loses 100.
    const nets = computeNets([p('A', 40, 120), p('B', 100, 0), p('C', 100, 120)]);
    expect(nets.get('A')).toBe(80);
    expect(nets.get('B')).toBe(-100);
    expect(nets.get('C')).toBe(20);
    expect(sumNets(nets)).toBe(0);
  });

  it('the largest bettor only risks what was matched by the second largest', () => {
    // B bets 100, C calls only 60 all-in; B takes back 40 uncalled.
    const nets = computeNets([p('B', 100, 0), p('C', 60, 120)]);
    expect(nets.get('B')).toBe(-60);
    expect(nets.get('C')).toBe(60);
  });
});

describe('N5: session net is the sum of hand nets', () => {
  it('adds hand nets and ignores auto top-ups (they are not in the hand data)', () => {
    const hands = [
      computeNets([p('Hero', 10, 0), p('V', 10, 20)]).get('Hero') as number,
      computeNets([p('Hero', 30, 60), p('V', 30, 0)]).get('Hero') as number,
      computeNets([p('Hero', 5, 0), p('V', 5, 10)]).get('Hero') as number,
    ];
    expect(hands).toEqual([-10, 30, -5]);
    expect(hands.reduce((a, b) => a + b, 0)).toBe(15);
  });
});

describe('edge cases', () => {
  it('a player who only watched has net 0', () => {
    expect(computeNets([p('Idle', 0, 0), p('A', 10, 20), p('B', 10, 0)]).get('Idle')).toBe(0);
  });

  it('a single player with a bet (everyone else sat out) keeps the bet', () => {
    expect(computeNets([p('Solo', 10, 10)]).get('Solo')).toBe(0);
  });

  it('returns an entry for every player', () => {
    expect(computeNets([p('A', 1, 2), p('B', 2, 0), p('C', 0, 0)]).size).toBe(3);
  });
});

describe('N7: dead blinds are not an uncalled bet', () => {
  it('a player who joins by posting a big blind with a dead small blind loses both', () => {
    // Joiner posts 6 (4 live big blind + 2 dead), SB posts 2, the real BB (4) wins the 12 pot.
    const nets = computeNets([
      { name: 'Joiner', bet: 6, win: 0, dead: 2 },
      p('Sb', 2, 0),
      p('Bb', 4, 12),
    ]);
    expect(nets.get('Joiner')).toBe(-6);
    expect(nets.get('Sb')).toBe(-2);
    expect(nets.get('Bb')).toBe(8);
    expect(sumNets(nets)).toBe(0);
  });

  it('still returns a real uncalled bet when dead money is present', () => {
    // Joiner 16 in (2 dead), Raiser 25 in but only 14 was matched, blinds 2 and 4; Raiser wins 34 (rake 2).
    const nets = computeNets([
      { name: 'Joiner', bet: 16, win: 0, dead: 2 },
      p('Raiser', 25, 34),
      p('Sb', 2, 0),
      p('Bb', 4, 0),
    ]);
    expect(nets.get('Joiner')).toBe(-16);
    expect(nets.get('Raiser')).toBe(20);
    expect(nets.get('Sb')).toBe(-2);
    expect(nets.get('Bb')).toBe(-4);
    expect(sumNets(nets) + 2).toBe(0); // the 2 of rake
  });

  it('dead money defaults to zero (old behaviour unchanged)', () => {
    expect(computeNets([p('A', 10, 0), p('B', 10, 20)]).get('A')).toBe(-10);
  });
});
