import { Positions } from "../engine/positions";
import type { Table } from "../engine/table";
import { Combos } from "../math/combos";
import { HandStrength } from "../math/handStrength";
import { Range } from "../math/range";

export type ChartScenario = "RFI" | "VS_OPEN" | "VS_3BET" | "VS_4BET";

export const CHART_SCENARIO_LABELS: Record<ChartScenario, string> = {
  RFI: "Raise First In (Unopened)",
  VS_OPEN: "Facing Open Raise",
  VS_3BET: "Facing 3-Bet",
  VS_4BET: "Facing 4-Bet+",
};

export interface PreflopChart {
  readonly raise: Float64Array;
  readonly call: Float64Array;
  readonly title: string;
  readonly note: string;
  readonly openSizeBb: number;
  fold(cls: number): number;
  raiseFreq(): number;
  callFreq(): number;
  foldFreq(): number;
  raiseRange(): Range;
  callRange(): Range;
  continueRange(): Range;
}

export interface PreflopRecommendation {
  readonly scenario: ChartScenario;
  readonly raiseFreq: number;
  readonly callFreq: number;
  readonly foldFreq: number;
  readonly sizingBb: number;
  readonly summary: string;
  readonly chart: PreflopChart;
}

function makeChart(
  raise: Float64Array,
  call: Float64Array,
  title: string,
  note: string,
  openSizeBb: number
): PreflopChart {
  const weightedAvg = (arr: Float64Array): number => {
    let s = 0;
    for (let c = 0; c < Combos.CLASSES; c++) {
      s += arr[c] * Combos.comboCount(c);
    }
    return s / Combos.COUNT;
  };
  return {
    raise,
    call,
    title,
    note,
    openSizeBb,
    fold(cls: number) {
      return Math.max(0.0, 1.0 - raise[cls] - call[cls]);
    },
    raiseFreq() {
      return weightedAvg(raise);
    },
    callFreq() {
      return weightedAvg(call);
    },
    foldFreq() {
      return Math.max(0.0, 1.0 - weightedAvg(raise) - weightedAvg(call));
    },
    raiseRange() {
      const r = Range.empty();
      for (let c = 0; c < Combos.CLASSES; c++) {
        if (raise[c] > 0.001) r.setClass(c, raise[c]);
      }
      return r;
    },
    callRange() {
      const r = Range.empty();
      for (let c = 0; c < Combos.CLASSES; c++) {
        if (call[c] > 0.001) r.setClass(c, call[c]);
      }
      return r;
    },
    continueRange() {
      const r = Range.empty();
      for (let c = 0; c < Combos.CLASSES; c++) {
        const tot = Math.min(1.0, raise[c] + call[c]);
        if (tot > 0.001) r.setClass(c, tot);
      }
      return r;
    },
  };
}

// Standard 100bb RFI chart definitions (exact parity with PreflopCharts.java).
const RFI_UTG9 = "66+, ATs+, AJo+, KTs+, QTs+, JTs, T9s, A9s:0.5, A5s:0.5, KQo:0.5, 98s:0.5";
const RFI_UTG1 = "55+, A9s+, AJo+, KTs+, QTs+, JTs, T9s, 98s, A5s-A4s, KQo, ATo:0.5, K9s:0.5";
const RFI_UTG2 = "55+, A8s+, A5s-A3s, ATo+, K9s+, KJo+, QTs+, JTs, T9s, 98s, 87s, KQo, Q9s:0.5";
const RFI_UTG6 = "55+, A8s+, A5s-A2s, ATo+, K9s+, KJo+, Q9s+, JTs, T9s, 98s, 87s:0.5, KQo, QJo:0.35, 44:0.4";
const RFI_LJ9  = "55+, A8s+, A5s-A2s, ATo+, K9s+, KJo+, Q9s+, J9s+, T9s, 98s, 87s, 76s:0.5, KQo, QJo:0.5, 44:0.5";
const RFI_HJ   = "44+, A6s+, A5s-A2s, ATo+, K9s+, KTo+, Q9s+, J9s+, T9s, 98s, 87s, 76s, 65s:0.5, QJo, KJo, 33:0.5";
const RFI_CO   = "22+, A2s+, A9o+, A8o:0.5, A5o:0.5, K8s+, KTo+, Q8s+, QTo+, J8s+, JTo, T8s+, 97s+, 86s+, 75s+, 65s, 54s, K7s:0.6, Q7s:0.3, T9o:0.35, 98s";
const RFI_BTN  = "22+, A2s+, A2o+, K2s+, K9o+, K8o:0.5, Q5s+, Q9o+, J7s+, J9o+, T7s+, T9o, 96s+, 98o, 85s+, 87o, 75s+, 76o, 64s+, 53s+, 43s";
const RFI_SB   = "22+, A2s+, A4o+, A3o:0.5, A2o:0.5, K3s+, K9o+, K8o:0.5, Q5s+, Q9o+, J6s+, J9o+, T6s+, T8o+, 96s+, 98o, 85s+, 87o, 74s+, 64s+, 53s+, 43s";
const RFI_HU   = "22+, A2s+, A2o+, K2s+, K2o+, Q2s+, Q2o+, J2s+, J4o+, J3o:0.5, T2s+, T5o+, T4o:0.5, 92s+, 95o+, 82s+, 85o+, 72s+, 74o+, 62s+, 64o+, 52s+, 53o+, 42s+, 43o, 32s";

