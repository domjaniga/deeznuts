import { verifyCode, type AccessUser, type VerifyResult } from './codes';

/** Small synchronous key-value store (localStorage in the browser, a Map in tests). */
export interface KeyValue {
  get(key: string): string | undefined;
  set(key: string, value: string): void;
  remove(key: string): void;
}

/** What the site publishes: who may check codes and which codes were withdrawn. */
export interface AccessConfig {
  /** No key means no gate: anyone may use the app. */
  publicKey?: JsonWebKey;
  revoked?: string[];
}

export type AccessState =
  { kind: 'open' } | { kind: 'locked' } | { kind: 'signedIn'; user: AccessUser };

/**
 * Who may use the app. The code-based provider below is the first implementation; a server with a
 * real database and login can replace it later by implementing this same interface.
 */
export interface AccessProvider {
  check(): Promise<AccessState>;
  signIn(code: string): Promise<VerifyResult>;
  signOut(): Promise<void>;
}

const CODE_KEY = 'access-code';
const CONFIG_KEY = 'access-config';

export function createCodeAccess(deps: {
  /** Loads the published config; may throw when offline. Undefined means "no gate". */
  config: () => Promise<AccessConfig | undefined>;
  store: KeyValue;
  now?: () => Date;
}): AccessProvider {
  /** The fresh config, else the last one seen; undefined only when there is no gate. */
  async function loadConfig(): Promise<AccessConfig | undefined | 'unknown'> {
    try {
      const fresh = await deps.config();
      if (fresh === undefined) deps.store.remove(CONFIG_KEY);
      else deps.store.set(CONFIG_KEY, JSON.stringify(fresh));
      return fresh;
    } catch {
      const saved = deps.store.get(CONFIG_KEY);
      return saved ? (JSON.parse(saved) as AccessConfig) : 'unknown';
    }
  }
  const options = (config: AccessConfig) => ({
    revoked: config.revoked ?? [],
    ...(deps.now ? { now: deps.now() } : {}),
  });

  return {
    async check() {
      const config = await loadConfig();
      if (config === undefined) return { kind: 'open' };
      // Never seen a config and cannot get one: stay locked rather than open the gate by accident.
      if (config === 'unknown' || !config.publicKey) return { kind: 'locked' };
      const code = deps.store.get(CODE_KEY);
      if (!code) return { kind: 'locked' };
      const result = await verifyCode(code, config.publicKey, options(config));
      if (result.ok) return { kind: 'signedIn', user: result.user };
      deps.store.remove(CODE_KEY);
      return { kind: 'locked' };
    },
    async signIn(code) {
      const config = await loadConfig();
      if (config === undefined || config === 'unknown' || !config.publicKey)
        return {
          ok: false,
          reason: 'Cannot check codes right now. Check your connection and try again.',
        };
      const result = await verifyCode(code, config.publicKey, options(config));
      if (result.ok) deps.store.set(CODE_KEY, code.replace(/\s+/g, ''));
      return result;
    },
    async signOut() {
      deps.store.remove(CODE_KEY);
    },
  };
}

/** Browser wiring: reads `access.json` next to the app and remembers things in localStorage. */
export function createWebAccess(
  fetchImpl: typeof fetch = fetch,
  storage: Storage = localStorage,
  url = './access.json',
): AccessProvider {
  return createCodeAccess({
    config: async () => {
      const res = await fetchImpl(url, { cache: 'no-store' });
      // No file published at all means the site is open (local use, development).
      if (res.status === 404) return undefined;
      if (!res.ok) throw new Error(`access.json: ${res.status}`);
      // A dev server may answer a missing file with the HTML page: that is also "no gate".
      if (!(res.headers.get('content-type') ?? '').includes('json')) return undefined;
      const config = (await res.json()) as AccessConfig;
      return config.publicKey ? config : undefined;
    },
    store: {
      get: (k) => storage.getItem(`deeznuts:${k}`) ?? undefined,
      set: (k, v) => storage.setItem(`deeznuts:${k}`, v),
      remove: (k) => storage.removeItem(`deeznuts:${k}`),
    },
  });
}
