import { beforeEach, describe, expect, it } from 'vitest';
import type { Hand, Session } from '@felt/core';
import type { Storage } from '../src/storage';

const session = (n: number): Session => ({
  id: `t:s${n}`,
  site: 't',
  format: 'test',
  table: `Table ${n}`,
  game: 'NLHE',
  maxSeats: 6,
  stakes: { sb: 5, bb: 10, ante: 0, unit: 'cents', currency: 'EUR' },
  start: `2026-01-0${n} 12:00:00`,
  heroName: 'Hero',
  type: 'cash',
});

const hand = (id: string, sessionId: string): Hand => ({
  id: `t:${id}`,
  sessionId,
  start: '2026-01-01 12:00:00',
  buttonSeat: 1,
  players: [],
  actions: [],
  board: [{ rank: 12, suit: 0 }],
  pot: 20,
  rake: 0,
  warnings: [],
});

/**
 * PL3: the same storage behaviour on every adapter. Call it from each adapter's test file with
 * a factory that returns a fresh, empty storage.
 */
export function runStorageSuite(name: string, create: () => Promise<Storage>): void {
  describe(`PL3: storage parity (${name})`, () => {
    let db: Storage;
    beforeEach(async () => {
      db = await create();
    });

    it('stores, reads, counts and deletes records by key', async () => {
      await db.sessions.put(session(1));
      await db.sessions.bulkPut([session(2), session(3)]);
      expect(await db.sessions.count()).toBe(3);
      expect((await db.sessions.get('t:s2'))?.table).toBe('Table 2');
      expect(await db.sessions.get('t:nope')).toBeUndefined();
      expect((await db.sessions.keys()).sort()).toEqual(['t:s1', 't:s2', 't:s3']);
      await db.sessions.delete('t:s2');
      expect(await db.sessions.count()).toBe(2);
    });

    it('put replaces a record with the same key', async () => {
      await db.sessions.put(session(1));
      await db.sessions.put({ ...session(1), table: 'Changed' });
      expect(await db.sessions.count()).toBe(1);
      expect((await db.sessions.get('t:s1'))?.table).toBe('Changed');
    });

    it('queries by an indexed field', async () => {
      await db.hands.bulkPut([hand('1', 't:s1'), hand('2', 't:s1'), hand('3', 't:s2')]);
      const found = await db.hands.where('sessionId', 't:s1');
      expect(found.map((h) => h.id).sort()).toEqual(['t:1', 't:2']);
      expect(await db.hands.where('sessionId', 't:none')).toEqual([]);
    });

    it('returns equal data to what was stored, including cards', async () => {
      await db.hands.put(hand('1', 't:s1'));
      expect(await db.hands.get('t:1')).toEqual(hand('1', 't:s1'));
    });

    it('clear empties one table only', async () => {
      await db.sessions.put(session(1));
      await db.hands.put(hand('1', 't:s1'));
      await db.hands.clear();
      expect(await db.hands.count()).toBe(0);
      expect(await db.sessions.count()).toBe(1);
    });

    it('keeps notes, tags, flags and settings in their own tables', async () => {
      await db.notes.put({ handId: 't:1', text: 'check this', starred: true, updatedAt: 1 });
      await db.tags.put({ id: 't:1|tilt', handId: 't:1', tag: 'tilt' });
      await db.flags.put({ id: 't:1|limp', handId: 't:1', ruleId: 'limp', version: 1 });
      await db.settings.put({ key: 'hero', value: ['Hero'] });
      expect((await db.notes.get('t:1'))?.starred).toBe(true);
      expect((await db.tags.where('handId', 't:1')).length).toBe(1);
      expect((await db.flags.where('ruleId', 'limp')).length).toBe(1);
      expect((await db.settings.get('hero'))?.value).toEqual(['Hero']);
    });

    it('I7: a failing transaction leaves nothing behind', async () => {
      await db.sessions.put(session(1));
      await expect(
        db.transaction(async (tx) => {
          await tx.sessions.put(session(2));
          await tx.hands.put(hand('1', 't:s2'));
          throw new Error('closed the tab');
        }),
      ).rejects.toThrow('closed the tab');
      expect(await db.sessions.count()).toBe(1);
      expect(await db.hands.count()).toBe(0);
    });

    it('a successful transaction commits all its writes and returns its value', async () => {
      const result = await db.transaction(async (tx) => {
        await tx.sessions.put(session(2));
        await tx.hands.put(hand('1', 't:s2'));
        return 42;
      });
      expect(result).toBe(42);
      expect(await db.sessions.count()).toBe(1);
      expect(await db.hands.count()).toBe(1);
    });

    it('a transaction sees its own writes', async () => {
      await db.transaction(async (tx) => {
        await tx.sessions.put(session(1));
        expect(await tx.sessions.count()).toBe(1);
      });
    });
  });
}
