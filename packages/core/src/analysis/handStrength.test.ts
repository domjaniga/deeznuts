import { describe, expect, it } from 'vitest';
import { parseCard, type Card } from '../engine/cards';
import { classifyHand } from './handStrength';

const cards = (t: string): Card[] => t.split(' ').map(parseCard);
const hs = (hole: string, board: string) => classifyHand(cards(hole) as [Card, Card], cards(board));

describe('H1: no real draw', () => {
  it('AQo on Jh 3c 6h has nothing but a backdoor flush draw', () => {
    const s = hs('Ah Qc', 'Jh 3c 6h');
    expect(s.made).toBe('none');
    expect(s.draws.flush).toBe('backdoor');
    expect(s.draws.straight).toBeUndefined();
    expect(s.outs).toBe(0);
    expect(s.hasRealDraw).toBe(false);
  });
});

describe('H2: straight draws', () => {
  it('T9 on K-J-2 is a gutshot with 4 outs', () => {
    const s = hs('Td 9d', 'Kc Jh 2s');
    expect(s.draws.straight).toBe('gutshot');
    expect(s.outs).toBe(4);
  });
  it('T9 on Q-J-3 and on J-8-2 are open-ended with 8 outs', () => {
    for (const board of ['Qc Jh 3s', 'Jc 8h 2s']) {
      const s = hs('Td 9d', board);
      expect(s.draws.straight, board).toBe('oesd');
      expect(s.outs, board).toBe(8);
    }
  });
});

describe('H3: flush draws', () => {
  it('Ah 5h on Kh 7h 2c is the nut flush draw with 9 outs', () => {
    const s = hs('Ah 5h', 'Kh 7h 2c');
    expect(s.draws.flush).toBe('draw');
    expect(s.draws.nutFlush).toBe(true);
    expect(s.outs).toBe(9);
    expect(hs('Qh 5h', 'Kh 7h 2c').draws.nutFlush).toBe(false);
  });
});

describe('H4: made hands', () => {
  it('22 on Ts Td 2s is a full house', () => {
    expect(hs('2c 2d', 'Ts Td 2s').made).toBe('full house');
  });
  it('H6: 99 on Q-9-T is a set', () => {
    expect(hs('9c 9d', 'Qs 9h Td').made).toBe('set');
  });
  it('straights, flushes, quads and board-only hands', () => {
    expect(hs('Jc 9d', 'Qs Th 8d').made).toBe('straight');
    expect(hs('Ah 2h', 'Kh 7h 9h').made).toBe('flush');
    expect(hs('7c 7d', '7s 7h 2d').made).toBe('quads');
    expect(hs('Ac 3d', 'Ks Kh 2d').made).toBe('none'); // the pair is on the board
    expect(hs('Ac 3d', 'Ks Kh 3h').made).toBe('two pair');
    expect(hs('Ac Ad', 'Ks Kh 3h').made).toBe('two pair');
    expect(hs('Kc 3d', 'Ks Kh 2h').made).toBe('trips');
  });
});

describe('H5: pairs', () => {
  it('AK on A-7-2 is top pair with the top kicker', () => {
    const s = hs('Ac Kd', 'As 7h 2d');
    expect(s.made).toBe('top pair');
    expect(s.kicker).toBe('top');
  });
  it('a weak kicker is labelled weak', () => {
    expect(hs('Ac 4d', 'As 7h 2d').kicker).toBe('weak');
  });
  it('KJ on A-K-5 is second pair', () => {
    expect(hs('Kc Jd', 'As Kh 5d').made).toBe('second pair');
  });
  it('77 on Q-T-5 is an underpair; AA on that board is an overpair', () => {
    expect(hs('7c 7d', 'Qs Th 5d').made).toBe('underpair');
    expect(hs('Ac Ad', 'Qs Th 5d').made).toBe('overpair');
  });
  it('bottom pair is a weak pair', () => {
    expect(hs('5c Kd', 'As Qh 5d').made).toBe('weak pair');
  });
});

describe('H7: outs are not double counted', () => {
  it('flush draw plus open-ended straight draw is 15 outs, not 17', () => {
    const s = hs('9h 8h', 'Th 7h 2c');
    expect(s.draws.flush).toBe('draw');
    expect(s.draws.straight).toBe('oesd');
    expect(s.outs).toBe(15);
  });
  it('a made straight or flush has no draw outs, and the river has none either', () => {
    expect(hs('Jc 9d', 'Qs Th 8d').outs).toBe(0);
    expect(hs('Ah 5h', 'Kh 7h 2c 9d 3s').outs).toBe(0);
  });
  it('a turn draw counts from four board cards', () => {
    expect(hs('Ah 5h', 'Kh 7h 2c 9d').outs).toBe(9);
  });
});
