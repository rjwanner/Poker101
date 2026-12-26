import type { Rng } from "../core/rng";
import type { Seat } from "../engine/seat";
import type { Table } from "../engine/table";
import type { ActionType, LegalActions } from "../engine/types";
import { BoardStrength } from "../math/boardStrength";
import { type BoardTexture, BoardTextureAnalyzer } from "../math/boardTexture";
import { Combos } from "../math/combos";
import { EvMath } from "../math/evMath";
import { HandFeaturesAnalyzer } from "../math/handFeatures";
import { HandStrength } from "../math/handStrength";
import { BotProfile, type BotProfileDef } from "./botProfile";
import { PreflopCharts } from "./preflopCharts";

export interface BotDecision {
  readonly type: ActionType;
  readonly raiseTo: number;
}

/** Fast, calibrated bot decision-maker for all six BotProfile archetypes. */
export const BotPlayer = {
  choose(table: Table, seatIdx: number): BotDecision {
    const s = table.seat(seatIdx);
    const profile = s.profile ?? BotProfile.GTO;
    const la = table.legalActionsFor(seatIdx);
    const rng = table.rng();

    if (table.street() === "PREFLOP") {
      return choosePreflop(table, s, profile, la, rng);
    }
    return choosePostflop(table, s, profile, la, rng);
  },
} as const;

function choosePreflop(
  table: Table,
  s: Seat,
  p: BotProfileDef,
  la: LegalActions,
  rng: Rng
): BotDecision {
  const rec = PreflopCharts.recommend(table, s.index);
  const pct = HandStrength.percentileOf(s.hole[0]!, s.hole[1]!);
  const raises = table.preflopRaises();
  const bb = table.bigBlind();

  const r = rec.raiseFreq;
  const c = rec.callFreq;

  let cont = clamp((r + c) * p.vpipScale, 0.0, 1.0);
  const baseThresh =
    table.activeCount() === 2
      ? 0.65
      : raises === 0
        ? PreflopCharts.rfiChart(
            table.activeCount(),
            table.positionOf(s.index)
          ).raiseFreq()
        : raises === 1
          ? 0.3
          : 0.14;
  const scaledThresh = clamp(baseThresh * p.vpipScale, 0.04, 0.9);

  if (p.id !== "GTO") {
    if (pct <= scaledThresh) {
      cont = Math.max(cont, p.id === "NIT" ? 0.85 : 0.92);
    } else if (pct > scaledThresh * 1.25) {
      cont = Math.min(cont, 0.05);
    } else {
      cont = clamp(
        cont * 0.65 + (pct <= scaledThresh * 1.1 ? 0.3 : 0.0),
        0.0,
        1.0
      );
    }
  }

  if (raises >= 2 && p.id !== "MANIAC" && p.id !== "STATION") {
    const maxCont =
      p.id === "NIT"
        ? 0.07
        : p.id === "TAG"
          ? 0.11
          : p.id === "GTO"
            ? 0.13
            : 0.18;
    if (pct > maxCont) {
      cont *= 0.25;
    }
  }

  let raiseProb: number;
  let callProb: number;
  if (p.id === "GTO") {
    raiseProb = r;
    callProb = c;
  } else {
    let share =
      raises === 0 ? p.pfrShare : clamp(p.pfrShare * 0.6, 0.04, 0.72);
    if (raises === 0 && pct <= 0.08 && table.positionOf(s.index) !== "SB") {
      share = Math.max(share, 0.96);
    }
    if (raises >= 2) {
      share = pct <= 0.03 ? 0.75 : clamp(p.pfrShare * 0.35, 0.05, 0.55);
    }
    if (p.id === "STATION") {
      share = pct <= 0.025 ? 0.38 : Math.min(0.05, share * 0.45);
    }
    raiseProb = cont * share;
    callProb = cont - raiseProb;
  }

  const sum = raiseProb + callProb;
  if (sum > 1.0) {
    raiseProb /= sum;
    callProb /= sum;
  }

  const roll = rng.nextDouble();
  if (roll < raiseProb && la.canRaise) {
    let sizeBb = rec.sizingBb;
    if (p.id === "MANIAC") {
      sizeBb *= 1.15 + 0.3 * rng.nextDouble();
    } else if (raises === 0) {
      sizeBb = Math.max(2.2, sizeBb + (rng.nextDouble() - 0.5) * 0.4);
    }
    const target = clampRaise(Math.round(sizeBb * bb), la);
    return { type: la.isBet ? "BET" : "RAISE", raiseTo: target };
  }
  if (roll < raiseProb + callProb || la.canCheck) {
    return { type: la.canCheck ? "CHECK" : "CALL", raiseTo: 0 };
  }
  return { type: "FOLD", raiseTo: 0 };
}

