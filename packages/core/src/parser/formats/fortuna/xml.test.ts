import { describe, expect, it } from 'vitest';
import {
  act,
  board,
  gameXml,
  pocket,
  round,
  sessionXml,
} from '../../../../tests/helpers/fortunaXml';
import { readFortunaXml } from './xml';

const twoPlayerGame = gameXml({
  code: '7000001',
  start: '2026-01-01 12:00:05',
  players: [
    { name: 'Hero', seat: 1, dealer: true, bet: '€0.10', chips: '€5', win: '€0.19' },
    { name: 'Villain', seat: 4, bet: '€0.10', chips: '€4.50', win: '€0' },
  ],
  rounds: [
    round(0, act(1, 'Hero', '€0.05', 1), act(2, 'Villain', '€0.10', 2)),
    round(
      1,
      pocket('Hero', 'HA SK'),
      pocket('Villain', 'X X'),
      act(3, 'Hero', '€0.05', 3),
      act(4, 'Villain', '€0', 4),
    ),
    round(2, act(5, 'Villain', '€0', 4), board('Flop', 'C3 S5 D8')),
  ],
});

describe('M1.3: reading Fortuna XML', () => {
  const session = readFortunaXml(sessionXml({ games: [twoPlayerGame] }));

  it('extracts the session header', () => {
    expect(session.sessionCode).toBe('5000001');
    expect(session.gametype).toBe('Holdem NL €0.05/€0.10');
    expect(session.tableName).toBe('Testville, 1');
    expect(session.smallBlind).toBe('€0.05');
    expect(session.bigBlind).toBe('€0.10');
    expect(session.nickname).toBe('Hero');
    expect(session.tableSize).toBe(6);
    expect(session.currency).toBe('EUR');
    expect(session.durationSec).toBe(11 * 60 + 23);
    expect(session.start).toBe('2026-01-01 12:00:00');
  });

  it('lists games with their players', () => {
    expect(session.games).toHaveLength(1);
    const g = session.games[0]!;
    expect(g.gameCode).toBe('7000001');
    expect(g.start).toBe('2026-01-01 12:00:05');
    expect(g.players.map((p) => [p.name, p.seat, p.dealer])).toEqual([
      ['Hero', 1, true],
      ['Villain', 4, false],
    ]);
    expect(g.players[0]).toMatchObject({ bet: '€0.10', chips: '€5', win: '€0.19' });
  });

  it('keeps rounds in order and each round’s actions and cards in document order', () => {
    const g = session.games[0]!;
    expect(g.rounds.map((r) => r.no)).toEqual([0, 1, 2]);
    expect(g.rounds[1]!.items.map((i) => i.kind)).toEqual(['cards', 'cards', 'action', 'action']);
    expect(g.rounds[2]!.items.map((i) => i.kind)).toEqual(['action', 'cards']);
  });

  it('exposes action attributes untouched (type kept as raw text)', () => {
    const first = session.games[0]!.rounds[0]!.items[0]!;
    expect(first).toEqual({ kind: 'action', no: 1, player: 'Hero', sum: '€0.05', type: '1' });
  });

  it('exposes cards with owner, kind and text', () => {
    const items = session.games[0]!.rounds[1]!.items;
    expect(items[0]).toEqual({ kind: 'cards', player: 'Hero', type: 'Pocket', text: 'HA SK' });
    expect(items[1]).toEqual({ kind: 'cards', player: 'Villain', type: 'Pocket', text: 'X X' });
    expect(session.games[0]!.rounds[2]!.items[1]).toEqual({
      kind: 'cards',
      type: 'Flop',
      text: 'C3 S5 D8',
    });
  });

  it('reads many games in order', () => {
    const many = readFortunaXml(
      sessionXml({
        games: ['7000001', '7000002', '7000003'].map((code) =>
          gameXml({ code, players: [{ name: 'Hero', seat: 1 }], rounds: [round(0)] }),
        ),
      }),
    );
    expect(many.games.map((g) => g.gameCode)).toEqual(['7000001', '7000002', '7000003']);
  });
});

describe('P12: corrupt or unexpected XML', () => {
  it('gives a clear error for truncated XML', () => {
    const xml = sessionXml({ games: [twoPlayerGame] });
    expect(() => readFortunaXml(xml.slice(0, xml.length - 40))).toThrow(/invalid xml/i);
  });

  it('gives a clear error for empty and non-XML input', () => {
    expect(() => readFortunaXml('')).toThrow(/invalid xml|empty/i);
    expect(() => readFortunaXml('hello world')).toThrow(/invalid xml/i);
  });

  it('rejects XML that is not a hand-history session', () => {
    expect(() => readFortunaXml('<?xml version="1.0"?><other><a/></other>')).toThrow(
      /not a fortuna/i,
    );
  });

  it('error messages never include hand contents', () => {
    const xml = sessionXml({ games: [twoPlayerGame] });
    try {
      readFortunaXml(xml.slice(0, 200));
      expect.unreachable();
    } catch (e) {
      expect((e as Error).message).not.toContain('Villain');
    }
  });
});

describe('cashout attribute', () => {
  it('is read as a boolean on the player', () => {
    const g = gameXml({
      code: '7000010',
      players: [
        { name: 'Hero', seat: 1, cashout: true },
        { name: 'Villain', seat: 4 },
      ],
      rounds: [round(0)],
    });
    const s = readFortunaXml(sessionXml({ games: [g] }));
    expect(s.games[0]!.players.map((p) => p.cashout)).toEqual([true, false]);
  });
});
