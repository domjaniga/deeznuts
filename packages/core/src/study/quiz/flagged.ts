import type { DecisionReview } from '../../analysis/review';
import type { Hand } from '../../model/types';
import { stateAt } from '../../replay/state';
import type { QuizQuestion } from './types';

const f1 = (n: number): string => (Math.round(n * 10) / 10).toString();

/**
 * Quiz cards from the decisions of one reviewed hand where the hero faced a bet: "what would you
 * do here?", cut at that decision so no later card and no villain card is shown. The right answer
 * comes from the review's price-and-equity result (call when calling is +EV, otherwise fold); a
 * close decision accepts both. Decisions with no bet to face have no single right answer and are
 * left out.
 */
export function quizFromHand(
  hand: Hand,
  heroName: string,
  reviews: readonly DecisionReview[],
): QuizQuestion[] {
  const out: QuizQuestion[] = [];
  for (const r of reviews) {
    if (r.toCallBB <= 0 || r.evBB === undefined) continue;
    const s = stateAt(hand, r.step, heroName);
    const me = s.players.find((p) => p.isHero);
    if (!me?.cards || me.cards.length !== 2) continue;
    const best = r.evBB > 0 ? 'call' : 'fold';
    out.push({
      id: `flagged:${hand.id}:${r.step}`,
      prompt: 'What would you do here?',
      hero: [...me.cards],
      board: [...s.board],
      facts: [
        `${r.street === 'PRE' ? 'Before the flop' : r.street.toLowerCase()}${me.position ? `, you are ${me.position}` : ''}`,
        `Pot: ${f1(r.potBB)} bb. To call: ${f1(r.toCallBB)} bb.`,
        ...(r.villain ? [`Against: ${r.villain}`] : []),
      ],
      input: {
        type: 'choice',
        options: [
          { id: 'fold', label: 'Fold' },
          { id: 'call', label: 'Call' },
          { id: 'raise', label: 'Raise' },
        ],
      },
      answer: best,
      ...(r.verdict === 'close' ? { accept: [best === 'call' ? 'fold' : 'call'] } : {}),
      explain: [r.headline, ...r.why, r.should],
      meta: { handId: hand.id, step: r.step },
    });
  }
  return out;
}
