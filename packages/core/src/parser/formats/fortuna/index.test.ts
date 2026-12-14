import { describe, expect, it } from 'vitest';
import { cardToString } from '../../../engine/cards';
import {
  act,
  board,
  gameXml,
  pocket,
  round,
  sessionXml,
} from '../../../../tests/helpers/fortunaXml';
import { fortunaAdapter } from './index';

const settings = { heroNames: ['Hero'] };

/** Hero (button, seat 1) raises, villain (BB, seat 4) calls, hero wins on the river. Cash NL €0.05/€0.10. */
const simpleHand = gameXml({
  code: '7000001',
  start: '2026-01-01 12:00:05',
  players: [
    { name: 'Hero', seat: 1, dealer: true, bet: '€0.30', chips: '€5', win: '€0.58', rake: '€0.02' },
    { name: 'Villain', seat: 4, bet: '€0.30', chips: '€4.50', win: '€0' },
  ],
  rounds: [
    round(0, act(1, 'Hero', '€0.05', 1), act(2, 'Villain', '€0.10', 2)),
    round(
      1,
      pocket('Hero', 'HA SK'),
      pocket('Villain', 'X X'),
      act(3, 'Hero', '€0.30', 23),
      act(4, 'Villain', '€0.20', 3),
    ),
    round(2, act(5, 'Villain', '€0', 4), act(6, 'Hero', '€0', 4), board('Flop', 'C3 S5 D8')),
    round(3, act(7, 'Villain', '€0', 4), act(8, 'Hero', '€0', 4), board('Turn', 'D10')),
    round(4, act(9, 'Villain', '€0', 4), act(10, 'Hero', '€0', 4), board('River', 'H2')),
  ],
});

const parse = (xml: string, s = settings) => fortunaAdapter.parse(xml, s);

describe('Fortuna adapter: detect', () => {
  it('recognises Fortuna XML by content', () => {
    const head = sessionXml({ games: [] }).slice(0, 300);
    expect(fortunaAdapter.detect('session_a.xml', head)).toBe(true);
  });

  it('rejects other files', () => {
    expect(fortunaAdapter.detect('notes.txt', 'hello')).toBe(false);
    expect(fortunaAdapter.detect('x.xml', '<?xml version="1.0"?><other/>')).toBe(false);
  });
});

describe('P1, P2: streets and board', () => {
  const { hands } = parse(sessionXml({ games: [simpleHand] }));
  const hand = hands[0]!;

  it('places actions on the right street', () => {
    const streets = hand.actions.map((a) => a.street);
    expect(streets.filter((s) => s === 'PRE')).toHaveLength(4);
    expect(streets.filter((s) => s === 'FLOP')).toHaveLength(2);
    expect(streets.filter((s) => s === 'TURN')).toHaveLength(2);
    expect(streets.filter((s) => s === 'RIVER')).toHaveLength(2);
  });

  it('builds the board in order: flop 3 cards, turn 1, river 1', () => {
    expect(hand.board.map(cardToString)).toEqual(['3c', '5s', '8d', 'Td', '2h']);
  });
});

describe('P7: hidden cards', () => {
  const hand = parse(sessionXml({ games: [simpleHand] })).hands[0]!;

  it('hero cards are known, villain cards are undefined (not "XX")', () => {
    expect(hand.players.find((p) => p.name === 'Hero')?.cards?.map(cardToString)).toEqual([
      'Ah',
      'Ks',
    ]);
    expect(hand.players.find((p) => p.name === 'Villain')?.cards).toBeUndefined();
  });

  it('shown villain cards are kept', () => {
    const shown = gameXml({
      code: '7000002',
      players: [
        { name: 'Hero', seat: 1, dealer: true, bet: '€0.10', win: '€0' },
        { name: 'Villain', seat: 4, bet: '€0.10', win: '€0.20' },
      ],
      rounds: [round(1, pocket('Hero', 'HA SK'), pocket('Villain', 'DQ CQ'))],
    });
    const h = parse(sessionXml({ games: [shown] })).hands[0]!;
    expect(h.players.find((p) => p.name === 'Villain')?.cards?.map(cardToString)).toEqual([
      'Qd',
      'Qc',
    ]);
  });
});

