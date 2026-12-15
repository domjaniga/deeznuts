import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { AccessProvider, AccessState, AccessUser } from '@felt/platform';

const AccessContext = createContext<{ user?: AccessUser; signOut(): void }>({ signOut: () => {} });

/** Who is signed in and a way to sign out; empty when the site has no gate. */
export const useAccess = () => useContext(AccessContext);

/**
 * Shows the app only to people with a valid alpha code, when the site asks for one. Without a
 * provider, or when the site publishes no key, the app is open as before.
 */
export function AccessGate({
  provider,
  children,
}: {
  provider: AccessProvider | undefined;
  children: ReactNode;
}) {
  const [state, setState] = useState<AccessState | undefined>(
    provider ? undefined : { kind: 'open' },
  );
  const [text, setText] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!provider) return;
    let live = true;
    void provider.check().then((s) => live && setState(s));
    return () => {
      live = false;
    };
  }, [provider]);

  if (!provider || state?.kind === 'open') return <>{children}</>;
  if (state === undefined) return <p className="gate-note">Checking access…</p>;
  if (state.kind === 'signedIn')
    return (
      <AccessContext.Provider
        value={{
          user: state.user,
          signOut: () => void provider.signOut().then(() => setState({ kind: 'locked' })),
        }}
      >
        {children}
      </AccessContext.Provider>
    );

  return (
    <main className="gate" id="main">
      <h1>Early access</h1>
      <p>
        DeezNuts is in early testing. Paste the access code you were sent. Your hands and notes
        never leave this browser.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void provider.signIn(text).then(async (r) => {
            if (r.ok) setState(await provider.check());
            else setMessage(r.reason);
          });
        }}
      >
        <label>
          Access code{' '}
          <input
            type="text"
            value={text}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setText(e.target.value)}
          />
        </label>{' '}
        <button type="submit" className="primary" disabled={text.trim() === ''}>
          Open
        </button>
      </form>
      {message && (
        <p role="alert" className="notice">
          {message}
        </p>
      )}
    </main>
  );
}
