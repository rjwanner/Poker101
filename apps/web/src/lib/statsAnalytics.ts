import type { StoredDecisionRecord, StoredHandRecord } from "./sessionDb";

export type TimeRange = "TODAY" | "7D" | "30D" | "ALL";

export const TIME_RANGE_OPTIONS: readonly {
  id: TimeRange;
  label: string;
  shortLabel: string;
}[] = [
  { id: "TODAY", label: "Today", shortLabel: "Today" },
  { id: "7D", label: "Last 7 Days", shortLabel: "7D" },
  { id: "30D", label: "Last 30 Days", shortLabel: "30D" },
  { id: "ALL", label: "All Time", shortLabel: "All" },
];

const MS_PER_DAY = 86_400_000;

export function getTimeRangeCutoff(range: TimeRange, nowMs = Date.now()): number {
  if (range === "ALL") return 0;
  const d = new Date(nowMs);
  if (range === "TODAY") {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  }
  if (range === "7D") {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() - 6).getTime();
  }
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - 29).getTime();
}

export function filterByTimeRange<T extends { timestamp: number }>(
  rows: readonly T[],
  range: TimeRange,
  nowMs = Date.now()
): T[] {
  const cutoff = getTimeRangeCutoff(range, nowMs);
  if (cutoff === 0) return rows.slice();
  return rows.filter((r) => r.timestamp >= cutoff);
}

export interface TrendBucket {
  key: string;
  label: string;
  decisions: number;
  accuracyPct: number;
  avgEvLossBb: number;
  totalEvLossBb: number;
  errors: number;
}

export interface TrendSummary {
  mode: "BLOCKS" | "HOURS" | "DAYS" | "WEEKS";
  buckets: TrendBucket[];
  accuracyDeltaPct: number | null;
  evLossDeltaBb: number | null;
}

function localDayKey(ts: number): string {
  const d = new Date(ts);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function localMondayKey(ts: number): string {
  const d = new Date(ts);
  const dow = d.getDay();
  const diff = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diff);
  return localDayKey(monday.getTime());
}

function formatMonthDay(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function formatHourLabel(hour: number): string {
  if (hour === 0) return "12a";
  if (hour < 12) return `${hour}a`;
  if (hour === 12) return "12p";
  return `${hour - 12}p`;
}

function buildBucket(
  key: string,
  label: string,
  rows: readonly StoredDecisionRecord[]
): TrendBucket {
  let goodOrBest = 0;
  let errors = 0;
  let totalEvLossBb = 0;
  for (const r of rows) {
    if (r.grade === "BEST" || r.grade === "GOOD") goodOrBest++;
    if (r.grade === "MISTAKE" || r.grade === "BLUNDER") errors++;
    totalEvLossBb += r.evLossBb;
  }
  const n = rows.length;
  return {
    key,
    label,
    decisions: n,
    accuracyPct: n === 0 ? 0 : (goodOrBest / n) * 100,
    avgEvLossBb: n === 0 ? 0 : totalEvLossBb / n,
    totalEvLossBb,
    errors,
  };
}

export function buildTrendSummary(
  decisions: readonly StoredDecisionRecord[],
  _range: TimeRange
): TrendSummary {
  if (decisions.length === 0) {
    return {
      mode: "DAYS",
      buckets: [],
      accuracyDeltaPct: null,
      evLossDeltaBb: null,
    };
  }

  const sorted = decisions
    .slice()
    .sort((a, b) => a.timestamp - b.timestamp || a.handNumber - b.handNumber);

  const dayKeys = new Set<string>();
  for (const d of sorted) {
    dayKeys.add(localDayKey(d.timestamp));
  }

  const spanDays =
    (sorted[sorted.length - 1].timestamp - sorted[0].timestamp) / MS_PER_DAY;

  let mode: TrendSummary["mode"];
  let buckets: TrendBucket[];

  if (spanDays > 45) {
    mode = "WEEKS";
    const map = new Map<string, { ts: number; rows: StoredDecisionRecord[] }>();
    for (const d of sorted) {
      const key = localMondayKey(d.timestamp);
      const existing = map.get(key);
      if (existing) {
        existing.rows.push(d);
      } else {
        const dt = new Date(d.timestamp);
        const dow = dt.getDay();
        const diff = dow === 0 ? -6 : 1 - dow;
        const mon = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + diff);
        map.set(key, { ts: mon.getTime(), rows: [d] });
      }
    }
    buckets = Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, g]) => buildBucket(key, formatMonthDay(g.ts), g.rows));
  } else if (dayKeys.size >= 2) {
    mode = "DAYS";
    const map = new Map<string, { ts: number; rows: StoredDecisionRecord[] }>();
    for (const d of sorted) {
      const key = localDayKey(d.timestamp);
      const existing = map.get(key);
      if (existing) {
        existing.rows.push(d);
      } else {
        map.set(key, { ts: d.timestamp, rows: [d] });
      }
    }
    buckets = Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, g]) => buildBucket(key, formatMonthDay(g.ts), g.rows));
  } else {
    const hourKeys = new Set<number>();
    for (const d of sorted) {
      hourKeys.add(new Date(d.timestamp).getHours());
    }
    if (hourKeys.size >= 3) {
      mode = "HOURS";
      const map = new Map<number, StoredDecisionRecord[]>();
      for (const d of sorted) {
        const h = new Date(d.timestamp).getHours();
        const existing = map.get(h);
        if (existing) existing.push(d);
        else map.set(h, [d]);
      }
      buckets = Array.from(map.entries())
        .sort(([a], [b]) => a - b)
        .map(([h, rows]) => buildBucket(`h-${h}`, formatHourLabel(h), rows));
    } else {
      mode = "BLOCKS";
      const n = sorted.length;
      if (n < 4) {
        buckets = [buildBucket("b-0", `#1–${n}`, sorted)];
      } else {
        const bucketCount = Math.min(8, Math.max(2, Math.ceil(n / 5)));
        const chunkSize = Math.ceil(n / bucketCount);
        buckets = [];
        for (let i = 0; i < n; i += chunkSize) {
          const slice = sorted.slice(i, i + chunkSize);
          const startNum = i + 1;
          const endNum = i + slice.length;
          buckets.push(
            buildBucket(`b-${i}`, `#${startNum}–${endNum}`, slice)
          );
        }
      }
    }
  }

  let accuracyDeltaPct: number | null = null;
  let evLossDeltaBb: number | null = null;

  if (buckets.length >= 2) {
    const mid = Math.floor(buckets.length / 2);
    const early = buckets.slice(0, mid);
    const recent = buckets.slice(mid);

    const earlyDecs = early.reduce((s, b) => s + b.decisions, 0);
    const recentDecs = recent.reduce((s, b) => s + b.decisions, 0);

    if (earlyDecs > 0 && recentDecs > 0) {
      const earlyAcc =
        early.reduce((s, b) => s + b.accuracyPct * b.decisions, 0) / earlyDecs;
      const recentAcc =
        recent.reduce((s, b) => s + b.accuracyPct * b.decisions, 0) / recentDecs;
      const earlyLoss =
        early.reduce((s, b) => s + b.totalEvLossBb, 0) / earlyDecs;
      const recentLoss =
        recent.reduce((s, b) => s + b.totalEvLossBb, 0) / recentDecs;

      accuracyDeltaPct = recentAcc - earlyAcc;
      evLossDeltaBb = recentLoss - earlyLoss;
    }
  }

  return {
    mode,
    buckets,
    accuracyDeltaPct,
    evLossDeltaBb,
  };
}

