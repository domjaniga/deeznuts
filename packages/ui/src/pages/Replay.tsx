import { useEffect, useMemo, useState } from 'react';
import {
  decisionKind,
  decisionOptions,
  firstPlayStep,
  heroDecisionSteps,
  heroPlayed,
  optionKind,
  reviewHand,
  type DecisionReview,
  stateAt,
  toCallAt,
  cardToString,
  type Action,
  type DecisionOption,
  type Hand,
} from '@felt/core';
import { allinEV, mulberry32, type AllInEV, type Stakes } from '@felt/core';
import type { Flag, HandNote, HandTag } from '@felt/platform';
import { Link, currentPath } from '../app/router';
import { useServices } from '../app/services';
import { useAppState } from '../app/state';
import { useAsync } from '../app/useAsync';
import { NotesPanel } from '../components/NotesPanel';
import { AllInPanel } from '../components/AllInPanels';
import { DecisionPanel, ReviewSection, VerdictBadge } from '../components/ReviewPanels';
import { TableView } from '../components/TableView';
import { formatAmount, type Unit } from '../format';

const VERB: Record<string, string> = {
  fold: 'folds',
  check: 'checks',
  call: 'calls',
  bet: 'bets',
  raise: 'raises to',
  allin: 'is all in for',
  postSB: 'posts the small blind',
  postBB: 'posts the big blind',
  postAnte: 'posts the ante',
};
const OPTION_LABEL: Record<DecisionOption, string> = {
  fold: 'Fold',
  call: 'Call',
  raise: 'Raise',
  check: 'Check',
  bet: 'Bet',
};

export function Replay({ id }: { id: string }) {
  const { storage } = useServices();
  const { settings, dataVersion } = useAppState();
  const loaded = useAsync(async () => {
    const hand = await storage.hands.get(id);
    if (!hand) return undefined;
    const session = await storage.sessions.get(hand.sessionId);
    const siblings = (await storage.hands.where('sessionId', hand.sessionId)).sort((a, b) =>
      a.start.localeCompare(b.start),
    );
    return {
      hand,
      session,
      siblings,
      note: await storage.notes.get(id),
      tags: await storage.tags.where('handId', id),
      flags: (await storage.flags.where('handId', id)).filter((f) => f.ruleId !== '_done'),
    };
  }, [storage, id, dataVersion]);

  if (loaded.loading && !loaded.data) return <p>Loading…</p>;
  if (!loaded.data?.session) {
    return (
      <>
        <h1>Hand not found</h1>
        <Link to="/sessions">Back to sessions</Link>
      </>
    );
  }
  const { hand, session, siblings, note, tags, flags } = loaded.data;
  return (
    <ReplayBody
      key={hand.id}
      hand={hand}
      heroName={session.heroName}
      stakes={{ ...session.stakes, bb: hand.bigBlind ?? session.stakes.bb }}
      sessionId={session.id}
      siblings={siblings.filter((h) => heroPlayed(h, session.heroName))}
      unit={settings.unit}
      note={note}
      tags={tags}
      flags={flags}
    />
  );
}

