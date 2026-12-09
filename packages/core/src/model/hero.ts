import type { Hand } from './types';

/**
 * True when the hero was seated in this hand and dealt known hole cards. Hands where the hero is
 * listed but has no cards (sitting out) or is absent must not count toward the hero's statistics.
 */
export function heroPlayed(hand: Hand, heroName: string): boolean {
  const hero = hand.players.find((p) => p.name === heroName);
  return hero?.cards !== undefined;
}
