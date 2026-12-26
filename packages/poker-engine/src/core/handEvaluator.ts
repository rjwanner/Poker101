import { Card } from "./card";
import { POP13 } from "./mask";

/**
 * Bitmask-based poker hand evaluator for 5 to 7 cards (zero heap allocation).
 * Uses split-26-bit SMI masks `(lo, hi)` so every bitwise operation runs in
 * pure 32-bit V8 integer arithmetic.
 *
 * Return encoding (identical to Java HandEvaluator.java):
 *   bits 20..23 : category (0 = high card ... 8 = straight flush)
 *   bits  0..19 : up to five 4-bit rank nibbles used for tie-breaking
 */
export const HandEvaluator = {
  HIGH_CARD: 0,
  PAIR: 1,
  TWO_PAIR: 2,
  TRIPS: 3,
  STRAIGHT: 4,
  FLUSH: 5,
  FULL_HOUSE: 6,
  QUADS: 7,
  STRAIGHT_FLUSH: 8,

  CATEGORY_NAMES: [
    "High Card",
    "One Pair",
    "Two Pair",
    "Three of a Kind",
    "Straight",
    "Flush",
    "Full House",
    "Four of a Kind",
    "Straight Flush",
  ] as const,

  evaluate(cards: readonly Card[]): number {
    const m = Card.maskOf(cards);
    return evaluateMask(m.lo, m.hi);
  },

  evaluateMask(lo: number, hi: number): number {
    return evaluateMask(lo, hi);
  },

  straightHigh(rankMask: number): number {
    return straightHigh(rankMask);
  },

  category(value: number): number {
    return value >>> 20;
  },

  describe(value: number): string {
    const cat = value >>> 20;
    const r1 = (value >>> 16) & 0xf;
    const r2 = (value >>> 12) & 0xf;
    switch (cat) {
      case 8:
        return r1 === 12
          ? "Royal Flush"
          : `Straight Flush, ${Card.rankName(r1)} high`;
      case 7:
        return `Four of a Kind, ${Card.rankPlural(r1)}`;
      case 6:
        return `Full House, ${Card.rankPlural(r1)} full of ${Card.rankPlural(r2)}`;
      case 5:
        return `Flush, ${Card.rankName(r1)} high`;
      case 4:
        return `Straight, ${Card.rankName(r1)} high`;
      case 3:
        return `Three of a Kind, ${Card.rankPlural(r1)}`;
      case 2:
        return `Two Pair, ${Card.rankPlural(r1)} and ${Card.rankPlural(r2)}`;
      case 1:
        return `Pair of ${Card.rankPlural(r1)}`;
      default:
        return `High Card, ${Card.rankName(r1)}`;
    }
  },
} as const;

/** Direct zero-allocation evaluator export for hot loops (EquityCalculator, exhaustive test). */
export function evaluateMask(lo: number, hi: number): number {
  const c = lo & 0x1fff;
  const d = (lo >>> 13) & 0x1fff;
  const h = hi & 0x1fff;
  const s = (hi >>> 13) & 0x1fff;

  // With at most 7 cards, a flush excludes quads and full houses.
  let flushMask = 0;
  if (POP13[c] >= 5) {
    flushMask = c;
  } else if (POP13[d] >= 5) {
    flushMask = d;
  } else if (POP13[h] >= 5) {
    flushMask = h;
  } else if (POP13[s] >= 5) {
    flushMask = s;
  }
  if (flushMask !== 0) {
    const sf = straightHigh(flushMask);
    if (sf >= 0) {
      return (8 << 20) | (sf << 16);
    }
    return (5 << 20) | pack(flushMask, 5, 16);
  }

  const any = c | d | h | s;
  const quads = c & d & h & s;
  if (quads !== 0) {
    const q = 31 - Math.clz32(quads);
    return (7 << 20) | (q << 16) | pack(any & ~(1 << q), 1, 12);
  }
  const three = (c & d & h) | (c & d & s) | (c & h & s) | (d & h & s);
  const two = (c & d) | (c & h) | (c & s) | (d & h) | (d & s) | (h & s);
  if (three !== 0) {
    const t = 31 - Math.clz32(three);
    const pairs = two & ~(1 << t);
    if (pairs !== 0) {
      return (6 << 20) | (t << 16) | ((31 - Math.clz32(pairs)) << 12);
    }
  }
  const st = straightHigh(any);
  if (st >= 0) {
    return (4 << 20) | (st << 16);
  }
  if (three !== 0) {
    const t = 31 - Math.clz32(three);
    return (3 << 20) | (t << 16) | pack(any & ~(1 << t), 2, 12);
  }
  if (POP13[two] >= 2) {
    const p1 = 31 - Math.clz32(two);
    const p2 = 31 - Math.clz32(two & ~(1 << p1));
    return (
      (2 << 20) |
      (p1 << 16) |
      (p2 << 12) |
      pack(any & ~(1 << p1) & ~(1 << p2), 1, 8)
    );
  }
  if (two !== 0) {
    const p = 31 - Math.clz32(two);
    return (1 << 20) | (p << 16) | pack(any & ~(1 << p), 3, 12);
  }
  return pack(any, 5, 16);
}

/** Highest rank of a 5-card straight within a 13-bit rank mask, or -1. Wheel returns 3 (Five). */
export function straightHigh(rankMask: number): number {
  const m = rankMask & 0x1fff;
  const t = (m << 1) | ((m >>> 12) & 1);
  const run = t & (t >>> 1) & (t >>> 2) & (t >>> 3) & (t >>> 4);
  if (run === 0) {
    return -1;
  }
  return 31 - Math.clz32(run) + 3;
}

function pack(mask: number, n: number, shift: number): number {
  let result = 0;
  let m = mask;
  let sh = shift;
  for (let i = 0; i < n && m !== 0; i++) {
    const r = 31 - Math.clz32(m);
    result |= r << sh;
    m &= ~(1 << r);
    sh -= 4;
  }
  return result;
}