export const POSITION_ORDER = [
  "UTG",
  "UTG+1",
  "UTG+2",
  "LJ",
  "HJ",
  "CO",
  "BTN",
  "SB",
  "BB",
] as const;

export interface PositionStatRow {
  position: string;
  hands: number;
  netBb: number;
  decisions: number;
  accuracyPct: number;
  errors: number;
  avgEvLossBb: number;
  totalEvLossBb: number;
}

export function buildPositionBreakdown(
  hands: readonly StoredHandRecord[],
  decisions: readonly StoredDecisionRecord[]
): PositionStatRow[] {
  const map = new Map<
    string,
    {
      hands: number;
      netBb: number;
      decisions: number;
      goodOrBest: number;
      errors: number;
      totalEvLossBb: number;
    }
  >();

  const ensure = (pos: string) => {
    let entry = map.get(pos);
    if (!entry) {
      entry = {
        hands: 0,
        netBb: 0,
        decisions: 0,
        goodOrBest: 0,
        errors: 0,
        totalEvLossBb: 0,
      };
      map.set(pos, entry);
    }
    return entry;
  };

  for (const h of hands) {
    if (h.position && h.position !== "-") {
      const entry = ensure(h.position);
      entry.hands++;
      entry.netBb += h.netBb;
    }
  }

  for (const d of decisions) {
    if (d.position && d.position !== "-") {
      const entry = ensure(d.position);
      entry.decisions++;
      if (d.grade === "BEST" || d.grade === "GOOD") entry.goodOrBest++;
      if (d.grade === "MISTAKE" || d.grade === "BLUNDER") entry.errors++;
      entry.totalEvLossBb += d.evLossBb;
    }
  }

  const orderIndex = new Map<string, number>(
    POSITION_ORDER.map((p, idx) => [p, idx])
  );

  return Array.from(map.entries())
    .map(([position, s]): PositionStatRow => ({
      position,
      hands: s.hands,
      netBb: s.netBb,
      decisions: s.decisions,
      accuracyPct: s.decisions > 0 ? (s.goodOrBest / s.decisions) * 100 : 0,
      errors: s.errors,
      avgEvLossBb: s.decisions > 0 ? s.totalEvLossBb / s.decisions : 0,
      totalEvLossBb: s.totalEvLossBb,
    }))
    .sort((a, b) => {
      const ai = orderIndex.get(a.position) ?? 999;
      const bi = orderIndex.get(b.position) ?? 999;
      if (ai !== bi) return ai - bi;
      return a.position.localeCompare(b.position);
    });
}
