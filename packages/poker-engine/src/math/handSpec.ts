import { Card } from "../core/card";
import { Range } from "./range";

/** A player's holding in an equity calculation: either a fixed two-card hand or a weighted range. */
export class HandSpec {
  readonly fixedLo: number;
  readonly fixedHi: number;
  readonly range: Range | null;
  readonly label: string;

  private constructor(
    fixedLo: number,
    fixedHi: number,
    range: Range | null,
    label: string
  ) {
    this.fixedLo = fixedLo;
    this.fixedHi = fixedHi;
    this.range = range;
    this.label = label;
  }

  static ofCards(a: Card, b: Card): HandSpec {
    return new HandSpec(a.lo | b.lo, a.hi | b.hi, null, a.toString() + b.toString());
  }

  static ofMask(lo: number, hi: number, label?: string): HandSpec {
    const lbl = label ?? Card.listToString(Card.fromMask(lo, hi));
    return new HandSpec(lo, hi, null, lbl);
  }

  static ofRange(range: Range, label = "range"): HandSpec {
    return new HandSpec(0, 0, range, label);
  }

  /** Parses either a specific hand ("AhKh", "Ah Kh") or range notation ("QQ+, AKs"). */
  static parse(text: string): HandSpec {
    const t = text.trim();
    if (!t) {
      throw new Error("Empty hand/range");
    }
    const compact = t.replace(/[\s,]/g, "").replace(/10/g, "T");
    if (
      compact.length === 4 &&
      "cdhsCDHS".includes(compact[1]) &&
      "cdhsCDHS".includes(compact[3])
    ) {
      const cards = Card.parseList(compact);
      return HandSpec.ofCards(cards[0], cards[1]);
    }
    const r = Range.parse(t);
    if (r.isEmpty()) {
      throw new Error(`Range is empty: ${text}`);
    }
    return new HandSpec(0, 0, r, t);
  }

  isFixed(): boolean {
    return this.range === null;
  }
}
