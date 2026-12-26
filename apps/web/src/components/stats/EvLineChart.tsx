"use client";

import { useState } from "react";

interface EvLineChartProps {
  /** Cumulative net BB after each hand (length N). */
  netSeries: readonly number[];
  /** Cumulative all-in EV BB after each hand (length N). */
  evSeries: readonly number[];
}

const W = 720;
const H = 260;
const PAD_L = 56;
const PAD_R = 20;
const PAD_T = 18;
const PAD_B = 30;
const PLOT_W = W - PAD_L - PAD_R;
const PLOT_H = H - PAD_T - PAD_B;

export function EvLineChart({ netSeries, evSeries }: EvLineChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const count = netSeries.length;
  if (count === 0) {
    return (
      <div className="flex h-[260px] flex-col items-center justify-center rounded-lg border border-dashed border-[var(--border)] bg-[var(--bg)]/50 text-center text-xs text-[var(--text-muted)]">
        <p className="font-semibold text-[var(--text)]">No hands recorded yet</p>
        <p className="mt-1">Play a few hands in Play &amp; Train to see your Net BB vs All-In EV graph.</p>
      </div>
    );
  }

  // Prepend origin (0, 0) so a 1-hand session still plots a line segment.
  const netPts = [0, ...netSeries];
  const evPts = [0, ...evSeries];
  const maxX = netPts.length - 1;

  let minY = 0;
  let maxY = 0;
  for (let i = 0; i < netPts.length; i++) {
    if (netPts[i] < minY) minY = netPts[i];
    if (netPts[i] > maxY) maxY = netPts[i];
    if (evPts[i] < minY) minY = evPts[i];
    if (evPts[i] > maxY) maxY = evPts[i];
  }
  const span = Math.max(10, maxY - minY);
  const pad = span * 0.12;
  const loY = minY - pad;
  const hiY = maxY + pad;
  const rangeY = hiY - loY;

  const xOf = (i: number) => PAD_L + (i / Math.max(1, maxX)) * PLOT_W;
  const yOf = (v: number) => PAD_T + ((hiY - v) / rangeY) * PLOT_H;

  const netLine = netPts
    .map((v, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`)
    .join(" ");
  const evLine = evPts
    .map((v, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`)
    .join(" ");

  const zeroY = yOf(0);
  const areaPath = `${netLine} L${xOf(maxX).toFixed(1)},${zeroY.toFixed(1)} L${xOf(0).toFixed(1)},${zeroY.toFixed(1)} Z`;

  const yTicks = Array.from({ length: 5 }, (_, k) => loY + (rangeY * k) / 4);
  const xTicks =
    maxX <= 5
      ? Array.from({ length: maxX + 1 }, (_, i) => i)
      : [0, Math.round(maxX * 0.25), Math.round(maxX * 0.5), Math.round(maxX * 0.75), maxX];

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    const t = Math.max(0, Math.min(1, (relX - PAD_L) / PLOT_W));
    setHoverIdx(Math.round(t * maxX));
  };

  const hIdx =
    hoverIdx !== null && Number.isFinite(hoverIdx)
      ? Math.max(0, Math.min(maxX, hoverIdx))
      : null;

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full touch-pan-y select-none"
        onPointerDown={handlePointerMove}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => setHoverIdx(null)}
        role="img"
        aria-label="Cumulative winnings versus All-In EV in big blinds"
      >
        <defs>
          <linearGradient id="netFillGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2eb872" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#2eb872" stopOpacity="0.02" />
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
                {(() => {
                  const clean = Math.abs(val) < 0.05 ? 0 : val;
                  const fmt = rangeY < 5 ? clean.toFixed(1) : clean.toFixed(0);
                  return `${clean > 0 ? "+" : ""}${fmt}`;
                })()}
              </text>
            </g>
          );
        })}

        {/* Zero reference line */}
        <line
          x1={PAD_L}
          y1={zeroY}
          x2={W - PAD_R}
          y2={zeroY}
          stroke="rgba(230,236,244,0.45)"
          strokeWidth="1"
          strokeDasharray="4 4"
        />

        {/* X-axis ticks */}
        {xTicks.map((i) => (
          <text
            key={i}
            x={xOf(i)}
            y={H - 8}
            textAnchor="middle"
            fill="#94a2b6"
            fontSize="10"
            fontFamily="ui-monospace, monospace"
          >
            {i}
          </text>
        ))}

        {/* Area fill under Net BB */}
        <path d={areaPath} fill="url(#netFillGrad)" />

        {/* All-In EV line (Gold) */}
        <path
          d={evLine}
          fill="none"
          stroke="#eab83e"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* Net BB line (Green) */}
        <path
          d={netLine}
          fill="none"
          stroke="#2eb872"
          strokeWidth="2.4"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* Hover crosshair */}
        {hIdx !== null && (
          <g>
            <line
              x1={xOf(hIdx)}
              y1={PAD_T}
              x2={xOf(hIdx)}
              y2={H - PAD_B}
              stroke="rgba(255,255,255,0.35)"
              strokeDasharray="3 3"
            />
            <circle
              cx={xOf(hIdx)}
              cy={yOf(evPts[hIdx])}
              r="4"
              fill="#eab83e"
              stroke="#12161c"
              strokeWidth="1.5"
            />
            <circle
              cx={xOf(hIdx)}
              cy={yOf(netPts[hIdx])}
              r="4.5"
              fill="#2eb872"
              stroke="#12161c"
              strokeWidth="1.5"
            />
          </g>
        )}
      </svg>

      {hIdx !== null && netPts[hIdx] !== undefined && (
        <div className="pointer-events-none absolute right-3 top-2 rounded-lg border border-[var(--border)] bg-[#12161c]/95 px-3 py-2 text-[11px] shadow-lg backdrop-blur-xs tabular-nums">
          <div className="font-bold text-white">
            {hIdx === 0 ? "Start" : `Hand #${hIdx}`}
          </div>
          <div className="mt-0.5 flex items-center justify-between gap-4">
            <span className="text-[var(--green)]">Net BB</span>
            <span className="font-mono font-bold text-white">
              {netPts[hIdx] >= 0 ? "+" : ""}
              {netPts[hIdx].toFixed(2)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-[var(--gold)]">All-In EV</span>
            <span className="font-mono font-bold text-white">
              {evPts[hIdx] >= 0 ? "+" : ""}
              {evPts[hIdx].toFixed(2)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4 border-t border-[var(--border)]/60 pt-0.5">
            <span className="text-[var(--text-muted)]">Luck</span>
            <span className="font-mono text-[var(--text)]">
              {netPts[hIdx] - evPts[hIdx] >= 0 ? "+" : ""}
              {(netPts[hIdx] - evPts[hIdx]).toFixed(2)}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
