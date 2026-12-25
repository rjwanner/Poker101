import { Card } from "../core/card";
import { straightHigh } from "../core/handEvaluator";
import { bitCountMask, maskRanks, POP13 } from "../core/mask";

/** Classifies a board's texture (dry vs wet), which drives c-bet frequency and sizing heuristics. */
export interface BoardTexture {
  readonly cards: number;
  readonly paired: boolean;
  readonly tripsOnBoard: boolean;
  readonly maxSuit: number;
  readonly flushPossible: boolean;
  readonly flushDrawPossible: boolean;
  readonly straightPossible: boolean;
  readonly connectedness: number;
  readonly highRank: number;
  readonly wetness: number;
  readonly label: string;
  readonly suitText: string;
  readonly advice: string;
}

export const BoardTextureAnalyzer = {
  analyze(boardLo: number, boardHi: number): BoardTexture {
    const n = bitCountMask(boardLo, boardHi);
    const suitCounts = [
      POP13[boardLo & 0x1fff],
      POP13[(boardLo >>> 13) & 0x1fff],
      POP13[boardHi & 0x1fff],
      POP13[(boardHi >>> 13) & 0x1fff],
    ];
    const rankCounts = new Int32Array(13);
    let rankMask = 0;
    let high = -1;
    const cards = Card.fromMask(boardLo, boardHi);
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      rankCounts[c.rank]++;
      rankMask |= 1 << c.rank;
      if (c.rank > high) {
        high = c.rank;
      }
    }
    let maxSuit = 0;
    for (let s = 0; s < 4; s++) {
      if (suitCounts[s] > maxSuit) {
        maxSuit = suitCounts[s];
      }
    }
    let paired = false;
    let trips = false;
    for (let r = 0; r < 13; r++) {
      if (rankCounts[r] >= 2) paired = true;
      if (rankCounts[r] >= 3) trips = true;
    }

    // Max distinct board ranks inside any 5-rank window (ace plays high and low).
    const ext = (rankMask << 1) | ((rankMask >>> 12) & 1);
    let conn = 0;
    for (let start = 0; start <= 9; start++) {
      const bits = POP13[(ext >>> start) & 0x1f];
      if (bits > conn) {
        conn = bits;
      }
    }
    const straightPossible = conn >= 3;
    const flushPossible = maxSuit >= 3;
    const flushDraw = maxSuit === 2 && n < 5;

    let w = 0;
    if (maxSuit >= 3) {
      w += 35;
    } else if (flushDraw) {
      w += 15;
    }
    if (conn >= 4) {
      w += 35;
    } else if (conn === 3) {
      w += 25;
    } else if (conn === 2) {
      w += 10;
    }
    let broadway = 0;
    for (let r = 8; r <= 12; r++) {
      if ((rankMask & (1 << r)) !== 0) {
        broadway++;
      }
    }
    if (broadway >= 2) {
      w += 5;
    }
    if (paired) {
      w -= 10;
    }
    w = Math.max(0, Math.min(100, w));
    const label =
      w < 25 ? "Dry" : w < 50 ? "Semi-wet" : w < 75 ? "Wet" : "Very wet";

    let suitText: string;
    if (n === 0) {
      suitText = "-";
    } else if (maxSuit >= 3 && n === 3) {
      suitText = "Monotone";
    } else if (maxSuit >= 3) {
      suitText = "Flush possible";
    } else if (maxSuit === 2 && n < 5) {
      suitText = "Two-tone";
    } else {
      suitText = "Rainbow";
    }

    let advice: string;
    if (n === 0) {
      advice = "";
    } else if (w < 25) {
      advice =
        "Dry board: the preflop raiser usually holds range and nut advantage. " +
        "Solvers favor small c-bets (25-33% pot) at a high frequency.";
    } else if (w < 50) {
      advice =
        "Semi-wet board: mixed strategies; medium sizes (50-66% pot) with a more selective range.";
    } else {
      advice =
        "Wet/dynamic board: equities run close and the caller hits more two-pair/straights. " +
        "Check more often; when betting, polarize with larger sizes (66-100%+ pot).";
    }
    if (n > 0 && high <= 7 && conn >= 3) {
      advice +=
        " Low connected boards favor the preflop caller (e.g. the big blind).";
    }
    if (n > 0 && paired) {
      advice +=
        " Paired boards reduce the number of strong combos; small bets are common.";
    }
    return {
      cards: n,
      paired,
      tripsOnBoard: trips,
      maxSuit,
      flushPossible,
      flushDrawPossible: flushDraw,
      straightPossible,
      connectedness: conn,
      highRank: high,
      wetness: w,
      label,
      suitText,
      advice,
    };
  },

  highCardName(texture: BoardTexture): string {
    return texture.highRank < 0 ? "-" : Card.rankName(texture.highRank);
  },

  rankMask(lo: number, hi: number): number {
    return maskRanks(lo, hi);
  },

  hasStraight(rankMask: number): boolean {
    return straightHigh(rankMask) >= 0;
  },
} as const;
