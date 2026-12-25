import { describe, expect, it } from "vitest";
import { cardHi, cardLo, evaluateMask, HandEvaluator } from "../src";

const EXPECTED_7CARD = [
  23_294_460, // High Card
  58_627_800, // One Pair
  31_433_400, // Two Pair
  6_461_620,  // Three of a Kind
  6_180_020,  // Straight
  4_047_644,  // Flush
  3_473_184,  // Full House
  224_848,    // Four of a Kind
  41_584,     // Straight Flush
];

describe("Exhaustive 7-card HandEvaluator verification (133,784,560 hands)", () => {
  it("matches exact category distribution across all C(52,7) hands", () => {
    const loArr = new Int32Array(52);
    const hiArr = new Int32Array(52);
    for (let i = 0; i < 52; i++) {
      loArr[i] = cardLo(i);
      hiArr[i] = cardHi(i);
    }

    const counts = new Float64Array(9);
    const t0 = performance.now();

    for (let a = 0; a < 46; a++) {
      const aL = loArr[a];
      const aH = hiArr[a];
      for (let b = a + 1; b < 47; b++) {
        const abL = aL | loArr[b];
        const abH = aH | hiArr[b];
        for (let c = b + 1; c < 48; c++) {
          const abcL = abL | loArr[c];
          const abcH = abH | hiArr[c];
          for (let d = c + 1; d < 49; d++) {
            const abcdL = abcL | loArr[d];
            const abcdH = abcH | hiArr[d];
            for (let e = d + 1; e < 50; e++) {
              const abcdeL = abcdL | loArr[e];
              const abcdeH = abcdH | hiArr[e];
              for (let f = e + 1; f < 51; f++) {
                const abcdefL = abcdeL | loArr[f];
                const abcdefH = abcdeH | hiArr[f];
                for (let g = f + 1; g < 52; g++) {
                  counts[evaluateMask(abcdefL | loArr[g], abcdefH | hiArr[g]) >>> 20]++;
                }
              }
            }
          }
        }
      }
    }

    const dt = (performance.now() - t0) / 1000;
    let total = 0;
    for (let i = 0; i < 9; i++) {
      total += counts[i];
    }
    console.log(
      `Evaluated ${total.toLocaleString()} hands in ${dt.toFixed(2)} s (${(total / dt / 1e6).toFixed(1)}M hands/s)`
    );

    expect(total).toBe(133_784_560);
    for (let i = 0; i < 9; i++) {
      expect(counts[i], HandEvaluator.CATEGORY_NAMES[i]).toBe(EXPECTED_7CARD[i]);
    }
  });
});
