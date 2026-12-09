import { describe, expect, it } from 'vitest';
import { AdapterRegistry, type FormatAdapter } from './adapter';
import type { ParseResult } from '../model/types';

function emptyResult(): ParseResult {
  return { sessions: [], hands: [], warnings: [] };
}

/** A test-only second site format: files that start with "DUMMY". */
const dummyAdapter: FormatAdapter = {
  site: 'dummy',
  detect: (_name, head) => head.startsWith('DUMMY'),
  parse: () => emptyResult(),
};

const otherAdapter: FormatAdapter = {
  site: 'other',
  detect: (name) => name.endsWith('.other'),
  parse: () => emptyResult(),
};

describe('G1: format adapter registry', () => {
  it('picks the adapter whose detect() matches the file', () => {
    const reg = new AdapterRegistry([dummyAdapter, otherAdapter]);
    expect(reg.find('a.txt', 'DUMMY hand 1')?.site).toBe('dummy');
    expect(reg.find('x.other', 'whatever')?.site).toBe('other');
  });

  it('returns undefined for an unknown format instead of guessing', () => {
    const reg = new AdapterRegistry([dummyAdapter]);
    expect(reg.find('a.txt', '<xml/>')).toBeUndefined();
  });

  it('refuses two adapters with the same site id', () => {
    expect(() => new AdapterRegistry([dummyAdapter, { ...dummyAdapter }])).toThrow(/duplicate/i);
  });

  it('a second format plugs in without changing the first (registering order does not matter)', () => {
    const a = new AdapterRegistry([dummyAdapter, otherAdapter]);
    const b = new AdapterRegistry([otherAdapter, dummyAdapter]);
    expect(a.find('f', 'DUMMY')?.site).toBe(b.find('f', 'DUMMY')?.site);
  });
});

describe('G2: site-prefixed ids', () => {
  it('makes ids unique across sites', async () => {
    const { makeId } = await import('../model/ids');
    expect(makeId('fortuna', '7000001')).toBe('fortuna:7000001');
    expect(makeId('fortuna', '1')).not.toBe(makeId('dummy', '1'));
  });

  it('rejects empty parts', async () => {
    const { makeId } = await import('../model/ids');
    expect(() => makeId('', '1')).toThrow();
    expect(() => makeId('fortuna', '')).toThrow();
  });
});
