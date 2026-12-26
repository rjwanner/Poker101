/** Deterministic seedable PRNG interface (Xoshiro128** / SplitMix32). */
export interface Rng {
  /** Uniform integer in [0, bound). */
  nextInt(bound: number): number;
  /** Uniform floating-point number in [0, 1). */
  nextDouble(): number;
  /** Deterministic 32-bit unsigned integer. */
  nextUint32(): number;
}

function splitmix32(state: { s: number }): number {
  state.s = (state.s + 0x9e3779b9) | 0;
  let t = state.s;
  t = Math.imul(t ^ (t >>> 16), 0x85ebca6b);
  t = Math.imul(t ^ (t >>> 13), 0xc2b2ae35);
  return (t ^ (t >>> 16)) >>> 0;
}

function rotl(x: number, k: number): number {
  return ((x << k) | (x >>> (32 - k))) >>> 0;
}

/**
 * Fast seeded PRNG (xoshiro128**). Pass a numeric seed for reproducible runs,
 * or omit to seed from Math.random() / Date.now().
 */
export class SeededRng implements Rng {
  private s0: number;
  private s1: number;
  private s2: number;
  private s3: number;

  constructor(seed?: number) {
    const initial =
      seed === undefined
        ? ((Math.random() * 0xffffffff) ^ Date.now()) | 0
        : seed | 0;
    const st = { s: initial };
    this.s0 = splitmix32(st);
    this.s1 = splitmix32(st);
    this.s2 = splitmix32(st);
    this.s3 = splitmix32(st);
    if ((this.s0 | this.s1 | this.s2 | this.s3) === 0) {
      this.s0 = 1;
    }
  }

  nextUint32(): number {
    const result = Math.imul(rotl(Math.imul(this.s1, 5), 7), 9) >>> 0;
    const t = (this.s1 << 9) >>> 0;
    this.s2 = (this.s2 ^ this.s0) >>> 0;
    this.s3 = (this.s3 ^ this.s1) >>> 0;
    this.s1 = (this.s1 ^ this.s2) >>> 0;
    this.s0 = (this.s0 ^ this.s3) >>> 0;
    this.s2 = (this.s2 ^ t) >>> 0;
    this.s3 = rotl(this.s3, 11);
    return result;
  }

  nextDouble(): number {
    return this.nextUint32() / 4294967296;
  }

  nextInt(bound: number): number {
    if (!Number.isInteger(bound) || bound <= 0 || bound > 0x100000000) {
      throw new RangeError(`bound must be a positive 32-bit integer, got ${bound}`);
    }
    if (bound === 1) return 0;
    const limit = 0x100000000 - (0x100000000 % bound);
    let r: number;
    do {
      r = this.nextUint32();
    } while (r >= limit);
    return r % bound;
  }
}

export function createRng(seed?: number): Rng {
  return new SeededRng(seed);
}
