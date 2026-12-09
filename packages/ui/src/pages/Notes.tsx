import { useState } from 'react';
import { cardToString, type Hand } from '@felt/core';
import type { HandNote } from '@felt/platform';
import { Link } from '../app/router';
import { useServices } from '../app/services';
import { useAppState } from '../app/state';
import { useAsync } from '../app/useAsync';
import { signed } from '../format';

interface Entry {
  hand: Hand | undefined;
  handId: string;
  note: HandNote | undefined;
  tags: string[];
}

export function Notes() {
  const { storage } = useServices();
  const { dataVersion } = useAppState();
  const [query, setQuery] = useState('');
  const loaded = useAsync<Entry[]>(async () => {
    const notes = await storage.notes.all();
    const tags = await storage.tags.all();
    const ids = new Set([
      ...notes.filter((n) => n.text !== '' || n.starred).map((n) => n.handId),
      ...tags.map((t) => t.handId),
    ]);
    return Promise.all(
      [...ids].sort().map(async (handId) => ({
        handId,
        hand: await storage.hands.get(handId),
        note: notes.find((n) => n.handId === handId),
        tags: tags.filter((t) => t.handId === handId).map((t) => t.tag),
      })),
    );
  }, [storage, dataVersion]);

  if (loaded.loading && !loaded.data) return <p>Loading…</p>;
  const q = query.trim().toLowerCase();
  const entries = (loaded.data ?? []).filter(
    (e) =>
      q === '' ||
      (e.note?.text.toLowerCase().includes(q) ?? false) ||
      e.tags.some((t) => t.toLowerCase().includes(q)),
  );
  return (
    <>
      <h1>Notes</h1>
      {(loaded.data ?? []).length === 0 ? (
        <p>No notes yet. Open a hand in the replayer and write one, tag it or star it.</p>
      ) : (
        <>
          <input
            type="search"
            aria-label="Search notes"
            placeholder="Search notes and tags"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <ul aria-label="Noted hands" className="plain">
            {entries.map((e) => {
              const cards = e.hand?.players.find((p) => p.cards)?.cards;
              return (
                <li key={e.handId}>
                  <strong>
                    {e.note?.starred ? '★ ' : ''}
                    {e.hand?.start.slice(0, 16) ?? e.handId}
                  </strong>
                  {e.hand?.heroNetBB !== undefined && <> · {signed(e.hand.heroNetBB, 1)} bb</>}
                  {cards && <> · {cards.map(cardToString).join(' ')}</>}{' '}
                  <Link to={`/replay/${encodeURIComponent(e.handId)}`}>Replay</Link>
                  {e.note?.text && <p>{e.note.text}</p>}
                  {e.tags.length > 0 && <p className="hint">{e.tags.join(', ')}</p>}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}
