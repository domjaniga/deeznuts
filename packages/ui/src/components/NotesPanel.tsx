import { useState } from 'react';
import type { HandNote, HandTag, Storage } from '@felt/platform';

export const QUICK_TAGS = ['mistake', 'great hand', 'review later', 'bluff'];

export function NotesPanel({
  storage,
  handId,
  initialNote,
  initialTags,
}: {
  storage: Storage;
  handId: string;
  initialNote: HandNote | undefined;
  initialTags: HandTag[];
}) {
  const [text, setText] = useState(initialNote?.text ?? '');
  const [starred, setStarred] = useState(initialNote?.starred ?? false);
  const [tags, setTags] = useState(initialTags.map((t) => t.tag));
  const [draft, setDraft] = useState('');

  const save = (next: { text?: string; starred?: boolean }): void => {
    void storage.notes.put({
      handId,
      text: next.text ?? text,
      starred: next.starred ?? starred,
      updatedAt: Date.now(),
    });
  };
  const addTag = (tag: string): void => {
    const t = tag.trim();
    if (t === '' || tags.includes(t)) return;
    setTags([...tags, t]);
    setDraft('');
    void storage.tags.put({ id: `${handId}|${t}`, handId, tag: t });
  };
  const removeTag = (tag: string): void => {
    setTags(tags.filter((t) => t !== tag));
    void storage.tags.delete(`${handId}|${tag}`);
  };

  return (
    <section className="notes" aria-label="Notes and tags">
      <button
        type="button"
        aria-pressed={starred}
        aria-label="Star this hand"
        onClick={() => {
          setStarred(!starred);
          save({ starred: !starred });
        }}
      >
        {starred ? '★' : '☆'} Star
      </button>
      <label className="block">
        Notes
        <textarea
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => save({})}
        />
      </label>
      <ul className="tags" aria-label="Tags">
        {tags.map((t) => (
          <li key={t}>
            {t}{' '}
            <button type="button" aria-label={`Remove tag ${t}`} onClick={() => removeTag(t)}>
              ×
            </button>
          </li>
        ))}
      </ul>
      <div className="filters">
        {QUICK_TAGS.filter((t) => !tags.includes(t)).map((t) => (
          <button key={t} type="button" onClick={() => addTag(t)}>
            {t}
          </button>
        ))}
      </div>
      <div className="filters">
        <input
          aria-label="Add tag"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && addTag(draft)}
        />
        <button type="button" aria-label="Add tag" onClick={() => addTag(draft)}>
          Add
        </button>
      </div>
    </section>
  );
}
