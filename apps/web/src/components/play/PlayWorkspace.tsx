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
import type { HandHistoryExportData } from "@/lib/handHistoryImage";
import { triggerHaptic } from "@/lib/platformBridge";
import { evaluateDecisionWorker } from "@/lib/pokerWorkerClient";
import {
  appendDecision,
  appendHand,
  loadGameSettings,
  saveGameSettings,
} from "@/lib/sessionDb";
import { AdvisorPanel } from "./AdvisorPanel";
import { HandHistoryShareModal } from "./HandHistoryShareModal";
import {
  extractTableViewState,
  PokerTableView,
  type GradeToastData,
  type TableViewState,
} from "./PokerTableView";
import { SettingsModal } from "./SettingsModal";

const PRESET_NAMES = ["33%", "50%", "75%", "Pot", "Geo", "All"] as const;
const SPEED_PRESETS = [
  { label: "Normal", short: "1×", ms: 650 },
  { label: "Fast", short: "3×", ms: 180 },
  { label: "Instant", short: "⚡", ms: 20 },
] as const;
const ADVISOR_MODES: readonly AdvisorMode[] = ["LIVE", "AFTER_ACTION", "OFF"];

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
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeJobRef = useRef<{ token: number; cancel: () => void } | null>(null);
  const committedPendingRef = useRef(
    new Map<number, { type: ActionType; amountTo: number; cancel: () => void }>()
  );
  const logScrollRef = useRef<HTMLDivElement | null>(null);
  const handHistoryRef = useRef<HandHistoryExportData | null>(null);
  const isEditingRaiseRef = useRef(false);

  const decisionTokenRef = useRef(0);
  const currentSnapshotRef = useRef<DecisionSnapshot | null>(null);
  const currentAdviceRef = useRef<Advice | null>(null);
  const adviceRevealedRef = useRef(false);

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
  const [gradeToast, setGradeToast] = useState<GradeToastData | null>(null);
  const [hasHandHistory, setHasHandHistory] = useState(false);
  const [shareData, setShareData] = useState<HandHistoryExportData | null>(null);

  // Advisor UI state
  const [advSpot, setAdvSpot] = useState("Press New Hand to start.");
  const [advLoading, setAdvLoading] = useState(false);
  const [advAdvice, setAdvAdvice] = useState<Advice | null>(null);
  const [advGraded, setAdvGraded] = useState<DecisionRecord | null>(null);
  const [snapshotForAnalysis, setSnapshotForAnalysis] =
    useState<DecisionSnapshot | null>(null);
  const [canPeek, setCanPeek] = useState(false);

  const initializedRef = useRef(false);

  const showGradeToast = useCallback((rec: DecisionRecord) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setGradeToast({
      grade: rec.grade,
      chosenLabel: rec.chosenLabel,
      bestLabel: rec.bestLabel,
      bestEvBb: rec.bestEvBb,
      evLossBb: rec.evLossBb,
    });
    toastTimerRef.current = setTimeout(() => {
      setGradeToast(null);
      toastTimerRef.current = null;
    }, 4200);
  }, []);

  const clearTimers = useCallback((cancelCommitted = false) => {
    if (botTimerRef.current) {
      clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
    if (autoDealTimerRef.current) {
      clearTimeout(autoDealTimerRef.current);
      autoDealTimerRef.current = null;
    }
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    activeJobRef.current?.cancel();
    activeJobRef.current = null;
    if (cancelCommitted) {
      for (const entry of committedPendingRef.current.values()) {
        entry.cancel();
      }
      committedPendingRef.current.clear();
    }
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
        if (autoDealTimerRef.current) {
          clearTimeout(autoDealTimerRef.current);
        }
        const delay = Math.max(1200, settingsRef.current.botDelayMs * 2);
        autoDealTimerRef.current = setTimeout(() => {
          autoDealTimerRef.current = null;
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
      if (botTimerRef.current) {
        clearTimeout(botTimerRef.current);
      }
      const delay = Math.max(20, settingsRef.current.botDelayMs);
      botTimerRef.current = setTimeout(() => {
        botTimerRef.current = null;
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

  const launchDecisionEval = useCallback(
    (snap: DecisionSnapshot, token: number) => {
      activeJobRef.current?.cancel();
      activeJobRef.current = null;
      setAdvLoading(true);

      const { promise, cancel } = evaluateDecisionWorker(
        snap,
        settingsRef.current.equityIterations
      );
      activeJobRef.current = { token, cancel };

      promise
        .then((adv) => {
          if (activeJobRef.current?.token === token) {
            activeJobRef.current = null;
          }
          const committed = committedPendingRef.current.get(token);
          if (committed) {
            committedPendingRef.current.delete(token);
            const rec = Advisor.grade(adv, committed.type, committed.amountTo);
            void appendDecision(rec);
            triggerHaptic(
              rec.grade === "BEST" || rec.grade === "GOOD" ? "success" : "warning"
            );
            showGradeToast(rec);
            if (token === decisionTokenRef.current) {
              setAdvLoading(false);
              currentAdviceRef.current = adv;
              setAdvSpot(adv.snapshot.spotLabel);
              setAdvAdvice(adv);
              setAdvGraded(rec);
              setCanPeek(false);
            }
            return;
          }

          if (token === decisionTokenRef.current) {
            setAdvLoading(false);
            currentAdviceRef.current = adv;
            if (settingsRef.current.advisorMode === "OFF") {
              return;
            }
            if (adviceRevealedRef.current) {
              setAdvSpot(adv.snapshot.spotLabel);
              setAdvAdvice(adv);
              setAdvGraded(null);
              setCanPeek(false);
            } else if (settingsRef.current.advisorMode === "AFTER_ACTION") {
              setCanPeek(true);
            }
          }
        })
        .catch((err) => {
          if (activeJobRef.current?.token === token) {
            activeJobRef.current = null;
          }
          committedPendingRef.current.delete(token);
          if (token === decisionTokenRef.current) {
            setAdvLoading(false);
            setAdvSpot(
              `Advisor error: ${err instanceof Error ? err.message : String(err)}`
            );
          }
        });
    },
    [showGradeToast]
  );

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

    const mode = settingsRef.current.advisorMode;
    adviceRevealedRef.current = mode === "LIVE";

    if (mode === "OFF") {
      activeJobRef.current?.cancel();
      activeJobRef.current = null;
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

    launchDecisionEval(snap, token);
  }, [defaultRaiseTarget, launchDecisionEval]);

  beginHeroTurnRef.current = beginHeroTurn;

  const rebuildTable = useCallback(
    (nextSettings: GameSettings) => {
      clearTimers(true);
      const s = copySettings(nextSettings);
      settingsRef.current = s;
      setSettings(s);

      const tbl = new Table(s);
      const tracker = new RangeTracker();
      tbl.addListener(tracker);
      tbl.addListener({
        onHandStart(t) {
          heroStatsStartRef.current = captureHeroStats(t);
          const bb = t.bigBlind();
          const seats = t.seats().map((seat) => ({
            index: seat.index,
            name: seat.name,
            position: t.positionOf(seat.index),
            profileShort: seat.profile ? seat.profile.shortName : null,
            isHero: seat.human,
            isButton: seat.index === t.buttonSeat(),
            startingStackBb: seat.stack / bb,
            currentStackBb: seat.stack / bb,
            hole: [
              seat.hole[0] ? seat.hole[0].toString() : null,
              seat.hole[1] ? seat.hole[1].toString() : null,
            ] as [string | null, string | null],
            revealed: seat.human || settingsRef.current.showBotCards,
          }));
          handHistoryRef.current = {
            handNumber: t.handNumber(),
            numPlayers: t.seatCount(),
            blindsLabel: "0.5 / 1 BB",
            currentStreetLabel: STREET_INFO.PREFLOP.label,
            inProgress: true,
            totalPotBb: 0,
            board: [],
            seats,
            streets: [
              {
                street: "PREFLOP",
                label: STREET_INFO.PREFLOP.label,
                boardCards: [],
                potStartBb: 0,
                actions: [],
              },
            ],
            awards: [],
          };
          setHasHandHistory(true);
          setLogLines([
            `--- Hand #${t.handNumber()} (${t.positionOf(0)}) | BTN: ${t.seat(t.buttonSeat()).name} ---`,
          ]);
        },
        onAction(t, a: Action) {
          const bb = t.bigBlind();
          const seat = t.seat(a.seat);
          const name = seat.name;
          const desc = formatActionDesc(t, a);
          const hh = handHistoryRef.current;
          if (hh) {
            const curStreet = hh.streets[hh.streets.length - 1];
            const potAfterBb = t.totalPot() / bb;
            hh.totalPotBb = potAfterBb;
            const seatEntry = hh.seats.find((se) => se.index === a.seat);
            if (seatEntry) seatEntry.currentStackBb = seat.stack / bb;
            if (curStreet) {
              curStreet.actions.push({
                seatName: name,
                position: t.positionOf(a.seat),
                isHero: seat.human,
                desc,
                stackAfterBb: seat.stack / bb,
                potAfterBb,
              });
            }
          }
          appendLog(`  ${name} (${t.positionOf(a.seat)}) ${desc}`);
        },
        onStreet(t, street: Street) {
          const bb = t.bigBlind();
          const boardCodes = t.board().map((c: Card) => c.toString());
          const hh = handHistoryRef.current;
          if (hh) {
            hh.board = boardCodes;
            hh.currentStreetLabel = STREET_INFO[street].label;
            hh.totalPotBb = t.totalPot() / bb;
            hh.streets.push({
              street,
              label: STREET_INFO[street].label,
              boardCards: boardCodes.slice(),
              potStartBb: t.totalPot() / bb,
              actions: [],
            });
          }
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

          const hh = handHistoryRef.current;
          if (hh) {
            hh.inProgress = false;
            hh.currentStreetLabel = res.showdown ? "Showdown" : "Complete";
            hh.board = t.board().map((c: Card) => c.toString());
            hh.heroNetBb = heroNetBb;
            hh.heroEvNetBb = heroEvBb;
            for (const se of hh.seats) {
              const liveSeat = t.seat(se.index);
              se.currentStackBb = liveSeat.stack / bb;
              se.revealed =
                liveSeat.human ||
                liveSeat.showCards ||
                settingsRef.current.showBotCards;
              se.hole = [
                liveSeat.hole[0] ? liveSeat.hole[0].toString() : null,
                liveSeat.hole[1] ? liveSeat.hole[1].toString() : null,
              ];
            }
            const uncalledTotal = res.awards
              .filter((aw) => aw.potName === "Uncalled Bet")
              .reduce((sum, aw) => sum + aw.amount, 0);
            hh.totalPotBb = Math.max(0, (t.totalPot() - uncalledTotal) / bb);
            hh.awards = res.awards
              .filter((aw) => aw.potName !== "Uncalled Bet")
              .map((aw) => ({
                winnerName: t.seat(aw.seat).name,
                amountBb: aw.amount / bb,
                potName: aw.potName,
                handDescription: aw.handDescription,
              }));
          }

          const heroPos = t.positionOf(0);
          void appendHand({
            handNumber: res.handNumber,
            position: heroPos && heroPos !== "-" ? heroPos : undefined,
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

          const bannerParts: string[] = [];
          for (const aw of res.awards) {
            if (aw.potName === "Uncalled Bet") continue;
            const line = `${t.seat(aw.seat).name} wins ${Table.formatBb(aw.amount)} (${aw.potName})${aw.handDescription ? ` — ${aw.handDescription}` : ""}`;
            appendLog(`  * ${line}`);
            bannerParts.push(
              `${t.seat(aw.seat).name} (${Table.formatBb(aw.amount)})`
            );
          }
          const firstBanner =
            bannerParts.length <= 1
              ? bannerParts[0] ?? ""
              : bannerParts.join(" · ");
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

      setLegal(null);
      setHandRunning(false);
      setAdvLoading(false);
      setAdvAdvice(null);
      setAdvGraded(null);
      setSnapshotForAnalysis(null);
      setCanPeek(false);
      setAdvSpot("Press New Hand to start.");
      setLogLines([]);
      handHistoryRef.current = null;
      setHasHandHistory(false);
      setShareData(null);
      setStatus(
        `${s.numPlayers}-max · ${s.startingStackBb} BB stacks${s.resetStacksEachHand ? " (reset each hand)" : ""} · 0.5/1 blinds`
      );
      syncView(tbl, "");
    },
    [appendLog, clearTimers, syncView]
  );

  const startNewHand = useCallback(() => {
    const tbl = tableRef.current;
    if (!tbl) return;
    clearTimers(false);
    bannerRef.current = "";
    setBanner("");
    setGradeToast(null);
    currentSnapshotRef.current = null;
    currentAdviceRef.current = null;
    setAdvAdvice(null);
    setAdvGraded(null);
    setCanPeek(false);
    setSnapshotForAnalysis(null);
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
          showGradeToast(rec);
          setAdvSpot(currentAdviceRef.current.snapshot.spotLabel);
          setAdvAdvice(currentAdviceRef.current);
          setAdvGraded(rec);
          setCanPeek(false);
        } else if (activeJobRef.current?.token === decisionTokenRef.current) {
          // Detach from activeJobRef so startNewHand/beginHeroTurn won't cancel this committed grade
          const job = activeJobRef.current;
          activeJobRef.current = null;
          committedPendingRef.current.set(job.token, {
            type,
            amountTo,
            cancel: job.cancel,
          });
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
    [advanceLoop, showGradeToast]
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
        const eff = Math.max(0, tbl.effectiveRemainingStack(0) - legal.callAmount);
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
    let cancelled = false;

    void (async () => {
      const saved = await loadGameSettings();
      if (cancelled) return;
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
      cancelled = true;
      clearTimers(true);
    };
  }, [clearTimers, rebuildTable, searchParams]);

  // Keep inner hand log scrolled to latest entry WITHOUT scrolling the outer viewport
  useEffect(() => {
    const el = logScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [logLines, sidebarTab]);

  // Keep editable BB raise input synced to raiseTo (without clobbering active typing)
  useEffect(() => {
    if (isEditingRaiseRef.current) return;
    if (legal?.canRaise) {
      const bbVal = raiseTo / (tableRef.current?.bigBlind() ?? 100);
      setRaiseBbDraft(
        Number.isInteger(bbVal) ? String(bbVal) : String(Number(bbVal.toFixed(2)))
      );
    } else {
      setRaiseBbDraft("");
    }
  }, [raiseTo, legal]);

  // Keyboard shortcuts (F, C, R, N, Escape)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && mobilePanelOpen && !settingsOpen && shareData === null) {
        setMobilePanelOpen(false);
        return;
      }
      if (settingsOpen || shareData !== null) return;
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
  }, [handRunning, heroAct, legal, mobilePanelOpen, raiseTo, settingsOpen, shareData, startNewHand]);

  const handleAdvisorModeChange = (mode: AdvisorMode) => {
    const next = { ...settingsRef.current, advisorMode: mode };
    settingsRef.current = next;
    setSettings(next);
    if (tableRef.current) {
      tableRef.current.settings().advisorMode = mode;
    }
    void saveGameSettings(next);
    if (mode === "OFF") {
      activeJobRef.current?.cancel();
      activeJobRef.current = null;
      adviceRevealedRef.current = false;
      setAdvLoading(false);
      setCanPeek(false);
      setAdvSpot("Advisor is Off.");
      setAdvAdvice(null);
      setAdvGraded(null);
    } else if (mode === "LIVE") {
      adviceRevealedRef.current = true;
      if (currentAdviceRef.current) {
        setAdvSpot(currentAdviceRef.current.snapshot.spotLabel);
        setAdvAdvice(currentAdviceRef.current);
        setAdvGraded(null);
        setCanPeek(false);
      } else if (legal && currentSnapshotRef.current && !activeJobRef.current) {
        setAdvSpot(`Analyzing ${currentSnapshotRef.current.spotLabel}...`);
        setCanPeek(false);
        launchDecisionEval(currentSnapshotRef.current, decisionTokenRef.current);
      }
    } else {
      // AFTER_ACTION
      adviceRevealedRef.current = false;
      if (currentAdviceRef.current) {
        setAdvAdvice(null);
        setCanPeek(true);
        setAdvSpot(`Your turn — ${currentAdviceRef.current.snapshot.spotLabel} (hint hidden)`);
      } else if (legal && currentSnapshotRef.current && !activeJobRef.current) {
        setAdvSpot(`Your turn — ${currentSnapshotRef.current.spotLabel} (hint hidden)`);
        setCanPeek(false);
        launchDecisionEval(currentSnapshotRef.current, decisionTokenRef.current);
      }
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

  const stepRaiseByBb = (deltaBb: number) => {
    if (!legal?.canRaise) return;
    const bb = tableRef.current?.bigBlind() ?? 100;
    const next = clamp(
      Math.round(raiseTo + deltaBb * bb),
      legal.minRaiseTo,
      legal.maxRaiseTo
    );
    setRaiseTo(next);
  };

  const cycleSpeed = () => {
    const idx = SPEED_PRESETS.findIndex((p) => p.ms === settings.botDelayMs);
    const next = SPEED_PRESETS[(idx + 1) % SPEED_PRESETS.length];
    handleSpeedChange(next.ms);
  };

  const cycleAdvisorMode = () => {
    const idx = ADVISOR_MODES.indexOf(settings.advisorMode);
    handleAdvisorModeChange(ADVISOR_MODES[(idx + 1) % ADVISOR_MODES.length]);
  };

  const openAdvisorView = () => {
    setSidebarTab("advisor");
    setMobilePanelOpen(true);
  };

  const openShareModal = () => {
    const hh = handHistoryRef.current;
    if (!hh) return;
    const snapshot: HandHistoryExportData = {
      ...hh,
      board: hh.board.slice(),
      seats: hh.seats.map((s) => ({ ...s, hole: [s.hole[0], s.hole[1]] })),
      streets: hh.streets.map((st) => ({
        ...st,
        boardCards: st.boardCards.slice(),
        actions: st.actions.slice(),
      })),
      awards: hh.awards.slice(),
      latestGrade:
        advGraded && advGraded.handNumber === hh.handNumber
          ? {
              grade: advGraded.grade,
              chosenLabel: advGraded.chosenLabel,
              bestLabel: advGraded.bestLabel,
              evLossBb: advGraded.evLossBb,
            }
          : null,
    };
    setShareData(snapshot);
  };

  const activeSpeed = SPEED_PRESETS.find((p) => p.ms === settings.botDelayMs) ?? {
    label: `${settings.botDelayMs}ms`,
    short: `${settings.botDelayMs}ms`,
    ms: settings.botDelayMs,
  };

  const latestLogLine = logLines.length > 0 ? logLines[logLines.length - 1] : null;

  const raiseLabel =
    legal && legal.canRaise
      ? raiseTo >= legal.maxRaiseTo
        ? `All-In ${Table.formatBb(raiseTo)}`
        : `${legal.isBet ? "Bet" : "Raise"} ${Table.formatBb(raiseTo)}`
      : "Raise";

  const sidebarContent = (
    <>
      {/* Segmented Tab Header */}
      <div className="shrink-0 border-b border-[var(--border)] bg-[var(--panel-alt)]/50 p-2">
        <div className="flex items-center gap-2">
          <div
            className="grid flex-1 grid-cols-2 gap-1 rounded-lg bg-[var(--bg)]/70 p-0.5"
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
              Advisor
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
          <button
            type="button"
            onClick={() => setMobilePanelOpen(false)}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg)]/70 text-xs text-[var(--text-muted)] xl:hidden"
            aria-label="Close panel"
          >
            ✕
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
            <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Action History
              </span>
              <button
                type="button"
                disabled={!hasHandHistory}
                onClick={openShareModal}
                className="rounded-md border border-[var(--border)] bg-[var(--panel-alt)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent)] hover:border-[var(--accent)] disabled:opacity-40"
              >
                Export Image
              </button>
            </div>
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
    </>
  );

  return (
    <div className="min-w-0 space-y-2 sm:space-y-3">
      {/* Slim 1-Row Mobile HUD Bar */}
      <div className="card-surface flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 xl:hidden">
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--panel-alt)] text-sm text-[var(--text)]"
            aria-label="Table settings"
          >
            ⚙
          </button>
          <button
            type="button"
            onClick={cycleSpeed}
            className="h-8 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--panel-alt)] px-2.5 font-mono text-[11px] font-bold text-white"
            title="Cycle simulation speed"
          >
            {activeSpeed.short}
          </button>
          <button
            type="button"
            onClick={cycleAdvisorMode}
            className="h-8 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--panel-alt)] px-2.5 text-[11px] font-semibold text-[var(--text)]"
            title="Cycle advisor mode"
          >
            {settings.advisorMode === "LIVE"
              ? "Live"
              : settings.advisorMode === "AFTER_ACTION"
                ? "After"
                : "Off"}
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={!hasHandHistory}
            onClick={openShareModal}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--panel-alt)] px-2.5 text-[11px] font-semibold text-[var(--text)] disabled:opacity-40"
            aria-label="Share hand history screenshot"
            title="Share hand history screenshot"
          >
            <span>↗</span>
            <span>Share</span>
          </button>
          <button
            type="button"
            onClick={openAdvisorView}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--accent)]/50 bg-[var(--accent)]/15 px-2.5 text-[11px] font-semibold text-[var(--accent)]"
          >
            <span>{advGraded ? advGraded.grade : advAdvice ? "EV" : "Advisor"}</span>
            <span className="opacity-70">▲</span>
          </button>
        </div>
      </div>

      {/* Desktop Toolbar */}
      <div className="card-surface hidden flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-2.5 xl:flex">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={startNewHand}
            disabled={handRunning}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--green)] px-4 py-1.5 text-xs font-bold text-[#0c1a12] shadow-sm transition-all hover:bg-[#38c97f] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span>New Hand</span>
            <kbd className="rounded bg-black/15 px-1 py-px font-mono text-[10px]">
              N
            </kbd>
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

          <button
            type="button"
            disabled={!hasHandHistory}
            onClick={openShareModal}
            className="rounded-lg border border-[var(--border)] bg-[var(--panel-alt)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--green)]/70 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            ↗ Share Hand
          </button>
        </div>

        <div className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
          {status}
        </div>
      </div>

      {/* Main Split: Table + Controls | Fixed-Height Tabbed Sidebar */}
      <div className="grid min-w-0 gap-2.5 xl:grid-cols-12 xl:gap-4">
        <div className="flex min-w-0 flex-col gap-2 sm:gap-3 xl:col-span-8">
          {tableState ? (
            <PokerTableView
              state={tableState}
              canDeal={!handRunning}
              onDeal={startNewHand}
              gradeToast={gradeToast}
              onOpenAdvisor={openAdvisorView}
              onDismissToast={() => setGradeToast(null)}
            />
          ) : (
            <div className="card-surface flex h-[370px] items-center justify-center rounded-2xl text-sm text-[var(--text-muted)]">
              Loading table...
            </div>
          )}

          {/* Subtle 1-line latest action ticker */}
          <div className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--panel)]/70 px-2.5 py-1.5 text-[11px] sm:px-3">
            <div className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Log
              </span>
              <span className="truncate font-mono text-[var(--text)]">
                {latestLogLine ?? "Deal a hand to begin."}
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
              View ({logLines.length})
            </button>
          </div>

          {/* One-Thumb Action Controls */}
          <div className="card-surface space-y-2.5 rounded-xl p-2.5 sm:space-y-3 sm:p-3.5">
            {/* Bet sizing tray: 6-col preset row + slider + BB stepper */}
            <div className="space-y-2 sm:flex sm:flex-wrap sm:items-center sm:justify-center sm:gap-2.5 sm:space-y-0">
              <div className="grid grid-cols-6 gap-1 sm:flex sm:flex-wrap sm:justify-center">
                {PRESET_NAMES.map((name, idx) => (
                  <button
                    key={name}
                    type="button"
                    disabled={!legal || !legal.canRaise}
                    onClick={() => applyPreset(idx)}
                    className="min-h-[32px] rounded-md border border-[var(--border)] bg-[var(--panel-alt)] px-1 py-1 text-[11px] font-semibold text-[var(--text)] transition-colors hover:border-[var(--gold)]/70 hover:text-white disabled:cursor-not-allowed disabled:opacity-35 sm:px-2.5"
                  >
                    {name}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="range"
                  disabled={!legal || !legal.canRaise || legal.minRaiseTo >= legal.maxRaiseTo}
                  min={legal?.minRaiseTo ?? 0}
                  max={legal?.maxRaiseTo ?? 100}
                  step={1}
                  value={legal?.canRaise ? raiseTo : 0}
                  onChange={(e) => setRaiseTo(Number(e.target.value))}
                  className="min-w-0 flex-1 sm:w-40 sm:flex-none disabled:opacity-35"
                />
                <div className="flex shrink-0 items-center overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg)]">
                  <button
                    type="button"
                    disabled={!legal || !legal.canRaise || legal.minRaiseTo >= legal.maxRaiseTo}
                    onClick={() => stepRaiseByBb(-0.5)}
                    className="flex h-8 w-8 items-center justify-center border-r border-[var(--border)] text-sm font-bold text-[var(--text)] active:bg-[var(--panel-alt)] disabled:opacity-35"
                    aria-label="Decrease raise by 0.5 BB"
                  >
                    −
                  </button>
                  <div className="flex items-center gap-0.5 px-1.5">
                    <input
                      type="number"
                      step="0.5"
                      disabled={!legal || !legal.canRaise || legal.minRaiseTo >= legal.maxRaiseTo}
                      value={raiseBbDraft}
                      onFocus={() => {
                        isEditingRaiseRef.current = true;
                      }}
                      onChange={(e) => {
                        setRaiseBbDraft(e.target.value);
                        const v = Number.parseFloat(e.target.value);
                        if (legal?.canRaise && Number.isFinite(v)) {
                          const bb = tableRef.current?.bigBlind() ?? 100;
                          setRaiseTo(
                            clamp(
                              Math.round(v * bb),
                              legal.minRaiseTo,
                              legal.maxRaiseTo
                            )
                          );
                        }
                      }}
                      onBlur={() => {
                        isEditingRaiseRef.current = false;
                        commitRaiseBbDraft();
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          isEditingRaiseRef.current = false;
                          commitRaiseBbDraft();
                          (e.target as HTMLInputElement).blur();
                        }
                      }}
                      placeholder="—"
                      aria-label="Raise size in big blinds"
                      className="w-11 bg-transparent text-right font-mono text-sm font-bold text-[var(--gold)] tabular-nums focus:outline-none disabled:opacity-40 sm:w-12 sm:text-xs"
                    />
                    <span className="font-mono text-[10px] font-semibold text-[var(--text-muted)]">
                      BB
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={!legal || !legal.canRaise || legal.minRaiseTo >= legal.maxRaiseTo}
                    onClick={() => stepRaiseByBb(0.5)}
                    className="flex h-8 w-8 items-center justify-center border-l border-[var(--border)] text-sm font-bold text-[var(--text)] active:bg-[var(--panel-alt)] disabled:opacity-35"
                    aria-label="Increase raise by 0.5 BB"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* Single-row 3-column primary action buttons */}
            <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:items-center sm:justify-center sm:gap-2.5">
              <button
                type="button"
                disabled={!legal || legal.canCheck}
                onClick={() => heroAct("FOLD", 0)}
                className="inline-flex min-h-[46px] min-w-0 items-center justify-center gap-1.5 rounded-xl border border-red-400/30 bg-[var(--red)] px-2 py-2.5 text-[13px] font-bold text-white shadow-md transition-all hover:bg-[#e55d5d] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35 sm:min-w-[128px] sm:px-5 sm:text-sm"
              >
                <span className="truncate">Fold</span>
                <kbd className="kbd-chip hidden sm:inline-flex">F</kbd>
              </button>

              <button
                type="button"
                disabled={!legal}
                onClick={() =>
                  legal && heroAct(legal.canCheck ? "CHECK" : "CALL", 0)
                }
                className="inline-flex min-h-[46px] min-w-0 items-center justify-center gap-1.5 rounded-xl border border-sky-300/30 bg-[var(--accent)] px-2 py-2.5 text-[13px] font-bold text-white shadow-md transition-all hover:bg-[#49a4f0] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35 sm:min-w-[158px] sm:px-5 sm:text-sm"
              >
                <span className="truncate">
                  {legal && !legal.canCheck
                    ? legal.callAmount >= (tableState?.seats[0]?.stack ?? Number.POSITIVE_INFINITY)
                      ? `Call All-In ${Table.formatBb(legal.callAmount)}`
                      : `Call ${Table.formatBb(legal.callAmount)}`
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
                className="inline-flex min-h-[46px] min-w-0 items-center justify-center gap-1.5 rounded-xl border border-amber-200/40 bg-[var(--gold)] px-2 py-2.5 text-[13px] font-bold text-[#14181e] shadow-md transition-all hover:bg-[#f2c657] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35 sm:min-w-[172px] sm:px-5 sm:text-sm"
              >
                <span className="truncate">{raiseLabel}</span>
                <kbd className="hidden h-[1.15rem] min-w-[1.25rem] items-center justify-center rounded border border-black/25 bg-black/15 px-1 font-mono text-[10px] font-bold sm:inline-flex">
                  R
                </kbd>
              </button>
            </div>
          </div>
        </div>

        {/* Desktop Fixed-Height Tabbed Sidebar */}
        <div className="hidden min-w-0 xl:col-span-4 xl:block">
          <div className="card-surface flex h-[630px] flex-col overflow-hidden rounded-xl">
            {sidebarContent}
          </div>
        </div>
      </div>

      {/* Mobile Slide-Up Bottom Sheet for Advisor / Hand Log */}
      {mobilePanelOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end bg-black/65 backdrop-blur-xs xl:hidden"
          onClick={() => setMobilePanelOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="EV & GTO Advisor and Hand Log"
        >
          <div
            className="animate-sheet-up flex h-[82dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-[var(--border)] bg-[var(--panel)] pb-[env(safe-area-inset-bottom)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 justify-center py-2">
              <span className="h-1 w-10 rounded-full bg-white/25" />
            </div>
            {sidebarContent}
          </div>
        </div>
      )}

      <SettingsModal
        open={settingsOpen}
        current={settings}
        onApply={handleApplySettings}
        onClose={() => setSettingsOpen(false)}
      />

      <HandHistoryShareModal
        open={shareData !== null}
        data={shareData}
        onClose={() => setShareData(null)}
      />
    </div>
  );
}
