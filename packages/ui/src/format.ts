import { formatMoney, type Stakes } from '@felt/core';

export type Unit = 'bb' | 'money';

const symbolOf = (stakes: Stakes): string =>
  stakes.currency === 'USD' ? '$' : stakes.currency === 'GBP' ? '£' : '€';

export const signed = (n: number, decimals: number): string => {
  const text = Math.abs(n).toFixed(decimals);
  return `${n < 0 && Number(text) !== 0 ? '-' : '+'}${text}`;
};

export function stakesLabel(stakes: Stakes): string {
  if (stakes.unit === 'chips') return `${stakes.sb}/${stakes.bb}`;
  const s = symbolOf(stakes);
  return `${formatMoney(stakes.sb, s)}/${formatMoney(stakes.bb, s)}`;
}

/** An amount (stack, bet, pot) as big blinds or money, without a sign. */
export function formatAmount(units: number, stakes: Stakes, unit: Unit): string {
  if (unit === 'bb') return `${(units / stakes.bb).toFixed(1)} bb`;
  if (stakes.unit === 'chips') return String(units);
  return formatMoney(units, symbolOf(stakes));
}

/** A result as big blinds or money, always with its sign. */
export function formatResult(units: number, bb: number, stakes: Stakes, unit: Unit): string {
  if (unit === 'bb') return `${signed(bb, 1)} bb`;
  if (stakes.unit === 'chips') return `${signed(units, 0)} chips`;
  const sign = units < 0 ? '-' : '+';
  return `${sign}${formatMoney(Math.abs(units), symbolOf(stakes))}`;
}

export function formatDuration(seconds: number | undefined): string {
  if (seconds === undefined) return '-';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}
