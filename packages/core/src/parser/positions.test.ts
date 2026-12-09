import { describe, expect, it } from 'vitest';
import { assignPositions, POSITION_TABLE } from './positions';

/** Small deterministic PRNG so the "random seats" tests are repeatable. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomSeats(n: number, rand: () => number): number[] {
  const all = Array.from({ length: 10 }, (_, i) => i + 1);
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [all[i], all[j]] = [all[j] as number, all[i] as number];
  }
  return all.slice(0, n).sort((a, b) => a - b);
}

describe('G3: position table', () => {
  it.each([
    [2, ['BTN', 'BB']],
    [3, ['BTN', 'SB', 'BB']],
    [4, ['CO', 'BTN', 'SB', 'BB']],
    [5, ['HJ', 'CO', 'BTN', 'SB', 'BB']],
    [6, ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']],
    [7, ['UTG', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB']],
    [8, ['UTG', 'UTG+1', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB']],
    [9, ['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB']],
    [10, ['UTG', 'UTG+1', 'UTG+2', 'MP', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB']],
  ])('has the documented names for %i players', (n, names) => {
    expect(POSITION_TABLE[n]).toEqual(names);
  });
});

describe('P10: 2 to 10 players, non-contiguous seats', () => {
  it('assigns the table, reading clockwise from the player after the big blind', () => {
    const rand = mulberry32(42);
    for (let n = 3; n <= 10; n++) {
      for (let trial = 0; trial < 25; trial++) {
        const seats = randomSeats(n, rand);
        const button = seats[Math.floor(rand() * n)] as number;
        const result = assignPositions(seats, button);

        // clockwise order starting at the button: button, SB, BB, UTG, ...
        const start = seats.indexOf(button);
        const fromButton = Array.from({ length: n }, (_, i) => seats[(start + i) % n] as number);
        const table = POSITION_TABLE[n] as readonly string[];
        // table is listed starting after the BB, so BTN is at index n-3
        fromButton.forEach((seat, i) => {
          expect(result.get(seat), `n=${n} seats=${seats} button=${button} seat=${seat}`).toBe(
            table[(n - 3 + i) % n],
          );
        });
      }
    }
  });

  it('works on a hand-checked 6-handed example', () => {
    const r = assignPositions([2, 4, 5, 7, 8, 10], 5);
    expect([...r.entries()].sort((a, b) => a[0] - b[0])).toEqual([
      [2, 'HJ'],
      [4, 'CO'],
      [5, 'BTN'],
      [7, 'SB'],
      [8, 'BB'],
      [10, 'UTG'],
    ]);
  });

  it('gives every player a distinct position', () => {
    const rand = mulberry32(7);
    for (let n = 2; n <= 10; n++) {
      const seats = randomSeats(n, rand);
      const r = assignPositions(seats, seats[0] as number);
      expect(new Set(r.values()).size).toBe(n);
    }
  });

  it('does not depend on the order the seats are given in', () => {
    const a = assignPositions([1, 3, 5, 8], 3);
    const b = assignPositions([8, 5, 1, 3], 3);
    expect([...a.entries()].sort()).toEqual([...b.entries()].sort());
  });
});

describe('P11: heads-up', () => {
  it('button is BTN (who also posts the small blind) and the other player is BB', () => {
    const r = assignPositions([3, 9], 9);
    expect(r.get(9)).toBe('BTN');
    expect(r.get(3)).toBe('BB');
  });
});

describe('P9: dead button and missing small blind', () => {
  it('dead button: nobody is BTN, the next seat is SB, then BB', () => {
    // button on empty seat 4; players clockwise after it: 5, 8, 10, 2 (5 slots incl. the empty button)
    const r = assignPositions([2, 5, 8, 10], 4);
    expect(r.get(5)).toBe('SB');
    expect(r.get(8)).toBe('BB');
    expect(r.get(10)).toBe('HJ');
    expect(r.get(2)).toBe('CO');
    expect([...r.values()]).not.toContain('BTN');
  });

  it('dead button heads-up: SB then BB', () => {
    const r = assignPositions([2, 6], 4);
    expect(r.get(6)).toBe('SB');
    expect(r.get(2)).toBe('BB');
  });

  it('missing small blind: button stays BTN, the next player is BB', () => {
    // 4 players, button seat 2, but nobody posted the small blind
    const r = assignPositions([2, 4, 6, 9], 2, { smallBlindPosted: false });
    expect(r.get(2)).toBe('BTN');
    expect(r.get(4)).toBe('BB');
    expect(r.get(6)).toBe('HJ');
    expect(r.get(9)).toBe('CO');
    expect([...r.values()]).not.toContain('SB');
  });

  it('rejects impossible tables', () => {
    expect(() => assignPositions([], 1)).toThrow();
    expect(() => assignPositions([1, 1, 2], 1)).toThrow(/duplicate/i);
    expect(() => assignPositions([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 11)).toThrow(/too many/i);
    expect(() => assignPositions([1], 1)).toThrow();
  });
});
