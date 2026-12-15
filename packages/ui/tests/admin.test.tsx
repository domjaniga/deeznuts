import userEvent from '@testing-library/user-event';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  MemoryFileSystem,
  MemoryStorage,
  createCodeAccess,
  generateAccessKeys,
  signCode,
  verifyCode,
  webCapabilities,
  type AccessConfig,
  type AccessRole,
  type KeyValue,
} from '@felt/platform';
import { App } from '../src/app/App';
import { screen, waitFor } from './support';

const memory = (): KeyValue => {
  const data = new Map<string, string>();
  return {
    get: (k) => data.get(k),
    set: (k, v) => void data.set(k, v),
    remove: (k) => void data.delete(k),
  };
};

/** Starts the app signed in with a code of the given role, on the admin page. */
async function open(role: AccessRole) {
  window.location.hash = '#/admin';
  const keys = await generateAccessKeys();
  const code = await signCode(keys.privateKey, { id: 'me', name: 'Owner', role });
  const access = createCodeAccess({
    config: async () => ({ publicKey: keys.publicKey, revoked: [] }),
    store: memory(),
  });
  await access.signIn(code);
  render(
    <App
      services={{
        storage: new MemoryStorage(),
        fileSystem: new MemoryFileSystem([]),
        capabilities: webCapabilities({ showDirectoryPicker: () => 0 }),
        access,
      }}
    />,
  );
  return { keys };
}

describe('AC6: admin page', () => {
  it('is hidden from testers: no link and the address shows "not found"', async () => {
    await open('tester');
    expect(await screen.findByRole('navigation', { name: 'Main' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeTruthy();
  });

  it('lets an admin load the key file, issue a code that verifies, and revoke it', async () => {
    const user = userEvent.setup();
    const { keys } = await open('admin');
    expect(await screen.findByRole('heading', { name: 'Admin' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Admin' })).toBeTruthy();

    // Nothing can be issued before the key file is loaded.
    expect(screen.queryByRole('button', { name: 'Issue code' })).toBeNull();
    await user.upload(
      screen.getByLabelText('Key file'),
      new File([JSON.stringify(keys)], 'keys.json', { type: 'application/json' }),
    );

    await user.type(await screen.findByLabelText('Name'), 'Sam');
    await user.clear(screen.getByLabelText('Valid for (days)'));
    await user.type(screen.getByLabelText('Valid for (days)'), '14');
    await user.click(screen.getByRole('button', { name: 'Issue code' }));

    const codeBox = (await screen.findByLabelText('New code')) as HTMLTextAreaElement;
    const result = await verifyCode(codeBox.value, keys.publicKey);
    expect(result).toMatchObject({ ok: true, user: { name: 'Sam', role: 'tester' } });
    const id = result.ok ? result.user.id : '';
    expect(screen.getByRole('row', { name: /Sam/ })).toBeTruthy();

    const published = () =>
      JSON.parse(
        (screen.getByLabelText('access.json') as HTMLTextAreaElement).value,
      ) as AccessConfig;
    expect(published().revoked).toEqual([]);
    expect(published().publicKey).toEqual(keys.publicKey);

    await user.click(screen.getByRole('button', { name: 'Revoke Sam' }));
    expect(published().revoked).toEqual([id]);
    expect(screen.getByRole('row', { name: /Sam.*revoked/i })).toBeTruthy();
  });

  it('keeps ids already withdrawn on the live site when publishing', async () => {
    const user = userEvent.setup();
    const real = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ revoked: ['old1'] }), {
        headers: { 'content-type': 'application/json' },
      })) as typeof fetch;
    try {
      const { keys } = await open('admin');
      await user.upload(
        await screen.findByLabelText('Key file'),
        new File([JSON.stringify(keys)], 'keys.json'),
      );
      const box = await screen.findByLabelText('access.json');
      await waitFor(() => expect((box as HTMLTextAreaElement).value).toContain('old1'));
    } finally {
      globalThis.fetch = real;
    }
  });

  it('says so when the key file is not a key file', async () => {
    const user = userEvent.setup();
    await open('admin');
    await user.upload(await screen.findByLabelText('Key file'), new File(['{}'], 'x.json'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/key file/i);
  });
});
