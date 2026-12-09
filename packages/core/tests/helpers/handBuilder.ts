import { parseCard, type Card } from '../../src/engine/cards';
import type { Action, ActionType, Hand, Player, Position, Street } from '../../src/model/types';

/** Builds a Hand from a short script, in big blinds (1 bb = 100 units), for rule and context tests. */
export interface Seat {
  name: string;
  position: Position;
  cards?: string;
  stack?: number;
}
export type Step = [Street, string, ActionType, number?];

export const BB = 100;

export function buildHand(seats: Seat[], steps: Step[], board = ''): Hand {
  const committed = new Map<string, number>(); // this street
  const total = new Map<string, number>();
  const actions: Action[] = [];
  let street: Street = 'PRE';
  let highest = 0;
  for (const [s, player, type, bbTo] of steps) {
    if (s !== street) {
      street = s;
      committed.clear();
      highest = 0;
    }
    const prior = committed.get(player) ?? 0;
    let to = prior;
    if (type === 'postSB') to = 0.5 * BB;
    else if (type === 'postBB') to = BB;
    else if (type === 'call') to = highest;
    else if (type === 'bet' || type === 'raise' || type === 'allin') to = (bbTo ?? 0) * BB;
    const amount = type === 'fold' || type === 'check' ? 0 : to - prior;
    committed.set(player, prior + amount);
    total.set(player, (total.get(player) ?? 0) + amount);
    highest = Math.max(highest, prior + amount);
    actions.push({
      street: s,
      player,
      type,
      amount,
      ...(amount > 0 && type !== 'call' ? { toAmount: prior + amount } : {}),
      allIn: type === 'allin',
    });
  }
  const players: Player[] = seats.map((seat, i) => ({
    name: seat.name,
    seat: i + 1,
    position: seat.position,
    startStack: (seat.stack ?? 100) * BB,
    ...(seat.cards ? { cards: seat.cards.split(' ').map(parseCard) as Card[] } : {}),
    bet: total.get(seat.name) ?? 0,
    win: 0,
    rake: 0,
  }));
  const cards = board === '' ? [] : board.split(' ').map(parseCard);
  return {
    id: 'test:1',
    sessionId: 'test:s',
    start: '2026-12-07 12:00:00',
    buttonSeat: 1,
    players,
    actions,
    board: cards,
    pot: [...total.values()].reduce((a, b) => a + b, 0),
    rake: 0,
    warnings: [],
  };
}
