# Plan: poker study app (working name "DeezNuts")

A personal study app in the spirit of GTO Wizard, built around **your own Fortuna hand histories**. It imports your sessions, finds the hands worth studying, lets you replay them, calculates equity against ranges, drills you on preflop and postflop decisions, and (in later phases) solves spots. On top of that, Phase 5 adds a player profile that learns where you're weak, a daily practice session, and an optional AI coach. Phase 6 adds a Focus page (weak points + next-session rules), emotion notes on your hands, and a Learn library. Phase 7 adds insights (variance, monthly report, experiments, where/when, population), more trainers, a cash/tournament switch, routines and goals, a playbook, backups and shareable hand packs.

**Hard rule:** this is a **study tool only**. It never reads live tables, never shows anything while a hand is in progress, and only imports *finished* hand-history files. That keeps you inside the poker site's rules (no real-time assistance).

---

## 1. Goals
1. **Turn every session into 15 minutes of focused study.** Import, then see "your 5 most important hands", then replay them and answer a question about each.
2. **Fix the known leaks with drills.** Big all-in decisions, stack-offs with one pair, calling with nothing, bluffing calling stations, tiny 3-bet sizes, donk leads.
3. **Show progress over time** with stats and leak counters per week.
4. **Later:** solver-backed answers ("what's the best play here?") for simplified spots.
5. **General, not tied to past hands.** The app works on every future session, any table, any stakes, cash or tournament. The equity tool and the solver also work on spots you type in yourself, with no hand history at all (see 1.1).
6. **A player profile that learns about you.** A local database tracks how well you know each poker concept (e.g. "facing a jam", "river bluff-catching"), using your real hands, quiz answers and drills. It decides what you practise each day (section 3, Phase 5).
7. **An optional AI coach** (Claude first, other LLM providers later). It reviews hands and sessions, writes your study plan, explains answers and generates new drills similar to your past mistakes. It's **off by default**, and the app works fully without it.
8. **Know what to fix and how to think** (Phase 6):
   - A Focus page with your weak points and a short "next session focus" (3 rules + 2 things to keep in mind).
   - Emotion notes on hands and sessions (tilt, chasing losses, excitement…).
   - A Learn library: jargon, concepts, poker math, fast calculations, decision templates, tips.
9. **See the bigger picture and build habits** (Phase 7):
   - Insights: variance, monthly report card, leak experiments, where/when you play best, population tendencies.
   - More trainers: range memory, board texture, bet sizing, guess their hand, push/fold and ICM.
   - A cash/tournament switch.
   - Routines: warm-up/cool-down, achievements and goals, calendar, lifestyle factors.
   - An exploit playbook, a reading list, automatic backup and shareable hand packs.

### 1.1 Design principle: general by default
The hands from 6–8 Dec are **test data only**. They never appear in the app's code. Everything is driven by whatever you import or type in.

| Area | How it stays general |
|---|---|
| **Input** | A **format adapter** interface: `detect(file)` + `parse(file) → Hand[]`. Fortuna XML is the first adapter. Other sites' hand histories (or a plain-text format) can be added later without touching the rest of the app. Unknown formats get a clear message. |
| **Hero** | Your nickname(s) are set in Settings (a list, for several sites or accounts). Nothing assumes "struno". |
| **Tables** | 2–10 players (heads-up, 6-max, full ring). Positions are computed for any table size. |
| **Stakes and units** | Any blinds and antes. Amounts are stored as integer units: **cents** for cash (any currency), **chips** for tournaments. bb is always available as a unit. |
| **Game type** | No-limit hold'em first. The data model keeps the number of hole cards and the betting structure as fields, so other games could be added later without a rewrite. |
| **New sessions** | Rescan (and optional auto-rescan while the app is open) imports new finished files. Stats, leak flags and the study queue update automatically, and the queue covers whatever date range you choose. |
| **Leak rules** | Thresholds (e.g. "big call = 40 bb", "small 3-bet < 2.5x") live in a config you can edit, with optional per-stakes overrides. New rules are plug-in files. |
| **Ranges** | Any range text or painted grid, saved by name; nothing is hardcoded to one opponent. |
| **Equity and solver** | Take a generic **Spot** (players, ranges, board, pot, stacks, bet sizes). A spot can come from any hand in the replayer **or** from the spot editor, typed in by hand. Saved spots go in a library and can be exported or imported. |
| **Charts** | Chart files are data (JSON) you can replace or add (other stack depths, table sizes, your own charts). |

Non-goals: no live HUD, no table overlay, no multi-user cloud service, no mass data mining.

---

## 2. Users and platform
- One user (you), on a Windows PC, plus a phone for drills.
- **Platform: a local web app** that runs in Chrome or Edge.
  - It reads the Fortuna history folder with the browser's **folder picker** (File System Access API). You grant access to `…\Fortuna Poker\data\struno\History\Data\Tables` once, and "Rescan" picks up new sessions.
  - Data is stored locally in the browser (**IndexedDB**). Nothing is uploaded, **except** what you choose to send to the AI coach, only when it's switched on and only when you press an AI button. Hands are anonymised first (Phase 5).
  - The AI coach talks to the LLM through a **small local helper server** (Node, listening on `127.0.0.1` only), so the API key never sits in the browser.
  - Heavy maths (equity, solver) runs in **Web Workers** so the screen never freezes.
- **Tech stack:** TypeScript + Vite + React, Vitest for unit tests, Playwright for UI tests. This requires installing **Node.js LTS** once. Later the app could be wrapped as a desktop app (Tauri) if useful.
- **Targets:** web first, then a desktop app for Windows, macOS and Linux, and later iOS/Android, all from one codebase. Full stack notes in **section 12** (TypeScript + React + Vite, packaged with Tauri 2; SQLite behind a storage interface; a platform layer for files, secrets, AI and notifications).
- Reuse from what we already built:
  - The equity calculator's evaluator, range parser and simulation (`equity/index.html`).
  - The parsing rules from `parse_fortuna_hands.ps1` (action codes, street order, uncalled bets, top-ups).

---

## 3. Features by phase

### Phase 1 (MVP): Import, Replay, Find the study hands
**3.1 Hand history import**
- Parse Fortuna XML (see section 5 for format rules). Store normalised hands.
- **Dedupe** by hand key (`<site>:<handId>`, for Fortuna the `gamecode`), so a rescan never creates duplicates.
- Handle: cash and tournament files, 2–10 players, antes, missing SB, hidden cards, all-ins, rake, split pots, uncalled bets returned, auto top-ups, sitting out.
- An import report shows files read, hands added, hands skipped and why.

**3.2 Session list and results**
- Sessions grouped by table and day: stakes, hands, net € and bb, bb/100, duration, start time.
- A results graph (cumulative bb) with an "all-in adjusted" line (Phase 2).
- A time-of-day view (your late-night results vs daytime).

**3.3 Hand replayer**
- A table view with seats, stacks in bb or €, pot, board, and an action-by-action step (keyboard ← →).
- Your cards are always visible, villain cards when shown.
- A **"pause before your decision" mode**: hides what happened next so you decide first, then reveals.
- Notes and tags per hand ("cooler", "mistake", "good play", custom). A ★ favourite.

**3.4 Auto-flag study hands ("Leak finder")**
- Rules run on every imported hand, each with a severity and a short explanation:

| Rule | Example from your hands |
|---|---|
| Called an all-in / big raise preflop (≥ 40 bb) with a hand outside a strict range | 77 calling an 84 bb jam |
| 4-bet or 5-bet then got all-in with less than QQ+/AK | A3s in Naantali |
| Called the river with no pair | T8s in Vallet |
| Called a raise with ace-high or a gutshot only | AJo in Lint, QTs in Bijeljina |
| Barreled the turn or river with no pair or a weak pair after being called | K4o, QJo in Lovrin |
| Open-limped | QQ / AK in Benodet |
| 3-bet or 4-bet smaller than 2.5x | KK in Zerrenthin |
| Folded getting better than 8:1 | KK folding to a min-raise |
| Donk-led as the preflop caller | J7o in Lovrin |
| Pot ≥ 50 bb (always worth a look) | any |

- A "Study queue" shows the top N flagged hands of the last session(s), sorted by bb at risk × severity.

**3.5 Equity tool** (port of the existing calculator)
- Hand vs hand or hand vs range, with board, 4-colour deck and pot odds.
- **Opens from the replayer** with the spot pre-filled (your cards, board, pot, bet to call), so you only choose villain's range.
- Exact enumeration when the number of run-outs is small (turn/river), Monte Carlo otherwise.

### Phase 2: Stats, ranges, drills
**3.6 Stats dashboard**
- VPIP, PFR, 3-bet %, fold to 3-bet, c-bet %, WTSD, W$SD, aggression, limp %, by position.
- Each stat has a "healthy range" band (e.g. 6-max VPIP 22–28%, PFR 17–23%) and a trend per week.
- Leak counter per rule per 100 hands, to see if a leak is shrinking.

**3.7 Range builder / painter**
- A 13×13 grid: click or drag to paint, a combo counter, weights (0–100%).
- Saved named ranges, e.g. "NL4 BB jam vs open", "Limp-reraise", "UTG open".
- Range text in/out (`QQ+, AK, ATs+`), compatible with the calculator.
- Range vs range equity, and the equity distribution graph.

**3.8 Preflop trainer**
- Charts: open ranges by position, 3-bet vs open, call vs 3-bet, 4-bet/jam.
  - *Charts must be our own or free-licensed*, not copied from paid tools.
  - Start with the simplified charts from `STUDY_GUIDE.md`.
- Drill mode: random spot, you pick fold/call/raise, then immediate feedback and a score.
- **"Drill my leaks"** mode builds questions from your flagged hands.

**3.9 Spot quiz from your own hands**
- Turns flagged hands into quiz cards: "You have 77, BB jams 84 bb, pot is X, you call Y. Call or fold?" Then it reveals the equity vs a chosen range, the pot odds and the verdict.
- **Spaced repetition** (SM-2 style): cards you get wrong come back sooner.

**3.10 All-in EV adjustment**
- For hands that went all-in before the river, compute your equity at the moment of all-in and show "luck" (actual result − EV). That separates bad play from bad luck, e.g. the 102 bb T9c flush.

### Phase 3: Solver
**3.11 Simplified solver (own implementation)**
- **General input:** the solver takes a `Spot` (see section 5), not a hand history. A spot can be:
  - Created from **any** imported hand (any site, table, stakes, date) at the current decision, with villain's range picked from your saved ranges.
  - Typed in the **spot editor**: board, pot, effective stacks, both ranges, bet and raise sizes.
  - Loaded from the **spot library** (saved spots, exportable as JSON).
- Solutions are cached by spot, so reopening a solved spot is instant.
- A **CFR+ / Discounted CFR** solver for:
  1. **River spots** (one street, two players, ranges given, 1–3 bet sizes). Small trees, solved in seconds in a Web Worker.
  2. **Turn + river** with limited bet sizes (later; needs more memory and time).
- Output per hand class: action frequencies (bet / check / call / fold / raise), EV, a strategy grid coloured like GTO Wizard.
- Built-in correctness checks: exploitability (Nash distance) shown with every solution; stop when below e.g. 0.5% of the pot.

**3.12 Option: integrate an open-source solver instead**
- There are open-source postflop solvers written in Rust or C++ that can compile to WebAssembly. Check the **licence** before reusing one (several are AGPL/GPL). For a personal, non-distributed tool that's usually fine, but decide consciously.
- Decision point at the start of Phase 3: build vs integrate. Compare speed, memory, licence and maintenance.

**3.13 Preflop solving: not planned.** Use charts. Preflop solving is very expensive, and charts cover it.

### Phase 4 (nice to have)
- Export a hand as text or an image to share with a coach or forum.
- Opponent notes and tags imported from your hands ("maniac", "station").
- More format adapters: other sites' hand histories, and a simple text format for hands you type in or copy from a forum.
- A session journal: mood, sleep, stop-loss hit, which correlates with results. (Now planned in detail as the check-in and emotion notes in 3.17–3.18.)
- A tournament module: ICM calculator, push/fold charts, bubble factor (aligned with the tournament-review session).

### Phase 5: Player profile, daily practice, AI coach
This phase sits **on top of** Phases 1–4. It reuses their data (hands, flags, stats, quiz results, equity engine, solver) and removes nothing. Everything in 3.14 and 3.15 works offline without AI; 3.16 adds AI on top.

**3.14 Player profile ("My game"): a local learning database**
- **Concept map** (a data file, easy to extend), grouped:
  - Preflop: open ranges, limping/iso-raising, 3-bet sizing, calling 3-bets out of position, facing 4-bets and jams.
  - Postflop: c-betting, barrel selection, bluff-catching, river calls, stack-off discipline with one pair, draws and pot odds, donk leads, playing sets and big hands.
  - Mental game and habits: late sessions, multi-tabling, after a big loss, table selection.
- **For each concept the profile stores:**
  - A mastery score from 0 to 100, with a confidence level.
  - A trend, and when you last practised it.
  - Leak rate in real play (flags per 100 hands from the leak finder).
  - An **evidence list**: the hands, quiz answers and drills behind the score, so the app can always show *why* it thinks something.
- **How it learns** (deterministic and explainable, no AI needed):
  - A correct answer raises mastery and a wrong one lowers it. How much depends on the question's difficulty and your current score (an Elo-style update).
  - A leak flag in a **real** hand counts more than a quiz answer.
  - Mastery slowly decays when a concept isn't practised (forgetting curve).
  - AI review verdicts count as weaker evidence than engine-checked answers.
- **Habits and patterns** come from your sessions: results by time of day, session length, what happens after a big loss, how many tables. Examples: "late sessions (after 02:00) cost 18 bb/100", "after losing 50 bb+, your VPIP rises by 9 points".
- **Goals and preferences:** target stakes, minutes per day, focus areas, difficulty, language.
- **You stay in control.** You can see and correct the profile ("I've fixed this", reset a concept, hide a hand). You can also export, import or reset all of it.

**3.15 Daily practice ("Today")**
- One button: **Start today's practice**. It builds a session of the length you set (default 15–20 min) from:
  - about 40% your weakest concepts,
  - about 30% quiz cards that are due (spaced repetition),
  - about 20% new flagged hands from your latest sessions,
  - about 10% review of strong concepts so you keep them.
  These weights are settings.
- **Offline scenario generator** (no AI needed). Each concept has templates with parameters: position, stack depth, board texture class, bet size, villain type.
  - The answer key comes from the engine (equity vs a range + pot odds), the charts or the solver. Example template: "you have a pair below the top card and face a 60–120 bb jam".
  - **"Similar to my mistake":** the generator takes a flagged hand's features (concept, position, pot type, hand class, sizing) and varies the cards, board and sizes, so you get new spots that test the same idea.
