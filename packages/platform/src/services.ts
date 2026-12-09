/** Interfaces for the other platform services. Real implementations arrive with their features. */

/** API keys and tokens. Web: only through the local helper server; desktop: the OS keychain. */
export interface SecretStore {
  get(name: string): Promise<string | undefined>;
  set(name: string, value: string): Promise<void>;
  remove(name: string): Promise<void>;
}

export interface NotificationService {
  /** Resolves to false when the user has not allowed notifications. */
  notify(title: string, body: string): Promise<boolean>;
}

/** How AI requests reach the provider (M12): the helper server on web, a Rust command on desktop. */
export interface AiTransport {
  send(request: { path: string; body: unknown }): Promise<{ status: number; body: unknown }>;
}

/** Scheduled and manual backups (M20.3). */
export interface BackupService {
  /** Writes a backup and returns where it went. */
  backup(): Promise<string>;
  restore(location: string): Promise<void>;
}
