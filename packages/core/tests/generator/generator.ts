/**
 * Seeded generator of random but legal Fortuna-format hands (plan M1.10).
 *
 * It plays real betting (blinds, folds, calls, bets, raises, shoves, uncalled bets handed back,
 * side pots, split pots, rake) and writes the result as XML. Alongside the XML it keeps the net of
 * every player, computed from its own side-pot accounting, which is independent of the parser's
 * `win - matched` formula, so the two can be compared (property test G5).
 *
 * Not modelled: antes and all-in cashouts (their file encoding is covered by the anonymised
 * fixtures instead). Tournament amounts are written as plain chip counts, which is an assumption
 * about the real tournament format that must be checked against a real tournament file.
 */
import {
  act,
  board,
  gameXml,
  pocket,
  round,
  sessionXml,
  type PlayerSpec,
} from '../helpers/fortunaXml';

export interface Rng {
  next(): number;
  /** Integer in [min, max]. */
  int(min: number, max: number): number;
  chance(p: number): boolean;
  pick<T>(items: readonly T[]): T;
}

/** mulberry32: small, fast and good enough for test data. */
export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    chance: (p) => next() < p,
    pick: (items) => items[Math.floor(next() * items.length)] as never,
  };
}

export interface GeneratedHand {
  /** The `<game>` element. */
  xml: string;
  /** Known net per player (integer units). */
  nets: Map<string, number>;
  /** `bet` and `win` attributes as written. */
  bets: Map<string, number>;
  wins: Map<string, number>;
  rake: number;
  /** Hole cards the file shows, as `Ah` style strings; hidden players are absent. */
  holeCards: Map<string, string[]>;
  /** Board as `Ah` style strings. */
  board: string[];
  showdown: boolean;
  /** Number of pots (main + side). */
  sidePots: number;
  /** Amount handed back because nobody matched it. */
  uncalled: number;
  splitPot: boolean;
}

export interface GeneratedSession {
  seed: number;
  xml: string;
  hero: string;
  players: string[];
  unit: 'cents' | 'chips';
  bigBlind: number;
  hands: GeneratedHand[];
}

const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'] as const;
const SUITS = ['s', 'h', 'd', 'c'] as const;

interface DeckCard {
  /** `Ah` style, as the parser prints cards. */
  text: string;
  /** Fortuna notation: suit letter first, ten as 10. */
  site: string;
}

function makeDeck(): DeckCard[] {
  const deck: DeckCard[] = [];
  for (const r of RANKS) {
    for (const s of SUITS) {
      deck.push({ text: `${r}${s}`, site: `${s.toUpperCase()}${r === 'T' ? '10' : r}` });
    }
  }
  return deck;
}

function shuffle<T>(rng: Rng, items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [items[i], items[j]] = [items[j] as T, items[i] as T];
  }
  return items;
}

interface Seat {
  name: string;
  seat: number;
  stack0: number;
  stack: number;
  total: number;
  street: number;
  folded: boolean;
  allIn: boolean;
  cards: DeckCard[];
}

interface Table {
  players: Seat[];
  dealerIdx: number;
  sb: number;
  bb: number;
  format(units: number): string;
}

const ACTION = { fold: 0, sb: 1, bb: 2, call: 3, check: 4, bet: 5, allIn: 7, raise: 23 } as const;