- After the session you see a summary: score, mastery changes per concept, streak and time spent. It feeds back into the profile.
- If a **study plan** exists (3.16c), "Today" follows it.

**3.16 AI coach (optional, opt-in)**
Each feature is a button where it makes sense:

| Button | Where | What you get (structured, saved locally) |
|---|---|---|
| **a. Ask coach about this hand** | Replayer | For each of your decisions: what you did, the alternatives, villain's likely range, equity and pot odds (**computed by the app's engine** and given to the AI, not invented), a verdict (good / OK / mistake / big mistake), concept tags and a one-line lesson |
| **b. Review this session** | Session detail, Study queue | Top 3 leaks with hand links, what went well, mental-game notes (time, tilt signs), 3 rules for next session |
| **c. Make my study plan** | Plan page, Profile | A 1–4 week plan built from your profile and goals: days, concepts, hands to review, drill counts, short theory topics. You can edit it, and "Today" follows it |
| **d. Make drills like this mistake** | Replayer, Study queue, Profile | N new scenarios similar to a chosen mistake, as JSON. Every scenario is **checked by the engine** (legal cards, consistent pot and stacks). Its answer is engine-checked when possible (equity / pot-odds questions); otherwise it's labelled "coach's opinion". Saved to the scenario library |
| **e. Explain** | Quiz answer, chart cell, solver result, equity result | A plain-language explanation at your level |
| **f. Coach chat** | Coach page | Free questions. You choose what context to share (profile summary, a hand, a session) |
| **g. What should I work on?** | Stats, Profile | Top priorities from your stats and profile, with links to drills |

- **Provider adapter:** `LLMProvider { id, models, generate(task, input, schema, options) }`.
  - **Claude is first.** Default model `claude-opus-5-5`, chosen in Settings. A cheaper model (e.g. `claude-haiku-5-5`) can be picked for bulk drill generation.
  - Other providers (OpenAI, Gemini, a local model) can be added later behind the same interface.
  - A **mock provider** returns canned answers for tests.
- **How Claude is called.** Plan level only; re-check against the current Claude API docs when building:
  - The official `@anthropic-ai/sdk` runs inside the local helper server.
  - Credentials come from `ant auth login` or the `ANTHROPIC_API_KEY` environment variable, never from the browser.
  - **Structured outputs** (JSON schema) are used for reviews, plans and drills, and every response is validated again in the app.
  - **Streaming** for long reviews and chat.
  - **Prompt caching:** the fixed system prompt, coaching guide and profile summary go first, and the specific hand goes last.
  - **Adaptive thinking** with an **effort** level per feature: higher for hand and session reviews, lower for "Explain".
  - Responses with `stop_reason` "refusal" or "max_tokens" are handled with a clear message.
  - **Message Batches** (cheaper, asynchronous) for "prepare tomorrow's drills" and bulk reviews of a whole session.
- **Guardrails:**
  - Poker maths always comes from the engine. The AI explains; it doesn't calculate.
  - Opponent names become P1, P2… and your nickname becomes "Hero" before anything is sent.
  - **The AI coach pauses while a table looks active**, i.e. a hand-history file changed in the last few minutes. That keeps it study-only (no real-time assistance).
  - Every AI result stores the model, prompt version and date. You can rate it 👍/👎, and disagreements are kept.
- **Cost control:**
  - Estimated tokens and cost are shown before sending.
  - A monthly budget cap in Settings; the app blocks calls above it.
  - A local usage log (tokens and cost per call).
  - Results are cached by (hand, feature, prompt version), so the same question is never paid twice.
  - A global **AI off** switch.

### Phase 6: Focus, emotions, Learn library
Also **on top of** Phases 1–5, and all offline (AI only adds optional extras). Until now, weak points existed only inside "My game" and the AI-only "What should I work on?" button. 3.17 gives them their own page that works without AI.

**3.17 Weak points and "Next session focus"**
- **Weak points list** (page "Focus"): your top weak points right now, ranked by cost. Each one shows:
  - **What:** the concept, e.g. "Calling big jams too wide".
  - **How often:** leak rate per 100 hands, recent vs before (trend arrow).
  - **What it costs:** bb lost in flagged hands, last 30 days.
  - **Proof:** links to the hands.
  - **Fix:** a one-line rule, a link to the Learn article and decision template (3.19), and a "Drill this" button.
  - Sources: leak rates (M4), mastery (M10), emotion patterns (3.18) and habits.
- **Next session focus card.** A short, simplified summary: **at most 3 "do" rules + 2 "keep in mind" notes**, written in plain language from templates (no AI needed). Examples:
  - "You open-limped 9 times in your last 300 hands. **First in: raise or fold, never limp.**"
  - "3 of your 4 biggest losses were calling all-ins with one pair. **Facing a jam: only QQ+/AK unless you have a read.**"
  - "Keep in mind: your results drop after 02:00 (−18 bb/100). **Stop by 01:30.**"
  - "Keep in mind: after a 50 bb loss you played 40% more hands. **After a big loss, take a 5-minute break.**"
  - How rules are picked: the biggest cost × recent trend, with at least one mental-game note if an emotion or habit pattern exists. Rules you have fixed (no flags in the last 500 hands) drop off, and you get a "fixed ✓" message.
  - You can **pin your own rules** (e.g. "max 2 tables", "stop-loss 2 buy-ins"), edit or hide generated ones, and see which rules were active in each session.
- **Before / after session check-in** (optional, 20 seconds):
  - Before: mood, energy, sleep, how long you plan to play, stop-loss. It shows the focus card to read **before** you start.
  - After: how it went, emotions felt, did you follow the rules (yes/partly/no per rule).
  - Rule-following is tracked, e.g. "followed 'no limps' in 4 of the last 5 sessions".
- **Fair play:** the focus card is general, personal notes you read before you play. It never says anything about a specific live hand. Showing it to you *during* a hand or on top of the poker client is not planned.
- **AI extra (if on):** "Rewrite my focus in coach's words" or "add one rule from my last session review". The same 3+2 limit applies.

**3.18 Emotion notes (tilt tracker)**
- In the **replayer**, on any hand or decision, one tap adds an emotion tag:
  - Tilt / angry.
  - Wanted to win it back (revenge).
  - Excited / overconfident.
  - Scared money / fear.
  - Bored / auto-pilot.
  - Tired.
  - Distracted (other tables, phone).
  - Rushed (time bank).
  - Your own custom tags.
