import { describe, expect, it } from 'vitest';
import { generateSession } from '../../tests/generator/generator';
import { fortunaAdapter } from '../parser/formats/fortuna';
import { stateAt, toCallAt } from '../replay/state';
import { mulberry32 } from '../study/random';
import { spotFromHand, spotFromJson, spotToJson, validateSpot, type Spot } from './spot';
import { cardToString, parseCard } from './cards';

const hands = [3, 4, 5].flatMap((seed) => {
  const g = generateSession(seed, { hands: 40 });
  return fortunaAdapter
    .parse(g.xml, { heroNames: [g.hero] })
    .hands.filter((h) => h.players.some((p) => p.name === g.hero && p.cards))
    .map((h) => ({ hand: h, hero: g.hero }));
});

describe('G10: a spot from any hand at any step', () => {
  it('is valid and equals the replayer state at that step', () => {
    const rng = mulberry32(11);
    let checked = 0;
    for (const { hand, hero } of hands) {
      const step = Math.floor(rng() * hand.actions.length);
      const spot = spotFromHand(hand, step, hero, 'random');
      if (!spot) continue; // nobody left to play against at this step
      checked++;
      const s = stateAt(hand, step, hero);
      expect(validateSpot(spot)).toEqual([]);
      expect(spot.pot).toBe(s.pot);
      expect(spot.board.map(cardToString)).toEqual(s.board.map(cardToString));
      expect(spot.toCall).toBe(toCallAt(hand, step, hero));
      expect(spot.heroStack).toBe(s.players.find((p) => p.isHero)!.stack);
      expect(spot.villainStack).toBe(s.players.find((p) => p.name === spot.villainName)!.stack);
    }
    expect(checked).toBeGreaterThan(30);
  });
});

const base: Spot = {
  version: 1,
  heroCards: [parseCard('Ah'), parseCard('Kd')],
  board: ['7c', '2d', 'Js'].map(parseCard),
  pot: 600,
  toCall: 200,
  heroStack: 5000,
  villainStack: 4000,
  bigBlind: 100,
  villainRange: 'QQ+, AKs',
};

describe('G11: validation and JSON', () => {
  it('accepts a good spot', () => expect(validateSpot(base)).toEqual([]));
  it('rejects duplicate cards, negative stacks and an emptied range with a message', () => {
    expect(validateSpot({ ...base, board: [parseCard('Ah'), ...base.board] }).join()).toMatch(
      /more than once/,
    );
    expect(validateSpot({ ...base, heroStack: -1 }).join()).toMatch(/stack/);
    expect(validateSpot({ ...base, villainRange: 'AhKd' }).join()).toMatch(/range.*empty/i);
    expect(validateSpot({ ...base, villainRange: '' }).join()).toMatch(/range.*empty/i);
    expect(validateSpot({ ...base, board: base.board.slice(0, 2) }).join()).toMatch(/board/);
  });
  it('export then import gives an identical spot, and bad JSON is rejected with a message', () => {
    expect(spotFromJson(spotToJson(base))).toEqual({ ok: true, spot: base });
    const bad = spotFromJson('{"version":1}');
    expect(bad.ok).toBe(false);
    expect(spotFromJson('nope').ok).toBe(false);
    const dup = JSON.parse(spotToJson(base));
    dup.board = ['Ah', '2d', 'Js'];
    expect(spotFromJson(JSON.stringify(dup))).toMatchObject({ ok: false });
  });
});
