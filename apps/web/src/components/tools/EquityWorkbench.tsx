"use client";

import {
  BoardTextureAnalyzer,
  Card,
  Combos,
  type EquityResultData,
  HandSpec,
  PreflopCharts,
  Range,
} from "@holdem/poker-engine";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CardPickerModal } from "../poker/CardPickerModal";
import { CategoryBars } from "../poker/CategoryBars";
import { CardStrip } from "../poker/PlayingCard";
import { RangeGrid } from "../poker/RangeGrid";
import { ToolsSubnav } from "./ToolsSubnav";
import { runEquityWorker } from "@/lib/pokerWorkerClient";
import {
  loadSavedRanges,
  saveCustomRange,
  type SavedRangeRecord,
} from "@/lib/sessionDb";

const DEFAULT_PLAYERS = ["AsKd", "QQ, JJ, TT, AKs, AQs, AJs, KQs"];
const WEIGHT_PRESETS = [1, 0.75, 0.5, 0.25] as const;
const ITER_OPTIONS = [5000, 10000, 25000, 50000, 100000] as const;
const CHART_PRESETS = [
  { label: "6-max UTG RFI", pos: "UTG" },
  { label: "6-max HJ RFI", pos: "HJ" },
  { label: "6-max CO RFI", pos: "CO" },
  { label: "6-max BTN RFI", pos: "BTN" },
  { label: "6-max SB RFI", pos: "SB" },
] as const;

type PickerTarget =
  | { kind: "board" }
  | { kind: "dead" }
  | { kind: "player"; index: number }
  | null;

interface ComputedMeta {
  names: string[];
  labels: string[];
  result: EquityResultData;
}

function parseCardsSafe(text: string): string[] {
  try {
    return Card.parseList(text).map((c) => c.toString());
  } catch {
    return [];
  }
}

function rangeFromInput(text: string): Range {
  const t = text.trim();
  if (!t) return Range.empty();
  try {
    const spec = HandSpec.parse(t);
    if (spec.isFixed()) {
      const r = Range.empty();
      for (let c = 0; c < Combos.COUNT; c++) {
        if (
          Combos.MASK_LO[c] === spec.fixedLo &&
          Combos.MASK_HI[c] === spec.fixedHi
        ) {
          r.set(c, 1.0);
          break;
        }
      }
      return r;
    }
    return spec.range!;
  } catch {
    return Range.empty();
  }
}

function comboBadge(text: string): { text: string; invalid: boolean } {
  const t = text.trim();
  if (!t) return { text: "", invalid: false };
  try {
    const spec = HandSpec.parse(t);
    if (spec.isFixed()) {
      return { text: "1 combo", invalid: false };
    }
    const r = spec.range!;
    return {
      text: `${r.combos().toFixed(0)} (${(r.fraction() * 100).toFixed(1)}%)`,
      invalid: false,
    };
  } catch {
    return { text: "invalid", invalid: true };
  }
}

