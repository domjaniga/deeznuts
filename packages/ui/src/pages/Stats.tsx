import { useMemo, useState } from 'react';
import {
  AF_BAND,
  HEALTHY_BANDS,
  STAT_INFO,
  afStatus,
  aggregateStats,
  bandStatus,
  handStats,
  heroPlayed,
  statValue,
  statsByPosition,
  weeklyTrend,
  type BandStatus,
  type HandStats,
  type Position,
  type StatId,
  type StatsTotals,
} from '@felt/core';
import { Link } from '../app/router';
import { useServices } from '../app/services';
import { useAppState } from '../app/state';
import { useAsync } from '../app/useAsync';
import { signed, stakesLabel } from '../format';

interface SessionStats {
  start: string;
  stakes: string;
  stats: HandStats[];
}

const ORDER: StatId[] = ['vpip', 'pfr', 'limp', 'threeBet', 'foldTo3Bet', 'cbet', 'wtsd', 'wsd'];
const POSITIONS: Position[] = ['UTG', 'UTG+1', 'UTG+2', 'MP', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
const WORDS: Record<BandStatus, string> = {
  inside: 'In range',
  low: 'Too low',
  high: 'Too high',
  few: 'Not enough hands',
};
const pct = (v: number | undefined): string => (v === undefined ? '–' : `${v.toFixed(1)}%`);

export function Stats() {
  const { storage } = useServices();
  const { settings, dataVersion } = useAppState();
  const [stakes, setStakes] = useState('All');

  const loaded = useAsync<SessionStats[]>(async () => {
    const out: SessionStats[] = [];
    for (const session of await storage.sessions.all()) {
      if (session.type !== settings.mode) continue;
      const hands = await storage.hands.where('sessionId', session.id);
      out.push({
        start: session.start,
        stakes: stakesLabel(session.stakes),
        stats: hands
          .filter((h) => heroPlayed(h, session.heroName))
          .map((h) => handStats(h, session.heroName))
          .filter((s): s is HandStats => s !== undefined),
      });
    }
    return out;
  }, [storage, dataVersion, settings.mode]);

  const all = loaded.data ?? [];
  const options = useMemo(() => [...new Set(all.map((s) => s.stakes))].sort(), [all]);
  const view = useMemo(() => {
    const chosen = all.filter((s) => stakes === 'All' || s.stakes === stakes);
    const list = chosen.flatMap((s) => s.stats);
    return {
      totals: aggregateStats(list),
      byPosition: statsByPosition(list),
      weeks: weeklyTrend(chosen),
    };
  }, [all, stakes]);

  if (loaded.loading && !loaded.data) return <p>Loading…</p>;
  if (all.every((s) => s.stats.length === 0)) {
    return (
      <>
        <h1>Stats</h1>
        <p>
          No hands yet. <Link to="/">Import your hand histories</Link> to see your numbers.
        </p>
      </>
    );
  }
  const { totals } = view;
  return (
    <>
      <h1>Stats</h1>
      <div className="filters">
        <label>
          Stakes{' '}
          <select value={stakes} onChange={(e) => setStakes(e.target.value)}>
            <option>All</option>
            {options.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </div>
      <p>
        {totals.hands} hands · {signed(totals.bbPer100, 1)} bb/100. &quot;Typical&quot; is a rough
        guide for a solid 6-max player. Micro-stakes tables are looser, so a value outside the range
        is a reason to look, not a mistake.
      </p>
      <table aria-label="Stats">
        <thead>
          <tr>
            <th>Stat</th>
            <th>You</th>
            <th>Typical</th>
            <th>Chances</th>
            <th>Verdict</th>
          </tr>
        </thead>
        <tbody>
          {ORDER.map((id) => {
            const c = totals.counters[id];
            const status = bandStatus(id, c);
            return (
              <tr key={id}>
                <th scope="row">
                  {STAT_INFO[id].label} <br />
                  <span className="hint">{STAT_INFO[id].help}</span>
                </th>
                <td>{pct(statValue(c))}</td>
                <td>
                  {HEALTHY_BANDS[id].min}–{HEALTHY_BANDS[id].max}%
                </td>
                <td>{c.opp}</td>
                <td className={status === 'inside' ? 'up' : status === 'few' ? '' : 'down'}>
                  {WORDS[status]}
                </td>
              </tr>
            );
          })}
          <AggressionRow totals={totals} />
        </tbody>
      </table>
      <h2>By position</h2>
      <table aria-label="Stats by position">
        <thead>
          <tr>
            <th>Position</th>
            <th>Hands</th>
            <th>VPIP</th>
            <th>PFR</th>
            <th>3-bet</th>
            <th>bb/100</th>
          </tr>
        </thead>
        <tbody>
          {POSITIONS.filter((p) => view.byPosition[p]).map((p) => {
            const t = view.byPosition[p] as StatsTotals;
            return (
              <tr key={p}>
                <th scope="row">{p}</th>
                <td>{t.hands}</td>
                <td>{pct(statValue(t.counters.vpip))}</td>
                <td>{pct(statValue(t.counters.pfr))}</td>
                <td>{pct(statValue(t.counters.threeBet))}</td>
                <td>{signed(t.bbPer100, 1)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <h2>Weekly trend</h2>
      <table aria-label="Weekly trend">
        <thead>
          <tr>
            <th>Week starting Monday</th>
            <th>Hands</th>
            <th>VPIP</th>
            <th>PFR</th>
            <th>bb/100</th>
          </tr>
        </thead>
        <tbody>
          {view.weeks.map((w) => (
            <tr key={w.week}>
              <th scope="row">{w.week}</th>
              <td>{w.totals.hands}</td>
              <td>{pct(statValue(w.totals.counters.vpip))}</td>
              <td>{pct(statValue(w.totals.counters.pfr))}</td>
              <td>{signed(w.totals.bbPer100, 1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function AggressionRow({ totals }: { totals: StatsTotals }) {
  const status = afStatus(totals.af, totals.aggro + totals.calls);
  return (
    <tr>
      <th scope="row">
        Aggression <br />
        <span className="hint">
          Bets and raises divided by calls after the flop. Low means you call more than you bet.
        </span>
      </th>
      <td>{totals.af === undefined ? '–' : totals.af.toFixed(1)}</td>
      <td>
        {AF_BAND.min}–{AF_BAND.max}
      </td>
      <td>{totals.aggro + totals.calls}</td>
      <td className={status === 'inside' ? 'up' : status === 'few' ? '' : 'down'}>
        {WORDS[status]}
      </td>
    </tr>
  );
}
