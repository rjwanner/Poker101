import { Card, RANKS } from "../core/card";
import { maskOverlaps } from "../core/mask";
import { Combos } from "./combos";
import { HandStrength } from "./handStrength";

/**
 * A weighted range of two-card holdings: one weight (0..1) per each of the
 * 1,326 combos. Supports standard range notation such as
 * `"QQ+, AKs, A5s-A2s, KQo, T9s:0.5, top20%"`.
 */
export class Range {
  readonly w: Float64Array;

  constructor(weights?: Float64Array) {
    if (weights) {
      this.w = new Float64Array(weights);
    } else {
      this.w = new Float64Array(Combos.COUNT);
    }
  }

  static empty(): Range {
    return new Range();
  }

  static all(): Range {
    const r = new Range();
    r.w.fill(1.0);
    return r;
  }

  copy(): Range {
    return new Range(this.w);
  }

  weight(combo: number): number {
    return this.w[combo];
  }

  set(combo: number, weight: number): void {
    this.w[combo] = Math.max(0, Math.min(1, weight));
  }

  multiply(combo: number, factor: number): void {
    this.w[combo] = Math.max(0, Math.min(1, this.w[combo] * factor));
  }

  setClass(cls: number, weight: number): void {
    const combos = Combos.CLASS_COMBOS[cls];
    const clamped = Math.max(0, Math.min(1, weight));
    for (let i = 0; i < combos.length; i++) {
      this.w[combos[i]] = clamped;
    }
  }

  /** Average weight over all combos of a class. */
  classWeight(cls: number): number {
    let sum = 0;
    const combos = Combos.CLASS_COMBOS[cls];
    for (let i = 0; i < combos.length; i++) {
      sum += this.w[combos[i]];
    }
    return sum / combos.length;
  }

  /** Weighted number of combos. */
  combos(): number {
    let s = 0;
    for (let i = 0; i < Combos.COUNT; i++) {
      s += this.w[i];
    }
    return s;
  }

  /** Fraction of all 1,326 combos. */
  fraction(): number {
    return this.combos() / Combos.COUNT;
  }

  isEmpty(): boolean {
    for (let i = 0; i < Combos.COUNT; i++) {
      if (this.w[i] > 0) {
        return false;
      }
    }
    return true;
  }

  /** Returns a copy with all combos that conflict with the dead cards removed. */
  without(deadLo: number, deadHi: number): Range {
    const r = this.copy();
    for (let i = 0; i < Combos.COUNT; i++) {
      if (maskOverlaps(Combos.MASK_LO[i], Combos.MASK_HI[i], deadLo, deadHi)) {
        r.w[i] = 0;
      }
    }
    return r;
  }

  /** Adds (union, max weight) the combos of another range. */
  addAll(other: Range): void {
    for (let i = 0; i < Combos.COUNT; i++) {
      if (other.w[i] > this.w[i]) {
        this.w[i] = other.w[i];
      }
    }
  }

  /**
   * Keeps the strongest combos of this range until `frac` of its total weight
   * is retained, using the given per-combo strength (higher = better).
   */
  topFraction(frac: number, strength: ArrayLike<number>): Range {
    const out = new Range();
    const total = this.combos();
    if (total <= 0) {
      return out;
    }
    const target = Math.max(0, Math.min(1, frac)) * total;
    const live: number[] = [];
    for (let i = 0; i < Combos.COUNT; i++) {
      if (this.w[i] > 0 && !Number.isNaN(strength[i])) {
        live.push(i);
      }
    }
    live.sort((a, b) => strength[b] - strength[a]);
    let acc = 0;
    for (let k = 0; k < live.length; k++) {
      if (acc >= target) {
        break;
      }
      const i = live[k];
      const take = Math.min(this.w[i], target - acc);
      out.w[i] = take;
      acc += take;
    }
    return out;
  }

  static parse(notation: string | null | undefined): Range {
    const r = new Range();
    if (!notation || !notation.trim()) {
      return r;
    }
    const normalized = notation.replace(/\btop\s+(?=\d)/gi, "top");
    const tokens = normalized.split(/[,;\s]+/);
    for (let i = 0; i < tokens.length; i++) {
      let tok = tokens[i].trim();
      if (!tok) {
        continue;
      }
      let weight = 1.0;
      const colon = tok.indexOf(":");
      if (colon >= 0) {
        const rawWt = tok.slice(colon + 1);
        const hasPercent = rawWt.includes("%");
        const wt = rawWt.replace(/%/g, "").trim();
        weight = Number.parseFloat(wt);
        if (!Number.isFinite(weight) || weight < 0) {
          throw new Error(`Invalid weight in token: ${tok}`);
        }
        if (hasPercent) {
          weight /= 100.0;
        } else if (weight > 1) {
          weight /= 100.0;
        }
        weight = Math.max(0, Math.min(1, weight));
        tok = tok.slice(0, colon);
      }
      applyToken(r, tok, weight);
    }
    return r;
  }

