export interface HandRankRow {
  readonly rank: number;
  readonly name: string;
  readonly example: readonly string[];
  readonly combos7: number;
  readonly description: string;
  readonly tieBreak: string;
}

/** Exact 7-card distribution out of C(52,7) = 133,784,560 hands (verified by test:exhaustive). */
export const TOTAL_7CARD_HANDS = 133_784_560;

export const HAND_RANKINGS_TABLE: readonly HandRankRow[] = [
  {
    rank: 1,
    name: "Royal Flush",
    example: ["As", "Ks", "Qs", "Js", "Ts"],
    combos7: 4_324,
    description: "A, K, Q, J, T all of the same suit.",
    tieBreak: "Always splits the pot if multiple players tie (rarely possible).",
  },
  {
    rank: 2,
    name: "Straight Flush",
    example: ["9h", "8h", "7h", "6h", "5h"],
    combos7: 37_260,
    description: "Five consecutive cards of the same suit (A-2-3-4-5 is lowest).",
    tieBreak: "Highest top card wins.",
  },
  {
    rank: 3,
    name: "Four of a Kind",
    example: ["Ac", "Ad", "Ah", "As", "Kd"],
    combos7: 224_848,
    description: "Four cards of the same rank plus one kicker.",
    tieBreak: "Higher quads rank wins, then highest 5th kicker.",
  },
  {
    rank: 4,
    name: "Full House",
    example: ["Ks", "Kh", "Kd", "7c", "7s"],
    combos7: 3_473_184,
    description: "Three cards of one rank and two cards of another.",
    tieBreak: "Higher trips rank wins, then higher pair rank.",
  },
  {
    rank: 5,
    name: "Flush",
    example: ["Ah", "Jh", "9h", "6h", "2h"],
    combos7: 4_047_644,
    description: "Any five cards of the same suit, not in sequence.",
    tieBreak: "Compare highest card down to the 5th card. Suits do not break ties.",
  },
  {
    rank: 6,
    name: "Straight",
    example: ["9s", "8d", "7h", "6c", "5s"],
    combos7: 6_180_020,
    description: "Five consecutive ranks of mixed suits (A-2-3-4-5 is the 'wheel').",
    tieBreak: "Highest top card wins (5-high wheel is the lowest straight).",
  },
  {
    rank: 7,
    name: "Three of a Kind",
    example: ["Qc", "Qd", "Qh", "As", "9c"],
    combos7: 6_461_620,
    description: "Three cards of the same rank plus two kickers.",
    tieBreak: "Higher trips wins, then highest remaining kicker, then second kicker.",
  },
  {
    rank: 8,
    name: "Two Pair",
    example: ["Js", "Jh", "4d", "4c", "As"],
    combos7: 31_433_400,
    description: "Two distinct pairs plus one kicker.",
    tieBreak: "Higher top pair wins, then lower pair, then highest kicker.",
  },
  {
    rank: 9,
    name: "One Pair",
    example: ["Td", "Ts", "Ah", "Kd", "8c"],
    combos7: 58_627_800,
    description: "Two cards of the same rank plus three kickers.",
    tieBreak: "Higher pair wins, then highest three remaining kickers.",
  },
  {
    rank: 10,
    name: "High Card",
    example: ["As", "Kd", "Qh", "Jc", "9s"],
    combos7: 23_294_460,
    description: "No pair, straight, or flush.",
    tieBreak: "Compare highest card down through the 5th card.",
  },
];

export type GlossaryCategory =
  | "Fundamentals"
  | "HUD & Stats"
  | "Strategy"
  | "EV & GTO Math";

export interface GlossaryTerm {
  readonly term: string;
  readonly category: GlossaryCategory;
  readonly definition: string;
  readonly relatedHref?: string;
  readonly relatedLabel?: string;
}

