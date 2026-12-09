import type { Action, ActionType, Street } from '../../../model/types';
import type { RawRound } from './xml';

/**
 * Turn Fortuna rounds into common-model actions.
 *
 * Fortuna amount semantics (verified against real files, see plan section 5):
 * - type 1/2 blinds, 3 call, 5 bet and 7 all-in: `sum` is the amount **added** by the action;
 * - type 23 raise: `sum` is the total the player has in on the street after raising ("raise to").
 * Round 0 holds the blinds and round 1 the first betting round; both are the PRE street.
 */

export interface ActionContext {
  /** Converts amount text to integer units (cents for cash, chips for tournaments). */
  readonly parseAmount: (text: string) => number;
  /** Player name -> starting stack, used to flag all-ins that are not type 7. */
  readonly startStacks?: ReadonlyMap<string, number>;
}

export interface ConvertedActions {
  readonly actions: Action[];
  /** Total each player added to the pot over the hand. */
  readonly invested: ReadonlyMap<string, number>;
  readonly warnings: string[];
}

const STREET_BY_ROUND: Readonly<Record<number, Street>> = {
  0: 'PRE',
  1: 'PRE',
  2: 'FLOP',
  3: 'TURN',
  4: 'RIVER',
};

const TYPE_BY_CODE: Readonly<Record<string, ActionType>> = {
  '0': 'fold',
  '1': 'postSB',
  '2': 'postBB',
  '3': 'call',
  '4': 'check',
  '5': 'bet',
  '7': 'allin',
  '23': 'raise',
};

export function convertRounds(rounds: readonly RawRound[], ctx: ActionContext): ConvertedActions {
  const actions: Action[] = [];
  const warnings: string[] = [];
  const invested = new Map<string, number>();
  // Chips each player has put in on the current street (PRE spans rounds 0 and 1).
  let streetIn = new Map<string, number>();
  let currentStreet: Street | undefined;

  for (const round of rounds) {
    const street = STREET_BY_ROUND[round.no];
    const actionsInRound = round.items.filter((i) => i.kind === 'action');
    if (street === undefined) {
      if (actionsInRound.length > 0)
        warnings.push(`Actions in unknown round ${round.no} were ignored`);
      continue;
    }
    if (street !== currentStreet) {
      streetIn = new Map();
      currentStreet = street;
    }

    for (const item of round.items) {
      if (item.kind !== 'action') continue;
      const type: ActionType = TYPE_BY_CODE[item.type] ?? 'unknown';
      if (type === 'unknown')
        warnings.push(`Unknown action type ${item.type} by a player (kept as unknown)`);

      let sum = 0;
      if (type !== 'fold' && type !== 'check') {
        try {
          sum = ctx.parseAmount(item.sum);
        } catch {
          warnings.push(`Unreadable amount ${JSON.stringify(item.sum)} in action ${item.no}`);
        }
      }

      const already = streetIn.get(item.player) ?? 0;
      let amount: number;
      if (type === 'fold' || type === 'check' || type === 'unknown') {
        amount = 0;
      } else if (type === 'raise') {
        amount = Math.max(0, sum - already);
      } else {
        amount = sum;
      }
      const toAmount = already + amount;
      streetIn.set(item.player, toAmount);
      const total = (invested.get(item.player) ?? 0) + amount;
      invested.set(item.player, total);

      const stack = ctx.startStacks?.get(item.player);
      const allIn =
        type === 'allin' || (stack !== undefined && stack > 0 && total >= stack && amount > 0);

      actions.push({
        street,
        player: item.player,
        type,
        amount,
        ...(type !== 'fold' ? { toAmount } : {}),
        allIn,
        rawType: item.type,
      });
    }
  }

  return { actions, invested, warnings };
}
