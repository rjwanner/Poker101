import { evaluateMask, HandEvaluator } from "../core/handEvaluator";
import {
  bitCountMask,
  cardHi,
  cardLo,
  maskHas,
  maskOverlaps,
} from "../core/mask";
import { createRng, type Rng } from "../core/rng";
import { Combos } from "./combos";
import { EquityResult } from "./equityResult";
import type { HandSpec } from "./handSpec";

const EXACT_EVAL_LIMIT = 4_000_000;

export interface EquityOptions {
  rng?: Rng;
  /** Called periodically during Monte Carlo sampling with partial results. */
  onProgress?: (partial: EquityResult, done: number, total: number) => void;
  /** Progress emission interval in Monte Carlo samples (default: 5000). */
  progressInterval?: number;
  /** Optional cancellation check polled between batches. */
  shouldCancel?: () => boolean;
}

/**
 * Equity calculator supporting any mix of fixed hands and weighted ranges,
 * a partial board, and dead cards.
 * - Uses exact enumeration when all players have fixed hands and runouts*n <= 4,000,000.
 * - Otherwise uses joint-rejection weighted Monte Carlo with unbiased blocker handling.
 */
export const EquityCalculator = {
  calculate(
    players: readonly HandSpec[],
    boardLo: number,
    boardHi: number,
    deadLo: number,
    deadHi: number,
    iterations: number,
    options?: EquityOptions
  ): EquityResult {
    const n = players.length;
    if (n < 2) {
      throw new Error("Need at least two players");
    }
    const boardCount = bitCountMask(boardLo, boardHi);
    if (boardCount > 5) {
      throw new Error("Board has more than 5 cards");
    }
    if (maskOverlaps(boardLo, boardHi, deadLo, deadHi)) {
      throw new Error("Card appears on both board and dead cards");
    }
    let usedLo = boardLo | deadLo;
    let usedHi = boardHi | deadHi;
    let allFixed = true;
    let rangePlayers = 0;

    for (let i = 0; i < n; i++) {
      const p = players[i];
      if (p.isFixed()) {
        if (bitCountMask(p.fixedLo, p.fixedHi) !== 2) {
          throw new Error("Each hand needs exactly two cards");
        }
        if (maskOverlaps(p.fixedLo, p.fixedHi, usedLo, usedHi)) {
          throw new Error(`Card conflict involving ${p.label}`);
        }
        usedLo |= p.fixedLo;
        usedHi |= p.fixedHi;
      } else {
        allFixed = false;
        rangePlayers++;
      }
    }

    const need = 5 - boardCount;
    const remaining = 52 - bitCountMask(usedLo, usedHi);
    if (remaining < 2 * rangePlayers + need) {
      throw new Error("Not enough cards left in deck to complete this calculation");
    }
    if (allFixed) {
      const runouts = choose(remaining, need);
      if (runouts * n <= EXACT_EVAL_LIMIT) {
        return enumerate(
          players,
          boardLo,
          boardHi,
          usedLo,
          usedHi,
          need,
          options?.shouldCancel
        );
      }
    }
    const rng = options?.rng ?? createRng();
    const safeIterations = Number.isFinite(iterations)
      ? Math.max(100, Math.floor(iterations))
      : 100;
    return monteCarlo(
      players,
      boardLo,
      boardHi,
      usedLo,
      usedHi,
      need,
      safeIterations,
      rng,
      options
    );
  },
} as const;

function enumerate(
  players: readonly HandSpec[],
  boardLo: number,
  boardHi: number,
  usedLo: number,
  usedHi: number,
  need: number,
  shouldCancel?: () => boolean
): EquityResult {
  const n = players.length;
  const handLo = new Int32Array(n);
  const handHi = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    handLo[i] = players[i].fixedLo;
    handHi[i] = players[i].fixedHi;
  }
  const free: number[] = [];
  for (let c = 0; c < 52; c++) {
    if (!maskHas(usedLo, usedHi, c)) {
      free.push(c);
    }
  }
  const acc = new Accumulator(n);
  const cancelState = { cancelled: false };
  enumerateRec(free, 0, need, boardLo, boardHi, handLo, handHi, acc, shouldCancel, cancelState);
  return acc.result(!cancelState.cancelled);
}

