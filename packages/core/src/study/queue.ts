export interface QueueFlag {
  ruleId: string;
  severity: number;
  bbAtRisk: number;
  message: string;
  street?: string | undefined;
  step?: number | undefined;
}

export interface QueueInput {
  hand: { id: string; start: string };
  session: {
    id: string;
    start: string;
    table: string;
    site: string;
    stakesLabel: string;
    type: string;
  };
  flags: QueueFlag[];
}

export interface QueueFilter {
  sessionIds?: string[];
  /** Dates as "YYYY-MM-DD", inclusive. */
  from?: string;
  to?: string;
  site?: string;
  stakesLabel?: string;
  table?: string;
  type?: string;
  limit?: number;
}

export interface QueueEntry {
  handId: string;
  sessionId: string;
  start: string;
  /** Worst flag: bb at risk times severity. */
  score: number;
  flags: QueueFlag[];
}

/** The hands worth studying, worst first. Newest first among equal scores. */
export function buildQueue(inputs: readonly QueueInput[], filter: QueueFilter = {}): QueueEntry[] {
  const out: QueueEntry[] = [];
  for (const { hand, session, flags } of inputs) {
    if (flags.length === 0) continue;
    if (filter.sessionIds && !filter.sessionIds.includes(session.id)) continue;
    const day = hand.start.slice(0, 10);
    if (filter.from && day < filter.from) continue;
    if (filter.to && day > filter.to) continue;
    if (filter.site && session.site !== filter.site) continue;
    if (filter.stakesLabel && session.stakesLabel !== filter.stakesLabel) continue;
    if (filter.table && session.table !== filter.table) continue;
    if (filter.type && session.type !== filter.type) continue;
    const score = Math.max(...flags.map((f) => f.bbAtRisk * f.severity));
    out.push({
      handId: hand.id,
      sessionId: session.id,
      start: hand.start,
      score,
      flags: [...flags].sort((a, b) => b.bbAtRisk * b.severity - a.bbAtRisk * a.severity),
    });
  }
  out.sort((a, b) => b.score - a.score || b.start.localeCompare(a.start));
  return filter.limit === undefined ? out : out.slice(0, filter.limit);
}
