import { createContext, useContext, type ReactNode } from 'react';
import type { AiProvider, Capabilities, FileSystem, KeyValueStore, Storage } from '@felt/platform';

/** Everything the pages need from the outside world; the web app, desktop app and tests each supply their own. */
export interface Services {
  storage: Storage;
  fileSystem: FileSystem;
  capabilities: Capabilities;
  /** Optional AI review: where the user's key and AI settings live, and (in tests) a fake provider. */
  ai?: { store: KeyValueStore; provider?: AiProvider };
  /** Random source for drills; tests pass a seeded one. */
  random?: () => number;
  /** The clock; tests pass a fixed one. */
  now?: () => Date;
}

const ServicesContext = createContext<Services | null>(null);

export function ServicesProvider({
  services,
  children,
}: {
  services: Services;
  children: ReactNode;
}) {
  return <ServicesContext.Provider value={services}>{children}</ServicesContext.Provider>;
}

export function useServices(): Services {
  const services = useContext(ServicesContext);
  if (!services) throw new Error('useServices needs a ServicesProvider');
  return services;
}
