import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fortunaAdapter } from '../../src/parser/formats/fortuna';
import {
  cumulativeBB,
  filterHands,
  sortHands,
  summariseSession,
  timeOfDay,
} from '../../src/analysis/sessionStats';

const dir = join(__dirname, '..', 'fixtures', 'anonymised');
const golden = JSON.parse(readFileSync(join(__dirname, 'fixtures.json'), 'utf8')) as Record<
  string,
  { stakesBB: number; hands: number; heroDealt: number; heroNet: number }
>;

const load = (file: string) => {
  const r = fortunaAdapter.parse(readFileSync(join(dir, file), 'utf8'), { heroNames: ['Hero'] });
  return { session: r.sessions[0]!, hands: r.hands };
};

describe('I13: session numbers match the golden totals', () => {
  for (const [file, want] of Object.entries(golden).filter(([k]) => k.endsWith('.xml'))) {
    it(`${file}: summary, cumulative graph end and hour buckets agree`, () => {
      const { session, hands } = load(file);
      const s = summariseSession(session, hands);
      expect(s.handsDealt).toBe(want.heroDealt);
      expect(s.handsTotal).toBe(want.hands);
      expect(s.netUnits).toBe(want.heroNet);
      expect(s.netBB).toBeCloseTo(want.heroNet / want.stakesBB, 6);
      const curve = cumulativeBB(hands, session.heroName);
      expect(curve).toHaveLength(want.heroDealt);
      if (curve.length > 0) expect(curve[curve.length - 1]!.bb).toBeCloseTo(s.netBB, 6);
      const hours = timeOfDay(hands, session.heroName);
      expect(hours.reduce((n, h) => n + h.hands, 0)).toBe(want.heroDealt);
      expect(hours.reduce((n, h) => n + h.netBB, 0)).toBeCloseTo(s.netBB, 6);
    });
  }
});

describe('session summary', () => {
  const { session, hands } = load('fixture-2.xml');

  it('bb/100 is net bb per hundred hands dealt', () => {
    const s = summariseSession(session, hands);
    expect(s.bbPer100).toBeCloseTo((s.netBB / s.handsDealt) * 100, 6);
  });

  it('a session with no hands dealt has zero rates, not NaN', () => {
    const s = summariseSession(session, []);
    expect(s).toMatchObject({ handsDealt: 0, netBB: 0, bbPer100: 0 });
  });

  it('curve points are numbered from 1 in play order', () => {
    const curve = cumulativeBB(hands, session.heroName);
    expect(curve[0]!.index).toBe(1);
    expect(curve.map((p) => p.handId)).toEqual(
      hands
        .filter((h) => h.heroNetBB !== undefined)
        .sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id))
        .map((h) => h.id),
    );
  });
});

describe('hand list', () => {
  const { session, hands } = load('fixture-4.xml');
  const played = hands.filter((h) => h.heroNetBB !== undefined);

  it('sorts by result, biggest win first or biggest loss first', () => {
    const best = sortHands(played, 'net', 'desc');
    expect(best[0]!.heroNetBB).toBe(Math.max(...played.map((h) => h.heroNetBB!)));
    const worst = sortHands(played, 'net', 'asc');
    expect(worst[0]!.heroNetBB).toBe(Math.min(...played.map((h) => h.heroNetBB!)));
  });

  it('sorting does not change the input', () => {
    const copy = [...played];
    sortHands(played, 'net', 'asc');
    expect(played).toEqual(copy);
  });

  it('filters to winners, losers, big pots and hands that saw a flop', () => {
    expect(filterHands(played, { result: 'won' }).every((h) => h.heroNetBB! > 0)).toBe(true);
    expect(filterHands(played, { result: 'lost' }).every((h) => h.heroNetBB! < 0)).toBe(true);
    expect(filterHands(played, { sawFlop: true }).every((h) => h.board.length >= 3)).toBe(true);
    const big = filterHands(played, { minPotBB: 20, bigBlind: session.stakes.bb });
    expect(big.every((h) => h.pot / session.stakes.bb >= 20)).toBe(true);
  });
});
