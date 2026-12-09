import { useState } from 'react';
import {
  RFI_CHARTS,
  grade,
  makeSession,
  mulberry32,
  review,
  type ChartAction,
  type Question,
  type SrsState,
} from '@felt/core';
import { useServices } from '../app/services';
import { useAsync } from '../app/useAsync';
import { CardView } from '../components/Card';

const COUNT = 20;
const label = (a: ChartAction): string => a[0]!.toUpperCase() + a.slice(1);

interface HistoryEntry {
  at: number;
  score: number;
  total: number;
}

export function Trainer() {
  const { storage, random, now } = useServices();
  const [version, setVersion] = useState(0);
  const [run, setRun] = useState<
    { questions: Question[]; index: number; score: number; answered?: ChartAction } | undefined
  >();
  const [finished, setFinished] = useState<{ score: number; total: number } | undefined>();

  const info = useAsync(async () => {
    const t = (now ?? (() => new Date()))().getTime();
    const due = (await storage.srsCards.all())
      .filter((c) => c.due <= t)
      .sort((a, b) => a.due - b.due);
    const history = ((await storage.settings.get('trainer-history'))?.value ??
      []) as HistoryEntry[];
    return { due: due.map((c) => c.id), history };
  }, [storage, version]);

  const clock = (): Date => (now ?? (() => new Date()))();

  const begin = (): void => {
    const rng = random ?? mulberry32(clock().getTime() % 2_147_483_647);
    setFinished(undefined);
    setRun({
      questions: makeSession(RFI_CHARTS, COUNT, rng, info.data?.due ?? []),
      index: 0,
      score: 0,
    });
  };

  const answer = async (a: ChartAction): Promise<void> => {
    if (!run || run.answered) return;
    const q = run.questions[run.index] as Question;
    const { correct } = grade(q, a);
    const previous = (await storage.srsCards.get(q.id))?.data as SrsState | undefined;
    const next = review(previous, correct, clock());
    await storage.srsCards.put({ id: q.id, due: next.due, data: next });
    setRun({ ...run, answered: a, score: run.score + (correct ? 1 : 0) });
  };

  const advance = async (): Promise<void> => {
    if (!run) return;
    if (run.index + 1 < run.questions.length) {
      setRun({ questions: run.questions, index: run.index + 1, score: run.score });
      return;
    }
    const entry: HistoryEntry = {
      at: clock().getTime(),
      score: run.score,
      total: run.questions.length,
    };
    const history = [...(info.data?.history ?? []), entry].slice(-50);
    await storage.settings.put({ key: 'trainer-history', value: history });
    setFinished({ score: run.score, total: run.questions.length });
    setRun(undefined);
    setVersion((v) => v + 1);
  };

  if (run) {
    const q = run.questions[run.index] as Question;
    const result = run.answered ? grade(q, run.answered) : undefined;
    return (
      <>
        <h1>Warm-up</h1>
        <p>
          Question {run.index + 1} of {run.questions.length} · Score so far {run.score}
        </p>
        <div
          data-testid="question"
          data-position={q.position}
          data-hand={q.handClass}
          data-answer={q.best}
          className="question"
        >
          <p>
            Folded to you in the <strong>{q.position}</strong> (about 100 bb deep). What do you do?
          </p>
          <div className="hole">
            {q.cards.map((c, i) => (
              <CardView key={i} card={c} />
            ))}
          </div>
        </div>
        <div className="filters">
          {q.options.map((o) => (
            <button
              key={o}
              type="button"
              disabled={run.answered !== undefined}
              onClick={() => void answer(o)}
            >
              {label(o)}
            </button>
          ))}
        </div>
        {result && run.answered && (
          <>
            <p role="status">
              {result.correct ? 'Correct. ' : `Not quite. The chart says ${label(result.best)}. `}
              {run.answered === 'limp' && 'Open-limping is never in the plan: raise or fold. '}
              {q.best === 'raise' ? 'Raise to 2.5-3 bb.' : 'This hand is a fold from here.'}
            </p>
            <button type="button" onClick={() => void advance()}>
              {run.index + 1 === run.questions.length ? 'Finish' : 'Next'}
            </button>
          </>
        )}
      </>
    );
  }

  const dueCount = info.data?.due.length ?? 0;
  return (
    <>
      <h1>Warm-up</h1>
      {finished && (
        <p role="status">
          <strong>
            Score: {finished.score} / {finished.total}
          </strong>
        </p>
      )}
      <p>
        A short warm-up on the opening ranges from your study guide: {COUNT} hands, one decision
        each. Wrong answers come back the next day.
      </p>
      {dueCount > 0 && (
        <p>
          {dueCount} {dueCount === 1 ? 'hand' : 'hands'} due for review.
        </p>
      )}
      <button type="button" onClick={begin} disabled={info.loading && !info.data}>
        Start warm-up
      </button>
      {(info.data?.history.length ?? 0) > 0 && (
        <>
          <h2>Recent sessions</h2>
          <ul>
            {[...(info.data?.history ?? [])]
              .reverse()
              .slice(0, 10)
              .map((h) => (
                <li key={h.at}>
                  {new Date(h.at).toISOString().slice(0, 16).replace('T', ' ')}: {h.score} /{' '}
                  {h.total}
                </li>
              ))}
          </ul>
        </>
      )}
    </>
  );
}
