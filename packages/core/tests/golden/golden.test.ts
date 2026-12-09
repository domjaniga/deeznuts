import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fortunaAdapter } from '../../src/parser/formats/fortuna';
import { heroPlayed } from '../../src/model/hero';
import { toBB } from '../../src/parser/money';

const dir = join(__dirname, '..', 'fixtures', 'anonymised');
const golden = JSON.parse(readFileSync(join(__dirname, 'fixtures.json'), 'utf8')) as Record<
  string,
  {
    stakesBB: number;
    hands: number;
    heroDealt: number;
    heroNet: number;
    cashoutHands: number;
    heroWarning?: boolean;
  }
>;

describe('golden totals per anonymised fixture (test plan 1.3)', () => {
  for (const [file, want] of Object.entries(golden).filter(([k]) => k.endsWith('.xml'))) {
    describe(file, () => {
      const result = fortunaAdapter.parse(readFileSync(join(dir, file), 'utf8'), {
        heroNames: ['Hero'],
      });

      it('has the expected number of hands and the file big blind', () => {
        expect(result.hands).toHaveLength(want.hands);
        expect(result.sessions[0]?.stakes.bb).toBe(want.stakesBB);
      });

      it('has the expected hands where the hero was dealt in', () => {
        expect(result.hands.filter((h) => heroPlayed(h, 'Hero'))).toHaveLength(want.heroDealt);
      });

      it('has the expected hero net (sum of hand nets) in cents and bb', () => {
        const net = result.hands.reduce((s, h) => s + (h.heroNet ?? 0), 0);
        expect(net).toBe(want.heroNet);
        const bb = result.hands.reduce((s, h) => s + (h.heroNetBB ?? 0), 0);
        expect(bb).toBeCloseTo(toBB(want.heroNet, want.stakesBB), 6);
      });

      it('has the expected number of all-in cashout hands', () => {
        const cashouts = result.hands.filter((h) => h.players.some((p) => p.cashout)).length;
        expect(cashouts).toBe(want.cashoutHands);
      });

      it('passes every invariant (no warnings except a missing hero)', () => {
        const unexpected = result.warnings.filter((w) => !/hero not found/i.test(w.message));
        expect(unexpected).toEqual([]);
        expect(result.warnings.some((w) => /hero not found/i.test(w.message))).toBe(
          want.heroWarning === true,
        );
      });

      it('is deterministic: parsing twice gives identical output', () => {
        const again = fortunaAdapter.parse(readFileSync(join(dir, file), 'utf8'), {
          heroNames: ['Hero'],
        });
        expect(again).toEqual(result);
      });
    });
  }

  it('contains a dead-blind hand and a partially shown hand somewhere in the fixtures', () => {
    const all = Object.keys(golden)
      .filter((k) => k.endsWith('.xml'))
      .flatMap(
        (f) =>
          fortunaAdapter.parse(readFileSync(join(dir, f), 'utf8'), { heroNames: ['Hero'] }).hands,
      );
    expect(all.some((h) => h.players.some((p) => (p.dead ?? 0) > 0))).toBe(true);
    expect(all.some((h) => h.players.some((p) => p.knownCards !== undefined))).toBe(true);
  });
});
