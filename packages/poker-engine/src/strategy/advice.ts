import type { ActionType, LegalActions, Street } from "../engine/types";
import type { BoardTexture } from "../math/boardTexture";
import type { HandFeatures } from "../math/handFeatures";
import type { BotProfileId } from "./botProfile";
import type { ChartScenario } from "./preflopCharts";

/** JSON-serializable snapshot of an opponent (safe for Web Worker postMessage). */
export interface SerializedOppSnapshot {
  readonly seatIdx: number;
  readonly name: string;
  readonly position: string;
  readonly profileId: BotProfileId | null;
  /** 1,326-element range weight array (Float64Array transfers or copies cleanly). */
  readonly rangeWeights: number[];
  readonly vpipEst: number;
  readonly pfrEst: number;
  readonly foldToBetEst: number;
  readonly afEst: number;
  readonly handsObserved: number;
  readonly stackChips?: number;
  readonly allIn?: boolean;
}

export interface SerializedPreflopRec {
  readonly scenario: ChartScenario;
  readonly raiseFreq: number;
  readonly callFreq: number;
  readonly foldFreq: number;
  readonly sizingBb: number;
  readonly summary: string;
}

/**
 * Plain JSON-serializable snapshot of a decision point.
 * Safe to transfer directly across Web Worker postMessage boundaries.
 */
export interface DecisionSnapshot {
  readonly handNumber: number;
  readonly street: Street;
  readonly heroSeat: number;
  readonly position: string;
  readonly inPosition: boolean;
  readonly activeAtStart: number;
  readonly preflopRaises: number;
  readonly heroIsPreflopAggressor: boolean;
  readonly heroCards: readonly [string, string];
  readonly heroLo: number;
  readonly heroHi: number;
  readonly boardCards: readonly string[];
  readonly boardLo: number;
  readonly boardHi: number;
  readonly potChips: number;
  /** Contestable pot capped to Hero's max hand commitment (excludes uncalled opponent excess). */
  readonly effectivePotChips?: number;
  /** Effective bet size risked by the current street aggressor (for MDF / Alpha). */
  readonly facedBetChips?: number;
  /** Max street commitment any active opponent can match (caps Hero raise/shove risk). */
  readonly maxOppStreetCapChips?: number;
  readonly legal: LegalActions;
  readonly effectiveRemainingStack: number;
  readonly heroStackChips?: number;
  readonly heroRangeWeights?: readonly number[];
  readonly aggressorSeat?: number;
  readonly bigBlind: number;
  readonly opponents: readonly SerializedOppSnapshot[];
  readonly preflopRec: SerializedPreflopRec | null;
  readonly spotLabel: string;
}

export interface ActionOption {
  readonly type: ActionType;
  readonly label: string;
  readonly amountTo: number;
  readonly riskBb: number;
  readonly evBb: number;
  readonly foldEquity: number;
  readonly eqVsCalled: number;
  readonly bluffShareOpt: number;
  readonly gtoFreq: number;
  readonly note: string;
}

/** Immutable JSON-serializable output of Advisor.evaluate(). */
export interface Advice {
  readonly snapshot: DecisionSnapshot;
  readonly equity: number;
  readonly equityCi95: number;
  readonly realizedEquity: number;
  readonly rFactor: number;
  readonly categoryFreqs: readonly number[];
  readonly requiredEquity: number;
  readonly mdf: number;
  readonly alpha: number;
  readonly spr: number;
  readonly geoFraction: number;
  readonly rangeAdvantage: number;
  readonly nutAdvantage: number;
  readonly texture: BoardTexture;
  readonly features: HandFeatures;
  readonly options: readonly ActionOption[];
  readonly bestOption: ActionOption;
  readonly gtoSummary: string;
  readonly exploitNote: string;
  readonly villainSummary: string;
  readonly exactEquity: boolean;
  readonly equitySamples: number;
}
