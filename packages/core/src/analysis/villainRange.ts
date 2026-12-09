import type { Card } from '../engine/cards';
import { expandRange, type Combo } from '../engine/ranges';
import type { Action, Hand, Position, Street } from '../model/types';
import { chartFor, type RfiPosition } from '../study/rfiCharts';
import { classifyHand, type MadeHand, type Strength } from './handStrength';

export interface VillainEstimate {
  name: string;
  combos: Combo[];
  /** Plain-language description of the estimate, e.g. "a CO opening range that bet the flop and turn". */
  label: string;
}

const AGGRESSIVE = new Set(['bet', 'raise', 'allin']);
const STREETS: Street[] = ['PRE', 'FLOP', 'TURN', 'RIVER'];
const BOARD_CARDS: Record<Street, number> = { PRE: 0, FLOP: 3, TURN: 4, RIVER: 5 };
const STRONG = new Set<MadeHand>([
  'top pair',
  'overpair',
  'two pair',
  'trips',
  'set',
  'straight',
  'flush',
  'full house',
  'quads',
  'straight flush',
]);
const SHOWDOWNISH = new Set<MadeHand>([...STRONG, 'second pair']);

const EARLY: Position[] = ['UTG', 'UTG+1', 'UTG+2', 'MP', 'LJ'];
export function rfiPosition(p: Position | undefined): RfiPosition | undefined {
  if (!p || p === 'BB') return undefined;
  if (EARLY.includes(p)) return 'UTG';
  return p as RfiPosition;
}

const TYPICAL = 'TT+, AQs+, AJo+, KQs';
const LOOSE = '22+, A2s+, K9s+, Q9s+, J9s+, T9s, 98s, 87s, A9o+, KTo+, QTo+, JTo';

const chartText = (pos: RfiPosition): string =>
  Object.entries(chartFor(pos).hands)
    .filter(([, f]) => f.raise > 0)
    .map(([h]) => h)
    .join(', ');

/** Keep the hands that would plausibly act this way on this board. Never returns an empty list. */
function narrow(
  combos: Combo[],
  board: readonly Card[],
  street: Street,
  how: 'bet' | 'raise' | 'continue',
): Combo[] {
  const keep = combos.filter((c) => {
    const s: Strength = classifyHand([c[0], c[1]], board);
    if (how === 'continue')
      return street === 'RIVER' ? s.made !== 'none' : s.made !== 'none' || s.hasRealDraw;
    if (how === 'raise') return STRONG.has(s.made) || (street !== 'RIVER' && s.hasRealDraw);
    return street === 'RIVER' ? SHOWDOWNISH.has(s.made) : s.made !== 'none' || s.hasRealDraw;
  });
  return keep.length > 0 ? keep : combos;
}

/** The opponent the hero is really playing against at this step: the last bettor, else the preflop raiser. */
function pickVillain(hand: Hand, step: number, heroName: string): string | undefined {
  const folded = new Set(
    hand.actions
      .slice(0, step)
      .filter((a) => a.type === 'fold')
      .map((a) => a.player),
  );
  const alive = (n: string): boolean => n !== heroName && !folded.has(n);
  const street = (hand.actions[step] as Action).street;
  const before = hand.actions.slice(0, step);
  const lastAggro = (list: readonly Action[]): string | undefined =>
    [...list].reverse().find((a) => AGGRESSIVE.has(a.type) && alive(a.player))?.player;
  const sameStreet = lastAggro(before.filter((a) => a.street === street));
  if (sameStreet) return sameStreet;
  const pre = lastAggro(before.filter((a) => a.street === 'PRE'));
  if (pre) return pre;
  return (
    [...before].reverse().find((a) => alive(a.player))?.player ??
    hand.players.find((p) => alive(p.name))?.name
  );
}

export function estimateVillain(
  hand: Hand,
  step: number,
  heroName: string,
  dead: readonly Card[],
): VillainEstimate | undefined {
  const name = pickVillain(hand, step, heroName);
  const villain = hand.players.find((p) => p.name === name);
  if (!name || !villain) return undefined;
  const current = (hand.actions[step] as Action).street;

  // Preflop role from how many raises came before each of their raises.
  let raises = 0;
  let role = 0;
  const committed = new Map<string, number>();
  let highest = 0;
  for (const a of hand.actions.slice(0, step)) {
    if (a.street !== 'PRE') break;
    const to = (committed.get(a.player) ?? 0) + a.amount;
    committed.set(a.player, to);
    if (AGGRESSIVE.has(a.type) && to > highest) {
      raises++;
      if (a.player === name) role = Math.max(role, raises);
    }
    highest = Math.max(highest, to);
  }
  const pos = rfiPosition(villain.position);
  let text: string;
  let label: string;
  if (role === 1) {
    text = pos ? chartText(pos) : TYPICAL;
    label = `a ${pos ?? 'standard'} opening range`;
  } else if (role === 2) {
    text = 'TT+, AQs+, AKo';
    label = 'a 3-betting range (TT+, AQs+, AK)';
  } else if (role >= 3) {
    text = 'QQ+, AK';
    label = 'a 4-betting range (QQ+, AK)';
  } else if (raises > 0) {
    text = LOOSE;
    label = 'a range that called a raise';
  } else {
    text = 'random';
    label = 'almost any hand (no raise before the flop)';
  }

  let combos = expandRange(text, dead);
  const parts: string[] = [];
  for (const street of STREETS.slice(1, STREETS.indexOf(current) + 1)) {
    const limit = street === current ? step : hand.actions.length;
    const acts = hand.actions
      .slice(0, limit)
      .filter((a) => a.street === street && a.player === name);
    if (acts.length === 0) continue;
    const board = hand.board.slice(0, BOARD_CARDS[street]);
    const aggressive = acts.filter((a) => AGGRESSIVE.has(a.type));
    const how =
      aggressive.length === 0
        ? 'continue'
        : aggressive.some((a) => a.type === 'raise')
          ? 'raise'
          : 'bet';
    combos = narrow(combos, board, street, how);
    parts.push(
      `${how === 'continue' ? 'called' : how === 'raise' ? 'raised' : 'bet'} the ${street.toLowerCase()}`,
    );
  }
  return { name, combos, label: parts.length > 0 ? `${label} that ${parts.join(' and ')}` : label };
}
