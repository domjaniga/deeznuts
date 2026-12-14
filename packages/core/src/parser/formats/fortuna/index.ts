import type { Card } from '../../../engine/cards';
import { makeId } from '../../../model/ids';
import type {
  Action,
  Hand,
  ParseResult,
  ParseSettings,
  ParseWarning,
  Player,
  Session,
  SessionType,
  Unit,
} from '../../../model/types';
import type { FormatAdapter } from '../../adapter';
import { computeNets } from '../../net';
import { parseChips, parseMoney, toBB } from '../../money';
import { assignPositions } from '../../positions';
import { validateHand } from '../../validate';
import { convertRounds } from './actions';
import { parseFortunaCards, parseFortunaCardsPartial } from './cards';
import { readFortunaXml, type RawGame, type RawSession } from './xml';

const SITE = 'fortuna';

/**
 * Tournaments are recognised from the game type text. The exact wording of tournament files has
 * not been seen yet, so this is an assumption to verify with the first real tournament file.
 */
const TOURNAMENT_RE = /tourn|sit\s*&?\s*n?\s*go|\bmtt\b|turnaj/i;

interface Context {
  readonly unit: Unit;
  readonly parseAmount: (text: string) => number;
}

function sessionType(raw: RawSession): SessionType {
  // Real tournament files carry a tournament code and put the blinds in each hand, not the header.
  return raw.tournamentCode !== '' || TOURNAMENT_RE.test(raw.gametype) ? 'tournament' : 'cash';
}

function pickHero(raw: RawSession, settings: ParseSettings): string | undefined {
  const wanted = settings.heroNames.length > 0 ? settings.heroNames : [raw.nickname];
  for (const game of raw.games) {
    const found = game.players.find((p) => wanted.includes(p.name));
    if (found) return found.name;
  }
  return undefined;
}

function buildBoard(game: RawGame, warnings: string[]): Card[] {
  const expected: Record<string, number> = { Flop: 3, Turn: 1, River: 1 };
  const board: Card[] = [];
  for (const round of game.rounds) {
    for (const item of round.items) {
      if (item.kind !== 'cards' || item.player !== undefined) continue;
      const count = expected[item.type];
      if (count === undefined) continue;
      try {
        const cards = parseFortunaCards(item.text) ?? [];
        if (cards.length !== count) {
          warnings.push(`${item.type} has ${cards.length} cards, expected ${count}`);
          continue;
        }
        board.push(...cards);
      } catch (e) {
        warnings.push(`${item.type} cards unreadable: ${(e as Error).message}`);
      }
    }
  }
  return board;
}

