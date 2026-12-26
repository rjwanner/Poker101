"use client";

import {
  GRADE_META,
  type ActionOption,
  type Advice,
  type DecisionGrade,
  type DecisionRecord,
  type DecisionSnapshot,
} from "@holdem/poker-engine";
import Link from "next/link";
import { useState } from "react";

interface AdvisorPanelProps {
  spotText: string;
  loading: boolean;
  advice: Advice | null;
  gradedRecord: DecisionRecord | null;
  snapshotForAnalysis: DecisionSnapshot | null;
  canPeek: boolean;
  onPeek: () => void;
}

export function gradeBadgeStyle(grade: DecisionGrade): string {
  switch (grade) {
    case "BEST":
      return "border-[var(--green)]/60 bg-[var(--green)]/20 text-[#86efac]";
    case "GOOD":
      return "border-[#74c67c]/60 bg-[#74c67c]/15 text-[#bbf7d0]";
    case "INACCURACY":
      return "border-[var(--gold)]/60 bg-[var(--gold)]/15 text-[#fde68a]";
    case "MISTAKE":
      return "border-[var(--orange)]/60 bg-[var(--orange)]/20 text-[#fdba74]";
    case "BLUNDER":
      return "border-[var(--red)]/60 bg-[var(--red)]/20 text-[#fca5a5]";
  }
}

function buildEquityLink(snap: DecisionSnapshot | null): string {
  if (!snap) return "/tools/equity";
  const hero = snap.heroCards[0] + snap.heroCards[1];
  const board = snap.boardCards.join("");
  const params = new URLSearchParams();
  params.set("p0", hero);
  const oppCount = Math.max(1, Math.min(4, snap.opponents.length));
  for (let i = 0; i < oppCount; i++) {
    params.set(`p${i + 1}`, "random");
  }
  if (board) params.set("b", board);
  return `/tools/equity?${params.toString()}`;
}

function friendlyActionExplanation(
  opt: ActionOption,
  advice: Advice
): { summary: string; chips: string[] } {
  if (opt.type === "FOLD") {
    return {
      summary:
        "Give up the pot now (0.00 BB baseline — best when continuing loses money).",
      chips: [],
    };
  }
  if (opt.type === "CHECK") {
    const eqPct = (advice.realizedEquity * 100).toFixed(0);
    return {
      summary: `See the next card for free and realize about ${eqPct}% equity.`,
      chips: [],
    };
  }
  if (opt.type === "CALL") {
    const reqPct = (advice.requiredEquity * 100).toFixed(1);
    const realPct = (advice.realizedEquity * 100).toFixed(1);
    const profitable = advice.realizedEquity >= advice.requiredEquity;
    return {
      summary: profitable
        ? `Needs ${reqPct}% equity to break even and you realize ${realPct}% — profitable call.`
        : `Needs ${reqPct}% equity to break even, but you only realize ${realPct}% — below pot odds.`,
      chips: [`Need ${reqPct}%`, `Realized ${realPct}%`],
    };
  }

  // BET / RAISE
  const foldPct = Math.round(opt.foldEquity * 100);
  const callEqPct = Math.round(opt.eqVsCalled * 100);
  const bluffPct = Math.round(opt.bluffShareOpt * 100);

  const checkOpt = advice.options.find((o) => o.type === "CHECK");
  const passiveEv = checkOpt ? checkOpt.evBb : 0;

  let summary: string;
  if (opt.evBb < 0) {
    summary =
      "Loses money long-term here — opponents call too often with stronger hands.";
  } else if (checkOpt && opt.evBb < passiveEv - 0.1) {
    summary =
      "Lower EV than checking — you get better results controlling the pot here.";
  } else if (callEqPct >= 55) {
    summary =
      "Value bet: you stay well ahead even when called, while also winning uncontested sometimes.";
  } else {
    summary =
      "Semi-bluff / pressure: fold equity combined with your equity when called makes this +EV.";
  }

  return {
    summary,
    chips: [
      `Folds out ~${foldPct}%`,
      `Win if called ~${callEqPct}%`,
      `Bluff share ~${bluffPct}%`,
    ],
  };
}

