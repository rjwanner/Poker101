import { createRng, type Rng } from "../core/rng";
import type { Table } from "../engine/table";
import {
  ACTION_LABEL,
  type ActionType,
  type DecisionRecord,
  gradeOf,
  isAggressiveAction,
  type LegalActions,
  STREET_INFO,
} from "../engine/types";
import { BoardStrength } from "../math/boardStrength";
import { type BoardTexture, BoardTextureAnalyzer } from "../math/boardTexture";
import { Combos } from "../math/combos";
import { EquityCalculator } from "../math/equityCalculator";
import { EvMath } from "../math/evMath";
import { HandFeaturesAnalyzer } from "../math/handFeatures";
import { HandSpec } from "../math/handSpec";
import { Range } from "../math/range";
import type {
  ActionOption,
  Advice,
  DecisionSnapshot,
  SerializedOppSnapshot,
  SerializedPreflopRec,
} from "./advice";
import { BotProfile } from "./botProfile";
import { PreflopCharts } from "./preflopCharts";
import type { RangeTracker } from "./rangeTracker";

/** Real-time EV & GTO-inspired decision analyzer for No-Limit Texas Hold'em. */
export const Advisor = {
  /** Captures an immutable, JSON-serializable snapshot safe for Web Worker transfer. */
  snapshot(
    table: Table,
    tracker: RangeTracker,
    seatIdx: number
  ): DecisionSnapshot {
    const hero = table.seat(seatIdx);
    const bm = table.boardMask();
    const heroLo = hero.holeLo();
    const heroHi = hero.holeHi();
    const deadLo = heroLo | bm.lo;
    const deadHi = heroHi | bm.hi;

    const opponents: SerializedOppSnapshot[] = [];
    for (const s of table.seats()) {
      if (s.index === seatIdx || !s.inHand()) continue;
      const priorVpip = s.profile
        ? clamp(0.24 * s.profile.vpipScale, 0.1, 0.65)
        : 0.24;
      const priorPfr = s.profile
        ? clamp(priorVpip * s.profile.pfrShare, 0.05, 0.5)
        : 0.18;
      const priorFold = s.profile
        ? clamp(0.45 * s.profile.foldScale, 0.18, 0.72)
        : 0.45;
      const priorAf = s.profile ? 2.2 * s.profile.aggression : 2.2;
      const liveRange = tracker.liveRangeOf(s.index, deadLo, deadHi);
      opponents.push({
        seatIdx: s.index,
        name: s.name,
        position: table.positionOf(s.index),
        profileId: s.profile ? s.profile.id : null,
        rangeWeights: Array.from(liveRange.w),
        vpipEst: s.stats.vpipEstimate(priorVpip),
        pfrEst: s.stats.pfrEstimate(priorPfr),
        foldToBetEst: s.stats.foldToBetEstimate(priorFold),
        afEst: s.stats.afEstimate(priorAf),
        handsObserved: s.stats.hands,
      });
    }

    let preRec: SerializedPreflopRec | null = null;
    let spotLabel: string;
    if (table.street() === "PREFLOP") {
      const rec = PreflopCharts.recommend(table, seatIdx);
      preRec = {
        scenario: rec.scenario,
        raiseFreq: rec.raiseFreq,
        callFreq: rec.callFreq,
        foldFreq: rec.foldFreq,
        sizingBb: rec.sizingBb,
        summary: rec.summary,
      };
      spotLabel = rec.chart.title;
    } else {
      spotLabel =
        `${STREET_INFO[table.street()].label}${table.isInPosition(seatIdx) ? " (IP)" : " (OOP)"}` +
        (opponents.length > 1 ? ` | ${opponents.length + 1}-way` : " | HU");
    }

    const la = table.legalActionsFor(seatIdx);
    const heroMaxCommit = hero.handCommitted + hero.stack;
    let effectivePotChips = 0;
    let maxOppStreetCapChips = 0;
    for (const s of table.seats()) {
      effectivePotChips += Math.min(s.handCommitted, heroMaxCommit);
      if (s.index !== seatIdx && s.inHand()) {
        const oppCap = s.streetBet + s.stack;
        if (oppCap > maxOppStreetCapChips) {
          maxOppStreetCapChips = oppCap;
        }
      }
    }

    let facedBetChips = 0;
    if (la.canCall) {
      const heroStreetMax = hero.streetBet + hero.stack;
      const effCurrentBet = Math.min(la.currentBet, heroStreetMax);
      const actions = table.handActions();
      let lastAggAdded = 0;
      let lastAggPriorBet = 0;
      let foundAgg = false;
      for (let i = actions.length - 1; i >= 0; i--) {
        const a = actions[i];
        if (a.street !== table.street()) break;
        if (isAggressiveAction(a.type) && a.seat !== seatIdx) {
          lastAggAdded = a.added;
          lastAggPriorBet = Math.max(0, a.amountTo - a.added);
          foundAgg = true;
          break;
        }
      }
      if (foundAgg) {
        const effAggRisk = Math.max(0, effCurrentBet - lastAggPriorBet);
        facedBetChips = Math.min(lastAggAdded, Math.max(la.callAmount, effAggRisk));
      } else {
        facedBetChips = la.callAmount;
      }
    }

    return {
      handNumber: table.handNumber(),
      street: table.street(),
      heroSeat: seatIdx,
      position: table.positionOf(seatIdx),
      inPosition: table.isInPosition(seatIdx),
      activeAtStart: table.activeCount(),
      preflopRaises: table.preflopRaises(),
      heroIsPreflopAggressor: table.preflopAggressorSeat() === seatIdx,
      heroCards: [hero.hole[0]!.toString(), hero.hole[1]!.toString()],
      heroLo,
      heroHi,
      boardCards: table.board().map((c) => c.toString()),
      boardLo: bm.lo,
      boardHi: bm.hi,
      potChips: table.totalPot(),
      effectivePotChips,
      facedBetChips,
      maxOppStreetCapChips,
      legal: la,
      effectiveRemainingStack: table.effectiveRemainingStack(seatIdx),
      bigBlind: table.bigBlind(),
      opponents,
      preflopRec: preRec,
      spotLabel,
    };
  },

  evaluate(snap: DecisionSnapshot, iterations: number): Advice {
    const bb = snap.bigBlind;
    const effPotBb = (snap.effectivePotChips ?? snap.potChips) / bb;
    const toCallBb = snap.legal.callAmount / bb;
    const la = snap.legal;

    const specs: HandSpec[] = [HandSpec.ofMask(snap.heroLo, snap.heroHi)];
    for (const o of snap.opponents) {
      specs.push(
        HandSpec.ofRange(new Range(Float64Array.from(o.rangeWeights)), o.name)
      );
    }
    const seed =
      snap.handNumber * 31 +
      STREET_INFO[snap.street].ordinal * 997 +
      snap.heroSeat;
    const rng = createRng(seed);
    const eqRes = EquityCalculator.calculate(
      specs,
      snap.boardLo,
      snap.boardHi,
      0,
      0,
      Math.max(1000, iterations),
      { rng }
    );
    const rawEq = eqRes.equityOf(0);
    const ci95 = eqRes.ci95(0);
    const cats = new Array<number>(9);
    for (let c = 0; c < 9; c++) {
      cats[c] = eqRes.categoryFrequency(0, c);
    }

    const rFactor = equityRealization(snap);
    const realizedEq = clamp(rawEq * rFactor, 0.0, 1.0);

    const facedBetBb = la.canCall
      ? Math.min(effPotBb, (snap.facedBetChips ?? snap.legal.callAmount) / bb)
      : 0.0;
    const potBeforeBet = Math.max(0.01, effPotBb - facedBetBb);
    const reqEq = la.canCall ? EvMath.requiredEquity(toCallBb, effPotBb) : 0.0;
    const mdf = la.canCall ? EvMath.mdf(potBeforeBet, facedBetBb) : 1.0;
    const alpha = la.canCall ? EvMath.alpha(potBeforeBet, facedBetBb) : 0.0;
    const effStackBb = snap.effectiveRemainingStack / bb;
    const spr = EvMath.spr(effStackBb, Math.max(0.01, effPotBb));
    const streetsLeft =
      snap.street === "PREFLOP" ? 3 : STREET_INFO[snap.street].streetsLeft;
    const geoFrac = EvMath.geometricFraction(
      effStackBb,
      Math.max(0.01, effPotBb),
      streetsLeft
    );

    const texture = BoardTextureAnalyzer.analyze(snap.boardLo, snap.boardHi);
    const features = HandFeaturesAnalyzer.analyze(
      snap.heroLo,
      snap.heroHi,
      snap.boardLo,
      snap.boardHi
    );

    let rangeAdv = 0.0;
    let nutAdv = 0.0;
    if (snap.street !== "PREFLOP" && snap.opponents.length > 0) {
      const adv = computeAdvantage(snap);
      rangeAdv = adv[0];
      nutAdv = adv[1];
    }

    let options: ActionOption[] = [];
    if (la.canCall) {
      options.push({
        type: "FOLD",
        label: "Fold",
        amountTo: 0,
        riskBb: 0.0,
        evBb: 0.0,
        foldEquity: 0.0,
        eqVsCalled: 0.0,
        bluffShareOpt: 0.0,
        gtoFreq: 0.0,
        note: "Baseline (0.00 BB EV)",
      });
      const evCall = EvMath.evCall(realizedEq, effPotBb, toCallBb);
      options.push({
        type: "CALL",
        label: `Call ${toCallBb.toFixed(1)} BB`,
        amountTo: la.currentBet,
        riskBb: toCallBb,
        evBb: evCall,
        foldEquity: 0.0,
        eqVsCalled: realizedEq,
        bluffShareOpt: 0.0,
        gtoFreq: 0.0,
        note: `Need ${(reqEq * 100).toFixed(1)}% eq (realized ${(realizedEq * 100).toFixed(1)}%)`,
      });
    } else {
      options.push({
        type: "CHECK",
        label: "Check",
        amountTo: la.streetBet,
        riskBb: 0.0,
        evBb: realizedEq * effPotBb,
        foldEquity: 0.0,
        eqVsCalled: realizedEq,
        bluffShareOpt: 0.0,
        gtoFreq: 0.0,
        note: "Realize equity for free",
      });
    }

    if (la.canRaise) {
      const sizes = candidateRaiseSizes(snap, geoFrac, bb);
      const fastIters = Math.max(800, Math.floor(iterations / 4));
      const potBeforeRaiseBb = Math.max(0.01, effPotBb + toCallBb);
      for (const [target, code] of sizes) {
        const sizeTag = sizeLabel(snap, target, code);
        const effTarget =
          snap.maxOppStreetCapChips !== undefined
            ? Math.min(target, snap.maxOppStreetCapChips)
            : target;
        const riskBb = Math.max(0.0, (effTarget - la.streetBet) / bb);
        const callerAddsBb = Math.max(0.0, (effTarget - la.currentBet) / bb);
        const betSizeForRatio = Math.max(0.01, callerAddsBb);
        const bluffShareOpt = EvMath.bluffShare(
          potBeforeRaiseBb,
          betSizeForRatio
        );
        const valToBluff = EvMath.valuePerBluff(
          potBeforeRaiseBb,
          betSizeForRatio
        );
        const foldEq = estimateFoldEquity(snap, riskBb, callerAddsBb, texture);
        const eqVsCalled = estimateEquityVsCallingRange(
          snap,
          foldEq,
          rFactor,
          rawEq,
          fastIters,
          rng
        );
        const evBet = EvMath.evBet(
          foldEq,
          eqVsCalled,
          effPotBb,
          riskBb,
          callerAddsBb
        );
        const beFe = EvMath.breakEvenFoldEquity(
          eqVsCalled,
          effPotBb,
          riskBb,
          callerAddsBb
        );
        options.push({
          type: la.isBet ? "BET" : "RAISE",
          label: sizeTag,
          amountTo: target,
          riskBb,
          evBb: evBet,
          foldEquity: foldEq,
          eqVsCalled,
          bluffShareOpt,
          gtoFreq: 0.0,
          note: `FE ${(foldEq * 100).toFixed(0)}% (BE ${(beFe * 100).toFixed(0)}%) | Eq/call ${(eqVsCalled * 100).toFixed(0)}% | Bal ${valToBluff.toFixed(1)}:1 v:b`,
        });
      }
    }

    options = assignGtoFrequencies(snap, options, texture, rangeAdv);
    let best = options[0];
    for (let i = 1; i < options.length; i++) {
      if (options[i].evBb > best.evBb) {
        best = options[i];
      }
    }

    return {
      snapshot: snap,
      equity: rawEq,
      equityCi95: ci95,
      realizedEquity: realizedEq,
      rFactor,
      categoryFreqs: cats,
      requiredEquity: reqEq,
      mdf,
      alpha,
      spr,
      geoFraction: geoFrac,
      rangeAdvantage: rangeAdv,
      nutAdvantage: nutAdv,
      texture,
      features,
      options,
      bestOption: best,
      gtoSummary: buildGtoSummary(
        snap,
        best,
        texture,
        rangeAdv,
        nutAdv,
        spr,
        geoFrac
      ),
      exploitNote: buildExploitNote(snap, rawEq, reqEq),
      villainSummary: buildVillainSummary(snap),
      exactEquity: eqRes.exact,
      equitySamples: eqRes.samples,
    };
  },

  grade(
    advice: Advice,
    chosenType: ActionType,
    amountTo: number
  ): DecisionRecord {
    const snap = advice.snapshot;
    let normType: ActionType = chosenType;
    if (normType === "FOLD" && snap.legal.canCheck) normType = "CHECK";
    if (normType === "CALL" && snap.legal.canCheck) normType = "CHECK";
    if (normType === "BET" || normType === "RAISE") {
      normType = snap.legal.isBet ? "BET" : "RAISE";
    }

    let matched: ActionOption | null = null;
    if (normType === "FOLD" || normType === "CHECK" || normType === "CALL") {
      for (const o of advice.options) {
        if (o.type === normType) {
          matched = o;
          break;
        }
      }
    } else {
      let bestDiff = Number.POSITIVE_INFINITY;
      for (const o of advice.options) {
        if (isAggressiveAction(o.type)) {
          const diff = Math.abs(o.amountTo - amountTo);
          if (diff < bestDiff) {
            bestDiff = diff;
            matched = o;
          }
        }
      }
    }

    const best = advice.bestOption;
    let chosenLabel: string;
    let chosenEv: number;
    if (matched) {
      chosenEv = matched.evBb;
      if (
        isAggressiveAction(normType) &&
        Math.abs(matched.amountTo - amountTo) > snap.bigBlind / 2
      ) {
        chosenLabel = `${normType === "BET" ? "Bet" : "Raise"} ${(amountTo / snap.bigBlind).toFixed(1)} BB`;
      } else {
        chosenLabel = matched.label;
      }
    } else {
      chosenLabel = ACTION_LABEL[normType];
      chosenEv = best.evBb;
    }

    const loss = Math.max(0.0, best.evBb - chosenEv);
    const grade = gradeOf(loss);
    const holeText = snap.heroCards[0] + snap.heroCards[1];
    const boardText = snap.boardCards.join("");

    const explanation =
      grade === "BEST"
        ? `Optimal line (${best.label}). ${advice.gtoSummary}`
        : `Best was ${best.label} (${fmtSigned(best.evBb)} BB) vs ${chosenLabel} (${fmtSigned(chosenEv)} BB). EV lost: ${loss.toFixed(2)} BB.`;

    return {
      handNumber: snap.handNumber,
      street: snap.street,
      position: snap.position,
      holeText,
      boardText,
      potBb: (snap.effectivePotChips ?? snap.potChips) / snap.bigBlind,
      toCallBb: snap.legal.callAmount / snap.bigBlind,
      equity: advice.equity,
      requiredEquity: advice.requiredEquity,
      mdf: advice.mdf,
      chosenLabel,
      bestLabel: best.label,
      chosenEvBb: chosenEv,
      bestEvBb: best.evBb,
      evLossBb: loss,
      grade,
      explanation,
    };
  },
} as const;

