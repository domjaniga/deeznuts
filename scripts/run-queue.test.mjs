// Run with: node --test scripts/
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// Inside a git hook, GIT_DIR and friends point at the real repository; sandbox repos made by these
// tests must not inherit them (a child `git init` otherwise rewrites the real repo's config).
for (const k of Object.keys(process.env)) if (k.startsWith('GIT_')) delete process.env[k];

const lib = resolve('scripts', 'queue-lib.ps1');
const runner = resolve('scripts', 'run-queue.ps1');
const dir = mkdtempSync(join(tmpdir(), 'felt-queue-'));
const ps = (args) =>
  spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', ...args], {
    encoding: 'utf8',
  });

/** Runs PowerShell code after dot-sourcing the library; returns stdout lines. */
function lines(code) {
  const file = join(dir, `t${Math.random().toString(36).slice(2)}.ps1`);
  writeFileSync(file, `. '${lib}'\n${code}\n`, 'utf8');
  const r = ps(['-File', file]);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  return r.stdout.split(/\r?\n/).filter((l) => l !== '');
}

const queue = (text, name = 'q.md') => {
  const p = join(dir, name);
  writeFileSync(p, text, 'utf8');
  return p;
};

test('Get-NextTask returns the first unchecked task and skips ticked ones', () => {
  const q = queue('# Queue\n\n- [x] M0.1\n- [ ] M2.0\n- [ ] M2.1\n');
  assert.deepEqual(lines(`Get-NextTask -Path '${q}'`), ['M2.0']);
});

test('Get-NextTask returns nothing when everything is ticked', () => {
  const q = queue('- [x] M0.1\n- [x] M1.0\n');
  assert.deepEqual(lines(`$t = Get-NextTask -Path '${q}'; if ($null -eq $t) { 'none' }`), ['none']);
});

test('Get-NextTask ignores prose and lines that are not a plain task id', () => {
  const q = queue(
    'A line mentioning - [ ] M9.9 in prose\n- [ ] M2.1; calc\n- [ ] not-an-id\n- [ ] M3.2\n',
  );
  assert.deepEqual(lines(`Get-NextTask -Path '${q}'`), ['M3.2']);
});

test('Set-TaskDone ticks only that task and keeps CRLF and no BOM', () => {
  const q = queue('# Q\r\n\r\n- [ ] M2.0\r\n- [ ] M2.1\r\n');
  lines(`Set-TaskDone -Path '${q}' -TaskId 'M2.0'`);
  const bytes = readFileSync(q);
  assert.notDeepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  assert.equal(bytes.toString('utf8'), '# Q\r\n\r\n- [x] M2.0\r\n- [ ] M2.1\r\n');
});

test('Set-TaskDone fails for a task that is not in the queue', () => {
  const q = queue('- [ ] M2.0\n');
  const file = join(dir, 'missing.ps1');
  writeFileSync(file, `. '${lib}'\nSet-TaskDone -Path '${q}' -TaskId 'M7.7'\n`, 'utf8');
  assert.notEqual(ps(['-File', file]).status, 0);
});

test('Get-ClaudeArgs has the required flags, an invariant-culture budget and nothing dangerous', () => {
  const out = lines(`(Get-ClaudeArgs -Budget 2.5) -join ' '`)[0];
  assert.match(out, /-p/);
  assert.match(out, /--permission-mode acceptEdits/);
  assert.doesNotMatch(out, /max-turns/); // not listed by claude --help, so not used
  assert.match(out, /--max-budget-usd 2\.5\b/);
  assert.doesNotMatch(out, /dangerously/);
});

test('Get-ClaudePrompt names the task and the rules', () => {
  const p = lines(`Get-ClaudePrompt -TaskId 'M2.1'`).join('\n');
  for (const must of [
    'M2.1',
    'CLAUDE.md',
    'section 9',
    'tests first',
    'pnpm run check',
    'one commit',
    'stop',
  ]) {
    assert.ok(p.toLowerCase().includes(must.toLowerCase()), `prompt lacks: ${must}`);
  }
});

test('Test-ClaudeFlags reports flags missing from the help text', () => {
  const help = 'Options:\n  -p, --print\n  --permission-mode <mode>\n';
  assert.deepEqual(lines(`Test-ClaudeFlags -HelpText @'\n${help}\n'@`), ['--max-budget-usd']);
});

test('-DryRun names the task and the command, and changes nothing', () => {
  const q = queue('- [x] M0.1\n- [ ] M2.0\n- [ ] M2.1\n', 'dry.md');
  const logs = join(dir, 'drylogs');
  const r = ps(['-File', runner, '-DryRun', '-QueueFile', q, '-LogDir', logs, '-MaxTasks', '2']);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /M2\.0/);
  assert.match(r.stdout, /--max-budget-usd 3(\.0)?\b/);
  assert.doesNotMatch(r.stdout, /dangerously/);
  assert.equal(readFileSync(q, 'utf8'), '- [x] M0.1\n- [ ] M2.0\n- [ ] M2.1\n');
  assert.equal(existsSync(logs), false);
});

test('the runner script never pushes, switches branches or skips permissions', () => {
  const text = readFileSync(runner, 'utf8') + readFileSync(lib, 'utf8');
  for (const banned of [
    'dangerously',
    'git push',
    'git switch',
    'git checkout',
    'git reset',
    'git clean',
  ]) {
    assert.ok(!text.includes(banned), `script mentions: ${banned}`);
  }
});

