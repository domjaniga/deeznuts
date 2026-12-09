import { useState } from 'react';
import { RANK_ORDER, RFI_CHARTS, RFI_POSITIONS, bestAction, lookup } from '@felt/core';

/** The opening charts as 13x13 grids, to keep open beside the table. */
export function Charts() {
  const [position, setPosition] = useState<string>('UTG');
  const chart =
    RFI_CHARTS.find((c) => c.position === position) ??
    (RFI_CHARTS[0] as (typeof RFI_CHARTS)[number]);
  const ranks = RANK_ORDER.split('');
  return (
    <>
      <h1>Charts</h1>
      <p>
        Raise first in. Green = raise, grey = fold. Never open-limp. Pairs on the diagonal, suited
        hands above it, offsuit below.
      </p>
      <label>
        Position{' '}
        <select value={position} onChange={(e) => setPosition(e.target.value)}>
          {RFI_POSITIONS.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <table aria-label="Chart" className="chart">
        <tbody>
          {ranks.map((a, i) => (
            <tr key={a}>
              {ranks.map((b, j) => {
                const hand = i === j ? a + b : i < j ? `${a}${b}s` : `${b}${a}o`;
                const action = bestAction(lookup(chart, hand));
                return (
                  <td key={hand} data-hand={hand} data-action={action} className={`cell ${action}`}>
                    {hand}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
