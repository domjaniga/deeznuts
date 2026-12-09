/**
 * Optional check against your own, private hand histories (never committed).
 *
 *   $env:FELT_REAL_DATA_DIR = 'C:\...\History\Data\Tables'   # folder with the *.xml files
 *   $env:FELT_HERO = 'nick1,nick2'                           # optional, defaults to the file's nickname
 *   pnpm --filter @felt/core exec vitest run tests/local
 *
 * It skips itself when the variable is not set, so it is safe in CI. It asserts that every file
 * parses with no skipped hands and prints per-file totals to compare with another tool.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fortunaAdapter } from '../../src/parser/formats/fortuna';

const dir = process.env['FELT_REAL_DATA_DIR'];
const heroNames = (process.env['FELT_HERO'] ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

describe.skipIf(!dir)('real hand histories (local only)', () => {
  const files = dir
    ? readdirSync(dir)
        .filter((f) => f.toLowerCase().endsWith('.xml'))
        .sort()
    : [];

  it('parses every file without skipped hands or file errors', () => {
    const rows: string[] = [];
    let hands = 0;
    let net = 0;
    const problems: string[] = [];

    for (const file of files) {
      const text = readFileSync(join(dir as string, file), 'utf8');
      try {
        const r = fortunaAdapter.parse(text, { heroNames });
        const s = r.sessions[0];
        const fileNet = r.hands.reduce((sum, h) => sum + (h.heroNet ?? 0), 0);
        hands += r.hands.length;
        net += fileNet;
        for (const w of r.warnings) {
          if (
            /skipped|unknown action|unreadable|chip conservation|button|small blind|big blind|duplicate card|board has|starting stack/i.test(
              w.message,
            )
          ) {
            problems.push(`${file}: ${w.message}`);
          }
        }
        rows.push(
          `${file}\t${s?.type}\t${s?.stakes.bb}\t${s?.table}\t${r.hands.length}\t${fileNet}\t${r.warnings.length}`,
        );
      } catch (e) {
        problems.push(`${file}: ${(e as Error).message}`);
      }
    }

    console.warn(`file\ttype\tbb\ttable\thands\theroNet\twarnings\n${rows.join('\n')}`);
    console.warn(`TOTAL files=${files.length} hands=${hands} heroNet=${net}`);
    expect(problems).toEqual([]);
  });
});
