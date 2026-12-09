import type { FileSystem, FolderSource } from '../files';

/** Folder access for tests and demos: each pick returns the next prepared folder. */
export class MemoryFileSystem implements FileSystem {
  private picked: FolderSource[] = [];

  constructor(private readonly available: FolderSource[]) {}

  pickFolder(): Promise<FolderSource | undefined> {
    const next = this.available.shift();
    if (next) this.picked.push(next);
    return Promise.resolve(next);
  }

  restore(): Promise<FolderSource[]> {
    return Promise.resolve([...this.picked]);
  }

  forget(id: string): Promise<void> {
    this.picked = this.picked.filter((f) => f.id !== id);
    return Promise.resolve();
  }
}
