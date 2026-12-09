import { chartFromRange, type Chart } from './charts';

/**
 * Raise-first-in ranges, simplified for NL4 and taken from docs/plan/STUDY_GUIDE.md.
 * Everything not listed is a fold; open-limping is never part of the plan.
 */
export const RFI_POSITIONS = ['UTG', 'HJ', 'CO', 'BTN', 'SB'] as const;
export type RfiPosition = (typeof RFI_POSITIONS)[number];

const EARLY = '22+, A2s+, KTs+, QTs+, JTs, T9s, 98s, AJo+, KQo';
const CO = `${EARLY}, K9s, Q9s, J9s, 87s, 76s, ATo, KJo, QJo`;
const BTN = '22+, A2s+, K2s+, Q9s+, J9s+, T9s, 98s, 87s, 76s, 65s, 54s, A8o+, KTo+, QTo+, JTo';

const RANGES: Record<RfiPosition, string> = { UTG: EARLY, HJ: EARLY, CO, BTN, SB: CO };

export const RFI_CHARTS: Chart[] = RFI_POSITIONS.map((position) =>
  chartFromRange(
    { id: `rfi:${position}`, title: `Raise first in from ${position}`, spot: 'rfi', position },
    RANGES[position],
  ),
);

export function chartFor(position: RfiPosition): Chart {
  return RFI_CHARTS.find((c) => c.position === position) as Chart;
}
