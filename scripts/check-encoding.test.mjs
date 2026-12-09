// Run with: node --test scripts/
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findEncodingProblems, scanBuffer } from './check-encoding.mjs';

const utf8 = (s) => Buffer.from(s, 'utf8');

test('clean UTF-8 text with a real euro sign passes', () => {
  assert.deepEqual(scanBuffer('a.ts', utf8('const price = "€0.25";\n')), []);
});

test('detects a byte order mark', () => {
  const buf = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), utf8('hello')]);
  assert.equal(scanBuffer('a.json', buf).length, 1);
});

test('allows a BOM in PowerShell scripts (Windows PowerShell 5.1 needs it)', () => {
  const buf = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), utf8('Write-Host "€"')]);
  assert.deepEqual(scanBuffer('x.ps1', buf), []);
});

test('detects a euro sign that was decoded with the wrong encoding', () => {
  const mojibake = '\u00e2\u201a\u00ac0.25';
  assert.equal(scanBuffer('a.ts', utf8(`const p = "${mojibake}";`)).length, 1);
});

test('detects the other common mojibake pairs', () => {
  assert.equal(scanBuffer('a.md', utf8('caf\u00c3\u00a9')).length, 1);
  assert.equal(scanBuffer('a.md', utf8('it\u00e2\u20acs')).length, 1);
});

test('walks the tree, skips node_modules and the reference folder', () => {
  const root = mkdtempSync(join(tmpdir(), 'enc-'));
  try {
    mkdirSync(join(root, 'src'), { recursive: true });
    mkdirSync(join(root, 'node_modules', 'x'), { recursive: true });
    mkdirSync(join(root, 'reference'), { recursive: true });
    const bad = '\u00e2\u201a\u00ac';
    writeFileSync(join(root, 'node_modules', 'x', 'a.js'), bad);
    writeFileSync(join(root, 'reference', 'b.md'), bad);
    assert.equal(findEncodingProblems(root).length, 0);
    writeFileSync(join(root, 'src', 'c.ts'), bad);
    const problems = findEncodingProblems(root);
    assert.equal(problems.length, 1);
    assert.equal(problems[0].file, 'src/c.ts');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
