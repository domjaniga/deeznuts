import { describe, expect, it } from 'vitest';
import { MemoryFolder } from '../src/memory/memoryFiles';
import { MemoryStorage } from '../src/memory/memoryStorage';
import { createRescanner, importFolders } from '../src/store/importer';
import { FIXTURES, TOTAL_HANDS } from './fixtures';

const NOW = 1_800_000_000_000;
const OLD = NOW - 60 * 60_000;
const base = { heroNames: ['Hero'], now: () => NOW };

const folderWith = (names: readonly string[] = FIXTURES.map((f) => f.name), id = 'f1') =>
  new MemoryFolder(
    id,
    'Hand histories',
    FIXTURES.filter((f) => names.includes(f.name)).map((f) => ({
      name: f.name,
      content: f.text,
      lastModified: OLD,
    })),
  );

describe('I1: import every file of a folder', () => {
  it('imports all hands and reports the per-file counts', async () => {
    const db = new MemoryStorage();
    const report = await importFolders(db, [folderWith()], base);
    expect(report.handsAdded).toBe(TOTAL_HANDS);
    expect(await db.hands.count()).toBe(TOTAL_HANDS);
    expect(await db.sessions.count()).toBe(FIXTURES.length);
    for (const f of FIXTURES) {
      const r = report.files.find((x) => x.path === `f1/${f.name}`);
      expect(r?.status).toBe('imported');
      expect(r?.handsAdded).toBe(f.hands);
    }
  });

  it('stores hands under "<site>:<id>" keys', async () => {
    const db = new MemoryStorage();
    await importFolders(db, [folderWith(['fixture-1.xml'])], base);
    for (const key of await db.hands.keys()) expect(key).toMatch(/^fortuna:\d+$/);
  });
});

describe('I2/I3: rescans', () => {
  it('I2: a rescan with nothing new adds 0 hands and says the files are unchanged', async () => {
    const db = new MemoryStorage();
    const folder = folderWith();
    await importFolders(db, [folder], base);
    const again = await importFolders(db, [folder], base);
    expect(again.handsAdded).toBe(0);
    expect(again.files.every((f) => f.status === 'unchanged')).toBe(true);
    expect(await db.hands.count()).toBe(TOTAL_HANDS);
  });

  it('I3: one new file adds only its own hands', async () => {
    const db = new MemoryStorage();
    const folder = folderWith(['fixture-1.xml', 'fixture-2.xml']);
    await importFolders(db, [folder], base);
    folder.add({ name: 'fixture-5.xml', content: FIXTURES[4].text, lastModified: OLD });
    const again = await importFolders(db, [folder], base);
    expect(again.handsAdded).toBe(FIXTURES[4].hands);
    expect(again.files.filter((f) => f.status === 'imported')).toHaveLength(1);
  });

  it('G7: a file that grew is read again and only the new hands are added', async () => {
    const db = new MemoryStorage();
    const folder = folderWith(['fixture-1.xml']);
    await importFolders(db, [folder], base);
    folder.add({ name: 'fixture-1.xml', content: FIXTURES[0].text + '\n', lastModified: OLD + 1 });
    const again = await importFolders(db, [folder], base);
    expect(again.handsAdded).toBe(0);
    expect(again.duplicates).toBe(FIXTURES[0].hands);
    expect(await db.hands.count()).toBe(FIXTURES[0].hands);
  });
});

describe('I4: the same game in two files', () => {
  it('is stored once', async () => {
    const db = new MemoryStorage();
    const copy = FIXTURES[0].text.replace(/sessioncode="\d+"/, 'sessioncode="9999999"');
    const folder = new MemoryFolder('f1', 'x', [
      { name: 'a.xml', content: FIXTURES[0].text, lastModified: OLD },
      { name: 'b.xml', content: copy, lastModified: OLD },
    ]);
    const report = await importFolders(db, [folder], base);
    expect(await db.hands.count()).toBe(FIXTURES[0].hands);
    expect(report.duplicates).toBe(FIXTURES[0].hands);
  });
});

describe('I5: tournaments', () => {
  it('are marked as tournament sessions', async () => {
    const db = new MemoryStorage();
    const text = FIXTURES[4].text.replace(/<gametype>Holdem NL/, '<gametype>Holdem NL Tournament');
    const folder = new MemoryFolder('f1', 'x', [
      { name: 't.xml', content: text, lastModified: OLD },
    ]);
    await importFolders(db, [folder], base);
    const [session] = await db.sessions.all();
    expect(session?.type).toBe('tournament');
  });
});

describe('I6: folder access', () => {
  it('reports a folder that needs permission again, imports nothing, loses nothing', async () => {
    const db = new MemoryStorage();
    const folder = folderWith(['fixture-1.xml']);
    await importFolders(db, [folder], base);
    folder.permissionState = 'prompt';
    const report = await importFolders(db, [folder], base);
    expect(report.foldersNeedingAccess).toEqual([{ id: 'f1', label: 'Hand histories' }]);
    expect(await db.hands.count()).toBe(FIXTURES[0].hands);
    folder.permissionState = 'granted';
    expect((await importFolders(db, [folder], base)).foldersNeedingAccess).toEqual([]);
  });
});

