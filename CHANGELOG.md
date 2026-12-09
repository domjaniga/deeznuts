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
