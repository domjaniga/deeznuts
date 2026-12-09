import type { Hand, Session } from '@felt/core';
import type {
  Flag,
  GenericRecord,
  HandNote,
  HandTag,
  SettingRecord,
  SrsCardRecord,
  Storage,
  StoredFile,
  Table,
} from '../storage';
import { TABLES, TABLE_NAMES } from '../storage';

class MemoryTable<T> implements Table<T> {
  rows = new Map<string, T>();

  constructor(
    private readonly keyField: string,
    private readonly indexes: readonly string[],
  ) {}

  private keyOf(value: T): string {
    return String((value as Record<string, unknown>)[this.keyField]);
  }

  // Values are cloned both ways so callers can never change stored data by accident,
  // which is also how a real database behaves.
  get(key: string): Promise<T | undefined> {
    const row = this.rows.get(key);
    return Promise.resolve(row === undefined ? undefined : structuredClone(row));
  }
  put(value: T): Promise<void> {
    this.rows.set(this.keyOf(value), structuredClone(value));
    return Promise.resolve();
  }
  bulkPut(values: readonly T[]): Promise<void> {
    for (const v of values) this.rows.set(this.keyOf(v), structuredClone(v));
    return Promise.resolve();
  }
  delete(key: string): Promise<void> {
    this.rows.delete(key);
    return Promise.resolve();
  }
  all(): Promise<T[]> {
    return Promise.resolve([...this.rows.values()].map((v) => structuredClone(v)));
  }
  where(index: keyof T & string, value: string | number): Promise<T[]> {
    if (!this.indexes.includes(index)) {
      return Promise.reject(new Error(`"${index}" is not an indexed field`));
    }
    return Promise.resolve(
      [...this.rows.values()]
        .filter((r) => (r as Record<string, unknown>)[index] === value)
        .map((v) => structuredClone(v)),
    );
  }
  keys(): Promise<string[]> {
    return Promise.resolve([...this.rows.keys()]);
  }
  count(): Promise<number> {
    return Promise.resolve(this.rows.size);
  }
  clear(): Promise<void> {
    this.rows.clear();
    return Promise.resolve();
  }
}

/** In-memory storage: used by tests and as the reference behaviour for every adapter. */
export class MemoryStorage implements Storage {
  readonly sessions = this.table<Session>('sessions');
  readonly hands = this.table<Hand>('hands');
  readonly files = this.table<StoredFile>('files');
  readonly notes = this.table<HandNote>('notes');
  readonly tags = this.table<HandTag>('tags');
  readonly flags = this.table<Flag>('flags');
  readonly srsCards = this.table<SrsCardRecord>('srsCards');
  readonly settings = this.table<SettingRecord>('settings');
  readonly spots = this.table<GenericRecord>('spots');
  readonly solutions = this.table<GenericRecord>('solutions');

  private queue: Promise<unknown> = Promise.resolve();

  private table<T>(name: keyof typeof TABLES): Table<T> {
    const def = TABLES[name];
    return new MemoryTable<T>(def.key, def.indexes);
  }

  private tables(): Record<string, MemoryTable<unknown>> {
    const self = this as unknown as Record<string, MemoryTable<unknown>>;
    return Object.fromEntries(TABLE_NAMES.map((n) => [n, self[n] as MemoryTable<unknown>]));
  }

  transaction<T>(work: (tx: Storage) => Promise<T>): Promise<T> {
    // Transactions run one after another; a failure restores the snapshot taken at the start.
    const run = async (): Promise<T> => {
      const tables = this.tables();
      const snapshot = Object.fromEntries(
        Object.entries(tables).map(([n, t]) => [n, new Map(structuredClone([...t.rows]))]),
      );
      try {
        return await work(this);
      } catch (error) {
        for (const [n, rows] of Object.entries(snapshot))
          (tables[n] as MemoryTable<unknown>).rows = rows;
        throw error;
      }
    };
    const result = this.queue.then(run, run);
    this.queue = result.catch(() => undefined);
    return result;
  }

  close(): Promise<void> {
    return Promise.resolve();
  }
}
