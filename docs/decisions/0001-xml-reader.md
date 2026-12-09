# 0001: XML reader is fast-xml-parser, not DOMParser/xmldom

**Status:** accepted (M1.3)

## Context

The plan (M1.3) suggested `DOMParser` in the browser and `@xmldom/xmldom` in tests. `packages/core` must run unchanged on web, desktop (Tauri) and later mobile, in workers, and must not use browser or Node APIs (lint rule, test PL2).

## Decision

Use `fast-xml-parser` (pure JavaScript, no DOM) with `preserveOrder: true` and `XMLValidator` for a clear error on corrupt files.

## Consequences

- One code path on every platform and in tests; no DOM shim.
- Action and card order inside a round is preserved, which the board/street logic relies on (P2).
- Error messages contain only line numbers and error codes, never hand contents.
