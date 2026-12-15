import userEvent from '@testing-library/user-event';
import { cleanup, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  MemoryFileSystem,
  MemoryStorage,
  createCodeAccess,
  generateAccessKeys,
  signCode,
  webCapabilities,
  type KeyValue,
} from '@felt/platform';
import { App } from '../src/app/App';
import { screen } from './support';

const memory = (): KeyValue => {
  const data = new Map<string, string>();
  return {
    get: (k) => data.get(k),
    set: (k, v) => void data.set(k, v),
    remove: (k) => void data.delete(k),
  };
};

async function start(
  options: { gated?: boolean; revoked?: () => string[]; store?: KeyValue } = {},
) {
  window.location.hash = '#/';
  const keys = await generateAccessKeys();
  const code = await signCode(keys.privateKey, { id: 'u1', name: 'Alex', role: 'tester' });
  const store = options.store ?? memory();
  const access = createCodeAccess({
    config: async () =>
      options.gated === false
        ? undefined
        : { publicKey: keys.publicKey, revoked: options.revoked?.() ?? [] },
    store,
  });
  const mount = () =>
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
  return { code, store, mount };
}

describe('AC3: access gate', () => {
  it('shows only the code screen until a good code is entered', async () => {
    const user = userEvent.setup();
    const { code, mount } = await start();
    mount();
    expect(await screen.findByRole('heading', { name: 'Early access' })).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull();

    await user.type(screen.getByLabelText('Access code'), 'DN1.nonsense');
    await user.click(screen.getByRole('button', { name: 'Open' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/not .*valid|look like/i);
    expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull();

    await user.clear(screen.getByLabelText('Access code'));
    await user.click(screen.getByLabelText('Access code'));
    await user.paste(code);
    await user.click(screen.getByRole('button', { name: 'Open' }));
    expect(await screen.findByRole('navigation', { name: 'Main' })).toBeTruthy();
    expect(screen.getByText(/Alex/)).toBeTruthy();
  });

  it('remembers the code after a restart, and Sign out locks it again', async () => {
    const user = userEvent.setup();
    const { code, mount } = await start();
    const first = mount();
    await user.click(await screen.findByLabelText('Access code'));
    await user.paste(code);
    await user.click(screen.getByRole('button', { name: 'Open' }));
    await screen.findByRole('navigation', { name: 'Main' });
    first.unmount();
    cleanup();

    mount();
    expect(await screen.findByRole('navigation', { name: 'Main' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('heading', { name: 'Early access' })).toBeTruthy();
  });

  it('has no gate when no key is published', async () => {
    const { mount } = await start({ gated: false });
    mount();
    expect(await screen.findByRole('navigation', { name: 'Main' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
  });
});

describe('AC4: a withdrawn code stops working at the next start', () => {
  it('locks out a remembered code that has since been revoked', async () => {
    const user = userEvent.setup();
    let revoked: string[] = [];
    const { code, mount } = await start({ revoked: () => revoked });
    const first = mount();
    await user.click(await screen.findByLabelText('Access code'));
    await user.paste(code);
    await user.click(screen.getByRole('button', { name: 'Open' }));
    await screen.findByRole('navigation', { name: 'Main' });
    first.unmount();
    cleanup();

    revoked = ['u1'];
    mount();
    expect(await screen.findByRole('heading', { name: 'Early access' })).toBeTruthy();
  });
});
