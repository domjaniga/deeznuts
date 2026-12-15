/**
 * Alpha access codes (plan M21.1). A code is `DN1.<payload>.<signature>`: the payload says who it
 * is for, the signature (ECDSA P-256, WebCrypto) proves the owner issued it. The app holds only the
 * public key, so anyone can check a code but only the owner can make one. This is a soft gate for
 * inviting testers, not protection for secrets: nothing private is ever sent to a server.
 */

export type AccessRole = 'tester' | 'admin';

export interface AccessUser {
  id: string;
  name: string;
  role: AccessRole;
  /** When the code was made, ISO text. */
  issuedAt: string;
  /** After this moment the code stops working; absent means never. */
  expiresAt?: string;
}

export type VerifyResult = { ok: true; user: AccessUser } | { ok: false; reason: string };

export interface AccessKeys {
  privateKey: JsonWebKey;
  publicKey: JsonWebKey;
}

const ALGO = { name: 'ECDSA', namedCurve: 'P-256' } as const;
const SIGN = { name: 'ECDSA', hash: 'SHA-256' } as const;
const PREFIX = 'DN1';

const enc = new TextEncoder();
const b64 = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const unb64 = (text: string): Uint8Array<ArrayBuffer> => {
  const std = text.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(std + '='.repeat((4 - (std.length % 4)) % 4));
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

/** A new key pair as plain JSON, so the owner can keep the private half in a file. */
export async function generateAccessKeys(): Promise<AccessKeys> {
  const pair = await crypto.subtle.generateKey(ALGO, true, ['sign', 'verify']);
  return {
    privateKey: await crypto.subtle.exportKey('jwk', pair.privateKey),
    publicKey: await crypto.subtle.exportKey('jwk', pair.publicKey),
  };
}

/** Makes a code for someone. Owner side only: needs the private key. */
export async function signCode(
  privateKey: JsonWebKey,
  who: { id: string; name: string; role: AccessRole; expiresAt?: string },
  now: Date = new Date(),
): Promise<string> {
  const user: AccessUser = {
    id: who.id,
    name: who.name,
    role: who.role,
    issuedAt: now.toISOString(),
    ...(who.expiresAt ? { expiresAt: who.expiresAt } : {}),
  };
  const payload = b64(enc.encode(JSON.stringify(user)));
  const key = await crypto.subtle.importKey('jwk', privateKey, ALGO, false, ['sign']);
  const sig = await crypto.subtle.sign(SIGN, key, enc.encode(`${PREFIX}.${payload}`));
  return `${PREFIX}.${payload}.${b64(new Uint8Array(sig))}`;
}

/** Checks a pasted code. Never throws: a bad code comes back with a reason in plain words. */
export async function verifyCode(
  code: string,
  publicKey: JsonWebKey,
  options: { now?: Date; revoked?: readonly string[] } = {},
): Promise<VerifyResult> {
  const parts = code.replace(/\s+/g, '').split('.');
  if (parts.length !== 3 || parts[0] !== PREFIX || !parts[1] || !parts[2])
    return { ok: false, reason: 'This does not look like an access code.' };
  try {
    const key = await crypto.subtle.importKey('jwk', publicKey, ALGO, false, ['verify']);
    const valid = await crypto.subtle.verify(
      SIGN,
      key,
      unb64(parts[2]),
      enc.encode(`${PREFIX}.${parts[1]}`),
    );
    if (!valid)
      return { ok: false, reason: 'This code is not valid. Check that you copied all of it.' };
    const user = JSON.parse(new TextDecoder().decode(unb64(parts[1]))) as AccessUser;
    if (typeof user.id !== 'string' || typeof user.name !== 'string')
      return { ok: false, reason: 'This code is damaged.' };
    if ((options.revoked ?? []).includes(user.id))
      return { ok: false, reason: 'This code has been withdrawn. Ask for a new one.' };
    const now = options.now ?? new Date();
    if (user.expiresAt && now.getTime() > new Date(user.expiresAt).getTime())
      return { ok: false, reason: 'This code has expired. Ask for a new one.' };
    return { ok: true, user };
  } catch {
    return { ok: false, reason: 'This does not look like an access code.' };
  }
}
