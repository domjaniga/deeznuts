import Dexie, { type Table as DexieTableType, type Transaction } from 'dexie';
import type { Storage, Table } from '../storage';
import { TABLES } from '../storage';

export interface SchemaVersion {
  version: number;
  stores: Record<string, string | null>;
  upgrade?: (tx: Transaction) => Promise<void> | void;
}

const indexSpec = (name: keyof typeof TABLES): string => {
  const def = TABLES[name];
  return [def.key, ...def.indexes].join(', ');
};

/** Schema history. Add a new entry (never edit an old one) when the tables change. */
export const SCHEMA_VERSIONS: SchemaVersion[] = [
  {
    version: 1,
    stores: Object.fromEntries(
      (Object.keys(TABLES) as (keyof typeof TABLES)[]).map((n) => [n, indexSpec(n)]),
    ),
  },
];

class DexieTable<T> implements Table<T> {
  constructor(
    private readonly table: DexieTableType<T, string>,
    private readonly indexes: readonly string[],
  ) {}
  get(key: string): Promise<T | undefined> {
    return this.table.get(key);
  }
  async put(value: T): Promise<void> {
    await this.table.put(value);
  }
  async bulkPut(values: readonly T[]): Promise<void> {
    await this.table.bulkPut([...values]);
  }
  delete(key: string): Promise<void> {
    return this.table.delete(key);
  }
  all(): Promise<T[]> {
    return this.table.toArray();
  }
  where(index: keyof T & string, value: string | number): Promise<T[]> {
    if (!this.indexes.includes(index)) {
      return Promise.reject(new Error(`"${index}" is not an indexed field`));
    }
    return this.table.where(index).equals(value).toArray();
  }
  async keys(): Promise<string[]> {
    return (await this.table.toCollection().primaryKeys()).map(String);
  }
  count(): Promise<number> {
    return this.table.count();
  }
  clear(): Promise<void> {
    return this.table.clear();
  }
}

class DexieStorage implements Storage {
  readonly sessions: Table<never>;
  readonly hands: Table<never>;
  readonly files: Table<never>;
  readonly notes: Table<never>;
  readonly tags: Table<never>;
  readonly flags: Table<never>;
  readonly srsCards: Table<never>;
  readonly settings: Table<never>;
  readonly spots: Table<never>;
  readonly solutions: Table<never>;

  constructor(private readonly db: Dexie) {
    const t = (name: keyof typeof TABLES): Table<never> =>
      new DexieTable(db.table(name), TABLES[name].indexes) as unknown as Table<never>;
    this.sessions = t('sessions');
    this.hands = t('hands');
    this.files = t('files');
    this.notes = t('notes');
    this.tags = t('tags');
    this.flags = t('flags');
    this.srsCards = t('srsCards');
    this.settings = t('settings');
    this.spots = t('spots');
    this.solutions = t('solutions');
  }

  transaction<T>(work: (tx: Storage) => Promise<T>): Promise<T> {
    const names = (Object.keys(TABLES) as string[]).filter((n) =>
      this.db.tables.some((x) => x.name === n),
    );
    return this.db.transaction('rw', names, () => work(this as unknown as Storage));
  }

  async close(): Promise<void> {
    this.db.close();
  }
}

/** IndexedDB-backed storage. `versions` is only overridden in migration tests. */
export async function openDexieStorage(
  name: string,
  versions: readonly SchemaVersion[] = SCHEMA_VERSIONS,
): Promise<Storage> {
  const db = new Dexie(name);
  for (const v of versions) {
    const version = db.version(v.version).stores(v.stores);
    if (v.upgrade) version.upgrade(v.upgrade);
  }
  await db.open();
  return new DexieStorage(db) as unknown as Storage;
}
