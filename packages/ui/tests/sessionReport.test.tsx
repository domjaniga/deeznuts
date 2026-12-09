import userEvent from '@testing-library/user-event';
import { within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { heroDecisionSteps } from '@felt/core';
import { screen, setup, waitFor } from './support';

const LONG = { timeout: 30_000 };
const sessionRoute = async (n: number) => {
  const ctx = await setup({ imported: true });
  const sessions = (await ctx.storage.sessions.all()).sort((a, b) => a.id.localeCompare(b.id));
  window.location.hash = `#/sessions/${encodeURIComponent(sessions[n]!.id)}`;
  return { ...ctx, session: sessions[n]! };
};

describe('session rating', () => {
  it('shows a grade from S to F once the hands have been rated, with the score', async () => {
    await sessionRoute(1);
    const rating = await screen.findByRole('region', { name: 'Session rating' });
    const grade = await within(rating).findByTestId('grade', {}, LONG);
    expect(grade.textContent).toMatch(/^[SABCDF]$/);
    expect(rating.textContent).toMatch(/\d+\s*\/\s*100/);
  }, 40_000);

  it('shows progress while rating', async () => {
    await sessionRoute(1);
    const rating = await screen.findByRole('region', { name: 'Session rating' });
    expect(rating.textContent).toMatch(/Rating|\d+\s*\/\s*100/);
  });

  it('lists conclusions that start with the grade line', async () => {
    await sessionRoute(1);
    const list = await screen.findByRole('list', { name: 'Conclusions' }, LONG);
    const items = within(list).getAllByRole('listitem');
    expect(items[0]!.textContent).toMatch(/Grade [SABCDF]|Not enough/);
    expect(items.length).toBeGreaterThan(1);
  }, 40_000);

  it('lists hands to review with the reason and a link that opens the replay at the decision', async () => {
    await sessionRoute(1);
    const section = await screen.findByRole('region', { name: 'Hands to review' });
    const links = await within(section).findAllByRole('link', { name: 'Review this hand' }, LONG);
    expect(links.length).toBeGreaterThan(0);
    expect(links.length).toBeLessThanOrEqual(10);
    expect(links[0]!.getAttribute('href')).toMatch(/^#\/replay\/.+\?step=\d+$/);
    expect(within(section).getAllByRole('listitem')[0]!.textContent).toMatch(
      /Preflop|Flop|Turn|River/,
    );
  }, 40_000);

  it('can filter the hand table to hands to review, with a verdict badge on each row', async () => {
    const user = userEvent.setup();
    await sessionRoute(1);
    await screen.findByRole('list', { name: 'Conclusions' }, LONG);
    const all = within(screen.getByRole('table', { name: 'Hands' })).getAllByRole('row').length;
    await user.selectOptions(screen.getByRole('combobox', { name: 'Show' }), 'Hands to review');
    const table = screen.getByRole('table', { name: 'Hands' });
    const rows = within(table).getAllByRole('row');
    expect(rows.length).toBeGreaterThan(1);
    expect(rows.length).toBeLessThan(all);
    for (const row of rows.slice(1)) {
      expect(row.querySelector('[data-verdict]')?.getAttribute('data-verdict')).toMatch(
        /bad|close/,
      );
    }
  }, 40_000);

  it('gives the same grade every time for the same hands', async () => {
    await sessionRoute(1);
    const a = (await screen.findByTestId('grade', {}, LONG)).textContent;
    const score = screen.getByRole('region', { name: 'Session rating' }).textContent;
    document.body.innerHTML = '';
    await sessionRoute(1);
    const b = (await screen.findByTestId('grade', {}, LONG)).textContent;
    expect(b).toBe(a);
    expect(screen.getByRole('region', { name: 'Session rating' }).textContent).toBe(score);
  }, 80_000);
});

describe('replay deep link', () => {
  it('opens at the step in the link', async () => {
    const { storage } = await setup({ imported: true });
    const hand = (await storage.hands.all()).find((h) => heroDecisionSteps(h, 'Hero').length > 0)!;
    const step = heroDecisionSteps(hand, 'Hero')[0]!;
    window.location.hash = `#/replay/${encodeURIComponent(hand.id)}?step=${step}`;
    await screen.findByTestId('table');
    await waitFor(() =>
      expect(screen.getByTestId('step').textContent).toBe(`Step ${step} of ${hand.actions.length}`),
    );
  });

  it('clamps a step past the end', async () => {
    const { storage } = await setup({ imported: true });
    const hand = (await storage.hands.all()).find((h) => heroDecisionSteps(h, 'Hero').length > 0)!;
    window.location.hash = `#/replay/${encodeURIComponent(hand.id)}?step=9999`;
    await screen.findByTestId('table');
    expect(screen.getByTestId('step').textContent).toBe(
      `Step ${hand.actions.length} of ${hand.actions.length}`,
    );
  });
});
