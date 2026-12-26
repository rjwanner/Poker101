import { Card } from "../core/card";
import { evaluateMask, HandEvaluator, straightHigh } from "../core/handEvaluator";
import { bitCountMask, maskRanks, POP13 } from "../core/mask";
import { BoardTextureAnalyzer } from "./boardTexture";

/** Describes a hand relative to the board: made-hand strength and draws. */
export interface HandFeatures {
  readonly value: number;
  readonly category: number;
  readonly madeHand: string;
  readonly flushDraw: boolean;
  readonly nutFlushDraw: boolean;
  readonly oesd: boolean;
  readonly gutshot: boolean;
  readonly overcards: boolean;
  readonly outs: number;
  readonly drawText: string;
}

export const HandFeaturesAnalyzer = {
  analyze(
    holeLo: number,
    holeHi: number,
    boardLo: number,
    boardHi: number
  ): HandFeatures {
    const boardCount = bitCountMask(boardLo, boardHi);
    const holeCards = Card.fromMask(holeLo, holeHi);
    if (boardCount === 0) {
      return {
        value: 0,
        category: -1,
        madeHand: preflopName(holeCards),
        flushDraw: false,
        nutFlushDraw: false,
        oesd: false,
        gutshot: false,
        overcards: false,
        outs: 0,
        drawText: "",
      };
    }

    const value = evaluateMask(holeLo | boardLo, holeHi | boardHi);
    const cat = HandEvaluator.category(value);
    const boardValue = evaluateMask(boardLo, boardHi);
    const made = describeMade(
      holeCards,
      boardLo,
      boardHi,
      boardCount,
      value,
      boardValue
    );

    let fd = false;
    let nfd = false;
    let fdSuit = -1;
    let oesd = false;
    let gut = false;
    let outRanks = 0;

    if (boardCount < 5) {
      for (let s = 0; s < 4; s++) {
        const hs =
          s === 0
            ? holeLo & 0x1fff
            : s === 1
              ? (holeLo >>> 13) & 0x1fff
              : s === 2
                ? holeHi & 0x1fff
                : (holeHi >>> 13) & 0x1fff;
        const bs =
          s === 0
            ? boardLo & 0x1fff
            : s === 1
              ? (boardLo >>> 13) & 0x1fff
              : s === 2
                ? boardHi & 0x1fff
                : (boardHi >>> 13) & 0x1fff;
        if (hs !== 0 && POP13[hs] + POP13[bs] === 4 && cat < HandEvaluator.FLUSH) {
          fd = true;
          fdSuit = s;
          const missing = ~(hs | bs) & 0x1fff;
          const nut = 31 - Math.clz32(missing);
          const highestNotOnBoard = 31 - Math.clz32(~bs & 0x1fff);
          nfd = (hs & (1 << highestNotOnBoard)) !== 0 || nut < 0;
        }
      }
      const all = maskRanks(holeLo | boardLo, holeHi | boardHi);
      const br = maskRanks(boardLo, boardHi);
      if (cat < HandEvaluator.STRAIGHT) {
        for (let r = 0; r < 13; r++) {
          if ((all & (1 << r)) !== 0) {
            continue;
          }
          const bit = 1 << r;
          if (straightHigh(all | bit) > straightHigh(br | bit)) {
            outRanks++;
          }
        }
      }
      oesd = outRanks >= 2;
      gut = outRanks === 1;
    }

    let overs = false;
    if (cat === HandEvaluator.HIGH_CARD && holeCards.length === 2) {
      const topBoard = 31 - Math.clz32(maskRanks(boardLo, boardHi));
      overs =
        holeCards[0].rank > topBoard && holeCards[1].rank > topBoard;
    }

    let outs = (fd ? 9 : 0) + 4 * outRanks - (fd ? outRanks : 0);
    if (overs && boardCount < 5) {
      let overcardOuts = 6;
      if (fd && fdSuit >= 0) {
        if (holeCards[0].suit !== fdSuit) overcardOuts--;
        if (holeCards[1].suit !== fdSuit) overcardOuts--;
      }
      outs += Math.max(0, overcardOuts);
    }

    const draws: string[] = [];
    if (fd) {
      draws.push(nfd ? "Nut flush draw" : "Flush draw");
    }
    if (oesd) {
      draws.push(
        outRanks > 2 ? "Wrap / double straight draw" : "Open-ended straight draw"
      );
    }
    if (gut) {
      draws.push("Gutshot");
    }
    if (overs && boardCount < 5) {
      draws.push("Two overcards");
    }

    return {
      value,
      category: cat,
      madeHand: made,
      flushDraw: fd,
      nutFlushDraw: nfd,
      oesd,
      gutshot: gut,
      overcards: overs,
      outs,
      drawText: draws.join(" + "),
    };
  },
} as const;

