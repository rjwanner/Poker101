/** Serializable result of an equity calculation for N players. */
export interface EquityResultData {
  readonly equity: readonly number[];
  readonly win: readonly number[];
  readonly tie: readonly number[];
  readonly stdError: readonly number[];
  readonly categoryCounts: readonly (readonly number[])[];
  readonly samples: number;
  readonly exact: boolean;
}

/** Result of an equity calculation for N players. */
export class EquityResult implements EquityResultData {
  readonly equity: number[];
  readonly win: number[];
  readonly tie: number[];
  readonly stdError: number[];
  readonly categoryCounts: number[][];
  readonly samples: number;
  readonly exact: boolean;

  constructor(
    equity: number[],
    win: number[],
    tie: number[],
    stdError: number[],
    categoryCounts: number[][],
    samples: number,
    exact: boolean
  ) {
    this.equity = equity;
    this.win = win;
    this.tie = tie;
    this.stdError = stdError;
    this.categoryCounts = categoryCounts;
    this.samples = samples;
    this.exact = exact;
  }

  get players(): number {
    return this.equity.length;
  }

  equityOf(p: number): number {
    return this.equity[p];
  }

  winOf(p: number): number {
    return this.win[p];
  }

  tieOf(p: number): number {
    return this.tie[p];
  }

  stdErrorOf(p: number): number {
    return this.stdError[p];
  }

  ci95(p: number): number {
    return 1.96 * this.stdError[p];
  }

  categoryFrequency(p: number, category: number): number {
    return this.samples === 0 ? 0 : this.categoryCounts[p][category] / this.samples;
  }

  toData(): EquityResultData {
    return {
      equity: this.equity.slice(),
      win: this.win.slice(),
      tie: this.tie.slice(),
      stdError: this.stdError.slice(),
      categoryCounts: this.categoryCounts.map((row) => row.slice()),
      samples: this.samples,
      exact: this.exact,
    };
  }
}
