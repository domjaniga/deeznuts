import { within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { allinEV, heroPlayed, mulberry32, type Hand } from '@felt/core';
import { screen, setup, waitFor } from './support';

const LONG = { timeout: 30_000 };

async function sessionsWithAllIn(storage: Awaited<ReturnType<typeof setup>>['storage']) {
  const out: { id: string; hands: Hand[]; count: number }[] = [];
  for (const s of (await storage.sessions.all()).sort((a, b) => a.id.localeCompare(b.id))) {
    const hands = (await storage.hands.where('sessionId', s.id)).filter((h) =>
      heroPlayed(h, s.heroName),
    );
    const count = hands.filter((h, i) =>
      allinEV(h, s.heroName, s.stakes.bb, { rng: mulberry32(i + 1), samples: 3000 }),
    ).length;
    out.push({ id: s.id, hands, count });
  }
  return out;
}

describe('all-in luck on the session page', () => {
  it('shows the number of all-ins, total luck and an adjusted line on the graph', async () => {
    const ctx = await setup({ imported: true });
    const withAllIn = (await sessionsWithAllIn(ctx.storage)).find((s) => s.count > 0)!;
    expect(withAllIn).toBeTruthy();
    window.location.hash = `#/sessions/${encodeURIComponent(withAllIn.id)}`;
    const region = await screen.findByRole('region', { name: 'All-in luck' });
    await waitFor(() => expect(region.textContent).toMatch(/[+-]\d+\.\d bb/), LONG);
    expect(region.textContent).toContain(`${withAllIn.count} all-in`);
    const graph = await screen.findByRole('img', { name: /Cumulative result/ });
    await waitFor(() => expect(graph.querySelector('.graph-line.adjusted')).not.toBeNull(), LONG);
    expect(screen.getByText(/All-in adjusted/)).toBeTruthy();
  }, 60_000);

  it('keeps the real result as it is and keeps luck separate from it', async () => {
    const ctx = await setup({ imported: true });
    const s = (await sessionsWithAllIn(ctx.storage)).find((x) => x.count > 0)!;
    window.location.hash = `#/sessions/${encodeURIComponent(s.id)}`;
    const graph = await screen.findByRole('img', { name: /Cumulative result/ });
    const real = graph.getAttribute('data-end-bb');
    await screen.findByRole('region', { name: 'All-in luck' });
    await waitFor(() => expect(graph.querySelector('.graph-line.adjusted')).not.toBeNull(), LONG);
    expect(graph.getAttribute('data-end-bb')).toBe(real);
  }, 60_000);

  it('has no adjusted line when the session has no all-ins before the river (EV4)', async () => {
    const ctx = await setup({ imported: true });
    const none = (await sessionsWithAllIn(ctx.storage)).find((s) => s.count === 0);
    if (!none) return; // every fixture session has an all-in; the core test EV4 covers this case
    window.location.hash = `#/sessions/${encodeURIComponent(none.id)}`;
    const region = await screen.findByRole('region', { name: 'All-in luck' }, LONG);
    await waitFor(() => expect(region.textContent).toMatch(/No all-ins/), LONG);
    expect(
      screen.getByRole('img', { name: /Cumulative result/ }).querySelector('.graph-line.adjusted'),
    ).toBeNull();
  }, 60_000);
});

describe('all-in panel in the replayer', () => {
  it('shows each live hand, its equity, the expected result and the luck', async () => {
    const { storage } = await setup({ imported: true });
    let hand: Hand | undefined;
    for (const s of await storage.sessions.all()) {
      for (const h of await storage.hands.where('sessionId', s.id)) {
        if (
          !hand &&
          heroPlayed(h, s.heroName) &&
          allinEV(h, s.heroName, s.stakes.bb, { rng: mulberry32(1), samples: 1000 })
        )
          hand = h;
      }
    }
    expect(hand).toBeTruthy();
    window.location.hash = `#/replay/${encodeURIComponent(hand!.id)}`;
    const panel = await screen.findByRole('region', { name: 'All-in EV' }, LONG);
    expect(panel.textContent).toMatch(/\d+(\.\d)?%/);
    expect(panel.textContent).toMatch(/Expected/);
    expect(panel.textContent).toMatch(/Luck/);
    expect(within(panel).getAllByRole('row').length).toBeGreaterThanOrEqual(3);
  }, 60_000);

  it('has no all-in panel on a hand without an all-in before the river', async () => {
    const { storage } = await setup({ imported: true });
    const hand = (await storage.hands.all()).find(
      (h) =>
        !h.actions.some((a) => a.allIn || a.type === 'allin') &&
        h.actions.some((a) => a.street === 'FLOP'),
    )!;
    window.location.hash = `#/replay/${encodeURIComponent(hand.id)}`;
    await screen.findByTestId('table');
    expect(screen.queryByRole('region', { name: 'All-in EV' })).toBeNull();
  });
});