function fmtSigned(v: number): string {
  return (v >= 0 ? "+" : "") + v.toFixed(2);
}

function equityRealization(snap: DecisionSnapshot): number {
  if (snap.street === "RIVER") return 1.0;
  const mw = Math.max(0, snap.opponents.length - 1);
  let base: number;
  switch (snap.street) {
    case "PREFLOP":
      base = snap.inPosition ? 1.12 : snap.position === "BB" ? 0.8 : 0.86;
      break;
    case "FLOP":
      base = snap.inPosition ? 1.08 : 0.86;
      break;
    case "TURN":
      base = snap.inPosition ? 1.04 : 0.94;
      break;
    default:
      base = 1.0;
  }
  return clamp(base - 0.04 * mw, 0.68, 1.18);
}

function computeAdvantage(snap: DecisionSnapshot): [number, number] {
  const str = BoardStrength.get(snap.boardLo, snap.boardHi);
  let heroRange = snap.heroIsPreflopAggressor
    ? PreflopCharts.rfiChart(
        Math.max(2, snap.activeAtStart),
        snap.position
      ).raiseRange()
    : Range.all();
  heroRange = heroRange.without(snap.boardLo, snap.boardHi);
  const vilRange = new Range(Float64Array.from(snap.opponents[0].rangeWeights));
  const hMean = weightedMean(heroRange, str);
  const vMean = weightedMean(vilRange, str);
  const hNut = weightedTail(heroRange, str, 0.82);
  const vNut = weightedTail(vilRange, str, 0.82);
  return [hMean - vMean, hNut - vNut];
}

