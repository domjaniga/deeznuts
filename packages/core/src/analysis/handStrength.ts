import type { Card } from '../engine/cards';
import { evaluate, straightHigh } from '../engine/evaluator';

export type MadeHand =
  | 'none'
  | 'weak pair'
  | 'second pair'
  | 'top pair'
  | 'underpair'
  | 'overpair'
  | 'two pair'
  | 'trips'
  | 'set'
  | 'straight'
  | 'flush'
  | 'full house'
  | 'quads'
  | 'straight flush';

export interface Strength {
  made: MadeHand;
  /** For a top pair: how good the other hole card is. */
  kicker?: 'top' | 'good' | 'weak';
  draws: {
    flush?: 'draw' | 'backdoor';
    nutFlush: boolean;
    straight?: 'oesd' | 'gutshot';
  };
  /** Cards that complete a flush or a straight, each counted once. */
  outs: number;
  /** A flush draw or a straight draw (backdoors do not count). */
  hasRealDraw: boolean;
}

const BY_CATEGORY: Record<number, MadeHand> = {
  4: 'straight',
  5: 'flush',
  6: 'full house',
  7: 'quads',
  8: 'straight flush',
};

const rankCounts = (cs: readonly Card[]): number[] => {
  const n = new Array<number>(13).fill(0);
  for (const c of cs) n[c.rank]!++;
  return n;
};

function madeHand(
  hole: [Card, Card],
  board: readonly Card[],
): { made: MadeHand; kicker?: 'top' | 'good' | 'weak' } {
  if (board.length === 0) return { made: 'none' };
  const all = evaluate([...hole, ...board]);
  if (all.category >= 4 && all.score > evaluate(board).score)
    return { made: BY_CATEGORY[all.category] as MadeHand };
  const bc = rankCounts(board);
  const [a, b] = hole;
  const boardRanks = [...new Set(board.map((c) => c.rank))].sort((x, y) => y - x);
  const boardPaired = boardRanks.some((r) => (bc[r] as number) >= 2);
  if (a.rank === b.rank) {
    if ((bc[a.rank] as number) >= 1) return { made: 'set' };
    if (boardPaired) return { made: 'two pair' };
    return { made: a.rank > (boardRanks[0] as number) ? 'overpair' : 'underpair' };
  }
  const matched = [...new Set([a.rank, b.rank].filter((r) => (bc[r] as number) > 0))];
  if (matched.length === 2) return { made: 'two pair' };
  if (matched.length === 0) return { made: 'none' };
  const r = matched[0] as number;
  if ((bc[r] as number) >= 2) return { made: 'trips' };
  if (boardPaired) return { made: 'two pair' };
  const index = boardRanks.indexOf(r);
  if (index > 0) return { made: index === 1 ? 'second pair' : 'weak pair' };
  const kickerRank = a.rank === r ? b.rank : a.rank;
  const best = r === 12 ? 11 : 12;
  return {
    made: 'top pair',
    kicker: kickerRank === best ? 'top' : kickerRank >= 8 ? 'good' : 'weak',
  };
}

/** Hero's made hand, draws and outs on a flop, turn or river. Preflop gives "none". */
export function classifyHand(hole: [Card, Card], board: readonly Card[]): Strength {
  const { made, kicker } = madeHand(hole, board);
  const result: Strength = { made, draws: { nutFlush: false }, outs: 0, hasRealDraw: false };
  if (kicker) result.kicker = kicker;
  if (board.length < 3 || board.length > 4 || BY_CATEGORY_MADE.has(made)) return finish(result);

  const held = new Set([...hole, ...board].map((c) => c.suit * 13 + c.rank));
  const boardMask = board.reduce((m, c) => m | (1 << c.rank), 0);
  const allMask = [...hole].reduce((m, c) => m | (1 << c.rank), boardMask);
  const suitCards = (suit: number): Card[] => [...hole, ...board].filter((c) => c.suit === suit);

  const outCards = new Set<number>();
  const straightRanks = new Set<number>();
  for (let id = 0; id < 52; id++) {
    if (held.has(id)) continue;
    const rank = id % 13;
    const suit = Math.floor(id / 13);
    const flush =
      suitCards(suit).length + 1 >= 5 &&
      hole.some((c) => c.suit === suit) &&
      board.filter((c) => c.suit === suit).length < 5;
    const straight =
      straightHigh(allMask | (1 << rank)) >= 0 && straightHigh(boardMask | (1 << rank)) < 0;
    if (flush || straight) outCards.add(id);
    if (straight) straightRanks.add(rank);
  }
  result.outs = outCards.size;
  if (straightRanks.size > 0) result.draws.straight = straightRanks.size >= 2 ? 'oesd' : 'gutshot';

  for (let suit = 0; suit < 4; suit++) {
    const mine = suitCards(suit);
    if (!hole.some((c) => c.suit === suit)) continue;
    if (mine.length === 4) {
      result.draws.flush = 'draw';
      const boardRanksOfSuit = new Set(board.filter((c) => c.suit === suit).map((c) => c.rank));
      let nut = 12;
      while (boardRanksOfSuit.has(nut)) nut--;
      result.draws.nutFlush = hole.some((c) => c.suit === suit && c.rank === nut);
    } else if (mine.length === 3 && board.length === 3) result.draws.flush = 'backdoor';
  }
  return finish(result);
}

const BY_CATEGORY_MADE = new Set<MadeHand>([
  'straight',
  'flush',
  'full house',
  'quads',
  'straight flush',
]);

function finish(s: Strength): Strength {
  s.hasRealDraw =
    s.draws.flush === 'draw' || s.draws.straight === 'oesd' || s.draws.straight === 'gutshot';
  return s;
}
