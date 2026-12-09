import type { HourBucket } from '@felt/core';
import { signed } from '../format';

/** Result per hour of the day the hands started in. */
export function HourChart({ buckets }: { buckets: readonly HourBucket[] }) {
  if (buckets.length === 0) return null;
  const max = Math.max(...buckets.map((b) => Math.abs(b.netBB)), 1);
  return (
    <table className="hours" aria-label="Result by hour">
      <thead>
        <tr>
          <th>Hour</th>
          <th>Hands</th>
          <th>Result</th>
        </tr>
      </thead>
      <tbody>
        {buckets.map((b) => (
          <tr key={b.hour}>
            <td>{String(b.hour).padStart(2, '0')}:00</td>
            <td>{b.hands}</td>
            <td>
              <span
                className={b.netBB >= 0 ? 'bar up' : 'bar down'}
                style={{ width: `${(Math.abs(b.netBB) / max) * 100}%` }}
              />
              {signed(b.netBB, 1)} bb
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
