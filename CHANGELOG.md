# Changelog

All notable changes, one entry per finished task (plan section 9). Format: `TaskID: summary`.

## Unreleased

### M0: project setup

- docs: plan, test plan and study notes added.
- M0.1/M0.2: pnpm monorepo (apps/web, packages/core, ui, platform, content), TypeScript strict, ESLint, Prettier, Vitest, Turborepo.
- M0.3: package skeletons and import-boundary lint rule (PL2).
- M0.5: static web build that runs offline.
- M1.11 (early): repo check that application source contains no fixture data (G6).

### M1: parser

- M1.0: site-independent data model, site-prefixed ids and the format adapter registry (G1, G2).
- M1.1: integer-cent money parsing and formatting, immune to the mis-decoded euro sign (P8, P13, N6).
- M1.2: card primitives with strict parsing (P14).
- M1.3: Fortuna XML reader with clear, content-free errors (P12); fast-xml-parser chosen over DOMParser (docs/decisions/0001).
- M1.5: positions for 2-10 players with dead button and missing small blind (P9, P10, P11, G3).
- M1.4: Fortuna actions with amount added per street, raise-to and all-in handling, unknown codes kept with a warning (P1, P3, P4, P5, P6, P15).
- M1.7: per-hand net = win minus the matched part of the bet, so uncalled bets are not losses; sums match table rake (N1-N5).
- M1.6: Fortuna adapter assembles full hands: streets, board, hero and shown cards, positions, nets in bb, tournament chips, hero detection and per-hand warnings (P1, P2, P7, P9, P12, G2, G5, G8).
- fix: repaired mis-encoded test files; added scripts/check-encoding.mjs (BOM and mojibake check).
- fix: a villain who shows only one card at showdown keeps it as `knownCards` instead of producing a warning (found by running the adapter on real files) (P7).
- M1.9 (part): optional local check that parses your own hand histories (FELT_REAL_DATA_DIR) and prints per-file totals; verified on 15 real files: 1,022 hands, hero net +154 cents, equal to the PowerShell parser (P16, partial).
- M1.8: per-hand invariant checks (chip conservation, one button, blind posters, duplicate cards, board length, stack limits) attached to each hand as warnings (test plan 1.4).
- fix: nets now treat dead blinds as dead money and recognise all-in cashouts; found by the invariants on real hands, see docs/decisions/0002 (N7, N8).
- M0.4: scripts/anonymise.mjs and five anonymised fixtures (no names, table names or ids; amounts, cards and structure kept).
- M1.9 (part): golden totals per fixture taken from the independent PowerShell parser; heroPlayed() so sitting-out hands do not count for the hero.
- M1.9: hand-text log (formatHandText) in the format of the PowerShell logs and scripts/parse.ts CLI; local P16 diff reproduces all 938 logged hands exactly. Partially shown cards now keep their slot (`knownCards` has undefined for a hidden card) and show as ?? in the text log.
- M1.10: seeded synthetic hand generator (2-10 players, real betting, uncalled bets, side pots, splits, rake, cash and tournament) with property tests G4/G5 over 10,000 hands. Learned from it: the site's `win` excludes a returned uncalled bet while `bet` includes it. Not generated: antes and cashouts; tournament amount format is an assumption.
- chore: unattended task queue (docs/plan/QUEUE.md, scripts/run-queue.ps1 with -DryRun, budget and stop checks) and README section.
- fix: run-queue.ps1 no longer uses `--max-turns` (not listed by the real `claude --help`); added a sign-in preflight and a per-task wall-clock timeout.
- M2.0: @felt/platform interfaces (Storage, files, secrets, notifications, AI transport, backup, capabilities), memory adapter, shared parity suite (PL3), capability checks (PL4). Decision 0003.
- M2.1: Dexie (IndexedDB) storage adapter with versioned schema; passes the same parity suite as memory; v1 to v2 upgrade keeps all data (I12).
- M2.2: importer (all folders, adapter by detect, 2-minute in-use rule, one transaction per file, dedupe by hand key, tournament marking, folder-access report, optional auto-rescan). Tests I1-I7, I10, I11, G7, G8.
- M2.3: settings store (hero nicknames, auto-rescan, units, mode) and web folder access that remembers folders and re-asks permission (I6, G8).
- M2.5: export/import/delete-all of every table, optional anonymised export (I8).
- M2.6 (logic): session summary (hands dealt, net, bb/100), cumulative bb curve, time-of-day buckets, hand sorting and filtering, checked against the golden totals (I13).
- M2.8: app shell (grouped sidebar, bottom bar on phones, hash router; pages that do not exist are not listed) (NAV1).
- M2.3 (UI): Settings page: folders, hero nicknames, units, mode, auto-rescan, export/import/delete.
- M2.4: import report component (I10).
- M2.6 (UI): Sessions list with filters and totals, Session detail with cumulative bb graph, hour chart and sortable, filterable hands table (I13). The web app now runs on IndexedDB (Dexie) and the File System Access API.
- M3.1: pure replay engine stateAt(hand, step): stacks, pot, bets in front, board by street, folded players, cards shown only at the end; decision helpers for the pause mode. Property test over every fixture hand: final stack = start + net (R1, R2, R5, R9).
- M3.2-M3.6: replayer page (table, board, seats, step/keyboard controls, action log with jump, bb/money toggle, pause-before-my-decision mode, previous/next hand), four-colour cards (R10), notes, tags and star per hand with a searchable Notes page (R3, R4, R6, R7).
- M7.1, M7.2, M7.4, M7.5 (first cut): opening-range charts from the study guide (UTG, HJ, CO, BTN, SB; validated, 169 hands each, TR1), seeded 20-hand warm-up drill with scoring and a limp option that is always wrong, spaced repetition (1, 3, 7, 16 days; a miss is due tomorrow), Warm-up page (history saved, due hands first) and a Charts page with 13x13 grids. Charts live in @felt/core for now; the content package takes them over later.
- M5.1: 7-card hand evaluator (comparable score + category); checked against all 2,598,960 five-card hands.
- M4.1-M4.3: hand strength (made hand, kicker, flush/straight draws, outs counted once; H1-H7), decision context (pot type, price, pot odds, who raised; H8) and ten leak rules L1-L10 with explanations, severities and versions. Thresholds are in bb and come from a config with per-stakes overrides (G9).
- M4.4: flags are stored per hand and re-checked only for rules whose version or thresholds changed (L11, G9); runs after every import.
- M4.5, M4.6: study queue (worst spot first: bb at risk x severity, newest on ties; filters) with a Study queue page, a hands-to-study link on Home and a Why-flagged panel in the replayer that jumps to the decision.
- M5.2, M5.3, M5.5: range text (pairs, plus, dashes, bare ranks, exact combos, random) with card removal, equity engine (exact when small, seeded random sample otherwise) and pot odds. E1-E9 pass; note E5 settles at 34.1%, not the 33% in the plan (checked by hand).
- M5.6, M5.7: Equity page with presets, price and verdict, and an Open in equity link in the replayer that fills in cards, board, pot and amount to call (R8). M5.4 (web worker) and M5.8 (spot type) are not done: the calculation takes well under a second without them.
- M3.7: decision review in the replayer. Per decision: pot odds, equity against an estimated opponent range (position plus their betting, narrowed street by street), EV of calling, and a good/bad/close verdict with a badge in the action log. Preflop first-in decisions are judged against the opening chart. A Hand review section explains why, what to do and how to spot it. Navigation: street buttons, previous/next decision, step slider. In pause mode verdicts stay hidden until answered and you cannot jump past an unanswered decision.
- M3.8: session rating and hands to review. Every hand in a session is reviewed and the session gets a grade from S to F (weighted so mistakes in big pots count more; no grade under 10 decisions), a score out of 100, a table by street (percentages count only decisions with a clear verdict) and written conclusions: weakest and strongest street, bb lost on bad calls and missed on bad folds, preflop chart misses, the leak rule that fired most, and whether a loss was variance or a win was luck. A Hands to review list ranks the costliest decisions and opens the replay at that decision (`?step=`), the hand table has a Decisions badge column and a Hands to review filter. Ratings use a fixed random seed per hand so the grade does not change between visits.
- M6.1/M6.2: stats dashboard. VPIP, PFR, limp, 3-bet, fold to 3-bet, c-bet, WTSD, W$SD and aggression factor, counted as opportunities and times done per hand (a BB check and posted blinds are not VPIP, a limp is VPIP but not PFR, 3-bet needs exactly one raise before). The Stats page shows each against a typical 6-max range from one config file, with a verdict in words and no verdict under 30 chances, plus a by-position table, a weekly trend (weeks start Monday; a session counts on the day it started) and a stakes filter.
- M17.0: tournament hands can be reviewed. Blinds rise during a tournament, so each hand now carries its own big blind (read from the posted big blind). Decision review, session rating, all-in luck, leak flags, results in bb and the replay all use it instead of the first level in the file header. Hands imported before this change keep using the session's blind: re-import tournament files to get it.
- fix: a Cash / Tournaments switch at the top of the sidebar. Tournament files imported while Cash was selected looked like they had not imported (Sessions said "No sessions yet"); the switch is now always visible and empty pages say when the other kind has sessions. Test TO0 imports a tournament file with rising blinds and walks sessions, rating and replay.
- M6.3: leak rates. Each study flag per 100 hands, overall and per week (last six on the Stats page), from the flags already stored; rules that never fired show 0.
- M5.4: equity runs in a Web Worker (in-thread fallback where there is none). Progress only goes up and ends at 100%, a seed makes Monte Carlo repeatable, and Cancel stops the job at once with no result afterwards (W1-W3). The Equity page shows a progress bar and a Cancel button. `equity()` itself is unchanged; it is now a thin wrapper over the pausable `equitySteps`.
- M5.8: the `Spot` type (hero cards, board, pot, to call, stacks, villain range), `spotFromHand` for any step of an imported hand, plain-word validation (duplicate cards, negative amounts, a range emptied by card removal) and JSON export/import (G10, G11).
- M7.3: quiz cards from reviewed hands (`quizFromHand`). One "what would you do here?" card per decision where you faced a bet, cut at that decision (no later board cards, no villain cards); the answer follows the review (call when +EV, otherwise fold; a close decision accepts both). The page that lists them comes with M7.5.
- M8.1/M8.2: all-in EV and luck. When all chips are in before the river and every live hand is known, the hero's expected result is the average over all run-outs (exact for a flop or turn all-in, 20,000 seeded samples preflop), multiway and side pots included, with rake taken off in proportion. Luck is actual minus expected. The session graph gets a dashed all-in adjusted line (the solid line stays the real result), the session page an All-in luck summary, and the replayer an All-in EV panel with each hand's equity, expected result and luck. Checked against the existing heads-up equity engine (99 v AA on Qs 9s Td is 88.4%; the test plan's 90%+ was approximate).
- M7.6: four plain-language quizzes under Practice. Count outs (count the cards that complete a draw, then turn outs into a percentage with the rule of 4 and 2 against the exact figure), Odds vs outs (work out the price of a bet, then call or fold a draw; counts only the next card unless the money is all in; a result within 2 points of the price is a close call and either answer is accepted), Positions (who is in position after the flop, who acts first before it, how many act after you, which seat is which; six-handed) and Poker terms (a 34-word plain-English glossary plus a name-the-draw question). Every hand is dealt for a named draw (flush draw, nut flush draw, open-ended, gutshot, flush plus open-ended, flush plus gutshot, two overcards, pocket pair) and checked by counting outs card by card against the evaluator, so an answer can never be wrong. Each quiz is 10 questions with an explanation after each, a list of misses, and recent scores.
- M12.1: Fortuna-style look. Dark charcoal theme with a gold accent, a navy angled seat plate, a rimmed charcoal table with a Felt Lab watermark, and solid four-colour cards (green clubs, blue diamonds, red hearts, dark spades) with white faces, after the Fortuna poker client. UX: skip-to-content link, focus moves to the page content after each navigation, visible focus rings, hover states, reduced-motion support, dark scrollbars and form controls, and tabular numbers. Quizzes: number keys pick an answer, focus moves to Next after answering so Enter carries on, right and wrong choices are marked, a progress bar, and correct or wrong feedback in colour.