function simulateHand(rng: Rng, table: Table, code: string, start: string): GeneratedHand {
  const { players, dealerIdx, sb, bb } = table;
  const n = players.length;
  const at = (i: number): Seat => players[((i % n) + n) % n] as Seat;
  const sbIdx = n === 2 ? dealerIdx : dealerIdx + 1;
  const bbIdx = n === 2 ? dealerIdx + 1 : dealerIdx + 2;

  const deck = shuffle(rng, makeDeck());
  for (const p of players) p.cards = [deck.pop() as DeckCard, deck.pop() as DeckCard];
  const boardCards: DeckCard[] = [];

  const rounds: string[] = [];
  let no = 1;
  const money = (u: number): string => table.format(u);
  const put = (p: Seat, amount: number): number => {
    const amt = Math.min(amount, p.stack);
    p.stack -= amt;
    p.total += amt;
    p.street += amt;
    if (p.stack === 0) p.allIn = true;
    return amt;
  };
  const live = (): Seat[] => players.filter((p) => !p.folded);

  // Round 0: blinds.
  const sbSeat = at(sbIdx);
  const bbSeat = at(bbIdx);
  rounds.push(
    round(
      0,
      act(no++, sbSeat.name, money(put(sbSeat, sb)), ACTION.sb),
      act(no++, bbSeat.name, money(put(bbSeat, bb)), ACTION.bb),
    ),
  );

  /** Plays one betting round; returns its action elements. */
  const betRound = (order: Seat[], opening: number): string[] => {
    const out: string[] = [];
    let maxBet = opening;
    let minRaise = bb;
    const pending = new Set(order.filter((p) => !p.folded && !p.allIn));
    let i = 0;
    while (pending.size > 0 && live().length > 1) {
      const p = order[i % order.length] as Seat;
      i++;
      if (!pending.has(p)) continue;
      pending.delete(p);
      const toCall = maxBet - p.street;
      const canAct = players.filter((x) => !x.folded && !x.allIn).length;
      if (canAct === 1 && toCall === 0) continue; // nobody left to bet against

      const reopen = (): void => {
        for (const o of order) if (o !== p && !o.folded && !o.allIn) pending.add(o);
      };
      const shove = (): void => {
        const added = put(p, p.stack);
        out.push(act(no++, p.name, money(added), ACTION.allIn));
        if (p.street > maxBet) {
          if (p.street - maxBet >= minRaise) minRaise = p.street - maxBet;
          maxBet = p.street;
          reopen();
        }
      };
      const aggressive = (): void => {
        const increment = minRaise * rng.int(1, 4);
        const target = maxBet + increment;
        if (target >= p.street + p.stack) return shove();
        if (maxBet === 0) {
          out.push(act(no++, p.name, money(put(p, target)), ACTION.bet));
        } else {
          put(p, target - p.street);
          out.push(act(no++, p.name, money(target), ACTION.raise));
        }
        minRaise = Math.max(minRaise, increment);
        maxBet = target;
        reopen();
      };

      const r = rng.next();
      if (toCall > 0) {
        if (p.stack <= toCall) {
          if (r < 0.15) {
            p.folded = true;
            out.push(act(no++, p.name, money(0), ACTION.fold));
          } else shove();
        } else if (r < 0.3) {
          p.folded = true;
          out.push(act(no++, p.name, money(0), ACTION.fold));
        } else if (r < 0.75) {
          out.push(act(no++, p.name, money(put(p, toCall)), ACTION.call));
        } else if (r < 0.95) aggressive();
        else shove();
      } else if (r < 0.55) {
        out.push(act(no++, p.name, money(0), ACTION.check));
      } else if (r < 0.95) aggressive();
      else shove();
    }
    return out;
  };

  const orderFrom = (idx: number): Seat[] => Array.from({ length: n }, (_, k) => at(idx + k));

  // Pre-flop is round 1 and carries the hole cards; the first to act is left of the big blind.
  const preflop = betRound(orderFrom(bbIdx + 1), bb);
  const holeItems = (showAll: boolean): string[] =>
    players.map((p) =>
      pocket(
        p.name,
        p.name === players[0]?.name || (showAll && !p.folded)
          ? p.cards.map((c) => c.site).join(' ')
          : 'X X',
      ),
    );

  // Betting streets; the pocket cards are written once the outcome is known.
  const streets: string[][] = [preflop];
  const boardItems: string[] = [];
  for (const [label, count] of [
    ['Flop', 3],
    ['Turn', 1],
    ['River', 1],
  ] as const) {
    if (live().length <= 1) break;
    const dealt = Array.from({ length: count }, () => deck.pop() as DeckCard);
    boardCards.push(...dealt);
    boardItems.push(board(label, dealt.map((c) => c.site).join(' ')));
    for (const p of players) p.street = 0;
    streets.push(betRound(orderFrom(dealerIdx + 1), 0));
  }

  const showdown = live().length > 1;
  streets.forEach((acts, k) => {
    const items: string[] = [];
    if (k === 0) items.push(...holeItems(showdown));
    items.push(...acts);
    if (k > 0) items.push(boardItems[k - 1] as string);
    rounds.push(round(k + 1, ...items));
  });

  // Payout from the side-pot layers, independent of the parser's formula.
  const sorted = [...players].sort((a, b) => b.total - a.total);
  const top = sorted[0] as Seat;
  const second = sorted[1] as Seat;
  const uncalled = top.total > second.total ? top.total - second.total : 0;
  const matched = new Map(players.map((p) => [p.name, p.total - (p === top ? uncalled : 0)]));
  const m = (p: Seat): number => matched.get(p.name) as number;
  const won = new Map(players.map((p) => [p.name, 0]));
  const levels = [...new Set(players.map(m).filter((v) => v > 0))].sort((a, b) => a - b);
  let previous = 0;
  let sidePots = 0;
  let splitPot = false;
  for (const level of levels) {
    const pot = players.reduce((s, p) => s + Math.min(m(p), level) - Math.min(m(p), previous), 0);
    previous = level;
    let eligible = live().filter((p) => m(p) >= level);
    if (eligible.length === 0) {
      const best = Math.max(...live().map(m));
      eligible = live().filter((p) => m(p) === best);
    }
    sidePots++;
    const winners =
      eligible.length >= 2 && rng.chance(0.15)
        ? shuffle(rng, [...eligible]).slice(0, 2)
        : [rng.pick(eligible)];
    if (winners.length === 2) splitPot = true;
    const share = Math.floor(pot / winners.length);
    winners.forEach((w, k) => {
      won.set(
        w.name,
        (won.get(w.name) as number) + share + (k === 0 ? pot - share * winners.length : 0),
      );
    });
  }

  // Rake only when a flop was dealt, taken from the biggest winner.
  const totalMatched = players.reduce((s, p) => s + m(p), 0);
  let rake = 0;
  let rakeFrom: Seat | undefined;
  if (boardCards.length >= 3 && rng.chance(0.7)) {
    rakeFrom = [...players].sort(
      (a, b) => (won.get(b.name) as number) - (won.get(a.name) as number),
    )[0];
    rake = Math.min(
      Math.floor(totalMatched * (rng.int(0, 50) / 1000)),
      won.get(rakeFrom?.name ?? '') ?? 0,
    );
    if (rake === 0) rakeFrom = undefined;
  }

  const nets = new Map<string, number>();
  const bets = new Map<string, number>();
  const wins = new Map<string, number>();
  const specs: PlayerSpec[] = players.map((p) => {
    const raked = p === rakeFrom ? rake : 0;
    // As in the real files, win is what the player collected from the pots; a bet nobody
    // matched is not part of it, while et still includes it.
    const win = (won.get(p.name) as number) - raked;
    nets.set(p.name, (won.get(p.name) as number) - raked - m(p));
    bets.set(p.name, p.total);
    wins.set(p.name, win);
    return {
      name: p.name,
      seat: p.seat,
      dealer: p === at(dealerIdx),
      bet: money(p.total),
      chips: money(p.stack0),
      win: money(win),
      ...(raked > 0 ? { rake: money(raked) } : {}),
    };
  });

  const holeCards = new Map<string, string[]>();
  for (const p of players) {
    if (p.name === players[0]?.name || (showdown && !p.folded)) {
      holeCards.set(
        p.name,
        p.cards.map((c) => c.text),
      );
    }
  }
  return {
    xml: gameXml({ code, start, players: specs, rounds }),
    nets,
    bets,
    wins,
    rake,
    holeCards,
    board: boardCards.map((c) => c.text),
    showdown,
    sidePots,
    uncalled,
    splitPot,
  };
}

