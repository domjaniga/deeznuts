import userEvent from '@testing-library/user-event';
import { within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FILES, screen, setup, waitFor } from './support';

const sessionRows = async () => {
  const table = await screen.findByRole('table', { name: 'Sessions' });
  await waitFor(() => expect(within(table).getAllByRole('row').length).toBeGreaterThan(1));
  return within(table).getAllByRole('row').slice(1);
};

describe('I13: sessions page', () => {
  it('lists every session with hands dealt and the net in big blinds', async () => {
    await setup({ imported: true, route: '#/sessions' });
    const rows = await sessionRows();
    expect(rows).toHaveLength(FILES.length);
    for (const f of FILES) {
      const expected = (f.net / f.bb).toFixed(1);
      const row = rows.find(
        (r) => r.textContent?.includes(`${f.dealt}`) && r.textContent.includes(expected),
      );
      expect(row, `${f.name}: ${f.dealt} hands, ${expected} bb`).toBeTruthy();
    }
  });

  it('shows money instead of bb when the unit is switched', async () => {
    const user = userEvent.setup();
    await setup({ imported: true, route: '#/settings' });
    await user.click(await screen.findByRole('radio', { name: 'Money' }));
    window.location.hash = '#/sessions';
    const rows = await sessionRows();
    expect(rows.some((r) => r.textContent?.includes('-€8.08'))).toBe(true);
    expect(rows.some((r) => r.textContent?.includes('+€2.55'))).toBe(true);
  });

  it('filters by stakes', async () => {
    const user = userEvent.setup();
    await setup({ imported: true, route: '#/sessions' });
    await sessionRows();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Stakes' }), '€0.02/€0.04');
    await waitFor(async () => expect(await sessionRows()).toHaveLength(2));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Stakes' }), 'All');
    await waitFor(async () => expect(await sessionRows()).toHaveLength(3));
  });

  it('says what to do when nothing has been imported yet', async () => {
    await setup({ route: '#/sessions' });
    expect(await screen.findByText(/no sessions yet/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: /import/i })).toBeTruthy();
  });
});

describe('session detail', () => {
  it('the graph ends at the session net and the hands list has the dealt hands', async () => {
    const user = userEvent.setup();
    await setup({ imported: true, route: '#/sessions' });
    const rows = await sessionRows();
    const row = rows.find((r) => r.textContent?.includes('-202.0'))!;
    await user.click(within(row).getByRole('link'));
    const graph = await screen.findByRole('img', { name: /cumulative result/i });
    expect(graph.getAttribute('data-end-bb')).toBe('-202.00');
    const table = await screen.findByRole('table', { name: 'Hands' });
    expect(within(table).getAllByRole('row').length - 1).toBe(102);
  });

  it('sorts hands by result and filters to losing hands', async () => {
    const user = userEvent.setup();
    await setup({ imported: true, route: '#/sessions' });
    const rows = await sessionRows();
    await user.click(
      within(rows.find((r) => r.textContent?.includes('-202.0'))!).getByRole('link'),
    );
    const table = await screen.findByRole('table', { name: 'Hands' });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Show' }), 'lost');
    const losers = within(table).getAllByRole('row').slice(1);
    expect(losers.length).toBeGreaterThan(0);
    for (const r of losers)
      expect(r.querySelector('[data-net]')?.getAttribute('data-net')?.startsWith('-')).toBe(true);
    await user.click(screen.getByRole('button', { name: /sort by result/i }));
    const first = Number(
      within(table).getAllByRole('row')[1]!.querySelector('[data-net]')!.getAttribute('data-net'),
    );
    const second = Number(
      within(table).getAllByRole('row')[2]!.querySelector('[data-net]')!.getAttribute('data-net'),
    );
    expect(Math.abs(first)).toBeGreaterThanOrEqual(Math.abs(second));
  });
});
