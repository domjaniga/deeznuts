import { describe, expect, it } from 'vitest';
import {
  AF_BAND,
  bandStatus,
  HEALTHY_BANDS,
  MIN_OPPORTUNITIES,
  STAT_INFO,
  afStatus,
} from './statBands';

describe('healthy bands (ST3)', () => {
  it('a value inside the band is inside, outside is low or high', () => {
    const b = HEALTHY_BANDS.vpip;
    const opp = MIN_OPPORTUNITIES;
    expect(bandStatus('vpip', { opp, did: Math.round((opp * (b.min + b.max)) / 200) })).toBe(
      'inside',
    );
    expect(bandStatus('vpip', { opp, did: 0 })).toBe('low');
    expect(bandStatus('vpip', { opp, did: opp })).toBe('high');
  });
  it('too few opportunities gives no verdict instead of a scary colour', () => {
    expect(bandStatus('vpip', { opp: MIN_OPPORTUNITIES - 1, did: 0 })).toBe('few');
    expect(bandStatus('vpip', { opp: 0, did: 0 })).toBe('few');
  });
  it('has a band and plain-language help for every stat', () => {
    for (const id of Object.keys(STAT_INFO) as (keyof typeof STAT_INFO)[]) {
      expect(HEALTHY_BANDS[id].min).toBeLessThan(HEALTHY_BANDS[id].max);
      expect(STAT_INFO[id].label.length).toBeGreaterThan(0);
      expect(STAT_INFO[id].help.length).toBeGreaterThan(20);
    }
  });
  it('rates the aggression factor against its own band', () => {
    expect(afStatus((AF_BAND.min + AF_BAND.max) / 2, 100)).toBe('inside');
    expect(afStatus(0.5, 100)).toBe('low');
    expect(afStatus(9, 100)).toBe('high');
    expect(afStatus(undefined, 100)).toBe('few');
    expect(afStatus(2, 3)).toBe('few');
  });
});
