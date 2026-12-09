import { describe, expect, it } from 'vitest';
import { MemoryStorage } from '../src/memory/memoryStorage';
import {
  DEFAULT_SETTINGS,
  heroNamesChanged,
  loadSettings,
  saveSettings,
} from '../src/store/settings';

describe('settings', () => {
  it('returns the defaults before anything is saved', async () => {
    expect(await loadSettings(new MemoryStorage())).toEqual(DEFAULT_SETTINGS);
  });

  it('saves a partial change and keeps the rest', async () => {
    const db = new MemoryStorage();
    await saveSettings(db, { heroNames: ['struno'] });
    await saveSettings(db, { autoRescanMinutes: 10 });
    expect(await loadSettings(db)).toMatchObject({ heroNames: ['struno'], autoRescanMinutes: 10 });
  });

  it('G8: trims, drops empty names and duplicates, keeps several nicknames', async () => {
    const db = new MemoryStorage();
    await saveSettings(db, { heroNames: [' a ', '', 'b', 'a', 'B'] });
    expect((await loadSettings(db)).heroNames).toEqual(['a', 'b', 'B']);
  });

  it('keeps the auto-rescan interval in a sane range', async () => {
    const db = new MemoryStorage();
    await saveSettings(db, { autoRescanMinutes: -5 });
    expect((await loadSettings(db)).autoRescanMinutes).toBe(0);
    await saveSettings(db, { autoRescanMinutes: 100000 });
    expect((await loadSettings(db)).autoRescanMinutes).toBe(240);
  });

  it('ignores a broken stored value instead of crashing', async () => {
    const db = new MemoryStorage();
    await db.settings.put({ key: 'app', value: 'garbage' });
    expect(await loadSettings(db)).toEqual(DEFAULT_SETTINGS);
  });

  it('G8: tells the app when a re-import is needed because the hero list changed', () => {
    expect(heroNamesChanged(['a'], ['a'])).toBe(false);
    expect(heroNamesChanged(['a'], ['a', 'b'])).toBe(true);
    expect(heroNamesChanged(['a', 'b'], ['b', 'a'])).toBe(false);
  });
});
