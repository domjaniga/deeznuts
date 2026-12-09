import { cardToString, type AllInEV } from '@felt/core';
import { signed } from '../format';
import type { AllInLuck } from '../app/useAllInLuck';

export function AllInLuckSummary({ luck }: { luck: AllInLuck }) {
  const list = Object.values(luck.byHand);
  const expected = list.reduce((n, r) => n + r.evBB, 0);
  const actual = list.reduce((n, r) => n + r.actualBB, 0);
  return (
    <section aria-label="All-in luck" className="rating">
      <h2>All-in luck</h2>
      {!luck.finished ? (
        <p>
          Checking all-ins… {luck.done} / {luck.total} hands
        </p>
      ) : list.length === 0 ? (
        <p>No all-ins before the river in this session, so nothing to adjust.</p>
      ) : (
        <>
          <p>
            {list.length} {list.length === 1 ? 'all-in' : 'all-ins'} before the river. Expected{' '}
            {signed(expected, 1)} bb, actual {signed(actual, 1)} bb, so luck was{' '}
            <strong>{signed(actual - expected, 1)} bb</strong>.
          </p>
          <p className="hint">
            Expected is what those hands win on average given the cards, with side pots counted.
            Luck is shown on its own and never mixed into your real result.
          </p>
        </>
      )}
    </section>
  );
}

export function AllInPanel({ ev }: { ev: AllInEV }) {
  return (
    <section aria-label="All-in EV" className="rating">
      <h2>All-in EV</h2>
      <p>
        Everyone was all in on the{' '}
        {ev.street.toLowerCase() === 'pre' ? 'preflop' : ev.street.toLowerCase()}
        {ev.boardAtLock.length > 0 ? ` (${ev.boardAtLock.map(cardToString).join(' ')})` : ''}. Pot{' '}
        {ev.potBB.toFixed(1)} bb.{' '}
        {ev.exact ? 'Every possible run-out counted.' : 'Estimated from 20,000 random run-outs.'}
      </p>
      <table aria-label="Equity of each hand">
        <thead>
          <tr>
            <th>Player</th>
            <th>Cards</th>
            <th>Equity</th>
          </tr>
        </thead>
        <tbody>
          {ev.contenders.map((c) => (
            <tr key={c.name}>
              <th scope="row">{c.name}</th>
              <td>{c.cards.map(cardToString).join(' ')}</td>
              <td>{(c.equity * 100).toFixed(1)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Expected {signed(ev.evBB, 1)} bb · Actual {signed(ev.actualBB, 1)} bb · Luck{' '}
        <strong>{signed(ev.luckBB, 1)} bb</strong>
      </p>
    </section>
  );
}
