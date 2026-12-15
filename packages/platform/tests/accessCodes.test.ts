import { describe, expect, it } from 'vitest';
import { generateAccessKeys, signCode, verifyCode } from '../src/access/codes';

const NOW = new Date('2026-12-15T12:00:00Z');
const day = 86_400_000;

describe('AC1: alpha code round trip', () => {
  it('a signed code verifies and returns who it is for', async () => {
    const keys = await generateAccessKeys();
    const code = await signCode(keys.privateKey, { id: 'u1', name: 'Alex', role: 'tester' }, NOW);
    expect(code.startsWith('DN1.')).toBe(true);
    const r = await verifyCode(code, keys.publicKey, { now: NOW });
    expect(r).toMatchObject({ ok: true, user: { id: 'u1', name: 'Alex', role: 'tester' } });
  });

  it('refuses a code signed by another key, an edited payload and nonsense, with a reason', async () => {
    const a = await generateAccessKeys();
    const b = await generateAccessKeys();
    const code = await signCode(a.privateKey, { id: 'u1', name: 'Alex', role: 'tester' }, NOW);
    expect(await verifyCode(code, b.publicKey, { now: NOW })).toMatchObject({ ok: false });

    const [head, payload, sig] = code.split('.') as [string, string, string];
    const fromB64 = (s: string): string => atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    const admin = btoa(JSON.stringify({ ...JSON.parse(fromB64(payload)), role: 'admin' }))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    const forged = await verifyCode(`${head}.${admin}.${sig}`, a.publicKey, { now: NOW });
    expect(forged).toMatchObject({ ok: false });

    for (const bad of ['', 'hello', 'DN1.x', 'DN2.a.b', 'DN1..']) {
      const r = await verifyCode(bad, a.publicKey, { now: NOW });
      expect(r.ok).toBe(false);
      expect(r.ok === false && r.reason.length > 0).toBe(true);
    }
  });

  it('tolerates spaces and line breaks around a pasted code', async () => {
    const keys = await generateAccessKeys();
    const code = await signCode(keys.privateKey, { id: 'u1', name: 'A', role: 'tester' }, NOW);
    const r = await verifyCode(`  ${code.slice(0, 20)}\n${code.slice(20)}  `, keys.publicKey, {
      now: NOW,
    });
    expect(r.ok).toBe(true);
  });
});

describe('AC2: expiry and revocation', () => {
  it('refuses an expired code, accepts one with no expiry, refuses a revoked id', async () => {
    const keys = await generateAccessKeys();
    const sign = (extra: object) =>
      signCode(keys.privateKey, { id: 'u1', name: 'A', role: 'tester', ...extra }, NOW);
    const soon = await sign({ expiresAt: new Date(NOW.getTime() + 2 * day).toISOString() });
    expect((await verifyCode(soon, keys.publicKey, { now: NOW })).ok).toBe(true);
    const later = new Date(NOW.getTime() + 3 * day);
    const expired = await verifyCode(soon, keys.publicKey, { now: later });
    expect(expired).toMatchObject({ ok: false });
    expect(expired.ok === false && expired.reason).toMatch(/expired/i);

    const forever = await sign({});
    expect((await verifyCode(forever, keys.publicKey, { now: new Date('2040-01-01') })).ok).toBe(
      true,
    );

    const revoked = await verifyCode(forever, keys.publicKey, { now: NOW, revoked: ['u1'] });
    expect(revoked).toMatchObject({ ok: false });
    expect(revoked.ok === false && revoked.reason).toMatch(/withdrawn|revoked/i);
    expect((await verifyCode(forever, keys.publicKey, { now: NOW, revoked: ['other'] })).ok).toBe(
      true,
    );
  });
});
