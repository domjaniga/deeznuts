import type { Position } from '../model/types';

/**
 * Position names by number of players, listed from the first player after the big blind
 * through the big blind (plan test G3). Site independent.
 */
export const POSITION_TABLE: Readonly<Record<number, readonly Position[]>> = {
  2: ['BTN', 'BB'], // heads-up: the button is also the small blind
  3: ['BTN', 'SB', 'BB'],
  4: ['CO', 'BTN', 'SB', 'BB'],
  5: ['HJ', 'CO', 'BTN', 'SB', 'BB'],
  6: ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'],
  7: ['UTG', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'],
  8: ['UTG', 'UTG+1', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'],
  9: ['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'],
  10: ['UTG', 'UTG+1', 'UTG+2', 'MP', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'],
};

export interface PositionOptions {
  /** False when nobody posted the small blind (its seat was empty). Default true. */
  readonly smallBlindPosted?: boolean;
}

/**
 * Map each occupied seat to its position.
 *
 * Players are walked clockwise from the button. An empty button seat (dead button) or an
 * unposted small blind counts as an empty slot, so the names come from the table size that
 * includes that slot and the remaining players keep the correct relative positions.
 *
 * @param seats occupied seat numbers, any order; seat numbers need not be contiguous
 * @param buttonSeat seat that holds the button (may be empty)
 */
export function assignPositions(
  seats: readonly number[],
  buttonSeat: number,
  options: PositionOptions = {},
): Map<number, Position> {
  if (seats.length < 2) throw new Error('Need at least 2 players to assign positions');
  if (new Set(seats).size !== seats.length) throw new Error('Duplicate seat numbers');

  const sorted = [...seats].sort((a, b) => a - b);
  const buttonOccupied = sorted.includes(buttonSeat);

  // Players clockwise starting at the button (if seated) or at the first seat after it.
  const after = sorted.filter((s) => s > buttonSeat);
  const upTo = sorted.filter((s) => s < buttonSeat);
  const clockwise = buttonOccupied ? [buttonSeat, ...after, ...upTo] : [...after, ...upTo];

  // Slots: seat number, or null for an empty slot.
  const slots: (number | null)[] = buttonOccupied ? [clockwise[0] as number] : [null];
  const rest = buttonOccupied ? clockwise.slice(1) : clockwise;
  if (options.smallBlindPosted === false && buttonOccupied) slots.push(null);
  slots.push(...rest);

  const m = slots.length;
  const names = POSITION_TABLE[m];
  if (!names) throw new Error(`Too many players/slots for a table: ${m}`);

  const result = new Map<number, Position>();
  slots.forEach((seat, j) => {
    if (seat === null) return;
    // names[] starts after the BB, so the button slot sits at index m - 3 (heads-up: index 0).
    const index = m === 2 ? j : (m - 3 + j) % m;
    result.set(seat, names[index] as Position);
  });
  return result;
}