function weightedMean(r: Range, s: Float64Array): number {
  let num = 0;
  let den = 0;
  for (let i = 0; i < Combos.COUNT; i++) {
    const w = r.weight(i);
    if (w > 0 && !Number.isNaN(s[i])) {
      num += w * s[i];
      den += w;
    }
  }
  return den === 0 ? 0.5 : num / den;
}

function weightedTail(r: Range, s: Float64Array, threshold: number): number {
  let num = 0;
  let den = 0;
  for (let i = 0; i < Combos.COUNT; i++) {
    const w = r.weight(i);
    if (w > 0 && !Number.isNaN(s[i])) {
      if (s[i] >= threshold) num += w;
      den += w;
    }
  }
  return den === 0 ? 0.0 : num / den;
}

function candidateRaiseSizes(
  snap: DecisionSnapshot,
  geoFrac: number,
  bb: number
): [number, number][] {
  const la = snap.legal;
  const raw: [number, number][] = [];
  if (snap.street === "PREFLOP") {
    if (snap.preflopRaises === 0) {
      raw.push([clampTarget(Math.round(2.5 * bb), la), 0]);
      raw.push([clampTarget(Math.round(3.5 * bb), la), 0]);
    } else {
      const mult1 = snap.inPosition ? 3 : 4;
      const t1 =
        snap.preflopRaises === 1
          ? la.currentBet * mult1
          : Math.round(la.currentBet * 2.3);
      raw.push([clampTarget(t1, la), 0]);
      raw.push([la.maxRaiseTo, 2]);
    }
  } else {
    const potAfterCall = snap.potChips + la.callAmount;
    for (const f of [0.33, 0.66, 1.0]) {
      const t = la.currentBet + Math.round(potAfterCall * f);
      raw.push([clampTarget(t, la), 0]);
    }
    if (geoFrac > 0.25 && geoFrac < 2.5) {
      const tg = la.currentBet + Math.round(potAfterCall * geoFrac);
      raw.push([clampTarget(tg, la), 1]);
    }
    if (snap.effectiveRemainingStack <= potAfterCall * 2.5) {
      raw.push([la.maxRaiseTo, 2]);
    }
  }
  const unique: [number, number][] = [];
  for (const cand of raw) {
    if (!unique.some((u) => Math.abs(u[0] - cand[0]) < bb * 0.4)) {
      unique.push(cand);
    }
  }
  return unique;
}

