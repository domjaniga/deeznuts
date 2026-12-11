/**
 * AI settings and the user's own API key. Kept in a separate key-value store (the browser's
 * localStorage), never in the app's database, so the key cannot end up in an export or a backup.
 */

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface AiSettings {
  /** Off by default: nothing is ever sent unless the user switches this on. */
  enabled: boolean;
  apiKey: string;
  model: string;
}

export const AI_MODELS = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 (best, default)' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (cheaper)' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (cheapest)' },
] as const;

export const DEFAULT_AI_SETTINGS: AiSettings = {
  enabled: false,
  apiKey: '',
  model: 'claude-opus-5-5',
};

export const AI_SETTINGS_STORAGE_KEY = 'felt.ai.v1';

export function loadAiSettings(store: KeyValueStore): AiSettings {
  let raw: unknown;
  try {
    raw = JSON.parse(store.getItem(AI_SETTINGS_STORAGE_KEY) ?? 'null');
  } catch {
    raw = null;
  }
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const model = typeof r['model'] === 'string' ? r['model'] : '';
  return {
    enabled: r['enabled'] === true,
    apiKey: typeof r['apiKey'] === 'string' ? r['apiKey'].trim() : '',
    model: AI_MODELS.some((m) => m.id === model) ? model : DEFAULT_AI_SETTINGS.model,
  };
}

export function saveAiSettings(store: KeyValueStore, patch: Partial<AiSettings>): AiSettings {
  const next = loadAiSettings({
    getItem: () => JSON.stringify({ ...loadAiSettings(store), ...patch }),
    setItem: () => undefined,
    removeItem: () => undefined,
  });
  store.setItem(AI_SETTINGS_STORAGE_KEY, JSON.stringify(next));
  return next;
}

/** True when AI is on and a key is saved, i.e. the review button may be offered. */
export const aiReady = (s: AiSettings): boolean => s.enabled && s.apiKey !== '';

/** "sk-ant-...wxyz": enough to recognise the key, not enough to use it. */
export function maskKey(key: string): string {
  return key.length <= 8 ? '••••' : `${key.slice(0, 7)}…${key.slice(-4)}`;
}

/** In-memory store for tests and non-browser use. */
export class MemoryKeyValue implements KeyValueStore {
  private readonly map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}