function ReplayBody(props: {
  hand: Hand;
  heroName: string;
  stakes: Stakes;
  sessionId: string;
  siblings: Hand[];
  unit: Unit;
  note: HandNote | undefined;
  tags: HandTag[];
  flags: Flag[];
}) {
  const { hand, heroName, stakes, siblings } = props;
  const { storage, random } = useServices();
  const total = hand.actions.length;
  const [step, setStep] = useState(() => {
    const asked = Number(new URLSearchParams(currentPath().split('?')[1] ?? '').get('step'));
    return Number.isInteger(asked) && asked > 0
      ? Math.min(asked, hand.actions.length)
      : firstPlayStep(hand);
  });
  const [unit, setUnit] = useState<Unit>(props.unit);
  const [pause, setPause] = useState(false);
  const [answers, setAnswers] = useState<Record<number, DecisionOption>>({});

  const fmt = (n: number): string => formatAmount(n, stakes, unit);
  const decisions = useMemo(() => heroDecisionSteps(hand, heroName), [hand, heroName]);
  const waiting = pause && decisions.includes(step) && answers[step] === undefined;
  const state = stateAt(hand, step, heroName);
  const heroCards = state.players.find((p) => p.isHero)?.cards;
  const trim = (n: number): string => String(Math.round(n * 100) / 100);
  const equityLink = heroCards
    ? '/equity?' +
      new URLSearchParams({
        hero: heroCards.map(cardToString).join(''),
        board: state.board.map(cardToString).join(''),
        pot: trim(state.pot / stakes.bb),
        call: trim(toCallAt(hand, step, heroName) / stakes.bb),
      }).toString()
    : '';

  const allIn = useAsync<AllInEV | undefined>(async () => {
    await new Promise((r) => setTimeout(r, 0));
    return allinEV(hand, heroName, stakes.bb, { rng: mulberry32(1) });
  }, [hand, heroName, stakes.bb]);
  const reviews = useAsync<DecisionReview[]>(async () => {
    await new Promise((r) => setTimeout(r, 0));
    return reviewHand(hand, heroName, stakes.bb, random ? { rng: random } : {});
  }, [hand, heroName, stakes.bb]);
  const reviewByStep = useMemo(
    () => new Map((reviews.data ?? []).map((r) => [r.step, r])),
    [reviews.data],
  );
  const revealed = (s: number): boolean =>
    !pause || s < step || (s === step && answers[s] !== undefined);
  const streetStart = (s: string): number | undefined => {
    const i = hand.actions.findIndex((a) => a.street === s);
    return i === -1 ? undefined : s === 'PRE' ? firstPlayStep(hand) : i;
  };
  const blockedAt = pause
    ? decisions.find((d) => d >= step && answers[d] === undefined)
    : undefined;
  const go = (to: number): void => {
    let target = Math.max(0, Math.min(total, to));
    if (blockedAt !== undefined && target > blockedAt) target = blockedAt;
    setStep(target);
  };
  const nextDecision = decisions.find((d) => d > step);
  const prevDecision = [...decisions].reverse().find((d) => d < step);
  const next = (): void => {
    if (!waiting) go(step + 1);
  };
  const prev = (): void => go(step - 1);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const t = e.target as HTMLElement | null;
      if (t && ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
      if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') prev();
      else if (e.key === 'Home') go(0);
      else if (e.key === 'End') go(total);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const describe = (a: Action): string => {
    const amount =
      a.type === 'fold' || a.type === 'check'
        ? ''
        : ` ${fmt(a.type === 'allin' || a.type === 'raise' || a.type === 'bet' ? (a.toAmount ?? a.amount) : a.amount)}`;
    const verb = VERB[a.type] ?? a.type;
    return `${a.player} ${verb}${a.type.startsWith('post') ? ` ${fmt(a.amount)}` : amount}`;
  };
  const shown = pause ? hand.actions.slice(0, step) : hand.actions;
  const idx = siblings.findIndex((h) => h.id === hand.id);
  const prevHand = idx > 0 ? siblings[idx - 1] : undefined;
  const nextHand = idx >= 0 ? siblings[idx + 1] : undefined;
  const decisionAction = hand.actions[step];
  const answer = answers[step];

  return (
    <>
      <h1>Replay</h1>
      <p>
        <Link to={`/sessions/${encodeURIComponent(props.sessionId)}`}>Back to session</Link>
        {prevHand && (
          <>
            {' '}
            · <Link to={`/replay/${encodeURIComponent(prevHand.id)}`}>Previous hand</Link>
          </>
        )}
        {nextHand && (
          <>
            {' '}
            · <Link to={`/replay/${encodeURIComponent(nextHand.id)}`}>Next hand</Link>
          </>
        )}
      </p>
      <TableView state={state} fmt={fmt} />
      <div className="controls">
        <button type="button" onClick={() => go(0)}>
          Start
        </button>
        <button type="button" onClick={prev} disabled={step === 0}>
          Previous
        </button>
        <span data-testid="step">
          Step {step} of {total}
        </span>
        <button type="button" onClick={next} disabled={step >= total || waiting}>
          Next
        </button>
        <button type="button" onClick={() => go(total)}>
          End
        </button>
        <input
          type="range"
          aria-label="Step"
          min={0}
          max={total}
          value={step}
          onChange={(e) => go(Number(e.target.value))}
        />
        <button type="button" onClick={() => setUnit(unit === 'bb' ? 'money' : 'bb')}>
          {unit === 'bb' ? 'Show in money' : 'Show in big blinds'}
        </button>
        {heroCards && <Link to={equityLink}>Open in equity</Link>}
        <label>
          <input type="checkbox" checked={pause} onChange={(e) => setPause(e.target.checked)} />{' '}
          Pause before my decisions
        </label>
      </div>
      <div className="controls" aria-label="Jump">
        {(['PRE', 'FLOP', 'TURN', 'RIVER'] as const).map((s) => (
          <button
            key={s}
            type="button"
            disabled={streetStart(s) === undefined}
            onClick={() => go(streetStart(s) as number)}
          >
            {{ PRE: 'Preflop', FLOP: 'Flop', TURN: 'Turn', RIVER: 'River' }[s]}
          </button>
        ))}
        <button
          type="button"
          disabled={prevDecision === undefined}
          onClick={() => go(prevDecision as number)}
        >
          Previous decision
        </button>
        <button
          type="button"
          disabled={nextDecision === undefined}
          onClick={() => go(nextDecision as number)}
        >
          Next decision
        </button>
        <span className="hint">Keys: left and right arrows step, Home and End jump.</span>
      </div>
      {reviewByStep.get(step) && decisions.includes(step) && !waiting && (
        <DecisionPanel review={reviewByStep.get(step) as DecisionReview} reveal={revealed(step)} />
      )}
      {waiting && reviewByStep.get(step) && (
        <DecisionPanel review={reviewByStep.get(step) as DecisionReview} reveal={false} />
      )}
      {waiting && decisionAction && (
        <div role="group" aria-label="Your decision" className="dialog">
          <p>{state.street} — what would you do?</p>
          {decisionOptions(hand, step, heroName).map((o) => (
            <button key={o} type="button" onClick={() => setAnswers({ ...answers, [step]: o })}>
              {OPTION_LABEL[o]}
            </button>
          ))}
        </div>
      )}
      {pause && decisionAction && answer && decisionAction.player === heroName && (
        <p role="status">
          In the game you {describe(decisionAction).replace(`${heroName} `, '')}.{' '}
          {optionKind(answer) === decisionKind(decisionAction)
            ? 'Same type of action as yours.'
            : 'You chose differently.'}
        </p>
      )}
      {allIn.data && <AllInPanel ev={allIn.data} />}
      <ol className="log" aria-label="Actions">
        {shown.map((a, i) => (
          <li
            key={i}
            aria-current={i === step - 1 ? 'step' : undefined}
            className={i >= step ? 'future' : ''}
          >
            <button type="button" onClick={() => go(i + 1)}>
              {a.street} · {describe(a)}
            </button>
            {reviewByStep.get(i) && revealed(i) && (
              <>
                {' '}
                <VerdictBadge review={reviewByStep.get(i) as DecisionReview} />
              </>
            )}
          </li>
        ))}
      </ol>
      {decisions.length > 0 && (
        <ReviewSection
          reviews={reviews.data ?? []}
          reveal={revealed}
          analysing={reviews.loading && !reviews.data}
        />
      )}
      {props.flags.length > 0 && (
        <section aria-label="Why flagged" className="notice">
          <h2>Why this hand was flagged</h2>
          <ul>
            {props.flags.map((f) => (
              <li key={f.id}>
                <strong>{f.ruleId}</strong> {f.message}{' '}
                {f.step !== undefined && (
                  <button type="button" onClick={() => go(f.step as number)}>
                    Go to the decision
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      <NotesPanel
        storage={storage}
        handId={hand.id}
        initialNote={props.note}
        initialTags={props.tags}
      />
    </>
  );
}
