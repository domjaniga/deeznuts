import userEvent from '@testing-library/user-event';
import { within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { loadSettings } from '@felt/platform';
import { FILES, screen, setup, waitFor } from './support';

describe('settings page', () => {
  it('G8: adds and removes hero nicknames and saves them', async () => {
    const user = userEvent.setup();
    const { storage } = await setup({ route: '#/settings' });
    await user.type(await screen.findByRole('textbox', { name: 'Hero nickname' }), 'struno');
    await user.click(screen.getByRole('button', { name: 'Add nickname' }));
    await user.type(screen.getByRole('textbox', { name: 'Hero nickname' }), 'other');
    await user.click(screen.getByRole('button', { name: 'Add nickname' }));
    await waitFor(async () =>
      expect((await loadSettings(storage)).heroNames).toEqual(['struno', 'other']),
    );
    await user.click(screen.getByRole('button', { name: 'Remove nickname struno' }));
    await waitFor(async () => expect((await loadSettings(storage)).heroNames).toEqual(['other']));
  });

  it('M2.3: adds a folder and imports from it with a rescan', async () => {
    const user = userEvent.setup();
    const { storage } = await setup({ route: '#/settings' });
    await user.click(await screen.findByRole('button', { name: 'Add folder' }));
    expect(await screen.findByText('Tables')).toBeTruthy();
    window.location.hash = '#/';
    await user.click(await screen.findByRole('button', { name: /import hand histories/i }));
    await waitFor(async () =>
      expect(await storage.hands.count()).toBe(FILES.reduce((n, f) => n + f.hands, 0)),
    );
    expect(await screen.findByRole('status')).toBeTruthy();
  });

  it('changing the hero list re-reads the files so the new hero is detected', async () => {
    const user = userEvent.setup();
    const { storage } = await setup({ imported: true, route: '#/settings' });
    await user.type(await screen.findByRole('textbox', { name: 'Hero nickname' }), 'P01');
    await user.click(screen.getByRole('button', { name: 'Add nickname' }));
    await waitFor(async () => {
      const heroes = new Set((await storage.sessions.all()).map((s) => s.heroName));
      expect(heroes.has('P01')).toBe(true);
    });
  });

  it('stores the auto-rescan interval', async () => {
    const user = userEvent.setup();
    const { storage } = await setup({ route: '#/settings' });
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Auto-rescan' }), '10');
    await waitFor(async () => expect((await loadSettings(storage)).autoRescanMinutes).toBe(10));
  });

  it('I8: exports a file, and delete-all needs a confirmation', async () => {
    const user = userEvent.setup();
    const created: Blob[] = [];
    vi.stubGlobal(
      'URL',
      Object.assign(URL, {
        createObjectURL: (b: Blob) => (created.push(b), 'blob:x'),
        revokeObjectURL: () => undefined,
      }),
    );
    const { storage } = await setup({ imported: true, route: '#/settings' });
    await user.click(await screen.findByRole('button', { name: 'Export all data' }));
    expect(created).toHaveLength(1);
    expect(await created[0]!.text()).toContain('felt-export');

    await user.click(screen.getByRole('button', { name: 'Delete all data' }));
    expect(await storage.hands.count()).toBeGreaterThan(0);
    const dialog = screen.getByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Delete everything' }));
    await waitFor(async () => expect(await storage.hands.count()).toBe(0));
    vi.unstubAllGlobals();
  });
});