  /** Expands a class token ("QQ+", "22-55", "AKs", "AK", "ATs+", "A5s-A2s", "KTo+") to class indices. */
  static classesOf(token: string): number[] {
    const out: number[] = [];
    let t = token.trim().toUpperCase().replace(/10/g, "T");
    if (t.includes("-")) {
      const parts = t.split("-");
      if (parts.length !== 2) {
        throw new Error(`Bad range token: ${token}`);
      }
      const a = parts[0];
      const b = parts[1];
      if (a.length < 2 || a.length > 3 || b.length < 2 || b.length > 3) {
        throw new Error(`Bad range token: ${token}`);
      }
      const ra1 = Card.parseRank(a[0]);
      const ra2 = Card.parseRank(a[1]);
      const rb1 = Card.parseRank(b[0]);
      const rb2 = Card.parseRank(b[1]);
      const aHi = Math.max(ra1, ra2);
      const aLo = Math.min(ra1, ra2);
      const bHi = Math.max(rb1, rb2);
      const bLo = Math.min(rb1, rb2);
      if (aHi === aLo && bHi === bLo) {
        if (a.length !== 2 || b.length !== 2) {
          throw new Error(`Bad pair range token: ${token}`);
        }
        for (let r = Math.min(aHi, bHi); r <= Math.max(aHi, bHi); r++) {
          out.push(pairClass(r));
        }
        return out;
      }
      if (aHi === aLo || bHi === bLo) {
        throw new Error(`Range endpoints must both be pairs or both non-pairs: ${token}`);
      }
      const typeA = a.length === 3 ? a[2] : "B";
      const typeB = b.length === 3 ? b[2] : "B";
      if (
        (typeA !== "S" && typeA !== "O" && typeA !== "B") ||
        (typeB !== "S" && typeB !== "O" && typeB !== "B")
      ) {
        throw new Error(`Bad suitedness in token: ${token}`);
      }
      if (typeA !== typeB) {
        throw new Error(`Range endpoints must share suitedness: ${token}`);
      }
      if (aHi === bHi) {
        const loStart = Math.min(aLo, bLo);
        const loEnd = Math.min(aHi - 1, Math.max(aLo, bLo));
        for (let k = loStart; k <= loEnd; k++) {
          addNonPair(out, aHi, k, typeA);
        }
        return out;
      }
      // Diagonal connector/gapper range, e.g. "87s-54s" or "T9o-76o"
      if (aHi - aLo === bHi - bLo) {
        const gap = aHi - aLo;
        const hiStart = Math.min(aHi, bHi);
        const hiEnd = Math.max(aHi, bHi);
        for (let hi = hiStart; hi <= hiEnd; hi++) {
          addNonPair(out, hi, hi - gap, typeA);
        }
        return out;
      }
      throw new Error(`Range endpoints must share a high card or gap: ${token}`);
    }
    const plus = t.endsWith("+");
    if (plus) {
      t = t.slice(0, -1);
    }
    if (t.length < 2 || t.length > 3) {
      throw new Error(`Bad range token: ${token}`);
    }
    const r1 = Card.parseRank(t[0]);
    const r2 = Card.parseRank(t[1]);
    if (r1 === r2) {
      if (plus) {
        for (let r = r1; r <= 12; r++) {
          out.push(pairClass(r));
        }
      } else {
        out.push(pairClass(r1));
      }
      return out;
    }
    const hi = Math.max(r1, r2);
    const lo = Math.min(r1, r2);
    const type = t.length === 3 ? t[2] : "B";
    if (type !== "S" && type !== "O" && type !== "B") {
      throw new Error(`Bad suitedness in token: ${token}`);
    }
    if (plus) {
      for (let k = lo; k < hi; k++) {
        addNonPair(out, hi, k, type);
      }
    } else {
      addNonPair(out, hi, lo, type);
    }
    return out;
  }