describe('I7: an interrupted import leaves no half-imported hands', () => {
  it('rolls the whole file back when saving fails', async () => {
    const db = new MemoryStorage();
    db.files.put = () => Promise.reject(new Error('disk full'));
    const report = await importFolders(db, [folderWith(['fixture-2.xml'])], base);
    expect(report.files[0]?.status).toBe('error');
    expect(report.files[0]?.reason).toContain('disk full');
    expect(await db.hands.count()).toBe(0);
    expect(await db.sessions.count()).toBe(0);
  });

  it('reports an unreadable file as an error without hand contents and carries on', async () => {
    const db = new MemoryStorage();
    const folder = new MemoryFolder('f1', 'x', [
      { name: 'bad.xml', content: '<session sessioncode="1"><game', lastModified: OLD },
      { name: 'ok.xml', content: FIXTURES[0].text, lastModified: OLD },
    ]);
    const report = await importFolders(db, [folder], base);
    expect(report.files.find((f) => f.path === 'f1/bad.xml')?.status).toBe('error');
    expect(report.files.find((f) => f.path === 'f1/ok.xml')?.status).toBe('imported');
    expect(await db.hands.count()).toBe(FIXTURES[0].hands);
  });
});

describe('I10: the report matches the database', () => {
  it('has numbers that add up and lists unsupported files with the reason', async () => {
    const db = new MemoryStorage();
    const folder = folderWith(['fixture-1.xml', 'fixture-2.xml']);
    folder.add({ name: 'notes.txt', content: 'hello', lastModified: OLD });
    const report = await importFolders(db, [folder], base);
    expect(report.handsAdded).toBe(await db.hands.count());
    expect(report.filesImported).toBe(2);
    expect(report.files.find((f) => f.path === 'f1/notes.txt')).toMatchObject({
      status: 'unsupported',
      reason: expect.stringMatching(/format/i),
    });
    expect(report.sessionsAdded).toBe(await db.sessions.count());
  });
});

describe('I11: files still in use', () => {
  it('skips a file changed less than 2 minutes ago and imports it on a later rescan', async () => {
    const db = new MemoryStorage();
    const folder = new MemoryFolder('f1', 'x', [
      { name: 'live.xml', content: FIXTURES[0].text, lastModified: NOW - 60_000 },
    ]);
    const first = await importFolders(db, [folder], base);
    expect(first.files[0]?.status).toBe('in-use');
    expect(await db.hands.count()).toBe(0);
    const later = await importFolders(db, [folder], { ...base, now: () => NOW + 5 * 60_000 });
    expect(later.files[0]?.status).toBe('imported');
    expect(await db.hands.count()).toBe(FIXTURES[0].hands);
  });
});

describe('G8: hero names', () => {
  it('a file without the hero is imported with a warning', async () => {
    const db = new MemoryStorage();
    const report = await importFolders(db, [folderWith(['fixture-3.xml'])], base);
    expect(report.files[0]?.status).toBe('imported');
    expect(report.files[0]?.warnings.join(' ')).toMatch(/hero not found/i);
  });

  it('the hero list decides who is the hero', async () => {
    const db = new MemoryStorage();
    await importFolders(db, [folderWith(['fixture-1.xml'])], { ...base, heroNames: ['P01'] });
    const [session] = await db.sessions.all();
    expect(session?.heroName).toBe('P01');
  });
});

describe('re-import', () => {
  it('overwrites stored hands when asked, keeping their notes', async () => {
    const db = new MemoryStorage();
    const folder = folderWith(['fixture-1.xml']);
    await importFolders(db, [folder], base);
    const [id] = await db.hands.keys();
    await db.notes.put({ handId: id as string, text: 'keep me', starred: true, updatedAt: 1 });
    const again = await importFolders(db, [folder], { ...base, reimport: true });
    expect(again.handsAdded).toBe(0);
    expect(again.handsUpdated).toBe(FIXTURES[0].hands);
    expect((await db.notes.get(id as string))?.text).toBe('keep me');
  });
});

describe('auto rescan', () => {
  it('runs on the interval, never overlaps itself, and stops when told to', async () => {
    let tick: (() => void) | undefined;
    let cleared = false;
    let running = 0;
    let maxRunning = 0;
    let runs = 0;
    const scheduler = {
      setInterval: (fn: () => void) => {
        tick = fn;
        return 1;
      },
      clearInterval: () => {
        cleared = true;
      },
    };
    const rescanner = createRescanner({
      run: async () => {
        running++;
        maxRunning = Math.max(maxRunning, running);
        runs++;
        await new Promise((r) => setTimeout(r, 5));
        running--;
      },
      minutes: 10,
      scheduler,
    });
    tick?.();
    tick?.(); // second tick while the first is still running
    await new Promise((r) => setTimeout(r, 30));
    expect(runs).toBe(1);
    expect(maxRunning).toBe(1);
    rescanner.stop();
    expect(cleared).toBe(true);
  });

  it('does nothing when the interval is 0 (off)', () => {
    let started = false;
    createRescanner({
      run: () => Promise.resolve(),
      minutes: 0,
      scheduler: { setInterval: () => ((started = true), 1), clearInterval: () => undefined },
    });
    expect(started).toBe(false);
  });
});
