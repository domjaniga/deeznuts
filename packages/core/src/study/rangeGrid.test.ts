import { describe, expect, it } from 'vitest';
import { allClasses } from './handClass';
import { comboCount, gridFromText, gridToText, paintRect, type Grid } from './rangeGrid';

const full = (): Grid => Object.fromEntries(allClasses().map((c) => [c, 100]));

describe('RG1: painting and counting', () => {
  it('counts AA = 6, AKs = 4, AKo = 12 and the full grid = 1326', () => {
    expect(comboCount({ AA: 100 })).toBe(6);
    expect(comboCount({ AKs: 100 })).toBe(4);
    expect(comboCount({ AKo: 100 })).toBe(12);
    expect(comboCount(full())).toBe(1326);
  });
  it('paints exactly the dragged rectangle, in either direction, and erases with weight 0', () => {
    const g = paintRect({}, 'AKs', 'KQs', 100); // rows A..K, columns K..Q above the diagonal
    expect(Object.keys(g).sort()).toEqual(['AKs', 'AQs', 'KK', 'KQs']);
    expect(Object.keys(paintRect({}, 'KQs', 'AKs', 100)).sort()).toEqual(Object.keys(g).sort());
    expect(Object.keys(paintRect({ AA: 100, KK: 100 }, 'AA', 'KK', 0))).toEqual([]);
  });
  it('a 2x2 corner is AA, AKs, AKo, KK', () => {
    expect(Object.keys(paintRect({}, 'AA', 'KK', 100)).sort()).toEqual(['AA', 'AKo', 'AKs', 'KK']);
  });
});

describe('RG2: weights', () => {
  it('50% on AKo counts as 6 combos', () => {
    expect(comboCount({ AKo: 50 })).toBe(6);
    expect(comboCount({ AKo: 50, AA: 100 })).toBe(12);
  });
});

describe('RG3: grid and text agree', () => {
  it('QQ+, AKs reads back as the same range', () => {
    const g = gridFromText('QQ+, AKs');
    expect(Object.keys(g).sort()).toEqual(['AA', 'AKs', 'KK', 'QQ']);
    expect(gridFromText(gridToText(g))).toEqual(g);
    expect(gridToText(g)).toBe('QQ+, AKs');
  });
  it('keeps weights, dashes and any/random', () => {
    const g = gridFromText('JJ-88, AKo:50, T9s:25');
    expect(g).toMatchObject({ JJ: 100, TT: 100, '99': 100, '88': 100, AKo: 50, T9s: 25 });
    expect(gridToText(g)).toBe('JJ-88, AKo:50, T9s:25');
    expect(comboCount(gridFromText('random'))).toBe(1326);
    expect(gridToText({})).toBe('');
  });
  it('says what it cannot show', () => {
    expect(() => gridFromText('AhKh')).toThrow(/whole hand/);
    expect(() => gridFromText('AK:200')).toThrow(/0 and 100/);
    expect(() => gridFromText('XYZ')).toThrow();
  });
});
