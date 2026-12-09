import Dexie from 'dexie';
import type { FileSystem, FolderSource, Permission, SourceFile } from '../files';

/** The parts of the File System Access API this code uses, so it can be tested with fakes. */
export interface FileHandleLike {
  kind: 'file';
  name: string;
  getFile(): Promise<{ size: number; lastModified: number; text(): Promise<string> }>;
}
export interface DirectoryHandleLike {
  kind: 'directory';
  name: string;
  values(): AsyncIterable<DirectoryHandleLike | FileHandleLike>;
  queryPermission(options?: { mode: 'read' }): Promise<Permission>;
  requestPermission(options?: { mode: 'read' }): Promise<Permission>;
}

export interface HandleStore {
  put(id: string, row: { label: string; handle: DirectoryHandleLike }): Promise<void>;
  all(): Promise<{ id: string; label: string; handle: DirectoryHandleLike }[]>;
  delete(id: string): Promise<void>;
}

/** Remembers granted folders in IndexedDB; handles can be stored there but not as JSON. */
export function dexieHandleStore(name = 'felt-folders'): HandleStore {
  const db = new Dexie(name);
  db.version(1).stores({ folders: 'id' });
  const folders = db.table('folders');
  return {
    put: async (id, row) => void (await folders.put({ id, ...row })),
    all: () => folders.toArray(),
    delete: (id) => folders.delete(id),
  };
}

const MAX_DEPTH = 4;

async function listFiles(
  dir: DirectoryHandleLike,
  prefix: string,
  folderId: string,
  depth: number,
  out: SourceFile[],
): Promise<void> {
  for await (const entry of dir.values()) {
    if (entry.kind === 'file') {
      const handle = entry;
      const info = await handle.getFile();
      out.push({
        name: handle.name,
        path: `${folderId}/${prefix}${handle.name}`,
        size: info.size,
        lastModified: info.lastModified,
        read: async () => (await handle.getFile()).text(),
      });
    } else if (depth < MAX_DEPTH) {
      await listFiles(entry, `${prefix}${entry.name}/`, folderId, depth + 1, out);
    }
  }
}

class WebFolder implements FolderSource {
  constructor(
    readonly id: string,
    readonly label: string,
    private readonly handle: DirectoryHandleLike,
  ) {}

  async list(): Promise<SourceFile[]> {
    const out: SourceFile[] = [];
    await listFiles(this.handle, '', this.id, 0, out);
    return out;
  }

  async permission(request: boolean): Promise<Permission> {
    let state = await this.handle.queryPermission({ mode: 'read' });
    if (state !== 'granted' && request)
      state = await this.handle.requestPermission({ mode: 'read' });
    return state;
  }
}

export interface WebFileSystemOptions {
  /** Defaults to window.showDirectoryPicker. */
  picker?: () => Promise<DirectoryHandleLike>;
  store?: HandleStore;
  newId?: () => string;
}

/** Folder access in Chrome and Edge (File System Access API). */
export class WebFileSystem implements FileSystem {
  private readonly picker: () => Promise<DirectoryHandleLike>;
  private readonly store: HandleStore;
  private readonly newId: () => string;

  constructor(options: WebFileSystemOptions = {}) {
    this.picker =
      options.picker ??
      (() =>
        (
          globalThis as unknown as {
            showDirectoryPicker(o: { mode: 'read' }): Promise<DirectoryHandleLike>;
          }
        ).showDirectoryPicker({ mode: 'read' }));
    this.store = options.store ?? dexieHandleStore();
    this.newId =
      options.newId ??
      (() => `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`);
  }

  async pickFolder(): Promise<FolderSource | undefined> {
    let handle: DirectoryHandleLike;
    try {
      handle = await this.picker();
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return undefined;
      throw error;
    }
    const id = this.newId();
    await this.store.put(id, { label: handle.name, handle });
    return new WebFolder(id, handle.name, handle);
  }

  async restore(): Promise<FolderSource[]> {
    return (await this.store.all()).map((r) => new WebFolder(r.id, r.label, r.handle));
  }

  forget(id: string): Promise<void> {
    return this.store.delete(id);
  }
}
