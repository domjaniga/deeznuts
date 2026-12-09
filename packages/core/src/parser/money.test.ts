import { describe, expect, it } from 'vitest';
import { formatMoney, parseChips, parseMoney, toBB } from './money';

describe('P8: currency text', () => {
  it('parses a normal euro amount', () => {
    expect(parseMoney('€0.25')).toBe(25);
  });

  it('parses the mis-decoded euro sign (UTF-8 read as Latin-1) the same way', () => {
    expect(parseMoney('\u00e2\u201a\u00ac0.25')).toBe(25);
    expect(parseMoney('\u00e2\u201a\u00ac10')).toBe(1000);
  });

  it.each([
    ['€0', 0],
    ['€2', 200],
    ['€0.01', 1],
    ['€0.10', 10],
    ['€1.5', 150],
    ['€11.69', 1169],
    ['0.02', 2],
    ['  €0.05 ', 5],
  ])('parses %j to %i cents', (text, cents) => {
    expect(parseMoney(text)).toBe(cents);
  });

  it('handles other currency symbols and a negative sign', () => {
    expect(parseMoney('$0.25')).toBe(25);
    expect(parseMoney('-€0.50')).toBe(-50);
  });

  it('rounds sub-cent precision to the nearest cent', () => {
    expect(parseMoney('€0.125')).toBe(13);
    expect(parseMoney('€0.124')).toBe(12);
  });

  it.each(['', '€', 'abc', '€.', '1.2.3'])('rejects non-money text %j', (bad) => {
    expect(() => parseMoney(bad)).toThrow(/invalid money/i);
  });
});

describe('P13: money is integer cents', () => {
  it('€0.25 + €0.50 = 75 cents', () => {
    expect(parseMoney('€0.25') + parseMoney('€0.50')).toBe(75);
  });

  it('has no float drift when summing 1,000 hands of €0.10', () => {
    let total = 0;
    for (let i = 0; i < 1000; i++) total += parseMoney('€0.10');
    expect(total).toBe(100_00);
  });

  it('always returns integers', () => {
    for (const t of ['€0.07', '€0.29', '€1.15', '€4.35', '€0.57']) {
      expect(Number.isInteger(parseMoney(t))).toBe(true);
    }
  });
});

describe('formatMoney and toBB', () => {
  it('formats cents with a currency symbol', () => {
    expect(formatMoney(25)).toBe('€0.25');
    expect(formatMoney(1169)).toBe('€11.69');
    expect(formatMoney(0)).toBe('€0.00');
    expect(formatMoney(-50)).toBe('-€0.50');
    expect(formatMoney(5, '$')).toBe('$0.05');
  });

  it('round-trips parse(format(x))', () => {
    for (const c of [0, 1, 9, 10, 99, 100, 101, 123456, -7, -1000]) {
      expect(parseMoney(formatMoney(c))).toBe(c);
    }
  });

  it('converts to big blinds using that stake’s big blind (N6)', () => {
    expect(toBB(20, 2)).toBe(10); // NL2
    expect(toBB(20, 4)).toBe(5); // NL4
    expect(toBB(-50, 10)).toBe(-5); // NL10
  });

  it('rejects a non-positive big blind', () => {
    expect(() => toBB(10, 0)).toThrow();
    expect(() => toBB(10, -2)).toThrow();
  });
});

describe('parseChips (tournament amounts)', () => {
  it('parses plain chip counts as whole units, never multiplied by 100', () => {
    expect(parseChips('1500')).toBe(1500);
    expect(parseChips('10,000')).toBe(10000);
    expect(parseChips('0')).toBe(0);
    expect(parseChips(' 250 ')).toBe(250);
  });

  it.each(['', 'abc', '-'])('rejects non-numeric text %j', (bad) => {
    expect(() => parseChips(bad)).toThrow(/invalid chips/i);
  });
});
