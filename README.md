# DeezNuts

A personal poker study app in the spirit of GTO Wizard, built around your own hand histories: import sessions, find the hands worth studying, replay them, calculate equity, drill your leaks, and (later) solve spots and get AI coaching.

> **Study tool only.** It works on finished hand-history files. It never reads a live table or helps during a hand.

## Status

Early development. Progress follows `docs/plan/STUDY_APP_PLAN.md` section 9 (milestone M0, M1, ...). See `CHANGELOG.md`.

## Download and run (Windows)

Anyone with access to the repo can use a release without installing anything:

1. Open the repo's **Releases** page and download `DeezNuts-<version>-windows.zip`.
2. Right-click the zip, **Properties**, tick **Unblock**, then unzip it.
3. Double-click `start-deeznuts.cmd`. Your browser (use Chrome or Edge) opens the app at
   `http://localhost:5199/`. Leave the black window open while you use it.

Your hands stay in the browser on your computer. To publish a new release:
`git tag v0.1.0 && git push origin v0.1.0`. The `release` workflow builds the zip and attaches it.
To build one locally: `node scripts/make-release.mjs --version v0.1.0` (writes `release-out/`).

## Hosting on GitHub Pages

The `pages` workflow publishes the web app whenever `main` changes. One-time setup: in the repo,
**Settings, Pages, Build and deployment, Source: GitHub Actions**. The site appears at
`https://<user>.github.io/<repo>/`. Your hands and notes stay in each visitor's own browser; the
site holds only the app. Note that a Pages site is public to anyone with the link, even when the
repo is private (unless your GitHub plan restricts Pages access), so the app code is visible too.

## Early access codes (invite testers)

Fastest way: `powershell -File scripts/go-live.ps1 -Friends "Alex,Sam"` makes your key (kept in
`~/.deeznuts-access`), an admin code for you, a 30-day code per friend, commits `access.json` and
pushes `main`. Run it again later with new names to add people. The details below are what it does.

The hosted copy can ask for an alpha code. Nothing is sent to a server: a code is signed with your
private key and the app only holds the public key, so anyone can check a code but only you can make
one. Hands and notes always stay in each tester's own browser.

```
node scripts/access.mjs keygen                       once; private key goes to .access/ (gitignored)
node scripts/access.mjs issue --name "Alex" --days 30   prints the code to send to Alex
node scripts/access.mjs issue --name "Me" --role admin  an admin code for yourself
node scripts/access.mjs revoke --name "Alex"            withdraws it
node scripts/access.mjs list
```

If you are signed in with an admin code, an **Admin** page (Settings group) does the same in the
browser: load `.access/keys.json` (kept only in that tab), issue and revoke codes, and copy the
`access.json` to publish. It keeps ids already withdrawn on the live site.

After `keygen`, `issue` or `revoke`, commit `apps/web/public/access.json` (public key and withdrawn ids
only) so the site picks it up. Without that file the app is open, as in local use. This is a soft
gate to invite and withdraw early testers, not protection for secrets. Back up `.access/keys.json`:
if it is lost, all codes stop working and you start over.

## Requirements

- Node.js >= 22 (LTS)
- pnpm (`npm install -g pnpm`)
- Git

## Quick start

```powershell
pnpm install
pnpm run check     # format, repo checks, lint, typecheck, tests
pnpm dev           # starts the web app
```

## Repository layout

```
apps/web/           Vite + React web app (PWA later); apps/desktop (Tauri) comes after M5/M7
packages/core/      pure poker logic: parser, engine, analysis, solver ... (no UI, no platform APIs)
packages/ui/        React components, design tokens, pages
packages/platform/  storage, files, secrets, notifications, AI transport interfaces
packages/content/   Learn articles, glossary, help texts, charts
docs/plan/          the plan and the test plan (source of truth)
scripts/            repo checks (e.g. no fixture data in src)
reference/          reference tools (original PowerShell parser used to validate the TypeScript one)
tests/fixtures/     anonymised sample hand histories (raw files are never committed)
```

## Data and privacy

Everything stays on your machine. Raw hand-history XML files and hand logs are git-ignored; only anonymised fixtures are committed. The optional AI coach is off by default and sends only anonymised hands you choose.

## Running tasks unattended

`scripts/run-queue.ps1` works through `docs/plan/QUEUE.md` one task at a time. Each task gets its own headless Claude Code session that follows CLAUDE.md (tests first, `pnpm run check` green, one commit). The script never pushes, never switches branches and never skips permission prompts, so a session can only run what `.claude/settings.json` allows; anything else makes it stop and explain.

**Prerequisite.** The Claude Code CLI must be installed, on PATH (or passed with `-ClaudeExe <path>`), and signed in: run `claude auth login` once (or set `ANTHROPIC_API_KEY`). The script checks this and the needed flags before it starts anything.

**Run it once by hand** (check out a work branch first, the script refuses `main`, and the working tree must be clean):

```powershell
git switch -c m2-storage
.\scripts\run-queue.ps1 -DryRun            # shows the task, the command and the worst-case cost
.\scripts\run-queue.ps1 -MaxTasks 1        # one real task, watch it
```

Defaults: `-MaxTasks 3`, `-BudgetPerTask 3.0` (USD, passed to `claude --max-budget-usd`), `-TimeoutMinutes 45` (a session still running then is killed and the run stops).

**Read a log.** `logs\<TaskID>.log` holds everything the session printed, then its stderr and the exit code. A task that was blocked ends with the session's explanation of what blocks it. Logs are git-ignored.

**Review and merge.** Every finished task is its own commit (`M2.1: ...`) followed by `chore(queue): tick M2.1`. Review with `git log --stat main..HEAD` and `git diff main...HEAD`, run `pnpm run check` yourself, then merge the branch into `main` when the milestone's "done when" holds. If the script stops, nothing is ticked: read the log, fix or reword the task, and run it again. Untick a line in `QUEUE.md` to redo a task.

**Spending cap.** The per-task limit is `-BudgetPerTask`; the worst case of one run is `MaxTasks x BudgetPerTask`. With an API key, also set a monthly spend limit in the Anthropic Console (Settings, Limits). Subscription plans have no dollar cap, only usage limits, so keep `-MaxTasks` small.

**Nightly run with Task Scheduler.** Create a task with these settings:

- General: run only when the user is logged on; do not store a password.
- Trigger: daily at 02:00.
- Action: start a program `powershell.exe`, arguments `-NoProfile -ExecutionPolicy Bypass -File "C:\path\to\hand-solver\scripts\run-queue.ps1" -MaxTasks 3 -BudgetPerTask 3.0`, start in `C:\path\to\hand-solver`.
- Conditions: start only if the computer is on AC power; tick "Wake the computer to run this task" if you want it to run while asleep.
- Settings: stop the task if it runs longer than 3 hours; do not start a new instance if one is already running.
- Leave the repo on a work branch (not `main`) before you go to bed.

## Contributing / workflow

See `CLAUDE.md` (tests first, one task per commit, `pnpm run check` must pass).