function clampTarget(t: number, la: LegalActions): number {
  if (t >= la.maxRaiseTo) return la.maxRaiseTo;
  return Math.max(la.minRaiseTo, t);
}

function sizeLabel(
  snap: DecisionSnapshot,
  target: number,
  code: number
): string {
  const la = snap.legal;
  const verb = la.isBet ? "Bet " : "Raise ";
  if (target >= la.maxRaiseTo) {
    return `All-In ${(target / snap.bigBlind).toFixed(1)} BB`;
  }
  if (snap.street === "PREFLOP") {
    return `${verb}${(target / snap.bigBlind).toFixed(1)} BB`;
  }
  const potAfterCall = Math.max(1.0, snap.potChips + la.callAmount);
  const pct = (100.0 * (target - la.currentBet)) / potAfterCall;
  return `${verb}${pct.toFixed(0)}% pot${code === 1 ? " (Geo)" : ""}`;
}

function estimateFoldEquity(
  snap: DecisionSnapshot,
  riskBb: number,
  callerAddsBb: number,
  texture: BoardTexture
): number {
  if (snap.opponents.length === 0) return 0.0;
  const potBefore = Math.max(0.01, snap.potChips / snap.bigBlind);
  const alpha = EvMath.alpha(potBefore, Math.max(0.01, callerAddsBb));
  let singleFold: number;
  if (snap.street === "PREFLOP") {
    const sizeFactor = clamp(
      riskBb / (snap.preflopRaises === 0 ? 2.5 : 8.5),
      0.7,
      1.5
    );
    const base =
      snap.preflopRaises === 0 ? 0.56 : snap.preflopRaises === 1 ? 0.5 : 0.42;
    const foldScale = avgFoldScale(snap);
    singleFold = clamp(base * Math.pow(sizeFactor, 0.35) * foldScale, 0.12, 0.88);
  } else {
    const foldEst = snap.opponents[0].foldToBetEst;
    const profileBias = foldEst / 0.45;
    const texAdj = texture.wetness < 30 ? 1.05 : texture.wetness > 65 ? 0.9 : 1.0;
    singleFold = clamp((0.18 + 0.85 * alpha) * profileBias * texAdj, 0.08, 0.85);
  }
  let allFold = 1.0;
  for (let i = 0; i < snap.opponents.length; i++) {
    allFold *= singleFold;
  }
  return clamp(allFold, 0.02, 0.85);
}

