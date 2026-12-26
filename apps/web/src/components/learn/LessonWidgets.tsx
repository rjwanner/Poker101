"use client";

import {
  BoardTextureAnalyzer,
  BOT_PROFILE_LIST,
  Card,
  EvMath,
  HandEvaluator,
  HandFeaturesAnalyzer,
  Positions,
  PreflopCharts,
  Range,
} from "@holdem/poker-engine";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { WidgetId } from "@/content/lessons";
import { CardPickerModal } from "../poker/CardPickerModal";
import { CardStrip } from "../poker/PlayingCard";
import { RangeGrid } from "../poker/RangeGrid";

export function LessonWidget({ type }: { type: WidgetId }) {
  switch (type) {
    case "street-walkthrough":
      return <StreetWalkthroughWidget />;
    case "hand-evaluator-sandbox":
      return <HandEvaluatorSandboxWidget />;
    case "position-map":
      return <PositionMapWidget />;
    case "draw-odds-sandbox":
      return <DrawOddsSandboxWidget />;
    case "mini-preflop-chart":
      return <MiniPreflopChartWidget />;
    case "archetype-explorer":
      return <ArchetypeExplorerWidget />;
    case "board-texture-sandbox":
      return <BoardTextureSandboxWidget />;
    case "spr-planner":
      return <SprPlannerWidget />;
    case "ev-fold-equity-lab":
      return <EvFoldEquityWidget />;
    case "mdf-alpha-lab":
      return <MdfAlphaWidget />;
    case "bluff-ratio-lab":
      return <BluffRatioWidget />;
    case "blocker-demo":
      return <BlockerDemoWidget />;
    case "geo-sizing-lab":
      return <GeoSizingWidget />;
  }
}

