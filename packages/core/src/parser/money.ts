/**
 * Money helpers. Cash amounts are integer cents (never floats), so sums never drift.
 * Tournament amounts are chips and use the same integer type.
 */

/**
 * Parse text like "€0.25", "$1.5", "-€0.50" or the mis-decoded "\u00e2\u201a\u00ac0.25" into integer cents.
 * Everything except digits, the dot and a leading minus is ignored, which also makes it immune to
 * the euro sign arriving as `\u00e2\u201a\u00ac` when a UTF-8 file is read as Latin-1.
 */
export function parseMoney(text: string): number {
  const negative = /^\s*-/.test(text) || /^\s*[^\d.\s-]*-/.test(text);
  const cleaned = text.replace(/[^\d.]/g, '');
  const m = /^(\d*)(?:\.(\d*))?$/.exec(cleaned);
  if (!m || (m[1] === '' && (m[2] ?? '') === '')) {
    throw new Error(`Invalid money text: ${JSON.stringify(text)}`);
  }
  const whole = m[1] === '' ? 0 : Number.parseInt(m[1] as string, 10);
  const fraction = (m[2] ?? '').padEnd(3, '0');
  const cents = Number.parseInt(fraction.slice(0, 2), 10);
  const roundUp = Number.parseInt(fraction.charAt(2), 10) >= 5 ? 1 : 0;
  const total = whole * 100 + cents + roundUp;
  return negative ? -total : total;
}

/** Format integer cents as e.g. "€0.25" or "-€0.50". */
export function formatMoney(cents: number, symbol = '€'): string {
  const abs = Math.abs(cents);
  const text = `${symbol}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
  return cents < 0 ? `-${text}` : text;
}

/** Convert an amount to big blinds using that stake's big blind (same unit as the amount). */
export function toBB(amount: number, bigBlind: number): number {
  if (!(bigBlind > 0)) throw new Error(`Big blind must be positive, got ${bigBlind}`);
  return amount / bigBlind;
}

/**
 * Parse a tournament chip amount such as "1500" or "10,000" into whole chips.
 * Chips are never scaled by 100 (unlike cash amounts, which are cents).
 */
export function parseChips(text: string): number {
  const cleaned = text.replace(/[^\d.]/g, '');
  if (cleaned === '' || cleaned === '.' || !/^\d*\.?\d*$/.test(cleaned)) {
    throw new Error(`Invalid chips text: ${JSON.stringify(text)}`);
  }
  return Math.round(Number(cleaned));
}
