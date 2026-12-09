import { AdapterRegistry, fortunaAdapter, type FormatAdapter } from '@felt/core';
import type { FolderSource } from '../files';
import type { Storage, StoredFile } from '../storage';

/** Files changed more recently than this may still be written to by the poker client. */
export const MIN_FILE_AGE_MS = 2 * 60_000;

export type FileStatus = 'imported' | 'unchanged' | 'in-use' | 'unsupported' | 'error';

export interface FileReport {
  path: string;
  status: FileStatus;
  handsAdded: number;
  /** Hands in the file that were already stored. */
  duplicates: number;
  warnings: string[];
  reason?: string;
}

export interface ImportReport {
  files: FileReport[];
  /** Folders whose access must be granted again before they can be read (test I6). */
  foldersNeedingAccess: { id: string; label: string }[];
  filesImported: number;
  filesSkipped: number;
  sessionsAdded: number;
  handsAdded: number;
  handsUpdated: number;
  duplicates: number;
  warnings: number;
}

export interface ImportOptions {
  heroNames: readonly string[];
  registry?: AdapterRegistry;
  now?: () => number;
  minAgeMs?: number;
  /** Overwrite hands that are already stored (after a parser fix). Notes, tags and flags stay. */
  reimport?: boolean;
}

export const defaultRegistry = (): AdapterRegistry =>
  new AdapterRegistry([fortunaAdapter satisfies FormatAdapter]);

const HEAD_CHARS = 600;

/**
 * Reads every file of the given folders and stores the new hands (plan M2.2). Each file is saved
 * in one transaction, so an interrupted import never leaves half a file behind (test I7).
 * Hands are keyed "<site>:<id>", which also removes the same game appearing in two files (I4).
 */
export async function importFolders(
  db: Storage,
  folders: readonly FolderSource[],
  options: ImportOptions,
): Promise<ImportReport> {
  const registry = options.registry ?? defaultRegistry();
  const now = options.now ?? Date.now;
  const minAge = options.minAgeMs ?? MIN_FILE_AGE_MS;
  const report: ImportReport = {
    files: [],
    foldersNeedingAccess: [],
    filesImported: 0,
    filesSkipped: 0,
    sessionsAdded: 0,
    handsAdded: 0,
    handsUpdated: 0,
    duplicates: 0,
    warnings: 0,
  };

  const knownHands = new Set(await db.hands.keys());
  const knownSessions = new Set(await db.sessions.keys());

  for (const folder of folders) {
    if ((await folder.permission(false)) !== 'granted') {
      report.foldersNeedingAccess.push({ id: folder.id, label: folder.label });
      continue;
    }
    let files;
    try {
      files = await folder.list();
    } catch (error) {
      report.files.push({
        path: `${folder.id}/`,
        status: 'error',
        handsAdded: 0,
        duplicates: 0,
        warnings: [],
        reason: `Cannot list folder: ${messageOf(error)}`,
      });
      continue;
    }

    for (const file of files.sort((a, b) => a.name.localeCompare(b.name))) {
      const entry: FileReport = {
        path: file.path,
        status: 'imported',
        handsAdded: 0,
        duplicates: 0,
        warnings: [],
      };
      report.files.push(entry);
      const stored = await db.files.get(file.path);
      const sameAsBefore =
        stored !== undefined &&
        stored.size === file.size &&
        stored.lastModified === file.lastModified &&
        (stored.status === 'imported' || stored.status === 'unsupported');
      if (sameAsBefore && !options.reimport) {
        entry.status = 'unchanged';
        report.filesSkipped++;
        continue;
      }
      if (now() - file.lastModified < minAge) {
        entry.status = 'in-use';
        entry.reason = 'Changed less than 2 minutes ago; it is imported on a later rescan.';
        report.filesSkipped++;
        continue;
      }

      const record = (patch: Partial<StoredFile> & Pick<StoredFile, 'status'>): StoredFile => ({
        path: file.path,
        size: file.size,
        lastModified: file.lastModified,
        handsAdded: 0,
        warnings: 0,
        importedAt: now(),
        ...patch,
      });

      try {
        const text = await file.read();
        const adapter = registry.find(file.name, text.slice(0, HEAD_CHARS));
        if (!adapter) {
          entry.status = 'unsupported';
          entry.reason = 'Unrecognised file format.';
          await db.files.put(record({ status: 'unsupported', reason: entry.reason }));
          report.filesSkipped++;
          continue;
        }
        const result = adapter.parse(text, { heroNames: options.heroNames });
        const fresh = result.hands.filter((h) => !knownHands.has(h.id));
        const existing = result.hands.length - fresh.length;
        const toWrite = options.reimport ? result.hands : fresh;
        const newSessions = result.sessions.filter((s) => !knownSessions.has(s.id));
        const warnings = result.warnings.map((w) =>
          w.handId ? `${w.handId}: ${w.message}` : w.message,
        );

        await db.transaction(async (tx) => {
          await tx.sessions.bulkPut(result.sessions);
          await tx.hands.bulkPut(toWrite);
          await tx.files.put(
            record({ status: 'imported', handsAdded: fresh.length, warnings: warnings.length }),
          );
        });

        for (const h of toWrite) knownHands.add(h.id);
        for (const s of newSessions) knownSessions.add(s.id);
        entry.handsAdded = fresh.length;
        entry.duplicates = options.reimport ? 0 : existing;
        entry.warnings = warnings;
        report.filesImported++;
        report.sessionsAdded += newSessions.length;
        report.handsAdded += fresh.length;
        report.handsUpdated += options.reimport ? existing : 0;
        report.duplicates += entry.duplicates;
        report.warnings += warnings.length;
      } catch (error) {
        entry.status = 'error';
        entry.reason = messageOf(error);
        report.filesSkipped++;
      }
    }
  }
  return report;
}

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export interface Scheduler {
  setInterval(run: () => void, ms: number): unknown;
  clearInterval(handle: unknown): void;
}

const browserScheduler: Scheduler = {
  setInterval: (run, ms) => setInterval(run, ms),
  clearInterval: (handle) => clearInterval(handle as ReturnType<typeof setInterval>),
};

/** Optional auto-rescan while the app is open. A run never overlaps the previous one. */
export function createRescanner(options: {
  run: () => Promise<unknown>;
  minutes: number;
  scheduler?: Scheduler;
}): { stop(): void } {
  if (options.minutes <= 0) return { stop: () => undefined };
  const scheduler = options.scheduler ?? browserScheduler;
  let busy = false;
  const handle = scheduler.setInterval(() => {
    if (busy) return;
    busy = true;
    options
      .run()
      .catch(() => undefined)
      .finally(() => {
        busy = false;
      });
  }, options.minutes * 60_000);
  return { stop: () => scheduler.clearInterval(handle) };
}
