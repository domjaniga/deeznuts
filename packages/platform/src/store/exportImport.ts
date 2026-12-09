import type { Hand, Session } from '@felt/core';
import { TABLE_NAMES, type Storage, type TableName } from '../storage';

const FORMAT = 'felt-export';
const VERSION = 1;

type AnyTable = {
  all(): Promise<unknown[]>;
  bulkPut(rows: unknown[]): Promise<void>;
  clear(): Promise<void>;
};
const table = (db: Storage, name: TableName): AnyTable => db[name] as unknown as AnyTable;

export interface ExportOptions {
  /**
   * Remove everything that identifies people or places: player and table names, hand and session
   * ids, notes, file paths and settings. Only sessions, hands, tags and flags are exported.
   */
  anonymise?: boolean;
}

export async function exportData(db: Storage, options: ExportOptions = {}): Promise<string> {
  let tables: Record<string, unknown[]> = {};
  for (const name of TABLE_NAMES) tables[name] = await table(db, name).all();
  if (options.anonymise) tables = anonymiseTables(tables);
  return JSON.stringify({
    format: FORMAT,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    anonymised: options.anonymise === true,
    tables,
  });
}

function anonymiseTables(tables: Record<string, unknown[]>): Record<string, unknown[]> {
  const sessions = [...(tables['sessions'] as Session[])].sort((a, b) => a.id.localeCompare(b.id));
  const hands = [...(tables['hands'] as Hand[])].sort((a, b) => a.id.localeCompare(b.id));
  const sessionId = new Map(sessions.map((s, i) => [s.id, `anon:s${i + 1}`]));
  const handId = new Map(hands.map((h, i) => [h.id, `anon:${i + 1}`]));
  const heroOf = new Map(sessions.map((s) => [s.id, s.heroName]));

  // One alias per player per session, so the same opponent keeps the same name through the session.
  const aliases = new Map<string, Map<string, string>>();
  const aliasFor = (session: string, name: string): string => {
    let map = aliases.get(session);
    if (!map) aliases.set(session, (map = new Map()));
    const known = map.get(name);
    if (known) return known;
    const alias =
      name === heroOf.get(session) ? 'Hero' : `P${String(map.size + 1).padStart(2, '0')}`;
    map.set(name, alias);
    return alias;
  };

  const outSessions = sessions.map((s, i) => ({
    ...s,
    id: sessionId.get(s.id) as string,
    table: `Table ${i + 1}`,
    heroName: 'Hero',
  }));
  const outHands = hands.map((h) => ({
    ...h,
    id: handId.get(h.id) as string,
    sessionId: sessionId.get(h.sessionId) ?? 'anon:s0',
    players: h.players.map((p) => ({ ...p, name: aliasFor(h.sessionId, p.name) })),
    actions: h.actions.map((a) => ({ ...a, player: aliasFor(h.sessionId, a.player) })),
    warnings: [],
  }));
  const tags = (tables['tags'] as { handId: string; tag: string }[])
    .filter((t) => handId.has(t.handId))
    .map((t) => ({
      id: `${handId.get(t.handId)}|${t.tag}`,
      handId: handId.get(t.handId),
      tag: t.tag,
    }));
  const flags = (tables['flags'] as { handId: string; ruleId: string }[])
    .filter((f) => handId.has(f.handId))
    .map((f) => ({
      ...f,
      id: `${handId.get(f.handId)}|${f.ruleId}`,
      handId: handId.get(f.handId),
    }));

  const out: Record<string, unknown[]> = Object.fromEntries(TABLE_NAMES.map((n) => [n, []]));
  out['sessions'] = outSessions;
  out['hands'] = outHands;
  out['tags'] = tags;
  out['flags'] = flags;
  return out;
}

const NOT_AN_EXPORT = 'This is not a Felt Lab export file.';

/** Replaces all stored data with the contents of an export. Validates first; all or nothing. */
export async function importData(db: Storage, text: string): Promise<void> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(NOT_AN_EXPORT);
  }
  const file = parsed as { format?: unknown; version?: unknown; tables?: unknown };
  if (typeof parsed !== 'object' || parsed === null || file.format !== FORMAT) {
    throw new Error(NOT_AN_EXPORT);
  }
  if (file.version !== VERSION) {
    throw new Error(
      `Unsupported export version ${String(file.version)} (this app reads version ${VERSION}).`,
    );
  }
  const tables = file.tables;
  if (typeof tables !== 'object' || tables === null) throw new Error(NOT_AN_EXPORT);
  const rows = tables as Record<string, unknown>;
  for (const name of TABLE_NAMES) {
    if (rows[name] !== undefined && !Array.isArray(rows[name])) throw new Error(NOT_AN_EXPORT);
  }
  await db.transaction(async (tx) => {
    for (const name of TABLE_NAMES) {
      const t = table(tx, name);
      await t.clear();
      const list = rows[name];
      if (Array.isArray(list) && list.length > 0) {
        await t.bulkPut(name === 'hands' ? (list as Hand[]).map(reviveHand) : list);
      }
    }
  });
}

export async function deleteAllData(db: Storage): Promise<void> {
  await db.transaction(async (tx) => {
    for (const name of TABLE_NAMES) await table(tx, name).clear();
  });
}

/**
 * JSON has no `undefined`, so a hidden card of a partially shown hand (`knownCards: [undefined, c]`)
 * is written as null; turn it back so imported hands equal the originals.
 */
function reviveHand(hand: Hand): Hand {
  if (!hand.players.some((p) => p.knownCards?.some((c) => c === null))) return hand;
  return {
    ...hand,
    players: hand.players.map((p) =>
      p.knownCards
        ? { ...p, knownCards: p.knownCards.map((c) => (c === null ? undefined : c)) }
        : p,
    ),
  };
}
