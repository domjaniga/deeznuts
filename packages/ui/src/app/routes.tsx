import type { ReactNode } from 'react';
import { Home } from '../pages/Home';
import { SessionDetail } from '../pages/SessionDetail';
import { Sessions } from '../pages/Sessions';
import { Settings } from '../pages/Settings';

export const GROUPS = ['Review', 'Practice', 'Tools', 'Me', 'Settings'] as const;
export type Group = (typeof GROUPS)[number];

export interface RouteDef {
  /** "/sessions/:id" style pattern. */
  path: string;
  title: string;
  /** Sidebar group; omit for pages reached only through links. */
  group?: Group;
  render(params: Record<string, string>): ReactNode;
}

/**
 * Every page of the app. Pages that do not exist yet are simply not here, so the sidebar never
 * shows a dead link; a later milestone adds its route (and nothing else needs to change).
 */
export const appRoutes: RouteDef[] = [
  { path: '/', title: 'Home', group: 'Review', render: () => <Home /> },
  { path: '/sessions', title: 'Sessions', group: 'Review', render: () => <Sessions /> },
  { path: '/sessions/:id', title: 'Session', render: (p) => <SessionDetail id={p['id'] ?? ''} /> },
  { path: '/settings', title: 'Settings', group: 'Settings', render: () => <Settings /> },
];
