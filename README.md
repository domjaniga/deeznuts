# Felt Lab

A personal poker study app in the spirit of GTO Wizard, built around your own hand histories: import sessions, find the hands worth studying, replay them, calculate equity, drill your leaks, and (later) solve spots and get AI coaching.

> **Study tool only.** It works on finished hand-history files. It never reads a live table or helps during a hand.

## Status

Early development. Progress follows `docs/plan/STUDY_APP_PLAN.md` section 9 (milestone M0, M1, ...). See `CHANGELOG.md`.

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

## Contributing / workflow

See `CLAUDE.md` (tests first, one task per commit, `pnpm run check` must pass).
