/**
 * Per-hand results. Site files report each player's total `bet` and `win`. A bet that nobody
 * matched is handed back, so a player only really risks what was matched:
 *
 *   net = win - (dead + min(bet - dead, largest opponent live bet))
 *
 * where `dead` is dead money (e.g. the dead small blind a joining player posts together with
 * the big blind), which is part of the pot and never returned. `win` is already net of rake.
 * Session totals are the sum of hand nets; they must not be derived from chips-in/chips-out
 * because auto top-ups between hands change those.
 *
 * For an all-in cashout the site pays the cashing-out player, so the site is a counterparty and
 * the nets of a table no longer sum to minus the rake; each player's own net is still win minus
 * what they matched.
 */

export interface NetInput {
  readonly name: string;
  /** Total the player put in the pot during the hand (integer units), dead money included. */
  readonly bet: number;
  /** Amount collected from the pot (integer units, after rake). */
  readonly win: number;
  /** Dead money included in `bet`. Default 0. */
  readonly dead?: number;
}

export function computeNets(players: readonly NetInput[]): Map<string, number> {
  const live = (p: NetInput): number => p.bet - (p.dead ?? 0);
  const nets = new Map<string, number>();
  for (const player of players) {
    let largestOpponentLive = 0;
    for (const other of players) {
      if (other !== player && live(other) > largestOpponentLive) largestOpponentLive = live(other);
    }
    // With no opponent bet at all (everyone else sat out) nothing was at risk beyond the bet.
    const matched =
      players.length > 1
        ? (player.dead ?? 0) + Math.min(live(player), largestOpponentLive)
        : player.bet;
    nets.set(player.name, player.win - matched);
  }
  return nets;
}

/** Sum of nets; for a whole table without cashouts this equals minus the rake. */
export function sumNets(nets: ReadonlyMap<string, number>): number {
  let total = 0;
  for (const v of nets.values()) total += v;
  return total;
}
