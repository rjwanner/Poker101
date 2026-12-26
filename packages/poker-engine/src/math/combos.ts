import { Card } from "../core/card";
import { cardHi, cardLo } from "../core/mask";

const COUNT = 1326;
const CLASSES = 169;

const CARD1 = new Int8Array(COUNT);
const CARD2 = new Int8Array(COUNT);
const MASK_LO = new Int32Array(COUNT);
const MASK_HI = new Int32Array(COUNT);
const CLASS_OF_COMBO = new Uint8Array(COUNT);
const CLASS_COMBOS: Int16Array[] = new Array(CLASSES);
const INDEX: Int16Array = new Int16Array(52 * 52);

function gridOf(rank: number): number {
  return 12 - rank;
}

function classOfIds(a: number, b: number): number {
  const ra = a % 13;
  const rb = b % 13;
  const sa = Math.floor(a / 13);
  const sb = Math.floor(b / 13);
  const hi = ra > rb ? ra : rb;
  const lo = ra > rb ? rb : ra;
  const gh = gridOf(hi);
  const gl = gridOf(lo);
  if (hi === lo) {
    return gh * 13 + gh;
  }
  if (sa === sb) {
    return gh * 13 + gl;
  }
  return gl * 13 + gh;
}

// Static initialization matching Combos.java exactly
{
  const counts = new Int32Array(CLASSES);
  let idx = 0;
  for (let a = 0; a < 52; a++) {
    const aLo = cardLo(a);
    const aHi = cardHi(a);
    for (let b = a + 1; b < 52; b++) {
      CARD1[idx] = a;
      CARD2[idx] = b;
      MASK_LO[idx] = aLo | cardLo(b);
      MASK_HI[idx] = aHi | cardHi(b);
      INDEX[a * 52 + b] = idx;
      INDEX[b * 52 + a] = idx;
      const cls = classOfIds(a, b);
      CLASS_OF_COMBO[idx] = cls;
      counts[cls]++;
      idx++;
    }
  }
  for (let c = 0; c < CLASSES; c++) {
    CLASS_COMBOS[c] = new Int16Array(counts[c]);
    counts[c] = 0;
  }
  for (let i = 0; i < COUNT; i++) {
    const c = CLASS_OF_COMBO[i];
    CLASS_COMBOS[c][counts[c]++] = i;
  }
}

/** Indexing utilities for the 1,326 two-card starting combos and 169 hand classes. */
export const Combos = {
  COUNT,
  CLASSES,
  CARD1,
  CARD2,
  MASK_LO,
  MASK_HI,
  CLASS: CLASS_OF_COMBO,
  CLASS_COMBOS,

  index(cardA: number, cardB: number): number {
    if (cardA === cardB) {
      throw new Error(`Duplicate card in combo: ${cardA}`);
    }
    return INDEX[cardA * 52 + cardB];
  },

  indexOfCards(a: Card, b: Card): number {
    if (a.id === b.id) {
      throw new Error(`Duplicate card in combo: ${a.toString()}`);
    }
    return INDEX[a.id * 52 + b.id];
  },

  gridOf,

  classOf(a: Card, b: Card): number {
    return classOfIds(a.id, b.id);
  },

  classIndex(row: number, col: number): number {
    return row * 13 + col;
  },

  isPair(cls: number): boolean {
    return Math.floor(cls / 13) === cls % 13;
  },

  isSuited(cls: number): boolean {
    return Math.floor(cls / 13) < cls % 13;
  },

  highRank(cls: number): number {
    return 12 - Math.min(Math.floor(cls / 13), cls % 13);
  },

  lowRank(cls: number): number {
    return 12 - Math.max(Math.floor(cls / 13), cls % 13);
  },

  comboCount(cls: number): number {
    return CLASS_COMBOS[cls].length;
  },

  classLabel(cls: number): string {
    const row = Math.floor(cls / 13);
    const col = cls % 13;
    const r1 = "23456789TJQKA".charAt(12 - Math.min(row, col));
    const r2 = "23456789TJQKA".charAt(12 - Math.max(row, col));
    if (row === col) {
      return r1 + r2;
    }
    return r1 + r2 + (row < col ? "s" : "o");
  },

  comboLabel(combo: number): string {
    const a = Card.of(CARD1[combo]);
    const b = Card.of(CARD2[combo]);
    return a.rank >= b.rank
      ? a.toString() + b.toString()
      : b.toString() + a.toString();
  },
} as const;
