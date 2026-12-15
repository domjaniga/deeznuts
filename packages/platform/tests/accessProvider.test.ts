import { describe, expect, it } from 'vitest';
import { generateAccessKeys, signCode } from '../src/access/codes';
import { createCodeAccess, type AccessConfig, type KeyValue } from '../src/access/provider';

const memory = (): KeyValue & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
    get: (k) => data.get(k),
    set: (k, v) => void data.set(k, v),
    remove: (k) => void data.delete(k),
  };
};
const NOW = new Date('2026-12-15T12:00:00Z');

async function setup(config: () => Promise<AccessConfig | undefined>) {
  const keys = await generateAccessKeys();
  const code = await signCode(keys.privateKey, { id: 'u1', name: 'Alex', role: 'tester' }, NOW);
  const store = memory();
  const access = createCodeAccess({ config, store, now: () => NOW });
  return { keys, code, store, access };
}

describe('AC3: the gate', () => {
  it('is open when no public key is configured', async () => {
    const { access } = await setup(async () => undefined);
    expect(await access.check()).toEqual({ kind: 'open' });
  });

  it('is locked until a good code is entered, and a bad code stays locked with a message', async () => {
    const keys = await generateAccessKeys();
    const { code, access } = await setup(async () => ({ publicKey: keys.publicKey }));
    expect((await access.check()).kind).toBe('locked');
    const bad = await access.signIn('nonsense');
    expect(bad.ok).toBe(false);
    expect((await access.check()).kind).toBe('locked');
    // a code made by a different owner is not accepted either
    expect((await access.signIn(code)).ok).toBe(false);
  });

  it('remembers a good code across restarts and signs out on request', async () => {
    const keys = await generateAccessKeys();
    const code = await signCode(keys.privateKey, { id: 'u1', name: 'Alex', role: 'tester' }, NOW);
    const store = memory();
    const make = () =>
      createCodeAccess({
        config: async () => ({ publicKey: keys.publicKey }),
        store,
        now: () => NOW,
      });
    const first = make();
    expect((await first.signIn(code)).ok).toBe(true);
    const again = await make().check();
    expect(again).toMatchObject({ kind: 'signedIn', user: { name: 'Alex', role: 'tester' } });
    await make().signOut();
    expect((await make().check()).kind).toBe('locked');
  });
});

describe('AC4: revocation reaches users', () => {
  it('locks out a remembered code once its id is on the revoked list', async () => {
    const keys = await generateAccessKeys();
    const code = await signCode(keys.privateKey, { id: 'u1', name: 'Alex', role: 'tester' }, NOW);
    const store = memory();
    let revoked: string[] = [];
    const access = createCodeAccess({
      config: async () => ({ publicKey: keys.publicKey, revoked }),
      store,
      now: () => NOW,
    });
    await access.signIn(code);
    expect((await access.check()).kind).toBe('signedIn');
    revoked = ['u1'];
    expect((await access.check()).kind).toBe('locked');
  });

  it('keeps working offline from the last config it saw', async () => {
    const keys = await generateAccessKeys();
    const code = await signCode(keys.privateKey, { id: 'u1', name: 'Alex', role: 'tester' }, NOW);
    const store = memory();
    let online = true;
    const access = createCodeAccess({
      config: async () => {
        if (!online) throw new Error('offline');
        return { publicKey: keys.publicKey };
      },
      store,
      now: () => NOW,
    });
    await access.signIn(code);
    online = false;
    expect((await access.check()).kind).toBe('signedIn');
  });

  it('stays locked, not open, when it has never seen a config and cannot load one', async () => {
    const access = createCodeAccess({
      config: async () => {
        throw new Error('offline');
      },
      store: memory(),
    });
    expect((await access.check()).kind).toBe('locked');
  });
});

import { createWebAccess } from '../src/access/provider';

describe('web wiring', () => {
  const store = () => {
    const m = new Map<string, string>();
    return {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
    } as unknown as Storage;
  };
  const reply = (status: number, type: string, body: string) =>
    (async () => new Response(body, { status, headers: { 'content-type': type } })) as typeof fetch;

  it('is open when access.json is missing or the server answers with the HTML page', async () => {
    expect(await createWebAccess(reply(404, 'text/plain', ''), store()).check()).toEqual({
      kind: 'open',
    });
    expect(await createWebAccess(reply(200, 'text/html', '<html>'), store()).check()).toEqual({
      kind: 'open',
    });
  });

  it('is locked when access.json holds a key, and open when it holds none', async () => {
    const keys = await generateAccessKeys();
    const gated = reply(
      200,
      'application/json',
      JSON.stringify({ publicKey: keys.publicKey, revoked: [] }),
    );
    expect((await createWebAccess(gated, store()).check()).kind).toBe('locked');
    expect(
      (await createWebAccess(reply(200, 'application/json', '{}'), store()).check()).kind,
    ).toBe('open');
  });
});
