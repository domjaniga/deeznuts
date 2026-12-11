import { useMemo, useState } from 'react';
import {
  buildSessionReviewRequest,
  mulberry32,
  parseSessionReview,
  reviewHand,
  summariseSession,
  estimateCostUsd,
  REVIEW_SCHEMA,
  type AiReview,
  type Hand,
  type ReviewHandInput,
  type Session,
  type SessionReport,
} from '@felt/core';
import {
  AiError,
  AnthropicBrowserProvider,
  aiReady,
  loadAiSettings,
  type AiProvider,
} from '@felt/platform';
import { Link } from '../app/router';
import { useServices } from '../app/services';
import { stakesLabel } from '../format';

type Phase =
  | { name: 'idle' }
  | { name: 'consent' }
  | { name: 'waiting' }
  | { name: 'done'; review: AiReview; usage: string }
  | { name: 'error'; message: string };

const usd = (n: number): string => `$${n < 0.01 ? n.toFixed(4) : n.toFixed(2)}`;

/** "Review with AI" on the session page. Sends nothing until the user confirms the exact text. */
export function AiReviewPanel({
  session,
  hands,
  report,
  replayRoute,
}: {
  session: Session;
  hands: readonly Hand[];
  report: SessionReport | undefined;
  replayRoute: boolean;
}) {
  const { ai } = useServices();
  const [phase, setPhase] = useState<Phase>({ name: 'idle' });
  const [includeLog, setIncludeLog] = useState(false);
  const settings = ai ? loadAiSettings(ai.store) : undefined;

  const flagged = useMemo((): ReviewHandInput[] => {
    if (!report) return [];
    return report.handsToReview.flatMap((r, i) => {
      const hand = hands.find((h) => h.id === r.handId);
      if (!hand) return [];
      return [
        {
          hand,
          resultBB: r.resultBB,
          potBB: hand.pot / session.stakes.bb,
          reason: r.reason,
          reviews: reviewHand(hand, session.heroName, session.stakes.bb, {
            rng: mulberry32(i + 1),
            samples: 1500,
            maxExact: 20_000,
          }),
        },
      ];
    });
  }, [report, hands, session]);

  const request = useMemo(() => {
    if (!report || !settings) return undefined;
    const sum = summariseSession(session, hands);
    return buildSessionReviewRequest(
      {
        heroName: session.heroName,
        bb: session.stakes.bb,
        facts: {
          stakesLabel: stakesLabel(session.stakes),
          handsDealt: sum.handsDealt,
          netBB: sum.netBB,
          bbPer100: sum.bbPer100,
        },
        report,
        flagged,
      },
      { model: settings.model, includeActionLog: includeLog },
    );
    // settings.model is read from storage on each render; the request is rebuilt when it changes.
  }, [report, flagged, includeLog, settings?.model, session, hands]);

  if (!ai || !settings) return null;
  if (!aiReady(settings)) {
    return (
      <section aria-label="AI review" className="rating">
        <h2>Review with AI</h2>
        <p className="hint">
          Optional. Switch it on and add your own Anthropic API key in{' '}
          <Link to="/settings">Settings</Link>. Nothing is sent anywhere until you confirm.
        </p>
      </section>
    );
  }

  const provider: AiProvider =
    ai.provider ?? new AnthropicBrowserProvider(() => loadAiSettings(ai.store).apiKey);

  const send = async (): Promise<void> => {
    if (!request) return;
    setPhase({ name: 'waiting' });
    try {
      const res = await provider.complete({
        model: request.model,
        system: request.system,
        user: request.user,
        maxOutputTokens: request.maxOutputTokens,
        schema: REVIEW_SCHEMA,
      });
      const parsed = parseSessionReview(res.text, request.refs);
      if (!parsed.ok) {
        setPhase({ name: 'error', message: parsed.error });
        return;
      }
      const cost = estimateCostUsd(res.model, res.inputTokens, res.outputTokens);
      setPhase({
        name: 'done',
        review: parsed.review,
        usage: `${res.inputTokens} tokens in, ${res.outputTokens} out${cost !== undefined ? `, about ${usd(cost)}` : ''}, model ${res.model}.`,
      });
    } catch (error) {
      setPhase({
        name: 'error',
        message: error instanceof AiError ? error.message : 'The review failed.',
      });
    }
  };

  return (
    <section aria-label="AI review" className="rating">
      <h2>Review with AI</h2>
      {phase.name === 'idle' || phase.name === 'error' ? (
        <>
          <p className="hint">
            Claude explains this session&apos;s numbers and flagged hands: biggest mistakes, leaks
            and what to study. You see exactly what is sent before anything leaves this computer.
          </p>
          <button
            type="button"
            disabled={!report || !request}
            onClick={() => setPhase({ name: 'consent' })}
          >
            {report ? 'Review with AI…' : 'Rating the session first…'}
          </button>
          {phase.name === 'error' && <p role="alert">{phase.message}</p>}
        </>
      ) : null}
      {phase.name === 'consent' && request && (
        <div role="dialog" aria-label="Send to Claude?" className="dialog">
          <h3>Send this to Claude?</h3>
          <p>
            The text below will be sent over the internet to Anthropic, using your API key. It is
            exactly what is sent. It has no nicknames, table names, hand ids or files; hands are
            called H1, H2, and so on.
          </p>
          <label>
            <input
              type="checkbox"
              checked={includeLog}
              onChange={(e) => setIncludeLog(e.target.checked)}
            />{' '}
            Also include the action log of each flagged hand (positions and bet sizes)
          </label>
          <p>
            {request.handsIncluded} flagged hands · about {request.inputTokensEstimate} tokens ·
            model {request.model} · at most {usd(request.maxCostUsd)} (estimate)
          </p>
          {!request.withinLimits && (
            <p role="alert">This is too large to send. Nothing will be sent.</p>
          )}
          <details open>
            <summary>Show the exact text</summary>
            <pre aria-label="Text to be sent" className="sent-text">
              {`SYSTEM:\n${request.system}\n\nMESSAGE:\n${request.user}`}
            </pre>
          </details>
          <button type="button" disabled={!request.withinLimits} onClick={() => void send()}>
            Send to Claude
          </button>{' '}
          <button type="button" onClick={() => setPhase({ name: 'idle' })}>
            Cancel
          </button>
        </div>
      )}
      {phase.name === 'waiting' && <p role="status">Waiting for Claude…</p>}
      {phase.name === 'done' && (
        <ReviewResult review={phase.review} usage={phase.usage} replayRoute={replayRoute} />
      )}
    </section>
  );
}

