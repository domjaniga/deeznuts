import { describe, expect, it } from 'vitest';
import { MemoryFolder } from '../src/memory/memoryFiles';
import { MemoryStorage } from '../src/memory/memoryStorage';
import { deleteAllData, exportData, importData } from '../src/store/exportImport';
import { importFolders } from '../src/store/importer';
import { TABLE_NAMES, type Storage } from '../src/storage';
import { FIXTURES } from './fixtures';

const OLD = 1_000;
const filled = async (): Promise<Storage> => {
  const db = new MemoryStorage();
  const folder = new MemoryFolder(
    'f1',
    'x',
    FIXTURES.slice(0, 2).map((f) => ({ name: f.name, content: f.text, lastModified: OLD })),
  );
  await importFolders(db, [folder], { heroNames: ['Hero'], now: () => 10_000_000 });
  const [id] = await db.hands.keys();
  await db.notes.put({ handId: id as string, text: 'bluff catch?', starred: true, updatedAt: 5 });
  await db.tags.put({ id: `${id}|tilt`, handId: id as string, tag: 'tilt' });
  await db.flags.put({
    id: `${id}|limp`,
    handId: id as string,
    ruleId: 'limp',
    version: 1,
    bbAtRisk: 3,
  });
  await db.srsCards.put({ id: 'c1', due: 99, data: { q: 1 } });
  await db.settings.put({ key: 'app', value: { heroNames: ['Hero'] } });
  return db;
};

const snapshot = async (db: Storage) =>
  Object.fromEntries(
    await Promise.all(
      TABLE_NAMES.map(async (n) => [
        n,
        (await (db[n] as { all(): Promise<unknown[]> }).all()).length,
      ]),
    ),
  );

describe('I8: export, delete everything, import', () => {
  it('brings back identical hands, notes and tags', async () => {
    const db = await filled();
    const before = {
      hands: await db.hands.all(),
      notes: await db.notes.all(),
      tags: await db.tags.all(),
      flags: await db.flags.all(),
      sessions: await db.sessions.all(),
    };
    const text = await exportData(db);
    await deleteAllData(db);
    expect(await snapshot(db)).toEqual(Object.fromEntries(TABLE_NAMES.map((n) => [n, 0])));
    await importData(db, text);
    const key = <T extends { id?: string }>(a: T[]) =>
      [...a].sort((x, y) => String(x.id).localeCompare(String(y.id)));
    expect(key(await db.hands.all())).toEqual(key(before.hands));
    expect(await db.notes.all()).toEqual(before.notes);
    expect(await db.tags.all()).toEqual(before.tags);
    expect(await db.flags.all()).toEqual(before.flags);
    expect(key(await db.sessions.all())).toEqual(key(before.sessions));
    expect((await db.srsCards.get('c1'))?.due).toBe(99);
  });

  it('importing replaces what is there, in one transaction', async () => {
    const db = await filled();
    const text = await exportData(db);
    const other = new MemoryStorage();
    await other.hands.put({ ...(await db.hands.all())[0]!, id: 'x:other' });
    await importData(other, text);
    expect(await other.hands.get('x:other')).toBeUndefined();
    expect(await other.hands.count()).toBe(await db.hands.count());
  });

  it('rejects a file that is not an export, and leaves the data alone', async () => {
    const db = await filled();
    const count = await db.hands.count();
    await expect(importData(db, '{"hello": 1}')).rejects.toThrow(/not a Felt Lab export/i);
    await expect(importData(db, 'not json')).rejects.toThrow(/not a Felt Lab export/i);
    await expect(
      importData(db, JSON.stringify({ format: 'felt-export', version: 99, tables: {} })),
    ).rejects.toThrow(/version/i);
    expect(await db.hands.count()).toBe(count);
  });
});

describe('anonymised export', () => {
  it('removes names, table names, ids and notes but keeps the hands usable', async () => {
    const db = await filled();
    const hand = (await db.hands.all())[0]!;
    const session = (await db.sessions.get(hand.sessionId))!;
    const villain = hand.players.find((p) => p.name !== session.heroName)!.name;
    const renamed = JSON.parse(
      JSON.stringify(hand).split(villain).join('SecretVillain'),
    ) as typeof hand;
    await db.hands.put(renamed);
    await db.sessions.put({ ...session, table: 'SecretTable 9' });

    const text = await exportData(db, { anonymise: true });
    for (const secret of ['SecretVillain', 'SecretTable', 'bluff catch', hand.id.split(':')[1]!]) {
      expect(text).not.toContain(secret);
    }
    const target = new MemoryStorage();
    await importData(target, text);
    expect(await target.hands.count()).toBe(await db.hands.count());
    const first = (await target.hands.all()).find((h) => h.players.some((p) => p.name === 'Hero'))!;
    expect(first.id).toMatch(/^anon:/);
    expect(first.players.some((p) => p.name === 'Hero')).toBe(true);
    const names = new Set(first.players.map((p) => p.name));
    for (const a of first.actions) expect(names.has(a.player)).toBe(true);
    expect(first.heroNet).toBeDefined();
  });
});
