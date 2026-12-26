import { cardHi, cardLo, type CardMask, maskToCardIds } from "./mask";

export const RANKS = "23456789TJQKA";
export const SUITS = "cdhs";
export const SUIT_SYMBOLS = ["\u2663", "\u2666", "\u2665", "\u2660"] as const;
export const SUIT_NAMES = ["Clubs", "Diamonds", "Hearts", "Spades"] as const;
const RANK_NAMES = [
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Jack",
  "Queen",
  "King",
  "Ace",
] as const;
const RANK_PLURALS = [
  "Twos",
  "Threes",
  "Fours",
  "Fives",
  "Sixes",
  "Sevens",
  "Eights",
  "Nines",
  "Tens",
  "Jacks",
  "Queens",
  "Kings",
  "Aces",
] as const;

/** Immutable playing card. id = suit * 13 + rank (rank 0..12 = 2..A, suit 0..3 = c,d,h,s). */
export class Card {
  readonly id: number;
  readonly rank: number;
  readonly suit: number;
  readonly lo: number;
  readonly hi: number;
  readonly rankChar: string;
  readonly suitChar: string;
  readonly suitSymbol: string;

  private constructor(id: number) {
    this.id = id;
    this.rank = id % 13;
    this.suit = Math.floor(id / 13);
    this.lo = cardLo(id);
    this.hi = cardHi(id);
    this.rankChar = RANKS.charAt(this.rank);
    this.suitChar = SUITS.charAt(this.suit);
    this.suitSymbol = SUIT_SYMBOLS[this.suit];
  }

  private static readonly ALL: readonly Card[] = Array.from(
    { length: 52 },
    (_, i) => new Card(i)
  );

  static of(id: number): Card {
    if (!Number.isInteger(id) || id < 0 || id >= 52) {
      throw new RangeError(`Card id out of range: ${id}`);
    }
    return Card.ALL[id];
  }

  static ofRankSuit(rank: number, suit: number): Card {
    if (
      !Number.isInteger(rank) ||
      rank < 0 ||
      rank >= 13 ||
      !Number.isInteger(suit) ||
      suit < 0 ||
      suit >= 4
    ) {
      throw new RangeError(`Card rank/suit out of range: rank=${rank}, suit=${suit}`);
    }
    return Card.of(suit * 13 + rank);
  }

  static all(): readonly Card[] {
    return Card.ALL;
  }

  pretty(): string {
    return this.rankChar + this.suitSymbol;
  }

  longName(): string {
    return `${RANK_NAMES[this.rank]} of ${SUIT_NAMES[this.suit]}`;
  }

  toString(): string {
    return this.rankChar + this.suitChar;
  }

  equals(other: Card | null | undefined): boolean {
    return other !== null && other !== undefined && this.id === other.id;
  }

  compareTo(other: Card): number {
    const r = other.rank - this.rank;
    return r !== 0 ? r : other.suit - this.suit;
  }

  static rankName(rank: number): string {
    return RANK_NAMES[rank];
  }

  static rankPlural(rank: number): string {
    return RANK_PLURALS[rank];
  }

  static parseRank(c: string): number {
    const r = RANKS.indexOf(c.toUpperCase());
    if (r < 0) {
      throw new Error(`Invalid rank: ${c}`);
    }
    return r;
  }

  static parseSuit(c: string): number {
    const s = SUITS.indexOf(c.toLowerCase());
    if (s < 0) {
      throw new Error(`Invalid suit: ${c}`);
    }
    return s;
  }

  /** Parses a two-character card such as "As", "Td", "9h". */
  static parse(text: string): Card {
    let s = text.trim();
    if (s.startsWith("10")) {
      s = "T" + s.slice(2);
    }
    if (s.length !== 2) {
      throw new Error(`Invalid card: '${text}'`);
    }
    return Card.ofRankSuit(Card.parseRank(s[0]), Card.parseSuit(s[1]));
  }

  /** Parses a list of cards such as "AsKd 7h", "As,Kd,7h" or "AsKd7h". */
  static parseList(text: string | null | undefined): Card[] {
    const out: Card[] = [];
    if (!text) {
      return out;
    }
    const s = text.replace(/[\s,;]/g, "").replace(/10/g, "T");
    if (s.length % 2 !== 0) {
      throw new Error(`Invalid card list: '${text}'`);
    }
    let seenLo = 0;
    let seenHi = 0;
    for (let i = 0; i < s.length; i += 2) {
      const c = Card.parse(s.slice(i, i + 2));
      if ((seenLo & c.lo) !== 0 || (seenHi & c.hi) !== 0) {
        throw new Error(`Duplicate card: ${c.toString()}`);
      }
      seenLo |= c.lo;
      seenHi |= c.hi;
      out.push(c);
    }
    return out;
  }

  static maskOf(cards: readonly (Card | null | undefined)[]): CardMask {
    let lo = 0;
    let hi = 0;
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      if (c) {
        lo |= c.lo;
        hi |= c.hi;
      }
    }
    return { lo, hi };
  }

  static fromMask(lo: number, hi: number): Card[] {
    return maskToCardIds(lo, hi).map((id) => Card.ALL[id]);
  }

  static listToString(cards: readonly Card[]): string {
    let s = "";
    for (let i = 0; i < cards.length; i++) {
      s += cards[i].toString();
    }
    return s;
  }
}
