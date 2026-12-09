import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { heroDecisionSteps } from '@felt/core';
import { mulberry32 } from '@felt/core';
import { screen, setup, waitFor } from './support';

const services = { random: mulberry32(9) };
const pct = (text: string | null): number => Number(/(\d+\.\d)%/.exec(text ?? '')![1]);

describe('equity page (M5.6)', () => {
  it('calculates equity for a hand against a range', async () => {
    const user = userEvent.setup();
    await setup({ route: '#/equity', services });
    await user.type(await screen.findByRole('textbox', { name: 'Your hand' }), 'AhAd');
    await user.clear(screen.getByRole('textbox', { name: 'Opponent range' }));
    await user.type(screen.getByRole('textbox', { name: 'Opponent range' }), 'KK');
    await user.click(screen.getByRole('button', { name: 'Calculate' }));
    const result = await screen.findByRole('status');
    await waitFor(() => expect(Math.abs(pct(result.textContent) - 82.4)).toBeLessThan(1.5));
  });

  it('applies a preset and shows the price and verdict', async () => {
    const user = userEvent.setup();
    await setup({ route: '#/equity?hero=AhKh&board=Qh7h2c&pot=6&call=3', services });
    expect(
      ((await screen.findByRole('textbox', { name: 'Your hand' })) as HTMLInputElement).value,
    ).toBe('AhKh');
    expect((screen.getByRole('textbox', { name: 'Board' }) as HTMLInputElement).value).toBe(
      'Qh7h2c',
    );
    await user.selectOptions(screen.getByRole('combobox', { name: 'Opponent' }), 'Tight');
    expect(
      (screen.getByRole('textbox', { name: 'Opponent range' }) as HTMLInputElement).value,
    ).toMatch(/QQ\+/);
    await user.click(screen.getByRole('button', { name: 'Calculate' }));
    await waitFor(() => expect(screen.getByTestId('price').textContent).toMatch(/33\.3%/));
    expect(screen.getByTestId('price').textContent).toMatch(/call|close|fold/);
  });

  it('explains mistakes instead of failing silently', async () => {
    const user = userEvent.setup();
    await setup({ route: '#/equity?hero=AhAh', services });
    await user.click(await screen.findByRole('button', { name: 'Calculate' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/twice|two different/i);
    await user.clear(screen.getByRole('textbox', { name: 'Your hand' }));
    await user.type(screen.getByRole('textbox', { name: 'Your hand' }), 'AhKd');
    await user.type(screen.getByRole('textbox', { name: 'Board' }), 'Ah7d2c');
    await user.click(screen.getByRole('button', { name: 'Calculate' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Ah/);
  });
});

describe('R8: open in equity from the replayer', () => {
  it('pre-fills the hero cards, the board and the price at the current step', async () => {
    const user = userEvent.setup();
    const ctx = await setup({ imported: true });
    const hand = (await ctx.storage.hands.all()).find(
      (h) =>
        h.board.length >= 3 &&
        heroDecisionSteps(h, 'Hero').some((s) => h.actions[s]!.street === 'FLOP'),
    )!;
    window.location.hash = `#/replay/${encodeURIComponent(hand.id)}`;
    await screen.findByTestId('table');
    await user.click(screen.getByRole('button', { name: 'End' }));
    const link = screen.getByRole('link', { name: 'Open in equity' });
    const href = link.getAttribute('href')!;
    expect(href).toMatch(/^#\/equity\?/);
    const q = new URLSearchParams(href.split('?')[1]);
    expect(q.get('hero')).toHaveLength(4);
    expect(q.get('board')!.length).toBe(hand.board.length * 2);
    await user.click(link);
    expect(
      ((await screen.findByRole('textbox', { name: 'Your hand' })) as HTMLInputElement).value,
    ).toBe(q.get('hero'));
  });
});
