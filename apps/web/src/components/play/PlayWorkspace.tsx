"use client";

import {
  Advisor,
  BotPlayer,
  BotProfile,
  Card,
  copySettings,
  createDefaultSettings,
  EvMath,
  RangeTracker,
  STREET_INFO,
  Table,
  type Action,
  type ActionType,
  type Advice,
  type AdvisorMode,
  type BotProfileId,
  type DecisionRecord,
  type DecisionSnapshot,
  type GameSettings,
  type HandResult,
  type LegalActions,
  type Street,
} from "@holdem/poker-engine";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { triggerHaptic } from "@/lib/platformBridge";
import { evaluateDecisionWorker } from "@/lib/pokerWorkerClient";
import {
  appendDecision,
  appendHand,
  loadGameSettings,
  saveGameSettings,
} from "@/lib/sessionDb";
import { AdvisorPanel } from "./AdvisorPanel";
import {
  extractTableViewState,
  PokerTableView,
  type TableViewState,
} from "./PokerTableView";
import { SettingsModal } from "./SettingsModal";

const PRESET_NAMES = ["33%", "50%", "75%", "Pot", "Geo", "All-In"] as const;
const SPEED_PRESETS = [
  { label: "Normal", ms: 650 },
  { label: "Fast", ms: 180 },
  { label: "Instant", ms: 20 },
] as const;

interface HeroStatsSnapshot {
  vpipHands: number;
  pfrHands: number;
  sawFlop: number;
  wentToShowdown: number;
  wonAtShowdown: number;
  facedPostflopBet: number;
  foldedToPostflopBet: number;
  postflopBetsRaises: number;
  postflopCalls: number;
}

