"use client";

import {
  GRADE_META,
  SessionTracker,
  STREET_INFO,
  type DecisionGrade,
  type Street,
} from "@holdem/poker-engine";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DevResetControl } from "../DevResetControl";
import {
  clearSessionData,
  exportBackupJson,
  exportDecisionsCsv,
  importBackupJson,
  loadAllDecisions,
  loadAllHands,
  loadSavedRanges,
  triggerFileDownload,
  type StoredDecisionRecord,
  type StoredHandRecord,
} from "@/lib/sessionDb";
import {
  buildPositionBreakdown,
  buildTrendSummary,
  filterByTimeRange,
  TIME_RANGE_OPTIONS,
  type TimeRange,
} from "@/lib/statsAnalytics";
import { gradeBadgeStyle } from "../play/AdvisorPanel";
import { AccuracyTrendChart } from "./AccuracyTrendChart";
import { EvLineChart } from "./EvLineChart";

type GradeFilter = "ALL" | "ERRORS" | "INACC_PLUS" | "GOOD_BEST";

const GRADE_ORDER: readonly DecisionGrade[] = [
  "BEST",
  "GOOD",
  "INACCURACY",
  "MISTAKE",
  "BLUNDER",
];

const GRADE_BAR_COLOR: Record<DecisionGrade, string> = {
  BEST: "#2eb872",
  GOOD: "#74c67c",
  INACCURACY: "#eab83e",
  MISTAKE: "#eb8634",
  BLUNDER: "#dc4e4e",
};

function hudNoteBadgeClass(note: string): string {
  if (note === "Healthy" || note === "Balanced" || note === "Solid" || note === "OK") {
    return "border-[var(--green)]/40 bg-[var(--green)]/15 text-[#86efac]";
  }
  if (note === "Very tight" || note === "Gap wide (passive)" || note === "Passive" || note === "Over-folding") {
    return "border-[var(--gold)]/45 bg-[var(--gold)]/15 text-[#fde68a]";
  }
  if (note === "Too loose") {
    return "border-[var(--red)]/45 bg-[var(--red)]/15 text-[#fca5a5]";
  }
  return "border-[var(--border)] bg-[var(--panel-alt)] text-[var(--text-muted)]";
}

const STREETS: readonly Street[] = ["PREFLOP", "FLOP", "TURN", "RIVER"];

const TREND_MODE_LABEL = {
  BLOCKS: "By block",
  HOURS: "Hourly",
  DAYS: "Daily",
  WEEKS: "Weekly",
} as const;