- Optional intensity (1–3) and a short note. Keyboard shortcuts (1–9) and quick buttons.
- The same tags work on a **whole session** (from the after-session check-in) and on a **stretch of hands** (select a range in the session's hand list).
- The Phase 4 "session journal" idea (mood, sleep, stop-loss) is covered by the check-in in 3.17 and these tags.
- **Emotion patterns** (shown on My game and Focus, with a minimum sample size):
  - Mistake rate and bb/100 per emotion tag, e.g. "hands tagged 'win it back': 3x more leak flags, −45 bb/100".
  - Which emotions come before your biggest losses, e.g. tilt usually starts after a lost all-in.
  - Patterns by time of day and session length.
- **Suggested tags:** the app suggests a tag (never sets it on its own) when the pattern looks like tilt. Examples: VPIP jumps after a big loss, several flags in a row, playing past your planned time. You confirm or dismiss.
- The emotion data feeds the player profile's **mental game** concepts (3.14) and the Focus card (3.17).
- Emotion data is private. It is **never sent to the AI** unless you tick "include emotion notes" for that request.

**3.19 Learn library (page "Learn")**
A built-in, searchable reference. Our own content, stored as data files (markdown + JSON), so it's easy to add to. It links both ways with the concept map, leak rules, Focus rules, quiz answers and "Explain" buttons.

| Tab | What's in it |
|---|---|
| **Glossary (jargon)** | Short definitions with a mini example: VPIP, PFR, 3-bet, 4-bet, squeeze, iso-raise, limp, c-bet, donk bet, barrel, check-raise, float, probe, overbet, polarised vs merged/linear range, capped range, blocker, nut advantage, range advantage, SPR, MDF, fold equity, implied odds, reverse implied odds, equity realisation, ICM, cooler, punt, tilt, run-out, backdoor draw, gutshot, OESD, set vs trips, kicker, rake, bb/100, EV, all-in EV… **Hover any jargon word anywhere in the app** to see its definition |
| **Concepts** | One short article per concept in the concept map: what it is, why it matters at micro stakes, common mistakes (with your own example hands if you have any), and a "Drill this" button |
| **Poker math** | Pot odds; equity; outs; implied odds; expected value (EV) with worked examples; minimum defence frequency (MDF); bluff break-even (alpha = bet / (pot + bet)); value-to-bluff ratios by bet size; combo counting (pairs 6, suited 4, offsuit 12, with card removal); SPR and commitment; fold equity for jams; rake effect. Each with a small interactive calculator from the engine |
| **Fast calculations** | Rules of thumb with their error shown: **rule of 2 and 4** (outs × 2 per card, × 4 on the flop with two cards to come, corrected above 8 outs); a **pot-odds table** for common sizes (¼ pot → 17%, ⅓ → 20%, ½ → 25%, ⅔ → 29%, ¾ → 30%, pot → 33%, 2× pot → 40%); common equities (pair vs two overcards ≈ 55/45, overpair vs underpair ≈ 80/20, flush draw on the flop ≈ 35%, OESD ≈ 32%, gutshot ≈ 17%); quick combo counts; bb/100 and variance ballparks |
| **Decision templates** | Step-by-step **ways to think** for common spots (see below), as checklists you can open on any decision in the replayer, quiz or scenario |
| **Tips and tricks** | Short practical tips grouped by topic (micro-stakes exploits, bankroll, table selection, session management, tilt control), each linked to the concept and any Focus rule it supports |

- **Decision templates** (thinking patterns). Each is a numbered checklist with prompts, the numbers filled in by the engine when opened from a real spot:
  1. **Facing a bet (call / fold / raise):** what does this bet size usually mean at these stakes? → villain's range → my equity against it → price (pot odds) → implied / reverse implied odds → anything better than calling (raise)? → decide.
  2. **Facing an all-in:** villain's jam range (and reads) → my equity → price → is it ≥ the price? → decide; ignore "I've already put in a lot" (sunk cost).
  3. **Should I c-bet?** Who has the range advantage on this board? → how many players → board texture (dry/wet) → what do I want worse hands to do? → size, or check.
  4. **River: value bet, bluff or check?** What worse hands call? → what better hands fold? → if neither, check → choose size from my range and blockers.
  5. **River bluff-catch:** does villain have enough bluffs at this size? (alpha vs MDF) → what do my cards block? → villain type → decide.
  6. **Preflop first in / facing a raise:** position → chart → stack depth → villain type → raise / call / fold and size.
  7. **Big pot with one pair:** how many streets of value? → what does the action say? → "one pair + raised + called = usually beaten" check.
  8. **Mental check before a big decision:** am I tilted / chasing / tired? → would I make this play at the start of a session?
- In the replayer and quiz, **"Think it through"** opens the matching template next to the decision. You fill in each step, and your answers are saved as part of the hand note.
- **Fast-math trainer:** timed drills for pot odds, outs → equity, combo counting and MDF/alpha. Accuracy and speed are tracked, and the results feed the profile (concept "poker maths").
- **AI extra (if on):** "Explain this differently" and "Give me another example" on any Learn page. The original text stays as written.

**3.20 Fair play for Phases 5–6**
- Everything above is for study before or after playing. The equity tool, templates, math trainer and AI must not be used on a live hand. The active-table guard (3.16) also shows a reminder on the Learn calculators.

### Phase 7: Insights, more trainers, cash/tournament, routines
Also **on top of** everything above. It reuses existing pieces (stats, leak rules, profile, Focus, Learn, check-in, Trainer, export) instead of building parallel ones. All offline; the AI coach can explain any of it via the existing "Explain" button.

> Not added because it already exists: **written text notes on hands** are already planned (hand notes in 3.3 / M3.5, emotion notes with a note in 3.18, template answers in 3.19).

**3.21 Cash / Tournament mode switch**
- A switch in the top bar: **Cash · Tournament · All**. It **filters** the whole app and never changes data:
  - Sessions, Stats, Study queue, Focus, My game, Reports and Today show only that game type.
  - Leak-rule thresholds get a per-game-type override (an extension of the per-stakes config in 3.4).
- **Tournament results:** each tournament records buy-in + rebuys + add-ons, prize, finishing position and players. From those: ROI, ITM %, average finish and profit over time. The Fortuna tournament files are already marked as tournaments by the importer.
- **Tournament leak rules** (new plug-in rule files, same format as L1–L10). Examples: min-raise then fold, folding pairs when short-stacked, not jamming ≤ 12 bb in late position, calling off on the bubble without the ICM price.
- The tournament-review session's findings can be added as rules and Learn articles.

**3.22 Variance simulator (Tools → Variance)**
- Inputs: your win rate and standard deviation, **taken from your own hands** (bb/100, with the uncertainty shown), number of hands, and optionally the bankroll in buy-ins.
- It simulates thousands of possible results. You see:
  - Result bands (e.g. 5%–95%).
  - The chance of being down after N hands.
  - Typical and worst downswings.
  - "**Your current downswing is normal: X% of winning players at your win rate have one this big.**"
- Uses all-in EV (3.10) when available to show how much of a swing was luck.
- Tournament mode: ROI and ITM variance from finishing positions.
- Linked from Focus when a downswing coincides with tilt tags ("this downswing is normal, don't chase it").

**3.23 Monthly report card (Insights → Reports)**
- Built automatically at the end of each month (a weekly version is optional), shown on Home, kept in an archive, and exportable as PDF / print.
- Contents, this month vs last month:
  - Results for cash and tournament separately, bb/100, all-in EV and luck.
  - Key stats and leak rates, leaks fixed and new.
  - Mastery changes.
  - Study time, drills and quizzes.
  - Focus rules followed.
  - Emotion and lifestyle summary.
  - Experiments finished, achievements earned.
- A **grade per area** (A–E), from transparent rules, e.g. "Discipline: B, you followed 'no limps' in 9 of 11 sessions".

**3.24 Leak experiments (Insights → Experiments)**
- Set one up as a hypothesis + change + measure, e.g. "For 2,000 hands I stop calling 3-bets OOP with offsuit hands; measure bb/100 in 3-bet pots and the leak rate". Pick from your weak points, Focus rules or the exploit playbook.
- The app tracks:
  - **Compliance:** did you actually make the change, measured from the hands.
  - **Result vs your baseline**, with an honest "not enough data yet" until the sample is large enough.
- At the end: a summary, plus a choice to promote it to a pinned Focus rule or a playbook entry, or drop it. Shown in the monthly report.

**3.25 Table, stakes and time analysis (Insights → Where & when)**
- bb/100, leak rate and tilt tags split by stakes, table, players at the table, time of day, day of week, session length, **number of tables at once** (from overlapping sessions) and minutes into the session. Each split carries a sample-size warning.
- **"When to walk away" from your own data**, for example:
  - "After 90 minutes your bb/100 drops by 30."
  - "After a 2 buy-in loss your leak rate doubles."
  - "With 3+ tables you make 2x more mistakes."
- Each finding becomes a suggested sit-down / leave rule for Focus (you accept or ignore it).

**3.26 Population tendencies (Insights → Population)**
- What players at **your stakes** do on average, from all your imported hands (opponents anonymised): VPIP/PFR spread, limp %, fold to c-bet, fold to 3-bet, check-raise %, river bet → how often it's value at showdown, showdown hands by line.
- **Exploits as plain sentences** with evidence and sample size, e.g. "At NL4 players fold to flop c-bets 58% → c-bet more often on dry boards". One click adds them to the exploit playbook (3.29).
- Study only: these are general tendencies for reviewing, not a live HUD.

**3.27 More trainers (Practice → Trainer gets new tabs)**
The existing preflop trainer (3.8) stays as the first tab. New tabs:

| Tab | How it works | Where the answer comes from |
|---|---|---|
| **Range memory** | Pick a spot (e.g. CO open, BB vs BTN 3-bet), paint the range from memory on the RangeGrid | Your charts (3.8): overlap score, missing and extra hands highlighted; spaced repetition for charts you forget |
| **Board texture** | Random flops (or flops from your hands): classify dry/wet, paired, monotone, connected, high/low; say who has range and nut advantage; pick c-bet frequency and size | Engine: range-vs-range equity and nut share for the chosen ranges; solver for river spots when available; otherwise the c-bet decision template, labelled "rule of thumb" |
| **Bet sizing** | A spot and a purpose (value, bluff, protection): choose ⅓, ½, ¾, pot, overbet or jam | River spots: the solver (M9); other streets: sizing templates by texture, SPR and range, labelled "rule of thumb" |
| **Guess their hand** | Replays your hands where a villain **showed cards**, with those cards hidden. On each street you mark villain's likely range (categories or the grid), then the cards are revealed | Score = weight you put on the actual hand, minus a penalty for overly wide ranges; trains the "hand reading" concept |
| **Push/fold & ICM** (tournament mode) | Short-stack jam / call decisions by position, stack and antes; bubble and final-table ICM quizzes | Engine-computed push/fold equilibrium charts (our own calculation) and an ICM calculator (Malmuth–Harville) with the real payouts |

- All results feed the profile (new concepts: range memory, board texture, bet sizing, hand reading, push/fold, ICM).
- Daily practice (3.15) can pick from these tabs, and "Drill this" on Focus can open them.
- **ICM calculator** also appears under Tools.

**3.28 Routines, goals and habits**
- **Warm-up (about 5 min, before playing).** Buttons on Home and the top bar:
  1. Before check-in.
  2. Next session focus card.
  3. 3 quiz questions on your weakest concept.
  4. 1 fast-math drill.
  5. Set your planned stop time.
- **Cool-down (about 3 min, after playing).**
  1. Rescan.
  2. After check-in.
  3. The app shows your **3 biggest pots**: tag emotions and mark 1 hand to review.
  4. Answer rule-following.
- Both are logged, so you can see whether sessions with a warm-up go better (shown in Where & when and the report).
- **Achievements, levels and weekly goals.** This extends the Goals page from M10.6.
  - XP for study, drills, warm-ups, rule-following and finished experiments, **never for money won**, so it rewards good habits, not results.
  - Badges, e.g. "500 hands without an open-limp", "7-day study streak", "10 warm-ups", "first experiment finished".
  - Weekly goals (hands, study minutes, drills, sessions with warm-up) with progress bars on Home.
  - Can be switched off.
- **Calendar and reminders (Me → Calendar).**
  - A week view with planned play sessions (stakes, length, stop time) and study blocks. Study plan items (3.16c / M11.5) are placed in it automatically.
  - Browser notifications while the app is open (with your permission), plus an export to your own calendar (`.ics`).
  - **Planned vs actual:** played longer than planned, outside planned times, skipped study. This feeds habits and the report.
- **Lifestyle factors** (extends the check-in from 3.17). Optional fields: sleep hours, alcohol (none / some / a lot), exercise today, caffeine, stress, hunger.
  - Their links to bb/100, leak rate and tilt tags show on My game, Where & when and the report, with sample-size warnings and a "linked, not proven cause" note.

**3.29 Exploit playbook (Learn → Playbook)**
- Your own notebook of exploits: "**If** [population / player type] does X at [stakes], **then** do Y". Each entry has:
  - Evidence: population stats, hands, experiments.
  - Status: idea → testing → confirmed → dropped.
  - Links to Learn articles, Focus rules and experiments.
- Player types (station, nit, maniac, regular, population) are tags. This builds on the Phase 4 "opponent notes and tags" idea without adding a live HUD.
- New entries can come from Population (3.26), experiments (3.24), AI session reviews (3.16b) or be written by hand.

**3.30 Reading list (Learn → Reading list)**
- Books, videos, articles and courses with title, author, link, concepts, status (to read / reading / done), rating, and **your notes and key takeaways**.
- A short starter list per concept (our own curated list; you add more).
- Your weak points (3.17) suggest items for their concepts.
- Takeaways can be turned into a playbook entry or a Focus rule.

**3.31 Automatic backup (Settings → Backup)**
- Daily (and on close) backup of the whole database to a folder you choose (e.g. a OneDrive folder). Keeps the last N backups, with one-click restore and a backup status on Settings.
- Optional password encryption (the browser's built-in crypto), recommended because of emotion and lifestyle data.
- The API key is never in a backup (it lives only in the helper server).
- Uses the same export format as M2.5.

**3.32 Share hand packs (Sessions / Replayer → Share)**
- Select hands → **export an anonymised hand pack**. Names are removed, and emotion and lifestyle data are excluded unless you tick them. You can add questions at chosen decisions ("what do you do here?").
- A friend or coach opens it in their copy of the app, or as a **single standalone HTML quiz page** that needs no app, answers, and sends back an answers file.
- Import their answers to **compare** side by side with yours and the engine's numbers.
- This extends the Phase 4 "export a hand to share" idea.

---

## 4. Screens
1. **Home:** last session summary, "5 hands to study", leak trend, streak.
2. **Sessions:** list, then a session detail with its hands, sorted and filterable.
3. **Hand replayer:** table, action log, notes, the "Equity" and "Solve" buttons.
4. **Study queue / Quiz:** cards from flagged hands.
5. **Ranges:** painter and library.
6. **Trainer:** preflop drills.
7. **Stats:** dashboard and leak counters.
8. **Solver:** spot editor (ranges, board, pot, stacks, sizes) or a spot from any hand, then a strategy grid; spot library.
9. **Settings:** hand-history folders (several allowed), hero nickname(s), auto-rescan on/off, leak-rule thresholds, units (€/bb), theme, 4-colour deck, data export and delete.
10. **Today** (Phase 5): "Start today's practice", today's plan card, streak, end-of-session summary.
11. **Scenarios** (Phase 5): the scenario library (offline-generated and AI-generated), filter by concept, "make more like this".
12. **My game / Profile** (Phase 5): concept map with mastery bars, evidence per concept, habits and patterns, goals, "What should I work on?".
13. **Study plan** (Phase 5): the current plan by day, with edit, "make a new plan (AI)" and history.
14. **Coach** (Phase 5, only when AI is on): chat, saved reviews, usage and cost this month.
15. **Settings → AI** (Phase 5): on/off, provider and model, effort per feature, monthly budget, what context may be shared, connection test.
16. **Focus** (Phase 6): weak points list, the "Next session focus" card (3 do + 2 keep in mind), pinned rules, rule-following history, before/after check-in.
17. **Learn** (Phase 6): tabs Glossary, Concepts, Poker math, Fast calculations, Decision templates, Tips and tricks; fast-math trainer; search.
18. **Emotion notes** (Phase 6) aren't a separate page: they live in the Replayer, the session hand list and the after-session check-in. Their patterns show on Focus and My game.
19. **Insights** (Phase 7), one page with tabs: Reports, Experiments, Where & when, Population.
20. **Variance** and **ICM calculator** (Phase 7), under Tools.
21. **Trainer** (existing page) gets new tabs (Phase 7): Range memory, Board texture, Bet sizing, Guess their hand, Push/fold & ICM. Preflop stays the first tab.
22. **Calendar** and **Achievements & goals** (Phase 7), under Me. Achievements extends the existing Goals page.
23. **Playbook** and **Reading list** (Phase 7), as new tabs on the Learn page.
24. **Warm-up** and **Cool-down** (Phase 7): short guided flows, started from Home or the top bar.
25. **Settings → Backup** (Phase 7): folder, schedule, encryption, restore.

### 4.1 Navigation and buttons
New features are **added** to the existing pages; nothing is removed or renamed.
- **Sidebar with five groups** (on a phone, a bottom bar with the same groups):
  - **Review:** Home, Sessions, Replayer, Study queue.
  - **Practice:** Today, Quiz, Trainer, Scenarios.
  - **Tools:** Equity, Ranges, Solver, Spot editor.
  - **Me:** My game, Study plan, Stats, Coach.
  - **Settings.**
  - Phase 6 adds **Focus** to "Me" and a sixth group, **Learn** (Glossary, Concepts, Poker math, Fast calculations, Decision templates, Tips, Math trainer), placed before Settings.
- **Home** gets two cards: "Start today's practice" and "Today's plan", next to the existing "last session" and "5 hands to study".
- Phase 6 adds a third Home card, **"Next session focus"** (the 3 + 2 rules), with "Start check-in" and "Open Focus" buttons.
- **Phase 7 additions to navigation:**
  - **Top bar:** the **Cash · Tournament · All** switch, plus **Warm-up** and **Cool-down** buttons.
  - **New group "Insights"** (between Me and Learn): Reports, Experiments, Where & when, Population.
  - **Tools:** + Variance, ICM calculator.
  - **Me:** + Calendar, Achievements & goals.
  - **Learn:** + Playbook, Reading list tabs.
  - **Settings:** + Backup.
  - **Home:** + "This week's goals" progress card, the latest report card when a new month starts, and a warm-up reminder before a planned session.
- **New buttons on existing pages** (AI buttons are hidden when AI is off, and greyed out while a table is active):

| Page | Existing buttons (kept) | Added buttons |
|---|---|---|
| Replayer | step controls, notes, Equity, Solve | Ask coach, Make drills like this, Add to plan |
| Session detail / Study queue | filters, open hand | Review this session (AI), Drill these hands |
| Quiz / Trainer | answer buttons | Explain, Practise this concept more |
| Stats | filters | What should I work on? |
| Equity / Solver | calculate / solve | Explain |
| Ranges | paint, save | Use in a drill |
| Replayer (Phase 6) | everything above | Emotion tag (quick buttons + keys 1–9), Think it through (decision template), jargon hover |
| Session detail (Phase 6) | everything above | Tag emotion on selected hands, After-session check-in |
| Quiz / Trainer / Scenarios (Phase 6) | everything above | Think it through, Learn more (opens the concept article) |
| My game / Stats (Phase 6) | everything above | Open Focus, Emotion patterns |
| Focus (Phase 6) | n/a (new page) | Drill this, Pin rule, Edit / hide rule, Mark as fixed, Start check-in |
| Learn (Phase 6) | n/a (new page) | Search, Drill this, Open calculator, Start math trainer, Explain differently (AI) |
| Sessions / Replayer (Phase 7) | everything above | Share hand pack, Add to experiment, Open in Guess their hand (if villain showed) |
| Stats / My game (Phase 7) | everything above | Is this downswing normal? (opens Variance), Where & when |
| Focus (Phase 7) | everything above | Start experiment from this weak point, Add to playbook, Suggested leave rules |
| Learn (Phase 7) | everything above | Playbook: new entry / test it (experiment); Reading list: add, mark done, turn takeaway into rule |
| Trainer (Phase 7) | preflop drills | New tabs (see 4, item 21) |
| Population (Phase 7) | n/a (new page) | Add exploit to playbook |
| Settings (Phase 7) | everything above | Back up now, Restore, Choose backup folder |

---

## 5. Data model and parsing rules
The data model is **site-independent**. Every format adapter produces the same objects.
```
Session  { id: "<site>:<sessionId>", site, format, table, game: NLHE, maxSeats, stakes {sb, bb, ante, unit: cents|chips, currency?},
           start, duration, heroName, type: cash|tournament }
Hand     { id: "<site>:<handId>", sessionId, start, buttonSeat, players[], streets[], board[], pot, rake, heroNet, heroNetBB, flags[], tags[], notes }
Player   { name, seat, position, startStack, cards?: Card[] (length = game's hole cards), bet, win, rake }
Action   { street: PRE|FLOP|TURN|RIVER, player, type, amount, toAmount?, allIn }
Spot     { game, board[], pot, effStack, players: [{ position, range }], toAct, betSizes, raiseSizes, raiseCap, source?: handId }
```
- IDs are prefixed with the site so hands from different sites can never collide.
- Amounts are integers in the session's `unit`; bb is derived.
- The hero is matched against the nickname list in Settings.

**Phase 5 additions** (new tables; the objects above are unchanged):
```
Concept      { id, group: preflop|postflop|mental, name, description, templateIds[] }          // from a data file
Mastery      { conceptId, score 0–100, confidence, trend, lastPractised, leakRatePer100 }
Evidence     { id, conceptId, source: realHand|quiz|drill|aiReview|userCorrection, refId, correct?, weight, date }
PracticeLog  { id, date, minutes, items[{ kind, refId, conceptId, correct, timeMs }], masteryBefore, masteryAfter }
Scenario     { id, conceptId, spot: Spot, heroCards, question, options[], answerKey?, answerSource: engine|chart|solver|ai,
               origin: template|similarToHand|ai, parentHandId?, difficulty }
StudyPlan    { id, created, weeks, days[{ date, items[{ kind, conceptId?, refId?, count?, minutes }] }], source: auto|ai, status }
Goals        { targetStakes, minutesPerDay, focusConcepts[], difficulty, language }
AIResult     { id, feature, inputHash, model, promptVersion, provider, output (validated JSON), rating?, created }
AIUsage      { id, date, feature, model, inputTokens, outputTokens, cachedTokens, estCost }
```

**Phase 6 additions** (new tables; nothing above changes):
```
EmotionTag   { id, scope: hand|decision|handRange|session, refIds[], tag (built-in or custom), intensity 1–3, note?, suggested: bool, date }
CheckIn      { id, sessionIds[], when: before|after, mood 1–5, energy 1–5, sleepHours?, plannedMinutes?, stopLoss?, emotions[], rulesFollowed[{ruleId, yes|partly|no}] }
FocusRule    { id, kind: do|keepInMind, text, source: generated|pinned|ai, conceptId?, evidence[], status: active|hidden|fixed, created }
WeakPoint    { conceptId, leakRate, trend, bbCost30d, handIds[], fixRule, learnArticleId, templateId }   // computed, not stored
LearnItem    { id, tab: glossary|concept|math|fastCalc|template|tip, title, body (markdown), conceptIds[], aliases[], calculator? }
DecisionTemplate { id, title, spotTypes[], steps[{ prompt, engineField? }] }
TemplateAnswer   { id, templateId, handId|scenarioId, answers[], date }
MathDrillResult  { id, drillType, question, answer, correct, timeMs, date }
```

**Phase 7 additions** (new tables; nothing above changes):
```
TournamentResult { sessionId, buyIn, rebuys, addOns, prize, position, entrants, payouts[] }   // units: cents
Report           { id, period: month|week, start, end, gameType, sections{…}, grades{area: A–E, reasons[]}, created }
Experiment       { id, hypothesis, change, metric, baseline{…}, targetSample, start, end?, compliance, result?, status, linkedRuleIds[] }
SegmentStat      { dimension: stakes|table|players|hour|weekday|sessionLength|tablesAtOnce|minutesIn, key, hands, bb100, leakRate, tiltTags }  // computed
PopulationStat   { stakes, stat, value, sample, updated }                                                                       // computed cache
TrainerResult    { id, trainer: rangeMemory|boardTexture|betSizing|guessHand|pushFold|icm, itemRef, answer, score, timeMs, date }
Routine          { id, kind: warmup|cooldown, date, steps[{ step, done }], sessionIds[] }
Achievement      { id, badgeId, earned }      WeeklyGoal { week, kind, target, progress }      Xp { date, source, amount }
CalendarEvent    { id, kind: play|study, start, end, stakes?, planItemId?, actual?{ start, end } }
Lifestyle        { checkInId, sleepHours?, alcohol?, exercise?, caffeine?, stress?, hunger? }                                   // linked to CheckIn
PlaybookEntry    { id, ifText, thenText, stakes?, playerType?, evidence[], status: idea|testing|confirmed|dropped, links[] }
ReadingItem      { id, kind: book|video|article|course, title, author?, url?, conceptIds[], status, rating?, notes, takeaways[] }
BackupLog        { id, date, file, sizeBytes, encrypted, ok, error? }
HandPack         { id, handIds[], questions[{ handId, step, prompt }], includeEmotions: bool, created }   PackAnswers { packId, from, answers[] }
```

**Fortuna XML adapter: parsing rules learned so far (keep as tested facts):**
- `<round no="0">` holds blinds. 1 is preflop (pocket cards listed, `X X` = hidden), 2 is the flop, 3 the turn, 4 the river. **The board `<cards>` tag sits at the end of its round.**
- Action `type`: 0 fold, 1 post SB, 2 post BB, 3 call, 4 check, 5 bet, **23 raise (sum = raise-TO total for the street)**, **7 all-in (sum = amount added)**. Unknown codes are kept and reported, never dropped silently.
- `bet=` is the total put in **including uncalled bets**. `win=` **excludes** the returned uncalled part. So net = win − min(bet, largest opponent bet).
- `chips=` is the stack at hand start. Stacks jump between hands from **auto top-up**, so session totals must come from hand nets, not from `chipsin`/`chipsout`.
- Positions come from the dealer flag and the blind posters (seats are not contiguous). Position names work for 2–10 players. The full table is in test G3, e.g. 6-max: UTG, HJ, CO, BTN, SB, BB; 9-max: UTG, UTG+1, UTG+2, LJ, HJ, CO, BTN, SB, BB.
- Currency text may arrive mis-decoded (`€` as `â‚¬`), so parse numbers by stripping non-digits, and read the file as UTF-8.

---

## 6. Architecture
```
/src
  parser/        adapter.ts (FormatAdapter interface + registry + detect), positions.ts, money.ts, validate.ts
    formats/fortuna/   xml.ts, actions.ts, index.ts (the Fortuna adapter)
    formats/<next>/    (later: other sites, a plain-text format)
  engine/        cards.ts, evaluator.ts (7-card), equity.ts (enumerate + MC), ranges.ts (parse/expand/format), spot.ts
  analysis/      stats.ts, leaks/ (one file per rule), leakConfig.ts (thresholds), allinEV.ts
  solver/        tree.ts, cfr.ts, river.ts (Phase 3), worker.ts, cache.ts
  study/         queue.ts, srs.ts (spaced repetition), quiz.ts
  store/         db.ts (IndexedDB via Dexie), importer.ts (folder scan + dedupe)
  profile/       concepts.json, conceptTagger.ts (flags/hands → concepts), mastery.ts, evidence.ts, habits.ts     (Phase 5)
  practice/      today.ts (daily mix), scenarios/templates/*.ts, similar.ts (variations of a mistake), plan.ts (Phase 5)
  ai/            provider.ts (LLMProvider interface + registry), providers/claude.ts, providers/mock.ts,
                 prompts/*.md (versioned), schemas/*.ts (JSON schemas), anonymise.ts, context.ts (what is sent),
                 validate.ts, cache.ts, budget.ts, activeTableGuard.ts                                             (Phase 5)
  ui/            pages + components (Replayer, RangeGrid, Card, StatsChart, Today, Profile, Plan, Coach…), shell/ (sidebar, routes)
  focus/         weakPoints.ts, focusRules.ts (templates → 3 do + 2 keep in mind), ruleFollowing.ts                   (Phase 6)
  mental/        emotions.ts (tags, custom tags), patterns.ts, tiltSuggest.ts, checkIn.ts                             (Phase 6)
  learn/         content/*.md + index.json (glossary, concepts, math, fast calc, tips), templates/*.json,
                 search.ts, jargon.ts (hover definitions), mathTrainer.ts                                              (Phase 6)
  insights/      variance.ts, reports.ts (+ grades), experiments.ts, segments.ts (where & when), population.ts               (Phase 7)
  trainers/      rangeMemory.ts, boardTexture.ts, betSizing.ts, guessHand.ts                                            (Phase 7)
  tournament/    results.ts, icm.ts (Malmuth–Harville), pushfold.ts (equilibrium charts), leaks/ (tournament rules)       (Phase 7)
  routines/      warmup.ts, cooldown.ts, xp.ts, achievements.json, goals.ts, calendar.ts, ics.ts, lifestyle.ts          (Phase 7)
  playbook/      playbook.ts;   learn/readingList.ts, learn/content/reading/*.json                                       (Phase 7)
  store/         + backup.ts (scheduled backups, encryption, restore);   share/ handPack.ts, standaloneQuiz.ts          (Phase 7)
  ui/state/      + gameMode.ts (Cash · Tournament · All filter, used by every list and stats query)                      (Phase 7)
/server          ai-proxy.ts: tiny Node server on 127.0.0.1, uses @anthropic-ai/sdk, accepts only the app's origin     (Phase 5)
/tests           unit, fixtures (real anonymised XML snippets), e2e, ai-golden/ (expected verdicts for real-AI checks)
```
- Engine, analysis and solver are **pure functions with no UI dependencies**, so they're easy to test.
- **Only `parser/formats/*` knows about a specific site.** Everything after the adapter works on the common data model. The engine and solver don't even need hands: they work on cards, ranges and spots.
- **No hand IDs, player names or file names in `src/`.** Real hands live only in `/tests/fixtures` (enforced by test G6).
- Heavy work runs in workers with progress reporting and cancellation.
- **Privacy:** opponent names are stored locally only. Exports offer "anonymise names".
- **Multi-platform layout:** these folders live in a monorepo (`packages/core`, `packages/ui`, `packages/platform`, `packages/content`, `apps/web`, `apps/desktop`). Storage, file access, secrets, notifications and AI transport go through `platform` interfaces, so web, desktop and mobile share everything else (section 12.4).
- **AI is a layer, not a dependency.** Nothing in `parser/`, `engine/`, `analysis/`, `solver/`, `study/`, `profile/` or `practice/` imports `ai/`. With AI off (or the helper server not running), every Phase 1–5 offline feature works the same.
- **The API key lives only in the helper server** (from `ant auth login` or an environment variable). The browser talks to `127.0.0.1` only.

---

## 7. Milestones
| Milestone | Scope | Done when |
|---|---|---|
| M0 Setup | Node, Vite, TS, test runner, CI script | `npm test` runs, an empty app opens |
| M1 Parser | Fortuna XML → Hand model, nets, positions | All parser tests pass on the 15 real files; totals match the hand-by-hand numbers already computed (e.g. Vallet +€18.24) |
| M2 Store + import | Folder pick, rescan, dedupe | Re-importing the same folder adds 0 hands |
| M3 Replayer | Step through any hand | All 17 study hands replay correctly |
| M4 Leak finder | The rules in 3.4 + study queue | Flags the 17 study hands; few false flags on a sample of normal hands |
| M5 Equity in app | Calculator port + "open from hand" | Matches the reference values in the test plan |
| M6 Stats + ranges | Dashboard, painter | Stats match hand-counted values on fixtures |
| M7 Trainer + quiz | Preflop drills, spaced repetition | Can run a 20-question session from my own hands |
| M8 All-in EV | Luck vs EV | EV numbers match exact enumeration |
| M9 Solver (river) | CFR+ river solver | Passes the solver tests (known toy-game solutions, exploitability threshold) |
| M10 Player profile | Concept map, tagging, mastery, evidence, habits, My game page | Mastery updates follow the rules in 3.14 on fixture histories; every score can show its evidence |
| M11 Daily practice | Today page, offline scenario templates, "similar to my mistake", plan following | A 15-minute session is built from profile + due cards + new flags, every scenario has an engine-checked answer, and the profile updates afterwards |
| M12 AI foundation | Helper server, provider interface, Claude + mock providers, schemas, anonymiser, budget, cache, active-table guard, Settings → AI | All AI tests pass with the mock provider; one real call works end to end; app fully works with AI off |
| M13 AI features | Buttons a–g from 3.16, Coach page, Study plan page, ratings, Batches for overnight drill prep | Each feature returns schema-valid output; generated drills pass engine validation; the AI review agrees with the expected verdicts on the golden set |
| M14 Emotion notes | Tags in the replayer and session list, check-ins, patterns, tilt suggestions | Tags saved and searchable; patterns match hand-counted fixtures; suggestions never auto-apply |
| M15 Focus | Weak points list, Next session focus card, pinned rules, rule-following, Home card | On fixture data the card shows the expected rules (e.g. "no limps" from the Benodet session), max 3 + 2, each with evidence |
| M16 Learn library | Glossary, concepts, math, fast calculations, decision templates, tips, jargon hover, math trainer, "Think it through" | Every concept and leak rule links to an article and a template; every number in the math and fast-calc pages matches the engine |
| M17 Cash/tournament + insights | Mode switch, tournament results and leak rules, variance simulator, monthly report, experiments, where & when, population | Switch filters every page correctly; variance matches known formulas; report numbers match the underlying stats; experiments show "not enough data" until the sample is reached |
| M18 More trainers + ICM | Range memory, board texture, bet sizing, guess their hand, push/fold & ICM, ICM calculator | Every trainer answer is reproducible from the engine/charts/solver; ICM matches known examples; results feed the profile |
| M19 Routines and habits | Warm-up, cool-down, XP/achievements/weekly goals, calendar + reminders + .ics, lifestyle factors | A full warm-up → session → cool-down round trip is logged; planned vs actual is correct; XP never comes from money won |
| M2+ UX foundation (M2.9–M2.13) | Design tokens, component gallery, "?" help tips, onboarding + demo mode, docs skeleton | Gallery shows every component state; accessibility scan clean; help registry and docs build work |
| MD Desktop app (after M5 or M7) | Tauri 2 wrapper, native storage and folder watcher, installers for Windows/macOS/Linux, CI build matrix | The same test suite passes on web and desktop; installers build and start on all three systems |
| M21 UX per milestone (ongoing) | Wireframe before, UX review with Claude after, every milestone | Each milestone has approved wireframes and a review file with findings handled |
| M20 Playbook, reading list, backup, hand packs | Learn tabs, scheduled encrypted backups with restore, anonymised hand packs + standalone quiz page + answer compare | Backup → wipe → restore gives identical data; a hand pack contains no names or emotion data unless ticked; the standalone page works offline |

The step-by-step tasks for each milestone are in **section 9**. Every task lists its tests, which are described in `STUDY_APP_TEST_PLAN.md` (the task → test map is in its section 19, generality tests in section 14, Phase 5 tests in section 15, Phase 6 tests in section 16, Phase 7 tests in section 17, UI/UX, help and docs tests in section 18). The UI/UX plan is in section 10 below, help/documentation in section 11, and the technology stack (web, desktop, mobile) in section 12..

---

## 8. Risks and decisions to make
- **Rules of poker sites:** keep it strictly post-session. No feature that reads the client live or works during a hand.
- **Chart content:** write our own or use free-licensed charts. Don't copy paid tools' content.
- **Solver scope:** full multi-street solving in a browser is heavy, so start with river-only and limited bet sizes.
- **AI and site rules:** using an AI coach *during* play counts as real-time assistance. The AI is study-only: it works on imported finished hands and pauses while a table looks active. Same rule as the equity calculator.
- **AI mistakes:** LLMs can be confidently wrong about poker maths. All numbers come from the engine, AI output is schema-validated, generated drills are engine-checked, and anything unchecked is labelled "coach's opinion".
- **AI cost and privacy:** opt-in, budget cap, cost shown before sending, local usage log, cached results, anonymised hands. Every API call sends data to the provider, so the Settings page says exactly what is shared.
- **API drift:** model names and API features change. Model and effort are settings, prompts are versioned, and the Claude integration is re-checked against the current docs when M12 starts.
- **Fortuna format changes:** keep the parser strict, with clear errors, and real-file fixtures in tests.
- **Node install** is needed to build. If that's a blocker, a no-build single-file version is possible for the MVP (like the calculator), at the cost of structure.

---

## 9. Implementation plan (step by step)

### 9.1 How we work
- **Tests first.** For every task, write its tests (IDs in the "Tests" column, defined in `STUDY_APP_TEST_PLAN.md`), see them fail, then write the code.
- A task is done when `npm run check` (lint + type check + unit tests) is green and its listed tests pass.
- One task = one small commit, with the task ID in the message (e.g. `M1.4 action amounts`).
- Pure logic goes in `parser/`, `engine/`, `analysis/`, `solver/` and `study/` and never imports UI code.
- Money is stored as **integer cents**, and chips are never floats.
- **General by default (section 1.1):** no task may hardcode a site, hero name, table size, stakes or past hand. Real hands are test fixtures only.
- Size: **S** ≈ one sitting, **M** ≈ 2–3 sittings, **L** ≈ a week of evenings.
- **UI, help and docs are part of "done"** (sections 9.24, 10, 11): new UI uses the design tokens and gallery components, has "?" help tips, and the user guide + CHANGELOG are updated in the same commit.

### 9.2 Order and dependencies
```
M0 ─► M1 ─► M2 ─► M3 ─► M4 ─► M7
 │                 ▲     ▲     ▲
 └──► M5 (engine) ─┴─────┴──► M6 ─► M8
                        └──────────► M9
```
- **M5 (engine)** depends only on M0, so it can be built in parallel with M1–M3.
- M4 (leak finder) needs the parser (M1) and the hand-strength classifier (M4.1, which uses the M5 evaluator).
- M7 (trainer/quiz) needs flags (M4), equity (M5) and ranges (M6).
- M8 (all-in EV) and M9 (solver) need the M5 engine.
- **Phase 5 builds on top:**
```
M4 + M7 ─► M10 (profile) ─► M11 (daily practice) ─┐
M2 + M3 ─► M12 (AI foundation) ───────────────────┴─► M13 (AI features)
```
  - M12 can start as soon as M2 and M3 exist (it only needs hands to send). M13 needs the profile (M10) and the scenario model (M11).
  - The solver (M9) is optional for Phase 5: the "Explain" button on solver results appears once M9 exists.
- **No regressions:** before and after every Phase 5 milestone, the full test suite for M0–M9 must stay green (test plan 15.8).
- **Phase 6 builds on top:**
```
M3 ─────────► M14 (emotion notes) ─┐
M4 + M10 ───► M15 (focus) ◄────────┘
M5 + M10 ───► M16 (learn library)
```
  - M14 only needs the replayer, so it can be built early.
  - M15 uses leak rates (M4), the profile (M10) and emotion patterns (M14).
  - M16 needs the engine (M5) for its calculators and the concept map (M10); its articles can be written any time.
  - Same no-regression rule: the whole suite (M0–M13) stays green before and after each Phase 6 milestone (test plan 16.6).
- **Phase 7 builds on top:**
```
M2 + M6 + M8 ──────► M17 (mode switch + insights) ◄── M14, M15 (tilt tags, Focus rules for experiments)
M5 + M6 + M9 ──────► M18 (trainers + ICM)
M11 + M14 + M15 ───► M19 (routines, goals, calendar, lifestyle)
M2.5 + M16 ────────► M20 (playbook, reading list, backup, hand packs)
```
  - **M17.1 (the mode switch) can be built as soon as M2 exists.** Do it early so every later page respects it from the start.
  - M20's backup (M20.3) depends only on M2.5 and is worth doing early too, since it protects your data.
  - Same no-regression rule: the whole suite (M0–M16) stays green before and after each Phase 7 milestone (test plan 17.8).
- **UI/UX, help and docs (9.24):** M2.9–M2.13 come right after the app shell (M2.8), before the first real pages (M2.6 sessions page can be restyled once tokens exist). Wireframes (M21.x) come before each milestone's pages, and the UX review (M21.y) after them.

### 9.3 M0: Project setup (size S)
| Task | Files | What to do | Tests |
|---|---|---|---|
| M0.1 | n/a | Install Node.js LTS (ask first). `npm create vite@latest study-app -- --template react-ts`. | T1 |
| M0.2 | `package.json`, `tsconfig.json`, `vitest.config.ts`, `playwright.config.ts`, `.eslintrc` | Strict TypeScript, Vitest, Playwright, ESLint + Prettier. Scripts: `dev`, `build`, `test`, `e2e`, `check`. | T1, T2, T3 |
| M0.3 | `src/*` folders | Create the skeleton from section 6 with an `index.ts` per module. | T2 |
| M0.4 | `scripts/anonymise.ts`, `tests/fixtures/*.xml` | Copy the 15 cash XML files (and tournament files). Replace opponent names with `P1…Pn` consistently across files. Keep the hero name. | T4 |
| M0.5 | `vite.config.ts` | Static build that runs offline (`npm run build` → `vite preview`). | T5 |
| M0.6 | `pnpm-workspace.yaml`, `turbo.json`, `apps/web`, `packages/*` | Monorepo layout from 12.4 (the M0.1–M0.5 setup lives inside it); an import-boundary lint rule (`core` must not import `ui`/`platform`). | PL1, PL2 |
| M2.0 | `packages/platform/*` | Platform interfaces (storage, files, secrets, notifications, ai-transport, backup, capabilities) + web implementations; the M2.1 database sits behind `Storage` (SQLite WASM primary, Dexie fallback, see 12.5). | PL3, PL4 |
| MD.0 | `release/`, `scripts/make-release.mjs`, `.github/workflows/release.yml` | Portable Windows release (before the Tauri app): a zip with the built web app, a tiny local server (`serve.ps1`, PowerShell only, listens on localhost) and `start-deeznuts.cmd`. A version tag builds it in CI and attaches it to a GitHub release. No install, no Node needed to use it. | REL1, REL2 |
| MD.1 | `apps/desktop/src-tauri` | (After M5 or M7) Tauri 2 desktop app: native SQLite, folder watcher for auto-import, keychain, notifications, installers (Windows first, then macOS, Linux), auto-update. | PL5–PL8 |
| MD.2 | CI workflow | Build and test matrix for Windows, macOS and Linux on release tags. | PL9 |

### 9.4 M1: Fortuna parser (size M)
| Task | Files | What to do | Tests |
|---|---|---|---|
| M1.1 | `parser/money.ts` | `parseMoney(text) → cents`: strip everything except digits and the dot, handle `€` and mis-decoded `â‚¬`. `formatMoney`, `toBB`. | P8, P13 |
| M1.2 | `engine/cards.ts` | `Card` type (rank 0–12, suit 0–3), `parseCard`, `cardToString`, Fortuna notation → internal, 52-card deck. | P14 |
| M1.0 | `parser/adapter.ts`, `model/types.ts` | Site-independent data model (section 5) and the `FormatAdapter` interface `{ site, detect(name, head) → boolean, parse(text, settings) → { sessions, hands, warnings } }` with a registry. A test-only dummy adapter proves a second format plugs in. | G1, G2 |
| M1.3 | `parser/formats/fortuna/xml.ts` | Read XML text (DOMParser in the browser, `@xmldom/xmldom` in tests). Extract `<general>` (table, blinds, start, hero) and the list of `<game>` elements. Clear error on bad XML. | P12 |
| M1.4 | `parser/formats/fortuna/actions.ts` | Map types 0/1/2/3/4/5/23/7 to actions. Track each player's amount in per street: compute `added` and `toAmount` for raises (23 = to-total) and all-ins (7 = added). Keep unknown types and warn. | P3, P4, P5, P6, P15 |
| M1.5 | `parser/positions.ts` | Site-independent: from button seat + seated players → BTN/SB/BB/UTG…CO for **2–10 players** (names in section 5), non-contiguous seats, heads-up, missing SB. | P9, P10, P11, G3 |
| M1.6 | `parser/formats/fortuna/index.ts` | The Fortuna adapter: `detect` + assemble a `Hand` in the common model. Hero = any nickname from Settings. Cash → cents, tournament → chips, antes supported: players, start stacks, hole cards (`X X` → hidden), streets, board from the `<cards>` at the end of rounds 2–4, shown cards, winners. | P1, P2, P7 |
| M1.7 | `parser/net.ts` | Hero and per-player net = win − min(bet, largest opponent bet). Rake stored separately. Net in bb uses that file's big blind. | N1–N6 |
| M1.8 | `parser/validate.ts` | Invariant checks (chip conservation, one BTN, no duplicate cards, board length, stacks) → warnings attached to the hand. | Test plan 1.4 |
| M1.9 | `tests/golden/*.json`, `scripts/parse.ts` | Golden totals per file. A CLI that prints the same text format as the PowerShell parser, to diff hand by hand against the existing `hand_log_*.txt`. | Test plan 1.3, P16 |
| M1.10 | `tests/generator/*.ts` | **Synthetic hand generator**: random legal hands (2–10 players, random stakes, antes, cash or tournament, all-ins, side pots) written as Fortuna XML. Used to test the parser on situations not in the real files. | G4, G5 |
| M1.11 | `scripts/checkNoFixtureData.ts` | Check that `src/` contains no hand IDs, player names or fixture file names. Part of `npm run check`. | G6 |

### 9.5 M2: Storage, import, sessions (size M)
| Task | Files | What to do | Tests |
|---|---|---|---|
| M2.1 | `store/db.ts` | Dexie schema v1: `sessions`, `hands`, `notes`, `tags`, `flags`, `srsCards`, `settings`, `spots`, `solutions`. Hand key = `<site>:<handId>`. A migration helper. | I12 |
| M2.2 | `store/importer.ts` | Walk **all** configured folders, pick the adapter by `detect`, skip files changed < 2 min ago, parse each file inside **one transaction**, dedupe by hand key, mark tournament vs cash. Optional auto-rescan every N minutes while the app is open (finished files only). | I1–I5, I7, I11, G7 |
| M2.3 | `ui/pages/Settings.tsx`, `store/folder.ts`, `store/settings.ts` | Several folder pickers; store the handles in IndexedDB; re-request permission on start. Hero nickname list; auto-rescan toggle. | I6, G8 |
| M2.4 | `ui/components/ImportReport.tsx` | Report files read, hands added, skipped (with reason), warnings. | I10 |
| M2.5 | `store/exportImport.ts` | Export everything to JSON (optionally anonymised); delete all; import JSON. | I8 |
| M2.6 | `ui/pages/Sessions.tsx`, `ui/pages/SessionDetail.tsx`, `ui/components/ResultsGraph.tsx` | Session list (stakes, hands, net €/bb, bb/100, duration), session detail with its hands sortable and filterable, cumulative bb graph, time-of-day view. | I13 |
| M2.7 | n/a | Check: no network traffic. | I9 |
| M2.8 | `ui/shell/Sidebar.tsx`, `ui/shell/routes.ts` | App shell: sidebar with the five groups from 4.1 (bottom bar on a phone). Pages that don't exist yet are simply not listed, so later milestones only add a route. | NAV1 |

### 9.6 M3: Hand replayer (size M)
| Task | Files | What to do | Tests |
|---|---|---|---|
| M3.1 | `replay/state.ts` | Pure `stateAt(hand, step)`: stacks, pot, board, bets in front, player to act, folded players. | R1, R2, R9 |
| M3.2 | `ui/components/Card.tsx`, `ui/components/Table.tsx` | 4-colour cards (reuse the calculator colours); table layout for 2–10 seats (6-max and 9-max layouts) with seats, stacks, bets, pot, board, dealer button. | R10, test plan 11 |
| M3.3 | `ui/pages/Replayer.tsx` | Step controls, action log, keyboard ← → Home End. | R6 |
| M3.4 | same | "Pause before my decision" mode: stop before each hero action, ask fold/call/raise, then reveal. | R3, R5 |
| M3.5 | `ui/components/HandNotes.tsx` | Notes, tags, ★, search. | R7 |
| M3.6 | `ui/state/units.ts` | € ↔ bb toggle for the whole app. | R4 |

### 9.7 M4: Leak finder and study queue (size L)
| Task | Files | What to do | Tests |
|---|---|---|---|
| M4.1 | `analysis/handStrength.ts` | Classify hero's hand on each street: no pair / weak pair / second pair / top pair (kicker) / overpair / two pair / set / straight+. Draws: flush draw, OESD, gutshot, backdoors only; outs count without double counting. | H1–H7 |
| M4.2 | `analysis/context.ts` | Per decision: pot type (limped / single-raised / 3-bet / 4-bet+), who raised preflop, size faced in bb and as % of pot, price (pot odds), effective stack. | H8 |
| M4.3 | `analysis/leaks/*.ts`, `analysis/leakConfig.ts` | One file per rule from section 3.4, each `{ id, version, severity, check(hand, ctx, config) → Flag \| null }` with explanation text and the numbers used. All thresholds come from `leakConfig` (defaults + per-stakes overrides, editable in Settings); rules work in bb so they apply at any stakes. | L1–L10, G9 |
| M4.4 | `analysis/leaks/run.ts` | Run all rules at import; store flags; re-run all hands when a rule's version changes. | L11 |
| M4.5 | `study/queue.ts` | Score = bb at risk × severity, newest first on ties; filters: last session, last N days, any date range, site, stakes, table, cash/tournament. The queue updates after every import. | Test plan 5 (ordering) |
| M4.6 | `ui/pages/StudyQueue.tsx`, flag badges in the replayer | The queue page, plus "why flagged" in the replayer. | Test plan 5 (recall, precision, good plays) |

### 9.8 M5: Equity engine and calculator (size M, can start after M0)
| Task | Files | What to do | Tests |
|---|---|---|---|
| M5.1 | `engine/evaluator.ts` | Port the 7-card evaluator from `equity/index.html` to TypeScript; return a comparable score + category. | Test plan 3.1 |
| M5.2 | `engine/ranges.ts` | Parse / expand / format ranges, weights, card removal. Same syntax as the calculator. | Test plan 3.3 |
| M5.3 | `engine/equity.ts` | Exact enumeration when run-outs × combos is small (turn, river, small ranges), seeded Monte Carlo otherwise. Win / split / lose. | E1–E9 |
| M5.4 | `engine/worker.ts`, `engine/client.ts` | Run equity in a Web Worker with progress and cancel. | W1–W3 |
| M5.5 | `analysis/potOdds.ts` | Need % = call / (pot incl. bet + call); verdict. | Test plan 3.4 |
| M5.6 | `ui/pages/Equity.tsx` | Port the calculator UI (tap deck, You/Board zones, opponent presets, pot odds). | Test plan 11 |
| M5.7 | Replayer button | "Open in equity" pre-fills cards, board, pot and to-call at the current step. | R8 |
| M5.8 | `engine/spot.ts` | The `Spot` type, `spotFromHand(hand, step, villainRange)` for any imported hand, validation (no duplicate cards, stacks ≥ 0, ranges not empty after card removal), JSON export/import. Shared by equity and solver. | G10, G11 |

### 9.9 M6: Stats and ranges (size M)
| Task | Files | What to do | Tests |
|---|---|---|---|
| M6.1 | `analysis/stats.ts` | Per-hand counters (opportunity + did-it) for VPIP, PFR, 3-bet, fold to 3-bet, c-bet, WTSD, W$SD, AF, limp %, by position; aggregate over any filter. | Test plan 6 |
| M6.2 | `ui/pages/Stats.tsx` | Dashboard with healthy-range bands and weekly trend. | ST1, ST3 |
| M6.3 | `analysis/leakRates.ts` | Each leak per 100 hands, per week. | ST2 |
| M6.4 | `ui/components/RangeGrid.tsx` | 13×13 grid, click/drag paint, weights, combo counter, text in/out. | RG1–RG3 |
| M6.5 | `ui/pages/Ranges.tsx` | Saved named ranges library. | RG4 |
| M6.6 | `engine/rangeVsRange.ts` | Range vs range equity + equity distribution graph. | E9 |

### 9.10 M7: Trainer and quiz (size M)
| Task | Files | What to do | Tests |
|---|---|---|---|
| M7.1 | `data/charts/*.json`, `study/charts.ts` | Our own simplified charts (from `STUDY_GUIDE.md`) in a validated JSON format; lookup by position + spot + hand. | TR1, test plan 7 (coverage) |
| M7.2 | `study/drill.ts` | Random spot generator, scoring, mixed-frequency hands. | Test plan 7 |
| M7.3 | `study/quiz.ts` | Build a quiz card from a flagged hand, cut at the decision point (no future info). | Test plan 7 |
| M7.4 | `study/srs.ts` | SM-2 style scheduling with an injectable clock. | Test plan 7 |
| M7.5 | `ui/pages/Trainer.tsx`, `ui/pages/Quiz.tsx` | Drill and quiz pages, phone layout. | Test plan 7, 11 |

### 9.11 M8: All-in EV (size S)
| Task | Files | What to do | Tests |
|---|---|---|---|
| M8.1 | `analysis/allinEV.ts` | Find the all-in moment, equity of all live hands (exact when possible, multiway too), EV and luck. | Test plan 8, EV4, EV5 |
| M8.2 | `ResultsGraph` | "All-in adjusted" line and total luck. | EV4 |

### 9.12 M9: River solver (size L)
| Task | Files | What to do | Tests |
|---|---|---|---|
| M9.0 | `docs/solver-decision.md` | 1–2 day spike: try an open-source solver (WASM) vs our own; record speed, memory, licence; decide. | Test plan 9.3 |
| M9.1 | `solver/game.ts`, `solver/cfr.ts`, `solver/games/kuhn.ts` | Generic game interface + CFR+ on Kuhn poker. | S1 |
| M9.2 | `solver/games/leduc.ts` | Leduc hold'em, plus a best-response / exploitability function. | S2 |
| M9.3 | `solver/tree.ts` | River tree builder from any `Spot`: pot, stacks, bet sizes (% pot or bb), raise cap, all-in. | S7 |
| M9.4 | `solver/river.ts` | Range-vs-range CFR+ (vectorised over combos), card removal, showdown values from a precomputed ranking. | S3–S6, S8 |
| M9.5 | `solver/worker.ts` | Worker with iterations, exploitability checkpoints, stop rules, cancel. | Test plan 9.2, W1 |
| M9.6 | `ui/pages/Solver.tsx`, `ui/components/StrategyGrid.tsx` | Strategy grid coloured by action, EV per hand; "Solve" from the replayer on a river decision of **any** hand. | Test plan 9.2, 11 |
| M9.7 | `ui/pages/SpotEditor.tsx`, `ui/pages/SpotLibrary.tsx`, `solver/cache.ts` | Spot editor for spots typed in by hand (no hand history needed); saved spot library with JSON export/import; cached solutions keyed by spot. | G11, G12, G13 |

### 9.13 M10: Player profile (size M)
| Task | Files | What to do | Tests |
|---|---|---|---|
| M10.1 | `profile/concepts.json`, `profile/concepts.ts` | The concept map from 3.14, validated on load; each concept links to leak rules, chart spots and scenario templates. | PF1 |
| M10.2 | `profile/conceptTagger.ts` | Map leak flags, quiz cards, drills and hand decisions to concepts (rule-based). | PF2 |
| M10.3 | `profile/evidence.ts`, `profile/mastery.ts` | Store evidence; Elo-style mastery update with difficulty, weights by source (real hand > drill > AI review), forgetting decay with an injectable clock; confidence from the amount of evidence. | PF3–PF6 |
| M10.4 | `profile/habits.ts` | Results by time of day, session length, after a big loss, tables at once; only reported with enough hands (minimum sample setting). | PF7 |
| M10.5 | `store/db.ts` (v2 migration) | New tables from section 5 (Phase 5 additions). Existing data kept. | PF8, I12 |
| M10.6 | `ui/pages/MyGame.tsx`, `ui/pages/Goals.tsx` | Concept map with mastery bars, evidence list per concept, corrections (reset, "fixed", hide hand), goals form, profile export/import/reset. | PF9, PF10 |

### 9.14 M11: Daily practice and offline scenarios (size M)
| Task | Files | What to do | Tests |
|---|---|---|---|
| M11.1 | `practice/scenarios/model.ts` | `Scenario` type, validation (legal unique cards, consistent pot and stacks, question matches the spot). | SC1 |
| M11.2 | `practice/scenarios/templates/*.ts` | One template per concept (start with the 8 leak concepts): parameters → spot + question + **engine-computed answer key** (equity vs range + pot odds, chart lookup, or solver for river spots). | SC2, SC3 |
| M11.3 | `practice/similar.ts` | "Similar to my mistake": extract features from a flagged hand, vary cards/board/sizes within the same concept, reject duplicates of the original. | SC4 |
| M11.4 | `practice/today.ts` | Build today's session from the weights in 3.15 and the minutes setting; follow the study plan if one exists; never repeat an item within a session. | DP1–DP3 |
| M11.5 | `practice/plan.ts` | Offline (rule-based) study plan: weakest concepts first, spread over the week. The AI plan in M13 uses the same `StudyPlan` format. | DP4 |
| M11.6 | `ui/pages/Today.tsx`, `ui/pages/Scenarios.tsx`, `ui/pages/StudyPlan.tsx`, Home cards | The pages and the Home cards from section 4; summary after a session; profile update. | DP5, NAV2 |

### 9.15 M12: AI foundation (size M)
| Task | Files | What to do | Tests |
|---|---|---|---|
| M12.0 | `docs/ai-decision.md` | Re-check the current Claude API docs (models, structured outputs, caching, streaming, batches, refusal handling) and record the exact settings used. | n/a |
| M12.1 | `ai/provider.ts`, `ai/providers/mock.ts` | `LLMProvider` interface, registry, mock provider with canned and failure responses (timeout, refusal, invalid JSON, cut-off output). | AI1 |
| M12.2 | `server/ai-proxy.ts` | Local helper server: listens on 127.0.0.1 only, accepts only the app's origin, reads credentials from `ant auth login` / environment, calls Claude with the official SDK (streaming, structured outputs, prompt caching, effort), returns usage. | AI2, AI3 |
| M12.3 | `ai/providers/claude.ts` | Browser side of the Claude provider: talks to the helper server, handles streaming, errors, `refusal` / `max_tokens`. | AI4 |
| M12.4 | `ai/anonymise.ts`, `ai/context.ts` | Turn a hand, session or profile into the text that is sent: names → Hero / P1…, only the fields the feature needs, engine numbers attached. "Show what will be sent" preview. | AI5, AI6 |
| M12.5 | `ai/schemas/*.ts`, `ai/validate.ts` | JSON schemas for review, session review, plan, scenarios, explanation; validate every response; reject or repair-and-retry once. | AI7 |
| M12.6 | `ai/budget.ts`, `ai/cache.ts` | Token/cost estimate before sending, monthly cap, usage log, result cache by (input hash, feature, prompt version, model). | AI8, AI9 |
| M12.7 | `ai/activeTableGuard.ts` | Pause AI features while any hand-history file changed in the last few minutes (setting); show why. | AI10 |
| M12.8 | `ai/prompts/*.md` | Versioned prompts with a stable cached prefix (role, coaching style, concept map, profile summary) and the variable part last. | AI11 |
| M12.9 | `ui/pages/SettingsAI.tsx` | On/off, provider, model, effort per feature, budget, sharing options, connection test. | AI12 |

### 9.16 M13: AI features (size L)
| Task | Files | What to do | Tests |
|---|---|---|---|
| M13.1 | `ai/features/handReview.ts` + Replayer button | Button a: per-decision review using engine numbers; verdicts and concept tags go into the profile as AI evidence. | AI13, AI14, AIG1 |
| M13.2 | `ai/features/sessionReview.ts` + Session/Queue button | Button b: session review; links point to real hand IDs from the input only. | AI15 |
| M13.3 | `ai/features/studyPlan.ts` + Plan page | Button c: plan in the `StudyPlan` format, editable; "Today" follows it. | AI16 |
| M13.4 | `ai/features/similarDrills.ts` + buttons | Button d: N scenarios in the `Scenario` format → engine validation → answer re-computed by the engine where possible, otherwise labelled "coach's opinion" → saved to the library. | AI17, AI18 |
| M13.5 | `ai/features/explain.ts` + Explain buttons | Button e on quiz, chart, equity and solver results. | AI19 |
| M13.6 | `ui/pages/Coach.tsx` | Button f: chat with chosen context, saved reviews, ratings 👍/👎, usage this month. | AI20 |
| M13.7 | `ai/features/whatToWorkOn.ts` | Button g on Stats and My game. | AI21 |
| M13.8 | `ai/batch.ts` | "Prepare tomorrow's drills" and "review whole session" as batch jobs (cheaper, asynchronous); results appear when ready. | AI22 |
| M13.9 | `tests/ai-golden/` | Golden set: the 17 study hands + 5 good plays with expected verdicts. A manual real-API check, run only when you approve the cost. | AIG1 |

### 9.17 M14: Emotion notes (size S–M)
| Task | Files | What to do | Tests |
|---|---|---|---|
| M14.1 | `mental/emotions.ts` | Built-in tag list + custom tags, intensity, note; scopes hand / decision / hand range / session. | EM1 |
| M14.2 | Replayer, Session detail | Quick tag buttons, keys 1–9, multi-select tagging in the hand list, tag filter and search. | EM2 |
| M14.3 | `mental/checkIn.ts`, `ui/components/CheckIn.tsx` | Before/after session check-in, linked to the sessions played in between. | EM3 |
| M14.4 | `mental/patterns.ts` | Leak rate, bb/100 and biggest losses per tag; what comes before big losses; minimum sample. | EM4 |
| M14.5 | `mental/tiltSuggest.ts` | Suggest (never set) tags from signals: VPIP jump after a big loss, flags in a row, past planned time. | EM5 |
| M14.6 | `ai/context.ts` (extend) | Emotion data excluded from AI requests unless ticked. | EM6 |

### 9.18 M15: Focus (size M)
| Task | Files | What to do | Tests |
|---|---|---|---|
| M15.1 | `focus/weakPoints.ts` | Compute and rank weak points (leak rate, trend, bb cost, mastery), with hand links and fix rule. | FO1 |
| M15.2 | `focus/focusRules.ts`, `focus/ruleTemplates.json` | Sentence templates per concept/leak/habit/emotion pattern with numbers filled in; choose max 3 "do" + 2 "keep in mind"; include a mental-game note when a pattern exists; "fixed" detection. | FO2–FO4 |
| M15.3 | `focus/ruleFollowing.ts` | Pinned rules; rule-following answers from the after-session check-in; per-rule history. | FO5 |
| M15.4 | `ui/pages/Focus.tsx`, Home card | Focus page and the Home "Next session focus" card; edit/hide/pin/fixed buttons; "Drill this" opens scenarios for the concept. | FO6, NAV4 |
| M15.5 | `ai/features/focusRewrite.ts` | Optional AI rewrite / add-from-review, same 3 + 2 limit, schema-validated. | FO7 |

### 9.19 M16: Learn library (size M–L)
| Task | Files | What to do | Tests |
|---|---|---|---|
| M16.1 | `learn/content/index.json`, `learn/search.ts` | Content format (markdown + metadata), loader, schema check, full-text search with aliases (e.g. "3bet" → "3-bet"). | LR1, LR2 |
| M16.2 | `learn/content/glossary/*.md`, `learn/jargon.ts` | Glossary entries (start with ~80 terms) and hover definitions anywhere in the app. | LR3 |
| M16.3 | `learn/content/concepts/*.md` | One article per concept in the concept map, with "your example hands" filled in from your flagged hands. | LR4 |
| M16.4 | `learn/content/math/*.md`, calculators | Poker math pages with small calculators that use the engine (pot odds, EV, MDF, alpha, combos, SPR, fold equity). | LR5 |
| M16.5 | `learn/content/fastcalc/*.md` | Rules of thumb with their error vs exact maths; pot-odds table; common equities. | LR6 |
| M16.6 | `learn/templates/*.json`, `ui/components/ThinkItThrough.tsx` | The 8 decision templates; open next to a decision with engine numbers filled in; answers saved as a `TemplateAnswer` with the hand note. | LR7, LR8 |
| M16.7 | `learn/mathTrainer.ts`, `ui/pages/MathTrainer.tsx` | Timed drills (pot odds, outs → equity, combos, MDF/alpha); accuracy and speed feed the "poker maths" concept. | LR9 |
| M16.8 | `learn/content/tips/*.md` | Tips grouped by topic, linked to concepts and Focus rules. | LR1 |
| M16.9 | `ui/pages/Learn.tsx` | The Learn page with tabs, search, links both ways (concept ↔ article ↔ template ↔ Focus rule ↔ leak rule). | LR10, NAV4 |

### 9.20 M17: Cash/tournament switch and insights (size L)
| Task | Files | What to do | Tests |
|---|---|---|---|
| M17.0 | `model/types.ts` (Hand.bigBlind), Fortuna adapter, review hooks | Tournament blinds rise, so each hand carries its own big blind (read from the posted big blind; cash keeps the session's). Decision review, session rating, all-in EV, leak flags and bb results use it, so tournament sessions can be reviewed in the replayer. | TO0 |
| M17.1 | `ui/state/gameMode.ts`, top bar | Cash · Tournament · All switch; every list, stats query, queue, Focus and Today read it; remembered between visits. | MODE1, MODE2 |
| M17.2 | `tournament/results.ts`, `analysis/leakConfig.ts` (extend) | Tournament results (buy-ins, rebuys, add-ons, prize, position) → ROI, ITM %, average finish; leak thresholds per game type. | TO1 |
| M17.3 | `tournament/leaks/*.ts` | Tournament leak rules in the same plug-in format as L1–L10. | TO2 |
| M17.4 | `insights/variance.ts`, `ui/pages/Variance.tsx` | Win rate + standard deviation from your hands, seeded simulation, result bands, downswing odds, "is this normal" percentile, tournament ROI variance. | VA1–VA3 |
| M17.5 | `insights/reports.ts`, `ui/pages/Reports.tsx` | Monthly/weekly report from existing data, grades with reasons, archive, PDF/print. | RP1–RP3 |
| M17.6 | `insights/experiments.ts`, `ui/pages/Experiments.tsx` | Set up, baseline, compliance from hands, result with uncertainty, finish → Focus rule / playbook / drop. | EX1–EX3 |
| M17.7 | `insights/segments.ts`, `ui/pages/WhereWhen.tsx` | Splits by stakes, table, players, hour, weekday, session length, tables at once, minutes in; leave-rule suggestions to Focus. | WW1, WW2 |
| M17.8 | `insights/population.ts`, `ui/pages/Population.tsx` | Population stats per stakes, exploit sentences with sample size, add to playbook. | PO1, PO2 |

### 9.21 M18: More trainers and ICM (size L)
| Task | Files | What to do | Tests |
|---|---|---|---|
| M18.1 | `trainers/rangeMemory.ts`, Trainer tab | Paint from memory, overlap score, missing/extra highlight, spaced repetition per chart. | TR2 |
| M18.2 | `trainers/boardTexture.ts`, Trainer tab | Texture classifier, range/nut advantage from the engine, c-bet answer (solver / template). | TR3, TR4 |
| M18.3 | `trainers/betSizing.ts`, Trainer tab | Sizing spots with purpose; answers from the solver (river) or sizing templates (labelled). | TR5 |
| M18.4 | `trainers/guessHand.ts`, Trainer tab | Uses showdown hands only; hides villain cards until the end; range-guess scoring. | TR6, TR7 |
| M18.5 | `tournament/icm.ts`, `ui/pages/IcmCalculator.tsx` | ICM equity per player from stacks and payouts; bubble factor. | IC1, IC2 |
| M18.6 | `tournament/pushfold.ts`, Trainer tab | Push/fold equilibrium charts computed by the engine (by stack, position, antes); push/fold and ICM quizzes. | IC3, IC4 |
| M18.7 | `profile/concepts.json` (add concepts) | New concepts (range memory, board texture, bet sizing, hand reading, push/fold, ICM) linked to trainers, Learn articles and daily practice. | PF1, TR8 |

### 9.22 M19: Routines and habits (size M)
| Task | Files | What to do | Tests |
|---|---|---|---|
| M19.1 | `routines/warmup.ts`, `routines/cooldown.ts`, `ui/components/Routine.tsx` | The two guided flows from 3.28, reusing check-in, Focus card, quiz, math trainer and emotion tagging; logged. | RT1, RT2 |
| M19.2 | `routines/xp.ts`, `routines/achievements.json`, `routines/goals.ts`, Goals page (extend) | XP rules (never from money won), badges, weekly goals, Home progress card, off switch. | AC1–AC3 |
| M19.3 | `routines/calendar.ts`, `routines/ics.ts`, `ui/pages/Calendar.tsx` | Week view, plan items placed automatically, notifications (with permission), `.ics` export, planned vs actual from sessions. | CA1–CA3 |
| M19.4 | `routines/lifestyle.ts`, CheckIn (extend) | Optional lifestyle fields linked to the check-in; correlations with sample-size warnings. | LS1, LS2 |

### 9.23 M20: Playbook, reading list, backup, hand packs (size M)
| Task | Files | What to do | Tests |
|---|---|---|---|
| M20.1 | `playbook/playbook.ts`, Learn tab | If/then entries, evidence, status, links; create from Population, experiments, AI review or by hand; "test it" starts an experiment. | PB1, PB2 |
| M20.2 | `learn/readingList.ts`, `learn/content/reading/*.json`, Learn tab | Reading items, starter list per concept, suggestions from weak points, takeaways → playbook / Focus rule. | RL1, RL2 |
| M20.3 | `store/backup.ts`, Settings → Backup | Scheduled and on-close backups to a chosen folder, keep last N, optional password encryption, restore, status; never includes the API key. | BK1–BK4 |
| M20.4 | `share/handPack.ts`, `share/standaloneQuiz.ts` | Anonymised hand pack export with questions; import in the app; single-file HTML quiz page; answers file; side-by-side compare. | HP1–HP4 |

### 9.23b M21: Early access with alpha codes (size S)
Goal: a few invited testers can use a hosted copy, and the owner can add and remove them. **No private poker data ever reaches a server**: hands, notes and stats stay in each person's browser. Access is a signed alpha code checked in the browser; this is a soft gate (the code of the app is readable), enough to invite and revoke early testers, not a security boundary for secrets. Everything sits behind an `AccessProvider` interface so a real database and login can replace it later without touching the pages.

| Task | Files | What to do | Tests |
|---|---|---|---|
| M21.1 | `platform/src/access/codes.ts` | Alpha codes: `DN1.<payload>.<signature>` (name, id, role tester or admin, optional expiry), ECDSA P-256 sign and verify with WebCrypto, a revoked-ids list. | AC1, AC2 |
| M21.2 | `platform/src/access/provider.ts`, `ui/pages/AccessGate.tsx`, `apps/web/public/access.json` | `AccessProvider` interface and the code-based provider; a gate that asks for a code when `access.json` holds a public key, remembers a valid code, re-checks revocations when online, and is off when no key is configured. | AC3, AC4 |
| M21.3 | `scripts/access.mjs` | Owner tool: `keygen`, `issue --name --days --role`, `revoke`, `list`; the private key stays in a gitignored file. | AC5 |
| M21.4 | `ui/pages/Admin.tsx` | Admin page for admin codes: load the private key file (kept in memory only), issue codes, see issued and revoked codes, download the updated `access.json`. | AC6 |

### 9.23c M22: Game plan, a pre-session briefing (size S)
Goal: before you sit down, one page that turns your own imported hands into the few things worth fixing today. Rule-based, no AI key needed, works on finished hands only.

| Task | Files | What to do | Tests |
|---|---|---|---|
| M22.1 | `analysis/gamePlan.ts` | Rank leak flags (rate per 100 hands times the rule's severity) and out-of-band stats into at most three priorities, each with the evidence, a plain-words fix and a link to the hands. Needs at least 3 flags or 30 chances. Small-sample caution under 100 hands. Short reminders for cash or tournament. | GP1, GP2 |
| M22.2 | `ui/pages/GamePlan.tsx`, route `/plan` under Review | The page for the current game type, with a copy-as-text button, a link to the study queue and the stats. | GP3 |

### 9.24 UI/UX, help and documentation tasks
These run **alongside** the milestones above. The foundation is built early (right after the app shell M2.8), and every later task follows it.

| Task | Files | What to do | Tests |
|---|---|---|---|
| M2.9 | `ui/design/tokens.ts`, `ui/design/global.css` | Design tokens from 10.2 (colours, action colours, type scale, spacing, radius, motion) and light/dark themes. | UX1, UX2 |
| M2.10 | `ui/components/*`, `ui/pages/dev/Gallery.tsx` | Base components from 10.3 with all their states, and a **component gallery page** (dev only) showing each one. | UX3, UX4 |
| M2.11 | `ui/components/HelpTip.tsx`, `help/help.json`, `help/index.ts` | The "?" help tip from 11.1 + help content registry + shortcut overlay (`?` key). | HL1–HL4 |
| M2.12 | `ui/pages/Onboarding.tsx`, `demo/` | First-run wizard (10.6) and **demo mode** with anonymised sample hands, so every page can be explored before importing. | UX5, UX6 |
| M2.13 | `docs/` skeleton, `README.md`, `CHANGELOG.md`, `docs/user/`, `docs/dev/`, `docs/decisions/` | Documentation structure from 11.3; in-app Help page renders `docs/user/`. | DOC1, DOC2 |
| M21.x | `docs/design/wireframes/<page>.html` | **Per milestone, before building its pages:** a low-fidelity wireframe (static HTML) of each new page for your approval. | UX-REV1 |
| M21.y | `tests/ux/flows/*.md`, `tests/ux/review.md` | **Per milestone, after building:** run the UX review (10.11), fix what's agreed, and keep the screenshots and findings. | UX-REV2, UX-REV3 |
| Every task | help + docs | **Definition of done** gains: new UI has help tips (11.1), the user guide page for that feature is written or updated, CHANGELOG entry added. | HL5, DOC3, DOC4 |

---

## 10. UI/UX plan

### 10.1 Principles
- **Calm study tool.** Dark theme by default; low visual noise; numbers and cards are the heroes.
- **One main action per screen.** It's the most prominent button (e.g. Today → "Start", Replayer → "Next", Focus → "Drill this"). Secondary actions are smaller; advanced options sit in fold-out panels (like the calculator's opponent menu).
- **Two clicks to what matters.** From Home: today's practice, the last session's study hands and the Focus card are each at most 2 clicks away.
- **Explain everything in place.** Every number, stat, score, grade and setting has a "?" (section 11). Jargon words show their definition on hover.
- **Show the why.** Every suggestion (flag, rule, plan item, AI verdict) shows its evidence or source on one click.
- **Safe by default.** Non-destructive actions are instant with **Undo** (toast). Destructive actions (delete, restore, reset profile) need a confirm that names what will be lost.
- **Consistent action colours everywhere** (replayer, ranges, solver, trainers): fold, check/call and bet/raise always use the same colours, and bet sizes use shades of the raise colour.
- **bb first.** Amounts show in bb by default; € on toggle.
- **Never blocks.** Long jobs (import, equity, solver, AI) show progress with Cancel and never freeze the screen.
- **AI is clearly marked.** AI content has a label and its model and date, and is visually different from engine-checked answers.

### 10.2 Visual design system (design tokens)
- **Colours:**
  - Dark charcoal background, raised surfaces, high-contrast text.
  - One accent (green) for primary actions; amber = warning, red = danger/loss, green = win.
  - The 4-colour deck from the calculator (spades grey, hearts red, diamonds blue, clubs green).
  - Action colours: fold = slate blue, check/call = green, bet/raise = orange→red by size.
  - A light theme is generated from the same tokens.
- **Typography:** one sans-serif family plus tabular (fixed-width) digits for numbers, so columns line up. A 6-step type scale.
- **Spacing and shape:** 4/8 px spacing grid, 3 corner radii, 2 elevation levels.
- **Icons:** one open-source icon set used everywhere. Every icon-only button has a text label for screen readers and a tooltip.
- **Motion:** ≤ 150 ms transitions; card dealing in the replayer can be animated; everything respects "reduce motion".
- **Number formats:** bb with 1 decimal, € with 2, percentages with 1 decimal; + and − signs with colour on results.

### 10.3 Component library
Built once and reused on every page (with all states: default, hover, focus, disabled, loading, empty, error):
- **Poker pieces:** PlayingCard, Board, Table/Seat, ActionBadge.
- **Range and strategy:** RangeGrid (paint, weights, heat-map and strategy modes).
- **Numbers and charts:** StatTile (value + trend + "?"), ResultsChart, BarChart, MasteryBar, Grade badge.
- **Data:** DataTable (sort, filter, column chooser, keyboard row navigation).
- **Layout:** Tabs, Drawer / right panel, Modal, Toast with Undo, Popover (used by HelpTip), Toggle / Segmented switch (Cash · Tournament · All).
- **States:** EmptyState (explains + one action), Skeleton loader, ProgressBar with Cancel, ErrorBanner (plain language + "what to do").
- **Help:** HelpTip "?", JargonTerm, ShortcutHint.
- **Flows:** Wizard steps (onboarding, warm-up, cool-down, check-in).

### 10.4 Layout
- **Desktop (≥ 1200 px):**
  - Left sidebar (groups from 4.1, collapsible to icons).
  - Top bar: mode switch, Warm-up/Cool-down, search, help.
  - Main content.
  - An optional **right panel** for context: Think it through, coach answer, help article, hand notes. It can be pinned or closed.
- **Laptop (768–1199 px):** the sidebar collapses to icons; the right panel opens over the content.
- **Phone (< 768 px):** bottom bar with the groups, one column, tap targets ≥ 44 px. Practice pages (Today, Quiz, Trainer, Learn) are designed phone-first; analysis pages are usable but desktop-first.
- **Replayer layout:** table in the centre, action log on the right, step controls under the table, notes / emotion / Think it through in the right panel. On a phone, the log moves under the table.
- **Global search** (Ctrl+K): hands by ID or cards, pages, Learn articles, glossary terms, settings.

### 10.5 Key user flows
Each flow has a target number of steps. Flows are written as scripts in `tests/ux/flows/` and the UX review (10.11) runs them.

| Flow | Path | Target |
|---|---|---|
| First run | Open app → wizard: choose folder, nickname, stakes, (AI off) → import → Home shows first results and "5 hands to study" | ≤ 2 minutes, ≤ 6 clicks |
| After a session | Cool-down → rescan → tag 3 biggest pots → Study queue → first flagged hand in the replayer | ≤ 5 clicks |
| Daily practice | Home → Start today's practice → answer → summary | 1 click to start |
| Deep hand review | Replayer → Think it through → Equity (pre-filled) → note + emotion → (Ask coach) | Everything without leaving the replayer |
| Before playing | Warm-up → Focus card → stop time | ≤ 5 minutes |
| Fix a leak | Focus → weak point → Drill this / Start experiment | ≤ 3 clicks |
| Restore a backup | Settings → Backup → Restore → confirm | Clear warning of what's replaced |
| Tournament review | Switch to Tournament → Sessions → tournament → hands / ICM quiz | Switch remembered |

### 10.6 Onboarding, empty states, demo mode
- **First-run wizard:** welcome → choose hand-history folder(s) → nickname(s) → stakes and game type → backup folder (optional) → AI (optional, off) → import with progress → "here's what we found".
- **Demo mode:** a toggle that loads anonymised sample hands so every page can be tried before your own data exists. It's clearly marked and never mixed with your real data.
- **Empty states** teach: every empty page says what will appear there, why it's useful, and offers the one action to fill it (e.g. Experiments: "Test a change to your game for 2,000 hands → Start your first experiment").
- **Optional short tour** per page (3–5 steps), started from the page's "?" menu, never automatically after the first run.

### 10.7 Accessibility (target: WCAG 2.2 AA)
- Colour contrast meets AA in both themes; **suits are never colour-only** (the suit symbol is always shown).
- Everything works with the keyboard, with a visible focus ring and a logical tab order. Shortcuts are listed in the `?` overlay.
- Screen-reader labels: cards read as "Ace of spades", charts have a text summary, the range grid has a table alternative.
- Text can be enlarged to 200% without breaking the layout. Reduce-motion is respected.

### 10.8 Speed and feedback
- Clicks respond within 100 ms (pressed state, optimistic update).
- Pages render within 1 s with 50,000 hands (section 10 of the test plan).
- Skeletons while loading; progress + Cancel for anything over 1 s.
- Offline / helper-server / AI status is visible in the top bar when relevant.

### 10.9 Personalisation
- Theme (dark/light), density (comfortable/compact), units (bb/€), 4-colour or 2-colour deck, table layout (6-max/9-max), sidebar collapsed, right panel pinned, achievements on/off, "?" icons subtle or normal.
- All texts live in translation files (English first), so other languages can be added later.

### 10.10 Design process per milestone
1. **Wireframe first:** a low-fidelity static HTML wireframe of each new page in `docs/design/wireframes/`, for your quick approval (task M21.x).
2. Build with the existing components and tokens; add a component to the gallery before using it on a page.
3. **UX review after building** (10.11), then fixes.

### 10.11 UX review with Claude (testing done later)
- After each milestone, Claude drives the app in a browser (the built-in browser or Playwright) through the **flow scripts** in `tests/ux/flows/`. It takes screenshots at desktop, laptop and phone sizes in both themes.
- Claude checks each screen against a written **heuristic checklist** (`tests/ux/review.md`):
  - Clarity of the main action; consistency with tokens and components.
  - Jargon without a "?"; empty, loading and error states.
  - Text overflow; tap-target size; keyboard path.
  - Contrast; whether the flow met its step target (10.5).
- Output: a findings list (severity, screenshot, suggested fix) saved in `docs/design/reviews/<milestone>.md`. You decide which findings get fixed.
- The automated parts (accessibility scan, screenshot comparison, layout overflow) run in CI. The judgement parts (is it clear? is it pleasant?) are the Claude review plus your own look.

---

## 11. Help ("?" buttons) and documentation

### 11.1 "?" help tips
- A small **"?"** sits next to anything that needs explaining:
  - Every stat and chart.
  - Every score, grade and mastery bar.
  - Every setting.
  - Every trainer, quiz and template step.
  - Every AI button, and each part of the Focus card, Reports, Variance and Experiments.
- **Hover** (after ~300 ms), **keyboard focus**, or **tap** on a phone opens a small popover with:
  - **1–3 sentences** in plain language.
  - An optional mini example (e.g. "VPIP 24% = you put money in 24 of 100 hands").
  - **"Learn more →"** where it makes sense: the matching Learn article (3.19), the glossary term, or the user-guide page (11.3).
- Esc or moving away closes it; it never covers the element it explains.
- Content lives in `help/help.json` (or markdown), keyed by a `helpId`. The same text is reused by jargon hover, so a definition is written once.
- **Coverage rule:** a new page or feature isn't done until its help tips exist (definition of done, 9.24).
- A page-level **"?" menu** in the top-right of each page: "What is this page?", "Start the tour" (10.6), "Open the user guide".
- **Shortcut overlay:** pressing `?` shows all keyboard shortcuts for the current page.

### 11.2 In-app Help page
- A searchable Help page (Settings group, or the top-bar help icon) that renders the **user guide** from `docs/user/`, so the docs and the in-app help are one source.
- Each page's "Open the user guide" goes straight to its section.
- Includes FAQ and troubleshooting: folder access lost, hero not found, helper server not running, backup failed, import warnings.

### 11.3 Documentation (in the repository)
```
README.md            what it is, install (Node LTS), run, test, where data lives, fair-play note
CHANGELOG.md         one entry per task/milestone
docs/
  plan/              STUDY_APP_PLAN.md, STUDY_APP_TEST_PLAN.md (these files)
  user/              getting-started, one page per app page/feature, workflows (10.5), FAQ, troubleshooting,
                     privacy & data (what's stored, what AI sees), fair play (study-only rules)
  dev/               architecture, data model, adding a format adapter / leak rule / trainer / template /
                     Learn article / help tip / AI provider, testing guide, UX review guide, release steps
  decisions/         short decision records (solver build vs integrate M9.0, AI settings M12.0, others)
  design/            tokens, wireframes/, reviews/ (UX review findings), screenshots for the user guide
```
- **Docs are updated in the same commit as the feature** (definition of done). The user-guide screenshots are refreshed by the UX review run.
- Code docs: public functions in the pure modules (`parser/`, `engine/`, `analysis/`, `solver/`, `profile/`, `practice/`, `insights/`) have short doc comments; the dev guide links to them.

---

## 12. Technology stack (web now; Windows, macOS, Linux desktop; iOS/Android later)

### 12.1 The choice in one line
**One TypeScript + React codebase, built with Vite. It runs as a web app (PWA) in the browser and is packaged with Tauri 2 as a desktop app (Windows, macOS, Linux) and later as a mobile app (iOS, Android).** Tauri 2 targets all five platforms from the same web UI, with a small Rust core for native features. Heavy maths can move to Rust/WebAssembly later without changing the UI.

### 12.2 Why this stack
- **One codebase, five targets:** the same React UI and the same pure TypeScript logic (`core`) everywhere. Only a thin "platform" layer differs (file access, storage driver, keychain, notifications).
- **Small, fast desktop apps:** Tauri uses the operating system's web view, so installers are a few MB (an Electron app is typically 80–150 MB) and memory use is lower.
- **Native power when needed:**
  - Real folder watching for auto-import, without the browser's 2-minute polling.
  - The OS keychain for the API key.
  - Native file dialogs, notifications, auto-update.
  - Rust for heavy computation.
- **Keeps everything already planned:** TypeScript, React, Vite, Vitest and Playwright from section 2 stay exactly as planned. Tauri wraps the same build.
- **Mobile is a later step, not a rewrite:** Tauri 2 builds iOS and Android from the same project. Capacitor is a ready fallback if a mobile feature is easier there, because the UI is plain web code.

### 12.3 Alternatives considered
| Option | Good | Why not the main choice |
|---|---|---|
| Electron | Mature, Node.js built in (the Claude SDK would run directly) | Large installers and memory use; no mobile |
| React Native / Expo | Excellent mobile | Desktop support weaker; the web version needs extra work; the calculator/UI would be rebuilt |
| Flutter | One codebase for all platforms | Dart instead of TypeScript; existing calculator and engine code can't be reused |
| Capacitor (alone) | Easiest web → mobile | No desktop; **kept as the mobile fallback** |
| Plain PWA only | Simplest | No real folder watching, no keychain, no app-store presence; **kept as the web target** |

### 12.4 Repository layout (monorepo)
```
apps/
  web/          Vite + React PWA (browser, installable)
  desktop/      Tauri 2 project: src-tauri/ (Rust: fs watch, keychain, AI transport, SQL, updater) wrapping the same UI
  mobile/       (later) Tauri 2 iOS/Android targets of the same project; Capacitor as fallback
packages/
  core/         pure TypeScript, no UI, no platform APIs: parser/, engine/, analysis/, solver/, profile/, practice/,
                insights/, tournament/, focus/, mental/, routines/, learn/ (logic), ai/ (prompts, schemas, validation)
  ui/           React components, design tokens, pages (section 10), help tips
  platform/     interfaces + one implementation per target: storage, files, secrets, notifications, ai-transport, backup
  content/      Learn articles, glossary, help texts, charts, concept map, templates (markdown/JSON)
  native/       (optional, later) Rust crates for hot loops (evaluator, equity, solver) built to WebAssembly and native
server/         ai-proxy.ts, the web target's local helper (section 6); not needed by desktop/mobile
docs/           section 11.3
```
- The folders from section 6 (`parser/`, `engine/`, …) are the same; they just live inside `packages/core` and `packages/ui`.
- **Rule:** `core` must never import `ui` or `platform`. `ui` talks to the platform only through the `platform` interfaces. This is what makes every target possible.

### 12.5 Libraries (recommended)
| Area | Choice | Note |
|---|---|---|
| Language | TypeScript (strict) | Everywhere except optional Rust in `src-tauri` / `native` |
| Package manager / monorepo | pnpm workspaces + Turborepo | Fast installs, cached builds and tests per package |
| Build | Vite | Web, and the front end inside Tauri |
| UI | React | As planned |
| Routing | TanStack Router (or React Router) | Type-safe routes for the sidebar pages |
| Data fetching / caching | TanStack Query | Caches stats queries; invalidates after import |
| UI state | Zustand | Mode switch, units, panels, theme |
| Accessible primitives | Radix UI | Popover (HelpTip), Dialog, Tabs, Toast, Tooltip; keyboard and screen-reader support built in |
| Styling | CSS variables for design tokens + Tailwind CSS (or CSS Modules) | Tokens from 10.2 drive both themes |
| Charts | ECharts (or visx) | Results graphs, reports, variance bands |
| Forms and validation | Zod (+ React Hook Form) | The same Zod schemas validate imports, settings, scenarios and AI output |
| i18n | i18next | Texts in translation files (10.9) |
| Storage | **SQLite everywhere** behind a `Storage` interface: official SQLite WebAssembly build with OPFS in the browser, `tauri-plugin-sql` on desktop/mobile; queries with Kysely or Drizzle | One schema and the same SQL on every platform; fast stats over 50k+ hands. **Fallback for the web:** IndexedDB via Dexie, as originally planned in M2.1 |
| Files | Web: File System Access API (Chrome/Edge). Desktop: Tauri fs + file watcher. Mobile: file picker / share sheet / sync | Behind `platform/files` |
| Secrets (API key) | Desktop/mobile: OS keychain (Tauri keyring/Stronghold plugin). Web: only in the local helper server | The key never sits in the web view's storage |
| AI transport | Web: `server/ai-proxy.ts` (official `@anthropic-ai/sdk`). Desktop/mobile: a Rust command in `src-tauri` doing the HTTPS call (no official Rust SDK) **or** the Node helper as a Tauri sidecar | Same prompts, schemas and validation from `core/ai`; only the transport differs (`platform/ai-transport`) |
| Background work | Web Workers (with Comlink) | Equity, solver, imports; later Rust/WASM in the same workers |
| Notifications | Web Notifications API / Tauri notification plugin | Calendar reminders (3.28) |
| Offline / install | vite-plugin-pwa | Installable web app, works offline |
| Desktop packaging | Tauri bundler: MSI/NSIS (Windows), DMG (macOS), AppImage/deb/rpm (Linux); Tauri updater | Code signing: a Windows certificate; Apple Developer account for macOS notarisation and iOS |
| Tests | Vitest (unit), Playwright (web E2E + visual), Tauri WebDriver tests for desktop, Storybook or Ladle as the component gallery (M2.10) | Same test IDs as the test plan |
| Lint / format | ESLint + Prettier (or Biome) | Includes the "tokens only" and "help coverage" checks |
| Docs | Markdown in `docs/`, rendered in-app; optional docs site with VitePress or Astro Starlight | Section 11.3 |
| CI | GitHub Actions: lint + tests on every push; build matrix for Windows, macOS and Linux installers on release tags | Mobile builds added later (iOS needs a Mac runner) |

### 12.6 Platform differences to design for now
| Capability | Web | Desktop (Tauri) | Mobile (later) |
|---|---|---|---|
| Hand-history import | Folder picker, rescan, 2-minute "still in use" rule | Folder watcher, true auto-import | No Fortuna folder: import via file share, sync or a hand pack |
| Storage | SQLite WASM (OPFS) in the browser profile | SQLite file in the app data folder | SQLite file in app storage |
| AI | Local helper server (Node) | Built in (Rust or sidecar), key in keychain | Built in, key in keychain |
| Backup | Chosen folder (File System Access) | Any folder, scheduled in the background | iCloud/Drive folder via the share sheet |
| Notifications | Only while the app is open | System notifications | Push/local notifications |
| Best use | Quick access anywhere | Main study station (PC) | Daily practice, quiz, Learn, Focus card on the go |
- Features check `platform.capabilities` and hide or adapt what a target can't do, instead of failing.
- **Phone-first pages** (10.4: Today, Quiz, Trainer, Learn, Focus) are the first candidates for the mobile app.

### 12.7 Sync between devices (later)
- Local-first: each device has its own database.
- **Step 1:** export/import and the backup folder (3.31) as manual sync, e.g. through OneDrive.
- **Step 2 (optional):** automatic sync of practice data, notes and profile using change logs per table (or a CRDT library such as Automerge/Yjs) through a folder or a small self-hosted sync service. Hand histories stay on the PC unless chosen.
- Decide at the start of the mobile phase; record it in `docs/decisions/`.

### 12.8 Order of adoption (keeps today's plan working)
1. **M0:** create the monorepo (`apps/web`, `packages/core`, `packages/ui`, `packages/platform`, `packages/content`). The plan's M0 tasks (Vite, TS, Vitest, Playwright) happen inside it.
2. **M2:** `Storage` interface + the SQLite WASM adapter for the web (Dexie only if OPFS causes problems), `Files` interface + the browser folder picker.
3. **After M5 or M7** (first useful version): add `apps/desktop` with Tauri: folder watcher, native SQLite, installers for Windows first, then macOS and Linux.
4. **M12 (AI):** AI transport for both targets (web helper server, desktop Rust/sidecar + keychain).
5. **Later:** mobile targets, sync, and Rust/WASM for the evaluator and solver if profiling shows the need.

### 12.9 Decisions to record (in `docs/decisions/`)
- D1 Tauri 2 vs Electron (chosen: Tauri 2).
- D2 SQLite everywhere vs IndexedDB on the web (chosen: SQLite, Dexie as fallback).
- D3 Desktop AI transport: Rust HTTPS vs Node sidecar.
- D4 Styling: Tailwind vs CSS Modules.
- D5 Mobile: Tauri mobile vs Capacitor (decide when mobile starts).
- D6 Sync approach (12.7).
