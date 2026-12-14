import { useEffect, useRef, useState } from 'react';
import {
  CancelledError,
  expandRange,
  needEquity,
  parseCard,
  potOddsVerdict,
  type Card,
  type EquityJob,
} from '@felt/core';
import { useServices } from '../app/services';
import { currentPath } from '../app/router';
import { equityClient } from '../app/equityClient';

const PRESETS: Record<string, string> = {
  'Any hand': 'random',
  Tight: 'QQ+, AK',
  Typical: 'TT+, AQs+, AJo+, KQs',
  Loose: '22+, A2s+, K9s+, Q9s+, J9s+, T9s, 98s, 87s, A9o+, KTo+, QTo+, JTo',
};

const readCards = (text: string, what: string): Card[] => {
  const t = text.replace(/[\s,]+/g, '');
  if (t.length % 2 !== 0) throw new Error(`${what}: cards are two characters each, like Ah or Td.`);
  const cards: Card[] = [];
  for (let i = 0; i < t.length; i += 2) {
    try {
      cards.push(parseCard(t.slice(i, i + 2)));
    } catch {
      throw new Error(
        `${what}: "${t.slice(i, i + 2)}" is not a card. Use rank and suit, like Ah or Td.`,
      );
    }
  }
  return cards;
};

const label = (c: Card): string => `${'23456789TJQKA'[c.rank]}${'shdc'[c.suit]}`;

interface Outcome {
  equity: number;
  win: number;
  tie: number;
  exact: boolean;
  price: string | undefined;
}

export function Equity() {
  const { random } = useServices();
  // The form starts from the address, so the replayer can pre-fill it; it is the user's after that.
  const [query] = useState(() => new URLSearchParams(currentPath().split('?')[1] ?? ''));
  const first = query;
  const [hero, setHero] = useState(first.get('hero') ?? '');
  const [board, setBoard] = useState(first.get('board') ?? '');
  const [range, setRange] = useState(first.get('range') ?? PRESETS['Typical']!);
  const [pot, setPot] = useState(first.get('pot') ?? '');
  const [call, setCall] = useState(first.get('call') ?? '');
  const [error, setError] = useState('');
  const [result, setResult] = useState<Outcome | undefined>();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const job = useRef<EquityJob | undefined>(undefined);
  useEffect(() => () => job.current?.cancel(), []);

  const calculate = (): void => {
    setError('');
    setResult(undefined);
    try {
      const mine = readCards(hero, 'Your hand');
      if (mine.length !== 2) throw new Error('Your hand needs exactly two cards, like AhKd.');
      const b = readCards(board, 'Board');
      if (![0, 3, 4, 5].includes(b.length)) throw new Error('The board has 0, 3, 4 or 5 cards.');
      const all = [...mine, ...b].map(label);
      const dup = all.find((c, i) => all.indexOf(c) !== i);
      if (dup) throw new Error(`${dup} is used twice. Each card can only be in one place.`);
      const villain = expandRange(range, [...mine, ...b]);
      if (villain.length === 0)
        throw new Error(
          'The opponent range has no hands left once your cards and the board are removed.',
        );
      setBusy(true);
      setProgress(0);
      const running = equityClient.run(
        {
          hero: [[mine[0] as Card, mine[1] as Card]],
          villain,
          board: b,
          ...(random ? { seed: Math.floor(random() * 2 ** 31) } : {}),
        },
        setProgress,
      );
      job.current = running;
      running.promise
        .then((r) => {
          const potBB = Number(pot);
          const callBB = Number(call);
          const price =
            pot !== '' && call !== '' && callBB > 0 && potBB >= 0
              ? `You need ${(needEquity({ pot: potBB, toCall: callBB }) * 100).toFixed(1)}% to break even: ${potOddsVerdict(r.equity, { pot: potBB, toCall: callBB })}.`
              : undefined;
          setResult({ equity: r.equity, win: r.win, tie: r.tie, exact: r.exact, price });
        })
        .catch((e: unknown) => {
          if (!(e instanceof CancelledError)) setError(e instanceof Error ? e.message : String(e));
        })
        .finally(() => {
          if (job.current === running) job.current = undefined;
          setBusy(false);
        });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <>
      <h1>Equity</h1>
      <p className="lead">
        How often does your hand win against a range of hands? Cards are written like AhKd, the
        board like Qh7h2c.
      </p>
      <div className="form">
        <label>
          Your hand <input value={hero} onChange={(e) => setHero(e.target.value)} />
        </label>
        <label>
          Board <input value={board} onChange={(e) => setBoard(e.target.value)} />
        </label>
        <label>
          Opponent{' '}
          <select
            value=""
            onChange={(e) => e.target.value && setRange(PRESETS[e.target.value] as string)}
          >
            <option value="">Choose a preset…</option>
            {Object.keys(PRESETS).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Opponent range <input value={range} onChange={(e) => setRange(e.target.value)} />
        </label>
        <label>
          Pot in bb, including the bet{' '}
          <input inputMode="decimal" value={pot} onChange={(e) => setPot(e.target.value)} />
        </label>
        <label>
          To call in bb{' '}
          <input inputMode="decimal" value={call} onChange={(e) => setCall(e.target.value)} />
        </label>
        <button type="button" onClick={calculate} disabled={busy}>
          Calculate
        </button>
        {busy && (
          <>
            <progress aria-label="Calculating" max={1} value={progress} />
            <button type="button" onClick={() => job.current?.cancel()}>
              Cancel
            </button>
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="notice">
          {error}
        </p>
      )}
      {result && (
        <div>
          <p role="status">
            <strong>Equity: {(result.equity * 100).toFixed(1)}%</strong> (win{' '}
            {(result.win * 100).toFixed(1)}%, tie {(result.tie * 100).toFixed(1)}%){' '}
            {result.exact ? 'Exact.' : 'Estimated from a large random sample.'}
          </p>
          {result.price && <p data-testid="price">{result.price}</p>}
        </div>
      )}
    </>
  );
}
