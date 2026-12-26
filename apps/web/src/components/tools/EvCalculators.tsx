"use client";

import { EvMath } from "@holdem/poker-engine";
import { useEffect, useState } from "react";
import { ToolsSubnav } from "./ToolsSubnav";

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (value: number) => void;
}

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  unit = "",
  onChange,
}: SliderRowProps) {
  const [draft, setDraft] = useState(String(value));
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) {
      setDraft(String(value));
    }
  }, [value, editing]);

  const commit = () => {
    const parsed = Number.parseFloat(draft);
    if (Number.isFinite(parsed)) {
      const clamped = Math.max(min, Math.min(max, parsed));
      onChange(clamped);
      setDraft(String(clamped));
    } else {
      setDraft(String(value));
    }
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-[var(--text-muted)]">{label}</span>
        <div className="flex items-center gap-1">
          <input
            type="number"
            value={draft}
            min={min}
            max={max}
            step={step}
            onFocus={() => setEditing(true)}
            onChange={(e) => {
              setDraft(e.target.value);
              const v = Number.parseFloat(e.target.value);
              if (Number.isFinite(v) && v >= min && v <= max) {
                onChange(v);
              }
            }}
            onBlur={() => {
              setEditing(false);
              commit();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                setEditing(false);
                commit();
                (e.target as HTMLInputElement).blur();
              }
            }}
            className="w-20 rounded border border-[var(--border)] bg-[var(--panel-alt)] px-2 py-0.5 text-right font-mono text-xs text-white tabular-nums focus:border-[var(--accent)] focus:outline-none"
          />
          {unit && (
            <span className="w-7 font-mono text-[11px] text-[var(--text-muted)]">
              {unit}
            </span>
          )}
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--panel-alt)]"
      />
    </div>
  );
}

const OUTS_PRESETS = [
  { label: "Gutshot", outs: 4 },
  { label: "OESD", outs: 8 },
  { label: "Flush", outs: 9 },
  { label: "FD+Gutshot", outs: 12 },
  { label: "Combo", outs: 15 },
] as const;

