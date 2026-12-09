import { cardToString } from '../engine/cards';
import type { Hand } from '../model/types';
import { computeNets, sumNets } from './net';

/**
 * Sanity checks on a parsed hand (test plan 1.4). They never reject a hand; each failed check
 * becomes a short plain-text warning attached to it, so parser bugs and odd files show up in the
 * import report instead of silently skewing statistics.
 */
export function validateHand(hand: Hand): string[] {
  const problems: string[] = [];

  // Chip conservation: all nets plus the rake must be zero (one unit of rounding is allowed).
  // Not applicable after an all-in cashout, where the site pays one player outside the pot.
  const nets = computeNets(
    hand.players.map((p) => ({ name: p.name, bet: p.bet, win: p.win, dead: p.dead ?? 0 })),
  );
  const imbalance = sumNets(nets) + hand.rake;
  const hasCashout = hand.players.some((p) => p.cashout === true);
  if (!hasCashout && Math.abs(imbalance) > 1) {
    problems.push(`Chip conservation: nets plus rake are off by ${imbalance} units`);
  }

  // At most one button (zero means a dead button, which is legal).
  const buttons = hand.players.filter((p) => p.position === 'BTN');
  if (buttons.length > 1) problems.push(`${buttons.length} players are marked as the button`);

  // Blinds must come from the right seats. Heads-up, the button posts the small blind.
  const positionOf = new Map(hand.players.map((p) => [p.name, p.position]));
  const headsUp = hand.players.length === 2;
  const sbPoster = hand.actions.find((a) => a.type === 'postSB');
  const bbPoster = hand.actions.find((a) => a.type === 'postBB');
  const sbPosition = sbPoster ? positionOf.get(sbPoster.player) : undefined;
  const bbPosition = bbPoster ? positionOf.get(bbPoster.player) : undefined;
  if (sbPoster && sbPosition !== undefined && sbPosition !== (headsUp ? 'BTN' : 'SB')) {
    problems.push('The small blind was posted from a seat that is not the small blind');
  }
  if (bbPoster && bbPosition !== undefined && bbPosition !== 'BB') {
    problems.push('The big blind was posted from a seat that is not the big blind');
  }

  // No card twice among the board and every known hole card.
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  const all = [
    ...hand.board,
    ...hand.players
      .flatMap((p) => [...(p.cards ?? []), ...(p.knownCards ?? [])])
      .filter((c) => c !== undefined),
  ];
  for (const card of all) {
    const text = cardToString(card);
    if (seen.has(text)) duplicates.add(text);
    seen.add(text);
  }
  if (duplicates.size > 0) problems.push(`Duplicate card in hand: ${[...duplicates].join(', ')}`);

  // Board length.
  if (![0, 3, 4, 5].includes(hand.board.length)) {
    problems.push(`Board has ${hand.board.length} cards (expected 0, 3, 4 or 5)`);
  }

  // Nobody puts in more than their starting stack.
  const invested = new Map<string, number>();
  for (const a of hand.actions) invested.set(a.player, (invested.get(a.player) ?? 0) + a.amount);
  for (const p of hand.players) {
    const total = Math.max(p.bet, invested.get(p.name) ?? 0);
    if (p.startStack > 0 && total > p.startStack) {
      problems.push(`A player put in ${total}, more than the starting stack of ${p.startStack}`);
    }
  }

  return problems;
}
