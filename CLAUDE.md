# DeezNuts: instructions for Claude Code

Personal poker study app (hand review, equity, drills, solver, coaching). **Study tool only**: it never reads live tables or helps during a hand (real-time assistance is banned by poker sites).

## Source of truth

- `docs/plan/STUDY_APP_PLAN.md`: features, architecture, **section 9 = step-by-step tasks** (M0.1, M1.4, ...), section 12 = tech stack.
- `docs/plan/STUDY_APP_TEST_PLAN.md`: every test ID (P3, N1, G6, PL2, ...) and the task → test map (section 19).
- Work through section 9 in order, one task at a time. Do not invent features that are not in the plan; if the plan is wrong or unclear, fix the plan in a `docs:` commit first.

## Workflow for every task (non-negotiable)

1. Read the task row in plan section 9 and its tests in the test plan.
2. **Write the tests first** (use the test IDs in the test name, e.g. `describe('P3: raise amounts', ...)`). Run them and see them fail for the right reason.
3. Implement the smallest thing that makes them pass. Refactor with tests green.
4. Run `pnpm run check` (format, repo checks, lint, typecheck, tests). It must be green.
5. Update in the same commit: help tips (if UI), the user guide page, `CHANGELOG.md`.
6. Commit only that task's files: `git add <files>` (never `git add -A` blindly), then commit.
7. Never commit with failing checks. Never use `--no-verify`. Never amend or force-push unless asked.

## Git

- One branch per milestone: `m0-project-setup`, `m1-parser`, `m2-storage`, ... Merge to `main` only when the milestone's "done when" holds and the user agrees.
- **Commit message format** (enforced by the commit-msg hook): `<TaskID>: <summary>` for plan tasks, e.g. `M1.4: parse raise and all-in amounts`; otherwise `docs:`, `chore:`, `fix:`, `test:`, `refactor:`, `perf:`. Body (optional) says why, and lists the test IDs covered.
- Small, reviewable commits: one task = one commit (test + implementation together is fine; a separate `test:` commit first is also fine).
- Do not push unless the user asks.

## Code rules

- TypeScript strict. No `any` without a comment explaining why. Prefer pure functions and immutable data.
- **Dependency direction:** `packages/core` (pure logic) must not import `ui`, `platform`, React, Node or Tauri APIs (lint rule, test PL2). `ui` talks to the platform only through `@felt/platform` interfaces.
- **Money is integer cents** (chips for tournaments); never floats. bb values are derived.
- **General by default:** no hardcoded site, hero nickname, table name, stakes, hand ID or file name in `src/` (check G6 enforces this). Real data lives only in `tests/fixtures`.
- **Privacy:** never commit raw hand-history XML or hand logs (see `.gitignore`); only anonymised fixtures under `tests/fixtures/anonymised/`. Never commit API keys or `.env` files.
- Public functions in `parser/`, `engine/`, `analysis/`, `solver/` have short doc comments. Comments explain _why_, not _what_.
- Fortuna format facts are in plan section 5; treat them as tested facts. Unknown input is reported, never silently dropped.

## Commands

```
pnpm install          install
pnpm run check        everything CI runs (format, repo checks, lint, typecheck, tests)
pnpm test             unit tests (vitest, all packages via turbo)
pnpm --filter @felt/core test --watch
pnpm dev              web app (apps/web)
pnpm run format       prettier --write
```

Windows / PowerShell 5.1 is the dev environment. Node >= 22, pnpm via `npm i -g pnpm`.

## Fair play

Features that compute equity, give advice or call an AI must work on imported finished hands, never on a live table. The active-table guard (plan 3.16) pauses AI features while a hand-history file is changing.
