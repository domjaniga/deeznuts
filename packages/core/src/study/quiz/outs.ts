import { cardId, cardToString, fullDeck, type Card } from '../../engine/cards';
import { evaluate } from '../../engine/evaluator';
import type { Rng } from '../random';
import type { QuizQuestion } from './types';
import { int, sample, shuffle } from './util';

export type DrawKind =
  | 'flush draw'
  | 'nut flush draw'
  | 'open-ended straight draw'
  | 'gutshot'
  | 'flush draw + open-ended'
  | 'flush draw + gutshot'
  | 'two overcards'
  | 'pocket pair';

export const DRAW_KINDS: Record<
  DrawKind,
  { label: string; outs: number; plain: string; how: string }
> = {
  'flush draw': {
    label: 'Flush draw',
    outs: 9,
    plain: 'four cards of one suit, waiting for the fifth',
    how: 'There are 13 cards of a suit and you can see 4 of them, so 13 − 4 = 9 are left.',
  },
  'nut flush draw': {
    label: 'Nut flush draw',
    outs: 9,
    plain:
      'a flush draw where you hold the ace of the suit, so the flush you make is the best one possible',
    how: 'There are 13 cards of a suit and you can see 4 of them, so 13 − 4 = 9 are left.',
  },
  'open-ended straight draw': {
    label: 'Open-ended straight draw',
    outs: 8,
    plain: 'four cards in a row that can be finished at either end',
    how: 'Either end completes it: 4 cards of one rank + 4 of the other = 8.',
  },
  gutshot: {
    label: 'Gutshot (inside straight draw)',
    outs: 4,
    plain:
      'four of the five cards for a straight with a hole in the middle, so only one rank completes it',
    how: 'Only one rank fills the hole, and 4 cards of that rank are left: 4 outs.',
  },
  'flush draw + open-ended': {
    label: 'Flush draw + open-ended straight draw',
    outs: 15,
    plain: 'both draws at once, the strongest common draw',
    how: '9 flush cards + 8 straight cards − 2 that are in both = 15.',
  },
  'flush draw + gutshot': {
    label: 'Flush draw + gutshot',
    outs: 12,
    plain: 'a flush draw and an inside straight draw together',
    how: '9 flush cards + 4 straight cards − 1 that is in both = 12.',
  },
  'two overcards': {
    label: 'Two overcards',
    outs: 6,
    plain: 'two cards higher than anything on the board, hoping to pair one of them',
    how: 'Pairing either card helps: 3 cards of each rank are left, 3 + 3 = 6.',
  },
  'pocket pair': {
    label: 'Pocket pair (needs a set)',
    outs: 2,
    plain: 'a pair in your hand, hoping for the third card of that rank to make a set',
    how: 'There are 4 cards of your rank and you hold 2, so 2 are left.',
  },
};

const category = (cards: readonly Card[]): number => evaluate(cards).category;

export interface OutSets {
  flush: Card[];
  /** Cards that make a straight (and not a flush; flush hits are in `flush`). */
  straight: Card[];
  /** Every flush or straight card. */
  union: Card[];
  /** Cards that pair one of your hole cards (overcards). */
  pair: Card[];
  /** Cards that turn your pocket pair into a set. */
  set: Card[];
}

/** Counts the cards that complete each kind of draw by trying every unseen card. */
export function drawOuts(hole: readonly Card[], board: readonly Card[]): OutSets {
  const seen = new Set([...hole, ...board].map(cardId));
  const boardRanks = new Set(board.map((c) => c.rank));
  const holeRanks = new Set(hole.map((c) => c.rank));
  const pocket = hole[0]!.rank === hole[1]!.rank;
  const out: OutSets = { flush: [], straight: [], union: [], pair: [], set: [] };
  for (const c of fullDeck()) {
    if (seen.has(cardId(c))) continue;
    const all = [...hole, ...board, c];
    const cat = category(all);
    // The board alone must not already make the hand, or your hole cards are not what helps you.
    const boardCat = board.length + 1 >= 5 ? category([...board, c]) : -1;
    const mine = boardCat < cat;
    if (mine && (cat === 5 || cat === 8)) out.flush.push(c);
    else if (mine && cat === 4) out.straight.push(c);
    if (!pocket && holeRanks.has(c.rank) && !boardRanks.has(c.rank)) out.pair.push(c);
    if (pocket && c.rank === hole[0]!.rank && !boardRanks.has(c.rank)) out.set.push(c);
  }
  out.union = [...out.flush, ...out.straight];
  return out;
}

const isNutFlushDraw = (hole: readonly Card[], board: readonly Card[], suit: number): boolean => {
  const mine = hole.filter((c) => c.suit === suit).map((c) => c.rank);
  const seen = new Set([...hole, ...board].map(cardId));
  let best = -1;
  for (let r = 12; r >= 0; r--)
    if (!seen.has(suit * 13 + r)) {
      best = r;
      break;
    }
  return mine.length > 0 && Math.max(...mine) > best;
};