function preflopName(hole: Card[]): string {
  if (hole.length !== 2) {
    return "";
  }
  const a = hole[0];
  const b = hole[1];
  if (a.rank === b.rank) {
    return `Pocket ${Card.rankPlural(a.rank)}`;
  }
  const hi = a.rank > b.rank ? a : b;
  const lo = a.rank > b.rank ? b : a;
  return `${Card.rankName(hi.rank)}-${Card.rankName(lo.rank)}${a.suit === b.suit ? " suited" : " offsuit"}`;
}

function describeMade(
  hole: Card[],
  boardLo: number,
  boardHi: number,
  boardCount: number,
  value: number,
  boardValue: number
): string {
  const cat = HandEvaluator.category(value);
  if (boardCount === 5 && value === boardValue) {
    return `${HandEvaluator.describe(value)} (playing the board)`;
  }
  const boardRanks = maskRanks(boardLo, boardHi);
  const h1 = hole[0].rank;
  const h2 = hole[1].rank;
  const pocketPair = h1 === h2;

  switch (cat) {
    case HandEvaluator.PAIR: {
      const p = (value >>> 16) & 0xf;
      const distinct: number[] = [];
      for (let r = 12; r >= 0; r--) {
        if ((boardRanks & (1 << r)) !== 0) {
          distinct.push(r);
        }
      }
      if (pocketPair) {
        if (p > distinct[0]) {
          return `Overpair (${Card.rankPlural(p)})`;
        }
        if (p < distinct[distinct.length - 1]) {
          return `Underpair (${Card.rankPlural(p)})`;
        }
        return `Middle pocket pair (${Card.rankPlural(p)})`;
      }
      if (p === h1 || p === h2) {
        const idx = distinct.indexOf(p);
        const kicker = p === h1 ? h2 : h1;
        const which =
          idx === 0
            ? "Top pair"
            : idx === 1
              ? "Second pair"
              : idx === 2 && distinct.length >= 4
                ? "Third pair"
                : "Bottom pair";
        if (idx === 0) {
          let bestKicker = 12;
          while (
            bestKicker >= 0 &&
            ((boardRanks & (1 << bestKicker)) !== 0 || bestKicker === p)
          ) {
            bestKicker--;
          }
          const k =
            kicker === bestKicker
              ? "top kicker"
              : kicker >= 9
                ? "good kicker"
                : "weak kicker";
          return `${which}, ${k} (${Card.rankPlural(p)})`;
        }
        return `${which} (${Card.rankPlural(p)})`;
      }
      return "Pair on board only";
    }
    case HandEvaluator.TWO_PAIR: {
      let using = 0;
      if ((boardRanks & (1 << h1)) !== 0) {
        using++;
      }
      if (h2 !== h1 && (boardRanks & (1 << h2)) !== 0) {
        using++;
      }
      if (pocketPair) {
        return `Pocket pair + board pair (${HandEvaluator.describe(value)})`;
      }
      return using >= 2
        ? "Two pair using both cards"
        : "Two pair (one pair on board)";
    }
    case HandEvaluator.TRIPS:
      if (pocketPair) {
        return `Set of ${Card.rankPlural(h1)}`;
      }
      return HandEvaluator.category(boardValue) === HandEvaluator.TRIPS
        ? "Trips on board"
        : "Trips";
    case HandEvaluator.HIGH_CARD:
      return `No pair (${Card.rankName(Math.max(h1, h2))} high)`;
    default:
      return HandEvaluator.describe(value);
  }
}
