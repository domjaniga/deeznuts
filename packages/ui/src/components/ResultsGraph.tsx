import type { GraphPoint } from '@felt/core';
import { signed } from '../format';

/** Cumulative result in big blinds over the hands of a session. */
export function ResultsGraph({ points }: { points: readonly GraphPoint[] }) {
  const width = 640;
  const height = 200;
  const pad = 28;
  if (points.length === 0) return <p>No hands to draw.</p>;
  const values = [0, ...points.map((p) => p.bb)];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (i: number): number => pad + (i / points.length) * (width - pad * 2);
  const y = (v: number): number => height - pad - ((v - min) / span) * (height - pad * 2);
  const path = [{ index: 0, bb: 0 }, ...points]
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.index).toFixed(1)},${y(p.bb).toFixed(1)}`)
    .join(' ');
  const end = points[points.length - 1]!.bb;
  return (
    <svg
      className="graph"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Cumulative result: ${signed(end, 1)} bb after ${points.length} hands`}
      data-end-bb={end.toFixed(2)}
    >
      <line x1={pad} x2={width - pad} y1={y(0)} y2={y(0)} className="graph-zero" />
      <path d={path} className={end >= 0 ? 'graph-line up' : 'graph-line down'} fill="none" />
      <text x={width - pad} y={y(end) - 6} textAnchor="end" className="graph-label">
        {signed(end, 1)} bb
      </text>
    </svg>
  );
}
