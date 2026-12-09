#!/usr/bin/env node
/**
 * Fails if a text file has a byte order mark or contains "mojibake" (UTF-8 text that was decoded
 * with the wrong encoding, e.g. a euro sign turned into three odd characters). Both are easy to
 * introduce on Windows when a file is rewritten with the default PowerShell encoding, and both
 * silently break things (a BOM on .gitignore breaks its first pattern; a euro sign turns into
 * garbage). To test mis-decoded input on purpose, write it with \u escapes, never literally.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// Built from escapes so this file never contains the sequences it looks for.
const MOJIBAKE = [
  { name: 'euro sign decoded as Latin-1', text: '\u00e2\u201a\u00ac' },
  { name: 'right single quote decoded as Latin-1', text: '\u00e2\u20ac' },
  { name: 'accented letter decoded as Latin-1', text: '\u00c3\u00a9' },
  { name: 'double-encoded character', text: '\u00c3\u00a2' },
];

const SKIP_DIRS = new Set(['node_modules', 'dist', 'coverage', '.git', '.turbo', 'reference']);
// The plan documents describe the mis-decoded euro sign on purpose (test P8).
const SKIP_PATHS = new Set(['docs/plan']);
const TEXT_EXT = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.mjs',
  '.cjs',
  '.json',
  '.md',
  '.css',
  '.html',
  '.yml',
  '.yaml',
  '.txt',
]);
const TEXT_NAMES = new Set([
  '.gitignore',
  '.gitattributes',
  '.editorconfig',
  '.prettierrc',
  '.prettierignore',
]);

/** Problems in one file's bytes. A BOM is fine in .ps1 files (Windows PowerShell 5.1 needs it). */
export function scanBuffer(fileName, buffer) {
  const problems = [];
  if (buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) {
    if (extname(fileName).toLowerCase() !== '.ps1')
      problems.push({ rule: 'byte order mark (BOM)' });
  }
  const text = buffer.toString('utf8');
  for (const { name, text: seq } of MOJIBAKE) {
    if (text.includes(seq)) problems.push({ rule: `mojibake: ${name}` });
  }
  return problems;
}

function* walk(dir, root = dir) {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const full = join(dir, entry);
    if (SKIP_PATHS.has(relative(root, full).split(sep).join('/'))) continue;
    if (statSync(full).isDirectory()) yield* walk(full, root);
    else yield full;
  }
}

export function findEncodingProblems(root) {
  const found = [];
  for (const file of walk(root, root)) {
    const name = file.slice(file.lastIndexOf(sep) + 1);
    if (!TEXT_EXT.has(extname(file).toLowerCase()) && !TEXT_NAMES.has(name)) continue;
    for (const p of scanBuffer(file, readFileSync(file))) {
      found.push({ file: relative(root, file).split(sep).join('/'), ...p });
    }
  }
  return found;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const problems = findEncodingProblems(root);
  if (problems.length > 0) {
    console.error('Encoding problems found:');
    for (const p of problems) console.error(`  ${p.file}: ${p.rule}`);
    process.exit(1);
  }
  console.log('check-encoding: OK');
}
