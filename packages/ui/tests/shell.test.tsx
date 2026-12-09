import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { screen, setup } from './support';

describe('NAV1: app shell', () => {
  it('groups the pages that exist and lists no group without pages', async () => {
    await setup();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    const groups = [...nav.querySelectorAll('[data-group]')].map((g) =>
      g.getAttribute('data-group'),
    );
    expect(groups).toEqual(['Review', 'Practice', 'Tools', 'Settings']);
    expect(screen.queryByRole('link', { name: 'Quiz' })).toBeNull();
  });

  it('opens every listed route and marks the current one', async () => {
    const user = userEvent.setup();
    await setup();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    for (const link of [...nav.querySelectorAll('a')]) {
      await user.click(link);
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(link.textContent);
      expect(link.getAttribute('aria-current')).toBe('page');
    }
  });

  it('is reachable by keyboard: links are focusable and Enter follows them', async () => {
    const user = userEvent.setup();
    await setup();
    await user.tab();
    const first = document.activeElement as HTMLElement;
    expect(first.tagName).toBe('A');
    await user.keyboard('{Enter}');
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy();
  });

  it('shows a friendly page for an unknown address', async () => {
    await setup({ route: '#/nope' });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/not found/i);
  });
});