function choosePostflop(
  table: Table,
  s: Seat,
  p: BotProfileDef,
  la: LegalActions,
  rng: Rng
): BotDecision {
  const bm = table.boardMask();
  const combo = Combos.indexOfCards(s.hole[0]!, s.hole[1]!);
  let strength = BoardStrength.get(bm.lo, bm.hi)[combo];
  if (Number.isNaN(strength)) {
    strength = 0.5;
  }
  const feat = HandFeaturesAnalyzer.analyze(s.holeLo(), s.holeHi(), bm.lo, bm.hi);
  const tex = BoardTextureAnalyzer.analyze(bm.lo, bm.hi);
  const isPfa = table.preflopAggressorSeat() === s.index;
  const hasDraw = feat.flushDraw || feat.oesd || feat.gutshot;
  const heroMaxCommit = s.handCommitted + s.stack;
  let effPot = 0;
  for (const seat of table.seats()) {
    effPot += Math.min(seat.handCommitted, heroMaxCommit);
  }
  const pot = Math.max(1.0, effPot);
  const ip = table.isInPosition(s.index);

  const roll = rng.nextDouble();

  if (la.canCheck) {
    let baseBet: number;
    if (strength >= 0.78) {
      baseBet = ip ? 0.85 : 0.74;
    } else if (strength >= 0.58) {
      baseBet = 0.58;
    } else if (hasDraw) {
      baseBet = 0.58 * p.bluffScale;
    } else if (isPfa && table.street() === "FLOP") {
      baseBet = tex.wetness < 30 ? 0.78 : tex.wetness < 55 ? 0.56 : 0.36;
    } else {
      baseBet = (table.street() === "RIVER" ? 0.22 : 0.26) * p.bluffScale;
    }
    let betProb = clamp(baseBet * (0.45 + 0.65 * p.aggression), 0.04, 0.94);
    if (p.id === "STATION") {
      betProb = strength >= 0.88 ? 0.28 : strength >= 0.7 ? 0.08 : 0.02;
    }
    if (p.id === "MANIAC") {
      betProb = Math.min(0.94, betProb * 1.45 + 0.28);
    }

    if (la.canRaise && roll < betProb) {
      const frac = pickBetFraction(tex, strength, p, rng);
      const target = clampRaise(la.currentBet + Math.round(pot * frac), la);
      return { type: "BET", raiseTo: target };
    }
    return { type: "CHECK", raiseTo: 0 };
  }

  const reqEq = EvMath.requiredEquity(la.callAmount, pot);
  const potBefore = Math.max(1.0, pot - la.callAmount);
  const mdf = EvMath.mdf(potBefore, la.callAmount);
  let continueTarget = clamp(mdf * (0.78 / p.foldScale), 0.14, 0.88);
  if (table.inHandCount() > 2 && p.id !== "STATION") {
    continueTarget *= 0.84;
  }
  if (p.id === "STATION") {
    continueTarget = Math.min(0.94, continueTarget * 1.35 + 0.18);
  } else if (p.id === "NIT") {
    continueTarget = Math.max(0.16, continueTarget * 0.68);
  }

  let raiseProb = 0.0;
  if (la.canRaise) {
    if (strength >= 0.86) {
      raiseProb = 0.62 * p.aggression;
    } else if (strength >= 0.7) {
      raiseProb = 0.26 * p.aggression;
    } else if (hasDraw && table.street() !== "RIVER") {
      raiseProb = 0.3 * p.bluffScale;
    } else if (table.street() === "RIVER") {
      raiseProb = strength < 0.3 ? 0.14 * p.bluffScale : 0.02 * p.bluffScale;
    } else if (strength >= 0.5) {
      raiseProb = 0.08 * p.bluffScale;
    } else {
      raiseProb = 0.07 * p.bluffScale;
    }
    if (p.id === "STATION") {
      raiseProb = strength >= 0.94 ? 0.1 : 0.01;
    } else if (p.id === "NIT") {
      raiseProb *= 0.7;
    } else if (p.id === "MANIAC") {
      raiseProb = Math.min(0.68, raiseProb + 0.26);
    }
    raiseProb = clamp(raiseProb, 0.0, 0.78);
  }

  const callFloor = clamp(1.0 - continueTarget, 0.08, 0.88);
  let callProb: number;
  if (strength >= Math.max(0.76, callFloor)) {
    callProb = 1.0 - raiseProb;
  } else if (strength >= callFloor) {
    callProb = Math.max(0.0, (p.id === "STATION" ? 0.92 : 0.72) - raiseProb);
  } else if (feat.flushDraw && table.street() !== "RIVER" && reqEq < 0.38) {
    callProb = Math.max(0.0, 0.65 - raiseProb);
  } else if (feat.oesd && table.street() !== "RIVER" && reqEq < 0.33) {
    callProb = Math.max(0.0, 0.5 - raiseProb);
  } else {
    callProb = p.id === "STATION" ? 0.58 : p.id === "MANIAC" ? 0.2 : 0.0;
  }

  if (roll < raiseProb && la.canRaise) {
    const potAfterCall = pot + la.callAmount;
    const frac =
      p.id === "MANIAC" ? 1.0 : 0.65 + 0.25 * rng.nextDouble();
    const target = clampRaise(
      la.currentBet + Math.round(potAfterCall * frac),
      la
    );
    return { type: "RAISE", raiseTo: target };
  }
  if (roll < raiseProb + callProb) {
    return { type: "CALL", raiseTo: 0 };
  }
  return { type: "FOLD", raiseTo: 0 };
}

function pickBetFraction(
  tex: BoardTexture,
  strength: number,
  p: BotProfileDef,
  rng: Rng
): number {
  let base: number;
  if (tex.wetness < 28) {
    base = 0.33;
  } else if (tex.wetness < 55) {
    base = 0.55;
  } else {
    base = 0.75;
  }
  if (strength >= 0.85 && tex.wetness >= 45) {
    base = Math.max(base, 0.75);
  }
  if (p.id === "MANIAC") {
    base *= 1.35;
  } else if (p.id === "NIT") {
    base *= 0.9;
  }
  return clamp(base + (rng.nextDouble() - 0.5) * 0.14, 0.25, 1.35);
}

function clampRaise(target: number, la: LegalActions): number {
  if (target >= la.maxRaiseTo) return la.maxRaiseTo;
  return Math.max(la.minRaiseTo, target);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
