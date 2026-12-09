/** A file inside a folder the user granted access to. */
export interface SourceFile {
  name: string;
  /** "<folder id>/<name>"; unique across folders. */
  path: string;
  size: number;
  /** Epoch ms. */
  lastModified: number;
  read(): Promise<string>;
}

export type Permission = 'granted' | 'denied' | 'prompt';

/** One granted folder (platform/files). */
export interface FolderSource {
  id: string;
  label: string;
  list(): Promise<SourceFile[]>;
  /** Re-checks (and, if `request`, asks for) access; the browser forgets grants between visits. */
  permission(request: boolean): Promise<Permission>;
}

/** Folder access for the current target. */
export interface FileSystem {
  pickFolder(): Promise<FolderSource | undefined>;
  /** Folders remembered from earlier visits (they may still need `permission(true)`). */
  restore(): Promise<FolderSource[]>;
  forget(id: string): Promise<void>;
}
