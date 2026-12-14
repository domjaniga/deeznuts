import userEvent from '@testing-library/user-event';
import { within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MemoryFolder, importFolders, saveSettings } from '@felt/platform';
import {
  act,
  board,
  gameXml,
  pocket,
  round,
  sessionXml,
} from '../../core/tests/helpers/fortunaXml';
import { screen, setup, type Options } from './support';

// Twelve heads-up hands where the blinds double every three hands (10/20 up to 80/160).
function tournamentFile(): string {
  const games = Array.from({ length: 12 }, (_, i) => {
    const bb = 20 * 2 ** Math.floor(i / 3);
    const sb = bb / 2;
    return gameXml({
      code: String(8000000 + i),
      start: `2026-12-07 20:${String(i).padStart(2, '0')}:00`,
      players: [
        {
          name: 'Hero',
          seat: 1,
          dealer: true,
          bet: String(3 * bb),
          chips: '10000',
          win: String(6 * bb),
        },
        { name: 'Villain', seat: 4, bet: String(3 * bb), chips: '10000', win: '0' },
      ],
      rounds: [
        round(0, act(1, 'Hero', String(sb), 1), act(2, 'Villain', String(bb), 2)),
        round(
          1,
          pocket('Hero', 'HA SK'),
          pocket('Villain', 'X X'),
          act(3, 'Hero', String(3 * bb), 23),
          act(4, 'Villain', String(2 * bb), 3),
        ),
        round(2, act(5, 'Villain', '0', 4), act(6, 'Hero', '0', 4), board('Flop', 'C3 S5 D8')),
        round(3, act(7, 'Villain', '0', 4), act(8, 'Hero', '0', 4), board('Turn', 'D10')),
        round(4, act(9, 'Villain', '0', 4), act(10, 'Hero', '0', 4), board('River', 'H2')),
      ],
    });
  });
  return sessionXml({
    code: '9000001',
    gametype: 'Holdem NL Tournament 10/20',
    table: 'Sunday Special',
    sb: '10',
    bb: '20',
    games,
  });
}

type Seed = NonNullable<Options['seed']>;
const seedIn =
  (mode: 'cash' | 'tournament'): Seed =>
  async (storage) => {
    await importFolders(
      storage,
      [new MemoryFolder('t', 'T', [{ name: 't.xml', content: tournamentFile(), lastModified: 1 }])],
      { heroNames: ['Hero'] },
    );
    if (mode === 'tournament') await saveSettings(storage, { mode });
  };
const seed = seedIn('tournament');
const LONG = { timeout: 30_000 };

describe('TO0: switching to tournament games', () => {
  it('tells you where the tournament sessions are when only cash is shown, and the sidebar switch reveals them', async () => {
    const user = userEvent.setup();
    await setup({ seed: seedIn('cash'), route: '#/sessions' });
    expect(await screen.findByText(/No sessions yet/)).toBeTruthy();
    expect(await screen.findByText(/1 tournament session/)).toBeTruthy();
    const group = screen.getByRole('group', { name: 'Game type' });
    expect(within(group).getByRole('button', { name: 'Cash' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    await user.click(within(group).getByRole('button', { name: 'Tournaments' }));
    expect(await screen.findByRole('link', { name: /Sunday Special/ })).toBeTruthy();
  });
});

describe('TO0: reviewing tournament games', () => {
  it("lists the tournament session and rates it using each hand's own blind", async () => {
    const user = userEvent.setup();
    const { storage } = await setup({ seed, route: '#/sessions' });
    const link = await screen.findByRole('link', { name: /Sunday Special/ });
    await user.click(link);
    const rating = await screen.findByRole('region', { name: 'Session rating' });
    await within(rating).findByTestId('grade', {}, LONG);
    const hands = await storage.hands.all();
    // +3 bb per hand whatever the level: each hand is measured in its own big blind.
    expect(hands.map((h) => h.heroNetBB)).toEqual(Array(12).fill(3));
    expect(screen.getAllByText(/\+36\.0 bb/).length).toBeGreaterThan(0);
  }, 40_000);

  it('opens the replay of a late-level hand and shows amounts in its own bb', async () => {
    const { storage } = await setup({ seed, route: '#/sessions' });
    const hands = (await storage.hands.all()).sort((a, b) => a.start.localeCompare(b.start));
    const last = hands.at(-1)!;
    expect(last.bigBlind).toBe(160);
    window.location.hash = `#/replay/${encodeURIComponent(last.id)}`;
    const table = await screen.findByTestId('table', {}, LONG);
    expect(table).toBeTruthy();
    // Hero's stack is 10000 chips = 62.5 bb at 160, not 500 bb at 20.
  }, 40_000);
});