function enumerateRec(
  free: number[],
  start: number,
  need: number,
  boardLo: number,
  boardHi: number,
  handLo: Int32Array,
  handHi: Int32Array,
  acc: Accumulator,
  shouldCancel?: () => boolean,
  cancelState?: { cancelled: boolean }
): void {
  if (cancelState?.cancelled) return;
  if (need === 0) {
    acc.add(handLo, handHi, boardLo, boardHi);
    if (shouldCancel && cancelState && (acc.samples & 4095) === 0 && shouldCancel()) {
      cancelState.cancelled = true;
    }
    return;
  }
  const limit = free.length - need;
  for (let i = start; i <= limit; i++) {
    if (cancelState?.cancelled) return;
    const id = free[i];
    enumerateRec(
      free,
      i + 1,
      need - 1,
      boardLo | cardLo(id),
      boardHi | cardHi(id),
      handLo,
      handHi,
      acc,
      shouldCancel,
      cancelState
    );
  }
}

function monteCarlo(
  players: readonly HandSpec[],
  boardLo: number,
  boardHi: number,
  fixedUsedLo: number,
  fixedUsedHi: number,
  need: number,
  iterations: number,
  rng: Rng,
  options?: EquityOptions
): EquityResult {
  const n = players.length;
  const handLo = new Int32Array(n);
  const handHi = new Int32Array(n);
  const comboIdx: (Int16Array | null)[] = new Array(n).fill(null);
  const cumulative: (Float64Array | null)[] = new Array(n).fill(null);

  for (let i = 0; i < n; i++) {
    const p = players[i];
    if (p.isFixed()) {
      handLo[i] = p.fixedLo;
      handHi[i] = p.fixedHi;
      continue;
    }
    const r = p.range!;
    const idxArr: number[] = [];
    const cumArr: number[] = [];
    let total = 0;
    for (let c = 0; c < Combos.COUNT; c++) {
      const w = r.weight(c);
      if (
        w > 0 &&
        !maskOverlaps(Combos.MASK_LO[c], Combos.MASK_HI[c], fixedUsedLo, fixedUsedHi)
      ) {
        total += w;
        idxArr.push(c);
        cumArr.push(total);
      }
    }
    if (idxArr.length === 0) {
      throw new Error(
        `Range for ${p.label} has no combos left after card removal`
      );
    }
    comboIdx[i] = Int16Array.from(idxArr);
    cumulative[i] = Float64Array.from(cumArr);
  }

  const acc = new Accumulator(n);
  const rawInterval = options?.progressInterval ?? 5000;
  const interval = Number.isFinite(rawInterval)
    ? Math.max(1, Math.floor(rawInterval))
    : 5000;
  const onProgress = options?.onProgress;
  const shouldCancel = options?.shouldCancel;

  if (shouldCancel && shouldCancel()) {
    return acc.result(false);
  }

  let done = 0;
  let failures = 0;
  const maxFailures = iterations * 50 + 10000;

  while (done < iterations) {
    let usedLo = fixedUsedLo;
    let usedHi = fixedUsedHi;
    let ok = true;

    for (let i = 0; i < n; i++) {
      const cum = cumulative[i];
      if (cum === null) {
        continue;
      }
      const r = rng.nextDouble() * cum[cum.length - 1];
      const pos = binarySearch(cum, r);
      const c = comboIdx[i]![pos];
      const mLo = Combos.MASK_LO[c];
      const mHi = Combos.MASK_HI[c];
      if (maskOverlaps(mLo, mHi, usedLo, usedHi)) {
        ok = false;
        break;
      }
      handLo[i] = mLo;
      handHi[i] = mHi;
      usedLo |= mLo;
      usedHi |= mHi;
    }

    if (!ok) {
      if (++failures > maxFailures) {
        throw new Error("Ranges are too card-constrained to sample");
      }
      continue;
    }

    let bLo = boardLo;
    let bHi = boardHi;
    for (let k = 0; k < need; k++) {
      let c: number;
      let cLo: number;
      let cHi: number;
      do {
        c = rng.nextInt(52);
        cLo = cardLo(c);
        cHi = cardHi(c);
      } while (((usedLo & cLo) | (usedHi & cHi)) !== 0);
      usedLo |= cLo;
      usedHi |= cHi;
      bLo |= cLo;
      bHi |= cHi;
    }

    acc.add(handLo, handHi, bLo, bHi);
    done++;

    if (done % interval === 0 && done < iterations) {
      if (onProgress) {
        onProgress(acc.result(false), done, iterations);
      }
      if (shouldCancel && shouldCancel()) {
        return acc.result(false);
      }
    }
  }
  return acc.result(false);
}

