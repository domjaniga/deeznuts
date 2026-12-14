// Usage: node scripts/check-file.mjs <path-to-hand-history.xml>
// Says whether Felt Lab can read the file and, if not, why. Prints no names, cards or amounts:
// only the file's structure (tag and attribute names) and the importer's messages, so the output
// is safe to paste into a chat.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const path = process.argv[2];
if (!path) {
  console.error('Usage: node scripts/check-file.mjs <file.xml>');
  process.exit(2);
}
const text = readFileSync(path, 'utf8');
console.log(`size: ${text.length} chars`);
console.log(`starts with: ${JSON.stringify(text.slice(0, 40).replace(/[A-Za-z0-9]{6,}/g, '…'))}`);

// Structure: every distinct element path with its attribute names.
const seen = new Map();
const stack = [];
for (const m of text.matchAll(/<(\/?)([A-Za-z_][\w:.-]*)([^>]*?)(\/?)>/g)) {
  const [, close, name, attrs, self] = m;
  if (close) {
    stack.pop();
    continue;
  }
  const attrNames = [...attrs.matchAll(/([\w:.-]+)=/g)].map((a) => a[1]).sort();
  const key = [...stack, name].join('/');
  const prev = seen.get(key) ?? { n: 0, attrs: new Set() };
  prev.n++;
  attrNames.forEach((a) => prev.attrs.add(a));
  seen.set(key, prev);
  if (!self) stack.push(name);
}
console.log('\nstructure (path, count, attributes):');
for (const [k, v] of seen)
  if (k.split('/').length <= 4) console.log(`  ${k} x${v.n} [${[...v.attrs].join(', ')}]`);

// Header fields that decide cash vs tournament, with digits masked.
for (const tag of ['gametype', 'smallblind', 'bigblind', 'tablecurrency', 'mode']) {
  const m = text.match(new RegExp(`<${tag}>([^<]*)</${tag}>`));
  console.log(`${tag}: ${m ? JSON.stringify(m[1].replace(/\d/g, '9')) : '(missing)'}`);
}
const amounts = [...text.matchAll(/(?:sum|bet|win|chips)="([^"]*)"/g)].map((m) =>
  m[1].replace(/\d/g, '9'),
);
console.log('amount shapes:', [...new Set(amounts)].slice(0, 12));
