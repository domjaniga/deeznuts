// Run with: node --test scripts/
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const fixture = join('packages', 'core', 'tests', 'fixtures', 'anonymised', 'fixture-1.xml');
const run = (...args) =>
  spawnSync('pnpm', ['exec', 'tsx', 'scripts/parse.ts', ...args], {
    encoding: 'utf8',
    shell: true,
  });

test('prints a table header, hand blocks and a summary line', () => {
  const r = run('--hero', 'Hero', fixture);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^################ TABLE .*start /m);
  assert.match(r.stdout, /^=== Hand \d+ /m);
  assert.match(r.stdout, /Hands dealt to hero: 14 {3}Total net: -0\.12 EUR/);
});

test('fails with a usage message when no file is given', () => {
  const r = run('--hero', 'Hero');
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /usage/i);
});

test('reports unreadable files without a stack trace or file contents', () => {
  const r = run('--hero', 'Hero', 'does-not-exist.xml');
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /does-not-exist\.xml/);
  assert.doesNotMatch(r.stderr, /\n\s+at /);
});
