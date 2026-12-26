"use client";

import { useState } from "react";
import type { TrendSummary } from "@/lib/statsAnalytics";

interface AccuracyTrendChartProps {
  summary: TrendSummary;
  metric: "accuracy" | "evLoss";
}

const W = 720;
const H = 220;
const PAD_L = 52;
const PAD_R = 20;
const PAD_T = 18;
const PAD_B = 30;
const PLOT_W = W - PAD_L - PAD_R;
const PLOT_H = H - PAD_T - PAD_B;

export function AccuracyTrendChart({
  summary,
  metric,
}: AccuracyTrendChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const buckets = summary.buckets;

  if (buckets.length === 0) {
    return (
      <div className="flex h-[200px] flex-col items-center justify-center rounded-lg border border-dashed border-[var(--border)] bg-[var(--bg)]/50 px-4 text-center text-xs text-[var(--text-muted)]">
        <p className="font-semibold text-[var(--text)]">
          No graded decisions in this range yet
        </p>
        <p className="mt-1">
          Play hands with Advisor enabled to track accuracy and EV loss trends over time.
        </p>
      </div>
    );
  }

  const n = buckets.length;
  const isAccuracy = metric === "accuracy";
  const strokeColor = isAccuracy ? "#3b9eff" : "#eb8634";
  const gradId = isAccuracy ? "trendAccFillGrad" : "trendEvFillGrad";

  const values = buckets.map((b) =>
    isAccuracy ? b.accuracyPct : b.avgEvLossBb
  );

  const loY = 0;
  const hiY = isAccuracy
    ? 100
    : Math.max(0.5, Math.max(...values, 0) * 1.15);
  const rangeY = hiY - loY;

  const xOf = (i: number) =>
    n === 1 ? PAD_L + PLOT_W / 2 : PAD_L + (i / (n - 1)) * PLOT_W;
  const yOf = (v: number) => PAD_T + ((hiY - v) / rangeY) * PLOT_H;

  const linePath = values
    .map(
      (v, i) =>
        `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`
    )
    .join(" ");

  const baseY = yOf(0);
  const areaPath =
    n > 1
      ? `${linePath} L${xOf(n - 1).toFixed(1)},${baseY.toFixed(1)} L${xOf(0).toFixed(1)},${baseY.toFixed(1)} Z`
      : "";

  const yTicks = isAccuracy
    ? [0, 25, 50, 75, 100]
    : Array.from({ length: 5 }, (_, k) => loY + (rangeY * k) / 4);

  const maxLabels = 6;
  const xLabelIndices: number[] = [];
  if (n <= maxLabels) {
    for (let i = 0; i < n; i++) xLabelIndices.push(i);
  } else {
    for (let k = 0; k < maxLabels; k++) {
      xLabelIndices.push(Math.round((k / (maxLabels - 1)) * (n - 1)));
    }
  }

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (n === 1) {
      setHoverIdx(0);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    const t = Math.max(0, Math.min(1, (relX - PAD_L) / PLOT_W));
    setHoverIdx(Math.round(t * (n - 1)));
  };

  const hIdx =
    hoverIdx !== null && Number.isFinite(hoverIdx)
      ? Math.max(0, Math.min(n - 1, hoverIdx))
      : null;
  const activeBucket = hIdx !== null ? buckets[hIdx] ?? null : null;

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full touch-pan-y select-none"
        onPointerDown={handlePointerMove}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => setHoverIdx(null)}
        role="img"
        aria-label={
          isAccuracy
            ? "Advisor decision accuracy percentage over time"
            : "Average EV loss per decision in big blinds over time"
        }
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.22" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Gridlines & Y-axis labels */}
        {yTicks.map((val, idx) => {
          const y = yOf(val);
          return (
            <g key={idx}>
              <line
                x1={PAD_L}
                y1={y}
                x2={W - PAD_R}
                y2={y}
                stroke="rgba(148,162,182,0.16)"
                strokeWidth="1"
              />
              <text
                x={PAD_L - 8}
                y={y + 4}
                textAnchor="end"
                fill="#94a2b6"
                fontSize="10"
                fontFamily="ui-monospace, monospace"
              >
                {isAccuracy ? `${val.toFixed(0)}%` : val.toFixed(2)}
              </text>
            </g>
          );
        })}

        {/* X-axis labels */}
        {xLabelIndices.map((idx) => (
          <text
            key={idx}
            x={xOf(idx)}
            y={H - 8}
            textAnchor="middle"
            fill="#94a2b6"
            fontSize="10"
            fontFamily="ui-monospace, monospace"
          >
            {buckets[idx].label}
          </text>
        ))}

        {/* Area fill */}
        {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}

        {/* Main line */}
        {n > 1 && (
          <path
            d={linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}

        {/* Vertical guide when hovering */}
        {hIdx !== null && (
          <line
            x1={xOf(hIdx)}
            y1={PAD_T}
            x2={xOf(hIdx)}
            y2={H - PAD_B}
            stroke="rgba(255,255,255,0.3)"
            strokeDasharray="3 3"
          />
        )}

        {/* Data points */}
        {values.map((v, i) => {
          const isHovered = hIdx === i;
          return (
            <circle
              key={buckets[i].key}
              cx={xOf(i)}
              cy={yOf(v)}
              r={isHovered ? 5.5 : n <= 16 ? 3.5 : 2.5}
              fill={strokeColor}
              stroke="#12161c"
              strokeWidth={isHovered ? 2 : 1.5}
            />
          );
        })}
      </svg>

      {activeBucket && (
        <div className="pointer-events-none absolute right-3 top-2 rounded-lg border border-[var(--border)] bg-[#12161c]/95 px-3 py-2 text-[11px] shadow-lg backdrop-blur-xs tabular-nums">
          <div className="font-bold text-white">
            {activeBucket.label}{" "}
            <span className="font-normal text-[var(--text-muted)]">
              ({activeBucket.decisions}{" "}
              {activeBucket.decisions === 1 ? "dec" : "decs"})
            </span>
          </div>
          <div className="mt-0.5 flex items-center justify-between gap-4">
            <span className="text-[var(--accent)]">Accuracy</span>
            <span className="font-mono font-bold text-white">
              {activeBucket.accuracyPct.toFixed(1)}%
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-[var(--orange)]">Avg EV Loss</span>
            <span className="font-mono font-bold text-white">
              {activeBucket.avgEvLossBb.toFixed(2)} BB/dec
            </span>
          </div>
          <div className="flex items-center justify-between gap-4 border-t border-[var(--border)]/60 pt-0.5">
            <span className="text-[var(--text-muted)]">Mistakes/Blunders</span>
            <span className="font-mono text-[var(--text)]">
              {activeBucket.errors}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
