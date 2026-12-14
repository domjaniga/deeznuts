import type { Card } from '../engine/cards';

/** Site-independent data model (plan section 5). Every format adapter produces these objects. */

export type SessionType = 'cash' | 'tournament';
export type Street = 'PRE' | 'FLOP' | 'TURN' | 'RIVER';
export type Unit = 'cents' | 'chips';

/** Position names for 2-10 players (plan section 5 / test G3). */
export type Position = 'BTN' | 'SB' | 'BB' | 'UTG' | 'UTG+1' | 'UTG+2' | 'MP' | 'LJ' | 'HJ' | 'CO';

export interface Stakes {
  readonly sb: number;
  readonly bb: number;
  readonly ante: number;
  readonly unit: Unit;
  readonly currency?: string;
}

export interface Session {
  /** "<site>:<sessionId>" */
  readonly id: string;
  readonly site: string;
  readonly format: string;
  readonly table: string;
  readonly game: 'NLHE';
  readonly maxSeats: number;
  readonly stakes: Stakes;
  /** ISO-like local timestamp as written by the site, e.g. "2026-12-07 12:53:10". */
  readonly start: string;
  /** Duration in seconds, if the file states it. */
  readonly durationSec?: number;
  readonly heroName: string;
  readonly type: SessionType;
}

export type ActionType =
  | 'fold'
  | 'check'
  | 'call'
  | 'bet'
  | 'raise'
  | 'allin'
  | 'postSB'
  | 'postBB'
  | 'postAnte'
  | 'unknown';

export interface Action {
  readonly street: Street;
  readonly player: string;
  readonly type: ActionType;
  /** Chips/cents added to the pot by this action. */
  readonly amount: number;
  /** Total the player has in on this street after the action (for bet/raise/all-in/call). */
  readonly toAmount?: number;
  readonly allIn: boolean;
  /** The site's raw action code, kept so unknown codes can be reported. */
  readonly rawType?: string;
}

export interface Player {
  readonly name: string;
  readonly seat: number;
  readonly position?: Position;
  readonly startStack: number;
  /** Complete known hole cards; undefined when hidden (never "XX"). */
  readonly cards?: readonly Card[];
  /** Only some hole cards are known (a player showed one card): one entry per hole card, undefined where hidden. */
  readonly knownCards?: readonly (Card | undefined)[];
  /** Total the player put in during the hand, as reported by the site. */
  readonly bet: number;
  /** Amount won (already net of rake). */
  readonly win: number;
  readonly rake: number;
  /** Dead money posted (e.g. the dead small blind in a 'post big blind' when joining); never returned. */
  readonly dead?: number;
  /** The player took an all-in cashout: the site paid win, so the site is a counterparty. */
  readonly cashout?: boolean;
}

export interface Hand {
  /** "<site>:<handId>" */
  readonly id: string;
  readonly sessionId: string;
  readonly start: string;
  readonly buttonSeat: number;
  readonly players: readonly Player[];
  readonly actions: readonly Action[];
  readonly board: readonly Card[];
  readonly pot: number;
  readonly rake: number;
  /** Big blind of this hand in session units. Tournament blinds rise, so it can differ from the session's. */
  readonly bigBlind?: number;
  /** Net result of the hero in this hand (units of the session). Undefined if the hero did not play. */
  readonly heroNet?: number;
  readonly heroNetBB?: number;
  readonly warnings: readonly string[];
}

export interface ParseWarning {
  readonly handId?: string;
  readonly message: string;
}

export interface ParseResult {
  readonly sessions: readonly Session[];
  readonly hands: readonly Hand[];
  readonly warnings: readonly ParseWarning[];
}

export interface ParseSettings {
  /** All the nicknames the user plays under (the hero is matched against this list). */
  readonly heroNames: readonly string[];
}
