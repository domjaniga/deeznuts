// Run with: node --test scripts/
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findViolations, scanText } from './check-no-fixture-data.mjs';

test('G6: clean text has no violations', () => {
  assert.deepEqual(scanText('export const x = 1; // positions: BTN, SB, BB'), []);
});

test('G6: detects hero nickname, hand id, session code and table name', () => {
  assert.equal(scanText('const hero = "struno"').length, 1);
  assert.equal(scanText('const id = 12692484634').length, 1);
  assert.equal(scanText('const s = 8762045462').length, 1);
  assert.equal(scanText('// from the Vallet table').length, 1);
});

test('G6: only scans src folders, not tests', () => {
  const root = mkdtempSync(join(tmpdir(), 'g6-'));
  try {
    mkdirSync(join(root, 'packages', 'core', 'src'), { recursive: true });
    mkdirSync(join(root, 'packages', 'core', 'tests'), { recursive: true });
    writeFileSync(join(root, 'packages', 'core', 'tests', 'a.ts'), 'const h = 12692484634;');
    assert.equal(findViolations(root).length, 0);
    writeFileSync(join(root, 'packages', 'core', 'src', 'b.ts'), 'const h = 12692484634;');
    const v = findViolations(root);
    assert.equal(v.length, 1);
    assert.equal(v[0].file, 'packages/core/src/b.ts');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
