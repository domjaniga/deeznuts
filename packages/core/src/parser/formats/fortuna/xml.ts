import { XMLParser, XMLValidator } from 'fast-xml-parser';

/**
 * Low-level reader for Fortuna Poker hand-history XML. It only turns text into a typed tree and
 * keeps values as the raw text found in the file (money like "€0.25", action type "23").
 * Interpretation (cents, positions, nets) happens in later steps.
 */

export interface RawPlayer {
  readonly name: string;
  readonly seat: number;
  readonly dealer: boolean;
  readonly bet: string;
  readonly chips: string;
  readonly win: string;
  readonly rake?: string;
  readonly cashout: boolean;
}

export interface RawAction {
  readonly kind: 'action';
  readonly no: number;
  readonly player: string;
  readonly sum: string;
  readonly type: string;
}

export interface RawCards {
  readonly kind: 'cards';
  /** Present for hole cards, absent for board cards. */
  readonly player?: string;
  readonly type: string;
  readonly text: string;
}

export type RawItem = RawAction | RawCards;

export interface RawRound {
  readonly no: number;
  /** Actions and cards in the order they appear in the file. */
  readonly items: readonly RawItem[];
}

export interface RawGame {
  readonly gameCode: string;
  readonly start: string;
  /** Tournament files give the blinds and ante per hand; cash files leave these empty. */
  readonly smallBlind: string;
  readonly bigBlind: string;
  readonly ante: string;
  readonly players: readonly RawPlayer[];
  readonly rounds: readonly RawRound[];
}

export interface RawSession {
  readonly sessionCode: string;
  readonly gametype: string;
  readonly tableName: string;
  readonly currency: string;
  readonly smallBlind: string;
  readonly bigBlind: string;
  /** Present only in tournament files. */
  readonly tournamentCode: string;
  readonly tournamentName: string;
  readonly nickname: string;
  readonly start: string;
  readonly durationSec?: number;
  readonly tableSize?: number;
  readonly games: readonly RawGame[];
}

type Node = Record<string, unknown>;

const parser = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: '',
  parseAttributeValue: false,
  parseTagValue: false,
  trimValues: true,
  // Never expand entities; hand histories do not use them.
  processEntities: false,
});

/** Direct children with the given tag; each child is `{ tagName: [...children], ':@': attrs }`. */
function childList(list: Node[], tag: string): Node[] {
  return list.filter((n) => tag in n);
}

function attrs(node: Node): Record<string, string> {
  return (node[':@'] as Record<string, string> | undefined) ?? {};
}

function tagBody(node: Node): Node[] {
  const key = Object.keys(node).find((k) => k !== ':@');
  const value = key ? node[key] : undefined;
  return Array.isArray(value) ? (value as Node[]) : [];
}

function textOf(node: Node): string {
  const parts: string[] = [];
  for (const child of tagBody(node)) {
    const t = child['#text'];
    if (typeof t === 'string' || typeof t === 'number') parts.push(String(t));
  }
  return parts.join('').trim();
}

function textOfChild(list: Node[], tag: string): string {
  const found = childList(list, tag)[0];
  return found ? textOf(found) : '';
}

function parseDuration(text: string): number | undefined {
  const m = /^(\d+):(\d{2}):(\d{2})$/.exec(text);
  if (!m) return undefined;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

function toInt(value: string | undefined, what: string): number {
  const n = Number(value);
  if (value === undefined || value === '' || !Number.isInteger(n)) {
    throw new Error(`Invalid ${what}: ${JSON.stringify(value)}`);
  }
  return n;
}

function readPlayer(node: Node): RawPlayer {
  const a = attrs(node);
  return {
    name: a.name ?? '',
    seat: toInt(a.seat, 'seat'),
    dealer: a.dealer === '1',
    bet: a.bet ?? '€0',
    chips: a.chips ?? '€0',
    win: a.win ?? '€0',
    cashout: a.cashout === '1',
    ...(a.rakeamount !== undefined ? { rake: a.rakeamount } : {}),
  };
}

function readRound(node: Node): RawRound {
  const items: RawItem[] = [];
  for (const child of tagBody(node)) {
    if ('action' in child) {
      const a = attrs(child);
      items.push({
        kind: 'action',
        no: toInt(a.no, 'action number'),
        player: a.player ?? '',
        sum: a.sum ?? '',
        type: a.type ?? '',
      });
    } else if ('cards' in child) {
      const a = attrs(child);
      items.push({
        kind: 'cards',
        ...(a.player !== undefined ? { player: a.player } : {}),
        type: a.type ?? '',
        text: textOf(child),
      });
    }
  }
  return { no: toInt(attrs(node).no, 'round number'), items };
}

function readGame(node: Node): RawGame {
  const body = tagBody(node);
  const general = childList(body, 'general')[0];
  const generalBody = general ? tagBody(general) : [];
  const playersNode = childList(generalBody, 'players')[0];
  const players = playersNode ? childList(tagBody(playersNode), 'player').map(readPlayer) : [];
  return {
    gameCode: attrs(node).gamecode ?? '',
    start: textOfChild(generalBody, 'startdate'),
    smallBlind: textOfChild(generalBody, 'smallblind'),
    bigBlind: textOfChild(generalBody, 'bigblind'),
    ante: textOfChild(generalBody, 'ante'),
    players,
    rounds: childList(body, 'round').map(readRound),
  };
}

/**
 * Parse one Fortuna session file. Throws an Error with a short, content-free message when the
 * file is not valid XML or not a Fortuna hand history, so one bad file never stops an import.
 */
export function readFortunaXml(text: string): RawSession {
  if (text.trim() === '') throw new Error('Invalid XML: file is empty');
  const valid = XMLValidator.validate(text);
  if (valid !== true) {
    throw new Error(`Invalid XML at line ${valid.err.line}: ${valid.err.code}`);
  }

  const tree = parser.parse(text) as Node[];
  const root = tree.find((n) => 'session' in n);
  if (!root) throw new Error('Not a Fortuna hand history: no <session> element');

  const body = tagBody(root);
  const general = childList(body, 'general')[0];
  const g = general ? tagBody(general) : [];
  const durationSec = parseDuration(textOfChild(g, 'duration'));
  const tableSizeText = textOfChild(g, 'tablesize');

  return {
    sessionCode: attrs(root).sessioncode ?? '',
    gametype: textOfChild(g, 'gametype'),
    tableName: textOfChild(g, 'tablename'),
    currency: textOfChild(g, 'tablecurrency') || textOfChild(g, 'tournamentcurrency'),
    smallBlind: textOfChild(g, 'smallblind'),
    bigBlind: textOfChild(g, 'bigblind'),
    tournamentCode: textOfChild(g, 'tournamentcode'),
    tournamentName: textOfChild(g, 'tournamentname'),
    nickname: textOfChild(g, 'nickname'),
    start: textOfChild(g, 'startdate'),
    ...(durationSec !== undefined ? { durationSec } : {}),
    ...(tableSizeText !== '' ? { tableSize: toInt(tableSizeText, 'table size') } : {}),
    games: childList(body, 'game').map(readGame),
  };
}
