"use client";

import { HandEvaluator } from "@holdem/poker-engine";

interface CategoryBarsProps {
  /** Length-9 frequencies [0..1] indexed by HandEvaluator category (0 = High Card .. 8 = Straight Flush). */
  freqs: readonly number[];
}

export function CategoryBars({ freqs }: CategoryBarsProps) {
  return (
    <div className="space-y-1.5">
      {HandEvaluator.CATEGORY_NAMES.map((name, i) => {
        const pct = Math.max(0, Math.min(100, (freqs[i] ?? 0) * 100));
        const strong = i >= HandEvaluator.STRAIGHT;
        return (
          <div key={name} className="flex items-center gap-2.5 text-xs">
            <span className="w-28 shrink-0 truncate text-[var(--text-muted)]">
              {name}
            </span>
            <div className="h-3.5 flex-1 overflow-hidden rounded-sm bg-[#28303e]">
              {pct > 0 && (
                <div
                  className="h-full transition-[width] duration-150"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: strong ? "var(--gold)" : "var(--accent)",
                  }}
                />
              )}
            </div>
            <span className="w-12 shrink-0 text-right font-mono text-[var(--text)] tabular-nums">
              {pct.toFixed(1)}%
            </span>
          </div>
        );
      })}
    </div>
  );
}