/** Names the draw you hold, or undefined when the hand is not one of the textbook draws. */
export function identifyDraw(hole: readonly Card[], board: readonly Card[]): DrawKind | undefined {
  const base = category([...hole, ...board]);
  const o = drawOuts(hole, board);
  const noDraw = o.flush.length === 0 && o.straight.length === 0;
  if (base === 1 && hole[0]!.rank === hole[1]!.rank && noDraw && o.set.length === 2)
    return 'pocket pair';
  if (base !== 0) return undefined;
  if (o.flush.length === 9) {
    const suit = (o.flush[0] as Card).suit;
    if (o.straight.length === 0)
      return isNutFlushDraw(hole, board, suit) ? 'nut flush draw' : 'flush draw';
    if (o.union.length === 15) return 'flush draw + open-ended';
    if (o.union.length === 12) return 'flush draw + gutshot';
    return undefined;
  }
  if (o.flush.length === 0 && o.straight.length === 8) return 'open-ended straight draw';
  if (o.flush.length === 0 && o.straight.length === 4) return 'gutshot';
  if (noDraw && o.pair.length === 6) {
    const top = Math.max(...board.map((c) => c.rank));
    if (hole.every((c) => c.rank > top)) return 'two overcards';
  }
  return undefined;
}

export interface DealtDraw {
  kind: DrawKind;
  hole: [Card, Card];
  board: Card[];
  /** The cards that complete the draw. */
  outs: Card[];
}

const OFF = (rng: Rng, not: number): number => {
  const s = int(rng, 0, 2);
  return s >= not ? s + 1 : s;
};

/** Distinct random ranks that avoid `used`. */
const freshRanks = (rng: Rng, n: number, used: readonly number[]): number[] =>
  sample(
    Array.from({ length: 13 }, (_, r) => r).filter((r) => !used.includes(r)),
    n,
    rng,
  );

function candidate(kind: DrawKind, nBoard: number, rng: Rng): { hole: Card[]; board: Card[] } {
  const suit = int(rng, 0, 3);
  const randomSuit = (): number => int(rng, 0, 3);
  if (kind === 'flush draw' || kind === 'nut flush draw') {
    const hr =
      kind === 'nut flush draw'
        ? [12, int(rng, 0, 11)]
        : sample(
            Array.from({ length: 12 }, (_, r) => r),
            2,
            rng,
          );
    const suited = freshRanks(rng, 2, hr);
    const offRanks = freshRanks(rng, nBoard - 2, [...hr, ...suited]);
    return {
      hole: hr.map((r) => ({ rank: r, suit })),
      board: [
        ...suited.map((r) => ({ rank: r, suit })),
        ...offRanks.map((r) => ({ rank: r, suit: OFF(rng, suit) })),
      ],
    };
  }
  if (kind === 'two overcards') {
    const h2 = int(rng, nBoard + 1, 11);
    const h1 = int(rng, h2 + 1, 12);
    const boardRanks = sample(
      Array.from({ length: h2 }, (_, r) => r),
      nBoard,
      rng,
    );
    return {
      hole: [h1, h2].map((r) => ({ rank: r, suit: randomSuit() })),
      board: boardRanks.map((r) => ({ rank: r, suit: randomSuit() })),
    };
  }
  if (kind === 'pocket pair') {
    const p = int(rng, 0, 12);
    const [s1, s2] = sample([0, 1, 2, 3], 2, rng) as [number, number];
    const boardRanks = freshRanks(rng, nBoard, [p]);
    return {
      hole: [
        { rank: p, suit: s1 },
        { rank: p, suit: s2 },
      ],
      board: boardRanks.map((r) => ({ rank: r, suit: randomSuit() })),
    };
  }
  // Straight draws, with or without a flush draw.
  const gut = kind === 'gutshot' || kind === 'flush draw + gutshot';
  const lo = int(rng, 0, 8);
  const missing = int(rng, 1, 3);
  const window = gut ? [0, 1, 2, 3, 4].map((i) => lo + i) : [0, 1, 2, 3].map((i) => lo + i);
  const present = gut ? window.filter((_, i) => i !== missing) : window;
  const order = shuffle(present, rng);
  const hr = order.slice(0, 2);
  const br = order.slice(2);
  const extra = freshRanks(rng, nBoard - 2, window);
  const withFlush = kind.startsWith('flush draw');
  const handSuit = (r: number, i: number): number => {
    if (!withFlush) return randomSuit();
    // Both hole cards, the first connecting board card and the first extra card share the suit.
    return i === 0 ? suit : OFF(rng, suit);
  };
  return {
    hole: hr.map((r) => ({ rank: r, suit: withFlush ? suit : randomSuit() })),
    board: [
      ...br.map((r, i) => ({ rank: r, suit: handSuit(r, i) })),
      ...extra.map((r, i) => ({
        rank: r,
        suit: withFlush ? (i === 0 ? suit : OFF(rng, suit)) : randomSuit(),
      })),
    ],
  };
}

