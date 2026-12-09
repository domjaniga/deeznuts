import userEvent from '@testing-library/user-event';
import { within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { aggregateStats, handStats, heroPlayed, statValue } from '@felt/core';
import { screen, setup } from './support';

const open = async (options: Parameters<typeof setup>[0] = { imported: true }) => {
  const ctx = await setup({ ...options, route: '#/stats' });
  return ctx;
};

describe('Stats page', () => {
  it('is in the sidebar under Review and opens with a Stats heading', async () => {
    const user = userEvent.setup();
    await setup({ imported: true });
    await user.click(
      within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Stats' }),
    );
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Stats');
  });

  it('shows VPIP and PFR that match the numbers computed from the stored hands', async () => {
    const { storage } = await open();
    const table = await screen.findByRole('table', { name: 'Stats' });
    const hands = (await storage.hands.all()).filter((h) => heroPlayed(h, 'Hero'));
    const t = aggregateStats(hands.map((h) => handStats(h, 'Hero')!));
    const row = (name: string) =>
      within(table).getByRole('row', { name: new RegExp(`^${name}\\b`) });
    expect(row('VPIP').textContent).toContain(`${statValue(t.counters.vpip)!.toFixed(1)}%`);
    expect(row('PFR').textContent).toContain(`${statValue(t.counters.pfr)!.toFixed(1)}%`);
    expect(screen.getByText(new RegExp(`${hands.length} hands`))).toBeTruthy();
  });

  it('says in words whether each stat is in its typical range, not only by colour', async () => {
    await open();
    const table = await screen.findByRole('table', { name: 'Stats' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.length).toBeGreaterThanOrEqual(8);
    for (const r of rows)
      expect(r.textContent).toMatch(/In range|Too low|Too high|Not enough hands/);
    expect(table.textContent).toMatch(/22.*28%/);
  });

  it('shows the aggression factor', async () => {
    await open();
    const table = await screen.findByRole('table', { name: 'Stats' });
    expect(within(table).getByRole('row', { name: /^Aggression/ }).textContent).toMatch(/\d\.\d|–/);
  });

  it('breaks the stats down by position', async () => {
    await open();
    const table = await screen.findByRole('table', { name: 'Stats by position' });
    const names = within(table)
      .getAllByRole('row')
      .slice(1)
      .map((r) => r.querySelector('th,td')!.textContent);
    expect(names.length).toBeGreaterThan(2);
    expect(names).toContain('BTN');
    expect(names).toContain('BB');
  });

  it('has a weekly trend that starts weeks on Monday', async () => {
    await open();
    const table = await screen.findByRole('table', { name: 'Weekly trend' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.textContent).toContain('2026-12-07');
    expect(rows[0]!.textContent).toContain('151');
  });

  it('can be limited to one set of stakes', async () => {
    const user = userEvent.setup();
    await open();
    await screen.findByRole('table', { name: 'Stats' });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Stakes' }), '€0.01/€0.02');
    expect(await screen.findByText(/14 hands/)).toBeTruthy();
  });

  it('explains each stat when asked', async () => {
    await open();
    const table = await screen.findByRole('table', { name: 'Stats' });
    expect(table.textContent).toMatch(/Voluntarily put money in the pot/);
  });

  it('shows a friendly message when there are no hands', async () => {
    await open({});
    expect(await screen.findByText(/No hands yet/)).toBeTruthy();
  });
});
