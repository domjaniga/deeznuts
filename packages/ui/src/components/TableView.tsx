import type { ReplayState } from '@felt/core';
import { CardView } from './Card';

export function TableView({ state, fmt }: { state: ReplayState; fmt: (units: number) => string }) {
  const n = state.players.length;
  const heroIndex = Math.max(
    0,
    state.players.findIndex((p) => p.isHero),
  );
  return (
    <div className="table" data-testid="table">
      <div className="felt">
        <div className="board" aria-label="Board">
          {state.board.map((c, i) => (
            <CardView key={i} card={c} />
          ))}
        </div>
        <div data-testid="pot" data-pot={state.pot} className="pot">
          Pot {fmt(state.pot)}
        </div>
      </div>
      {state.players.map((p, i) => {
        const angle = (((i - heroIndex + n) % n) / n) * 2 * Math.PI;
        const left = 50 - 44 * Math.sin(angle);
        const top = 50 + 40 * Math.cos(angle);
        const holes = p.cards ?? p.knownCards;
        return (
          <div
            key={p.name}
            data-testid={`seat-${p.name}`}
            data-stack={p.stack}
            className={`seat${p.folded ? ' folded' : ''}${state.toAct === p.name ? ' acting' : ''}`}
            style={{ left: `${left}%`, top: `${top}%` }}
          >
            <div className="seat-name">
              {p.name}
              {p.position ? ` (${p.position})` : ''}
            </div>
            <div className="seat-cards">
              {holes
                ? holes.map((c, k) => <CardView key={k} card={c} />)
                : p.folded
                  ? null
                  : [0, 1].map((k) => <CardView key={k} />)}
            </div>
            <div className="seat-stack">{p.allIn && p.stack === 0 ? 'All in' : fmt(p.stack)}</div>
            {p.bet > 0 && <div className="seat-bet">Bet {fmt(p.bet)}</div>}
          </div>
        );
      })}
    </div>
  );
}
