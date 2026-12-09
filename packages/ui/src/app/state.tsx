import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  createRescanner,
  heroNamesChanged,
  importFolders,
  runLeakRules,
  loadSettings,
  saveSettings,
  type AppSettings,
  type FolderSource,
  type ImportReport,
} from '@felt/platform';
import { useServices } from './services';

interface AppState {
  settings: AppSettings;
  updateSettings(patch: Partial<AppSettings>): Promise<void>;
  /** Saves the hero list and, if it changed, re-reads every file so the right player is the hero. */
  setHeroNames(names: string[]): Promise<void>;
  folders: readonly FolderSource[];
  addFolder(): Promise<void>;
  removeFolder(id: string): Promise<void>;
  grantAccess(id: string): Promise<void>;
  runImport(options?: {
    reimport?: boolean;
    heroNames?: readonly string[];
  }): Promise<ImportReport | undefined>;
  importing: boolean;
  lastReport: ImportReport | undefined;
  /** Bumped whenever stored data changed; pages reload when it does. */
  dataVersion: number;
  refresh(): void;
}

const StateContext = createContext<AppState | null>(null);

export function useAppState(): AppState {
  const state = useContext(StateContext);
  if (!state) throw new Error('useAppState needs an AppStateProvider');
  return state;
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const { storage, fileSystem } = useServices();
  const [settings, setSettings] = useState<AppSettings | undefined>();
  const [folders, setFolders] = useState<readonly FolderSource[]>([]);
  const [dataVersion, setDataVersion] = useState(0);
  const [lastReport, setLastReport] = useState<ImportReport | undefined>();
  const [importing, setImporting] = useState(false);
  const busy = useRef(false);

  useEffect(() => {
    void (async () => {
      setSettings(await loadSettings(storage));
      setFolders(await fileSystem.restore());
    })();
  }, [storage, fileSystem]);

  const refresh = useCallback(() => setDataVersion((v) => v + 1), []);

  const runImport = useCallback<AppState['runImport']>(
    async (options = {}) => {
      if (!settings || busy.current) return undefined;
      busy.current = true;
      setImporting(true);
      try {
        const report = await importFolders(storage, folders, {
          heroNames: options.heroNames ?? settings.heroNames,
          ...(options.reimport ? { reimport: true } : {}),
        });
        try {
          await runLeakRules(storage);
        } catch (error) {
          console.error('Leak rules failed', error);
        }
        setLastReport(report);
        refresh();
        return report;
      } finally {
        busy.current = false;
        setImporting(false);
      }
    },
    [settings, folders, storage, refresh],
  );

  const minutes = settings?.autoRescanMinutes ?? 0;
  const runImportRef = useRef(runImport);
  runImportRef.current = runImport;
  useEffect(() => {
    const rescanner = createRescanner({ run: () => runImportRef.current(), minutes });
    return () => rescanner.stop();
  }, [minutes]);

  if (!settings) return <p className="loading">Loading…</p>;

  const state: AppState = {
    settings,
    async updateSettings(patch) {
      setSettings(await saveSettings(storage, patch));
    },
    async setHeroNames(names) {
      const before = settings.heroNames;
      const saved = await saveSettings(storage, { heroNames: names });
      setSettings(saved);
      if (heroNamesChanged(before, saved.heroNames) && folders.length > 0) {
        await runImport({ reimport: true, heroNames: saved.heroNames });
      }
    },
    folders,
    async addFolder() {
      const folder = await fileSystem.pickFolder();
      if (folder) setFolders(await fileSystem.restore());
    },
    async removeFolder(id) {
      await fileSystem.forget(id);
      setFolders(await fileSystem.restore());
    },
    async grantAccess(id) {
      await folders.find((f) => f.id === id)?.permission(true);
      await runImport();
    },
    runImport,
    importing,
    lastReport,
    dataVersion,
    refresh,
  };
  return <StateContext.Provider value={state}>{children}</StateContext.Provider>;
}