function buildHand(
  game: RawGame,
  raw: RawSession,
  sessionId: string,
  hero: string | undefined,
  ctx: Context,
  sessionBigBlind: number,
): { hand: Hand; warnings: string[] } {
  const warnings: string[] = [];

  const holeCards = new Map<string, (Card | undefined)[]>();
  for (const round of game.rounds) {
    for (const item of round.items) {
      if (item.kind === 'cards' && item.type === 'Pocket' && item.player !== undefined) {
        try {
          holeCards.set(item.player, parseFortunaCardsPartial(item.text));
        } catch (e) {
          warnings.push(`Hole cards of a player unreadable: ${(e as Error).message}`);
        }
      }
    }
  }

  const startStacks = new Map(game.players.map((p) => [p.name, ctx.parseAmount(p.chips)]));
  const converted = convertRounds(game.rounds, { parseAmount: ctx.parseAmount, startStacks });
  warnings.push(...converted.warnings);

  // Tournament blinds rise during the session. The file states each hand's level; failing that,
  // fall back to what was posted (the largest post, since a short all-in big blind is smaller).
  // Cash keeps the session's.
  const posted = converted.actions.filter((a) => a.type === 'postBB').map((a) => a.amount);
  const stated = game.bigBlind !== '' ? ctx.parseAmount(game.bigBlind) : 0;
  const bigBlind =
    ctx.unit !== 'chips'
      ? sessionBigBlind
      : stated > 0
        ? stated
        : posted.length > 0
          ? Math.max(...posted)
          : sessionBigBlind;

  // A player who joins posts a big blind plus a dead small blind in one action (e.g. 6 on a 2/4
  // game). The part above the big blind is dead money: in the pot, never returned.
  const dead = new Map<string, number>();
  for (const a of converted.actions) {
    if (a.type === 'postBB' && a.amount > bigBlind) {
      dead.set(a.player, (dead.get(a.player) ?? 0) + a.amount - bigBlind);
    }
  }

  const sbPoster = converted.actions.find((a) => a.type === 'postSB');
  const seatOf = new Map(game.players.map((p) => [p.name, p.seat]));
  const seats = game.players.map((p) => p.seat);
  const dealer = game.players.find((p) => p.dealer);
  let buttonSeat: number;
  if (dealer) {
    buttonSeat = dealer.seat;
  } else {
    // Dead button: put the (empty) button just before the small blind, or the big blind.
    const anchor = sbPoster
      ? seatOf.get(sbPoster.player)
      : seatOf.get(converted.actions.find((a) => a.type === 'postBB')?.player ?? '');
    buttonSeat = (anchor ?? Math.min(...seats)) - 0.5;
    if (anchor === undefined) warnings.push('No button and no blinds found; positions are a guess');
  }
  let positions: Map<number, Player['position']> | undefined;
  try {
    positions = assignPositions(seats, buttonSeat, { smallBlindPosted: sbPoster !== undefined });
  } catch (e) {
    warnings.push(`Positions not assigned: ${(e as Error).message}`);
  }

  const players: Player[] = game.players.map((p) => {
    const listed = holeCards.get(p.name) ?? [];
    const known = listed.filter((c): c is Card => c !== undefined);
    const complete = listed.length > 0 && known.length === listed.length;
    const position = positions?.get(p.seat);
    return {
      name: p.name,
      seat: p.seat,
      ...(position !== undefined ? { position } : {}),
      startStack: startStacks.get(p.name) ?? 0,
      ...(complete ? { cards: known } : {}),
      ...(!complete && known.length > 0 ? { knownCards: listed } : {}),
      bet: ctx.parseAmount(p.bet),
      win: ctx.parseAmount(p.win),
      rake: p.rake !== undefined ? ctx.parseAmount(p.rake) : 0,
      ...((dead.get(p.name) ?? 0) > 0 ? { dead: dead.get(p.name) as number } : {}),
      ...(p.cashout ? { cashout: true } : {}),
    };
  });

  const nets = computeNets(
    players.map((p) => ({ name: p.name, bet: p.bet, win: p.win, dead: p.dead ?? 0 })),
  );
  const heroNet = hero !== undefined ? nets.get(hero) : undefined;
  const rake = players.reduce((sum, p) => sum + p.rake, 0);
  const pot = players.reduce((sum, p) => sum + p.win + p.rake, 0);

  const hand: Hand = {
    id: makeId(SITE, game.gameCode),
    sessionId,
    start: game.start,
    buttonSeat: Number.isInteger(buttonSeat) ? buttonSeat : Math.ceil(buttonSeat) - 1,
    players,
    actions: converted.actions as readonly Action[],
    board: buildBoard(game, warnings),
    pot,
    rake,
    bigBlind,
    ...(heroNet !== undefined ? { heroNet, heroNetBB: toBB(heroNet, bigBlind) } : {}),
    warnings,
  };
  // hand.warnings is this same array, so the validation messages are attached to the hand too.
  warnings.push(...validateHand(hand));
  return { hand, warnings };
}

export const fortunaAdapter: FormatAdapter = {
  site: SITE,

  detect(_fileName: string, head: string): boolean {
    return (
      /<session\b[^>]*\bsessioncode=/.test(head) || (/<\?xml/.test(head) && /<session\b/.test(head))
    );
  },

  /** Throws only for file-level problems (corrupt XML); a bad hand becomes a warning. */
  parse(text: string, settings: ParseSettings): ParseResult {
    const raw = readFortunaXml(text);
    const type = sessionType(raw);
    const unit: Unit = type === 'tournament' ? 'chips' : 'cents';
    const parseAmount = unit === 'chips' ? parseChips : parseMoney;
    const ctx: Context = { unit, parseAmount };

    const sessionId = makeId(SITE, raw.sessionCode);
    const warnings: ParseWarning[] = [];
    // Tournament files have no blinds in the header; the first hand's level stands in for the session.
    const first = raw.games[0];
    const blind = (header: string, perHand: string | undefined): number => {
      const text = header !== '' ? header : (perHand ?? '');
      return text === '' ? 0 : parseAmount(text);
    };
    const bigBlind = blind(raw.bigBlind, first?.bigBlind);
    const hero = pickHero(raw, settings);
    if (hero === undefined) {
      warnings.push({
        message: 'Hero not found in this file; hands are kept but excluded from your stats',
      });
    }

    const session: Session = {
      id: sessionId,
      site: SITE,
      format: 'fortuna-xml',
      table: raw.tournamentName !== '' ? raw.tournamentName : raw.tableName,
      game: 'NLHE',
      maxSeats: raw.tableSize ?? 10,
      stakes: {
        sb: blind(raw.smallBlind, first?.smallBlind),
        bb: bigBlind,
        ante: blind('', first?.ante),
        unit,
        ...(raw.currency !== '' ? { currency: raw.currency } : {}),
      },
      start: raw.start,
      ...(raw.durationSec !== undefined ? { durationSec: raw.durationSec } : {}),
      heroName: hero ?? raw.nickname,
      type,
    };

    const hands: Hand[] = [];
    for (const game of raw.games) {
      const handId = makeId(SITE, game.gameCode);
      try {
        const built = buildHand(game, raw, sessionId, hero, ctx, bigBlind);
        hands.push(built.hand);
        for (const message of built.warnings) warnings.push({ handId, message });
      } catch (e) {
        warnings.push({ handId, message: `Hand skipped: ${(e as Error).message}` });
      }
    }
    return { sessions: [session], hands, warnings };
  },
};
