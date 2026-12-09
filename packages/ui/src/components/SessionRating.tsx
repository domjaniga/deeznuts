import type { Grade, SessionReport, Street } from '@felt/core';
import type { Rating } from '../app/useSessionReport';

const MEANING: Record<Grade, string> = {
  S: 'Excellent',
  A: 'Very good',
  B: 'Good',
  C: 'Average',
  D: 'Weak',
  F: 'Poor',
};
const STREETS: { id: Street; name: string }[] = [
  { id: 'PRE', name: 'Preflop' },
  { id: 'FLOP', name: 'Flop' },
  { id: 'TURN', name: 'Turn' },
  { id: 'RIVER', name: 'River' },
];

export function SessionRating({ rating }: { rating: Rating }) {
  const r = rating.report;
  return (
    <section aria-label="Session rating" className="rating">
      <h2>Session rating</h2>
      {!r ? (
        <p>
          Rating your decisions… {rating.done} / {rating.total} hands
        </p>
      ) : (
        <>
          <div className="grade-row">
            {r.grade ? (
              <span className={`grade grade-${r.grade}`} data-testid="grade">
                {r.grade}
              </span>
            ) : (
              <span className="grade grade-none" data-testid="grade-none">
                –
              </span>
            )}
            <div>
              {r.grade && r.score !== undefined ? (
                <p>
                  <strong>{MEANING[r.grade]}</strong> · {r.score} / 100
                </p>
              ) : (
                <p>No grade yet</p>
              )}
              <p className="hint">
                {r.decisions} decisions: {r.good} good, {r.close} close, {r.bad} bad
              </p>
            </div>
          </div>
          <StreetTable report={r} />
          <h3>Conclusions</h3>
          <ul aria-label="Conclusions">
            {r.conclusions.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
          <p className="hint">
            The grade compares each decision with its price and an estimate of the opponent&apos;s
            hand range, and counts mistakes in big pots more. It is guidance, not a verdict.
          </p>
        </>
      )}
    </section>
  );
}

function StreetTable({ report }: { report: SessionReport }) {
  return (
    <table aria-label="Decisions by street">
      <thead>
        <tr>
          <th>Street</th>
          <th>Decisions</th>
          <th>Good</th>
          <th>Bad</th>
        </tr>
      </thead>
      <tbody>
        {STREETS.map((s) => {
          const st = report.byStreet[s.id];
          return (
            <tr key={s.id}>
              <td>{s.name}</td>
              <td>{st.decisions}</td>
              <td>{st.judged ? `${st.goodPct}%` : '–'}</td>
              <td>{st.bad}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
