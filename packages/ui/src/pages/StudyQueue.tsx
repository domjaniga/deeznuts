import { useMemo, useState } from 'react';
import { buildQueue, cardToString, type QueueInput } from '@felt/core';
import { Link } from '../app/router';
import { useServices } from '../app/services';
import { useAppState } from '../app/state';
import { useAsync } from '../app/useAsync';
import { signed, stakesLabel } from '../format';

type Range = 'all' | 'last' | '7d';

export function StudyQueue() {
  const { storage, now } = useServices();
  const { dataVersion, settings } = useAppState();
  const [range, setRange] = useState<Range>('all');

  const loaded = useAsync(async () => {
    const [sessions, flags] = await Promise.all([storage.sessions.all(), storage.flags.all()]);
    const handIds = [...new Set(flags.filter((f) => f.ruleId !== '_done').map((f) => f.handId))];
    const hands = (await Promise.all(handIds.map((id) => storage.hands.get(id)))).filter(
      (h) => h !== undefined,
    );
    return { sessions, flags, hands };
  }, [storage, dataVersion]);

  const view = useMemo(() => {
    if (!loaded.data) return undefined;
    const { sessions, flags, hands } = loaded.data;
    const sessionById = new Map(sessions.map((s) => [s.id, s]));
    const handById = new Map(hands.map((h) => [h.id, h]));
    const inputs: QueueInput[] = [];
    for (const h of hands) {
      const s = sessionById.get(h.sessionId);
      if (!s || s.type !== settings?.mode) continue;
      inputs.push({
        hand: { id: h.id, start: h.start },
        session: {
          id: s.id,
          start: s.start,
          table: s.table,
          site: s.site,
          stakesLabel: stakesLabel(s.stakes),
          type: s.type,
        },
        flags: flags
          .filter((f) => f.handId === h.id && f.ruleId !== '_done')
          .map((f) => ({
            ruleId: f.ruleId,
            severity: f.severity ?? 1,
            bbAtRisk: f.bbAtRisk ?? 0,
            message: f.message ?? '',
            street: f.street,
            step: f.step,
          })),
      });
    }
    const latest = [...sessions]
      .filter((s) => s.type === settings?.mode)
      .sort((a, b) => b.start.localeCompare(a.start))[0];
    const clock = (now ?? (() => new Date()))();
    const since = new Date(clock.getTime() - 7 * 86_400_000).toISOString().slice(0, 10);
    const entries = buildQueue(inputs, {
      ...(range === 'last' && latest ? { sessionIds: [latest.id] } : {}),
      ...(range === '7d' ? { from: since } : {}),
      limit: 100,
    });
    return {
      entries,
      sessionById,
      handById,
      total: loaded.data.flags.filter((f) => f.ruleId !== '_done').length,
    };
  }, [loaded.data, range, settings?.mode, now]);

  if (!view) return <p>Loading…</p>;
  return (
    <>
      <h1>Study queue</h1>
      {view.total === 0 ? (
        <p>
          Nothing flagged yet. <Link to="/">Import your hand histories</Link> and the worst spots
          show up here, biggest first.
        </p>
      ) : (
        <>
          <p className="lead">
            The hands most worth a second look, ordered by how many big blinds you had at risk times
            how serious the mistake looks.
          </p>
          <div className="filters">
            <label>
              Show{' '}
              <select value={range} onChange={(e) => setRange(e.target.value as Range)}>
                <option value="all">All sessions</option>
                <option value="last">Last session</option>
                <option value="7d">Last 7 days</option>
              </select>
            </label>
          </div>
          <ul aria-label="Study queue" className="plain">
            {view.entries.map((e) => {
              const hand = view.handById.get(e.handId);
              const session = view.sessionById.get(e.sessionId);
              const hero = hand?.players.find((p) => p.name === session?.heroName);
              return (
                <li key={e.handId} data-score={e.score}>
                  <strong>{e.start.slice(0, 16)}</strong> · {session?.table} ·{' '}
                  {session ? stakesLabel(session.stakes) : ''}
                  {hero?.cards && <> · {hero.cards.map(cardToString).join(' ')}</>}
                  {hand && hand.board.length > 0 && (
                    <> on {hand.board.map(cardToString).join(' ')}</>
                  )}
                  {hand?.heroNetBB !== undefined && <> · {signed(hand.heroNetBB, 1)} bb</>}{' '}
                  <Link to={`/replay/${encodeURIComponent(e.handId)}`}>Replay</Link>
                  <ul className="flags">
                    {e.flags.map((f, i) => (
                      <li key={i}>
                        <span className={`sev sev${f.severity}`}>{f.ruleId}</span> {f.message}
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}