function StreetWalkthroughWidget() {
  const steps = [
    {
      label: "Preflop",
      board: [] as string[],
      pot: "1.5 BB",
      actor: "UTG (first to act)",
      note: "SB posts 0.5 BB, BB posts 1 BB. Every seat receives 2 private hole cards. Action starts left of BB.",
    },
    {
      label: "Flop",
      board: ["9s", "8s", "2c"],
      pot: "6.5 BB",
      actor: "First active seat left of BTN",
      note: "3 community cards are dealt face-up. Hero holds AsKs (nut flush draw + two overcards).",
    },
    {
      label: "Turn",
      board: ["9s", "8s", "2c", "Kh"],
      pot: "14.5 BB",
      actor: "First active seat left of BTN",
      note: "4th community card dealt. Hero spikes top pair top kicker while keeping the nut flush draw!",
    },
    {
      label: "River",
      board: ["9s", "8s", "2c", "Kh", "4s"],
      pot: "34.5 BB",
      actor: "First active seat left of BTN",
      note: "5th and final community card dealt. Hero completes the Ace-high nut flush (As-Ks-9s-8s-4s).",
    },
  ];
  const [step, setStep] = useState(0);
  const cur = steps[step];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {steps.map((s, i) => (
          <button
            key={s.label}
            type="button"
            onClick={() => setStep(i)}
            className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
              step === i
                ? "border-[var(--accent)] bg-[var(--accent)]/20 text-[var(--accent)]"
                : "border-[var(--border)] bg-[var(--panel-alt)] text-[var(--text-muted)] hover:text-white"
            }`}
          >
            {i + 1}. {s.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[var(--border)] bg-[var(--felt)]/40 p-4">
        <div className="space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Hero Hole Cards
          </div>
          <CardStrip cards={["As", "Ks"]} size="sm" />
        </div>
        <div className="space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Community Board ({cur.label})
          </div>
          <CardStrip cards={cur.board} slots={5} size="sm" />
        </div>
        <div className="space-y-1 text-right">
          <div className="text-[11px] text-[var(--text-muted)]">Pot Size</div>
          <div className="font-mono text-base font-bold text-[var(--gold)]">
            {cur.pot}
          </div>
          <div className="text-[11px] text-[var(--text)]">First: {cur.actor}</div>
        </div>
      </div>

      <p className="text-xs leading-relaxed text-[var(--text)]">{cur.note}</p>
    </div>
  );
}

const EVALUATOR_PRESETS = [
  { label: "Royal Flush", cards: ["As", "Ks", "Qs", "Js", "Ts", "2d", "3c"] },
  { label: "Steel Wheel", cards: ["As", "2s", "3s", "4s", "5s", "Kd", "Qh"] },
  { label: "Two Trips FH", cards: ["Kh", "Kd", "Kc", "3s", "3d", "3h", "Qs"] },
  { label: "Three Pairs", cards: ["As", "Ad", "2c", "2d", "3s", "3h", "4c"] },
  { label: "High Card", cards: ["As", "Kd", "Qh", "Jc", "9s", "4d", "2h"] },
] as const;

function HandEvaluatorSandboxWidget() {
  const [cards, setCards] = useState<string[]>([
    "Kh",
    "Kd",
    "Kc",
    "3s",
    "3d",
    "3h",
    "Qs",
  ]);
  const [pickerOpen, setPickerOpen] = useState(false);

  const evalInfo = useMemo(() => {
    if (cards.length < 5) return null;
    const parsed = cards.map((c) => Card.parse(c));
    const val = HandEvaluator.evaluate(parsed);
    return {
      val,
      cat: HandEvaluator.CATEGORY_NAMES[HandEvaluator.category(val)],
      desc: HandEvaluator.describe(val),
    };
  }, [cards]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {EVALUATOR_PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => setCards(p.cards.slice())}
            className="rounded border border-[var(--border)] bg-[var(--panel-alt)] px-2.5 py-1 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)]"
          >
            {p.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className="ml-auto rounded bg-[var(--accent)] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#2c86d6]"
        >
          Pick Any 5–7 Cards...
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 p-4">
        <CardStrip cards={cards} slots={7} size="sm" onSlotClick={() => setPickerOpen(true)} />
        <div className="text-right">
          <div className="text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
            {evalInfo ? evalInfo.cat : "Pick at least 5 cards"}
          </div>
          <div className="mt-0.5 text-base font-bold text-[var(--gold)]">
            {evalInfo ? evalInfo.desc : "—"}
          </div>
        </div>
      </div>

      <CardPickerModal
        open={pickerOpen}
        title="Pick 5 to 7 Cards to Evaluate"
        initialCards={cards}
        maxCards={7}
        onApply={(next) => setCards(next)}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}

function PositionMapWidget() {
  const [size, setSize] = useState<6 | 9>(6);
  const positions = useMemo(() => Positions.names(size), [size]);
  const [selected, setSelected] = useState("BTN");
  const activePos = positions.includes(selected) ? selected : "BTN";
  const rfi =
    activePos === "BB" ? null : PreflopCharts.rfiChart(size, activePos);
  const preOrder = positions.indexOf(activePos) + 1;
  const behind = Positions.playersBehind(size, activePos);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {([6, 9] as const).map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setSize(n)}
            className={`rounded-md border px-3 py-1 text-xs font-semibold ${
              size === n
                ? "border-[var(--accent)] bg-[var(--accent)]/20 text-[var(--accent)]"
                : "border-[var(--border)] bg-[var(--panel-alt)] text-[var(--text-muted)] hover:text-white"
            }`}
          >
            {n}-Max
          </button>
        ))}
        <span className="text-xs text-[var(--text-muted)]">
          Click any seat (listed in preflop action order):
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {positions.map((pos, idx) => (
          <button
            key={pos}
            type="button"
            onClick={() => setSelected(pos)}
            className={`rounded-lg border px-3 py-2 font-mono text-xs font-bold transition-colors ${
              activePos === pos
                ? "border-[var(--gold)] bg-[var(--gold)]/20 text-[var(--gold)]"
                : "border-[var(--border)] bg-[var(--panel-alt)] text-[var(--text)] hover:border-[var(--accent)]"
            }`}
          >
            <span className="mr-1 text-[10px] opacity-60">{idx + 1}.</span>
            {pos}
          </button>
        ))}
      </div>

      <div className="grid gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 p-4 text-xs sm:grid-cols-3">
        <div>
          <div className="text-[var(--text-muted)]">Preflop Order</div>
          <div className="mt-0.5 font-mono text-base font-bold text-white">
            #{preOrder} of {size} ({behind} behind)
          </div>
        </div>
        <div>
          <div className="text-[var(--text-muted)]">100bb RFI Frequency</div>
          <div className="mt-0.5 font-mono text-base font-bold text-[var(--green)]">
            {rfi ? `${(rfi.raiseFreq() * 100).toFixed(1)}%` : "Defends vs Open"}
          </div>
        </div>
        <div>
          <div className="text-[var(--text-muted)]">Postflop Advantage</div>
          <div className="mt-0.5 text-sm font-bold text-[var(--gold)]">
            {activePos === "BTN"
              ? "Best (Acts Last)"
              : activePos === "CO"
                ? "Strong (Late)"
                : activePos === "SB" || activePos === "BB"
                  ? "OOP (Worst)"
                  : "Early / Middle"}
          </div>
        </div>
      </div>
    </div>
  );
}

const DRAW_PRESETS = [
  { label: "Nut Flush Draw", hole: ["As", "7s"], board: ["Ks", "8s", "2c"] },
  { label: "OESD", hole: ["Jh", "Th"], board: ["Kc", "9d", "8s"] },
  { label: "Combo (FD + OESD)", hole: ["Js", "Ts"], board: ["Kd", "9s", "8s"] },
  { label: "Gutshot", hole: ["As", "Qd"], board: ["Kc", "Jd", "2h"] },
] as const;

function DrawOddsSandboxWidget() {
  const [idx, setIdx] = useState(0);
  const [betPct, setBetPct] = useState(50);
  const [twoCards, setTwoCards] = useState(false);
  const preset = DRAW_PRESETS[idx];

  const hm = Card.maskOf(preset.hole.map((c) => Card.parse(c)));
  const bm = Card.maskOf(preset.board.map((c) => Card.parse(c)));
  const feat = HandFeaturesAnalyzer.analyze(hm.lo, hm.hi, bm.lo, bm.hi);
  const exact2 = EvMath.hitProbability(feat.outs, 47, 2);
  const exact1 = EvMath.hitProbability(feat.outs, 47, 1);
  const activeHit = twoCards ? exact2 : exact1;
  const bet = betPct / 100;
  const reqEq = EvMath.requiredEquity(bet, 1 + bet);
  const profitable = activeHit >= reqEq;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {DRAW_PRESETS.map((p, i) => (
            <button
              key={p.label}
              type="button"
              onClick={() => setIdx(i)}
              className={`rounded border px-2.5 py-1 text-xs font-medium ${
                idx === i
                  ? "border-[var(--accent)] bg-[var(--accent)]/20 text-[var(--accent)]"
                  : "border-[var(--border)] bg-[var(--panel-alt)] text-[var(--text-muted)] hover:text-white"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="inline-flex rounded border border-[var(--border)] bg-[var(--bg)] p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setTwoCards(false)}
            className={`rounded px-2 py-0.5 font-medium ${
              !twoCards ? "bg-[var(--accent)] text-white" : "text-[var(--text-muted)]"
            }`}
          >
            1 Card (Turn)
          </button>
          <button
            type="button"
            onClick={() => setTwoCards(true)}
            className={`rounded px-2 py-0.5 font-medium ${
              twoCards ? "bg-[var(--accent)] text-white" : "text-[var(--text-muted)]"
            }`}
          >
            2 Cards (All-In)
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-6 rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 p-4">
        <div>
          <div className="mb-1 text-[10px] uppercase text-[var(--text-muted)]">Hero</div>
          <CardStrip cards={preset.hole} size="sm" />
        </div>
        <div>
          <div className="mb-1 text-[10px] uppercase text-[var(--text-muted)]">Flop</div>
          <CardStrip cards={preset.board} size="sm" />
        </div>
        <div className="space-y-0.5 text-xs">
          <div className="font-semibold text-[var(--gold)]">{feat.drawText}</div>
          <div className="font-mono text-white">
            {feat.outs} outs · Turn {(exact1 * 100).toFixed(1)}% · Flop→River{" "}
            {(exact2 * 100).toFixed(1)}%
          </div>
        </div>
      </div>

      <div className="space-y-1.5 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-[var(--text-muted)]">
            Facing Bet Size: <strong className="font-mono text-white">{betPct}% pot</strong>
          </span>
          <span
            className={`font-mono font-bold ${
              profitable ? "text-[var(--green)]" : "text-[var(--red)]"
            }`}
          >
            Need {(reqEq * 100).toFixed(1)}% vs {(activeHit * 100).toFixed(1)}% —{" "}
            {profitable ? "Draw Covers Odds" : "Needs Implied Odds"}
          </span>
        </div>
        <input
          type="range"
          min={25}
          max={150}
          step={5}
          value={betPct}
          onChange={(e) => setBetPct(Number(e.target.value))}
          className="w-full"
        />
      </div>
    </div>
  );
}

function MiniPreflopChartWidget() {
  const positions = ["UTG", "HJ", "CO", "BTN", "SB"] as const;
  const [pos, setPos] = useState<(typeof positions)[number]>("BTN");
  const chart = useMemo(() => PreflopCharts.rfiChart(6, pos), [pos]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {positions.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPos(p)}
              className={`rounded-md border px-3 py-1 font-mono text-xs font-bold ${
                pos === p
                  ? "border-[var(--accent)] bg-[var(--accent)]/20 text-[var(--accent)]"
                  : "border-[var(--border)] bg-[var(--panel-alt)] text-[var(--text-muted)] hover:text-white"
              }`}
            >
              {p}
            </button>
          ))}
        </div>
        <span className="font-mono text-xs font-bold text-[var(--gold)]">
          RFI: {(chart.raiseFreq() * 100).toFixed(1)}% ({chart.raiseRange().combos().toFixed(0)} combos)
        </span>
      </div>
      <div className="mx-auto max-w-[420px]">
        <RangeGrid mode="chart" chart={chart} />
      </div>
    </div>
  );
}

