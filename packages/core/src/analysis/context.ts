import { cardToString, type Card } from '../engine/cards';
import { stateAt, heroDecisionSteps } from '../replay/state';
import type { Action, Hand, Position, Street } from '../model/types';
import { classifyHand, type Strength } from './handStrength';
import { classOf } from '../study/handClass';

export type PotType = 'limped' | 'single-raised' | '3bet' | '4bet+';

/** Everything a leak rule needs to know about one decision of the hero, all in big blinds. */
export interface DecisionContext {
  step: number;
  action: Action;
  street: Street;
  /** Raises made before this decision, preflop only (the open is the first). */
  raisesBefore: number;
  potType: PotType;
  /** Pot type after the whole preflop betting, for postflop decisions. */
  finalPotType: PotType;
  preflopRaiser: string | undefined;
  heroIsPreflopRaiser: boolean;
  position: Position | undefined;
  /** Pot before the action, bets in front included. */
  potBB: number;
  toCallBB: number;
  /** The pot divided by what the hero must call; Infinity when nothing to call. */
  potOdds: number;
  effectiveStackBB: number;
  /** No bet or raise has happened yet on this street. */
  firstToBet: boolean;
  /** The hero already bet or raised on this street (so a call now faces a raise). */
  heroBetEarlier: boolean;
  /** The hero's last action on the previous street was a bet or raise that someone called. */
  heroWasCalledLastStreet: boolean;
  /** The preflop raiser is still in the hand. */
  raiserStillIn: boolean;
  /** Raise to, as a multiple of the largest bet before it (raises only). */
  raiseRatio: number | undefined;
  /** The hero has no chips left after this action. */
  allInAfter: boolean;
  handClass: string;
  hole: [Card, Card];
  board: Card[];
  strength: Strength;
}

const potTypeOf = (raises: number): PotType =>
  raises <= 0 ? 'limped' : raises === 1 ? 'single-raised' : raises === 2 ? '3bet' : '4bet+';
const AGGRESSIVE = new Set(['bet', 'raise', 'allin']);
const ORDER: Street[] = ['PRE', 'FLOP', 'TURN', 'RIVER'];

export function decisionContexts(hand: Hand, heroName: string, bb: number): DecisionContext[] {
  const hero = hand.players.find((p) => p.name === heroName);
  const cards = hero?.cards;
  if (!hero || !cards || cards.length !== 2) return [];
  const hole = [cards[0], cards[1]] as [Card, Card];

  // preflop raise tracking over the whole hand
  const raisesAt: number[] = []; // raises made before each action index
  let raises = 0;
  let raiser: string | undefined;
  const raiserAt: (string | undefined)[] = [];
  {
    const committed = new Map<string, number>();
    let highest = 0;
    hand.actions.forEach((a, i) => {
      raisesAt[i] = raises;
      raiserAt[i] = raiser;
      if (a.street !== 'PRE') return;
      const to = (committed.get(a.player) ?? 0) + a.amount;
      committed.set(a.player, to);
      if (AGGRESSIVE.has(a.type) && to > highest) {
        raises++;
        raiser = a.player;
      }
      highest = Math.max(highest, to);
    });
  }
  const finalRaises = raises;
  const finalRaiser = raiser;

  return heroDecisionSteps(hand, heroName).map((step): DecisionContext => {
    const action = hand.actions[step] as Action;
    const state = stateAt(hand, step, heroName);
    const me = state.players.find((p) => p.name === heroName);
    const highestBet = Math.max(0, ...state.players.map((p) => p.bet));
    const toCall = Math.max(0, Math.min(highestBet - (me?.bet ?? 0), me?.stack ?? 0));
    const opponents = state.players.filter((p) => p.name !== heroName && !p.folded);
    const maxOpp = Math.max(0, ...opponents.map((p) => p.stack + p.bet));
    const sameStreet = hand.actions.slice(0, step).filter((a) => a.street === action.street);
    const prevStreet = ORDER[ORDER.indexOf(action.street) - 1];
    const prev = prevStreet ? hand.actions.filter((a) => a.street === prevStreet) : [];
    const lastHeroPrev = [...prev]
      .reverse()
      .find((a) => a.player === heroName && a.type !== 'fold');
    let heroBetPrevIndex = -1;
    prev.forEach((a, i) => {
      if (a.player === heroName && AGGRESSIVE.has(a.type)) heroBetPrevIndex = i;
    });
    const raisesBefore = raisesAt[step] as number;
    const preRaiser = action.street === 'PRE' ? raiserAt[step] : finalRaiser;
    return {
      step,
      action,
      street: action.street,
      raisesBefore,
      potType: potTypeOf(action.street === 'PRE' ? raisesBefore : finalRaises),
      finalPotType: potTypeOf(finalRaises),
      preflopRaiser: preRaiser,
      heroIsPreflopRaiser: preRaiser === heroName,
      position: hero.position,
      potBB: state.pot / bb,
      toCallBB: toCall / bb,
      potOdds: toCall > 0 ? state.pot / toCall : Infinity,
      effectiveStackBB: Math.min((me?.stack ?? 0) + (me?.bet ?? 0), maxOpp) / bb,
      firstToBet: !sameStreet.some((a) => AGGRESSIVE.has(a.type)),
      heroBetEarlier: sameStreet.some((a) => a.player === heroName && AGGRESSIVE.has(a.type)),
      heroWasCalledLastStreet:
        lastHeroPrev !== undefined &&
        heroBetPrevIndex >= 0 &&
        prev.slice(heroBetPrevIndex + 1).some((a) => a.type === 'call' && a.player !== heroName),
      raiserStillIn:
        finalRaiser !== undefined && !state.players.find((p) => p.name === finalRaiser)?.folded,
      raiseRatio:
        action.type === 'raise' && highestBet > 0
          ? ((me?.bet ?? 0) + action.amount) / highestBet
          : undefined,
      allInAfter: (me?.stack ?? 0) - action.amount <= 0,
      handClass: classOf(hole[0], hole[1]),
      hole,
      board: [...state.board],
      strength: classifyHand(hole, state.board),
    };
  });
}

export const describeBoard = (board: readonly Card[]): string => board.map(cardToString).join(' ');
