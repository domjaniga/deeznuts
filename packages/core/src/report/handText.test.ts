import { describe, expect, it } from 'vitest';
import { act, board, gameXml, pocket, round, sessionXml } from '../../tests/helpers/fortunaXml';
import { fortunaAdapter } from '../parser/formats/fortuna';
import { formatHandText, formatSessionHeader } from './handText';

const xml = sessionXml({
  games: [
    gameXml({
      code: '7000001',
      start: '2026-01-01 12:00:05',
      players: [
        {
          name: 'Hero',
          seat: 1,
          dealer: true,
          bet: '€0.30',
          chips: '€5',
          win: '€0.58',
          rake: '€0.02',
        },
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
        round(3, act(7, 'Villain', '€0.10', 5), act(8, 'Hero', '€0', 0), board('Turn', 'D10')),
      ],
    }),
  ],
});
const result = fortunaAdapter.parse(xml, { heroNames: ['Hero'] });
const text = formatHandText(result.hands[0]!, 'Hero', result.sessions[0]!);

describe('hand text log (the format of the earlier PowerShell hand logs)', () => {
  it('has a header with raw id, start, hero cards, position and net in money and bb', () => {
    expect(text[0]).toBe(
      '=== Hand 7000001  2026-01-01 12:00:05   Hero: Ah Ks in SB   NET: +0.28 EUR (+2.8 bb)',
    );
  });

  it('lists actions per street with HERO and positions, blinds left out', () => {
    expect(text).toContain('   PRE: HERO raises to €0.30, BB calls €0.20');
    expect(text).toContain('   FLOP [3c 5s 8d]: BB checks, HERO checks');
    expect(text).toContain('   TURN [3c 5s 8d Td]: BB bets €0.10, HERO folds');
  });

  it('ends with the board and the winners', () => {
    expect(text[text.length - 1]).toBe('   Board: 3c 5s 8d Td   Winners: SB(HERO) €0.58');
  });

  it('has a stacks line in blind order', () => {
    const stacks = text.find((l) => l.startsWith('   Stacks:'))!;
    expect(stacks).toContain('BB=Villain €4.5');
    expect(stacks).toContain('SB=Hero €5');
  });

  it('shows villain cards when they were shown', () => {
    const shown = fortunaAdapter.parse(
      sessionXml({
        games: [
          gameXml({
            code: '7000002',
            players: [
              { name: 'Hero', seat: 1, dealer: true, bet: '€0.10', win: '€0' },
              { name: 'Villain', seat: 4, bet: '€0.10', win: '€0.20' },
            ],
            rounds: [round(1, pocket('Hero', 'HA SK'), pocket('Villain', 'DQ CQ'))],
          }),
        ],
      }),
      { heroNames: ['Hero'] },
    );
    const t = formatHandText(shown.hands[0]!, 'Hero', shown.sessions[0]!);
    expect(t).toContain('   Shown: BB Qd Qc');
    expect(t[0]).toContain('NET: -0.10 EUR (-1.0 bb)');
  });

  it('returns nothing when the hero was not dealt in', () => {
    expect(formatHandText(result.hands[0]!, 'Nobody', result.sessions[0]!)).toEqual([]);
  });
});

describe('session header', () => {
  it('names the table and the start', () => {
    expect(formatSessionHeader(result.sessions[0]!)).toBe(
      '################ TABLE Testville, 1  start 2026-01-01 12:00:00',
    );
  });
});

describe('money and all-in wording of the original logs', () => {
  const g = gameXml({
    code: '7000003',
    players: [
      { name: 'Hero', seat: 1, dealer: true, bet: '€2.05', chips: '€5', win: '€0' },
      { name: 'Villain', seat: 4, bet: '€2.05', chips: '€2.05', win: '€4' },
    ],
    rounds: [
      round(0, act(1, 'Hero', '€0.05', 1), act(2, 'Villain', '€0.10', 2)),
      round(1, pocket('Hero', 'HA SK'), pocket('Villain', 'X X'), act(3, 'Hero', '€0.05', 3)),
      round(
        2,
        act(4, 'Villain', '€1', 5),
        act(5, 'Hero', '€2', 23),
        act(6, 'Villain', '€1.05', 7),
        act(7, 'Hero', '€0.05', 3),
        board('Flop', 'C3 S5 D8'),
      ),
    ],
  });
  const r = fortunaAdapter.parse(sessionXml({ games: [g] }), { heroNames: ['Hero'] });
  const lines = formatHandText(r.hands[0]!, 'Hero', r.sessions[0]!);

  it('prints whole amounts without decimals and others with two', () => {
    expect(lines).toContain('   PRE: HERO calls €0.05');
    expect(lines.some((l) => l.includes('BB bets €1,'))).toBe(true);
    expect(lines.some((l) => l.includes('HERO raises to €2,'))).toBe(true);
  });

  it('writes an all-in as ALL-IN (adds) with the amount added', () => {
    expect(lines.some((l) => l.includes('BB ALL-IN (adds) €1.05'))).toBe(true);
  });
});

describe('heads-up and partially shown cards', () => {
  const g = gameXml({
    code: '7000004',
    players: [
      { name: 'Hero', seat: 1, dealer: true, bet: '€0.10', win: '€0' },
      { name: 'Villain', seat: 4, bet: '€0.10', win: '€0.20' },
    ],
    rounds: [
      round(0, act(1, 'Hero', '€0.05', 1), act(2, 'Villain', '€0.10', 2)),
      round(1, pocket('Hero', 'HA SK'), pocket('Villain', 'X S8'), act(3, 'Hero', '€0', 0)),
    ],
  });
  const r = fortunaAdapter.parse(sessionXml({ games: [g] }), { heroNames: ['Hero'] });
  const lines = formatHandText(r.hands[0]!, 'Hero', r.sessions[0]!);

  it('labels the button player SB heads-up, as the original logs do', () => {
    expect(lines[0]).toContain('in SB');
    expect(lines).toContain('   PRE: HERO folds');
  });

  it('prints a hidden card of a partial showdown as ??', () => {
    expect(lines).toContain('   Shown: BB ?? 8s');
  });
});
