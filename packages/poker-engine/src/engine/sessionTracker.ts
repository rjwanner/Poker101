import {
  type DecisionGrade,
  type DecisionRecord,
  type Street,
  STREET_INFO,
} from "./types";

const ALL_GRADES: readonly DecisionGrade[] = [
  "BEST",
  "GOOD",
  "INACCURACY",
  "MISTAKE",
  "BLUNDER",
];

const ALL_STREETS: readonly Street[] = [
  "PREFLOP",
  "FLOP",
  "TURN",
  "RIVER",
  "SHOWDOWN",
];

export interface StreetStats {
  count: number;
  errors: number;
  evLossBb: number;
}

/** Tracks session results (cumulative net BB vs all-in EV BB) and graded hero decisions. */
export class SessionTracker {
  private readonly handNetBb: number[] = [];
  private readonly handEvBb: number[] = [];
  private readonly decisionList: DecisionRecord[] = [];
  private cumulativeNetBb = 0;
  private cumulativeEvBb = 0;

  clear(): void {
    this.handNetBb.length = 0;
    this.handEvBb.length = 0;
    this.decisionList.length = 0;
    this.cumulativeNetBb = 0;
    this.cumulativeEvBb = 0;
  }

  recordHand(netBb: number, evNetBb: number): void {
    this.cumulativeNetBb += netBb;
    this.cumulativeEvBb += evNetBb;
    this.handNetBb.push(this.cumulativeNetBb);
    this.handEvBb.push(this.cumulativeEvBb);
  }

  recordDecision(record: DecisionRecord | null | undefined): void {
    if (record) {
      this.decisionList.push(record);
    }
  }

  hands(): number {
    return this.handNetBb.length;
  }

  cumulativeNetSeries(): number[] {
    return this.handNetBb.slice();
  }

  cumulativeEvSeries(): number[] {
    return this.handEvBb.slice();
  }

  decisions(): readonly DecisionRecord[] {
    return this.decisionList.slice();
  }

  totalNetBb(): number {
    return this.cumulativeNetBb;
  }

  totalEvBb(): number {
    return this.cumulativeEvBb;
  }

  bbPer100(): number {
    return this.handNetBb.length === 0
      ? 0
      : (this.cumulativeNetBb / this.handNetBb.length) * 100.0;
  }

  evBbPer100(): number {
    return this.handEvBb.length === 0
      ? 0
      : (this.cumulativeEvBb / this.handEvBb.length) * 100.0;
  }

  totalEvLostBb(): number {
    let sum = 0;
    for (let i = 0; i < this.decisionList.length; i++) {
      sum += this.decisionList[i].evLossBb;
    }
    return sum;
  }

  accuracyPct(): number {
    if (this.decisionList.length === 0) {
      return 100.0;
    }
    let good = 0;
    for (let i = 0; i < this.decisionList.length; i++) {
      const g = this.decisionList[i].grade;
      if (g === "BEST" || g === "GOOD") {
        good++;
      }
    }
    return (100.0 * good) / this.decisionList.length;
  }

  gradeCounts(): Record<DecisionGrade, number> {
    const map: Record<DecisionGrade, number> = {
      BEST: 0,
      GOOD: 0,
      INACCURACY: 0,
      MISTAKE: 0,
      BLUNDER: 0,
    };
    for (let i = 0; i < this.decisionList.length; i++) {
      map[this.decisionList[i].grade]++;
    }
    return map;
  }

  streetBreakdown(): Record<Street, StreetStats> {
    const map = {} as Record<Street, StreetStats>;
    for (const s of ALL_STREETS) {
      map[s] = { count: 0, errors: 0, evLossBb: 0 };
    }
    for (let i = 0; i < this.decisionList.length; i++) {
      const d = this.decisionList[i];
      const st = map[d.street];
      if (!st) continue;
      st.count += 1;
      if (d.grade === "MISTAKE" || d.grade === "BLUNDER") {
        st.errors += 1;
      }
      st.evLossBb += d.evLossBb;
    }
    return map;
  }

  /** Exports exact 17-column CSV matching Java SessionTracker.exportCsv(). */
  exportCsvString(): string {
    const lines: string[] = [
      "Hand,Street,Position,Hole,Board,PotBB,ToCallBB,Equity,RequiredEq,MDF,Chosen,Best,ChosenEV_BB,BestEV_BB,EVLoss_BB,Grade,Explanation",
    ];
    for (let i = 0; i < this.decisionList.length; i++) {
      const d = this.decisionList[i];
      lines.push(
        [
          d.handNumber,
          STREET_INFO[d.street].label,
          csv(d.position),
          csv(d.holeText),
          csv(d.boardText),
          fmt(d.potBb),
          fmt(d.toCallBb),
          fmt(d.equity),
          fmt(d.requiredEquity),
          fmt(d.mdf),
          csv(d.chosenLabel),
          csv(d.bestLabel),
          fmt(d.chosenEvBb),
          fmt(d.bestEvBb),
          fmt(d.evLossBb),
          d.grade,
          csv(d.explanation),
        ].join(",")
      );
    }
    return lines.join("\n") + "\n";
  }

  static readonly ALL_GRADES = ALL_GRADES;
}

function csv(s: string): string {
  if (s.includes(",") || s.includes('"') || s.includes("\n") || s.includes("\r")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function fmt(v: number): string {
  return v.toFixed(4);
}