function ArchetypeExplorerWidget() {
  const counters: Record<string, string> = {
    GTO: "Play balanced ranges, watch sizing tendencies, and use position.",
    TAG: "Look for positional steals and attack capped check-back ranges.",
    LAG: "Defend closer to full MDF and trap strong hands instead of fast-playing.",
    NIT: "Steal blinds aggressively and fold marginal bluff-catchers when raised.",
    STATION: "Trim bluffs drastically and value-bet thinner with larger sizes.",
    MANIAC: "Widen calling ranges past MDF and let them bluff into your made hands.",
  };

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {BOT_PROFILE_LIST.map((p) => (
        <div
          key={p.id}
          className="flex flex-col justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 p-3.5 text-xs"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-white">{p.displayName}</span>
              <span className="rounded bg-[var(--panel-alt)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--accent)]">
                {p.shortName}
              </span>
            </div>
            <div className="mt-1 font-mono text-[10px] text-[var(--gold)]">
              {p.targetStatsText}
            </div>
            <p className="mt-1.5 text-[var(--text-muted)]">{p.description}</p>
            <p className="mt-1.5 text-[#86efac]">
              <strong>Counter:</strong> {counters[p.id]}
            </p>
          </div>
          <Link
            href={`/play?players=6&profile=${p.id}&advisor=LIVE`}
            className="mt-1 inline-flex w-fit items-center rounded border border-[var(--border)] bg-[var(--panel-alt)] px-2.5 py-1 text-[11px] font-semibold text-white hover:border-[var(--accent)]"
          >
            Play vs 5× {p.shortName} →
          </Link>
        </div>
      ))}
    </div>
  );
}