const VS3B_VALUE_BASE = "KK+, AKs, QQ:0.75, AKo:0.65";
const VS3B_BLUFF_BASE = "A5s:0.55, A4s:0.45, A3s:0.25, KQs:0.20, KQo:0.15";
const VS4B_VALUE = "AA, KK, AKs:0.85, QQ:0.35, AKo:0.30";
const VS4B_CALL = "QQ:0.65, JJ:0.85, TT:0.50, AQs:0.70, AKo:0.60, AKs:0.15, AJs:0.35";

/** Approximated 100bb No-Limit Texas Hold'em GTO preflop charts covering 2-9 handed tables. */
export const PreflopCharts = {
  chart(
    numPlayers: number,
    heroPos: string,
    scenario: ChartScenario,
    openerPos?: string | null
  ): PreflopChart {
    const n = Math.max(2, Math.min(9, numPlayers));
    switch (scenario) {
      case "RFI":
        return PreflopCharts.rfiChart(n, heroPos);
      case "VS_OPEN":
        return PreflopCharts.vsOpenChart(
          n,
          heroPos,
          openerPos ?? PreflopCharts.defaultOpener(n, heroPos)
        );
      case "VS_3BET":
        return PreflopCharts.vs3BetChart(n, heroPos);
      case "VS_4BET":
        return PreflopCharts.vs4BetChart();
    }
  },

  rfiChart(numPlayers: number, heroPos: string): PreflopChart {
    const raise = new Float64Array(Combos.CLASSES);
    const call = new Float64Array(Combos.CLASSES);
    let notation: string;
    let sizeBb = 2.5;
    if (numPlayers === 2 && heroPos === "BTN") {
      notation = RFI_HU;
      sizeBb = 2.5;
    } else if (heroPos === "SB") {
      notation = RFI_SB;
      sizeBb = 3.0;
    } else if (heroPos === "BTN") {
      notation = RFI_BTN;
    } else if (heroPos === "CO") {
      notation = RFI_CO;
    } else if (heroPos === "HJ") {
      notation = RFI_HJ;
    } else if (heroPos === "LJ") {
      notation = RFI_LJ9;
    } else if (heroPos === "UTG+2") {
      notation = RFI_UTG2;
    } else if (heroPos === "UTG+1") {
      notation = RFI_UTG1;
    } else if (heroPos === "UTG" && numPlayers >= 8) {
      notation = RFI_UTG9;
    } else if (heroPos === "UTG") {
      notation = RFI_UTG6;
    } else if (heroPos === "BB") {
      // BB cannot RFI; when facing limpers this serves as a polarized iso-raise baseline.
      notation = RFI_HJ;
      sizeBb = 3.5;
    } else {
      notation = RFI_HJ;
    }
    fillFromRange(raise, Range.parse(notation));
    const title = `${numPlayers}-max ${heroPos} RFI (100bb)`;
    const note = `Open size: ${sizeBb} BB. Target raise-first-in frequency grows closer to the button.`;
    return makeChart(raise, call, title, note, sizeBb);
  },

  vsOpenChart(
    numPlayers: number,
    heroPos: string,
    openerPos: string
  ): PreflopChart {
    const openerRfi = PreflopCharts.rfiChart(numPlayers, openerPos).raiseRange();
    const openerPct = openerRfi.fraction();
    const isBb = heroPos === "BB";
    const isSb = heroPos === "SB";
    const isHu = numPlayers === 2;

    let target3Bet: number;
    let targetCall: number;
    let sizeBb: number;

    if (isBb && isHu) {
      target3Bet = 0.16;
      targetCall = 0.5;
      sizeBb = 10.0;
    } else if (isBb) {
      target3Bet = 0.055 + 0.115 * openerPct;
      targetCall = 0.13 + 0.64 * openerPct;
      sizeBb = 10.5;
    } else if (isSb) {
      target3Bet = 0.05 + 0.16 * openerPct;
      targetCall = 0.03 + 0.04 * openerPct;
      sizeBb = 10.0;
    } else {
      target3Bet = 0.05 + 0.16 * openerPct;
      targetCall = 0.06 + 0.16 * openerPct;
      sizeBb = 7.5;
    }

    const raise = new Float64Array(Combos.CLASSES);
    const call = new Float64Array(Combos.CLASSES);

    const val = HandStrength.top(target3Bet * 0.65);
    fillFromRange(raise, val);

    const bluffs = Range.parse(
      "A5s, A4s, A3s:0.75, A2s:0.5, KTs:0.45, K9s:0.35, QTs:0.35, J9s:0.35, 87s:0.4, 76s:0.4, 65s:0.4, 54s:0.35, AQo:0.4, KQo:0.3"
    );
    const bluffBudget =
      Math.max(0.0, target3Bet - weightedFraction(raise)) * Combos.COUNT;
    let acc = 0;
    const bluffOrder = [
      cls("A5s"), cls("A4s"), cls("A3s"), cls("A2s"), cls("KQs"), cls("KJs"),
      cls("KTs"), cls("QJs"), cls("QTs"), cls("JTs"), cls("J9s"), cls("T9s"),
      cls("87s"), cls("76s"), cls("65s"), cls("54s"), cls("K9s"), cls("Q9s"),
      cls("AQo"), cls("KQo"), cls("AJo"), cls("ATo"), cls("KJo"), cls("A5o"), cls("A4o"),
    ];
    for (let i = 0; i < bluffOrder.length; i++) {
      const c = bluffOrder[i];
      if (acc >= bluffBudget) break;
      const avail = Math.max(0.0, 1.0 - raise[c]);
      if (avail <= 0.01) continue;
      let w = bluffs.classWeight(c);
      if (w <= 0) w = 0.5;
      const take = Math.min(
        avail,
        Math.min(w, (bluffBudget - acc) / Combos.comboCount(c))
      );
      raise[c] += take;
      acc += take * Combos.comboCount(c);
    }

    const order = HandStrength.order();
    const callBudget = targetCall * Combos.COUNT;
    let callAcc = 0;
    for (let i = 0; i < order.length; i++) {
      const c = order[i];
      if (callAcc >= callBudget) break;
      const avail = Math.max(0.0, 1.0 - raise[c]);
      if (avail <= 0.01) continue;
      let mult = 1.0;
      if (Combos.isSuited(c)) {
        mult = 1.0;
      } else if (Combos.isPair(c)) {
        mult = 1.0;
      } else if (isBb && Combos.highRank(c) >= 10) {
        mult = 0.85;
      } else if (!isBb && Combos.lowRank(c) <= 8) {
        mult = 0.35;
      }
      const take = Math.min(
        avail,
        Math.min(mult, (callBudget - callAcc) / Combos.comboCount(c))
      );
      call[c] = take;
      callAcc += take * Combos.comboCount(c);
    }

    const title = `${numPlayers}-max ${heroPos} vs ${openerPos} Open (100bb)`;
    const note = `3-bet size: ~${sizeBb.toFixed(1)} BB (${isBb || isSb ? "OOP ~4x" : "IP ~3x"}). Wider opener => wider 3-bet & defend range.`;
    return makeChart(raise, call, title, note, sizeBb);
  },

  vs3BetChart(numPlayers: number, heroPos: string): PreflopChart {
    const raise = new Float64Array(Combos.CLASSES);
    const call = new Float64Array(Combos.CLASSES);
    const rfi = PreflopCharts.rfiChart(numPlayers, heroPos).raiseRange();
    const rfiPct = rfi.fraction();

    fillFromRange(raise, Range.parse(VS3B_VALUE_BASE));
    const bluff4 = Range.parse(VS3B_BLUFF_BASE);
    for (let c = 0; c < Combos.CLASSES; c++) {
      const bw = bluff4.classWeight(c);
      if (bw > 0) {
        raise[c] = Math.min(1.0, raise[c] + bw * (0.7 + 0.8 * rfiPct));
      }
    }
    const targetContinue = Math.max(
      0.06,
      rfiPct * (heroPos === "BTN" || heroPos === "CO" ? 0.5 : 0.46)
    );
    const callBudget =
      Math.max(0.0, targetContinue - weightedFraction(raise)) * Combos.COUNT;
    let acc = 0;
    const order = HandStrength.order();
    for (let i = 0; i < order.length; i++) {
      const c = order[i];
      if (acc >= callBudget) break;
      if (rfi.classWeight(c) < 0.25) continue;
      const avail = Math.max(0.0, 1.0 - raise[c]);
      if (avail <= 0.01) continue;
      const take = Math.min(avail, (callBudget - acc) / Combos.comboCount(c));
      call[c] = take;
      acc += take * Combos.comboCount(c);
    }
    const title = `${numPlayers}-max ${heroPos} vs 3-Bet (100bb)`;
    const note =
      "Value 4-bets (AA/KK/QQ/AK) balanced with Ace-blocker bluffs (A5s/A4s). Calls roughly tighten OOP.";
    return makeChart(raise, call, title, note, 22.0);
  },

  vs4BetChart(): PreflopChart {
    const raise = new Float64Array(Combos.CLASSES);
    const call = new Float64Array(Combos.CLASSES);
    fillFromRange(raise, Range.parse(VS4B_VALUE));
    const c = Range.parse(VS4B_CALL);
    for (let i = 0; i < Combos.CLASSES; i++) {
      const avail = Math.max(0.0, 1.0 - raise[i]);
      call[i] = Math.min(avail, c.classWeight(i));
    }
    return makeChart(
      raise,
      call,
      "Facing 4-Bet+ (100bb)",
      "5-bet jam/raise value-heavy core (AA/KK/AKs) and flat medium-strong pairs/broadways with equity.",
      50.0
    );
  },

  recommend(table: Table, seatIdx: number): PreflopRecommendation {
    const n = Math.max(2, table.activeCount());
    const heroPos = table.positionOf(seatIdx);
    const seat = table.seat(seatIdx);
    const a = seat.hole[0]!;
    const b = seat.hole[1]!;
    const cIdx = Combos.classOf(a, b);
    const raises = table.preflopRaises();
    const bb = table.bigBlind();
    const currentBb = table.currentBet() / Math.max(1, bb);

    let scenario: ChartScenario;
    let chart: PreflopChart;
    let sizingBb: number;

    if (raises === 0) {
      scenario = "RFI";
      chart = PreflopCharts.rfiChart(n, heroPos);
      sizingBb = chart.openSizeBb;
      if (table.currentBet() <= bb && table.totalPot() > bb * 2) {
        sizingBb = Math.max(sizingBb, 3.5);
      }
    } else if (raises === 1) {
      scenario = "VS_OPEN";
      const openerPos =
        table.preflopAggressorSeat() >= 0
          ? table.positionOf(table.preflopAggressorSeat())
          : PreflopCharts.defaultOpener(n, heroPos);
      chart = PreflopCharts.vsOpenChart(n, heroPos, openerPos);
      const ip = table.isInPosition(seatIdx);
      sizingBb = Math.max(currentBb * (ip ? 3.0 : 4.0), chart.openSizeBb);
    } else if (raises === 2) {
      scenario = "VS_3BET";
      chart = PreflopCharts.vs3BetChart(n, heroPos);
      sizingBb = Math.max(currentBb * 2.3, 21.0);
    } else {
      scenario = "VS_4BET";
      chart = PreflopCharts.vs4BetChart();
      sizingBb = Math.min(
        table.settings().startingStackBb,
        Math.max(currentBb * 2.2, 45.0)
      );
    }

    const r = chart.raise[cIdx];
    let c = chart.call[cIdx];
    let f = chart.fold(cIdx);
    if (
      raises === 0 &&
      heroPos === "BB" &&
      table.legalActionsFor(seatIdx).canCheck
    ) {
      c += f;
      f = 0;
    }
    const label = Combos.classLabel(cIdx);
    const passiveVerb = raises === 0 && heroPos === "BB" ? "Check" : "Call";
    const summary = `${label} (${chart.title}): Raise ${(r * 100).toFixed(0)}% | ${passiveVerb} ${(c * 100).toFixed(0)}% | Fold ${(f * 100).toFixed(0)}%`;
    return { scenario, raiseFreq: r, callFreq: c, foldFreq: f, sizingBb, summary, chart };
  },

  defaultOpener(numPlayers: number, heroPos: string): string {
    const pos = Positions.names(numPlayers);
    if (heroPos === "BB" || heroPos === "SB") {
      return pos.length >= 3 ? pos[pos.length - 3] : pos[0];
    }
    return pos[0];
  },
} as const;

function fillFromRange(arr: Float64Array, r: Range): void {
  for (let c = 0; c < Combos.CLASSES; c++) {
    arr[c] = r.classWeight(c);
  }
}

function weightedFraction(arr: Float64Array): number {
  let s = 0;
  for (let c = 0; c < Combos.CLASSES; c++) {
    s += arr[c] * Combos.comboCount(c);
  }
  return s / Combos.COUNT;
}

function cls(handClass: string): number {
  return Range.classesOf(handClass)[0];
}
