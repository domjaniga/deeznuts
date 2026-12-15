import { createContext, useContext, type ReactNode } from 'react';
import type { AccessProvider, Capabilities, FileSystem, Storage } from '@felt/platform';

/** Everything the pages need from the outside world; the web app, desktop app and tests each supply their own. */
export interface Services {
  storage: Storage;
  fileSystem: FileSystem;
  capabilities: Capabilities;
  /** Random source for drills; tests pass a seeded one. */
  random?: () => number;
  /** Who may use the app. Absent means anyone (local use, development). */
  access?: AccessProvider;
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