const BOARD_PRESETS = [
  { label: "Dry (As7d2c)", cards: ["As", "7d", "2c"] },
  { label: "Wet (9s8s2c)", cards: ["9s", "8s", "2c"] },
  { label: "Monotone (JcTc9c)", cards: ["Jc", "Tc", "9c"] },
  { label: "Paired (7h7d2s)", cards: ["7h", "7d", "2s"] },
] as const;

function BoardTextureSandboxWidget() {
  const [board, setBoard] = useState<string[]>(["9s", "8s", "2c"]);
  const m = Card.maskOf(board.map((c) => Card.parse(c)));
  const tex = BoardTextureAnalyzer.analyze(m.lo, m.hi);

  const dealRandom = () => {
    const deck = Array.from({ length: 52 }, (_, i) => i);
    for (let i = 51; i > 48; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    setBoard([Card.of(deck[51]).toString(), Card.of(deck[50]).toString(), Card.of(deck[49]).toString()]);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {BOARD_PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => setBoard(p.cards.slice())}
            className="rounded border border-[var(--border)] bg-[var(--panel-alt)] px-2.5 py-1 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)]"
          >
            {p.label}
          </button>
        ))}
        <button
          type="button"
          onClick={dealRandom}
          className="ml-auto rounded bg-[var(--green)] px-3 py-1 text-[11px] font-bold text-[#0c1a12] hover:bg-[#38c97f]"
        >
          Deal Random Flop
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-5 rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 p-4">
        <CardStrip cards={board} size="md" />
        <div className="min-w-0 flex-1 space-y-1.5 text-xs sm:min-w-[200px]">
          <div className="flex items-center justify-between">
            <span className="font-bold text-white">
              {tex.label} · {tex.suitText}
            </span>
            <span className="font-mono font-bold text-[var(--gold)]">
              Wetness {tex.wetness}/100
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--panel-alt)]">
            <div
              className="h-full transition-[width] duration-200"
              style={{
                width: `${tex.wetness}%`,
                backgroundColor:
                  tex.wetness < 25
                    ? "var(--green)"
                    : tex.wetness < 50
                      ? "var(--gold)"
                      : tex.wetness < 75
                        ? "var(--orange)"
                        : "var(--red)",
              }}
            />
          </div>
          <p className="text-[var(--text-muted)]">{tex.advice}</p>
        </div>
      </div>
    </div>
  );
}