export function EvCalculators() {
  const [mobileCalc, setMobileCalc] = useState<"odds" | "bluff" | "geo" | "outs">("odds");
  // Card 1: Pot Odds & Call EV
  const [callPot, setCallPot] = useState(15);
  const [callAmt, setCallAmt] = useState(5);
  const [rawEqPct, setRawEqPct] = useState(30);
  const [rFactor, setRFactor] = useState(1.0);

  const reqEq = EvMath.requiredEquity(callAmt, callPot);
  const realizedEq = Math.min(1, (rawEqPct / 100) * rFactor);
  const evCall = EvMath.evCall(realizedEq, callPot, callAmt);
  const potBeforeCallValid = callPot > callAmt;
  const mdfCall = potBeforeCallValid
    ? EvMath.mdf(callPot - callAmt, callAmt)
    : null;
  const potOddsRatio = callAmt > 0 ? callPot / callAmt : 0;

  // Card 2: Bet / Semi-Bluff EV, Alpha & Polarized Ratio
  const [betPot, setBetPot] = useState(10);
  const [betSize, setBetSize] = useState(7.5);
  const [foldEqPct, setFoldEqPct] = useState(40);
  const [eqCalledPct, setEqCalledPct] = useState(25);

  const evBet = EvMath.evBet(
    foldEqPct / 100,
    eqCalledPct / 100,
    betPot,
    betSize,
    betSize
  );
  const beFe = EvMath.breakEvenFoldEquity(
    eqCalledPct / 100,
    betPot,
    betSize,
    betSize
  );
  const alpha = EvMath.alpha(betPot, betSize);
  const bluffShare = EvMath.bluffShare(betPot, betSize);
  const valuePerBluff = EvMath.valuePerBluff(betPot, betSize);

  // Card 3: Geometric Sizing & SPR
  const [geoPot, setGeoPot] = useState(6);
  const [geoStack, setGeoStack] = useState(97);
  const [geoStreets, setGeoStreets] = useState<1 | 2 | 3>(3);

  const spr = EvMath.spr(geoStack, geoPot);
  const geoFrac = EvMath.geometricFraction(geoStack, geoPot, geoStreets);
  const streetPlan: { street: number; bet: number; into: number }[] = [];
  let runningPot = geoPot;
  for (let i = 1; i <= geoStreets; i++) {
    const bet = runningPot * geoFrac;
    streetPlan.push({ street: i, bet, into: runningPot });
    runningPot += 2 * bet;
  }

  // Card 4: Outs & Rule of 2 and 4
  const [outs, setOuts] = useState(9);
  const [onFlop, setOnFlop] = useState(true);

  const unseen = onFlop ? 47 : 46;
  const toCome = onFlop ? 2 : 1;
  const exactHit = EvMath.hitProbability(outs, unseen, toCome);
  const approxHit = EvMath.ruleOf2And4(outs, toCome);
  const nextCardHit = EvMath.hitProbability(outs, unseen, 1);

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <ToolsSubnav />

      <div>
        <h1 className="text-xl font-bold tracking-tight text-white sm:text-3xl">
          EV &amp; GTO Math Calculators
        </h1>
        <p className="mt-1 text-xs text-[var(--text-muted)] sm:text-sm">
          Interactive formulas directly powered by <code className="rounded bg-[var(--panel-alt)] px-1.5 py-0.5 text-xs text-[var(--text)]">EvMath</code> from the simulation engine.
        </p>
      </div>

      {/* Mobile 4-pill switcher */}
      <div
        className="grid grid-cols-4 gap-1 rounded-xl border border-[var(--border)] bg-[var(--panel)] p-1 lg:hidden"
        role="tablist"
        aria-label="Calculator switcher"
      >
        {(
          [
            { id: "odds", label: "Pot Odds" },
            { id: "bluff", label: "Bluff EV" },
            { id: "geo", label: "Geo / SPR" },
            { id: "outs", label: "Outs" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={mobileCalc === tab.id}
            onClick={() => setMobileCalc(tab.id)}
            className={`rounded-lg py-2 text-[11px] font-semibold transition-all ${
              mobileCalc === tab.id
                ? "bg-[var(--panel-alt)] text-white shadow-sm ring-1 ring-white/10"
                : "text-[var(--text-muted)]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid min-w-0 gap-4 sm:gap-5 lg:grid-cols-2">
        {/* Card 1: Pot Odds & Call EV */}
        <section
          className={`card-surface min-w-0 flex-col gap-4 rounded-xl border-t-2 border-t-[var(--accent)] p-4 sm:p-5 lg:flex ${
            mobileCalc === "odds" ? "flex" : "hidden"
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-white">
                Pot Odds &amp; Call EV
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                With equity realization R-factor adjustment
              </p>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                evCall >= 0
                  ? "bg-[var(--green)]/15 text-[var(--green)]"
                  : "bg-[var(--red)]/15 text-[var(--red)]"
              }`}
            >
              {evCall >= 0 ? "+EV Call" : "-EV Fold"}
            </span>
          </div>

          <div className="space-y-3">
            <SliderRow
              label="Pot (incl. bet)"
              value={callPot}
              min={1}
              max={200}
              step={0.5}
              unit="BB"
              onChange={(v) => {
                setCallPot(v);
                if (callAmt >= v) {
                  setCallAmt(Math.max(0.5, v - 0.5));
                }
              }}
            />
            <SliderRow
              label="Amount to Call"
              value={callAmt}
              min={0.5}
              max={199.5}
              step={0.5}
              unit="BB"
              onChange={(v) => {
                setCallAmt(v);
                if (v >= callPot) {
                  setCallPot(Math.min(200, v + 0.5));
                }
              }}
            />
            <SliderRow
              label="Raw Equity"
              value={rawEqPct}
              min={0}
              max={100}
              step={1}
              unit="%"
              onChange={setRawEqPct}
            />
            <SliderRow
              label="Realization R-Factor"
              value={rFactor}
              min={0.4}
              max={1.4}
              step={0.05}
              unit="×"
              onChange={setRFactor}
            />
          </div>

          {/* Equity vs Required threshold visual */}
          <div className="space-y-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 p-3">
            <div className="flex justify-between text-[11px] text-[var(--text-muted)]">
              <span>Realized Eq ({(realizedEq * 100).toFixed(1)}%)</span>
              <span>Required ({(reqEq * 100).toFixed(1)}%)</span>
            </div>
            <div className="relative h-3 w-full overflow-hidden rounded-full bg-[var(--panel-alt)]">
              <div
                className="h-full transition-[width] duration-150"
                style={{
                  width: `${Math.min(100, realizedEq * 100)}%`,
                  backgroundColor:
                    realizedEq >= reqEq ? "var(--green)" : "var(--red)",
                }}
              />
              <div
                className="absolute inset-y-0 w-0.5 bg-[var(--gold)]"
                style={{ left: `${Math.min(100, reqEq * 100)}%` }}
                title={`Break-even threshold: ${(reqEq * 100).toFixed(1)}%`}
              />
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
              <div>
                <div className="text-[var(--text-muted)]">Call EV vs Fold</div>
                <div
                  className={`font-mono text-base font-bold tabular-nums ${
                    evCall >= 0 ? "text-[var(--green)]" : "text-[var(--red)]"
                  }`}
                >
                  {evCall >= 0 ? "+" : ""}
                  {evCall.toFixed(2)} BB
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">Pot Odds / MDF</div>
                <div className="font-mono text-base font-bold text-white tabular-nums">
                  {potOddsRatio.toFixed(2)}:1{" "}
                  <span className="text-xs font-normal text-[var(--gold)]">
                    ({mdfCall !== null ? `${(mdfCall * 100).toFixed(1)}%` : "—"})
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Card 2: Semi-Bluff EV, Alpha & Polarized Bluff Ratio */}
        <section
          className={`card-surface min-w-0 flex-col gap-4 rounded-xl border-t-2 border-t-[var(--red)] p-4 sm:p-5 lg:flex ${
            mobileCalc === "bluff" ? "flex" : "hidden"
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-white">
                Bet / Semi-Bluff EV &amp; Bluff Ratio
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                EV vs fold (compare vs checking if first to act) · alpha &amp; polarized ratio
              </p>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                evBet >= 0
                  ? "bg-[var(--green)]/15 text-[var(--green)]"
                  : "bg-[var(--red)]/15 text-[var(--red)]"
              }`}
            >
              EV vs Fold: {evBet >= 0 ? "+" : ""}
              {evBet.toFixed(2)} BB
            </span>
          </div>

          <div className="space-y-3">
            <SliderRow
              label="Pot Before Bet"
              value={betPot}
              min={0.5}
              max={200}
              step={0.5}
              unit="BB"
              onChange={setBetPot}
            />
            <SliderRow
              label="Bet Size"
              value={betSize}
              min={0.5}
              max={200}
              step={0.5}
              unit="BB"
              onChange={setBetSize}
            />
            <SliderRow
              label="Fold Equity"
              value={foldEqPct}
              min={0}
              max={100}
              step={1}
              unit="%"
              onChange={setFoldEqPct}
            />
            <SliderRow
              label="Equity When Called"
              value={eqCalledPct}
              min={0}
              max={100}
              step={1}
              unit="%"
              onChange={setEqCalledPct}
            />
          </div>

          <div className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 p-3 text-xs">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--accent)]">
                Value {((1 - bluffShare) * 100).toFixed(1)}%
              </span>
              <span className="text-[var(--red)]">
                Bluff {(bluffShare * 100).toFixed(1)}% ({valuePerBluff.toFixed(2)}:1 v:b)
              </span>
            </div>
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-[var(--panel-alt)]">
              <div
                className="h-full bg-[var(--accent)] transition-[width] duration-150"
                style={{ width: `${(1 - bluffShare) * 100}%` }}
              />
              <div
                className="h-full bg-[#d04848] transition-[width] duration-150"
                style={{ width: `${bluffShare * 100}%` }}
              />
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2">
              <div>
                <div className="text-[var(--text-muted)]">Bet Size</div>
                <div className="font-mono text-sm font-bold text-white tabular-nums">
                  {((betSize / Math.max(0.01, betPot)) * 100).toFixed(0)}% pot
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">Alpha (Pure Bluff)</div>
                <div className="font-mono text-sm font-bold text-[var(--gold)] tabular-nums">
                  {(alpha * 100).toFixed(1)}%
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)]">Semi-Bluff BE FE</div>
                <div className="font-mono text-sm font-bold text-[var(--green)] tabular-nums">
                  {(beFe * 100).toFixed(1)}%
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Card 3: Geometric Bet Sizing & SPR */}
        <section
          className={`card-surface min-w-0 flex-col gap-4 rounded-xl border-t-2 border-t-[var(--gold)] p-4 sm:p-5 lg:flex ${
            mobileCalc === "geo" ? "flex" : "hidden"
          }`}
        >
          <div>
            <h2 className="text-base font-bold text-white">
              Geometric Bet Sizing &amp; SPR
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Plan equal pot-fraction bets to commit effective stacks all-in
            </p>
          </div>

          <div className="space-y-3">
            <SliderRow
              label="Current Pot"
              value={geoPot}
              min={0.5}
              max={200}
              step={0.5}
              unit="BB"
              onChange={setGeoPot}
            />
            <SliderRow
              label="Effective Stack"
              value={geoStack}
              min={1}
              max={500}
              step={1}
              unit="BB"
              onChange={setGeoStack}
            />
            <div className="flex items-center justify-between pt-1 text-xs">
              <span className="text-[var(--text-muted)]">Streets Remaining</span>
              <div className="flex gap-1.5">
                {([3, 2, 1] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setGeoStreets(n)}
                    className={`rounded-md border px-3 py-1 font-mono text-xs font-semibold ${
                      geoStreets === n
                        ? "border-[var(--accent)] bg-[var(--accent)]/20 text-[var(--accent)]"
                        : "border-[var(--border)] bg-[var(--panel-alt)] text-[var(--text-muted)] hover:text-white"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 p-3 text-xs">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
              <div>
                <div className="text-[var(--text-muted)]">SPR</div>
                <div className="font-mono text-lg font-bold text-white tabular-nums">
                  {spr.toFixed(2)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[var(--text-muted)]">Geometric Size</div>
                <div className="font-mono text-lg font-bold text-[var(--gold)] tabular-nums">
                  {(geoFrac * 100).toFixed(1)}% pot
                </div>
              </div>
            </div>
            <div className="space-y-1 pt-1 font-mono tabular-nums">
              {streetPlan.map((row) => (
                <div
                  key={row.street}
                  className="flex items-center justify-between text-[var(--text)]"
                >
                  <span className="text-[var(--text-muted)]">
                    Street {row.street}
                  </span>
                  <span>
                    bet <strong className="text-[var(--green)]">{row.bet.toFixed(1)} BB</strong> into{" "}
                    {row.into.toFixed(1)} BB
                  </span>
                </div>
              ))}
              <div className="flex items-center justify-between border-t border-[var(--border)]/60 pt-1 font-bold text-white">
                <span>Final Pot (All-In)</span>
                <span>{runningPot.toFixed(1)} BB</span>
              </div>
            </div>
          </div>
        </section>

        {/* Card 4: Outs & Rule of 2 and 4 */}
        <section
          className={`card-surface min-w-0 flex-col gap-4 rounded-xl border-t-2 border-t-[var(--green)] p-4 sm:p-5 lg:flex ${
            mobileCalc === "outs" ? "flex" : "hidden"
          }`}
        >
          <div>
            <h2 className="text-base font-bold text-white">
              Outs &amp; Draw Probability
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Exact hypergeometric probability vs Rule of 2 &amp; 4
            </p>
          </div>

          <div className="space-y-3">
            <SliderRow
              label="Clean Outs"
              value={outs}
              min={1}
              max={25}
              step={1}
              unit="outs"
              onChange={setOuts}
            />

            <div className="flex flex-wrap gap-1.5">
              {OUTS_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setOuts(p.outs)}
                  className={`rounded border px-2 py-1 text-[11px] font-medium ${
                    outs === p.outs
                      ? "border-[var(--accent)] bg-[var(--accent)]/20 text-[var(--accent)]"
                      : "border-[var(--border)] bg-[var(--panel-alt)] text-[var(--text-muted)] hover:text-white"
                  }`}
                >
                  {p.label} ({p.outs})
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between pt-1 text-xs">
              <span className="text-[var(--text-muted)]">Street</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setOnFlop(true)}
                  className={`rounded-md border px-3 py-1 text-xs font-medium ${
                    onFlop
                      ? "border-[var(--accent)] bg-[var(--accent)]/20 text-[var(--accent)]"
                      : "border-[var(--border)] bg-[var(--panel-alt)] text-[var(--text-muted)] hover:text-white"
                  }`}
                >
                  Flop (2 cards)
                </button>
                <button
                  type="button"
                  onClick={() => setOnFlop(false)}
                  className={`rounded-md border px-3 py-1 text-xs font-medium ${
                    !onFlop
                      ? "border-[var(--accent)] bg-[var(--accent)]/20 text-[var(--accent)]"
                      : "border-[var(--border)] bg-[var(--panel-alt)] text-[var(--text-muted)] hover:text-white"
                  }`}
                >
                  Turn (1 card)
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg)]/60 p-3 text-xs">
            <div>
              <div className="text-[var(--text-muted)]">Exact Hit Probability</div>
              <div className="font-mono text-lg font-bold text-[var(--green)] tabular-nums">
                {(exactHit * 100).toFixed(2)}%
              </div>
            </div>
            <div>
              <div className="text-[var(--text-muted)]">
                Rule of {onFlop ? "4" : "2"} Approx
              </div>
              <div className="font-mono text-lg font-bold text-white tabular-nums">
                {(approxHit * 100).toFixed(1)}%{" "}
                <span className="text-xs font-normal text-[var(--gold)]">
                  ({approxHit - exactHit >= 0 ? "+" : ""}
                  {((approxHit - exactHit) * 100).toFixed(2)}%)
                </span>
              </div>
            </div>
            <div>
              <div className="text-[var(--text-muted)]">Next Card Only</div>
              <div className="font-mono text-sm font-bold text-[var(--text)] tabular-nums">
                {(nextCardHit * 100).toFixed(2)}%
              </div>
            </div>
            <div>
              <div className="text-[var(--text-muted)]">
                Break-Even Call Odds {onFlop ? "(All-In / 2 cards)" : "(1 card)"}
              </div>
              <div className="font-mono text-sm font-bold text-[var(--text)] tabular-nums">
                {exactHit > 0 ? `${((1 - exactHit) / exactHit).toFixed(2)} : 1` : "—"}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
