export interface Price {
  /** Pot including the bet you are facing. */
  pot: number;
  toCall: number;
}

/** Share of the time you must win to break even: call / (pot + call). */
export const needEquity = ({ pot, toCall }: Price): number =>
  toCall <= 0 ? 0 : toCall / (pot + toCall);

export type PotOddsVerdict = 'free' | 'call' | 'close' | 'fold';

/** "close" means within 5 points of the price either way. */
export function potOddsVerdict(equity: number, price: Price, margin = 0.05): PotOddsVerdict {
  if (price.toCall <= 0) return 'free';
  const need = needEquity(price);
  return equity >= need + margin ? 'call' : equity >= need - margin ? 'close' : 'fold';
}