function avgFoldScale(snap: DecisionSnapshot): number {
  let sum = 0;
  for (const o of snap.opponents) {
    sum += o.profileId ? BotProfile[o.profileId].foldScale : 1.0;
  }
  return sum / Math.max(1, snap.opponents.length);
}

function estimateEquityVsCallingRange(
  snap: DecisionSnapshot,
  foldEq: number,
  rFactor: number,
  rawEq: number,
  fastIters: number,
  rng: Rng
): number {
  const perOppContinue = clamp(
    Math.pow(Math.max(0.05, 1.0 - foldEq), 1.0 / Math.max(1, snap.opponents.length)),
    0.18,
    0.95
  );
  if (perOppContinue >= 0.92) {
    return clamp(rawEq * rFactor, 0.0, 1.0);
  }
  const strength = BoardStrength.get(snap.boardLo, snap.boardHi);
  const specs: HandSpec[] = [HandSpec.ofMask(snap.heroLo, snap.heroHi)];
  for (const o of snap.opponents) {
    const r = new Range(Float64Array.from(o.rangeWeights));
    let narrowed = r.topFraction(perOppContinue, strength);
    if (narrowed.isEmpty() || narrowed.combos() < 1.0) {
      narrowed = r;
    }
    specs.push(HandSpec.ofRange(narrowed, o.name));
  }
  const res = EquityCalculator.calculate(
    specs,
    snap.boardLo,
    snap.boardHi,
    0,
    0,
    fastIters,
    { rng }
  );
  return clamp(res.equityOf(0) * rFactor, 0.0, 1.0);
}

