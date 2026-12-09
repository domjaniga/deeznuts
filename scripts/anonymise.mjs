#!/usr/bin/env node
/**
 * Make a private hand-history file safe to commit as a test fixture (plan M0.4).
 * Player names become Hero / P01, P02..., the table name and every session/game id are replaced
 * by synthetic ones; amounts, cards, seats and structure are untouched.
 *
 *   node scripts/anonymise.mjs <outDir> <file.xml> [<file.xml> ...]
 *
 * The output file name is fixture-<n>.xml (n = position in the argument list), so the original
 * file name never reaches the repository either.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Anonymise one file's text. `fileIndex` keeps ids distinct between files. */
export function anonymiseXml(text, { fileIndex = 0 } = {}) {
  const hero = /<nickname>([^<]*)<\/nickname>/.exec(text)?.[1] ?? '';
  const names = new Map();
  if (hero) names.set(hero, 'Hero');
  const note = (n) => {
    if (n !== '' && !names.has(n)) names.set(n, `P${String(names.size).padStart(2, '0')}`);
  };
  for (const m of text.matchAll(/\b(?:name|player)="([^"]*)"/g)) note(m[1]);

  let out = text;
  for (const [real, alias] of names) {
    const r = escapeRe(real);
    out = out
      .replace(new RegExp(`\\b(name|player)="${r}"`, 'g'), `$1="${alias}"`)
      .replace(new RegExp(`<nickname>${r}</nickname>`, 'g'), `<nickname>${alias}</nickname>`);
  }
  out = out.replace(
    /<tablename>[^<]*<\/tablename>/,
    `<tablename>Table ${fileIndex + 1}, ${1000 + fileIndex}</tablename>`,
  );
  out = out.replace(/sessioncode="[^"]*"/, `sessioncode="${5000001 + fileIndex}"`);
  let game = 0;
  out = out.replace(
    /gamecode="[^"]*"/g,
    () => `gamecode="${7000000 + fileIndex * 10000 + ++game}"`,
  );
  return { text: out, hero };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const [outDir, ...files] = process.argv.slice(2);
  if (!outDir || files.length === 0) {
    console.error('usage: node scripts/anonymise.mjs <outDir> <file.xml> [...]');
    process.exit(1);
  }
  mkdirSync(outDir, { recursive: true });
  files.forEach((file, i) => {
    const { text } = anonymiseXml(readFileSync(file, 'utf8'), { fileIndex: i });
    writeFileSync(join(outDir, `fixture-${i + 1}.xml`), text, 'utf8');
    console.log(`fixture-${i + 1}.xml written`);
  });
}
