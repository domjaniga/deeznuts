import type { DecisionReview, Verdict } from '@felt/core';

const SYMBOL: Record<Verdict, string> = { good: '✓', bad: '✗', close: '≈', neutral: '•' };

export function VerdictBadge({ review, short }: { review: DecisionReview; short?: boolean }) {
  return (
    <span className={`badge ${review.verdict}`} data-verdict={review.verdict}>
      {SYMBOL[review.verdict]} {review.headline}
      {review.evLabel && !short ? ` · ${review.evLabel}` : ''}
    </span>
  );
}

const pct = (n: number): string => `${(n * 100).toFixed(0)}%`;

/** The numbers for one decision. `reveal` false keeps your own answer and the verdict hidden (pause mode). */
export function DecisionPanel({ review, reveal }: { review: DecisionReview; reveal: boolean }) {
  const facing = review.toCallBB > 0;
  return (
    <section className="decision-panel" aria-label="Decision analysis">
      <h2>{reveal ? `Your decision: ${review.actionText}` : 'Decision point'}</h2>
      <p>
        <strong>Pot odds:</strong>{' '}
        {facing && review.needPct !== undefined
          ? `pot ${review.potBB.toFixed(1)} bb, ${review.toCallBB.toFixed(1)} bb to call, so you need ${review.needPct.toFixed(0)}% equity to break even.`
          : `pot ${review.potBB.toFixed(1)} bb, nothing to call.`}
      </p>
      {reveal && (
        <>
          {review.equity !== undefined && (
            <p>
              <strong>Your equity:</strong> about {pct(review.equity)} against {review.villain}
              &apos;s likely hands ({review.rangeLabel}). This is an estimate.
              {review.equityVsActual !== undefined &&
                ` Against the hand they really had: ${pct(review.equityVsActual)}.`}
            </p>
          )}
          {review.evBB !== undefined && (
            <p>
              <strong>Calling:</strong> {review.evLabel} ({review.evBB >= 0 ? '+' : '-'}
              {Math.abs(review.evBB).toFixed(1)} bb on average compared with folding).
            </p>
          )}
          <p>
            <VerdictBadge review={review} />{' '}
            <a
              href={`#review-${review.step}`}
              onClick={(e) => {
                e.preventDefault();
                document
                  .getElementById(`review-${review.step}`)
                  ?.scrollIntoView?.({ behavior: 'smooth' });
              }}
            >
              Read why
            </a>
          </p>
        </>
      )}
    </section>
  );
}

export function ReviewSection({
  reviews,
  reveal,
  analysing,
}: {
  reviews: DecisionReview[];
  reveal: (step: number) => boolean;
  analysing: boolean;
}) {
  const visible = reviews.filter((r) => reveal(r.step));
  return (
    <section aria-label="Hand review" className="review">
      <h2>Hand review</h2>
      <p className="hint">
        Verdicts compare your choice with the price and with an estimate of what the opponent could
        hold, built from their position and betting. They are guidance, not proof.
      </p>
      {analysing && <p>Analysing your decisions…</p>}
      {!analysing && visible.length === 0 && <p>Nothing to review yet.</p>}
      {visible.map((r) => (
        <article key={r.step} id={`review-${r.step}`} className="review-item">
          <h3>
            {r.street} · {r.actionText} <VerdictBadge review={r} />
          </h3>
          <h4>Why</h4>
          <ul>
            {r.why.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
          <h4>What to do</h4>
          <p>{r.should}</p>
          <h4>How to spot it</h4>
          <ul>
            {r.spot.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </article>
      ))}
    </section>
  );
}
