"use client";

import {
  CHART_SCENARIO_LABELS,
  type ChartScenario,
  Positions,
  PreflopCharts,
} from "@holdem/poker-engine";
import Link from "next/link";
import { useMemo, useState } from "react";
import { RangeGrid } from "../poker/RangeGrid";
import { ToolsSubnav } from "./ToolsSubnav";

const TABLE_SIZES = [2, 3, 4, 5, 6, 7, 8, 9] as const;
const SCENARIOS: readonly ChartScenario[] = [
  "RFI",
  "VS_OPEN",
  "VS_3BET",
  "VS_4BET",
];

export function PreflopChartsViewer() {
  const [tableSize, setTableSize] = useState<number>(6);
  const [heroPos, setHeroPos] = useState<string>("BTN");
  const [scenario, setScenario] = useState<ChartScenario>("RFI");
  const [openerPos, setOpenerPos] = useState<string>("UTG");
  const [copiedKey, setCopiedKey] = useState<"raise" | "call" | null>(null);

  const positions = useMemo(() => Positions.names(tableSize), [tableSize]);
  const heroPositions = useMemo(() => {
    if (scenario === "RFI" || scenario === "VS_3BET") {
      return positions.filter((p) => p !== "BB");
    }
    if (scenario === "VS_OPEN") {
      return positions.slice(1);
    }
    return positions;
  }, [positions, scenario]);

  const effectivePos = heroPositions.includes(heroPos)
    ? heroPos
    : heroPositions[heroPositions.length - 1] ?? positions[0];

  const openerOptions = useMemo(() => {
    const heroIdx = positions.indexOf(effectivePos);
    if (heroIdx <= 0) return [];
    return positions.slice(0, heroIdx);
  }, [positions, effectivePos]);

  const effectiveOpener = openerOptions.includes(openerPos)
    ? openerPos
    : openerOptions[0] ?? positions[0];

  const chart = useMemo(
    () =>
      PreflopCharts.chart(
        tableSize,
        effectivePos,
        scenario,
        scenario === "VS_OPEN" ? effectiveOpener : undefined
      ),
    [tableSize, effectivePos, scenario, effectiveOpener]
  );

  const raisePct = chart.raiseFreq() * 100;
  const callPct = chart.callFreq() * 100;
  const foldPct = chart.foldFreq() * 100;
  const raiseRange = useMemo(() => chart.raiseRange(), [chart]);
  const callRange = useMemo(() => chart.callRange(), [chart]);
  const raiseNotation = useMemo(() => raiseRange.toNotation(), [raiseRange]);
  const callNotation = useMemo(() => callRange.toNotation(), [callRange]);

  const continueNotation = useMemo(
    () => chart.continueRange().toNotation(),
    [chart]
  );

  const equityHref = `/tools/equity?p0=AsKd&p1=${encodeURIComponent(
    (scenario === "VS_OPEN" ? continueNotation : raiseNotation) || "random"
  )}`;

  const handleTableSizeChange = (n: number) => {
    setTableSize(n);
    const nextPos = Positions.names(n);
    const defaultBtn = nextPos[Math.max(0, nextPos.length - 3)];
    setHeroPos(defaultBtn);
    const nextOpeners = nextPos.filter((p) => p !== "BB");
    setOpenerPos(nextOpeners[0]);
  };

  const copyNotation = async (key: "raise" | "call", text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <ToolsSubnav />

      <div>
        <h1 className="text-xl font-bold tracking-tight text-white sm:text-3xl">
          Preflop GTO Charts (100bb NLHE)
        </h1>
        <p className="mt-1 text-xs text-[var(--text-muted)] sm:text-sm">
          Approximated 100bb preflop ranges across 2–9 handed tables for Raise-First-In, Facing Open, Facing 3-Bet, and Facing 4-Bet+.
        </p>
      </div>

      {/* Controls Bar */}
      <section className="card-surface flex flex-wrap items-start gap-5 rounded-xl p-4">
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Table Size
          </div>
          <div className="flex flex-wrap gap-1">
            {TABLE_SIZES.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => handleTableSizeChange(n)}
                className={`h-8 w-8 rounded-lg border font-mono text-xs font-bold transition-all ${
                  tableSize === n
                    ? "border-[var(--accent)] bg-[var(--accent)]/20 text-[var(--accent)] shadow-sm"
                    : "border-[var(--border)] bg-[var(--panel-alt)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-white"
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Scenario
          </div>
          <div className="flex flex-wrap gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 p-0.5">
            {SCENARIOS.map((sc) => (
              <button
                key={sc}
                type="button"
                onClick={() => setScenario(sc)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-all ${
                  scenario === sc
                    ? "bg-[var(--accent)] text-white shadow-sm"
                    : "text-[var(--text-muted)] hover:text-white"
                }`}
              >
                {CHART_SCENARIO_LABELS[sc]}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Position
          </div>
          <div className="flex flex-wrap gap-1">
            {heroPositions.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setHeroPos(p)}
                className={`h-8 rounded-lg border px-2.5 font-mono text-xs font-bold transition-all ${
                  effectivePos === p
                    ? "border-[var(--gold)] bg-[var(--gold)]/20 text-[var(--gold)] shadow-sm"
                    : "border-[var(--border)] bg-[var(--panel-alt)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-white"
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        {scenario === "VS_OPEN" && (
          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Opener
            </label>
            <select
              value={effectiveOpener}
              onChange={(e) => setOpenerPos(e.target.value)}
              className="h-8 rounded-lg border border-[var(--border)] bg-[var(--panel-alt)] px-2.5 text-xs font-medium text-white focus:border-[var(--accent)] focus:outline-none"
            >
              {openerOptions.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

      {/* Compact mobile summary ribbon */}
      <div className="card-surface flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[11px] font-mono tabular-nums lg:hidden">
        <span className="text-[#e06a6a]">Raise {raisePct.toFixed(1)}%</span>
        <span className="text-[#4ec88a]">Call {callPct.toFixed(1)}%</span>
        <span className="text-[var(--text-muted)]">Fold {foldPct.toFixed(1)}%</span>
      </div>

      {/* Main Split: Grid + Sidebar */}
      <div className="grid min-w-0 gap-4 sm:gap-5 lg:grid-cols-12">
        <section className="min-w-0 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-2.5 sm:p-4 lg:col-span-7">
          <RangeGrid mode="chart" chart={chart} />
          <div className="mt-3 flex flex-wrap items-center justify-center gap-5 text-xs text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-xs bg-[#d04848]" /> Raise / 3-Bet / 4-Bet
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-xs bg-[#30a86a]" /> Call
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-xs bg-[#222934] ring-1 ring-[var(--border)]" /> Fold
            </span>
          </div>
        </section>

        <aside className="min-w-0 space-y-4 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-4 sm:p-5 lg:col-span-5">
          <div>
            <h2 className="text-lg font-bold text-white">{chart.title}</h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">{chart.note}</p>
          </div>

          {/* Stacked frequency bar */}
          <div className="space-y-2">
            <div className="flex h-4 w-full overflow-hidden rounded-full bg-[#222934]">
              {raisePct > 0 && (
                <div
                  className="h-full bg-[#d04848] transition-[width] duration-200"
                  style={{ width: `${raisePct}%` }}
                />
              )}
              {callPct > 0 && (
                <div
                  className="h-full bg-[#30a86a] transition-[width] duration-200"
                  style={{ width: `${callPct}%` }}
                />
              )}
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 p-2">
                <div className="text-[11px] text-[#e06a6a]">Raise</div>
                <div className="font-mono text-sm font-bold text-white">
                  {raisePct.toFixed(1)}%
                </div>
                <div className="font-mono text-[10px] text-[var(--text-muted)]">
                  {raiseRange.combos().toFixed(0)} combos
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 p-2">
                <div className="text-[11px] text-[#4ec88a]">Call</div>
                <div className="font-mono text-sm font-bold text-white">
                  {callPct.toFixed(1)}%
                </div>
                <div className="font-mono text-[10px] text-[var(--text-muted)]">
                  {callRange.combos().toFixed(0)} combos
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 p-2">
                <div className="text-[11px] text-[var(--text-muted)]">Fold</div>
                <div className="font-mono text-sm font-bold text-white">
                  {foldPct.toFixed(1)}%
                </div>
                <div className="font-mono text-[10px] text-[var(--text-muted)]">
                  {Math.max(0, 1326 - raiseRange.combos() - callRange.combos()).toFixed(0)} combos
                </div>
              </div>
            </div>
          </div>

          {/* Raise Range Notation */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text-muted)]">
                Raise Range Notation
              </span>
              <button
                type="button"
                onClick={() => copyNotation("raise", raiseNotation)}
                className="text-[11px] font-medium text-[var(--accent)] hover:underline"
              >
                {copiedKey === "raise" ? "✓ Copied" : "Copy"}
              </button>
            </div>
            <textarea
              readOnly
              value={raiseNotation}
              rows={4}
              className="w-full resize-none rounded-lg border border-[var(--border)] bg-[var(--bg)] p-2.5 font-mono text-[11px] leading-relaxed text-[var(--text)] focus:outline-none"
            />
          </div>

          {/* Call Range Notation (when non-empty) */}
          {callNotation && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--text-muted)]">
                  Call Range Notation
                </span>
                <button
                  type="button"
                  onClick={() => copyNotation("call", callNotation)}
                  className="text-[11px] font-medium text-[var(--accent)] hover:underline"
                >
                  {copiedKey === "call" ? "✓ Copied" : "Copy"}
                </button>
              </div>
              <textarea
                readOnly
                value={callNotation}
                rows={3}
                className="w-full resize-none rounded-lg border border-[var(--border)] bg-[var(--bg)] p-2.5 font-mono text-[11px] leading-relaxed text-[var(--text)] focus:outline-none"
              />
            </div>
          )}

          <Link
            href={equityHref}
            className="flex w-full items-center justify-center rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#2c86d6]"
          >
            Test in Equity Calc →
          </Link>
        </aside>
      </div>
    </div>
  );
}
