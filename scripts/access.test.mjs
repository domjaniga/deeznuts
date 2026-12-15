// Run with: node --test scripts/
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const tool = resolve('scripts', 'access.mjs');
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
const node = (args) => spawnSync('node', [tool, ...args], { encoding: 'utf8', env });

// Checks a code the way the app does (ECDSA P-256 over "DN1.<payload>"), independent of the tool.
async function verify(code, publicKey) {
  const [prefix, payload, sig] = code.split('.');
  const key = await crypto.subtle.importKey(
    'jwk',
    publicKey,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['verify'],
  );
  const ok = await crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    Buffer.from(sig, 'base64url'),
    new TextEncoder().encode(`${prefix}.${payload}`),
  );
  return ok ? JSON.parse(Buffer.from(payload, 'base64url').toString()) : undefined;
}

test('AC5: keygen then issue gives a code the app accepts; revoke publishes the id', async () => {
  const work = mkdtempSync(join(tmpdir(), 'deeznuts-access-'));
  const where = ['--dir', join(work, 'keys'), '--public', join(work, 'access.json')];
  assert.equal(node(['keygen', ...where]).status, 0);

  const issued = node(['issue', '--name', 'Alex', '--days', '30', ...where]);
  assert.equal(issued.status, 0, issued.stderr);
  const code = issued.stdout.split(/\s+/).find((w) => w.startsWith('DN1.'));
  assert.ok(code);

  const config = JSON.parse(readFileSync(join(work, 'access.json'), 'utf8'));
  const user = await verify(code, config.publicKey);
  assert.equal(user.name, 'Alex');
  assert.equal(user.role, 'tester');
  assert.ok(user.expiresAt);
  assert.ok(!('d' in config.publicKey), 'the published file must not hold the private key');
  assert.deepEqual(config.revoked, []);

  assert.match(node(['list', ...where]).stdout, /Alex/);
  assert.equal(node(['revoke', '--name', 'Alex', ...where]).status, 0);
  const after = JSON.parse(readFileSync(join(work, 'access.json'), 'utf8'));
  assert.deepEqual(after.revoked, [user.id]);

  assert.match(node(['issue', '--name', 'Me', '--role', 'admin', ...where]).stdout, /admin/);
  assert.notEqual(node(['issue', '--name', 'X', '--role', 'boss', ...where]).status, 0);
  rmSync(work, { recursive: true, force: true });
});

test('AC5: refuses a private key inside the app folder and never overwrites keys', () => {
  const inApp = resolve('apps', 'web', 'public', 'keys');
  assert.notEqual(node(['keygen', '--dir', inApp]).status, 0);
  assert.equal(existsSync(inApp), false);

  const work = mkdtempSync(join(tmpdir(), 'deeznuts-access-'));
  const where = ['--dir', join(work, 'k'), '--public', join(work, 'a.json')];
  assert.equal(node(['keygen', ...where]).status, 0);
  assert.notEqual(node(['keygen', ...where]).status, 0);
  rmSync(work, { recursive: true, force: true });
});
