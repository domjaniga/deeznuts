import userEvent from '@testing-library/user-event';
import { within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { runLeakRules } from '@felt/platform';
import { screen, setup, waitFor } from './support';

const seeded = {
  imported: true,
  seed: async (s: Parameters<typeof runLeakRules>[0]) => void (await runLeakRules(s)),
};

describe('study queue page', () => {
  it('lists flagged hands worst first, with the reasons and a replay link', async () => {
    await setup({ ...seeded, route: '#/study' });
    const list = await screen.findByRole('list', { name: 'Study queue' });
    const items = [...list.children] as HTMLElement[];
    expect(items.length).toBeGreaterThan(5);
    const scores = items.map((i) => Number(i.getAttribute('data-score')));
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
    expect(within(items[0]!).getByRole('link', { name: /replay/i })).toBeTruthy();
    expect(items[0]!.textContent).toMatch(
      /Called|Pot of|Limped|Led into|Bet the|Re-raised|Folded|Got all in/,
    );
  });

  it('can be limited to the last session', async () => {
    const user = userEvent.setup();
    await setup({ ...seeded, route: '#/study' });
    const list = await screen.findByRole('list', { name: 'Study queue' });
    const all = list.children.length;
    await user.selectOptions(screen.getByRole('combobox', { name: 'Show' }), 'last');
    await waitFor(() =>
      expect(
        within(screen.getByRole('list', { name: 'Study queue' })).getAllByRole('listitem').length,
      ).toBeLessThan(all),
    );
  });

  it('says so when nothing is flagged', async () => {
    await setup({ route: '#/study' });
    expect(await screen.findByText(/nothing flagged yet/i)).toBeTruthy();
  });

  it('importing from the settings page runs the rules', async () => {
    const user = userEvent.setup();
    const ctx = await setup({ folderGranted: true, route: '#/settings' });
    await user.click(await screen.findByRole('button', { name: 'Add folder' }));
    await user.click(await screen.findByRole('button', { name: 'Rescan now' }));
    await waitFor(async () => expect(await ctx.storage.flags.count()).toBeGreaterThan(0), {
      timeout: 10000,
    });
  });
});

describe('why flagged, in the replayer', () => {
  it('shows the reasons and jumps to the decision', async () => {
    const user = userEvent.setup();
    const ctx = await setup({ ...seeded });
    const flag = (await ctx.storage.flags.all()).find(
      (f) => f.step !== undefined && f.ruleId !== '_done',
    )!;
    window.location.hash = `#/replay/${encodeURIComponent(flag.handId)}`;
    const why = await screen.findByRole('region', { name: 'Why flagged' });
    expect(why.textContent).toContain(flag.message!);
    await user.click(within(why).getAllByRole('button', { name: /go to the decision/i })[0]!);
    expect(screen.getByTestId('step').textContent).toContain(`Step ${flag.step!} of`);
  });
});