const STAKES: readonly (readonly [number, number])[] = [
  [1, 2],
  [2, 4],
  [5, 10],
  [10, 25],
  [25, 50],
];

/** One session: a fixed set of players at a table, `hands` hands with a moving button. */
export function generateSession(seed: number, opts: { hands?: number } = {}): GeneratedSession {
  const rng = createRng(seed);
  const handCount = opts.hands ?? 20;
  const n = rng.int(2, 10);
  const tournament = rng.chance(0.2);
  const [sbBase, bbBase] = rng.pick(STAKES);
  const sb = tournament ? sbBase * 10 : sbBase;
  const bb = tournament ? bbBase * 10 : bbBase;
  const format = (u: number): string =>
    tournament ? String(u) : Number.isInteger(u / 100) ? `€${u / 100}` : `€${(u / 100).toFixed(2)}`;

  const seatNumbers = shuffle(
    rng,
    Array.from({ length: 10 }, (_, i) => i + 1),
  )
    .slice(0, n)
    .sort((a, b) => a - b);
  const names = [
    'Hero',
    ...Array.from({ length: n - 1 }, (_, i) => `P${String(i + 1).padStart(2, '0')}`),
  ];
  const players: Seat[] = seatNumbers.map((seat, i) => ({
    name: names[i] as string,
    seat,
    stack0: 0,
    stack: 0,
    total: 0,
    street: 0,
    folded: false,
    allIn: false,
    cards: [],
  }));

  const hands: GeneratedHand[] = [];
  let dealerIdx = rng.int(0, n - 1);
  for (let h = 0; h < handCount; h++) {
    for (const p of players) {
      p.stack0 = p.stack = bb * rng.int(5, rng.chance(0.3) ? 40 : 300);
      p.total = p.street = 0;
      p.folded = p.allIn = false;
    }
    const minute = String(Math.floor(h / 60) % 60).padStart(2, '0');
    const second = String(h % 60).padStart(2, '0');
    hands.push(
      simulateHand(
        rng,
        { players, dealerIdx, sb, bb, format },
        String(9_000_000 + seed * 100 + h),
        `2026-01-01 12:${minute}:${second}`,
      ),
    );
    dealerIdx = (dealerIdx + 1) % n;
  }

  const xml = sessionXml({
    code: String(5_000_000 + seed),
    gametype: tournament ? 'Holdem NL Tournament' : `Holdem NL ${format(sb)}/${format(bb)}`,
    sb: format(sb),
    bb: format(bb),
    tablesize: 10,
    nickname: 'Hero',
    games: hands.map((x) => x.xml),
  });
  return {
    seed,
    xml,
    hero: 'Hero',
    players: names,
    unit: tournament ? 'chips' : 'cents',
    bigBlind: bb,
    hands,
  };
}