function SprPlannerWidget() {
  const [pot, setPot] = useState(12);
  const [stack, setStack] = useState(60);
  const spr = EvMath.spr(stack, pot);
  const zone =
    spr < 4
      ? {
          label: "Low SPR (< 4)",
          color: "text-[var(--red)]",
          note: "Top pair and overpairs are usually comfortable stacking off.",
        }
      : spr <= 8
        ? {
            label: "Medium SPR (4–8)",
            color: "text-[var(--gold)]",
            note: "Standard single-raised pot zone; evaluate board texture carefully.",
          }
        : {
            label: "Deep SPR (> 8)",
            color: "text-[var(--green)]",
            note: "Implied-odds hands (sets, suited connectors) dominate; control pot with one pair.",
          };

  return (
    <div className="space-y-4 text-xs">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1">
          <span className="flex justify-between text-[var(--text-muted)]">
            <span>Flop Pot</span>
            <strong className="font-mono text-white">{pot} BB</strong>
          </span>
          <input
            type="range"
            min={2}
            max={100}
            step={1}
            value={pot}
            onChange={(e) => setPot(Number(e.target.value))}
            className="w-full"
          />
        </label>
        <label className="space-y-1">
          <span className="flex justify-between text-[var(--text-muted)]">
            <span>Effective Stack</span>
            <strong className="font-mono text-white">{stack} BB</strong>
          </span>
          <input
            type="range"
            min={10}
            max={300}
            step={5}
            value={stack}
            onChange={(e) => setStack(Number(e.target.value))}
            className="w-full"
          />
        </label>
      </div>
      <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 p-4">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-mono text-2xl font-bold text-white">
            SPR {spr.toFixed(2)}
          </span>
          <span className={`font-bold ${zone.color}`}>{zone.label}</span>
        </div>
        <p className="mt-1 text-[var(--text-muted)]">{zone.note}</p>
      </div>
    </div>
  );
}

function EvFoldEquityWidget() {
  const [fePct, setFePct] = useState(40);
  const [eqPct, setEqPct] = useState(25);
  const pot = 10;
  const bet = 7.5;
  const ev = EvMath.evBet(fePct / 100, eqPct / 100, pot, bet, bet);
  const beFe = EvMath.breakEvenFoldEquity(eqPct / 100, pot, bet, bet);

  return (
    <div className="space-y-4 text-xs">
      <p className="text-[var(--text-muted)]">
        Scenario: Pot <strong className="font-mono text-white">10 BB</strong>, Hero bets{" "}
        <strong className="font-mono text-white">7.5 BB (75% pot)</strong>.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1">
          <span className="flex justify-between text-[var(--text-muted)]">
            <span>Fold Equity</span>
            <strong className="font-mono text-white">{fePct}%</strong>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={fePct}
            onChange={(e) => setFePct(Number(e.target.value))}
            className="w-full"
          />
        </label>
        <label className="space-y-1">
          <span className="flex justify-between text-[var(--text-muted)]">
            <span>Equity When Called</span>
            <strong className="font-mono text-white">{eqPct}%</strong>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={eqPct}
            onChange={(e) => setEqPct(Number(e.target.value))}
            className="w-full"
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 p-4">
        <div>
          <div className="text-[var(--text-muted)]">EV of Bet</div>
          <div
            className={`font-mono text-xl font-bold ${
              ev >= 0 ? "text-[var(--green)]" : "text-[var(--red)]"
            }`}
          >
            {ev >= 0 ? "+" : ""}
            {ev.toFixed(2)} BB
          </div>
        </div>
        <div className="text-right">
          <div className="text-[var(--text-muted)]">Break-Even Fold Equity</div>
          <div className="font-mono text-xl font-bold text-[var(--gold)]">
            {(beFe * 100).toFixed(1)}%
          </div>
        </div>
      </div>
    </div>
  );
}