  /** Compact notation, e.g. "TT+, AQs+, A5s-A2s, KQo". Partial classes get a ":w" suffix. */
  toNotation(): string {
    const parts: string[] = [];
    // Pairs from AA downwards
    let r = 12;
    while (r >= 0) {
      const wt = this.classWeight(pairClass(r));
      if (wt <= 0.001) {
        r--;
        continue;
      }
      const start = r;
      while (r - 1 >= 0 && Math.abs(this.classWeight(pairClass(r - 1)) - wt) < 0.001) {
        r--;
      }
      const rs = RANKS[start] + RANKS[start];
      const re = RANKS[r] + RANKS[r];
      const tok =
        start === 12 && r !== 12 ? re + "+" : start === r ? rs : `${rs}-${re}`;
      parts.push(withWeight(tok, wt));
      r--;
    }
    for (const type of ["s", "o"] as const) {
      for (let hi = 12; hi >= 1; hi--) {
        let k = hi - 1;
        while (k >= 0) {
          const wt = this.classWeight(nonPairClass(hi, k, type));
          if (wt <= 0.001) {
            k--;
            continue;
          }
          const start = k;
          while (
            k - 1 >= 0 &&
            Math.abs(this.classWeight(nonPairClass(hi, k - 1, type)) - wt) < 0.001
          ) {
            k--;
          }
          const h = RANKS[hi];
          const ts = h + RANKS[start] + type;
          const te = h + RANKS[k] + type;
          let tok: string;
          if (start === hi - 1 && k !== start) {
            tok = te + "+";
          } else if (start === k) {
            tok = ts;
          } else {
            tok = `${ts}-${te}`;
          }
          parts.push(withWeight(tok, wt));
          k--;
        }
      }
    }
    return parts.join(", ");
  }

  toString(): string {
    return this.toNotation();
  }
}

function applyToken(r: Range, token: string, weight: number): void {
  const t = token.trim();
  const lower = t.toLowerCase();
  if (
    lower === "random" ||
    lower === "any" ||
    lower === "all" ||
    lower === "100%"
  ) {
    for (let i = 0; i < Combos.COUNT; i++) {
      if (weight > r.w[i]) {
        r.w[i] = weight;
      }
    }
    return;
  }
  if (lower.endsWith("%")) {
    const num = lower.replace(/^top/, "").replace(/%/g, "").trim();
    const pctNum = Number.parseFloat(num);
    if (!Number.isFinite(pctNum) || pctNum < 0) {
      throw new Error(`Invalid percentage token: ${token}`);
    }
    const pct = Math.max(0, Math.min(1, pctNum / 100.0));
    const top = HandStrength.top(pct);
    for (let i = 0; i < Combos.COUNT; i++) {
      const val = top.w[i] * weight;
      if (val > r.w[i]) {
        r.w[i] = val;
      }
    }
    return;
  }
  // Specific combo, e.g. "AhKh" or "As10s"
  const normCombo = t.replace(/10/g, "T");
  if (
    normCombo.length === 4 &&
    "cdhsCDHS".includes(normCombo[1]) &&
    "cdhsCDHS".includes(normCombo[3])
  ) {
    const a = Card.parse(normCombo.slice(0, 2));
    const b = Card.parse(normCombo.slice(2, 4));
    if (a.equals(b)) {
      throw new Error(`Duplicate card in combo: ${t}`);
    }
    const c = Combos.indexOfCards(a, b);
    if (weight > r.w[c]) {
      r.w[c] = weight;
    }
    return;
  }
  const classes = Range.classesOf(t);
  for (let i = 0; i < classes.length; i++) {
    const combos = Combos.CLASS_COMBOS[classes[i]];
    for (let j = 0; j < combos.length; j++) {
      const c = combos[j];
      if (weight > r.w[c]) {
        r.w[c] = weight;
      }
    }
  }
}

function pairClass(rank: number): number {
  const g = Combos.gridOf(rank);
  return g * 13 + g;
}

function addNonPair(out: number[], hi: number, lo: number, type: string): void {
  const gh = Combos.gridOf(hi);
  const gl = Combos.gridOf(lo);
  if (type === "S" || type === "B") {
    out.push(gh * 13 + gl);
  }
  if (type === "O" || type === "B") {
    out.push(gl * 13 + gh);
  }
}

function nonPairClass(hi: number, lo: number, type: "s" | "o"): number {
  const gh = Combos.gridOf(hi);
  const gl = Combos.gridOf(lo);
  return type === "s" ? gh * 13 + gl : gl * 13 + gh;
}

function withWeight(tok: string, wt: number): string {
  if (wt >= 0.999) {
    return tok;
  }
  return `${tok}:${wt.toFixed(2)}`;
}
