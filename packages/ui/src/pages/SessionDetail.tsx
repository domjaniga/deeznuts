import { useMemo, useState } from 'react';
import {
  adjustCurve,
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
import { useAllInLuck } from '../app/useAllInLuck';
import { useSessionReport } from '../app/useSessionReport';
import { HourChart } from '../components/HourChart';
import { AllInLuckSummary } from '../components/AllInPanels';
import { ResultsGraph } from '../components/ResultsGraph';
import { SessionRating } from '../components/SessionRating';
import { AiReviewPanel } from '../components/AiReviewPanel';
import { formatDuration, formatResult, signed, stakesLabel } from '../format';

type Show = 'all' | 'won' | 'lost' | 'flop' | 'big' | 'review';

const FILTERS: Record<Show, HandFilter> = {
  all: {},
  review: {},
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
  const rating = useSessionReport(session, hands, dataVersion);
  const luck = useAllInLuck(session, hands, dataVersion);
  const report = rating.report;
  const view = useMemo(() => {
    if (!session) return undefined;
    const mine = hands.filter((h) => heroPlayed(h, session.heroName));
    const base = filterHands(mine, { ...FILTERS[show], bigBlind: session.stakes.bb });
    const filtered =
      show === 'review'
        ? base.filter((h) => {
            const w = report?.perHand[h.id]?.worst;
            return w === 'bad' || w === 'close';
          })
        : base;
    return {
      summary: summariseSession(session, hands),
      curve: cumulativeBB(hands, session.heroName),
      hours: timeOfDay(hands, session.heroName),
      list: direction ? sortHands(filtered, 'net', direction) : sortHands(filtered, 'time', 'asc'),
    };
  }, [session, hands, show, direction, report]);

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
      <ResultsGraph
        points={view.curve}
        adjusted={
          luck.finished && Object.keys(luck.byHand).length > 0
            ? adjustCurve(
                view.curve,
                Object.fromEntries(Object.entries(luck.byHand).map(([id, r]) => [id, r.luckBB])),
              )
            : undefined
        }
      />
      <AllInLuckSummary luck={luck} />
      <HourChart buckets={view.hours} />
      <SessionRating rating={rating} />
      <AiReviewPanel
        session={session}
        hands={hands}
        report={report}
        replayRoute={replayRoute === true}
      />
      {replayRoute && report && report.handsToReview.length > 0 && (
        <section aria-label="Hands to review" className="review-list">
          <h2>Hands to review</h2>
          <p className="hint">
            The hands with your most costly or doubtful decisions, worst first.
          </p>
          <ol>
            {report.handsToReview.map((r) => {
              const h = hands.find((x) => x.id === r.handId);
              const me = h?.players.find((p) => p.name === session.heroName);
              return (
                <li key={r.handId}>
                  <span className={`badge ${r.worst}`} data-verdict={r.worst}>
                    {r.worst === 'bad' ? '✗ Bad' : '≈ Close'}
                  </span>{' '}
                  <strong>{(me?.cards ?? []).map(cardToString).join(' ')}</strong>{' '}
                  {h && h.board.length > 0 ? `on ${h.board.map(cardToString).join(' ')} ` : ''}·{' '}
                  {r.reason} · {signed(r.resultBB, 1)} bb{' '}
                  <Link to={`/replay/${encodeURIComponent(r.handId)}?step=${r.step}`}>
                    Review this hand
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      )}
      <div className="filters">
        <label>
          Show{' '}
          <select value={show} onChange={(e) => setShow(e.target.value as Show)}>
            <option value="all">All hands</option>
            <option value="won">Won</option>
            <option value="lost">Lost</option>
            <option value="flop">Saw the flop</option>
            <option value="big">Big pots (20 bb+)</option>
            <option value="review" disabled={!report}>
              Hands to review
            </option>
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
            <th>Decisions</th>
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
                <td>
                  {report?.perHand[h.id] && (
                    <span
                      className={`badge ${report.perHand[h.id]!.worst}`}
                      data-verdict={report.perHand[h.id]!.worst}
                    >
                      {
                        { good: '✓ Good', bad: '✗ Bad', close: '≈ Close', neutral: '• Fine' }[
                          report.perHand[h.id]!.worst
                        ]
                      }
                    </span>
                  )}
                </td>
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
