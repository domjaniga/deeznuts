import userEvent from '@testing-library/user-event';
import { within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mulberry32 } from '@felt/core';
import type { SrsCardRecord } from '@felt/platform';
import { screen, setup, waitFor } from './support';

const NOW = new Date('2026-12-09T10:00:00Z');
const DAY = 86_400_000;
const label = (a: string): string => a[0]!.toUpperCase() + a.slice(1);

const start = async (extra: Parameters<typeof setup>[0] = {}) => {
  const ctx = await setup({
    route: '#/train',
    ...extra,
    services: { random: mulberry32(11), now: () => NOW },
  });
  await userEvent.setup().click(await screen.findByRole('button', { name: 'Start warm-up' }));
  return ctx;
};
const question = () => screen.getByTestId('question');

describe('warm-up trainer', () => {
  it('shows the position and two cards and scores a right and a wrong answer', async () => {
    const user = userEvent.setup();
    await start();
    expect(question().getAttribute('data-position')).toMatch(/UTG|HJ|CO|BTN|SB/);
    expect(within(question()).getAllByLabelText(/ of /)).toHaveLength(2);
    expect(screen.getByText(/Question 1 of 20/)).toBeTruthy();

    const answer = question().getAttribute('data-answer')!;
    await user.click(screen.getByRole('button', { name: label(answer) }));
    expect(screen.getByRole('status').textContent).toMatch(/Correct/);
    await user.click(screen.getByRole('button', { name: 'Next' }));

    const answer2 = question().getAttribute('data-answer')!;
    await user.click(screen.getByRole('button', { name: answer2 === 'fold' ? 'Raise' : 'Fold' }));
    expect(screen.getByRole('status').textContent).toMatch(
      new RegExp(`The chart says ${label(answer2)}`),
    );
  });

  it('limping is always wrong and the feedback says so', async () => {
    const user = userEvent.setup();
    await start();
    await user.click(screen.getByRole('button', { name: 'Limp' }));
    expect(screen.getByRole('status').textContent).toMatch(/never limp|open-limp/i);
  });

  it('a 20-question session finishes with a score, saved history and review cards', async () => {
    const user = userEvent.setup();
    const ctx = await start();
    for (let i = 0; i < 20; i++) {
      const answer = question().getAttribute('data-answer')!;
      const wrong = i === 1;
      await user.click(
        screen.getByRole('button', {
          name: wrong ? (answer === 'fold' ? 'Raise' : 'Fold') : label(answer),
        }),
      );
      await user.click(screen.getByRole('button', { name: i === 19 ? 'Finish' : 'Next' }));
    }
    expect(await screen.findByText('Score: 19 / 20')).toBeTruthy();
    await waitFor(async () => {
      const cards = (await ctx.storage.srsCards.all()) as SrsCardRecord[];
      expect(cards).toHaveLength(20);
      expect(cards.filter((c) => c.due === NOW.getTime() + DAY)).toHaveLength(20 - 0); // first review: right = 1 day, wrong = 1 day
      const history = (await ctx.storage.settings.get('trainer-history'))?.value as {
        score: number;
        total: number;
      }[];
      expect(history).toEqual([expect.objectContaining({ score: 19, total: 20 })]);
    });
  });

  it('offers hands that are due for review first', async () => {
    await setup({
      route: '#/train',
      services: { random: mulberry32(2), now: () => NOW },
      seed: async (storage) => {
        await storage.srsCards.put({
          id: 'rfi:CO:AKo',
          due: NOW.getTime() - 1,
          data: { interval: 1, ease: 2.5, reps: 0, due: NOW.getTime() - 1 },
        });
        await storage.srsCards.put({
          id: 'rfi:BTN:72o',
          due: NOW.getTime() + 5 * DAY,
          data: { interval: 7, ease: 2.5, reps: 3, due: NOW.getTime() + 5 * DAY },
        });
      },
    });
    expect(await screen.findByText(/1 hand due for review/)).toBeTruthy();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Start warm-up' }));
    expect(question().getAttribute('data-hand')).toBe('AKo');
    expect(question().getAttribute('data-position')).toBe('CO');
  });
});

describe('charts page', () => {
  it('shows the chart for each position as a 13 by 13 grid', async () => {
    const user = userEvent.setup();
    await setup({ route: '#/charts' });
    const grid = await screen.findByRole('table', { name: 'Chart' });
    const cell = (hand: string) => grid.querySelector(`[data-hand="${hand}"]`)!;
    expect(grid.querySelectorAll('[data-hand]')).toHaveLength(169);
    expect(cell('AKo').getAttribute('data-action')).toBe('raise');
    expect(cell('K9s').getAttribute('data-action')).toBe('fold');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Position' }), 'CO');
    expect(cell('K9s').getAttribute('data-action')).toBe('raise');
  });
});
