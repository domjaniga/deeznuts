/**
 * P16: hand-by-hand diff against the earlier PowerShell parser's hand logs (local only).
 *
 *   $env:FELT_REAL_DATA_DIR = '...\History\Data\Tables'     # *.xml
 *   $env:FELT_HAND_LOGS_DIR = '...\logs'                    # hand_log*.txt from the PowerShell parser
 *   $env:FELT_HERO = 'nick'
 *
 * Skipped unless all three are set. Stacks lines are ignored (they contain private names).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fortunaAdapter } from '../../src/parser/formats/fortuna';
import { formatHandText } from '../../src/report/handText';

const dataDir = process.env['FELT_REAL_DATA_DIR'];
const logDir = process.env['FELT_HAND_LOGS_DIR'];
const hero = process.env['FELT_HERO'];

/** hand id -> lines (without the stacks line) */
function readLogs(dir: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const f of readdirSync(dir).filter((x) => /^hand_log.*\.txt$/.test(x))) {
    let current: string[] | undefined;
    for (const raw of readFileSync(join(dir, f), 'utf8').split(/\r?\n/)) {
      const m = /^=== Hand (\d+) /.exec(raw);
      if (m) {
        current = [];
        out.set(m[1] as string, current);
      }
      if (
        current &&
        raw.trim() !== '' &&
        !raw.startsWith('   Stacks:') &&
        !raw.startsWith('Hands dealt to hero') &&
        !raw.startsWith('#')
      ) {
        current.push(raw);
      }
    }
  }
  return out;
}

describe.skipIf(!dataDir || !logDir || !hero)('P16: diff against the PowerShell hand logs', () => {
  it('every logged hand has identical header, action lines, shown cards and winners', () => {
    const logs = readLogs(logDir as string);
    const mine = new Map<string, string[]>();
    for (const f of readdirSync(dataDir as string).filter((x) => x.endsWith('.xml'))) {
      const r = fortunaAdapter.parse(readFileSync(join(dataDir as string, f), 'utf8'), {
        heroNames: [hero as string],
      });
      for (const h of r.hands) {
        const lines = formatHandText(h, hero as string, r.sessions[0]!).filter(
          (l) => !l.startsWith('   Stacks:'),
        );
        if (lines.length > 0) mine.set(h.id.slice(h.id.indexOf(':') + 1), lines);
      }
    }
    const diffs: string[] = [];
    let missing = 0;
    for (const [id, want] of logs) {
      const got = mine.get(id);
      if (!got) {
        missing++;
        continue;
      }
      for (let i = 0; i < Math.max(want.length, got.length); i++) {
        if (want[i] !== got[i]) {
          diffs.push(`hand ${id} line ${i}\n   log: ${want[i]}\n   new: ${got[i]}`);
          break;
        }
      }
    }
    console.warn(
      `logged hands=${logs.size} mine=${mine.size} missingInMine=${missing} differing=${diffs.length}`,
    );
    console.warn(diffs.slice(0, 12).join('\n'));
    expect(missing).toBe(0);
    expect(diffs).toEqual([]);
  });
});
