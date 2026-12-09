import type { GraphPoint } from '@felt/core';
import { signed } from '../format';

/**
 * Cumulative result in big blinds over the hands of a session. When `adjusted` is given, a dashed line
 * shows the same result with all-in luck taken out; the solid line is always the real result.
 */
export function ResultsGraph({
  points,
  adjusted,
}: {
  points: readonly GraphPoint[];
  adjusted?: readonly GraphPoint[] | undefined;
}) {
  const width = 640;
  const height = 200;
  const pad = 28;
  if (points.length === 0) return <p>No hands to draw.</p>;
  const values = [0, ...points.map((p) => p.bb), ...(adjusted ?? []).map((p) => p.bb)];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (i: number): number => pad + (i / points.length) * (width - pad * 2);
  const y = (v: number): number => height - pad - ((v - min) / span) * (height - pad * 2);
  const draw = (list: readonly GraphPoint[]): string =>
    [{ index: 0, bb: 0 }, ...list]
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.index).toFixed(1)},${y(p.bb).toFixed(1)}`)
      .join(' ');
  const end = points[points.length - 1]!.bb;
  const adjEnd = adjusted && adjusted.length > 0 ? adjusted[adjusted.length - 1]!.bb : undefined;
  return (
    <figure className="graph-figure">
      <svg
        className="graph"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Cumulative result: ${signed(end, 1)} bb after ${points.length} hands`}
        data-end-bb={end.toFixed(2)}
      >
        <line x1={pad} x2={width - pad} y1={y(0)} y2={y(0)} className="graph-zero" />
        {adjusted && adjusted.length > 0 && (
          <path d={draw(adjusted)} className="graph-line adjusted" fill="none" />
        )}
        <path
          d={draw(points)}
          className={end >= 0 ? 'graph-line up' : 'graph-line down'}
          fill="none"
        />
        <text x={width - pad} y={y(end) - 6} textAnchor="end" className="graph-label">
          {signed(end, 1)} bb
        </text>
      </svg>
      {adjEnd !== undefined && (
        <figcaption className="hint">
          Solid: real result. Dashed: All-in adjusted ({signed(adjEnd, 1)} bb), what the results
          would be if every all-in before the river had gone the way the cards say on average.
        </figcaption>
      )}
    </figure>
  );
}