describe('hand and session fields', () => {
  const result = parse(sessionXml({ code: '5000009', games: [simpleHand] }));
  const hand = result.hands[0]!;
  const session = result.sessions[0]!;

  it('G2: ids carry the site prefix', () => {
    expect(hand.id).toBe('fortuna:7000001');
    expect(hand.sessionId).toBe('fortuna:5000009');
    expect(session.id).toBe('fortuna:5000009');
  });

  it('session: stakes in integer cents, table, seats, hero, type', () => {
    expect(session).toMatchObject({
      site: 'fortuna',
      table: 'Testville, 1',
      game: 'NLHE',
      maxSeats: 6,
      heroName: 'Hero',
      type: 'cash',
      durationSec: 683,
      start: '2026-01-01 12:00:00',
    });
    expect(session.stakes).toMatchObject({
      sb: 5,
      bb: 10,
      ante: 0,
      unit: 'cents',
      currency: 'EUR',
    });
  });

  it('players: seats, start stacks in cents, positions, bet, win, rake', () => {
    const hero = hand.players.find((p) => p.name === 'Hero')!;
    expect(hero).toMatchObject({
      seat: 1,
      startStack: 500,
      bet: 30,
      win: 58,
      rake: 2,
      position: 'BTN',
    });
    expect(hand.players.find((p) => p.name === 'Villain')).toMatchObject({
      seat: 4,
      position: 'BB',
    });
    expect(hand.buttonSeat).toBe(1);
  });

  it('N1/N6: hero net and net in bb use that file’s big blind', () => {
    expect(hand.heroNet).toBe(28); // 58 - min(30, 30)
    expect(hand.heroNetBB).toBeCloseTo(2.8);
    expect(hand.rake).toBe(2);
    expect(hand.pot).toBe(60);
  });

  it('is general: a different stake uses its own big blind', () => {
    // Same betting as simpleHand, but the blinds really are NL2 (1c/2c).
    const nl2Hand = simpleHand
      .replace('sum="€0.05" type="1"', 'sum="€0.01" type="1"')
      .replace('sum="€0.10" type="2"', 'sum="€0.02" type="2"');
    const nl2 = parse(sessionXml({ sb: '€0.01', bb: '€0.02', games: [nl2Hand] })).hands[0]!;
    expect(nl2.heroNet).toBe(28);
    expect(nl2.heroNetBB).toBeCloseTo(14);
  });

  it('start time of the hand is kept', () => {
    expect(hand.start).toBe('2026-01-01 12:00:05');
  });
});

describe('G8: hero detection', () => {
  const xml = sessionXml({ games: [simpleHand], nickname: 'Hero' });

  it('uses any nickname from the settings list', () => {
    const r = parse(xml, { heroNames: ['Other', 'Villain'] });
    expect(r.sessions[0]?.heroName).toBe('Villain');
    expect(r.hands[0]?.heroNet).toBe(-30);
  });

  it('falls back to the nickname in the file when the list is empty', () => {
    expect(parse(xml, { heroNames: [] }).sessions[0]?.heroName).toBe('Hero');
  });

  it('warns "hero not found" and sets no hero net when nobody matches', () => {
    const r = parse(xml, { heroNames: ['Nobody'] });
    expect(r.warnings.some((w) => /hero not found/i.test(w.message))).toBe(true);
    expect(r.hands[0]?.heroNet).toBeUndefined();
    expect(r.hands).toHaveLength(1);
  });
});

describe('P6: unknown action types surface as warnings with the hand id', () => {
  it('keeps the hand and the action', () => {
    const odd = gameXml({
      code: '7000003',
      players: [
        { name: 'Hero', seat: 1, dealer: true, bet: '€0.10', win: '€0' },
        { name: 'Villain', seat: 4, bet: '€0.10', win: '€0.20' },
      ],
      rounds: [round(1, act(1, 'Hero', '€0.10', 99))],
    });
    const r = parse(sessionXml({ games: [odd] }));
    expect(r.hands[0]?.actions[0]?.type).toBe('unknown');
    const w = r.warnings.find((x) => /unknown action type 99/i.test(x.message));
    expect(w?.handId).toBe('fortuna:7000003');
  });
});

describe('P9: dead button and missing blinds', () => {
  it('still assigns positions when no player carries the dealer flag', () => {
    const dead = gameXml({
      code: '7000004',
      players: [
        { name: 'Hero', seat: 2, bet: '€0.10', win: '€0' },
        { name: 'A', seat: 5, bet: '€0.05', win: '€0' },
        { name: 'B', seat: 7, bet: '€0.10', win: '€0.25' },
      ],
      rounds: [round(0, act(1, 'A', '€0.05', 1), act(2, 'B', '€0.10', 2))],
    });
    const h = parse(sessionXml({ games: [dead] })).hands[0]!;
    const pos = Object.fromEntries(h.players.map((p) => [p.name, p.position]));
    expect(pos).toMatchObject({ A: 'SB', B: 'BB', Hero: 'CO' });
  });
});

