import type { EquityResultData } from "../math/equityResult";
import type { Advice, DecisionSnapshot } from "../strategy/advice";

export type WorkerRequest =
  | {
      type: "COMPUTE_EQUITY";
      token: number;
      /** Hand or range strings (e.g. ["AsAh", "QQ+, AKs"]). */
      players: string[];
      board: string;
      dead?: string;
      iterations: number;
      seed?: number;
      progressInterval?: number;
    }
  | {
      type: "EVALUATE_DECISION";
      token: number;
      snapshot: DecisionSnapshot;
      iterations: number;
    }
  | {
      type: "CANCEL";
      token: number;
    };

export type WorkerResponse =
  | {
      type: "EQUITY_PROGRESS";
      token: number;
      result: EquityResultData;
      done: number;
      total: number;
    }
  | {
      type: "EQUITY_DONE";
      token: number;
      result: EquityResultData;
    }
  | {
      type: "DECISION_DONE";
      token: number;
      advice: Advice;
    }
  | {
      type: "ERROR";
      token: number;
      message: string;
    };