function ReviewResult({
  review,
  usage,
  replayRoute,
}: {
  review: AiReview;
  usage: string;
  replayRoute: boolean;
}) {
  return (
    <div aria-label="AI review result">
      <p>{review.summary}</p>
      {review.mistakes.length > 0 && (
        <>
          <h3>Biggest mistakes</h3>
          <ol>
            {review.mistakes.map((m, i) => (
              <li key={i}>
                <strong>{m.title}</strong> ({m.hand}){' '}
                {replayRoute && (
                  <Link to={`/replay/${encodeURIComponent(m.handId)}`}>Open hand</Link>
                )}
                <br />
                {m.explanation} <em>Fix: {m.fix}</em>
              </li>
            ))}
          </ol>
        </>
      )}
      {review.leaks.length > 0 && (
        <>
          <h3>Leaks</h3>
          <ul>
            {review.leaks.map((l, i) => (
              <li key={i}>
                <strong>{l.name}</strong>: {l.evidence} {l.advice}
              </li>
            ))}
          </ul>
        </>
      )}
      {review.strengths.length > 0 && (
        <>
          <h3>What went well</h3>
          <ul>
            {review.strengths.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </>
      )}
      {review.study.length > 0 && (
        <>
          <h3>What to study</h3>
          <ul>
            {review.study.map((s, i) => (
              <li key={i}>
                <strong>{s.topic}</strong>: {s.why} Drill: {s.drill}
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="hint">
        AI-written from this app&apos;s numbers; check it against the hands. {usage}
        {review.droppedMistakes > 0 &&
          ` ${review.droppedMistakes} item(s) about hands that were not sent were left out.`}
      </p>
    </div>
  );
}
