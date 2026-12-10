import { useEffect, useRef, useState } from 'react';
import {
  QUIZ_TOPICS,
  gradeAnswer,
  makeQuiz,
  mulberry32,
  type QuizQuestion,
  type QuizTopic,
} from '@felt/core';
import { useServices } from '../app/services';
import { useAsync } from '../app/useAsync';
import { CardView } from '../components/Card';

const COUNT = 10;

interface HistoryEntry {
  at: number;
  score: number;
  total: number;
}

interface Run {
  questions: QuizQuestion[];
  index: number;
  score: number;
  /** What you answered on the current question, once you have. */
  given?: string | number;
  correct?: boolean;
  missed: QuizQuestion[];
}

/** The text of the right answer, for "Not quite. The answer is ...". */
function answerText(q: QuizQuestion): string {
  if (q.input.type === 'choice') {
    const o = q.input.options.find((x) => x.id === q.answer);
    return o ? o.label : String(q.answer);
  }
  const n = q.answer as number;
  const shown = Number.isInteger(n) ? String(n) : n.toFixed(1);
  return q.input.unit === '%' ? `${shown}%` : `${shown} ${q.input.unit}`;
}

/** Plain-language quiz: one question at a time, with an explanation after each answer. */
export function QuizPage({ topic }: { topic: QuizTopic }) {
  const { storage, random, now } = useServices();
  const info = QUIZ_TOPICS.find((t) => t.id === topic)!;
  const key = `quiz-history-${topic}`;
  const [version, setVersion] = useState(0);
  const [run, setRun] = useState<Run | undefined>();
  const [finished, setFinished] = useState<{
    score: number;
    total: number;
    missed: QuizQuestion[];
  }>();
  const [text, setText] = useState('');
  const nextButton = useRef<HTMLButtonElement>(null);
  const answerBox = useRef<HTMLInputElement>(null);

  const history = useAsync(
    async () => ((await storage.settings.get(key))?.value ?? []) as HistoryEntry[],
    [storage, key, version],
  );
  const clock = (): Date => (now ?? (() => new Date()))();

  const begin = (): void => {
    const rng = random ?? mulberry32(clock().getTime() % 2_147_483_647);
    setFinished(undefined);
    setText('');
    setRun({ questions: makeQuiz(topic, COUNT, rng), index: 0, score: 0, missed: [] });
  };

  const submit = (given: string | number): void => {
    if (!run || run.given !== undefined) return;
    const q = run.questions[run.index] as QuizQuestion;
    const { correct } = gradeAnswer(q, given);
    setRun({
      ...run,
      given,
      correct,
      score: run.score + (correct ? 1 : 0),
      missed: correct ? run.missed : [...run.missed, q],
    });
  };

  const advance = async (): Promise<void> => {
    if (!run) return;
    setText('');
    if (run.index + 1 < run.questions.length) {
      setRun({
        questions: run.questions,
        index: run.index + 1,
        score: run.score,
        missed: run.missed,
      });
      return;
    }
    const entry: HistoryEntry = {
      at: clock().getTime(),
      score: run.score,
      total: run.questions.length,
    };
    await storage.settings.put({ key, value: [...(history.data ?? []), entry].slice(-50) });
    setFinished({ score: run.score, total: run.questions.length, missed: run.missed });
    setRun(undefined);
    setVersion((v) => v + 1);
  };

  const answered = run?.given !== undefined;
  // After answering, focus Next so Enter carries on; on a new number question, focus the box.
  useEffect(() => {
    if (answered) nextButton.current?.focus();
    else answerBox.current?.focus();
  }, [answered, run?.index]);
  // Number keys pick a choice, so a whole quiz can be played from the keyboard.
  useEffect(() => {
    if (!run || answered) return;
    const q = run.questions[run.index] as QuizQuestion;
    if (q.input.type !== 'choice') return;
    const options = q.input.options;
    const onKey = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const o = options[Number(e.key) - 1];
      if (o) submit(o.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (run) {
    const q = run.questions[run.index] as QuizQuestion;
    const number = text.trim() === '' ? NaN : Number(text.replace('%', '').trim());
    return (
      <>
        <h1>{info.title}</h1>
        <p>
          Question {run.index + 1} of {run.questions.length} · Score so far {run.score}
        </p>
        <div className="progress" aria-hidden="true">
          <span
            style={{ width: `${((run.index + (answered ? 1 : 0)) / run.questions.length) * 100}%` }}
          />
        </div>
        <div className="question" data-testid="question">
          <p>{q.prompt}</p>
          {q.hero && (
            <div role="group" aria-label="Your hand" className="hole">
              {q.hero.map((c, i) => (
                <CardView key={i} card={c} />
              ))}
            </div>
          )}
          {q.board && (
            <div role="group" aria-label="Board" className="hole">
              {q.board.map((c, i) => (
                <CardView key={i} card={c} />
              ))}
            </div>
          )}
          {q.facts && (
            <ul className="hint">
              {q.facts.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          )}
        </div>
        {q.input.type === 'choice' ? (
          <div className="choices">
            {q.input.options.map((o, i) => {
              const picked = answered && run.given === o.id;
              const right = answered && (o.id === q.answer || (picked && run.correct));
              return (
                <button
                  key={o.id}
                  type="button"
                  className={`choice${right ? ' correct' : picked ? ' wrong' : ''}`}
                  disabled={answered}
                  aria-keyshortcuts={String(i + 1)}
                  onClick={() => submit(o.id)}
                >
                  <kbd aria-hidden="true">{i + 1}</kbd>
                  <span>{o.label}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <form
            className="filters"
            onSubmit={(e) => {
              e.preventDefault();
              if (!Number.isNaN(number)) submit(number);
            }}
          >
            <label>
              Your answer{q.input.unit === '%' ? ' (%)' : ''}{' '}
              <input
                type="text"
                inputMode="decimal"
                aria-label="Your answer"
                name="answer"
                autoComplete="off"
                spellCheck={false}
                placeholder="e.g. 9…"
                ref={answerBox}
                value={text}
                disabled={answered}
                onChange={(e) => setText(e.target.value)}
              />
            </label>
            <button type="submit" disabled={answered || Number.isNaN(number)}>
              Check
            </button>
          </form>
        )}
        {answered && (
          <>
            <p role="status" className={`feedback ${run.correct ? 'ok' : 'bad'}`}>
              {run.correct ? 'Correct. ' : `Not quite. The answer is ${answerText(q)}. `}
              {run.correct && !gradeAnswer(q, run.given as string | number).exact
                ? `The exact answer is ${answerText(q)}. `
                : ''}
            </p>
            <ul className="explain">
              {q.explain.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
            <button
              type="button"
              ref={nextButton}
              className="primary"
              onClick={() => void advance()}
            >
              {run.index + 1 === run.questions.length ? 'Finish' : 'Next'}
            </button>
          </>
        )}
      </>
    );
  }

  const past = [...(history.data ?? [])].reverse().slice(0, 10);
  return (
    <>
      <h1>{info.title}</h1>
      {finished && (
        <>
          <p role="status">
            <strong>
              Score: {finished.score} / {finished.total}
            </strong>
          </p>
          {finished.missed.length > 0 && (
            <section aria-label="To review">
              <h2>To review</h2>
              <ul>
                {finished.missed.map((q) => (
                  <li key={q.id}>
                    {q.prompt} <strong>{answerText(q)}</strong>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      <p>{info.intro}</p>
      <p>{COUNT} questions. Each one explains the answer in plain words.</p>
      <button type="button" className="primary" onClick={begin}>
        {finished ? 'Play again' : 'Start quiz'}
      </button>
      {past.length > 0 && (
        <>
          <h2>Recent scores</h2>
          <ul>
            {past.map((h) => (
              <li key={h.at}>
                {new Date(h.at).toISOString().slice(0, 16).replace('T', ' ')}: {h.score} / {h.total}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
