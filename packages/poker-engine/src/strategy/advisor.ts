import { createRng } from "../core/rng";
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
import { HandStrength } from "../math/handStrength";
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
        stackChips: s.stack,
        allIn: s.allIn || s.stack === 0,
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

    const heroLiveRange = tracker.liveRangeOf(seatIdx, bm.lo, bm.hi);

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
      heroStackChips: hero.stack,
      heroRangeWeights: Array.from(heroLiveRange.w),
      aggressorSeat: table.preflopAggressorSeat(),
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
    const heroStackBb =
      (snap.heroStackChips ?? snap.effectiveRemainingStack) / bb;
    const effStackBb = snap.effectiveRemainingStack / bb;

    // Choose relevant opponents for baseline equity calculation.
    // On preflop unopened pots, comparing against 5–8 random hands simultaneously
    // badly distorts Hero's equity; evaluate against the BB / primary defender instead.
    const eqOpponents = selectPrimaryEquityOpponents(snap);
    const specs: HandSpec[] = [HandSpec.ofMask(snap.heroLo, snap.heroHi)];
    for (const o of eqOpponents) {
      specs.push(
        HandSpec.ofRange(new Range(Float64Array.from(o.rangeWeights)), o.name)
      );
    }
    const baseSeed = decisionSeed(snap);
    const eqRes = EquityCalculator.calculate(
      specs,
      snap.boardLo,
      snap.boardHi,
      0,
      0,
      Math.max(1000, iterations),
      { rng: createRng(baseSeed) }
    );
    const rawEq = eqRes.equityOf(0);
    const ci95 = eqRes.ci95(0);
    const cats = new Array<number>(9);
    for (let c = 0; c < 9; c++) {
      cats[c] = eqRes.categoryFrequency(0, c);
    }

    const baseR = equityRealization(snap);
    const anyLiveOpp = snap.opponents.some((o) => !isOppAllIn(o));
    const isAllInCallSpot =
      la.canCall && (toCallBb >= heroStackBb - 1e-6 || !anyLiveOpp);
    const postCallEffStackBb = Math.max(0, effStackBb - toCallBb);
    const postCallSpr = EvMath.spr(
      postCallEffStackBb,
      Math.max(0.01, effPotBb + toCallBb)
    );
    const callR = effectiveRealization(snap, baseR, isAllInCallSpot, postCallSpr);
    const realizedEq = clamp(rawEq * callR, 0.0, 1.0);

    const facedBetBb = la.canCall
      ? Math.min(effPotBb, (snap.facedBetChips ?? snap.legal.callAmount) / bb)
      : 0.0;
    const potBeforeBet = Math.max(0.01, effPotBb - facedBetBb);
    const reqEq = la.canCall ? EvMath.requiredEquity(toCallBb, effPotBb) : 0.0;
    const mdf = la.canCall ? EvMath.mdf(potBeforeBet, facedBetBb) : 1.0;
    const alpha = la.canCall ? EvMath.alpha(potBeforeBet, facedBetBb) : 0.0;
    const spr = EvMath.spr(effStackBb, Math.max(0.01, effPotBb));
    const streetsLeft =
      snap.street === "PREFLOP" ? 3 : STREET_INFO[snap.street].streetsLeft;
    const geoPotBase =
      la.canCall && snap.street !== "PREFLOP"
        ? Math.max(0.01, effPotBb + toCallBb)
        : Math.max(0.01, effPotBb);
    const geoStackBase =
      la.canCall && snap.street !== "PREFLOP"
        ? Math.max(0, effStackBb - toCallBb)
        : effStackBb;
    const geoFrac = EvMath.geometricFraction(geoStackBase, geoPotBase, streetsLeft);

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
      const fastIters = Math.max(1200, Math.floor(iterations / 2));
      for (const [target, code] of sizes) {
        options.push(
          evaluateAggressiveOption(
            snap,
            target,
            code,
            baseR,
            rawEq,
            texture,
            fastIters,
            baseSeed
          )
        );
      }
    }

    options = assignGtoFrequencies(snap, options, texture, rangeAdv);
    const best = selectBestOption(snap, options);

    return {
      snapshot: snap,
      equity: rawEq,
      equityCi95: ci95,
      realizedEquity: realizedEq,
      rFactor: callR,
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
    if (normType === "FOLD" || normType === "CHECK" || normType === "CALL") {
      if (matched) {
        chosenEv = matched.evBb;
        chosenLabel = matched.label;
      } else {
        chosenLabel = ACTION_LABEL[normType];
        chosenEv = best.evBb;
      }
    } else {
      const clampedTarget = clampTarget(Math.round(amountTo), snap.legal);
      const closeEnough =
        matched !== null &&
        Math.abs(matched.amountTo - clampedTarget) <= snap.bigBlind * 0.25;
      if (closeEnough && matched) {
        chosenEv = matched.evBb;
        chosenLabel = matched.label;
      } else {
        // Directly evaluate Hero's actual custom bet/raise size using CRN (no unfair bucket snapping)
        const baseR = equityRealization(snap);
        const fastIters = Math.max(
          1200,
          Math.floor((advice.equitySamples || 4000) / 2)
        );
        const customOpt = evaluateAggressiveOption(
          snap,
          clampedTarget,
          0,
          baseR,
          advice.equity,
          advice.texture,
          fastIters,
          decisionSeed(snap)
        );
        chosenEv = customOpt.evBb;
        chosenLabel =
          clampedTarget >= snap.legal.maxRaiseTo
            ? `All-In ${(clampedTarget / snap.bigBlind).toFixed(1)} BB`
            : `${normType === "BET" ? "Bet" : "Raise"} ${(clampedTarget / snap.bigBlind).toFixed(1)} BB`;
      }
    }

    // Check if the chosen action strictly matches the best option (including anchored preflop GTO choice)
    const isBestMatch =
      (normType === best.type &&
        (!isAggressiveAction(normType) ||
          Math.abs(amountTo - best.amountTo) <= snap.bigBlind * 0.25)) ||
      chosenLabel === best.label;

    const loss = isBestMatch ? 0.0 : Math.max(0.0, best.evBb - chosenEv);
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

function decisionSeed(snap: DecisionSnapshot): number {
  return (
    (snap.handNumber * 31 +
      STREET_INFO[snap.street].ordinal * 997 +
      snap.heroSeat * 131 +
      (snap.boardLo ^ snap.heroLo)) |
    0
  );
}

function isOppAllIn(o: SerializedOppSnapshot): boolean {
  return Boolean(o.allIn) || (o.stackChips !== undefined && o.stackChips <= 0);
}

function selectPrimaryEquityOpponents(
  snap: DecisionSnapshot
): readonly SerializedOppSnapshot[] {
  if (snap.opponents.length <= 1) return snap.opponents;
  if (snap.street === "PREFLOP") {
    if (snap.preflopRaises === 0) {
      // Unopened preflop: compare against BB (widest defender) rather than all 5–8 seats simultaneously.
      const bbOpp = snap.opponents.find((o) => o.position === "BB");
      return bbOpp ? [bbOpp] : [snap.opponents[0]];
    }
    // Facing open/3-bet/4-bet: prioritize actual aggressor + any already all-in / narrow-range callers.
    const aggSeat = snap.aggressorSeat;
    if (aggSeat !== undefined && aggSeat >= 0) {
      const aggOpp = snap.opponents.find((o) => o.seatIdx === aggSeat);
      if (aggOpp) return [aggOpp];
    }
    // Fallback: tightest estimated range (most likely the raiser/caller already committed)
    let bestOpp = snap.opponents[0];
    let minCombos = Number.POSITIVE_INFINITY;
    for (const o of snap.opponents) {
      const c = new Range(Float64Array.from(o.rangeWeights)).combos();
      if (c < minCombos) {
        minCombos = c;
        bestOpp = o;
      }
    }
    return [bestOpp];
  }
  return snap.opponents;
}

function evaluateAggressiveOption(
  snap: DecisionSnapshot,
  target: number,
  code: number,
  baseR: number,
  rawEq: number,
  texture: BoardTexture,
  fastIters: number,
  baseSeed: number
): ActionOption {
  const bb = snap.bigBlind;
  const la = snap.legal;
  const effPotBb = (snap.effectivePotChips ?? snap.potChips) / bb;
  const toCallBb = la.callAmount / bb;
  const sizeTag = sizeLabel(snap, target, code);
  const effTarget =
    snap.maxOppStreetCapChips !== undefined
      ? Math.min(target, snap.maxOppStreetCapChips)
      : target;
  const riskBb = Math.max(0.0, (effTarget - la.streetBet) / bb);
  const callerAddsBb = Math.max(0.0, (effTarget - la.currentBet) / bb);
  const potBeforeRaiseBb = Math.max(0.01, effPotBb + toCallBb);
  const betSizeForRatio = Math.max(0.01, callerAddsBb);
  const bluffShareOpt = EvMath.bluffShare(potBeforeRaiseBb, betSizeForRatio);
  const valToBluff = EvMath.valuePerBluff(potBeforeRaiseBb, betSizeForRatio);

  const isAllInRaise =
    effTarget >= la.maxRaiseTo - 1 ||
    (snap.maxOppStreetCapChips !== undefined &&
      effTarget >= snap.maxOppStreetCapChips - 1);
  const postRaiseEffStack = Math.max(0, snap.effectiveRemainingStack / bb - riskBb);
  const postRaisePot = Math.max(0.01, effPotBb + riskBb + callerAddsBb);
  const rFactor = effectiveRealization(
    snap,
    baseR,
    isAllInRaise,
    EvMath.spr(postRaiseEffStack, postRaisePot)
  );

  // Use dedicated Common Random Numbers seed for this decision so every sizing compares fairly.
  const crnSeed = (baseSeed ^ 0x5f3759df) | 0;

  let evBet: number;
  let foldEq: number;
  let eqVsCalled: number;

  if (snap.street === "PREFLOP" && snap.preflopRaises === 0) {
    // Realistic unopened preflop raise model:
    // Each opponent behind defends independently; when 1 calls they add full target (minus any blind posted).
    const res = evalPreflopOpenRaise(
      snap,
      effTarget / bb,
      riskBb,
      rFactor,
      fastIters,
      crnSeed
    );
    evBet = res.evBb;
    foldEq = res.allFold;
    eqVsCalled = res.eqVsCalled;
  } else {
    const foldProbs = estimateOppFoldProbs(snap, effPotBb, riskBb, callerAddsBb, texture);
    let allFold = 1.0;
    const activeIndices: number[] = [];
    const allInIndices: number[] = [];
    for (let i = 0; i < snap.opponents.length; i++) {
      if (isOppAllIn(snap.opponents[i])) {
        allInIndices.push(i);
        allFold = 0.0;
      } else {
        activeIndices.push(i);
        allFold *= foldProbs[i];
      }
    }
    foldEq = activeIndices.length === 0 ? 0.0 : clamp(allFold, 0.0, 0.88);

    // Compute exact probability of 0, 1, or 2+ live callers (excluding already all-in opponents)
    const nAct = activeIndices.length;
    if (nAct === 0) {
      // Everyone else is already all-in — cannot raise in practice, fallback to rawEq
      eqVsCalled = clamp(rawEq * rFactor, 0.0, 1.0);
      evBet = eqVsCalled * effPotBb;
    } else if (nAct === 1 && allInIndices.length === 0) {
      // Classic heads-up bet/raise
      const oppIdx = activeIndices[0];
      const oppCont = clamp(1.0 - foldProbs[oppIdx], 0.12, 0.98);
      eqVsCalled = evalEquityAgainstSubset(
        snap,
        [oppIdx],
        [oppCont],
        rFactor,
        fastIters,
        crnSeed
      );
      evBet = EvMath.evBet(foldEq, eqVsCalled, effPotBb, riskBb, callerAddsBb);
    } else {
      // Multiway exact cardinality decomposition (0 callers, 1 caller, 2+ callers)
      let p0 = allInIndices.length === 0 ? allFold : 0.0;
      let p1 = 0.0;
      let weightedEq1 = 0.0;
      const conts = activeIndices.map((idx) => clamp(1.0 - foldProbs[idx], 0.08, 0.98));

      // Probability of exactly one specific active opponent calling
      const pCallExact = activeIndices.map((_, k) => {
        let p = conts[k];
        for (let j = 0; j < nAct; j++) {
          if (j !== k) p *= foldProbs[activeIndices[j]];
        }
        return p;
      });
      const p1Sum = pCallExact.reduce((a, b) => a + b, 0);
      const pMulti = Math.max(0.0, 1.0 - p0 - p1Sum);

      // Compute primary 1-caller equity against the most likely caller (plus any all-in players)
      let primaryK = 0;
      for (let k = 1; k < nAct; k++) {
        if (conts[k] > conts[primaryK]) primaryK = k;
      }
      const primarySubset = [...allInIndices, activeIndices[primaryK]];
      const primaryConts = [
        ...allInIndices.map(() => 1.0),
        conts[primaryK],
      ];
      const eq1 = evalEquityAgainstSubset(
        snap,
        primarySubset,
        primaryConts,
        rFactor,
        fastIters,
        crnSeed
      );
      p1 = p1Sum;
      weightedEq1 = eq1;

      const avgCallersMulti = Math.max(
        2,
        allInIndices.length +
          activeIndices.reduce((acc, _, k) => acc + conts[k], 0)
      );
      const allOppIndices = snap.opponents.map((_, i) => i);
      const allOppConts = snap.opponents.map((o, i) => {
        if (isOppAllIn(o)) return 1.0;
        const pos = activeIndices.indexOf(i);
        return pos >= 0 ? conts[pos] : 0.5;
      });
      const eqMulti =
        pMulti > 0.01
          ? evalEquityAgainstSubset(
              snap,
              allOppIndices,
              allOppConts,
              rFactor,
              Math.max(800, Math.floor(fastIters * 0.75)),
              (crnSeed + 17) | 0
            )
          : eq1;

      const ev1 = eq1 * (effPotBb + riskBb + callerAddsBb) - riskBb;
      const evMulti =
        eqMulti * (effPotBb + riskBb + avgCallersMulti * callerAddsBb) - riskBb;
      evBet = p0 * effPotBb + p1 * ev1 + pMulti * evMulti;
      const callMass = Math.max(1e-6, p1 + pMulti);
      eqVsCalled = (p1 * weightedEq1 + pMulti * eqMulti) / callMass;
    }
  }

  const beFe = EvMath.breakEvenFoldEquity(
    eqVsCalled,
    effPotBb,
    riskBb,
    callerAddsBb
  );

  return {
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
  };
}

function evalPreflopOpenRaise(
  snap: DecisionSnapshot,
  targetBb: number,
  riskBb: number,
  rFactor: number,
  fastIters: number,
  crnSeed: number
): { evBb: number; allFold: number; eqVsCalled: number } {
  const effPotBb = (snap.effectivePotChips ?? snap.potChips) / snap.bigBlind;
  const sizeFactor = Math.max(0.75, targetBb / 2.5);
  // Large overbet opens (> 4 BB) drastically compress opponent defend ranges toward MDF
  const mdfScale =
    targetBb <= 4.0
      ? 1.0 / Math.pow(sizeFactor, 0.45)
      : Math.min(
          1.0 / Math.pow(4.0 / 2.5, 0.45),
          (2.5 / targetBb) * 1.15
        );

  // Per-opponent defend probability vs an open raise (BB defends widest, SB/in-position tighter)
  const opps = snap.opponents;
  const foldProbs: number[] = [];
  const defendRates: number[] = [];
  const callerAddsList: number[] = [];
  let allFold = 1.0;

  for (let i = 0; i < opps.length; i++) {
    const o = opps[i];
    if (isOppAllIn(o)) {
      foldProbs.push(0);
      defendRates.push(1.0);
      callerAddsList.push(0);
      allFold = 0;
      continue;
    }
    const fScale = o.profileId ? BotProfile[o.profileId].foldScale : 1.0;
    const baseDefend =
      o.position === "BB"
        ? 0.44
        : o.position === "SB"
          ? 0.14
          : o.position === "BTN"
            ? 0.18
            : 0.12;
    const minDefend = targetBb >= 15 ? 0.015 : 0.03;
    const defend = clamp(
      (baseDefend * mdfScale) / Math.max(0.65, fScale),
      minDefend,
      0.62
    );
    const postedBb = o.position === "BB" ? 1.0 : o.position === "SB" ? 0.5 : 0.0;
    const pFold = 1.0 - defend;
    foldProbs.push(pFold);
    defendRates.push(defend);
    callerAddsList.push(Math.max(0, targetBb - postedBb));
    allFold *= pFold;
  }

  allFold = clamp(allFold, 0.05, 0.96);
  const pCallTotal = 1.0 - allFold;

  // Estimate HU defend equity vs BB (or most likely caller) using realistic defending range
  const strength = HandStrength.comboStrengths();
  let primaryIdx = 0;
  for (let i = 1; i < opps.length; i++) {
    if (defendRates[i] > defendRates[primaryIdx]) primaryIdx = i;
  }
  const bbDefendFrac = clamp(defendRates[primaryIdx], 0.015, 0.6);
  const oppDefendRange = HandStrength.top(bbDefendFrac).without(
    snap.heroLo | snap.boardLo,
    snap.heroHi | snap.boardHi
  );
  const safeRange =
    oppDefendRange.isEmpty() || oppDefendRange.combos() < 2
      ? new Range(Float64Array.from(opps[primaryIdx].rangeWeights))
      : oppDefendRange;

  const huRes = EquityCalculator.calculate(
    [
      HandSpec.ofMask(snap.heroLo, snap.heroHi),
      HandSpec.ofRange(safeRange, opps[primaryIdx].name),
    ],
    snap.boardLo,
    snap.boardHi,
    0,
    0,
    fastIters,
    { rng: createRng(crnSeed) }
  );
  // Realization is strong when opening IP/premiums; avoid crushing strong hands in early position
  const openR = clamp(Math.max(rFactor, 0.92), 0.85, 1.12);
  const eq1 = clamp(huRes.equityOf(0) * openR, 0.0, 1.0);

  // Average incremental chips added by the single caller weighted by defend likelihood
  let defSum = 0;
  let weightedCallerAdd = 0;
  for (let i = 0; i < opps.length; i++) {
    defSum += defendRates[i];
    weightedCallerAdd += defendRates[i] * callerAddsList[i];
  }
  const avgCallerAddBb = defSum > 0 ? weightedCallerAdd / defSum : Math.max(0, targetBb - 1.0);

  // Approximate probability of 2+ callers vs 1 caller
  let p1 = 0;
  for (let i = 0; i < opps.length; i++) {
    let p = defendRates[i];
    for (let j = 0; j < opps.length; j++) {
      if (j !== i) p *= foldProbs[j];
    }
    p1 += p;
  }
  const pMulti = Math.max(0, pCallTotal - p1);
  // Slight multiway equity adjustment for 2+ callers while accounting for extra caller chips
  const eqMulti = clamp(eq1 * 0.78, 0.0, 1.0);
  const ev1 = eq1 * (effPotBb + riskBb + avgCallerAddBb) - riskBb;
  const evMulti = eqMulti * (effPotBb + riskBb + 2.0 * avgCallerAddBb) - riskBb;

  const evBb = allFold * effPotBb + p1 * ev1 + pMulti * evMulti;
  const eqVsCalled =
    pCallTotal > 1e-6 ? (p1 * eq1 + pMulti * eqMulti) / pCallTotal : eq1;

  // Keep `strength` referenced only to satisfy strict lint if needed
  void strength;

  return { evBb, allFold, eqVsCalled };
}

function evalEquityAgainstSubset(
  snap: DecisionSnapshot,
  oppIndices: readonly number[],
  contRates: readonly number[],
  rFactor: number,
  fastIters: number,
  seed: number
): number {
  const strength = BoardStrength.get(snap.boardLo, snap.boardHi);
  const specs: HandSpec[] = [HandSpec.ofMask(snap.heroLo, snap.heroHi)];
  for (let i = 0; i < oppIndices.length; i++) {
    const o = snap.opponents[oppIndices[i]];
    const r = new Range(Float64Array.from(o.rangeWeights));
    const keep = clamp(contRates[i], 0.1, 1.0);
    let narrowed = keep >= 0.96 ? r : r.topFraction(keep, strength);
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
    { rng: createRng(seed) }
  );
  return clamp(res.equityOf(0) * rFactor, 0.0, 1.0);
}

function effectiveRealization(
  snap: DecisionSnapshot,
  baseR: number,
  isAllInSpot: boolean,
  postActionSpr: number
): number {
  if (snap.street === "RIVER" || isAllInSpot) {
    return 1.0;
  }
  if (postActionSpr < 2.0) {
    const t = clamp(postActionSpr / 2.0, 0.0, 1.0);
    return 1.0 + (baseR - 1.0) * t;
  }
  return baseR;
}

function fmtSigned(v: number): string {
  return (v >= 0 ? "+" : "") + v.toFixed(2);
}

function equityRealization(snap: DecisionSnapshot): number {
  if (snap.street === "RIVER") return 1.0;
  const mw = Math.max(0, snap.opponents.length - 1);
  let base: number;
  switch (snap.street) {
    case "PREFLOP":
      base = snap.inPosition ? 1.08 : snap.position === "BB" ? 0.86 : 0.9;
      break;
    case "FLOP":
      base = snap.inPosition ? 1.06 : 0.88;
      break;
    case "TURN":
      base = snap.inPosition ? 1.03 : 0.94;
      break;
    default:
      base = 1.0;
  }
  return clamp(base - 0.03 * mw, 0.72, 1.14);
}

function computeAdvantage(snap: DecisionSnapshot): [number, number] {
  const str = BoardStrength.get(snap.boardLo, snap.boardHi);
  let heroRange: Range;
  if (snap.heroRangeWeights && snap.heroRangeWeights.length === Combos.COUNT) {
    heroRange = new Range(Float64Array.from(snap.heroRangeWeights));
  } else {
    heroRange = snap.heroIsPreflopAggressor
      ? PreflopCharts.rfiChart(
          Math.max(2, snap.activeAtStart),
          snap.position
        ).raiseRange()
      : Range.all();
  }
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
  const effPotChips = snap.effectivePotChips ?? snap.potChips;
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
    const potAfterCall = effPotChips + la.callAmount;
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
  const effPotChips = snap.effectivePotChips ?? snap.potChips;
  const verb = la.isBet ? "Bet " : "Raise ";
  if (target >= la.maxRaiseTo) {
    return `All-In ${(target / snap.bigBlind).toFixed(1)} BB`;
  }
  if (snap.street === "PREFLOP") {
    return `${verb}${(target / snap.bigBlind).toFixed(1)} BB`;
  }
  const potAfterCall = Math.max(1.0, effPotChips + la.callAmount);
  const pct = (100.0 * (target - la.currentBet)) / potAfterCall;
  return `${verb}${pct.toFixed(0)}% pot${code === 1 ? " (Geo)" : ""}`;
}

function estimateOppFoldProbs(
  snap: DecisionSnapshot,
  effPotBb: number,
  riskBb: number,
  callerAddsBb: number,
  texture: BoardTexture
): number[] {
  const probs: number[] = [];
  const potBefore = Math.max(0.01, effPotBb);
  const isRaise = snap.legal.canCall;
  const alphaForVillain = isRaise
    ? EvMath.alpha(
        Math.max(0.01, potBefore + riskBb),
        Math.max(0.01, callerAddsBb)
      )
    : EvMath.alpha(potBefore, Math.max(0.01, callerAddsBb));

  for (const o of snap.opponents) {
    if (isOppAllIn(o)) {
      probs.push(0.0);
      continue;
    }
    if (snap.street === "PREFLOP") {
      const sizeFactor = clamp(
        riskBb / (snap.preflopRaises === 0 ? 2.5 : 8.5),
        0.7,
        1.6
      );
      const base =
        snap.preflopRaises === 0 ? 0.58 : snap.preflopRaises === 1 ? 0.5 : 0.42;
      const fScale = o.profileId ? BotProfile[o.profileId].foldScale : 1.0;
      probs.push(clamp(base * Math.pow(sizeFactor, 0.35) * fScale, 0.12, 0.88));
    } else {
      const profileBias = o.foldToBetEst / 0.45;
      const texAdj =
        texture.wetness < 30 ? 1.05 : texture.wetness > 65 ? 0.9 : 1.0;
      probs.push(
        clamp(
          (0.18 + 0.85 * alphaForVillain) * profileBias * texAdj,
          0.08,
          0.85
        )
      );
    }
  }
  return probs;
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
    if (bestRaiseIdx >= 0) {
      freq[bestRaiseIdx] = rec.raiseFreq;
    } else if (callIdx >= 0) {
      // Cannot raise (e.g., facing all-in): roll raise frequency into call so sum == 1.0
      freq[callIdx] += rec.raiseFreq;
    } else if (foldIdx >= 0) {
      freq[foldIdx] += rec.raiseFreq;
    }
  } else {
    const effPotBb = (snap.effectivePotChips ?? snap.potChips) / snap.bigBlind;
    const temp = Math.max(0.35, effPotBb * 0.05);
    const logits = new Array<number>(raw.length);
    let maxLogit = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < raw.length; i++) {
      const bonus =
        rangeAdv > 0.03 && texture.wetness < 30 && raw[i].label.includes("33%")
          ? 0.18
          : 0.0;
      const logit = raw[i].evBb / temp + bonus;
      logits[i] = logit;
      if (logit > maxLogit) maxLogit = logit;
    }
    let sum = 0;
    for (let i = 0; i < raw.length; i++) {
      const d = logits[i] - maxLogit;
      const w = d < -10 ? 0 : Math.exp(d);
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

function selectBestOption(
  snap: DecisionSnapshot,
  options: ActionOption[]
): ActionOption {
  let maxEvOpt = options[0];
  for (let i = 1; i < options.length; i++) {
    if (options[i].evBb > maxEvOpt.evBb) {
      maxEvOpt = options[i];
    }
  }

  // Anchor preflop bestOption to the GTO chart when the chart specifies a clear preference
  // so Advisor never contradicts a strong GTO chart recommendation (e.g., AA/AKs vs Fold).
  if (snap.street === "PREFLOP" && snap.preflopRec) {
    let topGtoOpt = options[0];
    for (let i = 1; i < options.length; i++) {
      if (options[i].gtoFreq > topGtoOpt.gtoFreq) {
        topGtoOpt = options[i];
      }
    }
    if (topGtoOpt.gtoFreq >= 0.5) {
      return topGtoOpt;
    }
  }

  return maxEvOpt;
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
