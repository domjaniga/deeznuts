import userEvent from '@testing-library/user-event';
import { within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mulberry32 } from '@felt/core';
import { screen, setup } from './support';

const LONG = { timeout: 60_000 };

describe('M7.5: quiz from your own hands', () => {
  it('is in the sidebar under Practice', async () => {
    await setup({ imported: true });
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'Your hands' })).toBeTruthy();
  });

  it('asks "what would you do here?" about a hand of yours, with only what was known then', async () => {
    const user = userEvent.setup();
    await setup({ imported: true, route: '#/hands-quiz', services: { random: mulberry32(5) } });
    await user.click(await screen.findByRole('button', { name: 'Start quiz' }));
    const q = await screen.findByTestId('question', {}, LONG);
    expect(q.textContent).toMatch(/What would you do here\?/);
    expect(q.textContent).toMatch(/To call: [\d.]+ bb/);
    expect(within(q).getByRole('group', { name: 'Your hand' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Fold' }));
    expect(await screen.findByRole('status')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Next|Finish/ })).toBeTruthy();
  }, 90_000);

  it('says so when there are no hands to quiz on yet', async () => {
    const user = userEvent.setup();
    await setup({ route: '#/hands-quiz' });
    await user.click(await screen.findByRole('button', { name: 'Start quiz' }));
    expect(await screen.findByText(/Import some hands first|not enough/i)).toBeTruthy();
  });
});
