/**
 * Builders for synthetic Fortuna-format XML, so tests never need real (private) hand histories.
 * Names, ids and amounts here are invented.
 */

export interface PlayerSpec {
  name: string;
  seat: number;
  dealer?: boolean;
  /** Money text exactly as the site writes it, e.g. "€0.10". */
  bet?: string;
  chips?: string;
  win?: string;
  rake?: string;
  /** All-in cashout taken by this player. */
  cashout?: boolean;
}

export const act = (no: number, player: string, sum: string, type: number): string =>
  `<action no="${no}" player="${player}" sum="${sum}" type="${type}"/>`;

export const pocket = (player: string, cards: string): string =>
  `<cards player="${player}" type="Pocket">${cards}</cards>`;

export const board = (type: 'Flop' | 'Turn' | 'River', cards: string): string =>
  `<cards type="${type}">${cards}</cards>`;

export const round = (no: number, ...items: string[]): string =>
  `<round no="${no}">${items.join('')}</round>`;

export function gameXml(opts: {
  code: string;
  start?: string;
  players: PlayerSpec[];
  rounds: string[];
  /** Tournament hands state their own level: small blind, big blind, ante. */
  level?: [string, string, string];
}): string {
  const players = opts.players
    .map((p) => {
      const rake = p.rake ? ` rakeamount="${p.rake}"` : '';
      const cashout = p.cashout ? ' cashout="1" cashout_fee="€0"' : '';
      return `<player bet="${p.bet ?? '€0'}" chips="${p.chips ?? '€2'}" dealer="${p.dealer ? 1 : 0}" name="${p.name}"${rake}${cashout} seat="${p.seat}" win="${p.win ?? '€0'}"/>`;
    })
    .join('');
  return (
    `<game gamecode="${opts.code}"><general><startdate>${opts.start ?? '2026-01-01 12:00:00'}</startdate>` +
    (opts.level
      ? `<smallblind>${opts.level[0]}</smallblind><bigblind>${opts.level[1]}</bigblind><ante>${opts.level[2]}</ante>`
      : '') +
    `<players>${players}</players></general>${opts.rounds.join('')}</game>`
  );
}

export function sessionXml(opts: {
  code?: string;
  gametype?: string;
  table?: string;
  sb?: string;
  bb?: string;
  nickname?: string;
  tablesize?: number;
  currency?: string;
  /** A tournament file: no table blinds or currency in the header, a tournament code instead. */
  tournament?: { code: string; name: string };
  games: string[];
}): string {
  return (
    `<?xml version="1.0" encoding="utf-8"?>` +
    `<session sessioncode="${opts.code ?? '5000001'}"><general>` +
    `<client_version>1.0</client_version><mode>real</mode>` +
    `<gametype>${opts.gametype ?? 'Holdem NL €0.05/€0.10'}</gametype>` +
    `<tablename>${opts.table ?? 'Testville, 1'}</tablename>` +
    (opts.tournament
      ? `<tournamentcurrency>${opts.currency ?? 'EUR'}</tournamentcurrency>`
      : `<tablecurrency>${opts.currency ?? 'EUR'}</tablecurrency>` +
        `<smallblind>${opts.sb ?? '€0.05'}</smallblind><bigblind>${opts.bb ?? '€0.10'}</bigblind>`) +
    `<duration>00:11:23</duration><gamecount>${opts.games.length}</gamecount>` +
    `<startdate>2026-01-01 12:00:00</startdate><nickname>${opts.nickname ?? 'Hero'}</nickname>` +
    `<tablesize>${opts.tablesize ?? 6}</tablesize>` +
    (opts.tournament
      ? `<tournamentcode>${opts.tournament.code}</tournamentcode><tournamentname>${opts.tournament.name}</tournamentname>`
      : '') +
    `</general>${opts.games.join('')}</session>`
  );
}