function captureHeroStats(table: Table): HeroStatsSnapshot {
  const st = table.seat(0).stats;
  return {
    vpipHands: st.vpipHands,
    pfrHands: st.pfrHands,
    sawFlop: st.sawFlop,
    wentToShowdown: st.wentToShowdown,
    wonAtShowdown: st.wonAtShowdown,
    facedPostflopBet: st.facedPostflopBet,
    foldedToPostflopBet: st.foldedToPostflopBet,
    postflopBetsRaises: st.postflopBetsRaises,
    postflopCalls: st.postflopCalls,
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function formatActionDesc(table: Table, a: Action): string {
  switch (a.type) {
    case "POST_SB":
      return `posts SB ${Table.formatBb(a.added)}`;
    case "POST_BB":
      return `posts BB ${Table.formatBb(a.added)}`;
    case "FOLD":
      return "folds";
    case "CHECK":
      return "checks";
    case "CALL":
      return `calls ${Table.formatBb(a.added)}${a.allIn ? " (all-in)" : ""}`;
    case "BET":
      return `bets ${Table.formatBb(a.amountTo)}${a.allIn ? " (all-in)" : ""}`;
    case "RAISE":
      return `raises to ${Table.formatBb(a.amountTo)}${a.allIn ? " (all-in)" : ""}`;
  }
}

export function PlayWorkspace() {
  const searchParams = useSearchParams();

  const tableRef = useRef<Table | null>(null);
  const trackerRef = useRef<RangeTracker>(new RangeTracker());
  const settingsRef = useRef<GameSettings>(createDefaultSettings());
  const heroStatsStartRef = useRef<HeroStatsSnapshot | null>(null);

  const botTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoDealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelWorkerRef = useRef<(() => void) | null>(null);
  const logScrollRef = useRef<HTMLDivElement | null>(null);

  const decisionTokenRef = useRef(0);
  const currentSnapshotRef = useRef<DecisionSnapshot | null>(null);
  const currentAdviceRef = useRef<Advice | null>(null);
  const adviceRevealedRef = useRef(false);
  const pendingHeroRef = useRef<{
    token: number;
    type: ActionType;
    amountTo: number;
  } | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() =>
    createDefaultSettings()
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tableState, setTableState] = useState<TableViewState | null>(null);
  const [banner, setBanner] = useState("");
  const bannerRef = useRef("");
  const [status, setStatus] = useState("Press New Hand to begin.");
  const [legal, setLegal] = useState<LegalActions | null>(null);
  const [raiseTo, setRaiseTo] = useState(0);
  const [raiseBbDraft, setRaiseBbDraft] = useState("");
  const [handRunning, setHandRunning] = useState(false);
  const [logLines, setLogLines] = useState<string[]>([]);
  const [sessionHandsCount, setSessionHandsCount] = useState(0);
  const [sidebarTab, setSidebarTab] = useState<"advisor" | "log">("advisor");
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);

  // Advisor UI state
  const [advSpot, setAdvSpot] = useState("Press New Hand to start.");
  const [advLoading, setAdvLoading] = useState(false);
  const [advAdvice, setAdvAdvice] = useState<Advice | null>(null);
  const [advGraded, setAdvGraded] = useState<DecisionRecord | null>(null);
  const [snapshotForAnalysis, setSnapshotForAnalysis] =
    useState<DecisionSnapshot | null>(null);
  const [canPeek, setCanPeek] = useState(false);

  const initializedRef = useRef(false);

  const clearTimers = useCallback(() => {
    if (botTimerRef.current) {
      clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
    if (autoDealTimerRef.current) {
      clearTimeout(autoDealTimerRef.current);
      autoDealTimerRef.current = null;
    }
    cancelWorkerRef.current?.();
    cancelWorkerRef.current = null;
  }, []);

  const syncView = useCallback((tbl: Table, nextBanner?: string) => {
    const b = nextBanner !== undefined ? nextBanner : bannerRef.current;
    if (nextBanner !== undefined) {
      bannerRef.current = nextBanner;
      setBanner(nextBanner);
    }
    setTableState(extractTableViewState(tbl, settingsRef.current.showBotCards, b));
  }, []);

  const appendLog = useCallback((line: string) => {
    setLogLines((prev) => [...prev.slice(-149), line]);
  }, []);

  const defaultRaiseTarget = useCallback((tbl: Table, la: LegalActions): number => {
    const bb = tbl.bigBlind();
    if (tbl.street() === "PREFLOP") {
      const t = tbl.preflopRaises() === 0 ? Math.round(2.5 * bb) : la.currentBet * 3;
      return clamp(t, la.minRaiseTo, la.maxRaiseTo);
    }
    const potAfter = tbl.totalPot() + la.callAmount;
    return clamp(
      la.currentBet + Math.round(potAfter * 0.5),
      la.minRaiseTo,
      la.maxRaiseTo
    );
  }, []);

  const beginHeroTurnRef = useRef<() => void>(() => {});
  const startNewHandRef = useRef<() => void>(() => {});

  const advanceLoop = useCallback(() => {
    const tbl = tableRef.current;
    if (!tbl) return;
    syncView(tbl);

    if (!tbl.isHandInProgress()) {
      setHandRunning(false);
      setLegal(null);
      if (settingsRef.current.autoDeal) {
        const delay = Math.max(1200, settingsRef.current.botDelayMs * 2);
        autoDealTimerRef.current = setTimeout(() => {
          startNewHandRef.current();
        }, delay);
      }
      return;
    }

    const actor = tbl.actingSeat();
    if (actor < 0) return;

    if (tbl.seat(actor).human) {
      beginHeroTurnRef.current();
    } else {
      setLegal(null);
      setStatus(`Waiting on ${tbl.seat(actor).name}...`);
      const delay = Math.max(20, settingsRef.current.botDelayMs);
      botTimerRef.current = setTimeout(() => {
        if (
          tableRef.current === tbl &&
          tbl.isHandInProgress() &&
          tbl.actingSeat() === actor
        ) {
          const d = BotPlayer.choose(tbl, actor);
          tbl.applyAction(d.type, d.raiseTo);
          advanceLoop();
        }
      }, delay);
    }
  }, [syncView]);

  const beginHeroTurn = useCallback(() => {
    const tbl = tableRef.current;
    if (!tbl) return;
    const la = tbl.legalActions();
    if (!la) return;

    setStatus(
      `Your turn (${tbl.positionOf(0)}) — ${STREET_INFO[tbl.street()].label}`
    );
    setLegal(la);
    if (la.canRaise) {
      setRaiseTo(defaultRaiseTarget(tbl, la));
    }

    const token = ++decisionTokenRef.current;
    const snap = Advisor.snapshot(tbl, trackerRef.current, 0);
    currentSnapshotRef.current = snap;
    setSnapshotForAnalysis(snap);
    currentAdviceRef.current = null;
    pendingHeroRef.current = null;

    const mode = settingsRef.current.advisorMode;
    adviceRevealedRef.current = mode === "LIVE";

    if (mode === "OFF") {
      setAdvLoading(false);
      setCanPeek(false);
      setAdvSpot("Advisor is Off.");
      setAdvAdvice(null);
      setAdvGraded(null);
      return;
    }

    if (mode === "LIVE") {
      setAdvSpot(`Analyzing ${snap.spotLabel}...`);
      setAdvAdvice(null);
      setAdvGraded(null);
      setCanPeek(false);
    } else {
      setAdvSpot(`Your turn — ${snap.spotLabel} (hint hidden)`);
      setCanPeek(false);
    }

    setAdvLoading(true);
    cancelWorkerRef.current?.();
    const { promise, cancel } = evaluateDecisionWorker(
      snap,
      settingsRef.current.equityIterations
    );
    cancelWorkerRef.current = cancel;

    promise
      .then((adv) => {
        if (token === decisionTokenRef.current) {
          setAdvLoading(false);
          currentAdviceRef.current = adv;
          if (adviceRevealedRef.current) {
            setAdvSpot(adv.snapshot.spotLabel);
            setAdvAdvice(adv);
            setAdvGraded(null);
            setCanPeek(false);
          } else if (settingsRef.current.advisorMode === "AFTER_ACTION") {
            setCanPeek(true);
          }
        }
        const pending = pendingHeroRef.current;
        if (pending && pending.token === token) {
          const rec = Advisor.grade(adv, pending.type, pending.amountTo);
          void appendDecision(rec);
          triggerHaptic(
            rec.grade === "BEST" || rec.grade === "GOOD" ? "success" : "warning"
          );
          setAdvSpot(adv.snapshot.spotLabel);
          setAdvAdvice(adv);
          setAdvGraded(rec);
          setCanPeek(false);
          pendingHeroRef.current = null;
        }
      })
      .catch((err) => {
        if (token === decisionTokenRef.current) {
          setAdvLoading(false);
          setAdvSpot(
            `Advisor error: ${err instanceof Error ? err.message : String(err)}`
          );
        }
      });
  }, [defaultRaiseTarget]);

  beginHeroTurnRef.current = beginHeroTurn;

  const rebuildTable = useCallback(
    (nextSettings: GameSettings) => {
      clearTimers();
      const s = copySettings(nextSettings);
      settingsRef.current = s;
      setSettings(s);

      const tbl = new Table(s);
      const tracker = new RangeTracker();
      tbl.addListener(tracker);
      tbl.addListener({
        onHandStart(t) {
          heroStatsStartRef.current = captureHeroStats(t);
          setLogLines([
            `--- Hand #${t.handNumber()} (${t.positionOf(0)}) | BTN: ${t.seat(t.buttonSeat()).name} ---`,
          ]);
        },
        onAction(t, a: Action) {
          const name = t.seat(a.seat).name;
          appendLog(
            `  ${name} (${t.positionOf(a.seat)}) ${formatActionDesc(t, a)}`
          );
        },
        onStreet(t, street: Street) {
          const boardStr = t
            .board()
            .map((c: Card) => c.pretty())
            .join(" ");
          appendLog(`== ${STREET_INFO[street].label}: ${boardStr} ==`);
        },
        onHandEnd(t, res: HandResult) {
          const bb = t.bigBlind();
          const heroNetBb = res.net[0] / bb;
          const heroEvBb = res.evNet[0] / bb;
          const endStats = t.seat(0).stats;
          const startStats = heroStatsStartRef.current;

          void appendHand({
            handNumber: res.handNumber,
            netBb: heroNetBb,
            evNetBb: heroEvBb,
            vpip: startStats ? endStats.vpipHands > startStats.vpipHands : false,
            pfr: startStats ? endStats.pfrHands > startStats.pfrHands : false,
            sawFlop: startStats ? endStats.sawFlop > startStats.sawFlop : false,
            wentToShowdown: startStats
              ? endStats.wentToShowdown > startStats.wentToShowdown
              : false,
            wonAtShowdown: startStats
              ? endStats.wonAtShowdown > startStats.wonAtShowdown
              : false,
            facedPostflopBet: startStats
              ? endStats.facedPostflopBet - startStats.facedPostflopBet
              : 0,
            foldedToPostflopBet: startStats
              ? endStats.foldedToPostflopBet - startStats.foldedToPostflopBet
              : 0,
            postflopBetsRaises: startStats
              ? endStats.postflopBetsRaises - startStats.postflopBetsRaises
              : 0,
            postflopCalls: startStats
              ? endStats.postflopCalls - startStats.postflopCalls
              : 0,
          });
          setSessionHandsCount((c) => c + 1);

          let firstBanner = "";
          for (const aw of res.awards) {
            if (aw.potName === "Uncalled Bet") continue;
            const line = `${t.seat(aw.seat).name} wins ${Table.formatBb(aw.amount)} (${aw.potName})${aw.handDescription ? ` — ${aw.handDescription}` : ""}`;
            appendLog(`  * ${line}`);
            if (!firstBanner) firstBanner = line;
          }
          bannerRef.current = firstBanner;
          setBanner(firstBanner);
          setStatus(
            `Hand #${res.handNumber} complete | You: ${heroNetBb >= 0 ? "+" : ""}${heroNetBb.toFixed(1)} BB (EV ${heroEvBb >= 0 ? "+" : ""}${heroEvBb.toFixed(1)} BB)`
          );
          syncView(t, firstBanner);
        },
      });

      tracker.reset(tbl);
      tableRef.current = tbl;
      trackerRef.current = tracker;
      currentSnapshotRef.current = null;
      currentAdviceRef.current = null;
      pendingHeroRef.current = null;

      setLegal(null);
      setHandRunning(false);
      setAdvLoading(false);
      setAdvAdvice(null);
      setAdvGraded(null);
      setSnapshotForAnalysis(null);
      setCanPeek(false);
      setAdvSpot("Press New Hand to start.");
      setLogLines([]);
      setStatus(
        `${s.numPlayers}-max · ${s.startingStackBb} BB stacks · 0.5/1 blinds`
      );
      syncView(tbl, "");
    },
    [appendLog, clearTimers, syncView]
  );

  const startNewHand = useCallback(() => {
    const tbl = tableRef.current;
    if (!tbl) return;
    clearTimers();
    bannerRef.current = "";
    setBanner("");
    pendingHeroRef.current = null;
    if (!tbl.startHand()) {
      setStatus("Not enough players with chips to deal.");
      return;
    }
    triggerHaptic("light");
    setHandRunning(true);
    advanceLoop();
  }, [advanceLoop, clearTimers]);

  startNewHandRef.current = startNewHand;

  const heroAct = useCallback(
    (type: ActionType, amountTo: number) => {
      const tbl = tableRef.current;
      if (!tbl || !tbl.isHandInProgress() || tbl.actingSeat() !== 0) return;

      if (
        settingsRef.current.advisorMode !== "OFF" &&
        currentSnapshotRef.current
      ) {
        if (currentAdviceRef.current) {
          const rec = Advisor.grade(currentAdviceRef.current, type, amountTo);
          void appendDecision(rec);
          triggerHaptic(
            rec.grade === "BEST" || rec.grade === "GOOD" ? "success" : "warning"
          );
          setAdvSpot(currentAdviceRef.current.snapshot.spotLabel);
          setAdvAdvice(currentAdviceRef.current);
          setAdvGraded(rec);
          setCanPeek(false);
        } else {
          pendingHeroRef.current = {
            token: decisionTokenRef.current,
            type,
            amountTo,
          };
        }
      }

      const la = tbl.legalActions();
      triggerHaptic(
        la && la.canRaise && amountTo >= la.maxRaiseTo ? "medium" : "light"
      );
      setLegal(null);
      tbl.applyAction(type, amountTo);
      advanceLoop();
    },
    [advanceLoop]
  );

  const applyPreset = useCallback(
    (idx: number) => {
      const tbl = tableRef.current;
      if (!tbl || !legal || !legal.canRaise) return;
      const potAfter = tbl.totalPot() + legal.callAmount;
      let target: number;
      if (idx === 5) {
        target = legal.maxRaiseTo;
      } else if (idx === 4) {
        const eff = tbl.effectiveRemainingStack(0);
        const streets =
          tbl.street() === "PREFLOP" ? 3 : STREET_INFO[tbl.street()].streetsLeft;
        const geo = EvMath.geometricFraction(eff, Math.max(1.0, potAfter), streets);
        target = legal.currentBet + Math.round(potAfter * geo);
      } else {
        const fracs = [0.33, 0.5, 0.75, 1.0];
        target = legal.currentBet + Math.round(potAfter * fracs[idx]);
      }
      setRaiseTo(clamp(target, legal.minRaiseTo, legal.maxRaiseTo));
    },
    [legal]
  );

  // Initialize table once, applying saved settings + optional URL overrides
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    void (async () => {
      const saved = await loadGameSettings();
      const base = saved ? copySettings(saved) : createDefaultSettings();

      const pParam = Number(searchParams.get("players"));
      if (pParam >= 2 && pParam <= 9) base.numPlayers = Math.floor(pParam);

      const stackParam = Number(searchParams.get("stack"));
      if (stackParam >= 20 && stackParam <= 300) {
        base.startingStackBb = Math.floor(stackParam);
      }

      const advParam = searchParams.get("advisor")?.toUpperCase();
      if (advParam === "LIVE" || advParam === "AFTER_ACTION" || advParam === "OFF") {
        base.advisorMode = advParam;
      }

      const profParam = searchParams.get("profile")?.toUpperCase() as BotProfileId | undefined;
      if (profParam && profParam in BotProfile) {
        for (let i = 1; i < 9; i++) {
          base.profiles[i] = profParam;
        }
      }

      rebuildTable(base);
    })();

    return () => {
      clearTimers();
    };
  }, [clearTimers, rebuildTable, searchParams]);

  // Keep inner hand log scrolled to latest entry WITHOUT scrolling the outer viewport
  useEffect(() => {
    const el = logScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [logLines, sidebarTab]);

  // Keep editable BB raise input synced to raiseTo
  useEffect(() => {
    if (legal?.canRaise) {
      const bbVal = raiseTo / (tableRef.current?.bigBlind() ?? 100);
      setRaiseBbDraft(Number.isInteger(bbVal) ? String(bbVal) : bbVal.toFixed(1));
    } else {
      setRaiseBbDraft("");
    }
  }, [raiseTo, legal]);

  // Keyboard shortcuts (F, C, R, N)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (settingsOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === "n" && !handRunning) {
        e.preventDefault();
        startNewHand();
      } else if (key === "f" && legal && !legal.canCheck) {
        e.preventDefault();
        heroAct("FOLD", 0);
      } else if (key === "c" && legal) {
        e.preventDefault();
        heroAct(legal.canCheck ? "CHECK" : "CALL", 0);
      } else if (key === "r" && legal && legal.canRaise) {
        e.preventDefault();
        heroAct(legal.isBet ? "BET" : "RAISE", raiseTo);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handRunning, heroAct, legal, raiseTo, settingsOpen, startNewHand]);

  const handleAdvisorModeChange = (mode: AdvisorMode) => {
    const next = { ...settingsRef.current, advisorMode: mode };
    settingsRef.current = next;
    setSettings(next);
    if (tableRef.current) {
      tableRef.current.settings().advisorMode = mode;
    }
    void saveGameSettings(next);
    if (mode === "LIVE" && currentAdviceRef.current) {
      adviceRevealedRef.current = true;
      setAdvSpot(currentAdviceRef.current.snapshot.spotLabel);
      setAdvAdvice(currentAdviceRef.current);
      setAdvGraded(null);
      setCanPeek(false);
    } else if (mode === "OFF") {
      setCanPeek(false);
      setAdvSpot("Advisor is Off.");
      setAdvAdvice(null);
      setAdvGraded(null);
    }
  };

  const handleApplySettings = (next: GameSettings) => {
    void saveGameSettings(next);
    rebuildTable(next);
  };

  const handlePeek = () => {
    if (currentAdviceRef.current) {
      adviceRevealedRef.current = true;
      setAdvSpot(currentAdviceRef.current.snapshot.spotLabel);
      setAdvAdvice(currentAdviceRef.current);
      setAdvGraded(null);
      setCanPeek(false);
    }
  };

  const handleSpeedChange = (ms: number) => {
    const next = { ...settingsRef.current, botDelayMs: ms };
    settingsRef.current = next;
    setSettings(next);
    if (tableRef.current) {
      tableRef.current.settings().botDelayMs = ms;
    }
    void saveGameSettings(next);
  };

  const commitRaiseBbDraft = () => {
    if (!legal?.canRaise) return;
    const bb = tableRef.current?.bigBlind() ?? 100;
    const parsed = Number.parseFloat(raiseBbDraft);
    if (Number.isNaN(parsed)) {
      const cur = raiseTo / bb;
      setRaiseBbDraft(Number.isInteger(cur) ? String(cur) : cur.toFixed(1));
      return;
    }
    const clamped = clamp(Math.round(parsed * bb), legal.minRaiseTo, legal.maxRaiseTo);
    setRaiseTo(clamped);
    const synced = clamped / bb;
    setRaiseBbDraft(Number.isInteger(synced) ? String(synced) : synced.toFixed(1));
  };

  const latestLogLine = logLines.length > 0 ? logLines[logLines.length - 1] : null;

  const raiseLabel =
    legal && legal.canRaise
      ? raiseTo >= legal.maxRaiseTo
        ? `All-In ${Table.formatBb(raiseTo)}`
        : `${legal.isBet ? "Bet" : "Raise"} ${Table.formatBb(raiseTo)}`
      : "Raise";

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="card-surface flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={startNewHand}
            disabled={handRunning}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--green)] px-4 py-1.5 text-xs font-bold text-[#0c1a12] shadow-sm transition-all hover:bg-[#38c97f] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span>New Hand</span>
            <kbd className="rounded bg-black/15 px-1 py-px font-mono text-[10px]">N</kbd>
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="rounded-lg border border-[var(--border)] bg-[var(--panel-alt)] px-3 py-1.5 text-xs font-medium text-[var(--text)] transition-colors hover:border-[var(--accent)]"
          >
            Settings...
          </button>

          <label className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <span>Advisor:</span>
            <select
              value={settings.advisorMode}
              onChange={(e) =>
                handleAdvisorModeChange(e.target.value as AdvisorMode)
              }
              className="rounded-md border border-[var(--border)] bg-[var(--panel-alt)] px-2 py-1 text-xs text-white focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="LIVE">Live hints</option>
              <option value="AFTER_ACTION">After action</option>
              <option value="OFF">Off</option>
            </select>
          </label>

          {/* Quick simulation speed control */}
          <div
            className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 p-0.5"
            role="group"
            aria-label="Simulation speed"
          >
            {SPEED_PRESETS.map((sp) => {
              const active = settings.botDelayMs === sp.ms;
              return (
                <button
                  key={sp.ms}
                  type="button"
                  onClick={() => handleSpeedChange(sp.ms)}
                  title={`${sp.label} bot delay (${sp.ms}ms)`}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? "bg-[var(--panel-alt)] text-white shadow-sm ring-1 ring-white/10"
                      : "text-[var(--text-muted)] hover:text-white"
                  }`}
                >
                  {sp.label}
                </button>
              );
            })}
          </div>

          <Link
            href="/stats"
            className="rounded-lg border border-[var(--border)] bg-[var(--panel-alt)]/50 px-3 py-1.5 text-xs font-medium text-[var(--accent)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--panel-alt)]"
          >
            Stats {sessionHandsCount > 0 ? `(+${sessionHandsCount})` : "→"}
          </Link>
        </div>

        <div className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
          {status}
        </div>
      </div>

      {/* Main Split: Table + Controls | Fixed-Height Tabbed Sidebar */}
      <div className="grid gap-4 xl:grid-cols-12">
        <div className="flex flex-col gap-3 xl:col-span-8">
          {tableState ? (
            <PokerTableView
              state={tableState}
              canDeal={!handRunning}
              onDeal={startNewHand}
            />
          ) : (
            <div className="card-surface flex h-[380px] items-center justify-center rounded-2xl text-sm text-[var(--text-muted)]">
              Loading table...
            </div>
          )}

          {/* Subtle 1-line latest action ticker */}
          <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--panel)]/70 px-3 py-1.5 text-[11px]">
            <div className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Latest
              </span>
              <span className="truncate font-mono text-[var(--text)]">
                {latestLogLine ?? "Deal a hand to see live action updates."}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setSidebarTab("log");
                setMobilePanelOpen(true);
              }}
              className="shrink-0 text-[11px] font-medium text-[var(--accent)] hover:underline"
            >
              Full log ({logLines.length})
            </button>
          </div>

          {/* Action Controls */}
          <div className="card-surface space-y-3 rounded-xl p-3.5">
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                disabled={!legal || legal.canCheck}
                onClick={() => heroAct("FOLD", 0)}
                className="inline-flex min-h-[44px] min-w-[106px] flex-1 items-center justify-center gap-2 rounded-xl border border-red-400/30 bg-[var(--red)] px-4 py-2.5 text-sm font-bold text-white shadow-md transition-all hover:bg-[#e55d5d] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35 sm:min-w-[128px] sm:flex-none sm:px-5"
              >
                <span>Fold</span>
                <kbd className="kbd-chip hidden sm:inline-flex">F</kbd>
              </button>

              <button
                type="button"
                disabled={!legal}
                onClick={() =>
                  legal && heroAct(legal.canCheck ? "CHECK" : "CALL", 0)
                }
                className="inline-flex min-h-[44px] min-w-[120px] flex-1 items-center justify-center gap-2 rounded-xl border border-sky-300/30 bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-white shadow-md transition-all hover:bg-[#49a4f0] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35 sm:min-w-[158px] sm:flex-none sm:px-5"
              >
                <span>
                  {legal && !legal.canCheck
                    ? `Call ${Table.formatBb(legal.callAmount)}`
                    : "Check"}
                </span>
                <kbd className="kbd-chip hidden sm:inline-flex">C</kbd>
              </button>

              <button
                type="button"
                disabled={!legal || !legal.canRaise}
                onClick={() =>
                  legal &&
                  legal.canRaise &&
                  heroAct(legal.isBet ? "BET" : "RAISE", raiseTo)
                }
                className="inline-flex min-h-[44px] min-w-[132px] flex-1 items-center justify-center gap-2 rounded-xl border border-amber-200/40 bg-[var(--gold)] px-4 py-2.5 text-sm font-bold text-[#14181e] shadow-md transition-all hover:bg-[#f2c657] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35 sm:min-w-[172px] sm:flex-none sm:px-5"
              >
                <span>{raiseLabel}</span>
                <kbd className="hidden h-[1.15rem] min-w-[1.25rem] items-center justify-center rounded border border-black/25 bg-black/15 px-1 font-mono text-[10px] font-bold sm:inline-flex">
                  R
                </kbd>
              </button>
            </div>

            {/* Sizing Presets + Slider + Direct BB Input */}
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <div className="flex flex-wrap justify-center gap-1">
                {PRESET_NAMES.map((name, idx) => (
                  <button
                    key={name}
                    type="button"
                    disabled={!legal || !legal.canRaise}
                    onClick={() => applyPreset(idx)}
                    className="rounded-md border border-[var(--border)] bg-[var(--panel-alt)] px-2.5 py-1 text-[11px] font-medium text-[var(--text)] transition-colors hover:border-[var(--gold)]/70 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    {name}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="range"
                  disabled={!legal || !legal.canRaise}
                  min={legal?.minRaiseTo ?? 0}
                  max={legal?.maxRaiseTo ?? 100}
                  step={50}
                  value={legal?.canRaise ? raiseTo : 0}
                  onChange={(e) => setRaiseTo(Number(e.target.value))}
                  className="w-32 sm:w-44 disabled:opacity-35"
                />
                <div className="flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5">
                  <input
                    type="number"
                    step="0.5"
                    disabled={!legal || !legal.canRaise}
                    value={raiseBbDraft}
                    onChange={(e) => {
                      setRaiseBbDraft(e.target.value);
                      const v = Number.parseFloat(e.target.value);
                      if (legal?.canRaise && !Number.isNaN(v)) {
                        const bb = tableRef.current?.bigBlind() ?? 100;
                        setRaiseTo(clamp(Math.round(v * bb), legal.minRaiseTo, legal.maxRaiseTo));
                      }
                    }}
                    onBlur={commitRaiseBbDraft}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        commitRaiseBbDraft();
                        (e.target as HTMLInputElement).blur();
                      }
                    }}
                    placeholder="—"
                    aria-label="Raise size in big blinds"
                    className="w-14 bg-transparent text-right font-mono text-xs font-bold text-[var(--gold)] tabular-nums focus:outline-none disabled:opacity-40"
                  />
                  <span className="font-mono text-[10px] font-semibold text-[var(--text-muted)]">
                    BB
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Fixed-Height Tabbed Sidebar (Advisor | Hand Log) */}
        <div className="xl:col-span-4">
          <button
            type="button"
            onClick={() => setMobilePanelOpen((o) => !o)}
            className="card-surface mb-2 flex w-full items-center justify-between rounded-xl px-4 py-2.5 text-xs font-semibold text-white xl:hidden"
          >
            <span className="inline-flex items-center gap-2">
              <span>EV &amp; GTO Advisor / Hand Log</span>
              {(advGraded || advAdvice) && (
                <span className="rounded-full bg-[var(--gold)]/20 px-2 py-0.5 text-[10px] font-bold text-[var(--gold)]">
                  {advGraded ? advGraded.grade : "Ready"}
                </span>
              )}
            </span>
            <span className="text-[var(--accent)]">
              {mobilePanelOpen ? "Hide ▲" : "Show ▼"}
            </span>
          </button>

          <div
            className={`card-surface h-[540px] flex-col overflow-hidden rounded-xl xl:flex xl:h-[630px] ${
              mobilePanelOpen ? "flex" : "hidden"
            }`}
          >
            {/* Segmented Tab Header */}
            <div className="shrink-0 border-b border-[var(--border)] bg-[var(--panel-alt)]/50 p-2">
              <div
                className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--bg)]/70 p-0.5"
                role="tablist"
                aria-label="Side panel"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={sidebarTab === "advisor"}
                  onClick={() => setSidebarTab("advisor")}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-all ${
                    sidebarTab === "advisor"
                      ? "bg-[var(--panel-alt)] text-white shadow-sm ring-1 ring-white/10"
                      : "text-[var(--text-muted)] hover:text-white"
                  }`}
                >
                  EV &amp; GTO Advisor
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={sidebarTab === "log"}
                  onClick={() => setSidebarTab("log")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-all ${
                    sidebarTab === "log"
                      ? "bg-[var(--panel-alt)] text-white shadow-sm ring-1 ring-white/10"
                      : "text-[var(--text-muted)] hover:text-white"
                  }`}
                >
                  <span>Hand Log</span>
                  {logLines.length > 0 && (
                    <span className="rounded-full bg-[var(--accent)]/20 px-1.5 py-px font-mono text-[10px] text-[var(--accent)] tabular-nums">
                      {logLines.length}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Tab Content */}
            <div className="min-h-0 flex-1 overflow-hidden">
              {sidebarTab === "advisor" ? (
                <AdvisorPanel
                  spotText={advSpot}
                  loading={advLoading}
                  advice={advAdvice}
                  gradedRecord={advGraded}
                  snapshotForAnalysis={snapshotForAnalysis}
                  canPeek={canPeek}
                  onPeek={handlePeek}
                />
              ) : (
                <div className="flex h-full min-h-0 flex-col p-3">
                  <div
                    ref={logScrollRef}
                    className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-[11px] leading-relaxed text-[var(--text)]"
                  >
                    {logLines.length === 0 ? (
                      <div className="text-[var(--text-muted)]">
                        Action history will appear here once you deal a hand.
                      </div>
                    ) : (
                      logLines.map((line, i) => (
                        <div
                          key={i}
                          className={
                            line.startsWith("---")
                              ? "mt-1 font-bold text-[var(--accent)] first:mt-0"
                              : line.startsWith("==")
                                ? "mt-1 font-bold text-[var(--gold)]"
                                : line.startsWith("  *")
                                  ? "font-semibold text-[var(--green)]"
                                  : ""
                          }
                        >
                          {line}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <SettingsModal
        open={settingsOpen}
        current={settings}
        onApply={handleApplySettings}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