function MdfAlphaWidget() {
  const [betPct, setBetPct] = useState(50);
  const bet = betPct / 100;
  const mdf = EvMath.mdf(1, bet) * 100;
  const alpha = EvMath.alpha(1, bet) * 100;

  return (
    <div className="space-y-4 text-xs">
      <label className="block space-y-1">
        <span className="flex justify-between text-[var(--text-muted)]">
          <span>Bet Size (% of Pot)</span>
          <strong className="font-mono text-white">{betPct}% pot</strong>
        </span>
        <input
          type="range"
          min={25}
          max={200}
          step={5}
          value={betPct}
          onChange={(e) => setBetPct(Number(e.target.value))}
          className="w-full"
        />
      </label>

      <div className="flex h-6 w-full overflow-hidden rounded-full bg-[var(--panel-alt)] text-[10px] font-bold">
        <div
          className="flex items-center justify-center bg-[var(--green)] text-[#0c1a12] transition-[width] duration-150"
          style={{ width: `${mdf}%` }}
        >
          MDF {mdf.toFixed(1)}%
        </div>
        <div
          className="flex items-center justify-center bg-[var(--red)] text-white transition-[width] duration-150"
          style={{ width: `${alpha}%` }}
        >
          Alpha {alpha.toFixed(1)}%
        </div>
      </div>
    </div>
  );
}

function BluffRatioWidget() {
  const [betPct, setBetPct] = useState(100);
  const bet = betPct / 100;
  const bluff = EvMath.bluffShare(1, bet) * 100;
  const value = 100 - bluff;
  const vtb = EvMath.valuePerBluff(1, bet);

  return (
    <div className="space-y-4 text-xs">
      <label className="block space-y-1">
        <span className="flex justify-between text-[var(--text-muted)]">
          <span>River Bet Size (% of Pot)</span>
          <strong className="font-mono text-white">{betPct}% pot</strong>
        </span>
        <input
          type="range"
          min={25}
          max={250}
          step={5}
          value={betPct}
          onChange={(e) => setBetPct(Number(e.target.value))}
          className="w-full"
        />
      </label>

      <div className="flex h-6 w-full overflow-hidden rounded-full bg-[var(--panel-alt)] text-[10px] font-bold">
        <div
          className="flex items-center justify-center bg-[var(--accent)] text-white transition-[width] duration-150"
          style={{ width: `${value}%` }}
        >
          Value {value.toFixed(1)}%
        </div>
        <div
          className="flex items-center justify-center bg-[#d04848] text-white transition-[width] duration-150"
          style={{ width: `${bluff}%` }}
        >
          Bluff {bluff.toFixed(1)}%
        </div>
      </div>

      <div className="text-center font-mono text-sm font-bold text-[var(--gold)]">
        Optimal Polarized Ratio: {vtb.toFixed(2)} value combos : 1 bluff combo
      </div>
    </div>
  );
}

const BLOCKER_HANDS = [
  { label: "As5s (Blocks AA, AK, Nut Flush Draws)", cards: ["As", "5s"] },
  { label: "AhKd (Blocks AA, KK, AK)", cards: ["Ah", "Kd"] },
  { label: "KcQc (Blocks KK, AK)", cards: ["Kc", "Qc"] },
  { label: "7d6d (No Key Blockers)", cards: ["7d", "6d"] },
] as const;

