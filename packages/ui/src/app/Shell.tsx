import { useEffect, useRef } from 'react';
import { Logo } from '../components/Logo';
import { Link, matchPath, usePath } from './router';
import { useAccess } from './AccessGate';
import { useAppState } from './state';
import { GROUPS, type RouteDef } from './routes';

export function Shell({ routes }: { routes: readonly RouteDef[] }) {
  const path = usePath();
  const { settings, updateSettings } = useAppState();
  const access = useAccess();
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  // After a page change, move focus to the content so keyboard and screen-reader users start at the top.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    main.current?.focus();
  }, [path.split('?')[0]]);
  const visible = routes.filter((r) => !r.adminOnly || access.user?.role === 'admin');
  const match = visible
    .map((r) => ({ route: r, params: matchPath(r.path, path) }))
    .find((m) => m.params !== null);
  const groups = GROUPS.map((g) => ({
    name: g,
    routes: visible.filter((r) => r.group === g),
  })).filter((g) => g.routes.length > 0);
  return (
    <div className="shell">
      <a
        className="skip-link"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          main.current?.focus();
        }}
      >
        Skip to Content
      </a>
      <nav aria-label="Main" className="sidebar">
        <div className="brand" translate="no">
          <span className="brand-star">
            <Logo />
          </span>
          DeezNuts
        </div>
        <div role="group" aria-label="Game type" className="mode-switch">
          {(['cash', 'tournament'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={settings.mode === m}
              onClick={() => void updateSettings({ mode: m })}
            >
              {m === 'cash' ? 'Cash' : 'Tournaments'}
            </button>
          ))}
        </div>
        {groups.map((g) => (
          <div key={g.name} data-group={g.name} className="nav-group">
            <div className="nav-heading">{g.name}</div>
            {g.routes.map((r) => (
              <Link key={r.path} to={r.path} aria-current={match?.route === r ? 'page' : undefined}>
                {r.title}
              </Link>
            ))}
          </div>
        ))}
        {access.user && (
          <div className="signed-in">
            <span>Signed in as {access.user.name}</span>{' '}
            <button type="button" onClick={access.signOut}>
              Sign out
            </button>
          </div>
        )}
      </nav>
      <main className="content" id="main" tabIndex={-1} ref={main}>
        {match?.params ? (
          match.route.render(match.params)
        ) : (
          <>
            <h1>Page not found</h1>
            <p>
              <Link to="/">Go to the home page</Link>
            </p>
          </>
        )}
      </main>
    </div>
  );
}