describe('structural problems become warnings, not crashes', () => {
  it('a board with the wrong number of cards is reported', () => {
    const bad = gameXml({
      code: '7000005',
      players: [
        { name: 'Hero', seat: 1, dealer: true },
        { name: 'Villain', seat: 4 },
      ],
      rounds: [round(2, board('Flop', 'C3 S5'))],
    });
    const r = parse(sessionXml({ games: [bad] }));
    expect(r.hands).toHaveLength(1);
    expect(r.warnings.some((w) => /flop/i.test(w.message))).toBe(true);
  });

  it('one unreadable hand does not stop the others', () => {
    const broken = gameXml({
      code: '7000006',
      players: [{ name: 'Hero', seat: 1, dealer: true, bet: 'garbage' }],
      rounds: [],
    });
    const r = parse(sessionXml({ games: [broken, simpleHand] }));
    expect(r.hands.map((h) => h.id)).toContain('fortuna:7000001');
    expect(r.warnings.some((w) => w.handId === 'fortuna:7000006')).toBe(true);
  });
});

describe('P12: corrupt file', () => {
  it('throws a clear file-level error so the importer can skip just this file', () => {
    expect(() => parse('<session><general>')).toThrow(/invalid xml/i);
  });
});

describe('G5: tournaments use chips, not cents', () => {
  it('marks the session as a tournament and keeps whole-chip amounts', () => {
    const t = gameXml({
      code: '7000007',
      players: [
        { name: 'Hero', seat: 1, dealer: true, bet: '300', chips: '10000', win: '600' },
        { name: 'Villain', seat: 4, bet: '300', chips: '10000', win: '0' },
      ],
      rounds: [round(0, act(1, 'Hero', '50', 1), act(2, 'Villain', '100', 2))],
    });
    const r = parse(
      sessionXml({ gametype: 'Holdem NL Tournament 50/100', sb: '50', bb: '100', games: [t] }),
    );
    expect(r.sessions[0]).toMatchObject({ type: 'tournament' });
    expect(r.sessions[0]?.stakes).toMatchObject({ sb: 50, bb: 100, unit: 'chips' });
    expect(r.hands[0]?.players[0]).toMatchObject({ startStack: 10000, bet: 300, win: 600 });
    expect(r.hands[0]?.heroNet).toBe(300);
    expect(r.hands[0]?.heroNetBB).toBeCloseTo(3);
  });
});

describe('TO0: tournament blinds rise, so each hand carries its own big blind', () => {
  const level = (code: string, sb: string, bb: string, win: string) =>
    gameXml({
      code,
      players: [
        { name: 'Hero', seat: 1, dealer: true, bet: bb, chips: '10000', win },
        { name: 'Villain', seat: 4, bet: bb, chips: '10000', win: '0' },
      ],
      rounds: [round(0, act(1, 'Hero', sb, 1), act(2, 'Villain', bb, 2))],
    });
  it('reads the big blind from the posted blind and scales heroNetBB by it', () => {
    const r = parse(
      sessionXml({
        gametype: 'Holdem NL Tournament 50/100',
        sb: '50',
        bb: '100',
        games: [level('7100001', '50', '100', '200'), level('7100002', '200', '400', '800')],
      }),
    );
    expect(r.hands.map((h) => h.bigBlind)).toEqual([100, 400]);
    expect(r.hands[1]?.heroNetBB).toBeCloseTo(1); // +400 chips at 400 bb
  });
  it('cash hands keep the session big blind', () => {
    const r = parse(sessionXml({ games: [simpleHand] }));
    expect(r.hands[0]?.bigBlind).toBe(10);
  });
});

describe('TO0b: the real tournament file shape', () => {
  // Header without blinds or table currency, game type just "Holdem NL", a tournament code, and
  // the blinds and ante written in every hand.
  const hand = (code: string, sb: string, bb: string, ante: string, win: string) =>
    gameXml({
      code,
      level: [sb, bb, ante],
      players: [
        { name: 'Hero', seat: 1, dealer: true, bet: String(Number(bb) * 3), chips: '1,500', win },
        { name: 'Villain', seat: 4, bet: String(Number(bb) * 3), chips: '1,500', win: '0' },
      ],
      rounds: [
        round(0, act(1, 'Hero', sb, 1), act(2, 'Villain', bb, 2)),
        round(
          1,
          act(3, 'Hero', String(Number(bb) * 3), 23),
          act(4, 'Villain', String(Number(bb) * 2), 3),
        ),
      ],
    });
  const file = sessionXml({
    gametype: 'Holdem NL',
    tournament: { code: '8800001', name: 'Daily Turbo' },
    games: [hand('7200001', '10', '20', '0', '120'), hand('7200002', '25', '50', '5', '300')],
  });
  it('is a tournament in chips with no warnings, named after the tournament', () => {
    const r = parse(file);
    expect(r.warnings).toEqual([]);
    expect(r.sessions[0]).toMatchObject({ type: 'tournament', table: 'Daily Turbo' });
    expect(r.sessions[0]?.stakes).toMatchObject({ sb: 10, bb: 20, ante: 0, unit: 'chips' });
  });
  it('reads each hand level from the hand, and thousands separators in stacks', () => {
    const r = parse(file);
    expect(r.hands.map((h) => h.bigBlind)).toEqual([20, 50]);
    expect(r.hands[0]?.players[0]?.startStack).toBe(1500);
    expect(r.hands[1]?.heroNetBB).toBeCloseTo(3); // +150 chips at a 50 big blind
  });
});

