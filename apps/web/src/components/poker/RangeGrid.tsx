"use client";

import {
  Combos,
  HandStrength,
  type PreflopChart,
  type Range,
} from "@holdem/poker-engine";
import { useEffect, useRef, useState } from "react";

type RangeGridProps =
  | {
      mode: "edit";
      range: Range;
      paintWeight: number;
      onChange: (next: Range) => void;
    }
  | {
      mode: "chart";
      chart: PreflopChart;
    };

const CELLS = Array.from({ length: 169 }, (_, idx) => {
  const row = Math.floor(idx / 13);
  const col = idx % 13;
  return {
    cls: Combos.classIndex(row, col),
    row,
    col,
    label: Combos.classLabel(Combos.classIndex(row, col)),
  };
});

export function RangeGrid(props: RangeGridProps) {
  const [hoveredCls, setHoveredCls] = useState<number | null>(null);
  const draggingRef = useRef<{ active: boolean; targetWeight: number }>({
    active: false,
    targetWeight: 1,
  });
  const lastPaintedClsRef = useRef<number | null>(null);
  const rangeRef = useRef<Range | null>(
    props.mode === "edit" ? props.range : null
  );

  if (props.mode === "edit") {
    rangeRef.current = props.range;
  }

  useEffect(() => {
    const endDrag = () => {
      draggingRef.current.active = false;
      lastPaintedClsRef.current = null;
    };
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
    return () => {
      window.removeEventListener("pointerup", endDrag);
      window.removeEventListener("pointercancel", endDrag);
    };
  }, []);

  const applyCell = (cls: number, weight: number) => {
    if (props.mode !== "edit" || !rangeRef.current) return;
    const next = rangeRef.current.copy();
    next.setClass(cls, weight);
    rangeRef.current = next;
    props.onChange(next);
  };

  const handlePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    cls: number
  ) => {
    setHoveredCls(cls);
    if (props.mode !== "edit") return;
    e.preventDefault();
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const isRight = e.button === 2;
    const currentW = props.range.classWeight(cls);
    const shouldErase = isRight || currentW >= props.paintWeight - 0.05;
    const targetWeight = shouldErase ? 0.0 : props.paintWeight;
    draggingRef.current = { active: true, targetWeight };
    lastPaintedClsRef.current = cls;
    applyCell(cls, targetWeight);
  };

  const handlePointerEnter = (cls: number) => {
    setHoveredCls(cls);
    if (props.mode === "edit" && draggingRef.current.active && cls !== lastPaintedClsRef.current) {
      lastPaintedClsRef.current = cls;
      applyCell(cls, draggingRef.current.targetWeight);
    }
  };

  const handleGridPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const hit = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest<HTMLElement>("[data-cls]");
    if (!hit) return;
    const cls = Number(hit.dataset.cls);
    if (!Number.isFinite(cls)) return;
    setHoveredCls(cls);
    if (
      props.mode === "edit" &&
      draggingRef.current.active &&
      cls !== lastPaintedClsRef.current
    ) {
      lastPaintedClsRef.current = cls;
      applyCell(cls, draggingRef.current.targetWeight);
    }
  };

  const hoveredInfo =
    hoveredCls !== null
      ? (() => {
          const label = Combos.classLabel(hoveredCls);
          const combos = Combos.comboCount(hoveredCls);
          const eq1 = (HandStrength.equityVsRandom(hoveredCls) * 100).toFixed(1);
          if (props.mode === "chart") {
            const r = props.chart.raise[hoveredCls] * 100;
            const c = props.chart.call[hoveredCls] * 100;
            const f = props.chart.fold(hoveredCls) * 100;
            return {
              label,
              combos,
              eq1,
              detail: `Raise ${r.toFixed(0)}% · Call ${c.toFixed(0)}% · Fold ${f.toFixed(0)}%`,
            };
          }
          const w = props.range.classWeight(hoveredCls);
          return {
            label,
            combos,
            eq1,
            detail: `Weight ${(w * 100).toFixed(0)}% (${(w * combos).toFixed(1)} combos)`,
          };
        })()
      : null;

  return (
    <div className="space-y-2">
      <div
        className={`no-callout mx-auto grid aspect-square w-full max-w-[540px] select-none grid-cols-13 gap-[2px] rounded-lg border border-[var(--border)] bg-[#0f1318] p-1 ${
          props.mode === "edit" ? "touch-none" : ""
        }`}
        onPointerMove={handleGridPointerMove}
        onPointerLeave={() => setHoveredCls(null)}
        onContextMenu={(e) => {
          if (props.mode === "edit") e.preventDefault();
        }}
      >
        {CELLS.map(({ cls, row, col, label }) => {
          const baseBg =
            row === col
              ? "#2a313e"
              : row < col
                ? "#222934"
                : "#1c212a";

          let raisePct = 0;
          let callPct = 0;
          let editWeight = 0;
          let isActive = false;

          if (props.mode === "chart") {
            raisePct = props.chart.raise[cls] * 100;
            callPct = props.chart.call[cls] * 100;
            isActive = raisePct + callPct > 25;
          } else {
            editWeight = props.range.classWeight(cls);
            isActive = editWeight > 0.25;
          }

          return (
            <button
              key={cls}
              type="button"
              data-cls={cls}
              onPointerDown={(e) => handlePointerDown(e, cls)}
              onPointerEnter={() => handlePointerEnter(cls)}
              onFocus={() => setHoveredCls(cls)}
              onKeyDown={(e) => {
                if (props.mode === "edit" && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  const cur = props.range.classWeight(cls);
                  applyCell(cls, cur >= props.paintWeight - 0.05 ? 0 : props.paintWeight);
                }
              }}
              onContextMenu={(e) => {
                if (props.mode === "edit") e.preventDefault();
              }}
              className={`relative flex items-center justify-center overflow-hidden rounded-[3px] text-[8px] font-bold leading-none tracking-tighter transition-shadow sm:text-[10px] sm:tracking-normal md:text-[11px] ${
                isActive ? "text-white" : "text-[var(--text-muted)]"
              } ${
                hoveredCls === cls
                  ? "z-10 ring-1 ring-white/80"
                  : ""
              } ${props.mode === "edit" ? "cursor-crosshair" : "cursor-default"}`}
              style={{ backgroundColor: baseBg }}
              aria-label={
                props.mode === "chart"
                  ? `${label}: Raise ${(props.chart.raise[cls] * 100).toFixed(0)}%, Call ${(props.chart.call[cls] * 100).toFixed(0)}%`
                  : `${label}: ${(editWeight * 100).toFixed(0)}% weight`
              }
            >
              {props.mode === "chart" ? (
                <>
                  {raisePct > 0.1 && (
                    <span
                      className="pointer-events-none absolute inset-y-0 left-0 bg-[#d04848]"
                      style={{ width: `${raisePct}%` }}
                    />
                  )}
                  {callPct > 0.1 && (
                    <span
                      className="pointer-events-none absolute inset-y-0 bg-[#30a86a]"
                      style={{
                        left: `${raisePct}%`,
                        width: `${Math.min(100 - raisePct, callPct)}%`,
                      }}
                    />
                  )}
                </>
              ) : (
                editWeight > 0.001 && (
                  <span
                    className="pointer-events-none absolute inset-0"
                    style={{
                      backgroundColor:
                        editWeight >= 0.99
                          ? "#3898ec"
                          : `rgba(56, 152, 236, ${0.28 + 0.72 * editWeight})`,
                    }}
                  />
                )
              )}
              <span className="relative z-10 drop-shadow-[0_1px_1px_rgba(0,0,0,0.65)]">
                {label}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mx-auto flex min-h-7 max-w-[540px] flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border)] bg-[var(--panel-alt)]/70 px-3 py-1.5 text-xs">
        {hoveredInfo ? (
          <>
            <span className="font-mono font-semibold text-white">
              {hoveredInfo.label}{" "}
              <span className="font-sans font-normal text-[var(--text-muted)]">
                ({hoveredInfo.combos} combos)
              </span>
            </span>
            <span className="font-mono text-[var(--text)] tabular-nums">
              {hoveredInfo.detail}
            </span>
            <span className="font-mono text-[var(--gold)] tabular-nums">
              Eq vs rnd: {hoveredInfo.eq1}%
            </span>
          </>
        ) : (
          <span className="text-[var(--text-muted)]">
            {props.mode === "edit"
              ? "Tap or hover a hand · Drag to paint · Right-click to erase"
              : "Tap or hover any cell to inspect exact Raise / Call / Fold frequencies"}
          </span>
        )}
      </div>
    </div>
  );
}