function BlockerDemoWidget() {
  const [idx, setIdx] = useState(0);
  const board = ["Ks", "9s", "2d"];
  const targetRange = useMemo(() => Range.parse("AA, KK, AK, AQs"), []);
  const bm = Card.maskOf(board.map((c) => Card.parse(c)));
  const boardOnlyCombos = targetRange.without(bm.lo, bm.hi).combos();

  const hero = BLOCKER_HANDS[idx];
  const hm = Card.maskOf(hero.cards.map((c) => Card.parse(c)));
  const afterHero = targetRange.without(bm.lo | hm.lo, bm.hi | hm.hi).combos();
  const removed = boardOnlyCombos - afterHero;
  const removedPct = boardOnlyCombos > 0 ? (removed / boardOnlyCombos) * 100 : 0;

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap gap-1.5">
        {BLOCKER_HANDS.map((h, i) => (
          <button
            key={h.label}
            type="button"
            onClick={() => setIdx(i)}
            className={`rounded border px-2.5 py-1 text-[11px] font-medium ${
              idx === i
                ? "border-[var(--accent)] bg-[var(--accent)]/20 text-[var(--accent)]"
                : "border-[var(--border)] bg-[var(--panel-alt)] text-[var(--text-muted)] hover:text-white"
            }`}
          >
            {h.cards.join("")}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-6 rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 p-4">
        <div>
          <div className="mb-1 text-[10px] uppercase text-[var(--text-muted)]">Hero</div>
          <CardStrip cards={hero.cards} size="sm" />
        </div>
        <div>
          <div className="mb-1 text-[10px] uppercase text-[var(--text-muted)]">Board</div>
          <CardStrip cards={board} size="sm" />
        </div>
        <div className="space-y-1">
          <div className="font-semibold text-[var(--text)]">
            Villain Range: <span className="font-mono text-[var(--accent)]">AA, KK, AK, AQs+</span>
          </div>
          <div className="font-mono text-white">
            Remaining: <strong>{afterHero.toFixed(0)}</strong> / {boardOnlyCombos.toFixed(0)} combos{" "}
            <span className="text-[var(--gold)]">
              (blocked {removed.toFixed(0)} combos · {removedPct.toFixed(1)}%)
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function GeoSizingWidget() {
  const [pot, setPot] = useState(6);
  const [stack, setStack] = useState(97);
  const [streets, setStreets] = useState<1 | 2 | 3>(3);
  const f = EvMath.geometricFraction(stack, pot, streets);

  const plan: { s: number; bet: number; into: number }[] = [];
  let cur = pot;
  for (let i = 1; i <= streets; i++) {
    const bet = cur * f;
    plan.push({ s: i, bet, into: cur });
    cur += 2 * bet;
  }

  return (
    <div className="space-y-4 text-xs">
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="space-y-1">
          <span className="flex justify-between text-[var(--text-muted)]">
            <span>Pot</span>
            <strong className="font-mono text-white">{pot} BB</strong>
          </span>
          <input
            type="range"
            min={2}
            max={60}
            step={1}
            value={pot}
            onChange={(e) => setPot(Number(e.target.value))}
            className="w-full"
          />
        </label>
        <label className="space-y-1">
          <span className="flex justify-between text-[var(--text-muted)]">
            <span>Stack</span>
            <strong className="font-mono text-white">{stack} BB</strong>
          </span>
          <input
            type="range"
            min={10}
            max={250}
            step={1}
            value={stack}
            onChange={(e) => setStack(Number(e.target.value))}
            className="w-full"
          />
        </label>
        <div className="space-y-1">
          <span className="text-[var(--text-muted)]">Streets</span>
          <div className="flex gap-1.5 pt-0.5">
            {([3, 2, 1] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setStreets(n)}
                className={`flex-1 rounded border py-1 font-mono font-bold ${
                  streets === n
                    ? "border-[var(--accent)] bg-[var(--accent)]/20 text-[var(--accent)]"
                    : "border-[var(--border)] bg-[var(--panel-alt)] text-[var(--text-muted)]"
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 p-4 font-mono">
        <div className="mb-2 text-sm font-bold text-[var(--gold)]">
          Geometric Size: {(f * 100).toFixed(1)}% pot / street
        </div>
        <div className="space-y-1 text-[var(--text)]">
          {plan.map((p) => (
            <div key={p.s} className="flex justify-between">
              <span className="text-[var(--text-muted)]">Street {p.s}</span>
              <span>
                bet <strong className="text-[var(--green)]">{p.bet.toFixed(1)} BB</strong> into{" "}
                {p.into.toFixed(1)} BB
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
