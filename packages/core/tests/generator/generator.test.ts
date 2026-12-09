/**
 * M1.10: property tests G4/G5. A seeded generator plays random legal hands (2-10 players, side
 * pots, uncalled bets, splits, all-ins, rake, cash and tournament) and writes them as Fortuna
 * XML together with the net it knows for every player from its own side-pot accounting. The
 * parser must read them all without errors and arrive at the same nets.
 */
import { describe, expect, it } from 'vitest';
import { cardToString } from '../../src/engine/cards';
import { fortunaAdapter } from '../../src/parser/formats/fortuna';
import { createRng, generateSession, type GeneratedHand } from './generator';

const SESSIONS = 500;
const HANDS_PER_SESSION = 20; // 10,000 hands in total
const sessions = Array.from({ length: SESSIONS }, (_, i) =>
  generateSession(1000 + i, { hands: HANDS_PER_SESSION }),
);

describe('generator', () => {
  it('is deterministic for a seed and differs between seeds', () => {
    expect(generateSession(7, { hands: 5 }).xml).toBe(generateSession(7, { hands: 5 }).xml);
    expect(generateSession(7, { hands: 5 }).xml).not.toBe(generateSession(8, { hands: 5 }).xml);
  });

  it('keeps its own books balanced: nets plus rake are zero in every hand', () => {
    for (const s of sessions) {
      for (const h of s.hands) {
        const sum = [...h.nets.values()].reduce((a, b) => a + b, 0);
        expect(sum + h.rake).toBe(0);
      }
    }
  });

  it('covers the interesting shapes', () => {
    const hands = sessions.flatMap((s) => s.hands);
    expect(new Set(sessions.map((s) => s.players.length))).toEqual(
      new Set([2, 3, 4, 5, 6, 7, 8, 9, 10]),
    );
    expect(hands.some((h) => h.sidePots >= 2)).toBe(true);
    expect(hands.some((h) => h.uncalled > 0)).toBe(true);
    expect(hands.some((h) => h.splitPot)).toBe(true);
    expect(hands.some((h) => h.rake > 0)).toBe(true);
    expect(hands.some((h) => h.showdown)).toBe(true);
    expect(hands.some((h) => !h.showdown)).toBe(true);
    expect(hands.some((h) => h.board.length === 5)).toBe(true);
    expect(sessions.some((s) => s.unit === 'chips')).toBe(true);
    expect(sessions.some((s) => s.unit === 'cents')).toBe(true);
  });
});

describe('G4: 10,000 generated hands parse cleanly', () => {
  it('parses every session with no warnings and the right hand count', () => {
    let total = 0;
    const problems: string[] = [];
    for (const s of sessions) {
      const r = fortunaAdapter.parse(s.xml, { heroNames: [s.hero] });
      if (r.warnings.length > 0) problems.push(`seed ${s.seed}: ${r.warnings[0]?.message}`);
      if (r.hands.length !== s.hands.length) problems.push(`seed ${s.seed}: hand count`);
      total += r.hands.length;
    }
    expect(problems).toEqual([]);
    expect(total).toBe(SESSIONS * HANDS_PER_SESSION);
  }, 120_000);

  it('reads stakes, hole cards, board, bets, wins and rake back exactly', () => {
    const problems: string[] = [];
    for (const s of sessions) {
      const r = fortunaAdapter.parse(s.xml, { heroNames: [s.hero] });
      if (r.sessions[0]?.stakes.bb !== s.bigBlind) problems.push(`seed ${s.seed}: big blind`);
      r.hands.forEach((hand, i) => {
        const want = s.hands[i] as GeneratedHand;
        const where = `seed ${s.seed} hand ${i}`;
        if (hand.board.map(cardToString).join(' ') !== want.board.join(' '))
          problems.push(`${where}: board`);
        if (hand.rake !== want.rake) problems.push(`${where}: rake`);
        for (const p of hand.players) {
          if (p.bet !== want.bets.get(p.name)) problems.push(`${where} ${p.name}: bet`);
          if (p.win !== want.wins.get(p.name)) problems.push(`${where} ${p.name}: win`);
          const cards = want.holeCards.get(p.name)?.join(' ');
          if (p.cards?.map(cardToString).join(' ') !== cards) {
            problems.push(`${where} ${p.name}: cards`);
          }
        }
      });
    }
    expect(problems.slice(0, 10)).toEqual([]);
  }, 120_000);
});

describe('G5: parsed nets equal the nets the generator knows', () => {
  it('holds for every player of every hand, taken as the hero in turn', () => {
    let checked = 0;
    const problems: string[] = [];
    for (const s of sessions) {
      for (const name of s.players) {
        const r = fortunaAdapter.parse(s.xml, { heroNames: [name] });
        r.hands.forEach((hand, i) => {
          const want = (s.hands[i] as GeneratedHand).nets.get(name);
          if (hand.heroNet !== want) {
            problems.push(
              `seed ${s.seed} hand ${i} ${name}: parsed ${hand.heroNet}, known ${want}`,
            );
          }
          checked++;
        });
      }
    }
    expect(problems.slice(0, 10)).toEqual([]);
    expect(checked).toBeGreaterThan(SESSIONS * HANDS_PER_SESSION);
  }, 180_000);
});
describe('rng', () => {
  it('gives reproducible numbers in range', () => {
    const a = createRng(42);
    const b = createRng(42);
    for (let i = 0; i < 100; i++) {
      const x = a.int(3, 9);
      expect(x).toBe(b.int(3, 9));
      expect(x).toBeGreaterThanOrEqual(3);
      expect(x).toBeLessThanOrEqual(9);
    }
  });
});
