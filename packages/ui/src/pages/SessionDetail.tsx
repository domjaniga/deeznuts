import { useMemo, useState } from 'react';
import {
  cardToString,
  cumulativeBB,
  filterHands,
  heroPlayed,
  sortHands,
  summariseSession,
  timeOfDay,
  type Hand,
  type HandFilter,
} from '@felt/core';
import { Link } from '../app/router';
import { useServices } from '../app/services';
import { useAppState } from '../app/state';
import { useAsync } from '../app/useAsync';
import { HourChart } from '../components/HourChart';
import { ResultsGraph } from '../components/ResultsGraph';
import { formatDuration, formatResult, signed, stakesLabel } from '../format';

type Show = 'all' | 'won' | 'lost' | 'flop' | 'big';

const FILTERS: Record<Show, HandFilter> = {
  all: {},
  won: { result: 'won' },
  lost: { result: 'lost' },
  flop: { sawFlop: true },
  big: { minPotBB: 20 },
};

export function SessionDetail({ id, replayRoute }: { id: string; replayRoute?: boolean }) {
  const { storage } = useServices();
  const { settings, dataVersion } = useAppState();
  const [show, setShow] = useState<Show>('all');
  const [direction, setDirection] = useState<'asc' | 'desc' | undefined>();

  const loaded = useAsync(async () => {
    const session = await storage.sessions.get(id);
    const hands = session ? await storage.hands.where('sessionId', id) : [];
    return { session, hands };
  }, [storage, id, dataVersion]);

  const { session, hands } = loaded.data ?? { session: undefined, hands: [] as Hand[] };
  const view = useMemo(() => {
    if (!session) return undefined;
    const mine = hands.filter((h) => heroPlayed(h, session.heroName));
    const filtered = filterHands(mine, { ...FILTERS[show], bigBlind: session.stakes.bb });
    return {
      summary: summariseSession(session, hands),
      curve: cumulativeBB(hands, session.heroName),
      hours: timeOfDay(hands, session.heroName),
      list: direction ? sortHands(filtered, 'net', direction) : sortHands(filtered, 'time', 'asc'),
    };
  }, [session, hands, show, direction]);

  if (loaded.loading && !loaded.data) return <p>Loading…</p>;
  if (!session || !view) {
    return (
      <>
        <h1>Session not found</h1>
        <Link to="/sessions">Back to sessions</Link>
      </>
    );
  }
  const bb = session.stakes.bb;
  const { summary } = view;
  return (
    <>
      <h1>{session.table}</h1>
      <p>
        <Link to="/sessions">All sessions</Link> · {session.start.slice(0, 16)} ·{' '}
        {stakesLabel(session.stakes)} · {summary.handsDealt} hands ·{' '}
        {formatResult(summary.netUnits, summary.netBB, session.stakes, settings.unit)} (
        {signed(summary.bbPer100, 1)} bb/100) · {formatDuration(summary.durationSec)}
      </p>
      <ResultsGraph points={view.curve} />
      <HourChart buckets={view.hours} />
      <div className="filters">
        <label>
          Show{' '}
          <select value={show} onChange={(e) => setShow(e.target.value as Show)}>
            <option value="all">All hands</option>
            <option value="won">Won</option>
            <option value="lost">Lost</option>
            <option value="flop">Saw the flop</option>
            <option value="big">Big pots (20 bb+)</option>
          </select>
        </label>
        <button
          type="button"
          aria-pressed={direction !== undefined}
          onClick={() => setDirection(direction === 'asc' ? 'desc' : 'asc')}
        >
          Sort by result
        </button>
        {direction && (
          <button type="button" onClick={() => setDirection(undefined)}>
            Back to time order
          </button>
        )}
      </div>
      <table aria-label="Hands">
        <thead>
          <tr>
            <th>Time</th>
            <th>Pos</th>
            <th>Cards</th>
            <th>Board</th>
            <th>Result (bb)</th>
            <th>Pot (bb)</th>
            {replayRoute && <th />}
          </tr>
        </thead>
        <tbody>
          {view.list.map((h) => {
            const me = h.players.find((p) => p.name === session.heroName);
            const net = h.heroNetBB ?? 0;
            return (
              <tr key={h.id}>
                <td>{h.start.slice(11, 19)}</td>
                <td>{me?.position ?? ''}</td>
                <td>{(me?.cards ?? []).map(cardToString).join(' ')}</td>
                <td>{h.board.map(cardToString).join(' ')}</td>
                <td data-net={net.toFixed(2)} className={net >= 0 ? 'up' : 'down'}>
                  {signed(net, 1)}
                </td>
                <td>{(h.pot / bb).toFixed(1)}</td>
                {replayRoute && (
                  <td>
                    <Link to={`/replay/${encodeURIComponent(h.id)}`}>Replay</Link>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
