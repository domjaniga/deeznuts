import type { Storage } from '../storage';

export interface AppSettings {
  /** Every nickname the user plays under, across sites. */
  heroNames: string[];
  /** 0 = off. */
  autoRescanMinutes: number;
  /** How amounts are shown everywhere: big blinds or money. */
  unit: 'bb' | 'money';
  /** Which kind of games the pages show. */
  mode: 'cash' | 'tournament';
}

export const DEFAULT_SETTINGS: AppSettings = {
  heroNames: [],
  autoRescanMinutes: 0,
  unit: 'bb',
  mode: 'cash',
};

const KEY = 'app';

function normalise(raw: unknown): AppSettings {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const names = Array.isArray(r['heroNames']) ? r['heroNames'] : [];
  const heroNames: string[] = [];
  for (const n of names) {
    const t = typeof n === 'string' ? n.trim() : '';
    if (t !== '' && !heroNames.includes(t)) heroNames.push(t);
  }
  const minutes = typeof r['autoRescanMinutes'] === 'number' ? r['autoRescanMinutes'] : 0;
  return {
    heroNames,
    autoRescanMinutes: Math.min(240, Math.max(0, Math.round(minutes))),
    unit: r['unit'] === 'money' ? 'money' : 'bb',
    mode: r['mode'] === 'tournament' ? 'tournament' : 'cash',
  };
}

export async function loadSettings(db: Storage): Promise<AppSettings> {
  return normalise((await db.settings.get(KEY))?.value);
}

export async function saveSettings(db: Storage, patch: Partial<AppSettings>): Promise<AppSettings> {
  const next = normalise({ ...(await loadSettings(db)), ...patch });
  await db.settings.put({ key: KEY, value: next });
  return next;
}

/** True when stored hands must be re-read, because who counts as the hero changed (test G8). */
export function heroNamesChanged(before: readonly string[], after: readonly string[]): boolean {
  const a = [...before].sort();
  const b = [...after].sort();
  return a.length !== b.length || a.some((n, i) => n !== b[i]);
}
