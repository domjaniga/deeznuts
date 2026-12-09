import type { Hand, Session } from '@felt/core';

/**
 * Storage interface (plan M2.0/M2.1). The app only ever talks to this, so the same code runs on
 * the web (IndexedDB via Dexie today, SQLite WASM later), on desktop and in tests (memory).
 * Hand key = "<site>:<handId>".
 */

export interface StoredFile {
  /** "<folder id>/<file name>" */
  path: string;
  size: number;
  lastModified: number;
  status: 'imported' | 'skipped' | 'unsupported' | 'error';
  reason?: string;
  handsAdded: number;
  warnings: number;
  importedAt: number;
}

export interface HandNote {
  handId: string;
  text: string;
  starred: boolean;
  updatedAt: number;
}

export interface HandTag {
  /** "<handId>|<tag>" */
  id: string;
  handId: string;
  tag: string;
}

export interface Flag {
  /** "<handId>|<ruleId>" */
  id: string;
  handId: string;
  ruleId: string;
  /** Version of the rule that produced it; a changed version re-runs the rule. */
  version: number;
  severity?: number;
  street?: string;
  message?: string;
  /** bb at risk when the leak happened; used to rank the study queue. */
  bbAtRisk?: number;
  /** Index of the hero action in the hand the flag points at. */
  step?: number;
  /** Only on the per-hand marker (ruleId "_done"): the rule versions and settings the hand was last checked with. */
  done?: Record<string, string>;
}

export interface SrsCardRecord {
  id: string;
  /** Epoch ms when the card is next due. */
  due: number;
  data?: unknown;
}

export interface SettingRecord {
  key: string;
  value: unknown;
}

export interface GenericRecord {
  id: string;
  data?: unknown;
}

export interface Table<T> {
  get(key: string): Promise<T | undefined>;
  put(value: T): Promise<void>;
  bulkPut(values: readonly T[]): Promise<void>;
  delete(key: string): Promise<void>;
  all(): Promise<T[]>;
  /** Records whose indexed field equals the value. Only declared indexes can be queried. */
  where(index: keyof T & string, value: string | number): Promise<T[]>;
  keys(): Promise<string[]>;
  count(): Promise<number>;
  clear(): Promise<void>;
}

export interface Storage {
  readonly sessions: Table<Session>;
  readonly hands: Table<Hand>;
  readonly files: Table<StoredFile>;
  readonly notes: Table<HandNote>;
  readonly tags: Table<HandTag>;
  readonly flags: Table<Flag>;
  readonly srsCards: Table<SrsCardRecord>;
  readonly settings: Table<SettingRecord>;
  readonly spots: Table<GenericRecord>;
  readonly solutions: Table<GenericRecord>;
  /** All writes inside commit together or not at all (test I7). */
  transaction<T>(work: (tx: Storage) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/** Table name -> primary key field and the fields that can be queried with `where`. */
export const TABLES = {
  sessions: { key: 'id', indexes: ['site', 'start'] },
  hands: { key: 'id', indexes: ['sessionId', 'start'] },
  files: { key: 'path', indexes: [] },
  notes: { key: 'handId', indexes: [] },
  tags: { key: 'id', indexes: ['handId', 'tag'] },
  flags: { key: 'id', indexes: ['handId', 'ruleId'] },
  srsCards: { key: 'id', indexes: ['due'] },
  settings: { key: 'key', indexes: [] },
  spots: { key: 'id', indexes: [] },
  solutions: { key: 'id', indexes: [] },
} as const satisfies Record<string, { key: string; indexes: readonly string[] }>;

export type TableName = keyof typeof TABLES;
export const TABLE_NAMES = Object.keys(TABLES) as TableName[];