describe('P7b: a villain shows only one card', () => {
  it('keeps it as a known card, with no warning and no complete hand', () => {
    const g = gameXml({
      code: '7000008',
      players: [
        { name: 'Hero', seat: 1, dealer: true, bet: '€0.10', win: '€0' },
        { name: 'Villain', seat: 4, bet: '€0.10', win: '€0.20' },
      ],
      rounds: [round(1, pocket('Hero', 'HA SK'), pocket('Villain', 'X S8'))],
    });
    const r = parse(sessionXml({ games: [g] }));
    const v = r.hands[0]!.players.find((p) => p.name === 'Villain')!;
    expect(v.cards).toBeUndefined();
    expect(v.knownCards?.map((c) => (c ? cardToString(c) : undefined))).toEqual([undefined, '8s']);
    expect(r.warnings).toHaveLength(0);
  });
});

describe('M1.8: validation is applied to every parsed hand', () => {
  it('a clean hand produces no warnings', () => {
    expect(parse(sessionXml({ games: [simpleHand] })).warnings).toEqual([]);
  });

  it('an inconsistent hand is kept but gets a warning that names its id', () => {
    const inflated = gameXml({
      code: '7000009',
      players: [
        { name: 'Hero', seat: 1, dealer: true, bet: '€0.10', win: '€5' },
        { name: 'Villain', seat: 4, bet: '€0.10', win: '€0' },
      ],
      rounds: [round(0, act(1, 'Hero', '€0.05', 1), act(2, 'Villain', '€0.10', 2))],
    });
    const r = parse(sessionXml({ games: [inflated] }));
    expect(r.hands).toHaveLength(1);
    const w = r.warnings.find((x) => /chip conservation/i.test(x.message));
    expect(w?.handId).toBe('fortuna:7000009');
    expect(r.hands[0]?.warnings.some((m) => /chip conservation/i.test(m))).toBe(true);
  });

  it('parsing the same file twice gives identical output (deterministic)', () => {
    const xml = sessionXml({ games: [simpleHand] });
    expect(parse(xml)).toEqual(parse(xml));
  });
});

describe('real-file quirks found by running on real hand histories', () => {
  it('dead blind: a joiner posting 6 on a 2/4 game loses 6 and the hand balances', () => {
    const g = gameXml({
      code: '7000011',
      players: [
        { name: 'Hero', seat: 10, bet: '€0.06', win: '€0' },
        { name: 'Sb', seat: 6, bet: '€0.02', win: '€0' },
        { name: 'Bb', seat: 8, bet: '€0.04', win: '€0.12' },
        { name: 'Btn', seat: 5, dealer: true },
      ],
      rounds: [
        round(0, act(1, 'Sb', '€0.02', 1), act(2, 'Bb', '€0.04', 2), act(3, 'Hero', '€0.06', 2)),
        round(1, act(4, 'Btn', '€0', 0), act(5, 'Hero', '€0', 4)),
      ],
    });
    const r = parse(sessionXml({ sb: '€0.02', bb: '€0.04', games: [g] }));
    const hero = r.hands[0]!.players.find((p) => p.name === 'Hero')!;
    expect(hero.dead).toBe(2);
    expect(r.hands[0]!.heroNet).toBe(-6);
    expect(r.warnings.filter((w) => /chip conservation/i.test(w.message))).toEqual([]);
  });

  it('all-in cashout: flagged on the player, nets are win minus the matched bet, no conservation warning', () => {
    const g = gameXml({
      code: '7000012',
      players: [
        { name: 'Hero', seat: 1, dealer: true, bet: '€1', win: '€1.20', cashout: true },
        { name: 'Villain', seat: 4, bet: '€1', win: '€1.90', rake: '€0.10' },
      ],
      rounds: [round(0, act(1, 'Hero', '€0.50', 1), act(2, 'Villain', '€1', 2))],
    });
    const r = parse(sessionXml({ sb: '€0.50', bb: '€1', games: [g] }));
    const hero = r.hands[0]!.players.find((p) => p.name === 'Hero')!;
    expect(hero.cashout).toBe(true);
    expect(r.hands[0]!.heroNet).toBe(20);
    expect(r.warnings.filter((w) => /chip conservation/i.test(w.message))).toEqual([]);
  });
});