function binarySearch(cum: Float64Array, r: number): number {
  let lo = 0;
  let hi = cum.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (cum[mid] > r) {
      hi = mid;
    } else {
      lo = mid + 1;
    }
  }
  return lo;
}

function choose(n: number, k: number): number {
  if (k < 0 || k > n) {
    return 0;
  }
  let r = 1;
  for (let i = 1; i <= k; i++) {
    r = (r * (n - k + i)) / i;
  }
  return Math.round(r);
}

class Accumulator {
  readonly n: number;
  readonly share: Float64Array;
  readonly shareSq: Float64Array;
  readonly wins: Float64Array;
  readonly ties: Float64Array;
  readonly cats: number[][];
  readonly values: Int32Array;
  samples = 0;

  constructor(n: number) {
    this.n = n;
    this.share = new Float64Array(n);
    this.shareSq = new Float64Array(n);
    this.wins = new Float64Array(n);
    this.ties = new Float64Array(n);
    this.cats = Array.from({ length: n }, () => new Array<number>(9).fill(0));
    this.values = new Int32Array(n);
  }

  add(
    handLo: Int32Array,
    handHi: Int32Array,
    boardLo: number,
    boardHi: number
  ): void {
    let best = -1;
    let winners = 0;
    for (let i = 0; i < this.n; i++) {
      const v = evaluateMask(handLo[i] | boardLo, handHi[i] | boardHi);
      this.values[i] = v;
      this.cats[i][HandEvaluator.category(v)]++;
      if (v > best) {
        best = v;
        winners = 1;
      } else if (v === best) {
        winners++;
      }
    }
    const s = 1.0 / winners;
    for (let i = 0; i < this.n; i++) {
      if (this.values[i] === best) {
        this.share[i] += s;
        this.shareSq[i] += s * s;
        if (winners === 1) {
          this.wins[i]++;
        } else {
          this.ties[i]++;
        }
      }
    }
    this.samples++;
  }

  result(exact: boolean): EquityResult {
    const eq = new Array<number>(this.n);
    const w = new Array<number>(this.n);
    const t = new Array<number>(this.n);
    const se = new Array<number>(this.n);
    const samples = this.samples;
    for (let i = 0; i < this.n; i++) {
      if (samples === 0) {
        eq[i] = 0;
        w[i] = 0;
        t[i] = 0;
        se[i] = 0;
        continue;
      }
      eq[i] = this.share[i] / samples;
      w[i] = this.wins[i] / samples;
      t[i] = this.ties[i] / samples;
      if (!exact && samples > 1) {
        const variance = (this.shareSq[i] - samples * eq[i] * eq[i]) / (samples - 1);
        se[i] = Math.sqrt(Math.max(0, variance) / samples);
      } else {
        se[i] = 0;
      }
    }
    return new EquityResult(
      eq,
      w,
      t,
      se,
      this.cats.map((row) => row.slice()),
      samples,
      exact
    );
  }
}
