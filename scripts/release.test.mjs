// Run with: node --test scripts/
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const serve = resolve('release', 'serve.ps1');

// A throwaway site with a secret file beside it, to prove paths cannot escape the site folder.
function site() {
  const base = mkdtempSync(join(tmpdir(), 'deeznuts-site-'));
  const root = join(base, 'app');
  mkdirSync(join(root, 'assets'), { recursive: true });
  writeFileSync(join(root, 'index.html'), '<!doctype html><title>x</title>');
  writeFileSync(join(root, 'assets', 'a.js'), 'export {}');
  writeFileSync(join(root, 'assets', 'a.css'), 'a{}');
  mkdirSync(join(root, 'sub'));
  writeFileSync(join(root, 'sub', 'index.html'), '<!doctype html><title>sub</title>');
  writeFileSync(join(base, 'secret.txt'), 'nope');
  return { base, root };
}

async function withServer(root, port, fn) {
  const child = spawn(
    'powershell',
    [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      serve,
      '-Port',
      String(port),
      '-Root',
      root,
      '-NoBrowser',
    ],
    { stdio: 'ignore' },
  );
  try {
    for (let i = 0; i < 60; i++) {
      try {
        await fetch(`http://localhost:${port}/`);
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 250));
      }
    }
    await fn();
  } finally {
    spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F']);
  }
}

test('REL1: serves files with the right type, 404s for missing files and escapes', async () => {
  const { base, root } = site();
  const port = 20000 + Math.floor(Math.random() * 20000);
  await withServer(root, port, async () => {
    const get = (p) => fetch(`http://localhost:${port}${p}`);
    const index = await get('/');
    assert.equal(index.status, 200);
    assert.match(index.headers.get('content-type'), /text\/html/);
    assert.match((await get('/assets/a.js')).headers.get('content-type'), /javascript/);
    assert.match((await get('/assets/a.css')).headers.get('content-type'), /text\/css/);
    assert.match(await (await get('/sub/')).text(), /<title>sub<\/title>/);
    assert.equal((await get('/nothing.js')).status, 404);
    // Windows' own HTTP stack may refuse these first (403); either way the file is not served.
    for (const p of ['/..%2fsecret.txt', '/assets/..%5c..%5csecret.txt', '/../secret.txt']) {
      const r = await get(p);
      assert.ok([400, 403, 404].includes(r.status), `${p} gave ${r.status}`);
      assert.doesNotMatch(await r.text(), /nope/);
    }
    const post = await fetch(`http://localhost:${port}/`, { method: 'POST' });
    assert.equal(post.status, 405);
  });
  rmSync(base, { recursive: true, force: true });
});

test('REL2: make-release builds a zip with the app, the server, the launcher and a readme', () => {
  const out = mkdtempSync(join(tmpdir(), 'deeznuts-rel-'));
  const web = join(out, 'dist');
  mkdirSync(web);
  writeFileSync(join(web, 'index.html'), '<!doctype html>');
  const r = spawnSync(
    'node',
    ['scripts/make-release.mjs', '--version', 'v9.9.9', '--web', web, '--out', out],
    { encoding: 'utf8' },
  );
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const zip = join(out, 'DeezNuts-v9.9.9-windows.zip');
  assert.ok(existsSync(zip), `missing ${zip}; found ${readdirSync(out)}`);
  const list = spawnSync(join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-tf', zip], {
    encoding: 'utf8',
  }).stdout;
  for (const f of ['app/index.html', 'serve.ps1', 'start-deeznuts.cmd', 'README.txt'])
    assert.ok(list.replaceAll('\\', '/').includes(f), `${f} missing from zip:\n${list}`);
  rmSync(out, { recursive: true, force: true });
});
