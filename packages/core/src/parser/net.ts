/**
 * Per-hand results. Site files report each player's total `bet` and `win`. A bet that nobody
 * matched is handed back, so a player only really risks min(bet, largest opponent bet):
 *
 *   net = win - min(bet, largest opponent bet)
 *
 * `win` is already net of rake. Session totals are the sum of hand nets; they must not be
 * derived from chips-in/chips-out because auto top-ups between hands change those.
 */

export interface NetInput {
  readonly name: string;
  /** Total the player put in the pot during the hand (integer units). */
  readonly bet: number;
  /** Amount collected from the pot (integer units, after rake). */
  readonly win: number;
}

export function computeNets(players: readonly NetInput[]): Map<string, number> {
  const nets = new Map<string, number>();
  for (const player of players) {
    let largestOpponentBet = 0;
    for (const other of players) {
      if (other !== player && other.bet > largestOpponentBet) largestOpponentBet = other.bet;
    }
    // With no opponent bet at all (everyone else sat out) nothing was at risk beyond the bet.
    const atRisk = players.length > 1 ? Math.min(player.bet, largestOpponentBet) : player.bet;
    nets.set(player.name, player.win - atRisk);
  }
  return nets;
}

/** Sum of nets; for a whole table this equals minus the rake. */
export function sumNets(nets: ReadonlyMap<string, number>): number {
  let total = 0;
  for (const v of nets.values()) total += v;
  return total;
}
