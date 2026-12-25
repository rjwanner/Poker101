"use client";

import {
  GRADE_META,
  type Advice,
  type DecisionGrade,
  type DecisionRecord,
  type DecisionSnapshot,
} from "@holdem/poker-engine";
import Link from "next/link";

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
  // Send hero hand and up to 4 opponent slots ("random" or compact notation if available)
  params.set("p0", hero);
  const oppCount = Math.max(1, Math.min(4, snap.opponents.length));
  for (let i = 0; i < oppCount; i++) {
    params.set(`p${i + 1}`, "random");
  }
  if (board) params.set("b", board);
  return `/tools/equity?${params.toString()}`;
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

  const equityHref = buildEquityLink(snapshotForAnalysis);

  return (
    <aside className="flex h-full min-h-0 flex-col gap-3 p-4">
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

      {/* Grade banner */}
      {gradedRecord ? (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-bold shadow-sm ${gradeBadgeStyle(
            gradedRecord.grade
          )}`}
        >
          <span className="uppercase tracking-wide">
            {GRADE_META[gradedRecord.grade].label}
          </span>
          <span className="font-mono font-semibold tabular-nums">
            {gradedRecord.chosenLabel} · EV lost: {gradedRecord.evLossBb.toFixed(2)} BB
          </span>
        </div>
      ) : advice ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--gold)]/45 bg-[var(--gold)]/10 px-3 py-2 text-xs font-bold text-[var(--gold)]">
          <span>Best EV: {advice.bestOption.label}</span>
          <span className="font-mono tabular-nums">
            {advice.bestOption.evBb >= 0 ? "+" : ""}
            {advice.bestOption.evBb.toFixed(2)} BB
          </span>
        </div>
      ) : (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--panel-alt)]/70 px-3 py-2 text-xs text-[var(--text-muted)]">
          {loading ? "Calculating equity & EV..." : "No active evaluation yet."}
        </div>
      )}

      {/* 6 metric tiles */}
      <div className="grid grid-cols-3 gap-1.5">
        {[
          {
            label: "Equity (±CI)",
            val: eqText,
            tip: "Estimated chance to win at showdown vs opponent ranges, with 95% confidence interval for Monte Carlo samples.",
          },
          {
            label: "Realized Eq",
            val: realEqText,
            tip: "Raw equity adjusted by the realization factor (R) for position, playability, and SPR.",
          },
          {
            label: "Pot Odds Need",
            val: reqEqText,
            tip: "Minimum equity required to break even on a call based on the current pot and bet size.",
          },
          {
            label: "MDF",
            val: mdfText,
            tip: "Minimum Defense Frequency: share of your range that must continue so a bluff cannot profit automatically.",
          },
          {
            label: "Alpha",
            val: alphaText,
            tip: "Required fold equity for a pure (0%-equity) bluff to break even at this bet size.",
          },
          {
            label: "SPR",
            val: sprText,
            tip: "Stack-to-Pot Ratio: effective remaining stack divided by the current pot.",
          },
        ].map((tile) => (
          <div
            key={tile.label}
            title={tile.tip}
            className="cursor-help rounded-lg border border-[var(--border)] bg-[var(--panel-alt)]/80 px-2 py-1.5 transition-colors hover:border-[var(--border-strong)]"
          >
            <div className="text-[9px] uppercase tracking-wide text-[var(--text-muted)]">
              {tile.label}
            </div>
            <div className="mt-0.5 truncate font-mono text-[11px] font-bold text-white tabular-nums">
              {tile.val}
            </div>
          </div>
        ))}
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

      {/* Action EV comparison table */}
      <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-[var(--border)] bg-[var(--bg)]/60">
        <table className="w-full text-left text-[11px]">
          <thead className="sticky top-0 z-10 bg-[var(--panel-alt)] text-[var(--text-muted)]">
            <tr>
              <th className="px-2 py-1.5 font-semibold">Action</th>
              <th className="px-2 py-1.5 text-right font-semibold">EV</th>
              <th className="px-2 py-1.5 text-right font-semibold">GTO%</th>
              <th className="px-2 py-1.5 font-semibold">Note</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]/40">
            {advice ? (
              advice.options.map((opt, idx) => {
                const isBest = opt.label === advice.bestOption.label && opt.type === advice.bestOption.type;
                const gtoPct = Math.round(opt.gtoFreq * 100);
                return (
                  <tr
                    key={`${opt.type}-${opt.amountTo}-${idx}`}
                    className={isBest ? "bg-[var(--green)]/10" : "hover:bg-white/[0.02]"}
                  >
                    <td className="whitespace-nowrap px-2 py-1.5 font-semibold text-white">
                      {isBest && (
                        <span className="mr-1 text-[var(--gold)]">★</span>
                      )}
                      {opt.label}
                    </td>
                    <td
                      className={`whitespace-nowrap px-2 py-1.5 text-right font-mono font-bold tabular-nums ${
                        opt.evBb >= 0 ? "text-[var(--green)]" : "text-[var(--red)]"
                      }`}
                    >
                      {opt.evBb >= 0 ? "+" : ""}
                      {opt.evBb.toFixed(2)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-right font-mono text-[var(--text-muted)] tabular-nums">
                      <div className="inline-flex flex-col items-end gap-0.5">
                        <span>{gtoPct}%</span>
                        <span className="block h-1 w-10 overflow-hidden rounded-full bg-[var(--panel-alt)]">
                          <span
                            className="block h-full rounded-full bg-[var(--accent)]"
                            style={{ width: `${Math.min(100, Math.max(0, gtoPct))}%` }}
                          />
                        </span>
                      </div>
                    </td>
                    <td className="max-w-[120px] truncate px-2 py-1.5 text-[var(--text-muted)]" title={opt.note}>
                      {opt.note}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td
                  colSpan={4}
                  className="px-3 py-6 text-center text-[var(--text-muted)]"
                >
                  Action EV breakdown appears here.
                </td>
              </tr>
            )}
          </tbody>
        </table>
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