function assignGtoFrequencies(
  snap: DecisionSnapshot,
  raw: ActionOption[],
  texture: BoardTexture,
  rangeAdv: number
): ActionOption[] {
  const freq = new Array<number>(raw.length).fill(0);
  if (snap.street === "PREFLOP" && snap.preflopRec) {
    const rec = snap.preflopRec;
    let bestRaiseIdx = -1;
    let bestRaiseEv = Number.NEGATIVE_INFINITY;
    let callIdx = -1;
    let foldIdx = -1;
    for (let i = 0; i < raw.length; i++) {
      const o = raw[i];
      if (o.type === "FOLD") foldIdx = i;
      else if (o.type === "CHECK" || o.type === "CALL") callIdx = i;
      else if (o.evBb > bestRaiseEv) {
        bestRaiseEv = o.evBb;
        bestRaiseIdx = i;
      }
    }
    if (foldIdx >= 0) freq[foldIdx] = rec.foldFreq;
    if (callIdx >= 0) freq[callIdx] = rec.callFreq;
    if (bestRaiseIdx >= 0) freq[bestRaiseIdx] = rec.raiseFreq;
  } else {
    let maxEv = Number.NEGATIVE_INFINITY;
    for (const o of raw) {
      if (o.evBb > maxEv) maxEv = o.evBb;
    }
    const temp = Math.max(0.45, (snap.potChips / snap.bigBlind) * 0.1);
    let sum = 0;
    for (let i = 0; i < raw.length; i++) {
      const ev = raw[i].evBb;
      const bonus =
        rangeAdv > 0.03 && texture.wetness < 30 && raw[i].label.includes("33%")
          ? 0.18
          : 0.0;
      const w = Math.exp(clamp((ev - maxEv) / temp + bonus, -12, 0));
      freq[i] = w;
      sum += w;
    }
    if (sum > 0) {
      for (let i = 0; i < freq.length; i++) {
        freq[i] /= sum;
      }
    }
  }
  return raw.map((o, i) => ({ ...o, gtoFreq: freq[i] }));
}

