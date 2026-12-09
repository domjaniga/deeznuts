# 0003: Storage behind an interface, services in @felt/platform

Status: accepted (M2.0)

## Decision

- The app talks to a `Storage` interface (tables for sessions, hands, files, notes, tags, flags, srsCards, settings, spots, solutions, plus `transaction`). Adapters: in-memory (tests, reference behaviour) and IndexedDB via Dexie (browser).
- SQLite WASM / native SQLite stay the long-term plan (plan 12.5); Dexie is the web fallback the plan already names, and is enough for the first usable version. A SQLite adapter only has to pass the same parity suite (test PL3).
- Data services that combine the core parser with storage (importer, export, settings) live in `@felt/platform`, so `@felt/core` stays free of storage and platform code (test PL2). React pages live in `@felt/ui`; `apps/web` only wires them together.

## Why

Importing a folder, rolling back a half-finished file and upgrading the schema are the risky parts. Testing them against the memory adapter is fast; running the identical suite on Dexie shows the two behave the same.