test('the scripts are plain ASCII so Windows PowerShell 5.1 reads them correctly', () => {
  for (const f of [runner, lib]) {
    const bytes = readFileSync(f);
    assert.ok(
      bytes.every((b) => b < 128),
      `${f} has non-ASCII bytes`,
    );
  }
});

// End to end against a throwaway repo and a fake claude, so no real session is started.
function sandbox(mode) {
  const root = mkdtempSync(join(tmpdir(), 'felt-sandbox-'));
  const git = (...a) => {
    const r = spawnSync('git', a, { cwd: root, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  git('init', '-q', '-b', 'work');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.com');
  mkdirSync(join(root, 'docs', 'plan'), { recursive: true });
  mkdirSync(join(root, 'scripts'));
  cpSync(resolve('scripts', 'run-queue.ps1'), join(root, 'scripts', 'run-queue.ps1'));
  cpSync(lib, join(root, 'scripts', 'queue-lib.ps1'));
  writeFileSync(join(root, 'docs', 'plan', 'QUEUE.md'), '- [x] M0.1\n- [ ] M2.0\n- [ ] M2.1\n');
  writeFileSync(
    join(root, 'claude.cmd'),
    [
      '@echo off',
      'if "%1"=="--help" (echo --print --permission-mode --max-budget-usd & exit /b 0)',
      `if "%1"=="auth" (if "${mode}"=="loggedout" (echo {"loggedIn": false} & exit /b 0) else (echo {"loggedIn": true} & exit /b 0))`,
      `if "${mode}"=="hang" (ping -n 60 127.0.0.1 >nul & exit /b 0)`,
      `if "${mode}"=="commit" (echo work>>work.txt & git add work.txt & git commit -q -m "M2.0: fake" & exit /b 0)`,
      `if "${mode}"=="dirty" (echo work>>work.txt & git add work.txt & git commit -q -m "M2.0: fake" & echo more>>left.txt & exit /b 0)`,
      `if "${mode}"=="fail" (echo boom & exit /b 3)`,
      'exit /b 0',
    ].join('\r\n'),
  );
  writeFileSync(join(root, '.gitignore'), 'logs/\nclaude.cmd\n');
  git('add', '.');
  git('commit', '-q', '-m', 'init');
  return { root, git };
}
const runIn = (root, ...extra) =>
  ps([
    '-File',
    join(root, 'scripts', 'run-queue.ps1'),
    '-ClaudeExe',
    join(root, 'claude.cmd'),
    '-MaxTasks',
    '1',
    ...extra,
  ]);

test('success: HEAD moved and clean, so the task is ticked and the tick committed', () => {
  const { root, git } = sandbox('commit');
  const r = runIn(root);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(
    readFileSync(join(root, 'docs', 'plan', 'QUEUE.md'), 'utf8'),
    '- [x] M0.1\n- [x] M2.0\n- [ ] M2.1\n',
  );
  assert.match(git('log', '--format=%s', '-2'), /chore\(queue\): tick M2\.0\r?\nM2\.0: fake/);
  assert.equal(git('status', '--porcelain'), '');
  assert.ok(existsSync(join(root, 'logs', 'M2.0.log')));
});

test('stops and does not tick when claude made no commit', () => {
  const { root } = sandbox('nothing');
  const r = runIn(root);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /STOPPED at M2\.0.*No commit/);
  assert.match(readFileSync(join(root, 'docs', 'plan', 'QUEUE.md'), 'utf8'), /- \[ \] M2\.0/);
});

test('stops when the working tree is dirty after the session', () => {
  const { root } = sandbox('dirty');
  const r = runIn(root);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /not clean after the session/);
  assert.match(readFileSync(join(root, 'docs', 'plan', 'QUEUE.md'), 'utf8'), /- \[ \] M2\.0/);
});

test('stops on a non-zero exit code', () => {
  const { root } = sandbox('fail');
  const r = runIn(root);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /exited with code 3/);
});

test('refuses to run on main, and on a dirty tree at the start', () => {
  const a = sandbox('commit');
  a.git('branch', '-m', 'main');
  assert.match(runIn(a.root).stdout, /Branch is 'main'/);
  const b = sandbox('commit');
  writeFileSync(join(b.root, 'stray.txt'), 'x');
  assert.match(runIn(b.root).stdout, /working tree is not clean/);
});

test('stops with a clear message when claude lacks a required flag', () => {
  const { root } = sandbox('commit');
  writeFileSync(join(root, 'claude.cmd'), '@echo off\r\necho --print --max-budget-usd\r\n');
  assert.match(runIn(root).stdout, /does not list: --permission-mode\./);
});

test('stops with the sign-in command when claude is not logged in', () => {
  const { root } = sandbox('loggedout');
  const r = runIn(root);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /not signed in.*claude auth login/);
});

test('kills a session that runs past -TimeoutMinutes and stops', () => {
  const { root } = sandbox('hang');
  const started = Date.now();
  const r = runIn(root, '-TimeoutMinutes', '0.05');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /timed out after/);
  assert.ok(Date.now() - started < 50_000, 'should not wait for the 60 s hang');
  assert.match(readFileSync(join(root, 'docs', 'plan', 'QUEUE.md'), 'utf8'), /- \[ \] M2\.0/);
});
