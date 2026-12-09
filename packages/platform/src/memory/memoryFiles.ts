import type { FolderSource, Permission, SourceFile } from '../files';

export interface MemoryFileSpec {
  name: string;
  content: string;
  lastModified: number;
}

/** A folder held in memory: stands in for a real granted folder in tests and demos. */
export class MemoryFolder implements FolderSource {
  permissionState: Permission = 'granted';
  private files: MemoryFileSpec[];

  constructor(
    readonly id: string,
    readonly label: string,
    files: readonly MemoryFileSpec[],
  ) {
    this.files = [...files];
  }

  /** Adds a file, or replaces the one with the same name (a file that grew). */
  add(file: MemoryFileSpec): void {
    this.files = [...this.files.filter((f) => f.name !== file.name), file];
  }

  list(): Promise<SourceFile[]> {
    return Promise.resolve(
      this.files.map((f) => ({
        name: f.name,
        path: `${this.id}/${f.name}`,
        size: f.content.length,
        lastModified: f.lastModified,
        read: () => Promise.resolve(f.content),
      })),
    );
  }

  permission(request: boolean): Promise<Permission> {
    if (request && this.permissionState === 'prompt') this.permissionState = 'granted';
    return Promise.resolve(this.permissionState);
  }
}
