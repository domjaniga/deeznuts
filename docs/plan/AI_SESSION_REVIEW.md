# AI review of a session: design note (M13.10 to M13.12)

Goal: from a session page, get a written review from Claude (biggest mistakes, leaks, what to study) that explains the app's own numbers instead of inventing findings. Study tool only: it works on finished, imported hands (the active-table guard of plan 3.16 still applies when M12.7 lands).

## What is sent

Built by `buildSessionReviewRequest` (`@felt/core`, `ai/sessionReview.ts`), pure and tested:

- **Always:** a system prompt (rules for the coach), session facts (stakes label, hands dealt, net bb, bb/100), the session report (grade, decisions by verdict and street, estimated bb lost on bad calls and folds, leak-rule counts, the app's conclusions).
- **Flagged hands, at most 8** (`handsToReview`, worst first), each as: hero position, cards, board, pot and result in bb, why it was flagged, and for each non-good decision the price, break-even equity, equity estimate, EV in bb, verdict and the app's advice.
- **Optional, off by default:** the anonymised action log of each flagged hand (positions and bb amounts).
- **Never sent:** the raw hand-history file, player nicknames (hero becomes `Hero`, others `Villain(BTN)`; every outgoing string is scrubbed for every name at the table), table names, hand ids (hands are `H1`..`H8`; the answer is mapped back locally), file names, notes, other sessions, settings, the API key (except as the request's credential).
- The model may only cite `H1`..`Hn`. A mistake pointing at any other reference is dropped (`droppedMistakes`), so a link in the UI cannot lead to an invented hand.

## How the request is made

The app is browser-only. Options considered:

1. **Provider interface** `AiProvider` in `@felt/platform` with two implementations: `FakeAiProvider` (tests, and the "try it without a key" demo) and `AnthropicBrowserProvider`.
2. **The user's own Anthropic API key**, typed in Settings, stored only in `localStorage` (key `felt.ai.v1`), **not** in IndexedDB, so it is never in an export, an anonymised export or a backup. The official `@anthropic-ai/sdk` is used with `dangerouslyAllowBrowser: true` (the SDK's name for "this key is the user's own and lives in the user's own browser"). The call goes directly from the browser to `api.anthropic.com`; the app has no server.
3. The helper-server design in plan 3.16 / M12.2 (key never in the browser) stays the better home for the key once M12 exists. The provider interface is the seam: M12.3 adds a provider that talks to the helper, with no change to the prompt builder, parser or UI.

Request settings (checked against the current Claude API docs): model `claude-opus-5-5` (Settings can switch to `claude-sonnet-5-5` or `claude-haiku-5-5`), adaptive thinking left at its default, `output_config.effort: 'medium'`, structured output (`output_config.format` json_schema, same schema as `REVIEW_SCHEMA`), `max_tokens` 6000, the server-side refusal fallback (`fallbacks: 'default'`), and handling of `stop_reason` `refusal` and `max_tokens`. The answer is parsed and validated again locally.

## Cost and size limits

- At most 8 hands; input estimate (3.5 characters per token, errs high) must be <= 24,000 tokens or the Send button is disabled.
- Output capped at 6,000 tokens. The consent dialog shows the worst-case cost (all input plus a full-length answer) for the chosen model, from a price table in code that is labelled an estimate. A typical review is a few cents.
- One request per click, no retries by the app (the SDK's own retry of connection errors and 429s stays). Real usage (input/output tokens) is shown after the answer.

## Consent

Nothing leaves the machine until the user presses **Send to Claude** in a dialog that shows: that the text goes to Anthropic over the internet using their key; the exact system prompt and message text, word for word, in a scrollable box; hand count, token estimate and worst-case cost; the checkbox "include action logs" (off); and what is never sent. The dialog opens only when AI is switched on in Settings and a key is saved. Closing it sends nothing. Each send needs a fresh click; consent is not remembered.

## Offline and disabled

AI is off by default. With it off, or with no key, or with no network, the panel shows an explanation and the rest of the app is unchanged. A network failure shows an error and keeps the app working. The service worker does not cache `api.anthropic.com`. Test plan I9 (no network requests) still holds with AI off.

## Tests

- SR1: prompt contains the app's numbers and hand references, never names or ids; hands capped; stable output; limits and cost estimate.
- SR2: answer parsing: references mapped back, unknown hands dropped, code fences tolerated, bad JSON rejected.
- SR3 (platform): key store keeps the key out of storage exports; fake provider; error mapping.
- SR4 (UI): off by default; consent shows the exact text; nothing is sent before the click; result shows with links; errors shown; key never in the page text.
