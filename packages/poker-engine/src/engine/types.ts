export type Street = "PREFLOP" | "FLOP" | "TURN" | "RIVER" | "SHOWDOWN";

export const STREET_INFO: Record<
  Street,
  { label: string; boardCards: number; streetsLeft: number; ordinal: number }
> = {
  PREFLOP: { label: "Preflop", boardCards: 0, streetsLeft: 4, ordinal: 0 },
  FLOP: { label: "Flop", boardCards: 3, streetsLeft: 3, ordinal: 1 },
  TURN: { label: "Turn", boardCards: 4, streetsLeft: 2, ordinal: 2 },
  RIVER: { label: "River", boardCards: 5, streetsLeft: 1, ordinal: 3 },
  SHOWDOWN: { label: "Showdown", boardCards: 5, streetsLeft: 0, ordinal: 4 },
};

export type ActionType =
  | "FOLD"
  | "CHECK"
  | "CALL"
  | "BET"
  | "RAISE"
  | "POST_SB"
  | "POST_BB";

export const ACTION_LABEL: Record<ActionType, string> = {
  FOLD: "Fold",
  CHECK: "Check",
  CALL: "Call",
  BET: "Bet",
  RAISE: "Raise",
  POST_SB: "Posts SB",
  POST_BB: "Posts BB",
};

export function isAggressiveAction(type: ActionType): boolean {
  return type === "BET" || type === "RAISE";
}

export function isVoluntaryAction(type: ActionType): boolean {
  return type !== "POST_SB" && type !== "POST_BB";
}

export interface Action {
  readonly seat: number;
  readonly type: ActionType;
  readonly amountTo: number;
  readonly added: number;
  readonly allIn: boolean;
  readonly street: Street;
  readonly potBefore: number;
  readonly toCallBefore: number;
}

export interface LegalActions {
  readonly canCheck: boolean;
  readonly canCall: boolean;
  readonly callAmount: number;
  readonly canRaise: boolean;
  readonly minRaiseTo: number;
  readonly maxRaiseTo: number;
  readonly isBet: boolean;
  readonly currentBet: number;
  readonly streetBet: number;
}

export interface Award {
  readonly seat: number;
  readonly amount: number;
  readonly potName: string;
  readonly handDescription: string;
}

export interface HandResult {
  readonly handNumber: number;
  readonly showdown: boolean;
  readonly awards: Award[];
  readonly shownHands: Record<number, string>;
  readonly net: number[];
  readonly evNet: number[];
  allInAdjusted: boolean;
}

export type DecisionGrade =
  | "BEST"
  | "GOOD"
  | "INACCURACY"
  | "MISTAKE"
  | "BLUNDER";

export const GRADE_META: Record<
  DecisionGrade,
  { label: string; maxLossBb: number }
> = {
  BEST: { label: "Best", maxLossBb: 0.05 },
  GOOD: { label: "Good", maxLossBb: 0.25 },
  INACCURACY: { label: "Inaccuracy", maxLossBb: 0.75 },
  MISTAKE: { label: "Mistake", maxLossBb: 2.0 },
  BLUNDER: { label: "Blunder", maxLossBb: Number.POSITIVE_INFINITY },
};

export function gradeOf(evLossBb: number): DecisionGrade {
  const loss = Math.max(0.0, evLossBb);
  if (loss <= 0.05) return "BEST";
  if (loss <= 0.25) return "GOOD";
  if (loss <= 0.75) return "INACCURACY";
  if (loss <= 2.0) return "MISTAKE";
  return "BLUNDER";
}

export interface DecisionRecord {
  readonly handNumber: number;
  readonly street: Street;
  readonly position: string;
  readonly holeText: string;
  readonly boardText: string;
  readonly potBb: number;
  readonly toCallBb: number;
  readonly equity: number;
  readonly requiredEquity: number;
  readonly mdf: number;
  readonly chosenLabel: string;
  readonly bestLabel: string;
  readonly chosenEvBb: number;
  readonly bestEvBb: number;
  readonly evLossBb: number;
  readonly grade: DecisionGrade;
  readonly explanation: string;
}
