import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { openDexieStorage, SCHEMA_VERSIONS } from '../src/dexie/dexieStorage';
import { runStorageSuite } from './storageSuite';

let counter = 0;
const freshName = (): string => `felt-test-${++counter}-${Math.random().toString(36).slice(2)}`;

runStorageSuite('dexie', () => openDexieStorage(freshName()));

describe('I12: database upgrade keeps the data', () => {
  it('opens a v1 database with a v2 schema and keeps hands, notes, tags, flags and cards', async () => {
    const name = freshName();
    const v1 = await openDexieStorage(name, SCHEMA_VERSIONS);
    await v1.hands.put({
      id: 't:1',
      sessionId: 't:s1',
      start: 'x',
      buttonSeat: 1,
      players: [],
      actions: [],
      board: [],
      pot: 0,
      rake: 0,
      warnings: [],
    });
    await v1.notes.put({ handId: 't:1', text: 'n', starred: false, updatedAt: 1 });
    await v1.tags.put({ id: 't:1|a', handId: 't:1', tag: 'a' });
    await v1.flags.put({ id: 't:1|r', handId: 't:1', ruleId: 'r', version: 1 });
    await v1.srsCards.put({ id: 'c1', due: 5 });
    await v1.close();

    const v2Versions = [
      ...SCHEMA_VERSIONS,
      { version: SCHEMA_VERSIONS.length + 1, stores: { extra: 'id' } },
    ];
    const v2 = await openDexieStorage(name, v2Versions);
    expect(await v2.hands.count()).toBe(1);
    expect((await v2.notes.get('t:1'))?.text).toBe('n');
    expect(await v2.tags.count()).toBe(1);
    expect(await v2.flags.count()).toBe(1);
    expect((await v2.srsCards.get('c1'))?.due).toBe(5);
    await v2.close();
  });
});
