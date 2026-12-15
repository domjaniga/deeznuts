import { useState } from 'react';
import {
  ALL_RULES,
  aggregateStats,
  bandStatus,
  buildGamePlan,
  handStats,
  heroPlayed,
  leakRates,
  statValue,
  type GamePlan as Plan,
  type HandStats,
  type StatId,
} from '@felt/core';
import { OtherModeHint } from '../components/OtherModeHint';
import { Link } from '../app/router';
import { useServices } from '../app/services';
import { useAppState } from '../app/state';
import { useAsync } from '../app/useAsync';

const STAT_IDS: StatId[] = ['vpip', 'pfr', 'limp', 'threeBet', 'foldTo3Bet', 'cbet', 'wtsd', 'wsd'];

function planAsText(plan: Plan): string {
  const lines = ['My game plan', ''];
  plan.items.forEach((i, n) =>
    lines.push(`${n + 1}. ${i.title}`, `   ${i.evidence}`, `   ${i.tip}`, ''),
  );
  lines.push('Reminders:', ...plan.reminders.map((r) => `- ${r}`));
  return lines.join('\n');
}

/** Pre-session briefing: the few things from your own hands worth fixing today (plan M22). */
export function GamePlan() {
  const { storage } = useServices();
  const { settings, dataVersion } = useAppState();
  const [copied, setCopied] = useState(false);

  const loaded = useAsync<Plan>(async () => {
    const sessions = [];
    const stats: HandStats[] = [];
    for (const session of await storage.sessions.all()) {
      if (session.type !== settings.mode) continue;
      const played = (await storage.hands.where('sessionId', session.id)).filter((h) =>
        heroPlayed(h, session.heroName),
      );
      const flagLists = await Promise.all(played.map((h) => storage.flags.where('handId', h.id)));
      sessions.push({
        start: session.start,
        hands: flagLists.map((l) => l.filter((f) => f.ruleId !== '_done').map((f) => f.ruleId)),
      });
      for (const h of played) {
        const s = handStats(h, session.heroName);
        if (s) stats.push(s);
      }
    }
    const totals = aggregateStats(stats);
    const rates = leakRates(
      sessions,
      ALL_RULES.map((r) => r.id),
    );
    return buildGamePlan({
      hands: totals.hands,
      mode: settings.mode,
      rules: ALL_RULES.map((r) => ({ id: r.id, title: r.title, severity: r.severity })),
      leaks: rates.overall,
      stats: STAT_IDS.map((id) => {
        const c = totals.counters[id];
        const value = statValue(c);
        return {
          id,
          status: bandStatus(id, c),
          opp: c.opp,
          ...(value === undefined ? {} : { value }),
        };
      }),
    });
  }, [storage, dataVersion, settings.mode]);

  if (loaded.loading && !loaded.data) return <p>Loading…</p>;
  const plan = loaded.data;
  if (!plan || plan.hands === 0) {
    return (
      <>
        <h1>Game plan</h1>
        <p>
          No hands yet. <Link to="/">Import your hand histories</Link> and this page will tell you
          what to work on before your next session.
        </p>
        <OtherModeHint />
      </>
    );
  }
  return (
    <>
      <h1>Game plan</h1>
      <p>
        Built from your {plan.hands} {settings.mode === 'tournament' ? 'tournament' : 'cash'} hands.
        Work on <strong>one</strong> thing today, not all of them. This is for studying finished
        hands: it never reads a live table.
      </p>
      {plan.caution && <p className="notice">{plan.caution}</p>}
      {plan.items.length === 0 ? (
        <p>
          Nothing stands out: no leak fires often enough and your numbers are inside the typical
          ranges. Keep playing and check again after more hands.
        </p>
      ) : (
        <ol className="plan-items">
          {plan.items.map((i) => (
            <li key={i.id}>
              <h2>{i.title}</h2>
              <p className="hint">{i.evidence}</p>
              <p>{i.tip}</p>
            </li>
          ))}
        </ol>
      )}
      <h2>Before you play</h2>
      <ul>
        {plan.reminders.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      <p>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(planAsText(plan)).then(() => setCopied(true));
          }}
        >
          Copy plan as text
        </button>{' '}
        {copied && <span role="status">Copied.</span>}
      </p>
      <p>
        See the hands: <Link to="/study">Study queue</Link> · <Link to="/stats">Stats</Link>
      </p>
    </>
  );
}
