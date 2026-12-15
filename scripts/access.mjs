// Owner tool for early-access codes (plan M21.3). The app holds only the public key; this tool
// holds the private one, so only you can make codes. Nothing here talks to a server.
//
//   node scripts/access.mjs keygen
//   node scripts/access.mjs issue --name "Alex" [--days 30] [--role tester|admin]
//   node scripts/access.mjs revoke --name "Alex"   (or --id <id>)
//   node scripts/access.mjs list
//
// Options: --dir <folder for the private key and issued list>  (default .access, gitignored)
//          --public <published config file>  (default apps/web/public/access.json)
// After issue/revoke, commit and publish the updated access.json (the "pages" workflow does it).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';

// Defaults are anchored to the repo, not to wherever the command is run from.
const repo = resolve(import.meta.dirname, '..');
const [command, ...rest] = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? rest[i + 1] : fallback;
};
const dir = resolve(opt('dir', join(repo, '.access')));
const publicFile = resolve(opt('public', join(repo, 'apps/web/public/access.json')));
const keysFile = join(dir, 'keys.json');
const issuedFile = join(dir, 'issued.json');

const fail = (message) => {
  console.error(message);
  process.exit(1);
};
const readJson = (file, fallback) =>
  existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : fallback;
const writeJson = (file, value) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
};

const ALGO = { name: 'ECDSA', namedCurve: 'P-256' };
const SIGN = { name: 'ECDSA', hash: 'SHA-256' };
const b64 = (bytes) => Buffer.from(bytes).toString('base64url');

function publish(keys, issued) {
  writeJson(publicFile, {
    publicKey: keys.publicKey,
    revoked: issued.filter((i) => i.revoked).map((i) => i.id),
  });
}

async function keygen() {
  // A private key inside the web app would be published with it.
  const web = join(repo, 'apps/web');
  if (!relative(web, dir).startsWith('..')) fail('Keep the private key outside apps/web.');
  if (existsSync(keysFile))
    fail(
      `Keys already exist in ${dir}. Delete them yourself to start over (all codes stop working).`,
    );
  const pair = await crypto.subtle.generateKey(ALGO, true, ['sign', 'verify']);
  const keys = {
    privateKey: await crypto.subtle.exportKey('jwk', pair.privateKey),
    publicKey: await crypto.subtle.exportKey('jwk', pair.publicKey),
  };
  writeJson(keysFile, keys);
  writeJson(issuedFile, []);
  publish(keys, []);
  console.log(`Private key saved to ${keysFile}. Keep it safe and never commit it.`);
  console.log(`Public config written to ${publicFile}.`);
}

async function issue() {
  const name = opt('name');
  if (!name) fail('Give --name "Someone".');
  const role = opt('role', 'tester');
  if (role !== 'tester' && role !== 'admin') fail('--role must be tester or admin.');
  const keys = readJson(keysFile);
  if (!keys) fail('No keys yet. Run: node scripts/access.mjs keygen');
  const issued = readJson(issuedFile, []);
  const now = new Date();
  const days = opt('days');
  const user = {
    id: randomBytes(6).toString('hex'),
    name,
    role,
    issuedAt: now.toISOString(),
    ...(days
      ? { expiresAt: new Date(now.getTime() + Number(days) * 86_400_000).toISOString() }
      : {}),
  };
  const payload = b64(new TextEncoder().encode(JSON.stringify(user)));
  const key = await crypto.subtle.importKey('jwk', keys.privateKey, ALGO, false, ['sign']);
  const sig = await crypto.subtle.sign(SIGN, key, new TextEncoder().encode(`DN1.${payload}`));
  const code = `DN1.${payload}.${b64(new Uint8Array(sig))}`;
  issued.push({ ...user, revoked: false });
  writeJson(issuedFile, issued);
  publish(keys, issued);
  console.log(
    `Code for ${name} (${role}${user.expiresAt ? `, expires ${user.expiresAt.slice(0, 10)}` : ', no expiry'}):`,
  );
  console.log(code);
}

function revoke() {
  const keys = readJson(keysFile);
  if (!keys) fail('No keys yet. Run: node scripts/access.mjs keygen');
  const issued = readJson(issuedFile, []);
  const id = opt('id');
  const name = opt('name');
  const hits = issued.filter((i) => (id ? i.id === id : name ? i.name === name : false));
  if (!id && !name) fail('Give --name or --id.');
  if (hits.length === 0) fail('No matching code found. Run: node scripts/access.mjs list');
  for (const h of hits) h.revoked = true;
  writeJson(issuedFile, issued);
  publish(keys, issued);
  console.log(`Withdrew ${hits.length} code(s). Publish ${publicFile} for it to take effect.`);
}

function list() {
  const issued = readJson(issuedFile, []);
  if (issued.length === 0) console.log('No codes issued yet.');
  for (const i of issued)
    console.log(
      `${i.id}  ${i.role.padEnd(6)}  ${i.name}  ${i.expiresAt ? `expires ${i.expiresAt.slice(0, 10)}` : 'no expiry'}${i.revoked ? '  REVOKED' : ''}`,
    );
}

const commands = { keygen, issue, revoke, list };
if (!commands[command]) fail('Usage: node scripts/access.mjs keygen | issue | revoke | list');
await commands[command]();
