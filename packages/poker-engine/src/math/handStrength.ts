import { Card } from "../core/card";
import { Combos } from "./combos";
import {
  HAND_STRENGTH_EQ1,
  HAND_STRENGTH_EQ3,
  HAND_STRENGTH_ORDER,
  HAND_STRENGTH_PERCENTILE,
} from "./handStrengthData";
import { Range } from "./range";

const COMBO_STRENGTH = new Float64Array(Combos.COUNT);
for (let c = 0; c < Combos.COUNT; c++) {
  COMBO_STRENGTH[c] = 1.0 - HAND_STRENGTH_PERCENTILE[Combos.CLASS[c]];
}

/**
 * Precomputed preflop hand ranking for all 169 hand classes (exported directly
 * from Java CardGame HandStrength with seed 20261218L for zero startup cost
 * and bit-for-bit parity).
 */
export const HandStrength = {
  /** Top fraction of all hands (by combos), with a partial weight on the boundary class. */
  top(fraction: number): Range {
    const r = Range.empty();
    const target = Math.max(0, Math.min(1, fraction)) * Combos.COUNT;
    let acc = 0;
    for (let i = 0; i < HAND_STRENGTH_ORDER.length; i++) {
      const cls = HAND_STRENGTH_ORDER[i];
      if (acc >= target - 1e-9) {
        break;
      }
      const n = Combos.comboCount(cls);
      const weight = Math.min(1.0, (target - acc) / n);
      r.setClass(cls, weight);
      acc += n * weight;
    }
    return r;
  },

  /** Fraction of combos at least as strong as this class (0.0045 for AA, 1.0 for the worst hand). */
  percentile(cls: number): number {
    return HAND_STRENGTH_PERCENTILE[cls];
  },

  percentileOf(a: Card, b: Card): number {
    return HAND_STRENGTH_PERCENTILE[Combos.classOf(a, b)];
  },

  /** Per-combo strength array (higher = stronger), for use with Range.topFraction. */
  comboStrengths(): Float64Array {
    return COMBO_STRENGTH;
  },

  equityVsRandom(cls: number): number {
    return HAND_STRENGTH_EQ1[cls];
  },

  equityVsThree(cls: number): number {
    return HAND_STRENGTH_EQ3[cls];
  },

  order(): number[] {
    return HAND_STRENGTH_ORDER.slice();
  },
} as const;
