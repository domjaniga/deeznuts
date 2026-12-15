import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { screen, setup } from './support';

describe('GP3: game plan page', () => {
  it('says there is nothing to plan from without hands', async () => {
    await setup({ route: '#/plan' });
    expect(await screen.findByRole('heading', { name: 'Game plan' })).toBeTruthy();
    expect(screen.getByText(/No hands yet/)).toBeTruthy();
  });

  it('builds a plan from imported hands and copies it as text', async () => {
    const user = userEvent.setup();
    const write = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: write },
      configurable: true,
    });
    await setup({ route: '#/plan', imported: true });
    expect(await screen.findByText(/Built from your \d+ cash hands/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Before you play' })).toBeTruthy();
    expect(screen.getAllByText(/one fix|one thing/i).length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'Copy plan as text' }));
    expect(write).toHaveBeenCalledTimes(1);
    expect(String(write.mock.calls[0]?.[0])).toContain('My game plan');
    expect(await screen.findByRole('status')).toBeTruthy();
  });

  it('has a Game plan link in the menu', async () => {
    await setup();
    expect(screen.getByRole('link', { name: 'Game plan' })).toBeTruthy();
  });
});
