import type { ReactNode } from 'react';
import { Admin } from '../pages/Admin';
import { Charts } from '../pages/Charts';
import { Equity } from '../pages/Equity';
import { GamePlan } from '../pages/GamePlan';
import { Home } from '../pages/Home';
import { Notes } from '../pages/Notes';
import { Ranges } from '../pages/Ranges';
import { QuizPage } from '../pages/Quiz';
import { Replay } from '../pages/Replay';
import { SessionDetail } from '../pages/SessionDetail';
import { Sessions } from '../pages/Sessions';
import { Settings } from '../pages/Settings';
import { Stats } from '../pages/Stats';
import { StudyQueue } from '../pages/StudyQueue';
import { Trainer } from '../pages/Trainer';

export const GROUPS = ['Review', 'Practice', 'Tools', 'Me', 'Settings'] as const;
export type Group = (typeof GROUPS)[number];

export interface RouteDef {
  /** "/sessions/:id" style pattern. */
  path: string;
  title: string;
  /** Sidebar group; omit for pages reached only through links. */
  group?: Group;
  /** Only shown to, and reachable by, a signed-in admin (early access, plan M21.4). */
  adminOnly?: boolean;
  render(params: Record<string, string>): ReactNode;
}

/**
 * Every page of the app. Pages that do not exist yet are simply not here, so the sidebar never
 * shows a dead link; a later milestone adds its route (and nothing else needs to change).
 */
export const appRoutes: RouteDef[] = [
  { path: '/', title: 'Home', group: 'Review', render: () => <Home /> },
  { path: '/plan', title: 'Game plan', group: 'Review', render: () => <GamePlan /> },
  { path: '/sessions', title: 'Sessions', group: 'Review', render: () => <Sessions /> },
  {
    path: '/sessions/:id',
    title: 'Session',
    render: (p) => <SessionDetail id={p['id'] ?? ''} replayRoute />,
  },
  { path: '/replay/:id', title: 'Replay', render: (p) => <Replay id={p['id'] ?? ''} /> },
  { path: '/stats', title: 'Stats', group: 'Review', render: () => <Stats /> },
  { path: '/study', title: 'Study queue', group: 'Review', render: () => <StudyQueue /> },
  { path: '/notes', title: 'Notes', group: 'Review', render: () => <Notes /> },
  { path: '/train', title: 'Warm-up', group: 'Practice', render: () => <Trainer /> },
  {
    path: '/outs',
    title: 'Count outs',
    group: 'Practice',
    render: () => <QuizPage key="outs" topic="outs" />,
  },
  {
    path: '/odds',
    title: 'Odds vs outs',
    group: 'Practice',
    render: () => <QuizPage key="odds" topic="odds" />,
  },
  {
    path: '/positions',
    title: 'Positions',
    group: 'Practice',
    render: () => <QuizPage key="positions" topic="positions" />,
  },
  {
    path: '/terms',
    title: 'Poker terms',
    group: 'Practice',
    render: () => <QuizPage key="terms" topic="terms" />,
  },
  {
    path: '/hands-quiz',
    title: 'Your hands',
    group: 'Practice',
    render: () => <QuizPage key="hands" topic="hands" />,
  },
  { path: '/charts', title: 'Charts', group: 'Practice', render: () => <Charts /> },
  { path: '/ranges', title: 'Ranges', group: 'Tools', render: () => <Ranges /> },
  { path: '/equity', title: 'Equity', group: 'Tools', render: () => <Equity /> },
  { path: '/settings', title: 'Settings', group: 'Settings', render: () => <Settings /> },
  { path: '/admin', title: 'Admin', group: 'Settings', adminOnly: true, render: () => <Admin /> },
];