function buildGtoSummary(
  snap: DecisionSnapshot,
  best: ActionOption,
  texture: BoardTexture,
  rangeAdv: number,
  nutAdv: number,
  spr: number,
  geoFrac: number
): string {
  if (snap.street === "PREFLOP" && snap.preflopRec) {
    return snap.preflopRec.summary;
  }
  const adv =
    rangeAdv > 0.03
      ? "Hero range adv"
      : rangeAdv < -0.03
        ? "Villain range adv"
        : "Even ranges";
  const nut =
    nutAdv > 0.04
      ? " + nut adv"
      : nutAdv < -0.04
        ? " (villain nut adv)"
        : "";
  return `${texture.label} -> ${best.label} (${adv}${nut}, SPR ${spr.toFixed(1)}, geo ${(geoFrac * 100).toFixed(0)}% pot).`;
}

function buildExploitNote(
  snap: DecisionSnapshot,
  rawEq: number,
  reqEq: number
): string {
  if (snap.opponents.length === 0) return "";
  const id = snap.opponents[0].profileId;
  if (!id) return "";
  switch (id) {
    case "STATION":
      return "vs Calling Station: trim bluffs drastically and value-bet thinner with larger sizes.";
    case "NIT":
      return "vs Nit: steal blinds & c-bet wider; fold marginal bluff-catchers when they raise.";
    case "MANIAC":
      return "vs Maniac: widen calling range past baseline MDF; let them bluff into your made hands.";
    case "LAG":
      return "vs LAG: defend closer to full MDF and trap strong hands instead of always fast-playing.";
    case "TAG":
      return "vs TAG: disciplined baseline opponent; look for thin positional steals and balanced bluffs.";
    case "GTO":
      return snap.legal.canCall && rawEq >= reqEq
        ? "vs GTO-Approx: profitable call vs balanced range; mix raises with nutted hands and draws."
        : "vs GTO-Approx: stick close to MDF and balanced bluff-to-value ratios.";
  }
}

function buildVillainSummary(snap: DecisionSnapshot): string {
  if (snap.opponents.length === 0) return "-";
  const v = snap.opponents[0];
  const r = new Range(Float64Array.from(v.rangeWeights));
  const tag = v.profileId ? BotProfile[v.profileId].shortName : "?";
  return `${v.name} (${v.position}, ${tag}): est. range ${(r.fraction() * 100).toFixed(0)}% (${r.combos().toFixed(0)} combos) | VPIP ${(v.vpipEst * 100).toFixed(0)}% / PFR ${(v.pfrEst * 100).toFixed(0)}% / FTB ${(v.foldToBetEst * 100).toFixed(0)}%`;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
