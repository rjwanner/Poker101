import { evaluateMask, HandEvaluator, straightHigh } from "../core/handEvaluator";
import {
  bitCountMask,
  maskKey,
  maskOverlaps,
  maskRanks,
  POP13,
} from "../core/mask";
import { BoardTextureAnalyzer } from "./boardTexture";
import { Combos } from "./combos";
import { HandStrength } from "./handStrength";

const CACHE = new Map<number, Float64Array>();

/**
 * Per-combo strength on a given board, in [0, 1] (higher = stronger), used for
 * range narrowing and deciding which part of a range continues vs a bet.
 */
export const BoardStrength = {
  get(boardLo: number, boardHi: number): Float64Array {
    if (boardLo === 0 && boardHi === 0) {
      return HandStrength.comboStrengths();
    }
    const key = maskKey(boardLo, boardHi);
    const cached = CACHE.get(key);
    if (cached) {
      return cached;
    }
    const s = compute(boardLo, boardHi);
    if (CACHE.size > 512) {
      CACHE.clear();
    }
    CACHE.set(key, s);
    return s;
  },

  clearCache(): void {
    CACHE.clear();
  },
} as const;

function compute(boardLo: number, boardHi: number): Float64Array {
  const n = Combos.COUNT;
  const out = new Float64Array(n);
  const values = new Int32Array(n);
  let live = 0;

  for (let i = 0; i < n; i++) {
    const cLo = Combos.MASK_LO[i];
    const cHi = Combos.MASK_HI[i];
    if (maskOverlaps(cLo, cHi, boardLo, boardHi)) {
      values[i] = -2147483648;
      out[i] = Number.NaN;
    } else {
      values[i] = evaluateMask(cLo | boardLo, cHi | boardHi);
      live++;
    }
  }

  const sorted = new Int32Array(live);
  let k = 0;
  for (let i = 0; i < n; i++) {
    if (values[i] !== -2147483648) {
      sorted[k++] = values[i];
    }
  }
  sorted.sort();

  const boardCount = bitCountMask(boardLo, boardHi);
  const drawsMatter = boardCount < 5;
  const boardRanks = maskRanks(boardLo, boardHi);

  for (let i = 0; i < n; i++) {
    if (values[i] === -2147483648) {
      continue;
    }
    const lo = lowerBound(sorted, values[i]);
    const hi = upperBound(sorted, values[i]);
    let pct = (lo + 0.5 * (hi - lo)) / live;
    if (drawsMatter) {
      const df = drawFloor(
        Combos.MASK_LO[i],
        Combos.MASK_HI[i],
        boardLo,
        boardHi,
        boardCount,
        boardRanks,
        values[i]
      );
      if (df > pct) {
        pct = df;
      }
    }
    out[i] = pct;
  }
  return out;
}

function drawFloor(
  holeLo: number,
  holeHi: number,
  boardLo: number,
  boardHi: number,
  boardCount: number,
  boardRanks: number,
  value: number
): number {
  const cat = HandEvaluator.category(value);
  if (cat >= HandEvaluator.STRAIGHT) {
    return 0;
  }
  let fd = false;
  let nut = false;
  let boardFlushSuitCount = 0;
  for (let s = 0; s < 4; s++) {
    const hs =
      s === 0
        ? holeLo & 0x1fff
        : s === 1
          ? (holeLo >>> 13) & 0x1fff
          : s === 2
            ? holeHi & 0x1fff
            : (holeHi >>> 13) & 0x1fff;
    if (hs === 0) {
      continue;
    }
    const bs =
      s === 0
        ? boardLo & 0x1fff
        : s === 1
          ? (boardLo >>> 13) & 0x1fff
          : s === 2
            ? boardHi & 0x1fff
            : (boardHi >>> 13) & 0x1fff;
    if (POP13[hs] + POP13[bs] === 4) {
      fd = true;
      boardFlushSuitCount = POP13[bs];
      const highestNotOnBoard = 31 - Math.clz32(~bs & 0x1fff);
      if ((hs & (1 << highestNotOnBoard)) !== 0) {
        nut = true;
      }
    }
  }
  const all = boardRanks | maskRanks(holeLo, holeHi);
  let outs = 0;
  if (!BoardTextureAnalyzer.hasStraight(all)) {
    for (let r = 0; r < 13; r++) {
      if ((all & (1 << r)) === 0) {
        const bit = 1 << r;
        if (straightHigh(all | bit) > straightHigh(boardRanks | bit)) {
          outs++;
        }
      }
    }
  }
  const turnMult = boardCount === 4 ? 0.65 : 1.0;
  if (fd && outs > 0) {
    return 0.75 * turnMult;
  }
  if (fd) {
    if (boardFlushSuitCount >= 3 && !nut) {
      return 0.45 * turnMult;
    }
    return (nut ? 0.7 : 0.62) * turnMult;
  }
  if (outs >= 2) {
    return 0.55 * turnMult;
  }
  if (outs === 1) {
    return 0.38 * turnMult;
  }
  return 0;
}

function lowerBound(a: Int32Array, key: number): number {
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (a[mid] < key) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}

function upperBound(a: Int32Array, key: number): number {
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (a[mid] <= key) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}
