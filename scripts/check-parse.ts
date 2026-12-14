/**
 * Runs the real importer on one file and reports what it made of it, with no names, cards or
 * amounts, so the output is safe to share:
 *
 *   pnpm exec tsx scripts/check-parse.ts <file.xml>
 */
import { readFileSync } from 'node:fs';
import { fortunaAdapter } from '../packages/core/src';

const file = process.argv[2];
if (!file) {
  console.error('usage: check-parse <file.xml>');
  process.exit(2);
}
const text = readFileSync(file, 'utf8');
console.log('recognised as Fortuna:', fortunaAdapter.detect(file, text.slice(0, 600)));
try {
  const r = fortunaAdapter.parse(text, { heroNames: [] });
  const s = r.sessions[0];
  console.log('type:', s?.type, '| unit:', s?.stakes.unit, '| hero found:', s?.heroName !== '');
  console.log('first level (sb/bb/ante):', s?.stakes.sb, s?.stakes.bb, s?.stakes.ante);
  console.log(
    'hands:',
    r.hands.length,
    '| with hero cards:',
    r.hands.filter((h) => h.players.some((p) => p.cards)).length,
  );
  console.log('hand big blinds:', [...new Set(r.hands.map((h) => h.bigBlind))].join(', '));
  const codes = new Map<string, number>();
  for (const h of r.hands)
    for (const a of h.actions)
      codes.set(`${a.rawType}=${a.type}`, (codes.get(`${a.rawType}=${a.type}`) ?? 0) + 1);
  console.log(
    'action codes (raw=meaning x count):',
    [...codes].map(([k, n]) => `${k} x${n}`).join(', '),
  );
  const warn = new Map<string, number>();
  for (const w of r.warnings) {
    const key = w.message.replace(/\d+/g, '#');
    warn.set(key, (warn.get(key) ?? 0) + 1);
  }
  console.log('warnings:', warn.size === 0 ? 'none' : '');
  for (const [m, n] of warn) console.log(`  x${n}: ${m}`);
} catch (e) {
  console.log('PARSE FAILED:', e instanceof Error ? e.message : String(e));
}