export const GLOSSARY_TERMS: readonly GlossaryTerm[] = [
  {
    term: "All-In EV",
    category: "EV & GTO Math",
    definition:
      "Expected net winnings adjusted for equity when all remaining action is all-in before the river. Separates skill from short-term run-out luck.",
    relatedHref: "/stats",
    relatedLabel: "Session Stats",
  },
  {
    term: "Alpha",
    category: "EV & GTO Math",
    definition:
      "Minimum fold percentage a pure (zero-equity) bluff needs to break even: Bet / (Pot + Bet).",
    relatedHref: "/tools/ev",
    relatedLabel: "EV Calculators",
  },
  {
    term: "AF (Aggression Factor)",
    category: "HUD & Stats",
    definition:
      "Ratio of postflop aggressive actions to calls: (Bets + Raises) / Calls. Typical winning regulars fall between 2.0 and 3.5.",
    relatedHref: "/stats",
    relatedLabel: "HUD Table",
  },
  {
    term: "BB (Big Blind)",
    category: "Fundamentals",
    definition:
      "The larger forced bet posted before cards are dealt; also the standard unit used to express stacks, pots, and winrates (bb/100).",
  },
  {
    term: "Blocker",
    category: "EV & GTO Math",
    definition:
      "A card you hold that reduces the number of combinations containing that rank or suit in an opponent's range.",
    relatedHref: "/learn/gto-math/blockers-card-removal",
    relatedLabel: "Blockers Lesson",
  },
  {
    term: "Board Texture",
    category: "Strategy",
    definition:
      "How dry (disconnected/rainbow) or wet (connected/two-tone/monotone) the community cards are, which governs c-bet frequency and sizing.",
    relatedHref: "/learn/strategy/board-textures-cbetting",
    relatedLabel: "Board Texture Lesson",
  },
  {
    term: "BTN (Button)",
    category: "Fundamentals",
    definition:
      "The dealer position; acts last on every postflop street and is the most profitable seat at the table.",
  },
  {
    term: "Calling Station",
    category: "Strategy",
    definition:
      "A loose-passive opponent who calls far too often and rarely raises or folds. Exploit by trimming bluffs and value-betting thinner.",
    relatedHref: "/play?players=6&profile=STATION&advisor=LIVE",
    relatedLabel: "Play vs Stations",
  },
  {
    term: "C-Bet (Continuation Bet)",
    category: "Strategy",
    definition:
      "A bet on the flop made by the player who held the betting initiative (last raiser) preflop.",
  },
  {
    term: "CO (Cutoff)",
    category: "Fundamentals",
    definition:
      "The seat directly to the right of the Button; the second most profitable position at the table.",
  },
  {
    term: "Combo",
    category: "Strategy",
    definition:
      "A specific two-card holding (e.g., AsKh). Hold'em has 1,326 total starting combos (6 per pocket pair, 4 per suited class, 12 per offsuit class).",
    relatedHref: "/tools/equity",
    relatedLabel: "Equity Calc",
  },
  {
    term: "Dry Board",
    category: "Strategy",
    definition:
      "A static flop with few flush or straight draws (e.g., A-7-2 rainbow), generally favoring small, frequent continuation bets.",
  },
  {
    term: "Equity",
    category: "EV & GTO Math",
    definition:
      "Your average share of the pot if the remaining community cards are dealt out with no further betting.",
    relatedHref: "/tools/equity",
    relatedLabel: "Equity Calc",
  },
  {
    term: "Equity Realization (R-Factor)",
    category: "EV & GTO Math",
    definition:
      "How much of your raw equity you actually capture in practice. In-position players typically over-realize (R > 1); out-of-position players under-realize (R < 1).",
  },
  {
    term: "EV (Expected Value)",
    category: "EV & GTO Math",
    definition:
      "The long-run average profit or loss of a decision, measured in big blinds relative to folding (0.00 BB).",
    relatedHref: "/learn/gto-math/expected-value-fold-equity",
    relatedLabel: "EV Lesson",
  },
  {
    term: "Fold Equity",
    category: "EV & GTO Math",
    definition:
      "The probability that all remaining opponents fold to your bet or raise, awarding you the current pot uncontested.",
  },
  {
    term: "Geometric Sizing",
    category: "EV & GTO Math",
    definition:
      "Betting the same fraction of the pot across remaining streets so the effective stack goes all-in smoothly on the final street.",
    relatedHref: "/tools/ev",
    relatedLabel: "Geometric Calc",
  },
  {
    term: "GTO (Game Theory Optimal)",
    category: "EV & GTO Math",
    definition:
      "A balanced strategy (Nash equilibrium) that cannot be exploited even by an opponent who knows your exact frequencies.",
  },
  {
    term: "Gutshot",
    category: "Fundamentals",
    definition:
      "An inside straight draw that has 4 clean outs (one missing rank inside a 5-card run).",
  },
  {
    term: "Kicker",
    category: "Fundamentals",
    definition:
      "An unpaired side card used to break ties between identical hand ranks (e.g., A-K vs A-Q on an Ace-high board).",
  },
  {
    term: "LAG (Loose-Aggressive)",
    category: "Strategy",
    definition:
      "A style that plays many hands aggressively with frequent 3-bets, barrels, and bluffs.",
  },
  {
    term: "MDF (Minimum Defense Frequency)",
    category: "EV & GTO Math",
    definition:
      "Share of a range that must continue (call or raise) vs a bet to keep zero-equity bluffs indifferent: Pot / (Pot + Bet).",
    relatedHref: "/learn/gto-math/mdf-and-alpha",
    relatedLabel: "MDF Lesson",
  },
  {
    term: "Nit",
    category: "Strategy",
    definition:
      "An ultra-tight, risk-averse player (VPIP < 15%) who enters mostly with premium hands and over-folds to pressure.",
  },
  {
    term: "OESD (Open-Ended Straight Draw)",
    category: "Fundamentals",
    definition:
      "Four consecutive ranks that complete a straight on either end (8 outs, ~31.5% flop-to-river).",
  },
  {
    term: "Outs",
    category: "Fundamentals",
    definition:
      "Unseen cards remaining in the deck that improve your drawing hand into what should be the winning hand.",
    relatedHref: "/reference/odds-table",
    relatedLabel: "Odds Table",
  },
  {
    term: "PFR (Preflop Raise)",
    category: "HUD & Stats",
    definition:
      "Percentage of hands a player enters preflop with a raise (open-raise, 3-bet, or 4-bet+).",
  },
  {
    term: "Polarized Range",
    category: "EV & GTO Math",
    definition:
      "A betting range split between very strong value hands and bluffs, while checking back medium-strength showdown value.",
  },
  {
    term: "Pot Odds",
    category: "Fundamentals",
    definition:
      "Ratio of the current pot (including opponent's bet) to the amount you must call; dictates your required break-even equity.",
  },
  {
    term: "Range",
    category: "Strategy",
    definition:
      "The complete weighted set of two-card hands a player could hold given their position and previous actions.",
    relatedHref: "/tools/charts",
    relatedLabel: "GTO Charts",
  },
  {
    term: "RFI (Raise First In)",
    category: "Strategy",
    definition:
      "Opening the pot with a raise when action folds to you preflop.",
  },
  {
    term: "Semi-Bluff",
    category: "EV & GTO Math",
    definition:
      "Betting or raising with a draw that currently trails but has outs to improve if called.",
  },
  {
    term: "SPR (Stack-to-Pot Ratio)",
    category: "Strategy",
    definition:
      "Effective remaining stack divided by the current pot; guides postflop commitment thresholds.",
    relatedHref: "/learn/strategy/spr-and-commitment",
    relatedLabel: "SPR Lesson",
  },
  {
    term: "TAG (Tight-Aggressive)",
    category: "Strategy",
    definition:
      "Selective preflop ranges combined with aggressive postflop play — the classic solid winning baseline.",
  },
  {
    term: "VPIP",
    category: "HUD & Stats",
    definition:
      "Voluntarily Put Money In Pot: % of hands a player chooses to call or raise preflop (excluding blind posts).",
  },
  {
    term: "WTSD",
    category: "HUD & Stats",
    definition:
      "Went To Showdown: percentage of times a player who saw the flop reaches showdown.",
  },
];
