# Test plan: poker study app ("Felt Lab")

This goes with `STUDY_APP_PLAN.md`. Every milestone (M1–M9) is "done" only when its tests here pass.

**Test levels**
- **Unit** (Vitest): parser, evaluator, equity, ranges, stats, leak rules, solver. Fast, run on every save.
- **Fixture / golden** tests: the real Fortuna XML files (15 cash tables from 6–8 Dec + tournament files), copied into `/tests/fixtures`, with opponent names anonymised. Expected outputs are checked in as JSON ("golden files").
- **Property / random** tests: thousands of random inputs checked against invariants (e.g. chips are conserved).
- **E2E / UI** (Playwright): real browser flows such as import, replay and quiz.
- **Performance** tests: time and memory budgets.
- **Manual** checklist: things that need eyes (look, feel, phone layout).

Run order: `npm test` (unit + fixtures + property, under 60 s) on every change, then `npm run e2e` before each milestone sign-off.

Each test ID below belongs to a task in `STUDY_APP_PLAN.md` section 9. Section 19 maps tasks to tests. Section 18 covers UI/UX, help tips and documentation (including the later UX review with Claude). Section 15 covers Phase 5 (navigation, player profile, daily practice, AI coach); section 16 covers Phase 6 (emotion notes, Focus, Learn library); section 17 covers Phase 7 (insights, trainers, cash/tournament, routines, playbook, backup, hand packs). Section 14 checks that the app is general (future sessions, any table, any stakes, typed-in spots), not tied to the hands used as test data.

---

## 0. Project setup (M0)
| ID | Test | Expected |
|---|---|---|
| T1 | `npm test` with one smoke test | Passes |
| T2 | `npm run check` (lint + type check + unit) | Exits 0 on a clean tree; fails when a deliberate type error is added |
| T3 | Playwright smoke: open the app | Title visible, no console errors |
| T4 | Anonymiser on the fixture files | No original opponent name left in any fixture; hero name kept; the same name gets the same alias in every file; per-file totals (1.3) unchanged |
| REL1 | Release server | `serve.ps1` serves files with the right content type, 404s for a missing file and for `../` escapes, and only on localhost |
| REL2 | Release zip | `make-release.mjs` produces a zip holding `app/index.html`, `serve.ps1`, `start-deeznuts.cmd` and `README.txt`, named with the version |
| AC1 | Code round trip | A signed code verifies and returns its name, id, role and expiry; a code signed with another key, an edited payload and a malformed string are all refused with a reason |
| AC2 | Expiry and revocation | An expired code is refused; a revoked id is refused; no expiry means it never expires |
| AC3 | Gate | With a public key configured the app shows the code screen, a good code opens it and is remembered after a reload, a bad code shows a message and stays locked; with no key configured there is no gate |
| AC4 | Revocation reaches users | A remembered code whose id appears in a newly loaded revoked list is locked out at the next start |
| AC5 | Owner tool | keygen then issue gives a code the app accepts; revoke adds the id to the list; the private key file is never inside the app folder |
| AC6 | Admin page | Only a signed-in admin sees it; loading the private key lets it issue a code that verifies; revoking updates the downloadable access.json |
| GP1 | Game plan ranking | A frequent severe leak outranks a rare mild one; at most three priorities; a rule with fewer than 3 flags and a stat with fewer than 30 chances never appear; the "big pot" info rule never appears; an out-of-band stat gets a tip matching its direction |
| GP2 | Game plan edge cases | No hands gives an empty plan with no priorities; under 100 hands adds a small-sample caution; tournament and cash get different reminders |
| GP3 | Game plan page | Shows the priorities from imported fixtures with their evidence, an empty-state message with no data, and the copy button puts the plan as text on the clipboard |
| T5 | `npm run build` + preview with the network off | App loads and works offline |

---

## 1. Parser (M1)

### 1.1 Format rules (unit, small hand-written XML snippets)
| ID | Test | Expected |
|---|---|---|
| P1 | Round 0 blinds, rounds 1–4 streets | Actions land on the right street |
| P2 | Board `<cards>` at the **end** of round 2/3/4 | Flop 3 cards, turn 1, river 1, in order |
| P3 | Action type 23 (raise) | `toAmount` = sum; amount added = sum − already in for the street |
| P4 | Action type 7 (all-in) | Amount **added** = sum; `allIn = true`; to-amount computed |
| P5 | Types 0/1/2/3/4/5 | fold, SB, BB, call, check, bet |
| P6 | Unknown action type (e.g. 99) | Kept as `unknown`, a warning in the import report, no crash |
| P7 | Hidden cards `X X` | `cards` undefined, not "XX" |
| P8 | Currency text `€0.25` **and** mis-decoded `â‚¬0.25` | Both parse to 0.25 |
| P9 | Hand with no SB posted / dead button | Positions still correct |
| P10 | 2 to 10 players, non-contiguous seats | Positions match the table in G3 for each size |
| P11 | Heads-up | BTN is also SB |
| P12 | Corrupt / truncated XML | Clear error for that file; other files still import |
| P13 | Money is stored as integer cents | `€0.25 + €0.50` = 75 cents; no float drift when summing 1,000 hands |
| P14 | Card notation | Every card string in the fixtures maps to one of the 52 cards; an invalid card gives an error, not a wrong card |
| P15 | Amount added per action on one street | Bet 0.10, raise to 0.30, re-raise to 0.90, call: each player's added amount and street total are correct |

### 1.2 Money / net (unit + fixtures)
| ID | Test | Expected |
|---|---|---|
| N1 | **Uncalled bet returned** (KQ €1 overbet, Dec 6) | Net = win − min(bet, max opp bet); not −0.84 |
| N2 | Split pot | Each winner gets the right share; hero net correct |
| N3 | Rake | `win` already net of rake; rake stored separately |
| N4 | Multiway all-in with side pot | Hero net correct for main and side pot |
| N5 | Auto top-up between hands | Session net = sum of hand nets, **not** chipsout − chipsin |
| N6 | Net in bb uses **that file's** big blind | NL2 / NL4 / NL10 all correct |
| N7 | **Dead blind** (a joining player posts 6 on a 2/4 game: 4 live + 2 dead) | The dead 2 is lost, not refunded; the hand balances (found on real data, see decision 0002) |
| N8 | **All-in cashout** (cashout="1" on a player row) | Player.cashout set; nets are win minus matched bet; the table-wide conservation check is skipped for that hand (the site is a counterparty) |

### 1.3 Golden totals from the real files (fixtures)
These are the hand-by-hand totals already computed with the PowerShell parser. The app must match them to the cent.

| File | Table | Hero hands | Net € |
|---|---|---|---|
| 8762045462 | Fortuna .02/.04 II | 60 | +1.26 |
| 8762120330 | Benodet | 102 | −8.08 |
| 8762246722 | Bijeljina (1 game) | 0 | 0.00 |
| 8762243884 | Halblech | 14 | −0.12 |
| 8762246936 | Bijeljina | 73 | +1.58 |
| 8762313304 | Dobric | 35 | +2.55 |
| 8762326809 | Zerrenthin | 259 | −3.57 |
| 8762422720 | Fortuna .02/.04 | 35 | −1.42 |
| 8762642063 | Biebern | 97 | +0.54 |
| 8762657702 | Mireval | 42 | −0.55 |
| 8762673918 | Naantali | 13 | −2.32 |
| 8762699863 | Brickeln | 98 | −1.16 |
| 8762717656 | Vallet | 48 | +18.24 |
| 8763000584 | Lovrin | 23 | −0.43 |
| 8763010263 | Lint | 39 | −4.98 |

Specific hands to golden-check (action line + net):
- 12695138287, 77 vs A6s: −€3.36 / −84 bb
- 12694067478, 99 vs AA: +€7.51 / +75.1 bb
- 12694107792, 22 vs JT: −€4.15 / −41.5 bb
- 12693991092, A3s Naantali: ≈ −100 bb