export function AdvisorPanel({
  spotText,
  loading,
  advice,
  gradedRecord,
  snapshotForAnalysis,
  canPeek,
  onPeek,
}: AdvisorPanelProps) {
  const [activeMetric, setActiveMetric] = useState<string | null>(null);

  const eqText = advice
    ? `${(advice.equity * 100).toFixed(1)}% (${
        advice.exactEquity
          ? "exact"
          : `±${(advice.equityCi95 * 100).toFixed(1)}%`
      })`
    : "—";
  const realEqText = advice
    ? `${(advice.realizedEquity * 100).toFixed(1)}% (R=${advice.rFactor.toFixed(2)})`
    : "—";
  const reqEqText = advice
    ? advice.snapshot.legal.canCall
      ? `${(advice.requiredEquity * 100).toFixed(1)}%`
      : "Free"
    : "—";
  const mdfText = advice
    ? advice.snapshot.legal.canCall
      ? `${(advice.mdf * 100).toFixed(1)}%`
      : "—"
    : "—";
  const alphaText = advice
    ? advice.snapshot.legal.canCall
      ? `${(advice.alpha * 100).toFixed(1)}%`
      : "—"
    : "—";
  const sprText = advice ? advice.spr.toFixed(1) : "—";

  const metrics = [
    {
      label: "Equity (±CI)",
      val: eqText,
      tip: "Your chance to win at showdown vs opponent ranges. (±CI shows the 95% confidence margin for Monte Carlo estimates.)",
    },
    {
      label: "Realized Eq",
      val: realEqText,
      tip: "Raw equity adjusted by playability factor (R) for position, hand type, and stack depth.",
    },
    {
      label: "Pot Odds Need",
      val: reqEqText,
      tip: "Minimum equity needed for a call to break even based on the pot and bet size.",
    },
    {
      label: "MDF",
      val: mdfText,
      tip: "Minimum Defense Frequency: share of your range that must continue so bluffs cannot profit automatically.",
    },
    {
      label: "Alpha",
      val: alphaText,
      tip: "How often a pure (0%-equity) bluff needs your opponent to fold just to break even.",
    },
    {
      label: "SPR",
      val: sprText,
      tip: "Stack-to-Pot Ratio: effective remaining stack divided by the pot. Low SPR favors committing strong top pairs and overpairs.",
    },
  ];

  const selectedMetricObj = metrics.find((m) => m.label === activeMetric) ?? null;
  const equityHref = buildEquityLink(snapshotForAnalysis);

  return (
    <aside className="flex h-full min-h-0 flex-col gap-2.5 p-3.5 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          EV &amp; GTO Advisor
        </h2>
        {loading && (
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--accent)]">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--accent)]" />
            Evaluating...
          </span>
        )}
      </div>

      {/* Spot label */}
      <div className="text-sm font-bold text-[var(--accent)]">{spotText}</div>

      {/* Grade banner — always shows BOTH your move and the best move */}
      {gradedRecord ? (
        <div
          className={`space-y-1.5 rounded-xl border px-3 py-2.5 text-xs shadow-sm ${gradeBadgeStyle(
            gradedRecord.grade
          )}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
            <span className="uppercase tracking-wide">
              {gradedRecord.grade === "BEST" ? "★ " : ""}
              {GRADE_META[gradedRecord.grade].label}
            </span>
            <span className="font-mono tabular-nums">
              {gradedRecord.grade === "BEST"
                ? "Optimal play"
                : `EV lost: −${gradedRecord.evLossBb.toFixed(2)} BB`}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-current/20 pt-1.5 font-mono text-[11px] text-white">
            <span>
              <span className="opacity-70">You: </span>
              <strong>{gradedRecord.chosenLabel}</strong>
            </span>
            <span>
              <span className="text-[#86efac]">Best: </span>
              <strong>
                {gradedRecord.bestLabel} (
                {gradedRecord.bestEvBb >= 0 ? "+" : ""}
                {gradedRecord.bestEvBb.toFixed(2)} BB)
              </strong>
            </span>
          </div>
        </div>
      ) : advice ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--gold)]/45 bg-[var(--gold)]/10 px-3 py-2 text-xs font-bold text-[var(--gold)]">
          <span>★ Best EV: {advice.bestOption.label}</span>
          <span className="font-mono tabular-nums">
            {advice.bestOption.evBb >= 0 ? "+" : ""}
            {advice.bestOption.evBb.toFixed(2)} BB
          </span>
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--panel-alt)]/70 px-3 py-2 text-xs text-[var(--text-muted)]">
          {loading ? "Calculating equity & EV..." : "No active evaluation yet."}
        </div>
      )}

      {/* Scrollable inner body so nothing gets squished on phone or sidebar */}
      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-0.5">
        {/* 6 tappable metric tiles */}
        <div className="space-y-1.5">
          <div className="grid grid-cols-3 gap-1.5">
            {metrics.map((tile) => {
              const selected = activeMetric === tile.label;
              return (
                <button
                  key={tile.label}
                  type="button"
                  onClick={() =>
                    setActiveMetric((cur) => (cur === tile.label ? null : tile.label))
                  }
                  title={tile.tip}
                  className={`rounded-lg border px-2 py-1.5 text-left transition-colors ${
                    selected
                      ? "border-[var(--accent)] bg-[var(--accent)]/15"
                      : "border-[var(--border)] bg-[var(--panel-alt)]/80 hover:border-[var(--border-strong)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[9px] uppercase tracking-wide text-[var(--text-muted)]">
                    <span className="truncate">{tile.label}</span>
                    <span className="opacity-60">?</span>
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[11px] font-bold text-white tabular-nums">
                    {tile.val}
                  </div>
                </button>
              );
            })}
          </div>
          {selectedMetricObj && (
            <div className="flex items-start justify-between gap-2 rounded-lg border border-[var(--accent)]/35 bg-[var(--accent)]/10 px-2.5 py-1.5 text-[11px] leading-snug text-[var(--text)]">
              <span>
                <strong className="text-[var(--accent)]">
                  {selectedMetricObj.label}:{" "}
                </strong>
                {selectedMetricObj.tip}
              </span>
              <button
                type="button"
                onClick={() => setActiveMetric(null)}
                className="shrink-0 opacity-70 hover:opacity-100"
                aria-label="Close explanation"
              >
                ✕
              </button>
            </div>
          )}
        </div>

        {/* Narrative summary */}
        {advice && (
          <div className="space-y-1 rounded-lg border border-[var(--border)] bg-[var(--panel-alt)]/60 p-2.5 text-[11px] leading-relaxed text-[var(--text)]">
            <div>
              <span className="font-semibold text-[var(--text-muted)]">Hand: </span>
              {advice.features.madeHand}
              {advice.features.drawText && (
                <span className="text-[var(--gold)]">
                  {" "}
                  · {advice.features.drawText}
                </span>
              )}
            </div>
            {advice.texture.cards > 0 && (
              <div>
                <span className="font-semibold text-[var(--text-muted)]">Board: </span>
                {advice.texture.label} ({advice.texture.suitText}, wetness{" "}
                {advice.texture.wetness})
              </div>
            )}
            <div>
              <span className="font-semibold text-[var(--text-muted)]">Villain: </span>
              {advice.villainSummary}
            </div>
            <div>
              <span className="font-semibold text-[var(--accent)]">GTO: </span>
              {advice.gtoSummary}
            </div>
            {advice.exploitNote && (
              <div className="text-[#86efac]">
                <span className="font-semibold">Exploit: </span>
                {advice.exploitNote}
              </div>
            )}
          </div>
        )}

        {/* Full-width beginner-friendly Action EV Cards (zero truncated notes) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            <span>Action EV Breakdown</span>
            <span>EV · GTO Freq</span>
          </div>

          {advice ? (
            advice.options.map((opt, idx) => {
              const isBest =
                opt.label === advice.bestOption.label &&
                opt.type === advice.bestOption.type;
              const isChosen =
                gradedRecord !== null &&
                gradedRecord.chosenLabel === opt.label;
              const gtoPct = Math.round(opt.gtoFreq * 100);
              const { summary, chips } = friendlyActionExplanation(opt, advice);

              return (
                <div
                  key={`${opt.type}-${opt.amountTo}-${idx}`}
                  className={`rounded-xl border p-2.5 text-xs transition-colors ${
                    isBest
                      ? "border-[var(--green)]/50 bg-[var(--green)]/[0.08]"
                      : isChosen
                        ? "border-[var(--accent)]/50 bg-[var(--accent)]/[0.08]"
                        : "border-[var(--border)] bg-[var(--bg)]/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-white">{opt.label}</span>
                      {isBest && (
                        <span className="rounded-full bg-[var(--gold)]/20 px-1.5 py-px text-[9px] font-bold uppercase text-[var(--gold)]">
                          ★ Best
                        </span>
                      )}
                      {isChosen && (
                        <span className="rounded-full bg-[var(--accent)]/20 px-1.5 py-px text-[9px] font-bold uppercase text-[var(--accent)]">
                          Your move
                        </span>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2 font-mono tabular-nums">
                      <span
                        className={`font-bold ${
                          opt.evBb >= 0 ? "text-[var(--green)]" : "text-[var(--red)]"
                        }`}
                      >
                        {opt.evBb >= 0 ? "+" : ""}
                        {opt.evBb.toFixed(2)} BB
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {gtoPct}%
                      </span>
                    </div>
                  </div>

                  {/* Subtle GTO frequency bar */}
                  <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[var(--panel-alt)]">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, Math.max(0, gtoPct))}%`,
                        backgroundColor: isBest ? "var(--green)" : "var(--accent)",
                      }}
                    />
                  </div>

                  {/* Full plain-English explanation (never cut off!) */}
                  <p className="mt-1.5 text-[11px] leading-snug text-[var(--text)]/90">
                    {summary}
                  </p>

                  {chips.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {chips.map((chip) => (
                        <span
                          key={chip}
                          className="rounded-md border border-[var(--border)] bg-[var(--panel-alt)]/80 px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)] tabular-nums"
                        >
                          {chip}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <div className="rounded-xl border border-dashed border-[var(--border)] px-3 py-6 text-center text-[11px] text-[var(--text-muted)]">
              Action EV breakdown appears here once you&apos;re in a hand.
            </div>
          )}
        </div>
      </div>

      {/* Footer buttons */}
      <div className="flex shrink-0 items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={onPeek}
          disabled={!canPeek}
          className="rounded-lg border border-[var(--border)] bg-[var(--panel-alt)] px-3 py-1.5 text-xs font-medium text-[var(--text)] transition-colors hover:border-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          Peek Hint
        </button>
        <Link
          href={equityHref}
          aria-disabled={!snapshotForAnalysis}
          tabIndex={snapshotForAnalysis ? undefined : -1}
          className={`rounded-lg border border-[var(--accent)]/60 bg-[var(--accent)]/15 px-3 py-1.5 text-xs font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--accent)]/25 ${
            !snapshotForAnalysis ? "pointer-events-none opacity-40" : ""
          }`}
        >
          Open in Equity Calc →
        </Link>
      </div>
    </aside>
  );
}
