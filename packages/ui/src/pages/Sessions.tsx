import { useMemo, useState } from 'react';
import { summariseSession, type Session, type SessionSummary } from '@felt/core';
import { OtherModeHint } from '../components/OtherModeHint';
import { Link } from '../app/router';
import { useServices } from '../app/services';
import { useAppState } from '../app/state';
import { useAsync } from '../app/useAsync';
import { formatDuration, formatResult, signed, stakesLabel } from '../format';

interface Row {
  session: Session;
  summary: SessionSummary;
}

export function Sessions() {
  const { storage } = useServices();
  const { settings, dataVersion } = useAppState();
  const [stakes, setStakes] = useState('All');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const loaded = useAsync<Row[]>(async () => {
    const sessions = await storage.sessions.all();
    return Promise.all(
      sessions.map(async (session) => ({
        session,
        summary: summariseSession(session, await storage.hands.where('sessionId', session.id)),
      })),
    );
  }, [storage, dataVersion]);

  const modeRows = useMemo(
    () => (loaded.data ?? []).filter((r) => r.session.type === settings.mode),
    [loaded.data, settings.mode],
  );
  const stakeOptions = useMemo(
    () => [...new Set(modeRows.map((r) => stakesLabel(r.session.stakes)))].sort(),
    [modeRows],
  );
  const rows = modeRows
    .filter((r) => stakes === 'All' || stakesLabel(r.session.stakes) === stakes)
    .filter(
      (r) =>
        (from === '' || r.session.start.slice(0, 10) >= from) &&
        (to === '' || r.session.start.slice(0, 10) <= to),
    )
    .sort((a, b) => b.session.start.localeCompare(a.session.start));

  if (loaded.loading && !loaded.data) return <p>Loading…</p>;
  if (modeRows.length === 0) {
    return (
      <>
        <h1>Sessions</h1>
        <p>
          No sessions yet. <Link to="/">Import your hand histories</Link> first.
        </p>
        <OtherModeHint />
      </>
    );
  }

  const totalBB = rows.reduce((n, r) => n + r.summary.netBB, 0);
  const totalHands = rows.reduce((n, r) => n + r.summary.handsDealt, 0);
  return (
    <>
      <h1>Sessions</h1>
      <div className="filters">
        <label>
          Stakes{' '}
          <select value={stakes} onChange={(e) => setStakes(e.target.value)}>
            <option>All</option>
            {stakeOptions.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          To <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>
      <p>
        {rows.length} sessions, {totalHands} hands, {signed(totalBB, 1)} bb (
        {signed(totalHands === 0 ? 0 : (totalBB / totalHands) * 100, 1)} bb/100).
      </p>
      <table aria-label="Sessions">
        <thead>
          <tr>
            <th>Date</th>
            <th>Table</th>
            <th>Stakes</th>
            <th>Hands</th>
            <th>Result</th>
            <th>bb/100</th>
            <th>Duration</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ session, summary }) => (
            <tr key={session.id}>
              <td>{session.start.slice(0, 16)}</td>
              <td>
                <Link to={`/sessions/${encodeURIComponent(session.id)}`}>{session.table}</Link>
              </td>
              <td>{stakesLabel(session.stakes)}</td>
              <td>{summary.handsDealt}</td>
              <td className={summary.netBB >= 0 ? 'up' : 'down'}>
                {formatResult(summary.netUnits, summary.netBB, session.stakes, settings.unit)}
              </td>
              <td>{signed(summary.bbPer100, 1)}</td>
              <td>{formatDuration(summary.durationSec)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
