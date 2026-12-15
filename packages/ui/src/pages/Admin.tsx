import { useEffect, useState } from 'react';
import { signCode, type AccessKeys, type AccessRole, type AccessUser } from '@felt/platform';
import { downloadText } from '../browser';

interface Issued extends AccessUser {
  revoked: boolean;
}

const isKeys = (value: unknown): value is AccessKeys => {
  const v = value as Partial<AccessKeys> | null;
  return !!v && typeof v === 'object' && !!v.privateKey && !!v.publicKey;
};

/**
 * Admin page (plan M21.4), for admin codes only. Make and withdraw alpha codes without the command
 * line. Your key file is read into memory and never stored or sent anywhere; the result is the
 * `access.json` to publish.
 */
export function Admin() {
  const [keys, setKeys] = useState<AccessKeys>();
  const [error, setError] = useState('');
  const [issued, setIssued] = useState<Issued[]>([]);
  const [name, setName] = useState('');
  const [role, setRole] = useState<AccessRole>('tester');
  const [days, setDays] = useState('30');
  const [code, setCode] = useState('');
  // Ids already withdrawn on the live site: kept, so publishing from here never re-enables them.
  const [earlier, setEarlier] = useState<string[]>([]);
  useEffect(() => {
    void fetch('./access.json', { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<{ revoked?: string[] }>) : undefined))
      .then((c) => setEarlier(c?.revoked ?? []))
      .catch(() => undefined);
  }, []);

  const published = keys
    ? JSON.stringify(
        {
          publicKey: keys.publicKey,
          revoked: [...new Set([...earlier, ...issued.filter((i) => i.revoked).map((i) => i.id)])],
        },
        null,
        2,
      )
    : '';

  async function loadKeys(file: File | undefined) {
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!isKeys(parsed)) throw new Error('not keys');
      setKeys(parsed);
      setError('');
    } catch {
      setKeys(undefined);
      setError(
        'This is not a key file. Choose the keys.json made by "node scripts/access.mjs keygen".',
      );
    }
  }

  async function issue() {
    if (!keys || name.trim() === '') return;
    const n = Number(days);
    const expiresAt =
      days.trim() !== '' && n > 0 ? new Date(Date.now() + n * 86_400_000).toISOString() : undefined;
    const id = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) =>
      b.toString(16).padStart(2, '0'),
    ).join('');
    const text = await signCode(keys.privateKey, {
      id,
      name: name.trim(),
      role,
      ...(expiresAt ? { expiresAt } : {}),
    });
    const payload = JSON.parse(
      atob(text.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/')),
    ) as AccessUser;
    setIssued((list) => [...list, { ...payload, revoked: false }]);
    setCode(text);
    setName('');
  }

  return (
    <>
      <h1>Admin</h1>
      <p>
        Make and withdraw early-access codes. Load your key file (it stays in this tab and is never
        sent anywhere), issue a code, then publish the <code>access.json</code> shown below so
        withdrawals take effect. Your key file is also what the <code>scripts/access.mjs</code> tool
        uses, so keep a backup.
      </p>
      <label>
        Key file{' '}
        <input
          type="file"
          accept="application/json,.json"
          onChange={(e) => void loadKeys(e.target.files?.[0])}
        />
      </label>
      {error && (
        <p role="alert" className="notice">
          {error}
        </p>
      )}

      {keys && (
        <>
          <h2>New code</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void issue();
            }}
          >
            <label>
              Name <input value={name} onChange={(e) => setName(e.target.value)} />
            </label>{' '}
            <label>
              Valid for (days){' '}
              <input
                inputMode="numeric"
                size={4}
                value={days}
                onChange={(e) => setDays(e.target.value)}
              />
            </label>{' '}
            <label>
              Role{' '}
              <select value={role} onChange={(e) => setRole(e.target.value as AccessRole)}>
                <option value="tester">Tester</option>
                <option value="admin">Admin</option>
              </select>
            </label>{' '}
            <button type="submit" className="primary" disabled={name.trim() === ''}>
              Issue code
            </button>
          </form>
          {code && (
            <p>
              <label>
                New code (send it to them; it is not stored anywhere)
                <br />
                <textarea aria-label="New code" readOnly rows={3} cols={60} value={code} />
              </label>
            </p>
          )}

          <h2>Issued in this session</h2>
          {issued.length === 0 ? (
            <p>
              Nothing yet. Codes you issued earlier with the command-line tool are not listed here.
            </p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Expires</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {issued.map((i) => (
                  <tr key={i.id}>
                    <td>{i.name}</td>
                    <td>{i.role}</td>
                    <td>{i.expiresAt ? i.expiresAt.slice(0, 10) : 'never'}</td>
                    <td>
                      {i.revoked ? (
                        'revoked'
                      ) : (
                        <button
                          type="button"
                          aria-label={`Revoke ${i.name}`}
                          onClick={() =>
                            setIssued((list) =>
                              list.map((x) => (x.id === i.id ? { ...x, revoked: true } : x)),
                            )
                          }
                        >
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <h2>Publish</h2>
          <p>
            Save this as <code>apps/web/public/access.json</code>, commit and publish. It holds only
            the public key and the withdrawn ids, including the ones already withdrawn on the live
            site.
          </p>
          <textarea aria-label="access.json" readOnly rows={8} cols={60} value={published} />
          <p>
            <button type="button" onClick={() => downloadText('access.json', published + '\n')}>
              Download access.json
            </button>
          </p>
        </>
      )}
    </>
  );
}