export function StatsDashboard() {
  const [hands, setHands] = useState<StoredHandRecord[]>([]);
  const [decisions, setDecisions] = useState<StoredDecisionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState<TimeRange>("ALL");
  const [trendMetric, setTrendMetric] = useState<"accuracy" | "evLoss">("accuracy");
  const [positionFilter, setPositionFilter] = useState<string | null>(null);
  const [gradeFilter, setGradeFilter] = useState<GradeFilter>("ALL");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(50);
  const [confirmReset, setConfirmReset] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    const [h, d] = await Promise.all([loadAllHands(), loadAllDecisions()]);
    setHands(h);
    setDecisions(d);
    setLoading(false);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const scopedHands = useMemo(
    () => filterByTimeRange(hands, timeRange),
    [hands, timeRange]
  );

  const scopedDecisions = useMemo(
    () => filterByTimeRange(decisions, timeRange),
    [decisions, timeRange]
  );

  const trendSummary = useMemo(
    () => buildTrendSummary(scopedDecisions, timeRange),
    [scopedDecisions, timeRange]
  );

  const positionRows = useMemo(
    () => buildPositionBreakdown(scopedHands, scopedDecisions),
    [scopedHands, scopedDecisions]
  );

  const topLeakPosition = useMemo(() => {
    let bestPos: string | null = null;
    let maxLoss = 0;
    for (const r of positionRows) {
      if (r.decisions > 0 && r.totalEvLossBb > maxLoss) {
        maxLoss = r.totalEvLossBb;
        bestPos = r.position;
      }
    }
    return bestPos;
  }, [positionRows]);

  const tracker = useMemo(() => {
    const tr = new SessionTracker();
    for (const h of scopedHands) {
      tr.recordHand(h.netBb, h.evNetBb);
    }
    for (const d of scopedDecisions) {
      tr.recordDecision(d);
    }
    return tr;
  }, [scopedHands, scopedDecisions]);

  const hudRows = useMemo(() => {
    const n = scopedHands.length;
    let vpipHands = 0;
    let pfrHands = 0;
    let sawFlop = 0;
    let wtsdCount = 0;
    let facedBet = 0;
    let foldedBet = 0;
    let aggActions = 0;
    let calls = 0;

    for (const h of scopedHands) {
      if (h.vpip) vpipHands++;
      if (h.pfr) pfrHands++;
      if (h.sawFlop) sawFlop++;
      if (h.wentToShowdown) wtsdCount++;
      facedBet += h.facedPostflopBet;
      foldedBet += h.foldedToPostflopBet;
      aggActions += h.postflopBetsRaises;
      calls += h.postflopCalls;
    }

    const vpip = n === 0 ? 0 : (vpipHands / n) * 100;
    const pfr = n === 0 ? 0 : (pfrHands / n) * 100;
    const postflopTotal = aggActions + calls;
    const afVal = calls === 0 ? aggActions : aggActions / calls;
    const afHero =
      postflopTotal === 0
        ? "—"
        : calls === 0
          ? "∞"
          : afVal.toFixed(2);
    const afNote =
      postflopTotal === 0
        ? "-"
        : calls === 0
          ? "Very aggressive"
          : afVal < 1.5
            ? "Passive"
            : afVal > 4.0
              ? "Very aggressive"
              : "Solid";
    const ftb = facedBet === 0 ? 0 : (foldedBet / facedBet) * 100;
    const wtsd = sawFlop === 0 ? 0 : (wtsdCount / sawFlop) * 100;

    return [
      {
        stat: "VPIP",
        hero: `${vpip.toFixed(1)}%`,
        baseline: "20–28%",
        note: n === 0 ? "-" : vpip < 16 ? "Very tight" : vpip > 34 ? "Too loose" : "Healthy",
      },
      {
        stat: "PFR",
        hero: `${pfr.toFixed(1)}%`,
        baseline: "16–24%",
        note:
          n === 0
            ? "-"
            : pfr < vpip * 0.55 && vpip > 10
              ? "Gap wide (passive)"
              : "Balanced",
      },
      {
        stat: "Agg Factor",
        hero: afHero,
        baseline: "2.0–3.5",
        note: afNote,
      },
      {
        stat: "Fold to Bet",
        hero: `${ftb.toFixed(1)}%`,
        baseline: "35–50%",
        note: facedBet === 0 ? "-" : ftb > 58 ? "Over-folding" : "OK",
      },
      {
        stat: "WTSD",
        hero: `${wtsd.toFixed(1)}%`,
        baseline: "24–32%",
        note: sawFlop === 0 ? "-" : "Showdown %",
      },
    ];
  }, [scopedHands]);

  const streetBreakdown = tracker.streetBreakdown();
  const gradeCounts = tracker.gradeCounts();
  const net = tracker.totalNetBb();
  const ev = tracker.totalEvBb();
  const luck = net - ev;
  const bb100 = tracker.bbPer100();

  const filteredDecisions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedDecisions
      .slice()
      .reverse()
      .filter((d) => {
        if (positionFilter && d.position !== positionFilter) {
          return false;
        }
        if (gradeFilter === "ERRORS" && d.grade !== "MISTAKE" && d.grade !== "BLUNDER") {
          return false;
        }
        if (
          gradeFilter === "INACC_PLUS" &&
          (d.grade === "BEST" || d.grade === "GOOD")
        ) {
          return false;
        }
        if (
          gradeFilter === "GOOD_BEST" &&
          d.grade !== "BEST" &&
          d.grade !== "GOOD"
        ) {
          return false;
        }
        if (!q) return true;
        return (
          d.holeText.toLowerCase().includes(q) ||
          d.boardText.toLowerCase().includes(q) ||
          d.position.toLowerCase().includes(q) ||
          d.chosenLabel.toLowerCase().includes(q) ||
          d.bestLabel.toLowerCase().includes(q) ||
          STREET_INFO[d.street].label.toLowerCase().includes(q)
        );
      });
  }, [scopedDecisions, positionFilter, gradeFilter, search]);

  useEffect(() => {
    setVisibleCount(50);
  }, [timeRange, positionFilter, gradeFilter, search]);

  const visibleDecisions = useMemo(
    () => filteredDecisions.slice(0, visibleCount),
    [filteredDecisions, visibleCount]
  );

  const selectedDecision = selectedId
    ? filteredDecisions.find((d) => d.id === selectedId) ?? null
    : null;

  const handleExportCsv = () => {
    const csv = exportDecisionsCsv(decisions);
    triggerFileDownload("holdem_decisions.csv", csv, "text/csv;charset=utf-8");
    setNotice(`Exported ${decisions.length} decisions to holdem_decisions.csv.`);
  };

  const handleExportJson = async () => {
    const ranges = await loadSavedRanges();
    const json = exportBackupJson(hands, decisions, ranges);
    triggerFileDownload(
      "holdem_session_backup.json",
      json,
      "application/json;charset=utf-8"
    );
    setNotice(
      `Exported ${hands.length} hands, ${decisions.length} decisions, and ${ranges.length} ranges to JSON.`
    );
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = await importBackupJson(text);
      await reload();
      setNotice(`Imported ${res.hands} hands and ${res.decisions} decisions.`);
    } catch (err) {
      setNotice(
        `Import failed: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      e.target.value = "";
    }
  };

  const handleReset = async () => {
    await clearSessionData();
    setSelectedId(null);
    setConfirmReset(false);
    await reload();
    setNotice("Session stats and decision history cleared.");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Session Stats Dashboard
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Local-first history stored in your browser (IndexedDB) — no login required.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void reload()}
            className="rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)]"
          >
            Refresh
          </button>
          <Link
            href="/play"
            className="rounded-lg bg-[var(--green)] px-3.5 py-1.5 text-xs font-bold text-[#0c1a12] hover:bg-[#38c97f]"
          >
            Play &amp; Train →
          </Link>
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between rounded-lg border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-3.5 py-2 text-xs text-[var(--text)]">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[var(--text-muted)] hover:text-white"
          >
            ✕
          </button>
        </div>
      )}

      {/* Time-range filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--panel)] px-3.5 py-2.5">
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-[var(--bg)] p-1"
          role="group"
          aria-label="Stats time range"
        >
          {TIME_RANGE_OPTIONS.map((opt) => {
            const active = timeRange === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setTimeRange(opt.id);
                  setSelectedId(null);
                }}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-[var(--accent)] text-white shadow-xs"
                    : "text-[var(--text-muted)] hover:text-white"
                }`}
              >
                <span className="sm:hidden">{opt.shortLabel}</span>
                <span className="hidden sm:inline">{opt.label}</span>
              </button>
            );
          })}
        </div>
        <div className="text-xs font-mono text-[var(--text-muted)] tabular-nums">
          {loading
            ? "Loading..."
            : `${scopedHands.length} ${scopedHands.length === 1 ? "hand" : "hands"} · ${scopedDecisions.length} ${scopedDecisions.length === 1 ? "decision" : "decisions"}`}
        </div>
      </div>

      {/* Range has no records while all-time history exists */}
      {!loading &&
        hands.length > 0 &&
        scopedHands.length === 0 &&
        scopedDecisions.length === 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--panel-alt)] px-4 py-3 text-xs">
            <span className="text-[var(--text-muted)]">
              No hands or decisions recorded in{" "}
              <strong className="text-white">
                {TIME_RANGE_OPTIONS.find((o) => o.id === timeRange)?.label}
              </strong>
              .
            </span>
            <button
              type="button"
              onClick={() => setTimeRange("ALL")}
              className="rounded-md border border-[var(--accent)]/60 bg-[var(--accent)]/15 px-3 py-1 font-semibold text-[var(--accent)] hover:bg-[var(--accent)]/25"
            >
              Show All Time
            </button>
          </div>
        )}

      {/* Empty-state CTA banner when no hands have been recorded yet */}
      {!loading && hands.length === 0 && (
        <div className="card-surface flex flex-wrap items-center justify-between gap-4 rounded-xl border-l-4 border-l-[var(--green)] px-5 py-4">
          <div>
            <div className="text-sm font-bold text-white">
              Ready to track your game?
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Play hands at the simulator table with the Advisor enabled to populate your Net BB vs All-In EV chart, HUD baseline, and decision grades.
            </p>
          </div>
          <Link
            href="/play"
            className="shrink-0 rounded-lg bg-[var(--green)] px-4 py-2 text-xs font-bold text-[#0c1a12] shadow-sm transition-colors hover:bg-[#38c97f]"
          >
            Deal Your First Hand →
          </Link>
        </div>
      )}

      {/* Top 7 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        {[
          {
            label: "Hands",
            value: String(tracker.hands()),
            cls: "text-white",
            accent: "border-t-slate-400/60",
          },
          {
            label: "Net Result",
            value: `${net >= 0 ? "+" : ""}${net.toFixed(1)} BB`,
            cls: net >= 0 ? "text-[var(--green)]" : "text-[var(--red)]",
            accent: net >= 0 ? "border-t-[var(--green)]" : "border-t-[var(--red)]",
          },
          {
            label: "bb / 100",
            value: `${bb100 >= 0 ? "+" : ""}${bb100.toFixed(1)}`,
            cls: bb100 >= 0 ? "text-[var(--green)]" : "text-[var(--red)]",
            accent: bb100 >= 0 ? "border-t-[var(--green)]" : "border-t-[var(--red)]",
          },
          {
            label: "All-In EV",
            value: `${ev >= 0 ? "+" : ""}${ev.toFixed(1)} BB`,
            cls: ev >= 0 ? "text-[var(--gold)]" : "text-[var(--red)]",
            accent: ev >= 0 ? "border-t-[var(--gold)]" : "border-t-[var(--red)]",
          },
          {
            label: "Luck (Net−EV)",
            value: `${luck >= 0 ? "+" : ""}${luck.toFixed(1)} BB`,
            cls: luck >= 0 ? "text-[var(--green)]" : "text-[var(--orange)]",
            accent: luck >= 0 ? "border-t-[var(--green)]" : "border-t-[var(--orange)]",
          },
          {
            label: "Total EV Lost",
            value: `${tracker.totalEvLostBb().toFixed(2)} BB`,
            cls: "text-white",
            accent: "border-t-[var(--orange)]",
          },
          {
            label: "Accuracy",
            value:
              scopedDecisions.length > 0
                ? `${tracker.accuracyPct().toFixed(1)}%`
                : "—",
            cls: "text-[var(--accent)]",
            accent: "border-t-[var(--accent)]",
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className={`card-surface rounded-xl border-t-2 px-3.5 py-3 ${kpi.accent}`}
          >
            <div className="text-[11px] font-medium text-[var(--text-muted)]">
              {kpi.label}
            </div>
            <div
              className={`mt-1 font-mono text-lg font-bold tabular-nums ${kpi.cls}`}
            >
              {loading ? "—" : kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Center: Charts + 3 Breakdown Cards */}
      <div className="grid min-w-0 gap-4 sm:gap-5 lg:grid-cols-12">
        <div className="min-w-0 space-y-4 lg:col-span-8">
          <section className="min-w-0 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-3.5 sm:p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Cumulative Winnings vs All-In EV (BB)
              </h2>
              <div className="flex items-center gap-4 text-[11px] text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-4 rounded-xs bg-[var(--green)]" /> Net BB
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-4 rounded-xs bg-[var(--gold)]" /> All-In EV
                </span>
              </div>
            </div>
            <EvLineChart
              netSeries={tracker.cumulativeNetSeries()}
              evSeries={tracker.cumulativeEvSeries()}
            />
          </section>

          <section className="min-w-0 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-3.5 sm:p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Improvement Over Time
                </h2>
                {trendSummary.buckets.length > 0 && (
                  <span className="rounded bg-[var(--panel-alt)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                    {TREND_MODE_LABEL[trendSummary.mode]}
                  </span>
                )}
                {trendMetric === "accuracy" &&
                  trendSummary.accuracyDeltaPct !== null && (
                    <span
                      className={`rounded-full border px-2 py-px font-mono text-[10px] font-semibold tabular-nums ${
                        trendSummary.accuracyDeltaPct >= 0
                          ? "border-[var(--green)]/40 bg-[var(--green)]/15 text-[#86efac]"
                          : "border-[var(--orange)]/45 bg-[var(--orange)]/15 text-[#fdba74]"
                      }`}
                    >
                      {trendSummary.accuracyDeltaPct >= 0 ? "+" : ""}
                      {trendSummary.accuracyDeltaPct.toFixed(1)}% recent vs early
                    </span>
                  )}
                {trendMetric === "evLoss" &&
                  trendSummary.evLossDeltaBb !== null && (
                    <span
                      className={`rounded-full border px-2 py-px font-mono text-[10px] font-semibold tabular-nums ${
                        trendSummary.evLossDeltaBb <= 0
                          ? "border-[var(--green)]/40 bg-[var(--green)]/15 text-[#86efac]"
                          : "border-[var(--orange)]/45 bg-[var(--orange)]/15 text-[#fdba74]"
                      }`}
                    >
                      {trendSummary.evLossDeltaBb > 0 ? "+" : ""}
                      {trendSummary.evLossDeltaBb.toFixed(2)} BB/dec recent vs early
                    </span>
                  )}
              </div>
              <div className="inline-flex rounded-md bg-[var(--bg)] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setTrendMetric("accuracy")}
                  className={`rounded px-2.5 py-1 font-semibold transition-colors ${
                    trendMetric === "accuracy"
                      ? "bg-[var(--accent)]/25 text-[var(--accent)]"
                      : "text-[var(--text-muted)] hover:text-white"
                  }`}
                >
                  Accuracy %
                </button>
                <button
                  type="button"
                  onClick={() => setTrendMetric("evLoss")}
                  className={`rounded px-2.5 py-1 font-semibold transition-colors ${
                    trendMetric === "evLoss"
                      ? "bg-[var(--orange)]/25 text-[#fdba74]"
                      : "text-[var(--text-muted)] hover:text-white"
                  }`}
                >
                  EV Loss / Dec
                </button>
              </div>
            </div>
            <AccuracyTrendChart summary={trendSummary} metric={trendMetric} />
          </section>
        </div>

        <div className="min-w-0 space-y-4 lg:col-span-4">
          {/* HUD vs GTO Baseline */}
          <section className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-4">
            <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Hero HUD vs GTO Baseline
            </h2>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] text-[var(--text-muted)]">
                  <th className="pb-1.5 font-semibold">Stat</th>
                  <th className="pb-1.5 text-right font-semibold">Hero</th>
                  <th className="pb-1.5 text-right font-semibold">GTO</th>
                  <th className="pb-1.5 pl-2 font-semibold">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]/40">
                {hudRows.map((r) => (
                  <tr key={r.stat}>
                    <td className="py-1.5 font-medium text-white">{r.stat}</td>
                    <td className="py-1.5 text-right font-mono font-bold text-[var(--accent)] tabular-nums">
                      {r.hero}
                    </td>
                    <td className="py-1.5 text-right font-mono text-[var(--text-muted)] tabular-nums">
                      {r.baseline}
                    </td>
                    <td className="py-1.5 pl-2">
                      {r.note === "-" || r.note === "Showdown %" ? (
                        <span className="text-[11px] text-[var(--text-muted)]">
                          {r.note}
                        </span>
                      ) : (
                        <span
                          className={`inline-block rounded-full border px-2 py-px text-[10px] font-semibold ${hudNoteBadgeClass(
                            r.note
                          )}`}
                        >
                          {r.note}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* EV Loss by Street */}
          <section className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-4">
            <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              EV Loss by Street
            </h2>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] text-[var(--text-muted)]">
                  <th className="pb-1.5 font-semibold">Street</th>
                  <th className="pb-1.5 text-right font-semibold">Decs</th>
                  <th className="pb-1.5 text-right font-semibold">Errors</th>
                  <th className="pb-1.5 text-right font-semibold">EV Lost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]/40 font-mono tabular-nums">
                {STREETS.map((st) => {
                  const row = streetBreakdown[st];
                  return (
                    <tr key={st}>
                      <td className="py-1.5 font-sans font-medium text-white">
                        {STREET_INFO[st].label}
                      </td>
                      <td className="py-1.5 text-right text-[var(--text)]">
                        {row.count}
                      </td>
                      <td className="py-1.5 text-right text-[var(--orange)]">
                        {row.errors}
                      </td>
                      <td className="py-1.5 text-right font-bold text-white">
                        {row.evLossBb.toFixed(2)} BB
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>

          {/* Decision Grade Breakdown */}
          <section className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-4">
            <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Decision Grade Breakdown
            </h2>
            <div className="space-y-1.5 text-xs">
              {GRADE_ORDER.map((g) => {
                const cnt = gradeCounts[g];
                const share =
                  scopedDecisions.length === 0
                    ? 0
                    : (cnt / scopedDecisions.length) * 100;
                return (
                  <div key={g} className="flex items-center gap-2">
                    <span className="w-20 shrink-0 text-[var(--text-muted)]">
                      {GRADE_META[g].label}
                    </span>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--panel-alt)]">
                      {share > 0 && (
                        <div
                          className="h-full"
                          style={{
                            width: `${share}%`,
                            backgroundColor: GRADE_BAR_COLOR[g],
                          }}
                        />
                      )}
                    </div>
                    <span className="w-16 shrink-0 text-right font-mono text-[var(--text)] tabular-nums">
                      {cnt} ({share.toFixed(0)}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      {/* Performance by Position */}
      <section className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Performance by Position
            </h2>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              Tap a position to filter graded decisions below.
            </p>
          </div>
          {positionFilter && (
            <button
              type="button"
              onClick={() => setPositionFilter(null)}
              className="rounded-md border border-[var(--accent)]/60 bg-[var(--accent)]/15 px-2.5 py-1 text-[11px] font-semibold text-[var(--accent)] hover:bg-[var(--accent)]/25"
            >
              Clear position filter ({positionFilter}) ✕
            </button>
          )}
        </div>

        {positionRows.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--border)] py-6 text-center text-xs text-[var(--text-muted)]">
            No positional data in this range yet. Play hands with Advisor enabled to spot leaks by seat.
          </div>
        ) : (
          <>
            {/* Mobile compact tappable position cards */}
            <div className="grid grid-cols-2 gap-2 sm:hidden">
              {positionRows.map((row) => {
                const active = positionFilter === row.position;
                const isTopLeak = topLeakPosition === row.position;
                return (
                  <button
                    key={row.position}
                    type="button"
                    onClick={() =>
                      setPositionFilter((cur) =>
                        cur === row.position ? null : row.position
                      )
                    }
                    className={`rounded-xl border p-2.5 text-left text-xs transition-colors ${
                      active
                        ? "border-[var(--accent)] bg-[var(--accent)]/15"
                        : "border-[var(--border)] bg-[var(--bg)]/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-sm font-bold text-white">
                        {row.position}
                      </span>
                      {isTopLeak && (
                        <span className="rounded-full border border-[var(--orange)]/45 bg-[var(--orange)]/15 px-1.5 py-px text-[9px] font-semibold text-[#fdba74]">
                          Top leak
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-between gap-1 font-mono tabular-nums">
                      <span className="text-[11px] text-[var(--accent)]">
                        {row.decisions > 0 ? `${row.accuracyPct.toFixed(0)}%` : "—"}
                      </span>
                      <span className="text-xs font-bold text-white">
                        {row.decisions > 0
                          ? `−${row.totalEvLossBb.toFixed(2)} BB`
                          : "—"}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px] text-[var(--text-muted)] tabular-nums">
                      <span>
                        {row.decisions} dec · {row.errors} err
                      </span>
                      {row.hands > 0 && (
                        <span
                          className={
                            row.netBb >= 0
                              ? "text-[var(--green)]"
                              : "text-[var(--red)]"
                          }
                        >
                          {row.netBb >= 0 ? "+" : ""}
                          {row.netBb.toFixed(1)}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Desktop table */}
            <div className="hidden overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--bg)]/50 sm:block">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead className="bg-[var(--panel-alt)] text-[var(--text-muted)]">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Position</th>
                    <th className="px-3 py-2 text-right font-semibold">Hands</th>
                    <th className="px-3 py-2 text-right font-semibold">Net BB</th>
                    <th className="px-3 py-2 text-right font-semibold">Decs</th>
                    <th className="px-3 py-2 text-right font-semibold">Accuracy</th>
                    <th className="px-3 py-2 text-right font-semibold">Errors</th>
                    <th className="px-3 py-2 text-right font-semibold">Avg Loss</th>
                    <th className="px-3 py-2 text-right font-semibold">Total EV Lost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]/40 font-mono tabular-nums">
                  {positionRows.map((row) => {
                    const active = positionFilter === row.position;
                    const isTopLeak = topLeakPosition === row.position;
                    return (
                      <tr
                        key={row.position}
                        onClick={() =>
                          setPositionFilter((cur) =>
                            cur === row.position ? null : row.position
                          )
                        }
                        className={`cursor-pointer transition-colors hover:bg-[var(--panel-alt)]/60 ${
                          active ? "bg-[var(--accent)]/15" : ""
                        }`}
                      >
                        <td className="px-3 py-2 font-sans">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-white">
                              {row.position}
                            </span>
                            {isTopLeak && (
                              <span className="rounded-full border border-[var(--orange)]/45 bg-[var(--orange)]/15 px-2 py-px text-[10px] font-semibold text-[#fdba74]">
                                Top leak
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right text-[var(--text-muted)]">
                          {row.hands > 0 ? row.hands : "—"}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-semibold ${
                            row.hands === 0
                              ? "text-[var(--text-muted)]"
                              : row.netBb >= 0
                                ? "text-[var(--green)]"
                                : "text-[var(--red)]"
                          }`}
                        >
                          {row.hands > 0
                            ? `${row.netBb >= 0 ? "+" : ""}${row.netBb.toFixed(1)}`
                            : "—"}
                        </td>
                        <td className="px-3 py-2 text-right text-[var(--text)]">
                          {row.decisions}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-[var(--accent)]">
                          {row.decisions > 0
                            ? `${row.accuracyPct.toFixed(1)}%`
                            : "—"}
                        </td>
                        <td className="px-3 py-2 text-right text-[var(--orange)]">
                          {row.errors}
                        </td>
                        <td className="px-3 py-2 text-right text-[var(--text)]">
                          {row.decisions > 0
                            ? `${row.avgEvLossBb.toFixed(2)} BB`
                            : "—"}
                        </td>
                        <td className="px-3 py-2 text-right font-bold text-white">
                          {row.decisions > 0
                            ? `${row.totalEvLossBb.toFixed(2)} BB`
                            : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Bottom: Graded Decision History + Export/Import */}
      <section className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Graded Decision History ({filteredDecisions.length})
            </h2>
            {positionFilter && (
              <button
                type="button"
                onClick={() => setPositionFilter(null)}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--accent)]/60 bg-[var(--accent)]/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)] hover:bg-[var(--accent)]/25"
              >
                Pos: {positionFilter} ✕
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: "ALL", label: "All" },
                  { id: "ERRORS", label: "Mistakes & Blunders" },
                  { id: "INACC_PLUS", label: "Inaccuracies+" },
                  { id: "GOOD_BEST", label: "Best & Good" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setGradeFilter(f.id)}
                  className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                    gradeFilter === f.id
                      ? "border-[var(--accent)] bg-[var(--accent)]/20 text-[var(--accent)]"
                      : "border-[var(--border)] bg-[var(--panel-alt)] text-[var(--text-muted)] hover:text-white"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search hand, board, pos..."
              className="rounded-md border border-[var(--border)] bg-[var(--panel-alt)] px-2.5 py-1 text-xs text-white placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
        </div>

        {/* Mobile tappable decision cards */}
        <div className="max-h-96 space-y-2 overflow-y-auto md:hidden">
          {filteredDecisions.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[var(--border)] py-6 text-center text-xs text-[var(--text-muted)]">
              {scopedDecisions.length === 0
                ? "No graded decisions yet. Play hands with Advisor enabled."
                : "No decisions match the current filter."}
            </div>
          ) : (
            visibleDecisions.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() =>
                  setSelectedId((cur) => (cur === d.id ? null : d.id))
                }
                className={`w-full rounded-xl border p-3 text-left text-xs transition-colors ${
                  selectedId === d.id
                    ? "border-[var(--accent)]/70 bg-[var(--accent)]/12"
                    : "border-[var(--border)] bg-[var(--bg)]/60"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5 font-mono text-[11px]">
                    <span className="text-[var(--text-muted)]">#{d.handNumber}</span>
                    <span className="font-sans text-[var(--text)]">
                      {STREET_INFO[d.street].label}
                    </span>
                    <span className="rounded bg-[var(--panel-alt)] px-1 py-px font-bold text-[var(--accent)]">
                      {d.position}
                    </span>
                  </div>
                  <span
                    className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${gradeBadgeStyle(
                      d.grade
                    )}`}
                  >
                    {GRADE_META[d.grade].label}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2 font-mono text-xs">
                  <span className="truncate text-white">
                    {d.holeText}
                    {d.boardText ? ` · ${d.boardText}` : ""}
                  </span>
                  <span className="shrink-0 font-bold text-white tabular-nums">
                    −{d.evLossBb.toFixed(2)} BB
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                  <span className="truncate">You: {d.chosenLabel}</span>
                  <span className="truncate text-[var(--green)]">
                    Best: {d.bestLabel}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>

        <div className="hidden max-h-72 overflow-auto rounded-lg border border-[var(--border)] bg-[var(--bg)]/50 md:block">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead className="sticky top-0 bg-[var(--panel-alt)] text-[var(--text-muted)]">
              <tr>
                <th className="px-2.5 py-2 font-semibold">Hand</th>
                <th className="px-2.5 py-2 font-semibold">Street</th>
                <th className="px-2.5 py-2 font-semibold">Pos</th>
                <th className="px-2.5 py-2 font-semibold">Hole</th>
                <th className="px-2.5 py-2 font-semibold">Board</th>
                <th className="px-2.5 py-2 font-semibold">Chosen</th>
                <th className="px-2.5 py-2 font-semibold">Best</th>
                <th className="px-2.5 py-2 text-right font-semibold">EV Loss</th>
                <th className="px-2.5 py-2 font-semibold">Grade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]/40">
              {filteredDecisions.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="py-8 text-center text-[var(--text-muted)]"
                  >
                    {scopedDecisions.length === 0
                      ? "No graded decisions yet. Play hands with Advisor enabled to populate this table."
                      : "No decisions match the current filter."}
                  </td>
                </tr>
              ) : (
                visibleDecisions.map((d) => (
                  <tr
                    key={d.id}
                    onClick={() =>
                      setSelectedId((cur) => (cur === d.id ? null : d.id))
                    }
                    className={`cursor-pointer transition-colors hover:bg-[var(--panel-alt)]/60 ${
                      selectedId === d.id ? "bg-[var(--accent)]/15" : ""
                    }`}
                  >
                    <td className="px-2.5 py-2 font-mono text-[var(--text-muted)]">
                      #{d.handNumber}
                    </td>
                    <td className="px-2.5 py-2">{STREET_INFO[d.street].label}</td>
                    <td className="px-2.5 py-2 font-mono font-semibold text-white">
                      {d.position}
                    </td>
                    <td className="px-2.5 py-2 font-mono text-white">
                      {d.holeText}
                    </td>
                    <td className="px-2.5 py-2 font-mono text-[var(--text-muted)]">
                      {d.boardText || "—"}
                    </td>
                    <td className="px-2.5 py-2">{d.chosenLabel}</td>
                    <td className="px-2.5 py-2 text-[var(--green)]">
                      {d.bestLabel}
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono font-bold text-white tabular-nums">
                      {d.evLossBb.toFixed(2)} BB
                    </td>
                    <td className="px-2.5 py-2">
                      <span
                        className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${gradeBadgeStyle(
                          d.grade
                        )}`}
                      >
                        {GRADE_META[d.grade].label}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {filteredDecisions.length > visibleCount && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setVisibleCount((c) => c + 50)}
              className="rounded-lg border border-[var(--border)] bg-[var(--panel-alt)] px-4 py-1.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)]"
            >
              Show 50 more ({filteredDecisions.length - visibleCount} remaining)
            </button>
          </div>
        )}

        {/* Selected Decision Detail Drawer */}
        {selectedDecision && (
          <div className="rounded-lg border border-[var(--accent)]/50 bg-[var(--panel-alt)] p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-white">
                Hand #{selectedDecision.handNumber} ·{" "}
                {STREET_INFO[selectedDecision.street].label} ·{" "}
                {selectedDecision.position} ({selectedDecision.holeText}
                {selectedDecision.boardText
                  ? ` on ${selectedDecision.boardText}`
                  : ""}
                )
              </div>
              <Link
                href={`/tools/equity?p0=${encodeURIComponent(selectedDecision.holeText)}&p1=random${
                  selectedDecision.boardText
                    ? `&b=${encodeURIComponent(selectedDecision.boardText)}`
                    : ""
                }`}
                className="font-semibold text-[var(--accent)] hover:underline"
              >
                Analyze Spot →
              </Link>
            </div>
            <p className="mt-1.5 text-[var(--text)]">
              {selectedDecision.explanation}
            </p>
            <div className="mt-2 flex flex-wrap gap-4 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
              <span>Pot: {selectedDecision.potBb.toFixed(1)} BB</span>
              <span>To Call: {selectedDecision.toCallBb.toFixed(1)} BB</span>
              <span>Eq: {(selectedDecision.equity * 100).toFixed(1)}%</span>
              <span>
                Req Eq: {(selectedDecision.requiredEquity * 100).toFixed(1)}%
              </span>
              <span>MDF: {(selectedDecision.mdf * 100).toFixed(1)}%</span>
            </div>
          </div>
        )}

        {/* Export / Import / Reset Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-3">
          <div>
            {confirmReset ? (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[var(--red)]">
                  Delete all saved hands &amp; decisions?
                </span>
                <button
                  type="button"
                  onClick={() => void handleReset()}
                  className="rounded bg-[var(--red)] px-2.5 py-1 font-bold text-white hover:bg-[#e55d5d]"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded border border-[var(--border)] px-2.5 py-1 text-[var(--text-muted)] hover:text-white"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs text-[var(--text-muted)] hover:border-[var(--red)] hover:text-[var(--red)]"
              >
                Reset Session Stats
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => void handleImportJson(e)}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded-lg border border-[var(--border)] bg-[var(--panel-alt)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)]"
            >
              Import JSON
            </button>
            <button
              type="button"
              onClick={() => void handleExportJson()}
              className="rounded-lg border border-[var(--border)] bg-[var(--panel-alt)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)]"
            >
              Export JSON
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2c86d6]"
            >
              {timeRange === "ALL" ? "Export Decisions CSV" : "Export All CSV"}
            </button>
          </div>
        </div>
      </section>

      <section aria-label="Developer testing tools">
        <DevResetControl />
      </section>
    </div>
  );
}
