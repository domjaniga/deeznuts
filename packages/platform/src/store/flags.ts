import {
  ALL_RULES,
  analyseHand,
  resolveConfig,
  type ConfigOverrides,
  type LeakConfig,
  type Rule,
} from '@felt/core';
import { heroPlayed } from '@felt/core';
import type { Flag, Storage } from '../storage';

export const DONE_RULE = '_done';
const CONFIG_KEY = 'leak-config';

export interface LeakSettings {
  global: Partial<LeakConfig>;
  perStakes: ConfigOverrides;
}

export async function loadLeakSettings(db: Storage): Promise<LeakSettings> {
  const rec = await db.settings.get(CONFIG_KEY);
  const v = (rec?.value ?? {}) as Partial<LeakSettings>;
  return { global: v.global ?? {}, perStakes: v.perStakes ?? {} };
}

export async function saveLeakSettings(db: Storage, s: LeakSettings): Promise<void> {
  await db.settings.put({ key: CONFIG_KEY, value: s });
}

export interface LeakRunReport {
  handsChecked: number;
  handsSkipped: number;
  flagsWritten: number;
}

const signature = (cfg: LeakConfig): string => {
  const text = JSON.stringify(cfg);
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
};

/**
 * Checks every stored hand against the leak rules and stores the flags. A hand is only re-checked for
 * the rules whose version (or settings) changed since it was last checked, so running this after
 * every import is cheap, and bumping one rule's version replaces only that rule's flags.
 */
export async function runLeakRules(
  db: Storage,
  options: { rules?: readonly Rule[] } = {},
): Promise<LeakRunReport> {
  const rules = options.rules ?? ALL_RULES;
  const settings = await loadLeakSettings(db);
  const report: LeakRunReport = { handsChecked: 0, handsSkipped: 0, flagsWritten: 0 };

  for (const session of await db.sessions.all()) {
    const cfg = resolveConfig(settings.global, settings.perStakes, session.stakes);
    const sig = signature(cfg);
    const wanted = Object.fromEntries(rules.map((r) => [r.id, `${r.version}:${sig}`]));
    const hands = (await db.hands.where('sessionId', session.id)).filter((h) =>
      heroPlayed(h, session.heroName),
    );
    await db.transaction(async () => {
      for (const hand of hands) {
        const existing = await db.flags.where('handId', hand.id);
        const marker = existing.find((f) => f.ruleId === DONE_RULE);
        const stale = rules.filter((r) => marker?.done?.[r.id] !== wanted[r.id]);
        if (stale.length === 0) {
          report.handsSkipped++;
          continue;
        }
        report.handsChecked++;
        const staleIds = new Set(stale.map((r) => r.id));
        for (const f of existing) if (staleIds.has(f.ruleId)) await db.flags.delete(f.id);
        const results = analyseHand(
          hand,
          session.heroName,
          hand.bigBlind ?? session.stakes.bb,
          cfg,
          stale,
        );
        const records: Flag[] = results.map((r) => ({
          id: `${hand.id}|${r.ruleId}|${r.step ?? 'hand'}`,
          handId: hand.id,
          ruleId: r.ruleId,
          version: r.version,
          severity: r.severity,
          ...(r.street ? { street: r.street } : {}),
          ...(r.step !== undefined ? { step: r.step } : {}),
          message: r.message,
          bbAtRisk: r.bbAtRisk,
        }));
        const done = { ...(marker?.done ?? {}), ...wanted };
        records.push({
          id: `${hand.id}|${DONE_RULE}`,
          handId: hand.id,
          ruleId: DONE_RULE,
          version: 0,
          done,
        });
        await db.flags.bulkPut(records);
        report.flagsWritten += results.length;
      }
    });
  }
  return report;
}

/** The real flags of a hand, without the bookkeeping marker. */
export const realFlags = (flags: readonly Flag[]): Flag[] =>
  flags.filter((f) => f.ruleId !== DONE_RULE);
