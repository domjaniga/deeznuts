import { describe, expect, it } from 'vitest';
import { parseCard } from '../engine/cards';
import type { Hand } from './types';
import { heroPlayed } from './hero';

const base: Hand = {
  id: 't:1',
  sessionId: 't:s',
  start: '',
  buttonSeat: 1,
  players: [
    {
      name: 'Hero',
      seat: 1,
      startStack: 100,
      bet: 0,
      win: 0,
      rake: 0,
      cards: [parseCard('As'), parseCard('Kd')],
    },
    { name: 'V', seat: 2, startStack: 100, bet: 0, win: 0, rake: 0 },
  ],
  actions: [],
  board: [],
  pot: 0,
  rake: 0,
  warnings: [],
};

describe('heroPlayed', () => {
  it('is true when the hero is seated and was dealt known cards', () => {
    expect(heroPlayed(base, 'Hero')).toBe(true);
  });

  it('is false for a seated hero with no cards (sitting out)', () => {
    const noCards = { name: 'Hero', seat: 1, startStack: 100, bet: 0, win: 0, rake: 0 };
    const sittingOut: Hand = { ...base, players: [noCards, base.players[1]!] };
    expect(heroPlayed(sittingOut, 'Hero')).toBe(false);
  });

  it('is false when the hero is not in the hand or the name is unknown', () => {
    expect(heroPlayed(base, 'Nobody')).toBe(false);
  });
});