| ID | Test | Expected |
|---|---|---|
| P16 | Hand-by-hand diff against the PowerShell parser | For every fixture hand, the CLI output (hero cards, position, action lines, net) equals the matching hand in `hand_log_*.txt` |

### 1.4 Invariants (property tests over all fixture hands)
- **Chip conservation:** sum of all players' net + rake = 0 (± €0.005). Skipped for hands where a player took an all-in cashout (N8).
- Every hand has exactly one BTN; SB/BB posted by the right seats.
- No card appears twice in a hand (board + all known hole cards).
- Board length is 0, 3, 4 or 5.
- Street pot never decreases; nobody bets more than their starting stack.
- Parsing the same file twice gives identical output (deterministic).

---

## 2. Import and storage (M2)
| ID | Test | Expected |
|---|---|---|
| I1 | Pick the folder, import all files | Counts per file match 1.3 |
| I2 | **Rescan with no new files** | 0 hands added |
| I3 | Add one new file, rescan | Only that file's hands added |
| I4 | Same game in two files (Bijeljina 8762246722 + 8762246936) | No duplicate `gamecode` |
| I5 | Tournament file mixed in | Marked as tournament, excluded from cash stats |
| I6 | Folder permission revoked / browser restarted | Clear "re-grant access" prompt, no data loss |
| I7 | Close the tab mid-import | Next start: no half-imported hands (transaction per file) |
| I8 | Export data → delete all → import the export | Identical hands, notes and tags |
| I9 | Network check | **No network requests** during import or use (Playwright network log is empty except the app's own files). With AI switched on, the only extra requests go to the local helper server (`127.0.0.1`), and only after an AI button is pressed (see AI2, AI10) |
| I10 | Import report | Shows files read, hands added, hands skipped with the reason, and parser warnings; numbers match what's in the database |
| I11 | File changed less than 2 minutes ago | Skipped and reported as "still in use"; imported on the next rescan |
| I12 | Database upgrade v1 → v2 (test migration) | Hands, notes, tags, flags and quiz cards all kept |
| I13 | Sessions page (E2E) | 15 cash sessions listed with the nets from 1.3; the cumulative graph's last point = total net in bb; filters by stakes/date work |

---

## 3. Hand evaluator and equity (M5)

### 3.1 Evaluator (unit)
- All 9 hand categories are ranked correctly: high card < pair < two pair < trips < straight < flush < full house < quads < straight flush.
- Edge cases: **wheel A-2-3-4-5** (5-high, loses to 6-high straight); **broadway**; flush vs flush by kickers; two pair with the best kicker from the board; **board plays** (split); full house picks the best trips (e.g. JT on T-T-2-J-A beats 22 with T-T-2: the 22-vs-JT hand).
- **Exhaustive check:** all 2,598,960 five-card hands produce the known category counts (straight flush 40, quads 624, full house 3,744, flush 5,108, straight 10,200, trips 54,912, two pair 123,552, pair 1,098,240, high card 1,302,540).
- 7-card: all 133,784,560 seven-card hands give the known category counts (run as a slow test, nightly only).

### 3.2 Equity reference values
Tolerance: Monte Carlo ±0.6 percentage points at 40k samples; exact enumeration must match to 0.1.

| ID | Spot | Expected equity (hero) |
|---|---|---|
| E1 | AA vs KK preflop | ≈ 82% |
| E2 | AKo vs 22 preflop | ≈ 47% |
| E3 | JJ vs {KK+} preflop | ≈ 18.5% |
| E4 | AQo vs 88 on Jh 3c 6h 2d (turn) | ≈ 13.6% (exact) |
| E5 | 77 vs {88+, AQ+} preflop | ≈ 33% |
| E6 | Any hand vs itself suited the same way | 50% (split) |
| E7 | Hero already has the nuts on the river | 100% |
| E8 | River, hero drawing dead | 0% |
| E9 | Range vs range symmetry | equity(A vs B) + equity(B vs A) = 100% (splits counted half each), within tolerance |

- Exact enumeration and Monte Carlo agree within tolerance for 200 random spots.
- Card removal: villain range combos that share a card with hero/board are removed (AA vs {AA}: only 1 combo left).
- A range that is empty after card removal shows a clear message, not NaN.

### 3.3 Range parser (unit)
| Input | Combos |
|---|---|
| `AA` | 6 |
| `AKs` | 4 |
| `AKo` | 12 |
| `AK` | 16 |
| `QQ+` | 18 |
| `22-66` | 30 |
| `ATs+` | 16 |
| `KQs, AQo+` | 4 + 24 = 28 |
| `random` / `any` | 1326 |
| `Ah Kh` (with space) | 1 |
| Garbage `XYZ` | error message naming the bad token |

Round trip: format(parse(x)) gives an equivalent range for 100 random ranges.

### 3.4 Pot odds
- Pot incl. bet €1.00, to call €0.50: need 0.5 / 1.5 = **33.3%**.
- To call 0: "free, check".
- Verdict: equity ≥ need → Call, else Fold; exactly equal shows "break-even".

### 3.5 Hand-strength classifier (used by the leak finder, M4.1–M4.2)
| ID | Hand / board | Expected |
|---|---|---|
| H1 | AQo on Jh 3c 6h (the AQ vs 88 hand) | No pair; **backdoor** flush draw only; no real draw |
| H2 | T9 on K-J-2 / T9 on Q-J-3 / T9 on J-8-2 | Gutshot (4 outs) / open-ended (8) / open-ended (8) |
| H3 | Ah 5h on Kh 7h 2c | Nut flush draw, 9 outs |
| H4 | 22 on Ts Td 2s | Full house |
| H5 | AK on A-7-2 / KJ on A-K-5 / 77 on Q-T-5 | Top pair top kicker / second pair / underpair |
| H6 | 99 on Q-9-T | Set |
| H7 | Outs with flush draw + open-ended straight draw | 15 outs, not 17 (overlapping cards counted once) |
| H8 | Decision context on fixture hands | 12695166398: 3-bet pot, hero faces a flop raise, price computed right; 12695121912: limped pot, hero is not the preflop raiser |

### 3.6 Workers
| ID | Test | Expected |
|---|---|---|
| W1 | Cancel a running equity or solver job | Stops within 1 s; no result posted after cancel |
| W2 | Progress events | Strictly increasing, ending at 100% |
| W3 | Seeded Monte Carlo | Same seed → identical result; different seeds within tolerance of each other |

---

## 4. Replayer (M3)
| ID | Test | Expected |
|---|---|---|
| R1 | Step forward/back through each of the 17 study hands | Pot, stacks and board are right after every action |
| R2 | Final stacks after the last action | = start stack + net for every player |
| R3 | "Pause before my decision" mode | Next action hidden until hero answers |
| R4 | bb ↔ € toggle | All numbers switch; bb uses that hand's blind |
| R5 | Shown cards appear only at showdown | Never revealed earlier in the replay |
| R6 | Keyboard ← → and Home/End | Work; focus not lost |
| R7 | Notes, tags, ★ | Saved, survive a reload, searchable |
| R8 | "Open in equity" | Calculator pre-filled with hero cards, board at that point, pot and to-call |
| R9 | Property over **all** fixture hands: `stateAt(last step)` | Every player's stack = start stack + net; the pot is fully paid out |
| R10 | Card component | Spades grey, hearts red, diamonds blue, clubs green (same colours as the calculator) |

---

## 5. Leak finder (M4)
**Recall test:** each of the 17 hands in `STUDY_HANDS.md` is flagged by the expected rule.

| Hand | Expected flag |
|---|---|
| 12695138287 (77 calls 84 bb jam) | Big preflop call outside strict range |
| 12693048933 (JJ 4-bets a limp-reraise) | Big preflop all-in / 4-bet vs limp-reraise |
| 12692046692 (QQ limp) | Open-limp |
| 12693991092 (A3s) | 4/5-bet pot stack-off with weak hand |
| 12694154026 (T8s) | River call with no pair |
| 12695166398 (AJo) | Called a raise with ace-high |
| 12695121912 (J7o) | Donk-lead as preflop caller |
| 12695127027 (QJo) | Barrel with no pair after being called |
| 12693077701 (KK) | Folded getting > 8:1 **and** small 3-bet sizing |
| 12694107792 (22 vs JT) | Pot ≥ 50 bb (cooler, not "mistake") |

**Precision test:** on 100 randomly sampled small-pot hands, hand-checked, false flags are below 10%.

**Per-rule unit tests:** each rule gets one hand-made hand that must be flagged and one that must not.
| ID | Rule | Must flag | Must NOT flag |
|---|---|---|---|
| L1 | Big preflop call (≥ 40 bb) outside the strict range | 77 calls an 84 bb jam | AA or KK calls a jam |
| L2 | 4-bet/5-bet pot stack-off with a weak hand | A3s gets it in after a 5-bet | QQ+/AK gets it in |
| L3 | River call with no pair | Ten-high calls a river bet | Middle pair calls a river bet |
| L4 | Called a raise with ace-high or a gutshot only | AJo calls a flop raise on 3-7-3 | Nut flush draw calls getting the right price |
| L5 | Barrel with no pair / weak pair after being called | QJ high bets the turn into a caller | Top pair bets the turn |
| L6 | Open-limp | First in, hero limps QQ | BB checks after limps |
| L7 | 3-bet/4-bet smaller than 2.5x | 3-bet to 1.7x | 3-bet to 3x |
| L8 | Folded getting better than 8:1 | Fold to a min-raise into a big pot | Fold getting 2:1 |
| L9 | Donk-lead as the preflop caller | BB caller leads the flop into the raiser | Preflop raiser c-bets |
| L10 | Pot ≥ 50 bb | 50 bb pot | 49 bb pot |
| L11 | Rule version bump | All stored hands re-checked; old flags of that rule replaced, other rules untouched | n/a |

Other checks:
- Each flag carries an explanation text and the numbers it used (bb at risk, price).
- Study queue ordering: bb at risk × severity, ties broken by date.
- **Good plays are not flagged as mistakes:** 12694067478 (99 set vs AA), 12694093220 (99 set), 12694144758 (A3s bluff-catch).

---

## 6. Stats (M6)
- Build a tiny fixture of 10 hand-made hands where VPIP, PFR, 3-bet, c-bet, WTSD and W$SD are counted by hand; the app must match exactly.
- Definitions are tested explicitly: **BB check is not VPIP**; posting blinds is not VPIP; a limp is VPIP but not PFR; 3-bet opportunity only when facing exactly one raise.
- Real-file sanity check: VPIP/PFR per session within 0.5 points of the PowerShell stats from earlier reviews.
- bb/100 = net bb / hands × 100, on a known fixture.

| ID | Test | Expected |
|---|---|---|
| ST1 | Weekly buckets | A session that crosses midnight belongs to the day it started; weeks start on Monday |
| ST2 | Leak rate | Flags of a rule / hands × 100, per week, on a fixture with known counts |
| ST3 | Healthy-range bands | A stat inside the band shows green, outside shows a warning; the band values come from one config file |

### Range grid and library (M6.4–M6.5)
| ID | Test | Expected |
|---|---|---|
| RG1 | Click and drag paint | Painted cells match the dragged rectangle; counter: AA = 6, AKs = 4, AKo = 12, full grid = 1326 |
| RG2 | Weights | 50% on AKo counts as 6 combos |
| RG3 | Grid ↔ text | Painting `QQ+, AKs` and reading the text back gives the same range |
| RG4 | Saved ranges | Survive a reload; a duplicate name asks before overwriting |

---

## 7. Trainer and quiz (M7)
- Preflop chart lookup: every one of 169 hand classes in every position returns an action (no gaps).
- Drill answers are scored against the chart; mixed-frequency hands accept either action.
- Quiz cards from flagged hands: the question shows only info available **at that decision** (no future cards, no villain cards).
- Spaced repetition: wrong answer → due tomorrow; right streaks → interval grows (1, 3, 7, 16… days); dates simulated with a fake clock.
- A 20-question session completes; the score and history are saved.
- **TR1:** every chart file passes schema validation (positions, spots, 169 hands, frequencies 0–100 that sum to 100 per hand).

---

## 8. All-in EV (M8)
- For each fixture hand that went all-in before the river, EV = equity at all-in × pot − hero investment.
- Equity computed by **exact enumeration** (1 or 2 cards to come; preflop uses MC with tight tolerance).
- Known check: 99 vs AA on Qs-9c-Td all-in on the flop: hero is a big favourite (≈ 90%+), EV positive; "luck" = actual − EV.
- Sum of luck over many hands is shown, never mixed into the real result.
- **EV4:** the "all-in adjusted" line equals the real line for every hand without an all-in before the river.
- **EV5:** multiway all-in (3 players): equities of all live hands sum to 100% and side pots are handled.

---

## 9. Solver (M9)

### 9.1 Correctness on known games
| ID | Game | Known answer |
|---|---|---|
| S1 | **Kuhn poker** | Game value for player 1 = −1/18; equilibrium frequencies within 1% |
| S2 | **Leduc hold'em** | Exploitability converges below 0.01 |
| S3 | **Toy river:** polarised bettor (nuts or air) vs bluff-catcher, pot 1, bet 1 | Bettor bluffs 1/3 of the time (bluff:value = 1:2); caller calls 50% (MDF = pot / (pot + bet)) |
| S4 | Same with bet = 0.5 pot | Bluff fraction 1/4 of the betting range; call 2/3 |
| S5 | Range vs identical range, river, only check allowed | EV split 50/50 |
| S6 | Hero has the nuts every time | Never folds; always bets/raises when allowed |
| S7 | Tree builder | For two small configs (1 bet size, no raise; 1 bet size, 1 raise), the nodes match a hand-written list; all-in caps bets at the effective stack |
| S8 | Showdown ranking used by the solver | Equals the evaluator's result for every combo pair on 20 random rivers |

### 9.2 Solver quality and limits
- Exploitability is displayed and goes **down** as iterations go up (monotone trend over checkpoints).
- Stops at the target (e.g. < 0.5% of the pot) or at the time limit, whichever is first.
- Strategy frequencies of every hand sum to 100% at every node.
- Card removal is respected (no impossible combos in the strategy).
- Same input + same seed gives the same output.
- Cancel button stops the worker within 1 s; UI never freezes.

### 9.3 Build-vs-integrate check (start of Phase 3)
If an open-source solver is integrated instead: run S3–S6 against it, compare speed and memory with our own, and record the licence decision.

---

## 10. Performance budgets
| What | Budget |
|---|---|
| Import 15 files / ~1,000 hands | < 3 s |
| Import 50,000 hands | < 60 s, memory < 500 MB |
| Equity: 40k MC, hand vs range | < 1 s |
| Equity: exact on the turn | < 200 ms |
| Session list / stats page with 50k hands | renders < 1 s |
| River solve (2 bet sizes, ~200 combos each) | to 0.5% exploitability in < 20 s |
| App first load | < 2 s |

---

## 11. UI / manual checklist
- 4-colour deck matches the calculator (spades grey, hearts red, diamonds blue, clubs green).
- Works at 1920×1080 and on a phone (375 px wide) for the quiz and trainer.
- Keyboard-only use for the replayer and quiz.
- Text readable (contrast), no layout overflow with 6 long player names.
- Dark theme by default.
- Error messages are plain language ("This file isn't a Fortuna hand history").

## 12. Fair-play / safety checks
- The app **never** reads files that are still being written (skip files changed in the last 2 minutes, or only after the table is closed).
- No feature reads the poker client's screen or memory, and no overlay.
- The documentation and the Settings page state "for study after sessions only".

---

## 13. Regression process
- Every bug found gets a test **before** the fix (the bugs we already hit become tests: uncalled bet net, € mis-decoding, per-file big blind, auto top-up totals, "Ah Kh" with a space).
- New Fortuna files that break the parser get anonymised and added to `/tests/fixtures`.
- The golden totals in 1.3 are re-checked on every build.

---

## 14. Generality tests (works on future games, any table, typed-in spots)
The real files from 6–8 Dec prove the parser is right on real data. These tests prove the app is **not limited** to those hands.

| ID | Test | Expected |
|---|---|---|
| G1 | Format adapter interface | A test-only dummy adapter (minimal text format) is registered; its files import, replay, get stats and flags with **no change** outside its own folder |
| G2 | Format detection | Fortuna XML → Fortuna adapter; dummy file → dummy adapter; unknown file → "unsupported format" in the import report, no crash |
| G3 | Positions for every table size | See the table below, for each size with random seat numbers and button positions |
| G4 | Synthetic hands (generator) | 10,000 random legal hands (2–10 players, random stakes, antes, all-ins, side pots, cash and tournament) parse with no errors; all invariants in 1.4 hold; parsed nets equal the generator's known nets |
| G5 | Any stakes and units | NL2, NL200, €0.25/€0.50 and a tournament with 10,000-chip stacks and antes: amounts and bb nets correct; tournament chips never added to € totals |
| G6 | No fixture data in the app code | The check fails if `src/` contains a fixture hand ID, a player name (real or alias), the hero's nickname, or a fixture file name |
| G7 | Future sessions | Import the 6–7 Dec files, then add the 8 Dec files and rescan (manual and auto): sessions, stats, flags and the study queue update; nothing is counted twice. **Holdout rule:** every new real session is first imported as an unseen file (must import with zero errors and the hand-by-hand nets must look right), then added to the fixtures |
| G8 | Hero nickname list | Changing the nickname re-detects the hero; two nicknames (two sites) both count as hero; a file with no hero is imported with a "hero not found" warning and excluded from your stats |
| G9 | Leak thresholds are config | Changing "big call" from 40 to 30 bb adds flags; a per-stakes override applies only to that stake; the same hand scaled to NL2 and NL200 gets the same flags |
| G10 | Spot from any hand | For random hands (fixtures and generator) and random decision points, `spotFromHand` is valid and its pot, stacks and board equal the replayer's state at that step |
| G11 | Spot validation and JSON | Duplicate cards, negative stacks and ranges that are empty after card removal are rejected with a message; export → import gives an identical spot |
| G12 | Solver on random spots | 50 random river spots (random boards, ranges, 1–3 bet sizes, stacks) reach the exploitability target within the time budget; frequencies sum to 100%; no NaN |
| G13 | Typed-in spot, end to end | In the spot editor, enter a board, two ranges, pot, stacks and sizes with no hand history → solve → grid shown; save it, reload the app, reopen: the cached solution appears instantly |

**G3 position table** (seats in order, starting after the big blind):
| Players | Positions |
|---|---|
| 2 | BTN (= SB), BB |
| 3 | BTN, SB, BB |
| 4 | CO, BTN, SB, BB |
| 5 | HJ, CO, BTN, SB, BB |
| 6 | UTG, HJ, CO, BTN, SB, BB |
| 7 | UTG, LJ, HJ, CO, BTN, SB, BB |
| 8 | UTG, UTG+1, LJ, HJ, CO, BTN, SB, BB |
| 9 | UTG, UTG+1, UTG+2, LJ, HJ, CO, BTN, SB, BB |
| 10 | UTG, UTG+1, UTG+2, MP, LJ, HJ, CO, BTN, SB, BB |

---

## 15. Phase 5 tests: navigation, player profile, daily practice, AI coach
**Rule for all automated AI tests:** they use the **mock provider**, so no real API calls and no cost. Real-API checks (AIG1, one connection test) are manual and run only after you approve the cost.

### 15.1 Navigation and pages
| ID | Test | Expected |
|---|---|---|
| NAV1 | App shell | Sidebar groups Review / Practice / Tools / Me / Settings; every route opens; a bottom bar replaces the sidebar at 375 px; keyboard reachable |
| NAV2 | Nothing lost | Every page and button from Phases 1–4 (list in plan 4.1, "Existing buttons (kept)") is still reachable and works after Phase 5 (Playwright walk-through) |
| NAV3 | AI off | With AI off, no AI button is visible anywhere and every other button still works |

### 15.2 Player profile
| ID | Test | Expected |
|---|---|---|
| PF1 | Concept map file | Schema-valid; unique IDs; every leak rule (L1–L10) maps to at least one concept |
| PF2 | Concept tagging | Each of the 17 study hands gets the expected concept (e.g. 77 vs jam → "facing jams"; T8s river call → "river calls"); good plays are tagged as correct evidence |
| PF3 | Mastery update | Correct answer raises the score and a wrong one lowers it; a hard question changes it more than an easy one; the score stays within 0–100 |
| PF4 | Evidence weights | A real-hand flag moves the score more than a drill answer, which moves it more than an AI verdict |
| PF5 | Forgetting | With a fake clock, a concept not practised for 30 days loses mastery by the configured amount; practising restores it |
| PF6 | Explainability | For any score, the evidence list adds up to it (replaying the evidence gives the same score) |
| PF7 | Habits | On a fixture with known numbers, "results after 02:00" and "after a 50 bb loss" are computed exactly; nothing is shown below the minimum sample |
| PF8 | Database upgrade | Upgrading a v1 database (Phases 1–4 data) to v2 keeps every hand, note, tag, flag and quiz card |
| PF9 | Corrections | "Fixed", reset and hide-hand change the score as described and are themselves logged as evidence |
| PF10 | Profile export / import / reset | Export → reset → import gives the same profile |

### 15.3 Scenarios
| ID | Test | Expected |
|---|---|---|
| SC1 | Scenario validation | Duplicate cards, impossible pots/stacks and questions that don't match the spot are rejected |
| SC2 | Templates | 1,000 generated scenarios per template are all valid; the parameters stay inside their ranges |
| SC3 | Answer keys | Every engine-answered scenario's key equals a fresh engine calculation (equity within tolerance, pot odds exact, chart lookup exact) |
| SC4 | Similar to my mistake | Scenarios made from a flagged hand keep the concept, position class, pot type and hand class, but never repeat the original cards and board |

### 15.4 Daily practice
| ID | Test | Expected |
|---|---|---|
| DP1 | Daily mix | With a known profile, the item mix matches the weights (± 1 item) and the time estimate fits the minutes setting |
| DP2 | Weakest first | The weakest concepts get the most items; due spaced-repetition cards are always included |
| DP3 | No repeats / empty data | No item twice in one session; with a brand-new profile (no hands yet) the session uses chart drills and templates only |
| DP4 | Offline plan | Rule-based plan covers the weakest concepts across the week, respects minutes per day, and is valid `StudyPlan` |
| DP5 | End to end (E2E) | Start today's practice → answer all → summary shows the score and mastery changes → profile and streak updated → reload keeps them |

### 15.5 AI foundation (mock provider unless stated)
| ID | Test | Expected |
|---|---|---|
| AI1 | Provider interface | Mock provider plugs in; a second dummy provider can be selected in Settings without code changes elsewhere |
| AI2 | Helper server security | Listens only on 127.0.0.1; rejects requests from other origins; never returns or logs the API key; the browser bundle contains no key |
| AI3 | Helper server is optional | With the helper server stopped, AI buttons show "AI unavailable" and every other feature works |
| AI4 | Error handling | Timeout, rate limit, refusal, cut-off output (`max_tokens`) and invalid JSON each give a clear message; no partial result is saved as final |
| AI5 | Anonymisation | The text sent never contains an opponent name, the hero's nickname, a file path or a table name; names become Hero / P1… consistently |
| AI6 | "What will be sent" preview | The preview equals the request body that is sent byte for byte |
| AI7 | Schema validation | Valid output is accepted; outputs with missing fields, wrong types, unknown hand IDs or impossible cards are rejected (with one retry) |
| AI8 | Budget | Calls over the monthly cap are blocked before sending; the estimate is shown first; the usage log sums correctly |
| AI9 | Cache | Same hand + feature + prompt version + model → no second call; a new prompt version → a new call |
| AI10 | Active-table guard | A hand-history file changed in the last N minutes → all AI buttons paused with an explanation; they come back afterwards |
| AI11 | Prompt prefix stability | The cached prefix (system prompt, guide, profile summary) is byte-identical between two requests for different hands |
| AI12 | Settings → AI | On/off, model, effort, budget and sharing options are saved and used in the next request; the connection test reports success/failure clearly (one real call, manual) |

### 15.6 AI features (mock provider)
| ID | Test | Expected |
|---|---|---|
| AI13 | Hand review uses engine numbers | Equity and pot odds in the review equal the engine's numbers sent in the input; a mock answer with different numbers is flagged |
| AI14 | Review → profile | Verdicts and concept tags are stored as AI evidence with the lower weight (PF4) |
| AI15 | Session review links | Every hand linked in the review exists in that session; unknown IDs are removed |
| AI16 | AI study plan | Valid `StudyPlan`; only known concept IDs; "Today" follows it (DP1 run with a plan) |
| AI17 | AI drills validated | Generated scenarios pass SC1; invalid ones are dropped and counted |
| AI18 | AI drill answers | Where the engine can answer, the engine's answer replaces the AI's, and disagreements are logged; others are labelled "coach's opinion" |
| AI19 | Explain | Works on quiz, chart, equity and solver results; the explanation request contains the engine numbers |
| AI20 | Coach chat | Only the context the user ticked is sent; ratings are saved; history survives a reload |
| AI21 | What should I work on? | Lists only concepts that exist, ordered consistently with mastery and leak rates |
| AI22 | Batch jobs | Results are matched by request ID (not by order); partial failures are reported; nothing is double-saved |

### 15.7 AI quality check (manual, real API, costs money; run only after approval)
| ID | Test | Expected |
|---|---|---|
| AIG1 | Golden review set | The 17 study hands + 5 good plays from `STUDY_HANDS.md` with expected verdicts. The AI's verdict agrees on at least 80% of the hands and never calls a hand marked "big mistake" good. Record the model, prompt version, cost and date; re-run after any prompt or model change |

### 15.8 No regressions
- The full M0–M9 suite (sections 0–14) runs before and after every Phase 5 milestone and must stay green.
- NAV2 checks that every Phase 1–4 page and button still works.
- Performance budgets (section 10) are re-checked with a profile of 50,000 evidence rows: My game page < 1 s, building today's session < 500 ms.

---

## 16. Phase 6 tests: emotion notes, Focus, Learn library

### 16.1 Emotion notes
| ID | Test | Expected |
|---|---|---|
| EM1 | Tags | Built-in and custom tags, intensity 1–3 and notes save for every scope (hand, decision, hand range, session); deleting a custom tag asks what to do with its uses |
| EM2 | Tagging UI (E2E) | Quick buttons and keys 1–9 tag the current hand; multi-select tagging in the session list; filter by tag shows exactly the tagged hands |
| EM3 | Check-in | Before and after check-ins link to the sessions played in between; skipping is allowed and changes nothing else |
| EM4 | Patterns | On a fixture with hand-made tags, leak rate and bb/100 per tag match hand-counted values; nothing shown below the minimum sample |
| EM5 | Tilt suggestions | A fixture with a VPIP jump after a 50 bb loss gets a suggested "tilt" tag; a calm fixture gets none; suggestions are **never** applied without a tap |
| EM6 | Privacy | Emotion tags and notes are absent from every AI request body unless "include emotion notes" is ticked (checked on the request preview, AI6) |

### 16.2 Focus
| ID | Test | Expected |
|---|---|---|
| FO1 | Weak points | On fixture data the ranking follows the cost × trend rule; each weak point has hand links, a fix rule, an article and a template |
| FO2 | Focus card from real data | Importing the Benodet session (QQ and AK open-limps) produces a "no limps" rule with the right count; the Lint/Zerrenthin/Naantali stack-offs produce a "facing a jam / one pair" rule |
| FO3 | Card limits and wording | Never more than 3 "do" + 2 "keep in mind"; every sentence's numbers equal the computed stats; there are no empty or duplicate rules |
| FO4 | Fixed rules drop off | A concept with no flags in the last 500 hands leaves the card and shows "fixed ✓"; it comes back if the leak returns |
| FO5 | Pinned rules and rule-following | Pinned rules always show (count toward the limit, with a warning if over); check-in answers build the per-rule history correctly |
| FO6 | Focus page and Home card (E2E) | Edit, hide, pin, mark fixed and "Drill this" all work and survive a reload |
| FO7 | AI focus rewrite (mock) | Output keeps the 3 + 2 limit, only known concepts, and numbers that match the input; AI off → the button is hidden |

### 16.3 Learn library
| ID | Test | Expected |
|---|---|---|
| LR1 | Content files | Every item is schema-valid, has a unique ID, and every link (concept, template, Focus rule, leak rule) points to something that exists |
| LR2 | Search | Finds items by title, body and aliases ("3bet", "three-bet" → 3-bet); results ranked with title matches first |
| LR3 | Jargon hover | Every glossary term (and alias) on any page shows its definition; no hover inside card names or numbers |
| LR4 | Coverage | Every concept in the concept map and every leak rule (L1–L10) has an article and a decision template |
| LR5 | Math calculators | Pot odds, EV, MDF, alpha, combos, SPR and fold equity calculators give the exact values for a table of hand-worked examples |
| LR6 | Fast-calc accuracy | Every rule-of-thumb number on the page is within its stated error of the exact engine value (e.g. the pot-odds table, rule of 2 and 4, common equities) |
| LR7 | Decision templates | Every template is schema-valid; opened from a real spot, the engine fields (pot, price, equity vs the chosen range) are filled in and correct |
| LR8 | Think it through (E2E) | Open on a replayer decision, fill in the steps, save → answers are stored with the hand and shown in the hand note |
| LR9 | Math trainer | Questions have correct answers; timing and accuracy are recorded; results update the "poker maths" concept in the profile |
| LR10 | Learn page (E2E) | All tabs open, links go both ways (concept ↔ article ↔ template ↔ Focus rule), works offline |

### 16.4 Navigation additions
| ID | Test | Expected |
|---|---|---|
| NAV4 | Phase 6 navigation | "Focus" under Me, a "Learn" group before Settings, the Home "Next session focus" card; every page and button from Phases 1–5 still works (NAV2 re-run) |

### 16.5 Fair play
- The Focus card and Learn pages contain no hand-specific advice for a hand being played; the active-table reminder appears on the Learn calculators while a table looks active (same guard as AI10).

### 16.6 No regressions
- The full suite for M0–M13 (sections 0–15) runs before and after every Phase 6 milestone and must stay green.

---

## 17. Phase 7 tests: insights, trainers, cash/tournament, routines, playbook, backup, hand packs

### 17.1 Cash / Tournament switch and tournaments
| ID | Test | Expected |
|---|---|---|
| MODE1 | Switch filters everything | With fixtures containing cash and tournament sessions: Cash shows only cash on Sessions, Stats, Study queue, Focus, My game, Reports and Today; Tournament only tournaments; All both. Counts add up |
| MODE2 | Switch changes no data | Toggling back and forth leaves the database byte-identical; the choice is remembered after reload |
| TO1 | Tournament results | For the Step 1 tournament files: buy-in + rebuy + add-on total, prize, ROI and ITM % match hand-computed values; chips never mixed into € totals (G5) |
| TO0 | Per-hand big blind | Two tournament hands at 50/100 and 200/400 give `bigBlind` 100 and 400 and `heroNetBB` scaled by each; cash hands keep the session big blind |
| TO2 | Tournament leak rules | Each rule has a must-flag and must-not-flag hand-made case (like L1–L10); a per-game-type threshold override applies only to tournaments |

### 17.2 Insights
| ID | Test | Expected |
|---|---|---|
| VA1 | Variance maths | For given win rate, standard deviation and hands, the simulated mean and spread match the formulas (mean = wr × N/100, SD = sd × √(N/100)) within tolerance; the chance of being down matches the normal-distribution value |
| VA2 | Inputs from your hands | Win rate and standard deviation computed from fixtures match a hand-calculated value; the uncertainty is shown when the sample is small |
| VA3 | "Is this downswing normal" | A fixture downswing gets the expected percentile; same seed → same result |
| RP1 | Report numbers | Every number in a report equals the same number on its source page (Stats, Focus, Experiments, emotions, study log) for that period |
| RP2 | Grades | Grades follow the written rules; every grade lists its reasons; changing the data changes the grade as expected |
| RP3 | Archive and export | Reports are created at the period end (fake clock), archived, and the PDF/print view contains every section |
| EX1 | Experiment setup | Baseline is computed from the hands before the start; the metric and target sample are saved |
| EX2 | Compliance | On fixtures where the change was followed in 7 of 10 spots, compliance shows 70% |
| EX3 | Honest result | Below the target sample the result says "not enough data yet"; above it shows the change with its uncertainty; finishing can create a Focus rule or playbook entry |
| WW1 | Splits | bb/100, leak rate and tilt tags per split (hour, weekday, session length, tables at once, minutes in, stakes, table, players) match hand-counted fixtures; tables at once is computed from overlapping sessions |
| WW2 | Leave-rule suggestions | A fixture where results drop after 90 minutes suggests a 90-minute rule; nothing is suggested below the minimum sample; suggestions are never applied automatically |
| PO1 | Population stats | Fold to c-bet, fold to 3-bet, limp %, check-raise % and the river-bet showdown split per stakes match hand-counted fixtures; the hero is excluded |
| PO2 | Exploit sentences | Each sentence's numbers equal the stats with sample size shown; "add to playbook" creates a linked entry; no opponent names anywhere on the page |

### 17.3 Trainers and ICM
| ID | Test | Expected |
|---|---|---|
| TR2 | Range memory | Overlap score is correct for painted vs chart ranges (identical = 100%, disjoint = 0%); missing/extra hands highlighted correctly; due charts come back by the spaced-repetition rules |
| TR3 | Board texture classifier | A table of hand-labelled flops (dry, wet, paired, monotone, connected, high/low) is classified correctly |
| TR4 | Range / nut advantage | Advantage answers equal engine range-vs-range equity and nut share for the given ranges |
| TR5 | Bet sizing | River answers equal the solver's preferred size (when M9 exists); other answers are labelled "rule of thumb" and match the template |
| TR6 | Guess their hand selection | Only hands where a villain showed cards are used; the villain's cards are never sent to the screen before the reveal |
| TR7 | Guess scoring | Putting all weight on the actual hand with a narrow range scores higher than a wide range; scores stay within 0–100 |
| TR8 | Trainer → profile | Results update the matching concept's mastery (PF3 rules) and daily practice can pick the new trainers |
| IC1 | ICM basics | Equities sum to the prize pool; equal stacks → equal equity; the chip leader gets less than their chip-proportional share of the pool; a hand-computed 3-player example matches |
| IC2 | Bubble factor | Above 1 on the bubble, equals 1 in a winner-takes-all case |
| IC3 | Push/fold charts | The computed equilibrium converges (exploitability below the threshold) and is monotone: a hand pushed at a stack size is also pushed at smaller stacks; AA always pushes |
| IC4 | ICM quiz answers | Each quiz answer is reproducible from the ICM calculator and the engine for that spot |

### 17.4 Routines and habits
| ID | Test | Expected |
|---|---|---|
| RT1 | Warm-up (E2E) | Check-in → focus card → 3 questions on the weakest concept → 1 math drill → stop time; each step logged; can be skipped step by step |
| RT2 | Cool-down (E2E) | Rescan → after check-in → the 3 biggest pots of that session are shown → emotion tags and the "review" mark are saved → rule-following answers saved |
| AC1 | XP rules | XP comes from study, drills, warm-ups, rule-following and experiments only; a winning session alone gives 0 XP |
| AC2 | Badges | "500 hands without an open-limp", "7-day streak" etc. are earned exactly when the condition is met (fake clock / fixtures) and never twice |
| AC3 | Weekly goals and off switch | Progress counts correctly across the week boundary; turning achievements off hides them everywhere and keeps the data |
| CA1 | Calendar | Play and study events save; study-plan items are placed in free study blocks without overlaps |
| CA2 | Reminders and .ics | Notifications only with permission and only while the app is open; the `.ics` export opens in a calendar app with the right times (time zone included) |
| CA3 | Planned vs actual | Sessions longer than planned or outside planned times are detected from the hand timestamps |
| LS1 | Lifestyle fields | All optional; saved with the check-in; skipping them changes nothing |
| LS2 | Lifestyle links | Correlations match hand-counted fixtures, are hidden below the minimum sample, and always carry the "linked, not proven cause" note |

### 17.5 Playbook and reading list
| ID | Test | Expected |
|---|---|---|
| PB1 | Playbook entries | Create from Population, an experiment, an AI review (mock) and by hand; status changes are saved; links open the right items |
| PB2 | Test it | "Test it" creates an experiment linked to the entry; finishing the experiment updates the entry's status suggestion |
| RL1 | Reading list | Items save with status, rating, notes and takeaways; the starter list loads and every item links to existing concepts |
| RL2 | Suggestions and takeaways | Weak points suggest items for their concepts; a takeaway can become a playbook entry or Focus rule with a link back |

### 17.6 Backup
| ID | Test | Expected |
|---|---|---|
| BK1 | Round trip | Backup → delete all → restore gives identical data (hands, notes, tags, profile, Focus, emotions, reports, settings) |
| BK2 | Schedule and retention | Daily and on-close backups run (fake clock); only the last N are kept; failures show on Settings with the reason |
| BK3 | Encryption | With a password the file is unreadable without it; a wrong password fails cleanly; restore works with the right one |
| BK4 | No secrets | No backup ever contains the API key or helper-server credentials |

### 17.7 Hand packs
| ID | Test | Expected |
|---|---|---|
| HP1 | Anonymised export | The pack contains no player names, hero nickname, table names or file paths; emotion and lifestyle data only when ticked |
| HP2 | Import in the app | A pack imports into a second app profile, shows the questions at the chosen decisions, and doesn't mix with that user's own hands |
| HP3 | Standalone quiz page | The single HTML file works offline in Chrome/Edge without the app and produces an answers file |
| HP4 | Compare | Imported answers show side by side with yours and the engine's numbers for each question |

### 17.8 Navigation and no regressions
| ID | Test | Expected |
|---|---|---|
| NAV5 | Phase 7 navigation | Top-bar switch and Warm-up/Cool-down buttons; Insights group; new Tools, Me, Learn and Settings items; new Trainer tabs with Preflop still first; Home cards. Every Phase 1–6 page and button still works (NAV2 re-run) |

- The full suite for M0–M16 (sections 0–16) runs before and after every Phase 7 milestone and must stay green.

---

## 18. UI/UX, help and documentation tests
Section 11 (manual UI checklist) stays as it is; these add to it. **Automated** checks run in CI; the **Claude UX review** runs later, per milestone (plan 10.11).

### 18.1 Design system and components (automated)
| ID | Test | Expected |
|---|---|---|
| UX1 | Tokens only | Lint check: no hard-coded colours, font sizes or spacing in pages; everything comes from the tokens |
| UX2 | Contrast | Every text/background token pair meets WCAG AA in dark and light themes; the 4 suit colours are readable on card backgrounds |
| UX3 | Component gallery | Every component renders all its states (default, hover, focus, disabled, loading, empty, error) without console errors |
| UX4 | Visual regression | Screenshots of the gallery and key pages at 1920, 1280 and 375 px in both themes match the approved baseline (changes need approval) |
| UX5 | Onboarding (E2E) | First-run wizard from an empty database to Home with results; skipping optional steps works; can be re-run from Settings |
| UX6 | Demo mode | Demo data is clearly marked, never mixes with real data, and turning it off removes it completely |
| UX7 | Accessibility scan | Automated accessibility scan (e.g. axe) on every page: no serious or critical issues |
| UX8 | Keyboard paths | Each flow in plan 10.5 can be completed with the keyboard only; focus is always visible |
| UX9 | Layout robustness | No overflow or overlap at 375 / 768 / 1280 / 1920 px, at 200% text size, with long names and large numbers |
| UX10 | Responsiveness | Click feedback < 100 ms; long jobs show progress and Cancel; nothing blocks the screen (ties to section 10) |
| UX11 | Undo and confirm | Non-destructive actions offer Undo that fully reverts; destructive ones require a confirm naming what is lost |
| UX12 | Action colours | Fold / call / raise colours are identical in the replayer, range grid, solver and trainers |

### 18.2 UX review with Claude (later, per milestone)
| ID | Test | Expected |
|---|---|---|
| UX-REV1 | Wireframe approval | Every new page of the milestone has a wireframe in `docs/design/wireframes/` that you approved before building |
| UX-REV2 | Flow walk-through | Claude runs each flow script in `tests/ux/flows/` in a browser at desktop, laptop and phone sizes, both themes; screenshots saved; each flow meets its step target from plan 10.5 or is reported |
| UX-REV3 | Heuristic review | Claude checks every screen against `tests/ux/review.md` (main action clear, consistency, jargon with "?", empty/loading/error states, overflow, tap targets, keyboard, contrast) and writes `docs/design/reviews/<milestone>.md` with severity + screenshot + fix; you mark each finding fix / won't fix, and "fix" items are re-checked |

### 18.3 Help tips
| ID | Test | Expected |
|---|---|---|
| HL1 | HelpTip behaviour | Opens on hover after ~300 ms, on keyboard focus and on tap; closes with Esc or moving away; never covers its target; screen readers read it |
| HL2 | Content registry | Every `helpId` has 1–3 sentences; every "Learn more" link points to an existing Learn article, glossary term or user-guide section |
| HL3 | Coverage | Automated scan: every stat tile, chart, score, grade, mastery bar, setting, trainer and AI button on every page has a "?" |
| HL4 | Shortcut overlay | Pressing `?` lists exactly the shortcuts that work on the current page |
| HL5 | Definition of done | A check fails if a new page or component with explainable values has no help tips (part of `npm run check`) |
| HL6 | Single source | Jargon hover and the "?" for the same term show the same text |

### 18.4 Documentation
| ID | Test | Expected |
|---|---|---|
| DOC1 | Docs structure | README, CHANGELOG and the `docs/` folders exist; the README's install/run/test steps work on a clean Windows machine |
| DOC2 | In-app Help | The Help page renders `docs/user/`, search finds sections, and each page's "Open the user guide" goes to its section |
| DOC3 | Coverage | Every page in the sidebar and every flow in plan 10.5 has a user-guide page; every extension point (adapter, leak rule, trainer, template, Learn article, help tip, AI provider) has a dev-guide page |
| DOC4 | Links and freshness | No broken links in docs or help; CHANGELOG has an entry for each finished task; user-guide screenshots are no older than the last UX review |
| DOC5 | Privacy and fair-play pages | The user guide states what is stored, what the AI sees, and the study-only rules, matching plan 3.16, 3.20 and the risks section |

### 18.5 Platforms (web, desktop, later mobile) — plan section 12
| ID | Test | Expected |
|---|---|---|
| PL1 | Monorepo builds | `pnpm install` + build + test work from a clean clone on Windows; Turborepo caches unchanged packages |
| PL2 | Import boundaries | Lint fails if `packages/core` imports `ui`, `platform` or any browser/Tauri API |
| PL3 | Storage interface parity | The same storage test suite passes on every adapter (SQLite WASM in the browser, native SQLite in Tauri, and Dexie if used), with identical query results on the fixtures |
| PL4 | Capabilities | Features a target can't support are hidden or adapted (e.g. no folder watcher on web), never crash |
| PL5 | Desktop end to end | The main Playwright/WebDriver flows (import, replayer, today's practice) pass in the Tauri app |
| PL6 | Folder watcher | On desktop, a new finished hand-history file is imported automatically; a file still being written is not imported until it stops changing |
| PL7 | Keychain | On desktop the API key is stored in the OS keychain, never in the database, settings, logs or backups |
| PL8 | Installers and update | MSI/NSIS, DMG and AppImage/deb build, install and start; the updater moves from one test version to the next |
| PL9 | CI matrix | Lint and tests run on every push; installers for Windows, macOS and Linux build on release tags |
| PL10 | Data move | A database exported from the web app imports into the desktop app (and back) with identical data |

---

## 19. Task → test map
Tasks are defined in `STUDY_APP_PLAN.md` section 9. Write a task's tests first; the task is done when they pass.

| Task | Tests | Level |
|---|---|---|
| M0.1 Node + Vite project | T1 | unit |
| M0.2 Tooling and scripts | T1, T2, T3 | unit, e2e |
| M0.3 Folder skeleton | T2 | unit |
| M0.4 Fixtures + anonymiser | T4 | fixture |
| M0.5 Offline build | T5 | e2e |
| MD.0 Portable Windows release | REL1, REL2 | unit |
| M21.1 Alpha codes | AC1, AC2 | unit |
| M22.1 Game plan logic | GP1, GP2 | unit |
| M22.2 Game plan page | GP3 | component |
| M21.2 Access gate | AC3, AC4 | unit, component |
| M21.3 Owner tool | AC5 | unit |
| M21.4 Admin page | AC6 | component |
| M1.0 Data model + adapter interface | G1, G2 | unit |
| M1.1 Money | P8, P13 | unit |
| M1.2 Cards | P14 | unit |
| M1.3 XML reading | P12 | unit |
| M1.4 Actions and amounts | P3, P4, P5, P6, P15 | unit |
| M1.5 Positions | P9, P10, P11, G3 | unit |
| M1.6 Fortuna adapter | P1, P2, P7 | unit |
| M1.7 Net | N1–N6 | unit, fixture |
| M1.8 Validation | 1.4 invariants | property |
| M1.9 Golden totals + CLI | 1.3 table, P16 | fixture |
| M1.10 Synthetic hand generator | G4, G5 | property |
| M1.11 No fixture data in `src/` | G6 | unit (part of `npm run check`) |
| M2.1 Database | I12 | unit |
| M2.2 Importer + auto-rescan | I1–I5, I7, I11, G7 | unit, e2e |
| M2.3 Folders + hero names | I6, G8 | unit, e2e |
| M2.4 Import report | I10 | e2e |
| M2.5 Export / import | I8 | unit, e2e |
| M2.6 Sessions + graph | I13 | e2e |
| M2.7 No network | I9 | e2e |
| M3.1 Replay state | R1, R2, R9 | unit, property |
| M3.2 Card + table | R10, section 11 | unit, manual |
| M3.3 Controls | R6 | e2e |
| M3.4 Pause mode | R3, R5 | e2e |
| M3.5 Notes / tags | R7 | e2e |
| M3.6 € ↔ bb | R4 | unit, e2e |
| M4.1 Hand strength | H1–H7 | unit |
| M4.2 Decision context | H8 | fixture |
| M4.3 Leak rules + config | L1–L10, G9 | unit |
| M4.4 Rule runner | L11 | unit |
| M4.5 Study queue | section 5 ordering | unit |
| M4.6 Queue UI | section 5 recall, precision, good plays | fixture, e2e |
| M5.1 Evaluator | section 3.1 | unit (7-card exhaustive nightly) |
| M5.2 Ranges | section 3.3 | unit, property |
| M5.3 Equity | E1–E9 | unit |
| M5.4 Equity worker | W1–W3 | unit |
| M5.5 Pot odds | section 3.4 | unit |
| M5.6 Equity page | section 11 | e2e, manual |
| M5.7 Open in equity | R8 | e2e |
| M5.8 Spot model | G10, G11 | unit, property |
| M6.1 Stats | section 6 | unit, fixture |
| M6.2 Stats page | ST1, ST3 | unit, e2e |
| M6.3 Leak rates | ST2 | unit |
| M6.4 Range grid | RG1–RG3 | e2e |
| M6.5 Range library | RG4 | e2e |
| M6.6 Range vs range | E9 | unit |
| M7.1 Charts | TR1, section 7 coverage | unit |
| M7.2 Drills | section 7 scoring | unit |
| M7.3 Quiz cards | section 7 (no future info) | unit, fixture |
| M7.4 Spaced repetition | section 7 (fake clock) | unit |
| M7.5 Trainer / quiz pages | section 7, section 11 | e2e, manual |
| M8.1 All-in EV | section 8, EV4, EV5 | unit, fixture |
| M8.2 Adjusted graph | EV4 | e2e |
| M9.0 Build vs integrate | section 9.3 | manual |
| M9.1 CFR+ on Kuhn | S1 | unit |
| M9.2 Leduc + exploitability | S2 | unit |
| M9.3 Tree builder | S7 | unit |
| M9.4 River solver | S3–S6, S8 | unit |
| M9.5 Solver worker | section 9.2, W1 | unit |
| M9.6 Solver UI | section 9.2, section 11 | e2e, manual |
| M9.7 Spot editor, library, cache | G11, G12, G13 | unit, property, e2e |
| M2.8 App shell + navigation | NAV1 | e2e |
| M10.1 Concept map | PF1 | unit |
| M10.2 Concept tagging | PF2 | fixture |
| M10.3 Evidence + mastery | PF3–PF6 | unit |
| M10.4 Habits | PF7 | fixture |
| M10.5 Database v2 | PF8, I12 | unit |
| M10.6 My game page | PF9, PF10 | e2e |
| M11.1 Scenario model | SC1 | unit |
| M11.2 Templates | SC2, SC3 | property |
| M11.3 Similar to my mistake | SC4 | property, fixture |
| M11.4 Daily mix | DP1–DP3 | unit |
| M11.5 Offline plan | DP4 | unit |
| M11.6 Today / Scenarios / Plan pages | DP5, NAV2 | e2e |
| M12.1 Provider interface + mock | AI1 | unit |
| M12.2 Helper server | AI2, AI3 | unit, e2e |
| M12.3 Claude provider | AI4 | unit (mocked HTTP) |
| M12.4 Anonymise + context | AI5, AI6 | unit, fixture |
| M12.5 Schemas + validation | AI7 | unit |
| M12.6 Budget + cache | AI8, AI9 | unit |
| M12.7 Active-table guard | AI10 | unit, e2e |
| M12.8 Prompts | AI11 | unit |
| M12.9 Settings → AI | AI12, NAV3 | e2e, manual (one real call) |
| M13.1 Hand review | AI13, AI14, AIG1 | unit, manual |
| M13.2 Session review | AI15 | unit |
| M13.3 AI study plan | AI16 | unit, e2e |
| M13.4 AI drills | AI17, AI18 | unit |
| M13.5 Explain | AI19 | unit, e2e |
| M13.6 Coach page | AI20 | e2e |
| M13.7 What to work on | AI21 | unit |
| M13.8 Batch jobs | AI22 | unit |
| M13.9 Golden set | AIG1 | manual (real API, approved cost) |
| M14.1 Emotion tags | EM1 | unit |
| M14.2 Tagging UI | EM2 | e2e |
| M14.3 Check-in | EM3 | unit, e2e |
| M14.4 Emotion patterns | EM4 | fixture |
| M14.5 Tilt suggestions | EM5 | fixture |
| M14.6 Emotion privacy | EM6 | unit |
| M15.1 Weak points | FO1 | fixture |
| M15.2 Focus rules | FO2–FO4 | fixture, unit |
| M15.3 Pinned rules + rule-following | FO5 | unit |
| M15.4 Focus page + Home card | FO6, NAV4 | e2e |
| M15.5 AI focus rewrite | FO7 | unit (mock) |
| M16.1 Content + search | LR1, LR2 | unit |
| M16.2 Glossary + jargon hover | LR3 | unit, e2e |
| M16.3 Concept articles | LR4 | unit |
| M16.4 Math pages + calculators | LR5 | unit |
| M16.5 Fast calculations | LR6 | unit |
| M16.6 Decision templates + Think it through | LR7, LR8 | unit, e2e |
| M16.7 Math trainer | LR9 | unit, e2e |
| M16.8 Tips | LR1 | unit |
| M16.9 Learn page | LR10, NAV4 | e2e |
| M17.0 Per-hand big blind | TO0 | unit |
| M17.1 Cash/Tournament switch | MODE1, MODE2, NAV5 | e2e, unit |
| M17.2 Tournament results | TO1 | fixture |
| M17.3 Tournament leak rules | TO2 | unit |
| M17.4 Variance simulator | VA1–VA3 | unit, fixture |
| M17.5 Monthly report | RP1–RP3 | fixture, e2e |
| M17.6 Experiments | EX1–EX3 | fixture, unit |
| M17.7 Where & when | WW1, WW2 | fixture |
| M17.8 Population | PO1, PO2 | fixture, e2e |
| M18.1 Range memory | TR2 | unit, e2e |
| M18.2 Board texture | TR3, TR4 | unit |
| M18.3 Bet sizing | TR5 | unit |
| M18.4 Guess their hand | TR6, TR7 | fixture, unit |
| M18.5 ICM calculator | IC1, IC2 | unit |
| M18.6 Push/fold + ICM quizzes | IC3, IC4 | unit |
| M18.7 New concepts | PF1, TR8 | unit |
| M19.1 Warm-up / cool-down | RT1, RT2 | e2e |
| M19.2 XP, badges, weekly goals | AC1–AC3 | unit, e2e |
| M19.3 Calendar + reminders | CA1–CA3 | unit, e2e, manual (notifications) |
| M19.4 Lifestyle | LS1, LS2 | unit, fixture |
| M20.1 Playbook | PB1, PB2 | unit, e2e |
| M20.2 Reading list | RL1, RL2 | unit |
| M20.3 Backup | BK1–BK4 | unit, e2e |
| M20.4 Hand packs | HP1–HP4 | unit, e2e |
| M2.9 Design tokens | UX1, UX2, UX12 | unit (lint), e2e |
| M2.10 Components + gallery | UX3, UX4, UX7, UX9, UX10, UX11 | e2e, visual |
| M2.11 Help tips + shortcut overlay | HL1–HL4, HL6 | unit, e2e |
| M2.12 Onboarding + demo mode | UX5, UX6, UX8 | e2e |
| M2.13 Docs skeleton + Help page | DOC1, DOC2 | e2e, manual |
| M21.x Wireframes (per milestone) | UX-REV1 | manual (your approval) |
| M21.y UX review (per milestone) | UX-REV2, UX-REV3 | Claude-driven review, later |
| Every task (definition of done) | HL5, DOC3, DOC4, DOC5 | unit (checks), manual |
| M0.6 Monorepo | PL1, PL2 | unit (lint), CI |
| M2.0 Platform interfaces | PL3, PL4, PL10 | unit, e2e |
| MD.1 Desktop app | PL5–PL8, PL10 | e2e (Tauri), manual (installers) |
| MD.2 CI build matrix | PL9 | CI |
| All milestones | section 10 performance, section 12 fair play, section 13 regression, section 15.8, 16.6 and 17.8 no regressions | perf, e2e |
