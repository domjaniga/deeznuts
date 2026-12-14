// Builds the portable Windows release zip (plan MD.0).
//   node scripts/make-release.mjs --version v0.1.0
// Options: --web <built app folder> (default apps/web/dist, built first if --web is not given)
//          --out <folder for the zip> (default release-out)
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const version = opt('version', 'dev');
const out = resolve(opt('out', 'release-out'));
let web = opt('web');

if (!web) {
  const build = spawnSync('pnpm', ['--filter', '@felt/web', 'build'], {
    stdio: 'inherit',
    shell: true,
  });
  if (build.status !== 0) process.exit(build.status ?? 1);
  web = 'apps/web/dist';
}
web = resolve(web);
if (!existsSync(join(web, 'index.html'))) {
  console.error(`No index.html in ${web}. Build the web app first.`);
  process.exit(1);
}

const name = `DeezNuts-${version}-windows`;
const stage = join(out, name);
rmSync(stage, { recursive: true, force: true });
mkdirSync(stage, { recursive: true });
cpSync(web, join(stage, 'app'), { recursive: true });
for (const f of ['serve.ps1', 'start-deeznuts.cmd', 'README.txt'])
  cpSync(resolve('release', f), join(stage, f));
// Windows scripts want CRLF line endings.
for (const f of ['serve.ps1', 'start-deeznuts.cmd', 'README.txt']) {
  const p = join(stage, f);
  const text = readFileSync(p, 'utf8').replace(/\r?\n/g, '\r\n');
  writeFileSync(p, text);
}

const zip = join(out, `${name}.zip`);
rmSync(zip, { force: true });
// Windows' own bsdtar writes zips (Git's GNU tar, first on the path in Git Bash, cannot).
const bsdtar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
const tar = spawnSync(bsdtar, ['-a', '-cf', zip, '-C', out, name], { stdio: 'inherit' });
if (tar.status !== 0) process.exit(tar.status ?? 1);
console.log(`Built ${zip}`);