export function EquityWorkbench() {
  const searchParams = useSearchParams();
  const [players, setPlayers] = useState<string[]>(DEFAULT_PLAYERS);
  const [activeIdx, setActiveIdx] = useState(0);
  const [paintWeight, setPaintWeight] = useState<number>(1);
  const [board, setBoard] = useState("");
  const [dead, setDead] = useState("");
  const [iterations, setIterations] = useState<number>(10000);
  const [picker, setPicker] = useState<PickerTarget>(null);

  const [status, setStatus] = useState("Enter 2–9 hands or ranges and click Calculate.");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [computed, setComputed] = useState<ComputedMeta | null>(null);
  const [distPlayer, setDistPlayer] = useState(0);
  const [copied, setCopied] = useState(false);
  const [savedRanges, setSavedRanges] = useState<SavedRangeRecord[]>([]);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<"matchup" | "grid" | "results">("matchup");

  const cancelRef = useRef<(() => void) | null>(null);
  const hydratedRef = useRef(false);

  useEffect(() => {
    void loadSavedRanges().then(setSavedRanges);
  }, []);

  const boardCards = useMemo(() => parseCardsSafe(board), [board]);
  const deadCards = useMemo(() => parseCardsSafe(dead), [dead]);

  const boardTexture = useMemo(() => {
    try {
      const m = Card.maskOf(Card.parseList(board));
      return BoardTextureAnalyzer.analyze(m.lo, m.hi);
    } catch {
      return null;
    }
  }, [board]);

  const activeRange = useMemo(
    () => rangeFromInput(players[activeIdx] ?? ""),
    [players, activeIdx]
  );

  const calculate = useCallback(
    (overridePlayers?: string[], overrideBoard?: string, overrideDead?: string) => {
      const pList = overridePlayers ?? players;
      const bStr = overrideBoard ?? board;
      const dStr = overrideDead ?? dead;

      cancelRef.current?.();
      setErrorMsg(null);

      const nonEmpty: { name: string; input: string }[] = [];
      for (let i = 0; i < pList.length; i++) {
        const t = pList[i].trim();
        if (t) {
          nonEmpty.push({
            name: i === 0 ? "Hero" : `Player ${i + 1}`,
            input: t,
          });
        }
      }

      if (nonEmpty.length < 2) {
        setErrorMsg("Need at least 2 players with hands or ranges.");
        return;
      }

      try {
        for (const row of nonEmpty) {
          HandSpec.parse(row.input);
        }
        const boardCards = Card.parseList(bStr);
        if (boardCards.length > 5) {
          throw new Error("Board cannot have more than 5 cards.");
        }
        const deadCards = Card.parseList(dStr);
        const usedIds = new Set<number>();
        for (const c of boardCards) {
          usedIds.add(c.id);
        }
        for (const c of deadCards) {
          if (usedIds.has(c.id)) {
            throw new Error(`Card ${c.toString()} appears on both board and dead cards.`);
          }
          usedIds.add(c.id);
        }
        for (const row of nonEmpty) {
          const spec = HandSpec.parse(row.input);
          if (spec.isFixed()) {
            const hc = Card.fromMask(spec.fixedLo, spec.fixedHi);
            for (const c of hc) {
              if (usedIds.has(c.id)) {
                throw new Error(`Card ${c.toString()} conflicts with another hand, board, or dead card.`);
              }
              usedIds.add(c.id);
            }
          }
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Invalid input");
        return;
      }

      const names = nonEmpty.map((x) => x.name);
      const inputs = nonEmpty.map((x) => x.input);

      setRunning(true);
      setProgress(null);
      setStatus("Calculating...");
      if (!overridePlayers) {
        setMobileTab("results");
      }

      const { promise, cancel } = runEquityWorker(
        {
          players: inputs,
          board: bStr,
          dead: dStr,
          iterations,
          progressInterval: Math.max(2500, Math.floor(iterations / 8)),
        },
        (partial, done, total) => {
          setProgress({ done, total });
          setComputed({ names, labels: inputs, result: partial });
          setStatus(
            `Sampling Monte Carlo... ${done.toLocaleString()} / ${total.toLocaleString()}`
          );
        }
      );

      cancelRef.current = cancel;

      promise
        .then((res) => {
          setRunning(false);
          setProgress(null);
          setComputed({ names, labels: inputs, result: res });
          setDistPlayer((prev) => (prev < res.equity.length ? prev : 0));
          setStatus(
            res.exact
              ? `Exact enumeration complete (${res.samples.toLocaleString()} runouts).`
              : `Monte Carlo complete (${res.samples.toLocaleString()} samples).`
          );
        })
        .catch((err) => {
          setRunning(false);
          setProgress(null);
          setErrorMsg(err instanceof Error ? err.message : String(err));
          setStatus("Calculation failed.");
        });
    },
    [players, board, dead, iterations]
  );

  // Hydrate from URL query params (keyed on query string so StrictMode & client navigations work cleanly)
  const searchKey = searchParams.toString();
  useEffect(() => {
    const params = new URLSearchParams(searchKey);
    const pCombined = params.get("p");
    const indexed: string[] = [];
    for (let i = 0; i < 9; i++) {
      const val = params.get(`p${i}`);
      if (val !== null) indexed.push(val);
    }

    const urlPlayers = pCombined
      ? pCombined.split("|").map((s) => s.trim()).filter(Boolean).slice(0, 9)
      : indexed.filter(Boolean).slice(0, 9);

    const urlBoard = params.get("b") ?? "";
    const urlDead = params.get("d") ?? "";

    if (urlPlayers.length >= 2) {
      setPlayers(urlPlayers);
      setBoard(urlBoard);
      setDead(urlDead);
      calculate(urlPlayers, urlBoard, urlDead);
    }

    return () => {
      cancelRef.current?.();
      cancelRef.current = null;
      setRunning(false);
    };
  }, [searchKey, calculate]);

  const updatePlayer = (idx: number, val: string) => {
    setPlayers((prev) => {
      const next = prev.slice();
      next[idx] = val;
      return next;
    });
  };

  const addPlayer = () => {
    setPlayers((prev) => (prev.length >= 9 ? prev : [...prev, ""]));
  };

  const removePlayer = (idx: number) => {
    if (players.length <= 2) return;
    const next = players.filter((_, i) => i !== idx);
    setPlayers(next);
    setActiveIdx((cur) => {
      if (idx < cur) return Math.max(0, cur - 1);
      return Math.min(cur, next.length - 1);
    });
  };

  const applyPreset = (nextPlayers: string[], nextBoard: string) => {
    setPlayers(nextPlayers);
    setBoard(nextBoard);
    setDead("");
    setActiveIdx(0);
    calculate(nextPlayers, nextBoard, "");
  };

  const handleCopyShareLink = async () => {
    const url = new URL(window.location.href);
    url.search = "";
    url.searchParams.set("p", players.map((s) => s.trim()).join("|"));
    if (board.trim()) url.searchParams.set("b", board.trim());
    if (dead.trim()) url.searchParams.set("d", dead.trim());
    const shareUrl = url.toString();
    window.history.replaceState(null, "", shareUrl);
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  // Compute disabled cards for picker modal (prevent duplicates across fixed slots)
  const pickerDisabled = useMemo(() => {
    if (!picker) return [];
    const used: string[] = [];
    if (picker.kind !== "board") used.push(...boardCards);
    if (picker.kind !== "dead") used.push(...deadCards);
    players.forEach((p, idx) => {
      if (picker.kind === "player" && picker.index === idx) return;
      try {
        const sp = HandSpec.parse(p);
        if (sp.isFixed()) {
          used.push(...Card.fromMask(sp.fixedLo, sp.fixedHi).map((c) => c.toString()));
        }
      } catch {
        // Ignore non-fixed/invalid
      }
    });
    return used;
  }, [picker, boardCards, deadCards, players]);

  const pickerInitial = useMemo(() => {
    if (!picker) return [];
    if (picker.kind === "board") return boardCards;
    if (picker.kind === "dead") return deadCards;
    try {
      const sp = HandSpec.parse(players[picker.index] ?? "");
      if (sp.isFixed()) {
        return Card.fromMask(sp.fixedLo, sp.fixedHi).map((c) => c.toString());
      }
    } catch {
      // Ignore
    }
    return [];
  }, [picker, boardCards, deadCards, players]);

  const catFreqs = useMemo(() => {
    if (!computed || !computed.result.categoryCounts[distPlayer]) {
      return new Array<number>(9).fill(0);
    }
    const counts = computed.result.categoryCounts[distPlayer];
    const samples = computed.result.samples || 1;
    return counts.map((c) => c / samples);
  }, [computed, distPlayer]);

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <ToolsSubnav />

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white sm:text-3xl">
            Equity &amp; Range Calculator
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)] sm:text-sm">
            2–9 players with exact enumeration or Web Worker Monte Carlo sampling and full blocker removal.
          </p>
        </div>
        <button
          type="button"
          onClick={handleCopyShareLink}
          className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--panel-alt)] sm:px-3.5 sm:py-2"
        >
          <span>{copied ? "✓ Copied Link" : "Copy Share Link"}</span>
        </button>
      </div>

      {/* Mobile 3-tab switcher */}
      <div
        className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-1 lg:hidden"
        role="tablist"
        aria-label="Equity sections"
      >
        {(
          [
            { id: "matchup", label: "Matchup" },
            { id: "grid", label: "13×13 Grid" },
            { id: "results", label: "Results" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={mobileTab === tab.id}
            onClick={() => setMobileTab(tab.id)}
            className={`rounded-lg py-2 text-xs font-semibold transition-all ${
              mobileTab === tab.id
                ? "bg-[var(--panel-alt)] text-white shadow-sm ring-1 ring-white/10"
                : "text-[var(--text-muted)]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Top Split: Controls + Interactive 13x13 Grid */}
      <div className="grid min-w-0 gap-4 sm:gap-5 lg:grid-cols-12">
        {/* Left column */}
        <div
          className={`min-w-0 space-y-4 sm:space-y-5 lg:col-span-6 lg:block ${
            mobileTab === "matchup" ? "block" : "hidden"
          }`}
        >
          {/* Players Card */}
          <section className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Players (2–9) · Cards or Weighted Range
              </h2>
              <button
                type="button"
                onClick={addPlayer}
                disabled={players.length >= 9}
                className="rounded-md border border-[var(--border)] bg-[var(--panel-alt)] px-2.5 py-1 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-40"
              >
                + Add Player
              </button>
            </div>

            <div className="space-y-2">
              {players.map((val, idx) => {
                const badge = comboBadge(val);
                const isActive = activeIdx === idx;
                return (
                  <div
                    key={idx}
                    className={`flex flex-wrap items-center gap-2 rounded-lg border p-2.5 transition-all sm:flex-nowrap ${
                      isActive
                        ? "border-[var(--accent)]/80 bg-[var(--panel-alt)]/90 ring-1 ring-[var(--accent)]/35"
                        : "border-[var(--border)]/60 bg-[var(--bg)]/50 hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <span
                      className={`w-12 shrink-0 text-xs font-bold ${
                        idx === 0 ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
                      }`}
                    >
                      {idx === 0 ? "Hero" : `P${idx + 1}`}
                    </span>

                    <input
                      type="text"
                      value={val}
                      onFocus={() => setActiveIdx(idx)}
                      onChange={(e) => updatePlayer(idx, e.target.value)}
                      placeholder="e.g. AsKd or QQ+, AKs"
                      className="min-w-0 flex-1 rounded-md border border-[var(--border)] bg-[var(--panel-alt)] px-3 py-2 font-mono text-[13px] text-white placeholder:text-[var(--text-muted)]/50 focus:border-[var(--accent)] focus:outline-none"
                    />

                    <span
                      className={`w-20 shrink-0 text-right font-mono text-[11px] tabular-nums ${
                        badge.invalid ? "text-[var(--red)]" : "text-[var(--text-muted)]"
                      }`}
                    >
                      {badge.text}
                    </span>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setPicker({ kind: "player", index: idx })}
                        className="rounded border border-[var(--border)] bg-[var(--panel)] px-2 py-1 text-[11px] text-[var(--text)] hover:border-[var(--accent)]"
                        title="Pick 2 exact cards"
                      >
                        Cards
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveIdx(idx);
                          setMobileTab("grid");
                        }}
                        className={`rounded border px-2 py-1 text-[11px] font-medium ${
                          isActive
                            ? "border-[var(--accent)] bg-[var(--accent)]/20 text-[var(--accent)]"
                            : "border-[var(--border)] bg-[var(--panel)] text-[var(--text-muted)] hover:text-white"
                        }`}
                      >
                        Grid
                      </button>
                      {idx >= 2 && (
                        <button
                          type="button"
                          onClick={() => removePlayer(idx)}
                          className="rounded border border-[var(--border)] px-1.5 py-1 text-[11px] text-[var(--text-muted)] hover:border-[var(--red)] hover:text-[var(--red)]"
                          title="Remove player"
                          aria-label={`Remove Player ${idx + 1}`}
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Board, Dead Cards & Simulation */}
          <section className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-4">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Board, Dead Cards &amp; Simulation
            </h2>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <label className="w-12 shrink-0 text-xs font-medium text-[var(--text-muted)]">
                  Board
                </label>
                <input
                  type="text"
                  value={board}
                  onChange={(e) => setBoard(e.target.value)}
                  placeholder="e.g. 9s8s2c"
                  className="min-w-[120px] flex-1 rounded-md border border-[var(--border)] bg-[var(--panel-alt)] px-3 py-2 font-mono text-[13px] text-white placeholder:text-[var(--text-muted)]/50 focus:border-[var(--accent)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setPicker({ kind: "board" })}
                  className="rounded-md border border-[var(--border)] bg-[var(--panel-alt)] px-2.5 py-1.5 text-xs text-[var(--text)] hover:border-[var(--accent)]"
                >
                  Pick...
                </button>
                <button
                  type="button"
                  onClick={() => setBoard("")}
                  className="rounded-md border border-[var(--border)] px-2.5 py-1.5 text-xs text-[var(--text-muted)] hover:text-white"
                >
                  Clear
                </button>
              </div>

              <CardStrip
                cards={boardCards}
                slots={5}
                size="sm"
                onSlotClick={() => setPicker({ kind: "board" })}
                className="sm:pl-15"
              />

              <div className="flex flex-wrap items-center gap-3">
                <label className="w-12 shrink-0 text-xs font-medium text-[var(--text-muted)]">
                  Dead
                </label>
                <input
                  type="text"
                  value={dead}
                  onChange={(e) => setDead(e.target.value)}
                  placeholder="Optional removed cards"
                  className="min-w-[120px] flex-1 rounded-md border border-[var(--border)] bg-[var(--panel-alt)] px-2.5 py-1.5 font-mono text-xs text-white placeholder:text-[var(--text-muted)]/50 focus:border-[var(--accent)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setPicker({ kind: "dead" })}
                  className="rounded-md border border-[var(--border)] bg-[var(--panel-alt)] px-2.5 py-1.5 text-xs text-[var(--text)] hover:border-[var(--accent)]"
                >
                  Pick...
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <label className="w-12 shrink-0 text-xs font-medium text-[var(--text-muted)]">
                  MC Iters
                </label>
                <select
                  value={iterations}
                  onChange={(e) => setIterations(Number(e.target.value))}
                  className="rounded-md border border-[var(--border)] bg-[var(--panel-alt)] px-2.5 py-1.5 font-mono text-xs text-white focus:border-[var(--accent)] focus:outline-none"
                >
                  {ITER_OPTIONS.map((n) => (
                    <option key={n} value={n}>
                      {n.toLocaleString()}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => calculate()}
                  className="ml-auto rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2c86d6]"
                >
                  {running ? "Recalculate" : "Calculate Equity"}
                </button>
                {running && (
                  <button
                    type="button"
                    onClick={() => {
                      cancelRef.current?.();
                      setRunning(false);
                      setProgress(null);
                      setStatus("Cancelled.");
                    }}
                    className="rounded-lg border border-[var(--red)]/60 bg-[var(--red)]/10 px-3 py-2 text-xs font-semibold text-[var(--red)] hover:bg-[var(--red)]/20"
                  >
                    Cancel
                  </button>
                )}
              </div>

              {progress && (
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--panel-alt)]">
                  <div
                    className="h-full bg-[var(--accent)] transition-[width] duration-100"
                    style={{
                      width: `${Math.min(100, (progress.done / Math.max(1, progress.total)) * 100)}%`,
                    }}
                  />
                </div>
              )}

              <div className="text-xs">
                {errorMsg ? (
                  <span className="text-[var(--red)]">Error: {errorMsg}</span>
                ) : (
                  <span className="text-[var(--text-muted)]">{status}</span>
                )}
              </div>
            </div>

            {/* Quick Presets */}
            <div className="flex flex-wrap gap-1.5 border-t border-[var(--border)] pt-3">
              <span className="mr-1 self-center text-[11px] font-medium text-[var(--text-muted)]">
                Presets:
              </span>
              <button
                type="button"
                onClick={() => applyPreset(["AsAh", "KcKd"], "")}
                className="rounded border border-[var(--border)] bg-[var(--panel-alt)] px-2 py-1 text-[11px] text-[var(--text)] hover:border-[var(--accent)]"
              >
                AA vs KK
              </button>
              <button
                type="button"
                onClick={() => applyPreset(["AsKs", "2c2d"], "")}
                className="rounded border border-[var(--border)] bg-[var(--panel-alt)] px-2 py-1 text-[11px] text-[var(--text)] hover:border-[var(--accent)]"
              >
                AKs vs 22
              </button>
              <button
                type="button"
                onClick={() => applyPreset(["AsTs", "KdKh"], "9s8s2c")}
                className="rounded border border-[var(--border)] bg-[var(--panel-alt)] px-2 py-1 text-[11px] text-[var(--text)] hover:border-[var(--accent)]"
              >
                AsTs vs KK (Flop)
              </button>
              <button
                type="button"
                onClick={() => applyPreset(["AhQh", "top 20%"], "")}
                className="rounded border border-[var(--border)] bg-[var(--panel-alt)] px-2 py-1 text-[11px] text-[var(--text)] hover:border-[var(--accent)]"
              >
                Hero vs Top 20%
              </button>
            </div>

            {/* Board Texture */}
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 p-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--text)]">
                  Board Texture
                </span>
                {boardTexture && boardTexture.cards > 0 ? (
                  <span className="font-mono text-[var(--gold)] tabular-nums">
                    {boardTexture.label} · {boardTexture.suitText} · Wetness{" "}
                    {boardTexture.wetness}/100
                  </span>
                ) : (
                  <span className="text-[var(--text-muted)]">
                    Preflop (no board cards)
                  </span>
                )}
              </div>
              {boardTexture && boardTexture.cards > 0 && (
                <>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--panel-alt)]">
                    <div
                      className="h-full transition-[width] duration-200"
                      style={{
                        width: `${boardTexture.wetness}%`,
                        backgroundColor:
                          boardTexture.wetness < 25
                            ? "var(--green)"
                            : boardTexture.wetness < 50
                              ? "var(--gold)"
                              : boardTexture.wetness < 75
                                ? "var(--orange)"
                                : "var(--red)",
                      }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-[var(--text-muted)]">
                    {boardTexture.advice}
                  </p>
                </>
              )}
            </div>
          </section>
        </div>

        {/* Right column: Interactive 13x13 Range Grid */}
        <section
          className={`card-surface min-w-0 rounded-xl p-2.5 sm:p-4 lg:col-span-6 lg:block ${
            mobileTab === "grid" ? "block" : "hidden"
          }`}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              <span>Range Grid</span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent)]/40 bg-[var(--accent)]/15 px-2 py-0.5 text-[11px] font-bold normal-case text-[var(--accent)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                Editing {activeIdx === 0 ? "Hero" : `Player ${activeIdx + 1}`}
              </span>
            </h2>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setSaveOpen((v) => !v);
                  setSaveNotice(null);
                }}
                className="rounded-md border border-[var(--border)] bg-[var(--panel-alt)] px-2 py-1 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)]"
              >
                Save Range
              </button>
              <select
                defaultValue=""
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) return;
                  if (val.startsWith("chart:")) {
                    const pos = val.slice(6);
                    const notation = PreflopCharts.rfiChart(6, pos)
                      .raiseRange()
                      .toNotation();
                    updatePlayer(activeIdx, notation);
                  } else if (val.startsWith("saved:")) {
                    const id = val.slice(6);
                    const found = savedRanges.find((r) => r.id === id);
                    if (found) updatePlayer(activeIdx, found.notation);
                  }
                  e.target.value = "";
                }}
                className="rounded-md border border-[var(--border)] bg-[var(--panel-alt)] px-2 py-1 text-[11px] text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="">Load Chart / Saved...</option>
                <optgroup label="6-Max GTO Charts">
                  {CHART_PRESETS.map((cp) => (
                    <option key={cp.pos} value={`chart:${cp.pos}`}>
                      {cp.label}
                    </option>
                  ))}
                </optgroup>
                {savedRanges.length > 0 && (
                  <optgroup label="Saved Ranges">
                    {savedRanges.map((sr) => (
                      <option key={sr.id} value={`saved:${sr.id}`}>
                        {sr.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>
          </div>

          {saveOpen && (
            <form
              className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-[var(--accent)]/40 bg-[var(--bg)]/60 p-2"
              onSubmit={(e) => {
                e.preventDefault();
                const name = saveName.trim();
                const notation = (players[activeIdx] ?? "").trim();
                if (!name || !notation) return;
                try {
                  const parsed = Range.parse(notation);
                  if (parsed.isEmpty()) {
                    throw new Error("Range is empty.");
                  }
                } catch (err) {
                  setErrorMsg(
                    `Cannot save invalid range: ${err instanceof Error ? err.message : String(err)}`
                  );
                  return;
                }
                void saveCustomRange(name, notation).then(async () => {
                  setSavedRanges(await loadSavedRanges());
                  setSaveName("");
                  setSaveOpen(false);
                  setSaveNotice(`Saved "${name}" to browser storage.`);
                  setTimeout(() => setSaveNotice(null), 2200);
                });
              }}
            >
              <input
                type="text"
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                placeholder="Range name (e.g. BTN 3-Bet Value)"
                className="min-w-0 flex-1 rounded border border-[var(--border)] bg-[var(--panel-alt)] px-2 py-1 text-xs text-white placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!saveName.trim() || !(players[activeIdx] ?? "").trim()}
                className="rounded bg-[var(--accent)] px-3 py-1 text-xs font-semibold text-white hover:bg-[#2c86d6] disabled:opacity-40"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setSaveOpen(false)}
                className="rounded border border-[var(--border)] px-2 py-1 text-xs text-[var(--text-muted)] hover:text-white"
              >
                Cancel
              </button>
            </form>
          )}
          {saveNotice && (
            <div className="mb-2 text-center text-[11px] font-medium text-[var(--green)]">
              {saveNotice}
            </div>
          )}

          <RangeGrid
            mode="edit"
            range={activeRange}
            paintWeight={paintWeight}
            onChange={(next) => updatePlayer(activeIdx, next.toNotation())}
          />

          <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
            <span className="mr-1 text-[11px] text-[var(--text-muted)]">
              Weight:
            </span>
            {WEIGHT_PRESETS.map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setPaintWeight(w)}
                className={`rounded border px-2 py-1 font-mono text-[11px] font-medium ${
                  paintWeight === w
                    ? "border-[var(--accent)] bg-[var(--accent)]/20 text-[var(--accent)]"
                    : "border-[var(--border)] bg-[var(--panel-alt)] text-[var(--text-muted)] hover:text-white"
                }`}
              >
                {Math.round(w * 100)}%
              </button>
            ))}
            <span className="mx-1 h-4 w-px bg-[var(--border)]" />
            <button
              type="button"
              onClick={() => updatePlayer(activeIdx, "random")}
              className="rounded border border-[var(--border)] bg-[var(--panel-alt)] px-2 py-1 text-[11px] text-[var(--text)] hover:border-[var(--accent)]"
            >
              All
            </button>
            <button
              type="button"
              onClick={() => updatePlayer(activeIdx, "")}
              className="rounded border border-[var(--border)] bg-[var(--panel-alt)] px-2 py-1 text-[11px] text-[var(--text)] hover:border-[var(--red)]"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => updatePlayer(activeIdx, "top 15%")}
              className="rounded border border-[var(--border)] bg-[var(--panel-alt)] px-2 py-1 text-[11px] text-[var(--text)] hover:border-[var(--accent)]"
            >
              Top 15%
            </button>
            <button
              type="button"
              onClick={() => updatePlayer(activeIdx, "top 30%")}
              className="rounded border border-[var(--border)] bg-[var(--panel-alt)] px-2 py-1 text-[11px] text-[var(--text)] hover:border-[var(--accent)]"
            >
              Top 30%
            </button>
          </div>
        </section>
      </div>

      {/* Bottom Split: Equity Results + Category Distribution */}
      <div
        className={`grid min-w-0 gap-4 sm:gap-5 lg:grid-cols-12 lg:grid ${
          mobileTab === "results" ? "grid" : "hidden"
        }`}
      >
        <section className="min-w-0 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--panel)] p-3.5 sm:p-4 lg:col-span-7">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Equity Results
          </h2>

          {/* Mobile stacked equity cards */}
          <div className="space-y-2 md:hidden">
            {computed ? (
              (() => {
                const maxEq = Math.max(...computed.result.equity);
                return computed.result.equity.map((eq, i) => {
                  const pct = eq * 100;
                  const isLeader = eq >= maxEq - 1e-6;
                  const ci = computed.result.exact
                    ? "Exact"
                    : `±${(1.96 * computed.result.stdError[i] * 100).toFixed(2)}%`;
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setDistPlayer(i)}
                      className={`w-full rounded-xl border p-3 text-left transition-colors ${
                        isLeader
                          ? "border-[var(--green)]/50 bg-[var(--green)]/[0.06]"
                          : distPlayer === i
                            ? "border-[var(--accent)]/60 bg-[var(--panel-alt)]"
                            : "border-[var(--border)] bg-[var(--bg)]/60"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                            {isLeader && <span className="text-[var(--gold)]">★</span>}
                            <span>{computed.names[i]}</span>
                          </div>
                          <div className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                            {computed.labels[i]}
                          </div>
                        </div>
                        <div
                          className={`font-mono text-lg font-extrabold tabular-nums ${
                            isLeader ? "text-[#86efac]" : "text-white"
                          }`}
                        >
                          {pct.toFixed(2)}%
                        </div>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#28303e]">
                        <div
                          className="h-full transition-[width] duration-150"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: isLeader
                              ? "var(--green)"
                              : i === 0
                                ? "var(--accent)"
                                : "#64748b",
                          }}
                        />
                      </div>
                      <div className="mt-2 flex flex-wrap gap-3 font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                        <span>Win {(computed.result.win[i] * 100).toFixed(1)}%</span>
                        <span>Tie {(computed.result.tie[i] * 100).toFixed(1)}%</span>
                        <span>{ci}</span>
                      </div>
                    </button>
                  );
                });
              })()
            ) : (
              <div className="py-6 text-center text-xs text-[var(--text-muted)]">
                Run a calculation from Matchup to see equity results.
              </div>
            )}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[520px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] text-[var(--text-muted)]">
                  <th className="pb-2 pr-3 font-semibold">Player</th>
                  <th className="pb-2 pr-3 font-semibold">Hand / Range</th>
                  <th className="pb-2 pr-3 font-semibold">Equity</th>
                  <th className="pb-2 pr-3 text-right font-semibold">±95% CI</th>
                  <th className="pb-2 pr-3 text-right font-semibold">Win</th>
                  <th className="pb-2 pr-3 text-right font-semibold">Tie</th>
                  <th className="pb-2 text-right font-semibold">Method</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]/50">
                {computed ? (
                  (() => {
                    const maxEq = Math.max(...computed.result.equity);
                    return computed.result.equity.map((eq, i) => {
                      const pct = eq * 100;
                      const isLeader = eq >= maxEq - 1e-6;
                      const ci = computed.result.exact
                        ? "Exact"
                        : `±${(1.96 * computed.result.stdError[i] * 100).toFixed(2)}%`;
                      return (
                        <tr
                          key={i}
                          className={`cursor-pointer transition-colors hover:bg-[var(--panel-alt)]/60 ${
                            isLeader ? "bg-[var(--green)]/[0.06]" : ""
                          }`}
                          onClick={() => setDistPlayer(i)}
                        >
                          <td
                            className={`py-2.5 pr-3 font-semibold ${
                              i === 0 ? "text-[var(--accent)]" : "text-[var(--text)]"
                            }`}
                          >
                            {isLeader && (
                              <span className="mr-1 text-[var(--gold)]" title="Highest equity">
                                ★
                              </span>
                            )}
                            {computed.names[i]}
                          </td>
                          <td
                            className="max-w-[160px] truncate py-2.5 pr-3 font-mono text-[11px] text-[var(--text-muted)]"
                            title={computed.labels[i]}
                          >
                            {computed.labels[i]}
                          </td>
                          <td className="w-40 py-2.5 pr-3">
                            <div className="flex items-center gap-2">
                              <span
                                className={`w-14 font-mono tabular-nums ${
                                  isLeader
                                    ? "font-extrabold text-[#86efac]"
                                    : "font-bold text-white"
                                }`}
                              >
                                {pct.toFixed(2)}%
                              </span>
                              <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#28303e]">
                                <div
                                  className="h-full transition-[width] duration-150"
                                  style={{
                                    width: `${pct}%`,
                                    backgroundColor: isLeader
                                      ? "var(--green)"
                                      : i === 0
                                        ? "var(--accent)"
                                        : "#64748b",
                                  }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono text-[var(--text-muted)] tabular-nums">
                            {ci}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono text-[var(--text)] tabular-nums">
                            {(computed.result.win[i] * 100).toFixed(2)}%
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono text-[var(--text-muted)] tabular-nums">
                            {(computed.result.tie[i] * 100).toFixed(2)}%
                          </td>
                          <td className="py-2.5 text-right font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                            {computed.result.exact ? "Exact" : "MC"} (
                            {computed.result.samples.toLocaleString()})
                          </td>
                        </tr>
                      );
                    });
                  })()
                ) : (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-8 text-center text-[var(--text-muted)]"
                    >
                      Click &quot;Calculate Equity&quot; or pick a preset above to run a simulation.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="min-w-0 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-3.5 sm:p-4 lg:col-span-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Showdown Made-Hand Distribution
            </h2>
            {computed && (
              <div className="flex flex-wrap gap-1">
                {computed.names.map((name, i) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setDistPlayer(i)}
                    className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                      distPlayer === i
                        ? "bg-[var(--accent)] text-white"
                        : "bg-[var(--panel-alt)] text-[var(--text-muted)] hover:text-white"
                    }`}
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}
          </div>
          <CategoryBars freqs={catFreqs} />
        </section>
      </div>

      <CardPickerModal
        open={picker !== null}
        title={
          picker?.kind === "board"
            ? "Pick Board Cards (max 5)"
            : picker?.kind === "dead"
              ? "Pick Dead Cards (max 10)"
              : picker?.kind === "player"
                ? `Pick ${picker.index === 0 ? "Hero" : `Player ${picker.index + 1}`} Cards (2)`
                : ""
        }
        initialCards={pickerInitial}
        disabledCards={pickerDisabled}
        maxCards={
          picker?.kind === "board" ? 5 : picker?.kind === "dead" ? 10 : 2
        }
        onApply={(cards) => {
          if (!picker) return;
          const joined = cards.join("");
          if (picker.kind === "board") {
            setBoard(joined);
          } else if (picker.kind === "dead") {
            setDead(joined);
          } else if (picker.kind === "player") {
            updatePlayer(picker.index, joined);
          }
        }}
        onClose={() => setPicker(null)}
      />
    </div>
  );
}
