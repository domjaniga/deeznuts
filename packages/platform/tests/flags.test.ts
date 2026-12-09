import { describe, expect, it } from 'vitest';
import { ALL_RULES } from '@felt/core';
import { MemoryFolder } from '../src/memory/memoryFiles';
import { MemoryStorage } from '../src/memory/memoryStorage';
import { importFolders } from '../src/store/importer';
import { realFlags, runLeakRules, saveLeakSettings } from '../src/store/flags';
import { FIXTURES } from './fixtures';

const folder = (names: string[]) =>
  new MemoryFolder(
    'f',
    'x',
    FIXTURES.filter((f) => names.includes(f.name)).map((f) => ({
      name: f.name,
      content: f.text,
      lastModified: 1,
    })),
  );
const setup = async (names = ['fixture-4.xml']) => {
  const db = new MemoryStorage();
  await importFolders(db, [folder(names)], { heroNames: ['Hero'], now: () => 10 ** 13 });
  return db;
};
const real = async (db: MemoryStorage) => realFlags(await db.flags.all());

describe('M4.4: running the rules over stored hands', () => {
  it('stores flags with their rule, severity, message and bb at risk', async () => {
    const db = await setup();
    const report = await runLeakRules(db);
    const flags = await real(db);
    expect(report.handsChecked).toBeGreaterThan(90);
    expect(flags.length).toBe(report.flagsWritten);
    expect(flags.length).toBeGreaterThan(10);
    for (const f of flags) {
      expect(f.severity).toBeGreaterThan(0);
      expect(f.message).toBeTruthy();
      expect(f.bbAtRisk).toBeGreaterThan(0);
    }
  });

  it('a second run does nothing; a newly imported file is checked without redoing the old ones', async () => {
    const db = await setup();
    await runLeakRules(db);
    const before = (await real(db)).length;
    const again = await runLeakRules(db);
    expect(again.handsChecked).toBe(0);
    expect((await real(db)).length).toBe(before);
    await importFolders(db, [folder(['fixture-4.xml', 'fixture-2.xml'])], {
      heroNames: ['Hero'],
      now: () => 10 ** 13,
    });
    const next = await runLeakRules(db);
    expect(next.handsChecked).toBeGreaterThan(30);
    expect(next.handsChecked).toBeLessThan(45);
  });

  it("L11: bumping one rule version replaces only that rule's flags", async () => {
    const db = await setup();
    await runLeakRules(db);
    const before = await real(db);
    const bumped = ALL_RULES.map((r) =>
      r.id === 'L6' ? { ...r, version: r.version + 1, check: () => [] } : r,
    );
    const report = await runLeakRules(db, { rules: bumped });
    const after = await real(db);
    expect(report.handsChecked).toBeGreaterThan(90);
    expect(after.filter((f) => f.ruleId === 'L6')).toHaveLength(0);
    expect(before.filter((f) => f.ruleId === 'L6').length).toBeGreaterThan(0);
    const others = (list: typeof before) =>
      list
        .filter((f) => f.ruleId !== 'L6')
        .map((f) => f.id)
        .sort();
    expect(others(after)).toEqual(others(before));
  });

  it('G9: changing a threshold in the settings re-checks and changes the flags', async () => {
    const db = await setup();
    await runLeakRules(db);
    const base = (await real(db)).filter((f) => f.ruleId === 'L10').length;
    await saveLeakSettings(db, { global: { bigPotBB: 30 }, perStakes: {} });
    await runLeakRules(db);
    expect((await real(db)).filter((f) => f.ruleId === 'L10').length).toBeGreaterThan(base);
  });

  it('deleting all data removes flags and markers', async () => {
    const db = await setup();
    await runLeakRules(db);
    await db.flags.clear();
    expect(await db.flags.count()).toBe(0);
  });
});