/** Deals a hand that holds exactly the named draw, checked by counting the outs card by card. */
export function dealDraw(kind: DrawKind, street: 'FLOP' | 'TURN', rng: Rng): DealtDraw {
  const nBoard = street === 'FLOP' ? 3 : 4;
  for (let tries = 0; tries < 20_000; tries++) {
    const { hole, board } = candidate(kind, nBoard, rng);
    const ids = [...hole, ...board].map(cardId);
    if (new Set(ids).size !== ids.length) continue;
    if (identifyDraw(hole, board) !== kind) continue;
    const o = drawOuts(hole, board);
    const outs = kind === 'two overcards' ? o.pair : kind === 'pocket pair' ? o.set : o.union;
    if (outs.length !== DRAW_KINDS[kind].outs) continue;
    return { kind, hole: hole as [Card, Card], board, outs };
  }
  throw new Error(`Could not deal a ${kind}`);
}

const choose2 = (n: number): number => (n * (n - 1)) / 2;

/** Chance in percent to hit at least one out by the river, given how many board cards are out (3 or 4). */
export function hitChance(outs: number, boardCount: number): number {
  const unseen = 52 - 2 - boardCount;
  const toCome = 5 - boardCount;
  if (outs <= 0) return 0;
  if (toCome === 1) return (outs / unseen) * 100;
  return (1 - choose2(unseen - outs) / choose2(unseen)) * 100;
}

const cards = (list: readonly Card[]): string => list.map(cardToString).join(' ');
export const showCards = cards;
export const withArticle = (label: string): string =>
  `${/^[aeiou]/i.test(label) ? 'an' : 'a'} ${label}`;

const KIND_LIST = Object.keys(DRAW_KINDS) as DrawKind[];
const COUNT_KINDS = KIND_LIST;
const streetOf = (rng: Rng): 'FLOP' | 'TURN' => (rng() < 0.65 ? 'FLOP' : 'TURN');

export function countOutsQuestion(rng: Rng, index: number): QuizQuestion {
  const kind = COUNT_KINDS[int(rng, 0, COUNT_KINDS.length - 1)] as DrawKind;
  const street = streetOf(rng);
  const d = dealDraw(kind, street, rng);
  const info = DRAW_KINDS[kind];
  const list = d.outs.map(cardToString).join(' ');
  return {
    id: `outs-count-${index}-${cards(d.hole)}-${cards(d.board)}`.replace(/ /g, ''),
    prompt: `You hold ${cards(d.hole)}. The board is ${cards(d.board)}. How many outs do you have?`,
    hero: d.hole,
    board: d.board,
    facts: [
      'An out is a card still in the deck that completes your draw: a straight, a flush, a set, or a pair for high cards.',
      'Count only the unseen cards; the ones on the table or in your hand are gone.',
    ],
    input: { type: 'number', unit: 'outs', tolerance: 0 },
    answer: info.outs,
    explain: [
      `This is ${withArticle(info.label.toLowerCase())}: ${info.plain}.`,
      `${info.how} That is ${info.outs} outs.`,
      `The cards that help: ${list}.`,
    ],
    meta: { type: 'count', kind },
  };
}

export function percentQuestion(rng: Rng, index: number): QuizQuestion {
  const outs = [2, 4, 6, 8, 9, 12, 15][int(rng, 0, 6)] as number;
  const board = rng() < 0.6 ? 3 : 4;
  const exact = hitChance(outs, board);
  const flop = board === 3;
  const rule = flop ? outs * 4 : outs * 2;
  const adjusted = flop && outs > 8 ? rule - (outs - 8) : rule;
  return {
    id: `outs-percent-${index}-${outs}-${board}`,
    prompt: `You have ${outs} outs on the ${flop ? 'flop' : 'turn'}. About what chance, in percent, do you have to hit one of them ${flop ? 'by the river (two cards still to come)' : 'on the river (one card still to come)'}?`,
    input: { type: 'number', unit: '%', tolerance: 3 },
    answer: exact,
    explain: [
      flop
        ? `Rule of thumb on the flop: outs × 4. Here ${outs} × 4 = ${rule}%.${outs > 8 ? ` With more than 8 outs that is too high, so subtract (outs − 8): ${rule} − ${outs - 8} = ${adjusted}%.` : ''}`
        : `Rule of thumb on the turn: outs × 2. Here ${outs} × 2 = ${rule}%.`,
      `The exact figure is ${exact.toFixed(1)}%. Anything within 3 points counts as right.`,
    ],
    meta: { type: 'percent', outs, board },
  };
}

export function makeOutsQuiz(count: number, rng: Rng): QuizQuestion[] {
  return Array.from({ length: count }, (_, i) =>
    i % 5 < 3 ? countOutsQuestion(rng, i) : percentQuestion(rng, i),
  );
}
