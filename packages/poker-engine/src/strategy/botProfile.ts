export type BotProfileId = "GTO" | "TAG" | "LAG" | "NIT" | "STATION" | "MANIAC";

export interface BotProfileDef {
  readonly id: BotProfileId;
  readonly displayName: string;
  readonly shortName: string;
  readonly description: string;
  readonly vpipScale: number;
  readonly pfrShare: number;
  readonly aggression: number;
  readonly bluffScale: number;
  readonly foldScale: number;
  readonly targetStatsText: string;
}

/**
 * Playing styles for bot opponents in No-Limit Texas Hold'em.
 * Parameters match BotProfile.java exactly so 6-max simulated HUD stats
 * land in realistic textbook bands for each archetype.
 */
export const BotProfile: Record<BotProfileId, BotProfileDef> = {
  GTO: {
    id: "GTO",
    displayName: "GTO-Approx",
    shortName: "GTO",
    description:
      "Balanced bot following approximated 100bb GTO preflop charts and equity/MDF-based postflop heuristics with mixed frequencies.",
    vpipScale: 1.0,
    pfrShare: 0.8,
    aggression: 1.0,
    bluffScale: 1.0,
    foldScale: 1.0,
    targetStatsText: "VPIP 20-28% | PFR 16-24% | AF 2.0-3.8",
  },
  TAG: {
    id: "TAG",
    displayName: "Tight-Aggressive",
    shortName: "TAG",
    description:
      "Selective preflop ranges played aggressively postflop. Solid standard winning baseline.",
    vpipScale: 0.82,
    pfrShare: 0.82,
    aggression: 1.08,
    bluffScale: 0.88,
    foldScale: 1.06,
    targetStatsText: "VPIP 15-22% | PFR 12-18% | AF 2.0-3.5",
  },
  LAG: {
    id: "LAG",
    displayName: "Loose-Aggressive",
    shortName: "LAG",
    description:
      "Opens and 3-bets wide, fires frequent continuation bets and bluffs to apply constant pressure.",
    vpipScale: 1.32,
    pfrShare: 0.8,
    aggression: 1.42,
    bluffScale: 1.45,
    foldScale: 0.88,
    targetStatsText: "VPIP 24-34% | PFR 19-28% | AF 3.0-5.0",
  },
  NIT: {
    id: "NIT",
    displayName: "Nit (Rock)",
    shortName: "NIT",
    description:
      "Ultra-tight and risk-averse; mostly enters with strong hands, rarely bluffs, and over-folds to pressure.",
    vpipScale: 0.52,
    pfrShare: 0.78,
    aggression: 0.72,
    bluffScale: 0.45,
    foldScale: 1.28,
    targetStatsText: "VPIP <15% | PFR <12% | AF 1.0-2.0",
  },
  STATION: {
    id: "STATION",
    displayName: "Calling Station",
    shortName: "STN",
    description:
      "Very loose preflop and passive postflop. Calls down wide, rarely folds, and rarely raises without a monster.",
    vpipScale: 1.95,
    pfrShare: 0.16,
    aggression: 0.3,
    bluffScale: 0.25,
    foldScale: 0.56,
    targetStatsText: "VPIP 35-55% | PFR <10% | AF <1.0",
  },
  MANIAC: {
    id: "MANIAC",
    displayName: "Maniac",
    shortName: "MAN",
    description:
      "Plays far too many hands with relentless betting, raising, and over-bluffing.",
    vpipScale: 2.35,
    pfrShare: 0.72,
    aggression: 1.85,
    bluffScale: 2.25,
    foldScale: 0.65,
    targetStatsText: "VPIP 45-80% | PFR 30-60% | AF 4.0+",
  },
};

export const BOT_PROFILE_LIST: readonly BotProfileDef[] = [
  BotProfile.GTO,
  BotProfile.TAG,
  BotProfile.LAG,
  BotProfile.NIT,
  BotProfile.STATION,
  BotProfile.MANIAC,
];
