import { cardToString } from '../engine/cards';
import { heroPlayed } from '../model/hero';
import type { Action, Hand, Player, Session, Street } from '../model/types';
import { toBB } from '../parser/money';
import { POSITION_TABLE } from '../parser/positions';

/**
 * Plain-text hand log in the format of the earlier PowerShell hand logs, so the TypeScript parser
 * can be diffed hand by hand against it (test P16) and the same lines can feed the replayer.
 */

const STREETS: readonly Street[] = ['PRE', 'FLOP', 'TURN', 'RIVER'];
const BOARD_CARDS: Record<Street, number> = { PRE: 0, FLOP: 3, TURN: 4, RIVER: 5 };

function symbol(session: Session): string {
  if (session.stakes.unit === 'chips') return '';
  return session.stakes.currency === 'USD' ? '$' : '€';
}

/** Whole amounts without decimals (€4), others with two (€0.30), like the original logs. */
const fixed2 = (units: number): string =>
  units % 100 === 0 ? String(units / 100) : (units / 100).toFixed(2);

function signed(n: number, decimals: number): string {
  const text = Math.abs(n).toFixed(decimals);
  return `${n < 0 && Number(text) !== 0 ? '-' : '+'}${text}`;
}

export function formatSessionHeader(session: Session): string {
  return `################ TABLE ${session.table}  start ${session.start}`;
}

/** Lines for one hand, or an empty list when the hero was not dealt in. */
export function formatHandText(hand: Hand, heroName: string, session: Session): string[] {
  if (!heroPlayed(hand, heroName)) return [];
  const hero = hand.players.find((p) => p.name === heroName) as Player;
  const chips = session.stakes.unit === 'chips';
  const sym = symbol(session);
  const money = (units: number): string => (chips ? `${units}` : `${sym}${fixed2(units)}`);
  const stackMoney = (units: number): string => (chips ? `${units}` : `${sym}${units / 100}`);
  // Heads-up the button is also the small blind; the original logs call that seat SB.
  const headsUp = hand.players.length === 2;
  const seatName = (p: Player | undefined): string | undefined =>
    headsUp && p?.position === 'BTN' ? 'SB' : p?.position;
  const label = (p: Player | undefined, name: string): string =>
    name === heroName ? 'HERO' : (seatName(p) ?? name);
  const byName = new Map(hand.players.map((p) => [p.name, p]));

  const net = hand.heroNet ?? 0;
  const netText = chips
    ? `${signed(net, 0)} chips`
    : `${signed(net / 100, 2)} ${session.stakes.currency ?? 'EUR'}`;
  const bbText = signed(toBB(net, hand.bigBlind ?? session.stakes.bb), 1);
  const rawId = hand.id.slice(hand.id.indexOf(':') + 1);
  const cards = (hero.cards ?? []).map(cardToString).join(' ');
  const lines = [
    `=== Hand ${rawId}  ${hand.start}   Hero: ${cards} in ${seatName(hero) ?? '?'}   NET: ${netText} (${bbText} bb)`,
  ];

  // Stacks in blind order: SB, BB, then the rest in table order.
  const table = POSITION_TABLE[hand.players.length] ?? [];
  const order = ['SB', 'BB', ...table.filter((n) => n !== 'SB' && n !== 'BB')];
  const stacks = [...hand.players]
    .filter((p) => p.position !== undefined)
    .sort((a, b) => order.indexOf(seatName(a) as string) - order.indexOf(seatName(b) as string))
    .map((p) => `${seatName(p)}=${p.name} ${stackMoney(p.startStack)}`);
  lines.push(`   Stacks: ${stacks.join(' | ')}`);

  const verb = (a: Action): string => {
    switch (a.type) {
      case 'fold':
        return 'folds';
      case 'check':
        return 'checks';
      case 'call':
        return `calls ${money(a.amount)}`;
      case 'bet':
        return `bets ${money(a.amount)}`;
      case 'raise':
        return `raises to ${money(a.toAmount ?? a.amount)}`;
      case 'allin':
        return `ALL-IN (adds) ${money(a.amount)}`;
      default:
        return 'acts';
    }
  };
  for (const street of STREETS) {
    const acts = hand.actions.filter(
      (a) =>
        a.street === street && a.type !== 'postSB' && a.type !== 'postBB' && a.type !== 'postAnte',
    );
    if (acts.length === 0) continue;
    const board = hand.board.slice(0, BOARD_CARDS[street]).map(cardToString);
    const head = street === 'PRE' ? 'PRE' : `${street} [${board.join(' ')}]`;
    lines.push(
      `   ${head}: ${acts.map((a) => `${label(byName.get(a.player), a.player)} ${verb(a)}`).join(', ')}`,
    );
  }

  const shown = hand.players
    .filter((p) => p.name !== heroName && (p.cards !== undefined || p.knownCards !== undefined))
    .map((p) => {
      const slots = p.cards ?? p.knownCards ?? [];
      return `${seatName(p) ?? p.name} ${slots.map((c) => (c ? cardToString(c) : '??')).join(' ')}`;
    });
  if (shown.length > 0) lines.push(`   Shown: ${shown.join('; ')}`);

  const winners = hand.players
    .filter((p) => p.win > 0)
    .map((p) => `${seatName(p) ?? p.name}${p.name === heroName ? '(HERO)' : ''} ${money(p.win)}`);
  lines.push(
    `   Board: ${hand.board.map(cardToString).join(' ')}   Winners: ${winners.join(', ')}`,
  );
  return lines;
}
