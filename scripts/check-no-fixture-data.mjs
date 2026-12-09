#!/usr/bin/env node
/**
 * Test G6: application source must not contain real fixture data.
 * Real hands, player names and file names live only in `tests/fixtures`.
 * Fails (exit 1) if any file under a `src/` folder contains a hero nickname, a Fortuna hand/session ID
 * or one of the real table names used in our fixtures.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const FORBIDDEN = [
  { name: 'hero nickname', re: /\bstruno\b/i },
  { name: 'Fortuna hand id (11 digits starting 126)', re: /\b126\d{8}\b/ },
  { name: 'Fortuna session code (10 digits starting 87)', re: /\b87\d{8}\b/ },
  {
    name: 'real table name',
    re: /\b(Benodet|Bijeljina|Zerrenthin|Brickeln|Vallet|Naantali|Mireval|Biebern|Lovrin|Dobric|Halblech)\b/,
  },
];

const SKIP_DIRS = new Set(['node_modules', 'dist', 'coverage', '.git', '.turbo']);
const EXT = new Set(['.ts', '.tsx', '.js', '.mjs', '.json', '.md', '.css', '.html']);

/** Scan text and return violations (pure, unit-tested). */
export function scanText(text) {
  const hits = [];
  for (const { name, re } of FORBIDDEN) {
    const m = re.exec(text);
    if (m) hits.push({ rule: name, match: m[0] });
  }
  return hits;
}

function* walk(dir) {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) yield* walk(full);
    else yield full;
  }
}

export function findViolations(root) {
  const violations = [];
  for (const group of ['apps', 'packages']) {
    let base;
    try {
      base = join(root, group);
      statSync(base);
    } catch {
      continue;
    }
    for (const file of walk(base)) {
      const rel = relative(root, file).split(sep);
      if (!rel.includes('src')) continue; // only application source
      const ext = file.slice(file.lastIndexOf('.'));
      if (!EXT.has(ext)) continue;
      for (const hit of scanText(readFileSync(file, 'utf8'))) {
        violations.push({ file: rel.join('/'), ...hit });
      }
    }
  }
  return violations;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const violations = findViolations(root);
  if (violations.length > 0) {
    console.error('Fixture data found in application source (test G6):');
    for (const v of violations) console.error(`  ${v.file}: ${v.rule} -> "${v.match}"`);
    process.exit(1);
  }
  console.log('check-no-fixture-data: OK');
}
