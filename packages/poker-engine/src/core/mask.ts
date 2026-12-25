/**
 * Split-26-bit SMI representation for a 52-card bitmask.
 *
 * Card ID layout: id = suit * 13 + rank (rank 0..12 = 2..A, suit 0..3 = c,d,h,s).
 *   lo = clubs (bits 0..12) | (diamonds << 13) (bits 13..25)
 *   hi = hearts (bits 0..12) | (spades << 13) (bits 13..25)
 *
 * Every bitwise operation stays strictly within 32-bit unsigned SMIs with zero
 * heap allocation and no BigInt overhead.
 */

export interface CardMask {
  readonly lo: number;
  readonly hi: number;
}

/** Precomputed popcount lookup table for 13-bit suit masks (0..8191). */
export const POP13 = new Uint8Array(8192);
for (let i = 1; i < 8192; i++) {
  POP13[i] = POP13[i >>> 1] + (i & 1);
}

/** 2^26 = 67,108,864. Multiplying hi by 2^26 and adding lo yields an exact IEEE-754 safe integer (< 2^52). */
const TWO_26 = 67108864;

export const EMPTY_MASK: CardMask = { lo: 0, hi: 0 };

export function cardLo(id: number): number {
  return id < 26 ? 1 << id : 0;
}

export function cardHi(id: number): number {
  return id >= 26 ? 1 << (id - 26) : 0;
}

export function bitCountMask(lo: number, hi: number): number {
  return (
    POP13[lo & 0x1fff] +
    POP13[(lo >>> 13) & 0x1fff] +
    POP13[hi & 0x1fff] +
    POP13[(hi >>> 13) & 0x1fff]
  );
}

export function maskHas(lo: number, hi: number, id: number): boolean {
  return id < 26 ? (lo & (1 << id)) !== 0 : (hi & (1 << (id - 26))) !== 0;
}

export function maskOverlaps(
  aLo: number,
  aHi: number,
  bLo: number,
  bHi: number
): boolean {
  return ((aLo & bLo) | (aHi & bHi)) !== 0;
}

/** Exact 52-bit numeric key (safe integer) suitable for Map lookups with zero string allocation. */
export function maskKey(lo: number, hi: number): number {
  return (hi >>> 0) * TWO_26 + (lo >>> 0);
}

/** 13-bit rank mask across all four suits. */
export function maskRanks(lo: number, hi: number): number {
  return (lo & 0x1fff) | ((lo >>> 13) & 0x1fff) | (hi & 0x1fff) | ((hi >>> 13) & 0x1fff);
}

/** Returns card IDs present in (lo, hi) in ascending order. */
export function maskToCardIds(lo: number, hi: number): number[] {
  const out: number[] = [];
  let m = lo & 0x3ffffff;
  while (m !== 0) {
    const bit = 31 - Math.clz32(m & -m);
    out.push(bit);
    m &= m - 1;
  }
  m = hi & 0x3ffffff;
  while (m !== 0) {
    const bit = 31 - Math.clz32(m & -m);
    out.push(26 + bit);
    m &= m - 1;
  }
  return out;
}
