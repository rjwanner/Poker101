export type TrackId = "fundamentals" | "strategy" | "gto-math";

export type WidgetId =
  | "street-walkthrough"
  | "hand-evaluator-sandbox"
  | "position-map"
  | "draw-odds-sandbox"
  | "mini-preflop-chart"
  | "archetype-explorer"
  | "board-texture-sandbox"
  | "spr-planner"
  | "ev-fold-equity-lab"
  | "mdf-alpha-lab"
  | "bluff-ratio-lab"
  | "blocker-demo"
  | "geo-sizing-lab";

export interface TrackDef {
  readonly id: TrackId;
  readonly title: string;
  readonly level: "Beginner" | "Intermediate" | "Advanced";
  readonly accent: string;
  readonly description: string;
}

export interface LessonSection {
  readonly heading: string;
  readonly paragraphs?: readonly string[];
  readonly bullets?: readonly string[];
  readonly formula?: string;
  readonly callout?: string;
}

export interface LessonDef {
  readonly slug: string;
  readonly track: TrackId;
  readonly order: number;
  readonly title: string;
  readonly subtitle: string;
  readonly readMinutes: number;
  readonly summary: string;
  readonly widget: WidgetId;
  readonly widgetTitle: string;
  readonly sections: readonly LessonSection[];
  readonly takeaways: readonly string[];
  readonly practiceCta: {
    readonly label: string;
    readonly href: string;
    readonly description: string;
  };
}

export const TRACKS: readonly TrackDef[] = [
  {
    id: "fundamentals",
    title: "Fundamentals",
    level: "Beginner",
    accent: "var(--green)",
    description:
      "Learn the rules of No-Limit Texas Hold'em, hand rankings, table positions, and core draw math.",
  },
  {
    id: "strategy",
    title: "Core Strategy",
    level: "Intermediate",
    accent: "var(--accent)",
    description:
      "Transition from playing cards to thinking in ranges, exploiting archetypes, reading boards, and managing SPR.",
  },
  {
    id: "gto-math",
    title: "EV & GTO Theory",
    level: "Advanced",
    accent: "var(--gold)",
    description:
      "Master expected value, fold equity, MDF, polarized bluff ratios, blockers, geometric sizing, and variance.",
  },
];

export const LESSONS: readonly LessonDef[] = [
  // ---------------------------------------------------------------- Track 1: Fundamentals
  {
    slug: "how-texas-holdem-works",
    track: "fundamentals",
    order: 1,
    title: "How Texas Hold'em Works",
    subtitle: "Blinds, dealer button, dealing order, betting rounds, and showdown.",
    readMinutes: 5,
    summary:
      "A complete walkthrough of how a single No-Limit Texas Hold'em hand unfolds from posting blinds to awarding the pot.",
    widget: "street-walkthrough",
    widgetTitle: "Interactive Street-by-Street Walkthrough",
    sections: [
      {
        heading: "The Goal & Forced Bets",
        paragraphs: [
          "In Texas Hold'em, every player receives two private hole cards and shares up to five community cards dealt face-up in the center of the table. Your goal is to make the strongest five-card poker hand using any combination of your two hole cards and the five community cards — or to make every opponent fold.",
          "Before cards are dealt, two forced bets create immediate action: the Small Blind (SB, 0.5 BB) sits immediately clockwise of the Dealer Button (BTN), and the Big Blind (BB, 1 BB) sits one seat further clockwise. The button rotates clockwise after every hand.",
        ],
      },
      {
        heading: "The Four Betting Rounds",
        paragraphs: [
          "Every hand progresses through up to four streets. At any point, if all opponents fold, the last player remaining wins the pot immediately without showing their cards.",
        ],
        bullets: [
          "Preflop: Two hole cards each. Action starts left of the Big Blind (UTG). In heads-up (2-player) games, the Button posts the SB and acts first preflop.",
          "Flop: Three community cards are dealt. Action starts with the first active player left of the Button.",
          "Turn: A fourth community card is dealt, followed by another betting round.",
          "River: The fifth and final community card is dealt. After final bets, remaining players go to Showdown.",
        ],
      },
      {
        heading: "Legal Actions & No-Limit Sizing",
        paragraphs: [
          "On your turn you may Fold (give up the hand), Check (pass when no bet is facing you), Call (match the current bet), or Bet/Raise. Because Hold'em is No-Limit, you may wager up to your entire remaining stack at any time — provided any raise increases the current bet by at least the previous full raise size (or puts you all-in).",
        ],
        callout:
          "Important rule: A short all-in raise that is smaller than the previous full raise does NOT reopen betting for players who have already acted in that round.",
      },
    ],
    takeaways: [
      "You always form your best 5-card hand from 7 total cards (2 hole + 5 board).",
      "The Big Blind acts last preflop; the Button acts last on every postflop street.",
      "Side pots protect shorter stacks so you can never win more than you risked against any single opponent.",
    ],
    practiceCta: {
      label: "Play a Hand with Live Hints →",
      href: "/play?players=6&advisor=LIVE",
      description:
        "Launch a 6-max cash table with live advisor hints turned on so you can watch every street and legal action unfold.",
    },
  },
  {
    slug: "hand-rankings",
    track: "fundamentals",
    order: 2,
    title: "Poker Hand Rankings & Tie-Breakers",
    subtitle: "Royal Flush down to High Card, kickers, and playing the board.",
    readMinutes: 6,
    summary:
      "Understand all 10 hand ranks, how kickers break ties in 7-card Hold'em, and common beginner misconceptions.",
    widget: "hand-evaluator-sandbox",
    widgetTitle: "Live 7-Card Hand Evaluator Sandbox",
    sections: [
      {
        heading: "The Hierarchy of Five-Card Hands",
        paragraphs: [
          "Every showdown evaluates each contesting player's best five-card hand out of seven available cards. Suits never break ties in Texas Hold'em — an Ace-high spade flush equals an Ace-high heart flush.",
          "Remember that only the top five cards count: a sixth or seventh card can never break a tie. If two players hold the exact same best five-card hand (for example, both playing the board), the pot is split equally.",
        ],
      },
      {
        heading: "Common Tie-Breaker Rules",
        bullets: [
          "High Card / Flush: Compare the highest card, then the second, third, fourth, and fifth.",
          "One Pair: Compare the pair rank, then the three highest remaining kickers.",
          "Two Pair: Compare the higher pair, then the lower pair, then the single highest kicker. If three pairs exist among 7 cards, the top two pairs play.",
          "Full House: Compare the three-of-a-kind rank first, then the pair rank. If two trips exist (e.g., KKK and 333), the higher trips is the trips and the lower becomes the pair.",
          "Straight: The Ace can play high (T-J-Q-K-A) or low (A-2-3-4-5, the 'wheel'), never wrapping around (Q-K-A-2-3 is invalid).",
        ],
      },
    ],
    takeaways: [
      "Only the single best 5 cards play — there is no 'sixth card' kicker.",
      "Suits never outrank other suits; identical hand ranks split the pot.",
      "When two players share a pair, kicker quality often decides the entire pot.",
    ],
    practiceCta: {
      label: "Open Hand Rankings Cheat Sheet →",
      href: "/reference/hand-rankings",
      description:
        "View exact 7-card counts out of 133,784,560 hands with visual card examples for every rank.",
    },
  },
  {
    slug: "table-positions",
    track: "fundamentals",
    order: 3,
    title: "Table Positions & Why Position Is Power",
    subtitle: "UTG through BTN, SB, and BB across 6-max and 9-max tables.",
    readMinutes: 5,
    summary:
      "Learn why acting last postflop is the single biggest structural advantage in Texas Hold'em.",
    widget: "position-map",
    widgetTitle: "Interactive Position & Open-Range Map",
    sections: [
      {
        heading: "Why Acting Last Changes Everything",
        paragraphs: [
          "Position tells you when you act relative to your opponents. Being 'in position' (acting after your opponent on the flop, turn, and river) gives you free information on every street: you see whether they check or bet before committing a single chip.",
          "That information lets you control pot size, realize more of your hand's equity, bluff more effectively when opponents show weakness, and value-bet thinner with medium-strength hands.",
        ],
      },
      {
        heading: "Early, Middle, Late & Blind Positions",
        bullets: [
          "Early Position (UTG, UTG+1, UTG+2): Most players still left to act behind you, so you must play tight, strong ranges.",
          "Middle Position (LJ, HJ): Fewer opponents behind allows widening into suited broadways and more pocket pairs.",
          "Late Position (CO, BTN): The most profitable seats at the table. You can open roughly 28–44% of hands profitably from CO/BTN in 6-max.",
          "The Blinds (SB, BB): Forced to post money and always out of position postflop. BB gets discounted pot odds to defend wide, while SB mostly 3-bets or folds to avoid being squeezed.",
        ],
      },
    ],
    takeaways: [
      "The Button is the single highest-EV seat at every Texas Hold'em table.",
      "Play tight in early position and progressively widen as you get closer to the Button.",
      "Even weak hands become far more profitable in position because you control the pot and realize equity.",
    ],
    practiceCta: {
      label: "Explore 2–9 Handed GTO Charts →",
      href: "/tools/charts",
      description:
        "Compare opening and defending frequencies across every position and table size.",
    },
  },
  {
    slug: "pot-odds-and-outs",
    track: "fundamentals",
    order: 4,
    title: "Pot Odds, Outs & The Rule of 2 and 4",
    subtitle: "Counting clean outs and turning draws into +EV decisions.",
    readMinutes: 6,
    summary:
      "Master the quick mental math that lets you know instantly whether calling a bet with a draw is profitable.",
    widget: "draw-odds-sandbox",
    widgetTitle: "Live Draw Odds & Pot Odds Tester",
    sections: [
      {
        heading: "Required Equity & Pot Odds",
        paragraphs: [
          "Whenever you face a bet, you are offered a price to call. To break even on a call, your probability of winning (your equity) must meet or exceed the fraction of the final pot you are paying.",
        ],
        formula: "Required Equity = Call / (Pot Including Bet + Call)",
        bullets: [
          "Half-pot bet (50 into 100): call 50 to win 200 total -> need 25.0% equity (3:1 odds).",
          "Pot-size bet (100 into 100): call 100 to win 300 total -> need 33.3% equity (2:1 odds).",
          "Third-pot bet (33.3 into 100): need 20.0% equity (4:1 odds).",
        ],
      },
      {
        heading: "The Rule of 2 and 4",
        paragraphs: [
          "An 'out' is an unseen card that improves your hand to what you expect will be the winner. On the flop (with 47 unseen cards and 2 cards to come), multiply your outs by 4 for your approximate hit percentage. On the turn (1 card to come), multiply by 2.",
        ],
        callout:
          "Watch out for 'dirty' outs: if hitting a straight also completes a flush draw for your opponent, discount those outs.",
      },
    ],
    takeaways: [
      "A flush draw has 9 outs (~35% flop-to-river, ~19% on one card).",
      "An open-ended straight draw has 8 outs (~31.5% flop-to-river, ~17% on one card).",
      "If your equity beats required equity, calling is profitable in the long run even when you miss most of the time.",
    ],
    practiceCta: {
      label: "Experiment in EV & Math Lab →",
      href: "/tools/ev",
      description:
        "Compare exact hypergeometric draw odds against the Rule of 2 & 4 and calculate call EV.",
    },
  },

  // ---------------------------------------------------------------- Track 2: Core Strategy
  {
    slug: "preflop-ranges",
    track: "strategy",
    order: 5,
    title: "Preflop Starting Hands & Range Thinking",
    subtitle: "Moving from 'playing two cards' to thinking in 13×13 ranges.",
    readMinutes: 6,
    summary:
      "Learn how strong players represent starting hands using standard range notation and mixed GTO frequencies.",
    widget: "mini-preflop-chart",
    widgetTitle: "Interactive 6-Max RFI Chart Explorer",
    sections: [
      {
        heading: "Reading the 13×13 Starting Hand Matrix",
        paragraphs: [
          "There are 1,326 possible two-card combinations in Hold'em, which collapse cleanly into 169 strategically distinct hand classes: 13 pocket pairs (6 combos each) on the diagonal, 78 suited hands (4 combos each) above the diagonal, and 78 offsuit hands (12 combos each) below it.",
          "Notice that offsuit hands have 3× more combinations than suited hands, and 2× more than pocket pairs. That combo math is why `AKo` appears far more often than `AA` or `AKs`.",
        ],
      },
      {
        heading: "Why Solvers Use Mixed Frequencies",
        paragraphs: [
          "At the edge of a range (like `A5s` or `98s`), raising and folding/calling often have nearly identical expected value. Mixing frequencies prevents observant opponents from easily deducing your exact holdings and keeps your postflop ranges balanced across every board type.",
        ],
        bullets: [
          "Suited hands gain ~3–4% raw equity plus huge playability and nut potential (flush draws).",
          "In 6-max 100bb cash games, typical RFI percentages climb steadily: UTG ~16.6% -> BTN ~44.0%.",
          "Standard shorthand: `QQ+` (QQ, KK, AA), `A5s-A2s` (suited wheel aces), `T9s:0.5` (50% frequency).",
        ],
      },
    ],
    takeaways: [
      "Think in weighted ranges (percentages of 1,326 combos), not isolated hands.",
      "Always verify how position shifts your opening threshold before entering a pot.",
      "Suitedness and connectedness matter far more in deep-stacked and multiway pots.",
    ],
    practiceCta: {
      label: "Browse Full GTO Preflop Charts →",
      href: "/tools/charts",
      description:
        "Inspect RFI, Facing Open, Facing 3-Bet, and Facing 4-Bet+ charts for 2–9 handed tables.",
    },
  },
  {
    slug: "player-archetypes",
    track: "strategy",
    order: 6,
    title: "Player Archetypes & Exploitative Adjustments",
    subtitle: "Reading VPIP, PFR, and AF to crush imbalanced opponents.",
    readMinutes: 6,
    summary:
      "Identify the six core player archetypes using HUD statistics and learn the exact counter-strategy for each.",
    widget: "archetype-explorer",
    widgetTitle: "Interactive Bot Archetype Explorer",
    sections: [
      {
        heading: "The Three Core HUD Metrics",
        bullets: [
          "VPIP (Voluntarily Put Money In Pot): % of hands a player calls or raises preflop (excluding posting blinds). Measures looseness.",
          "PFR (Preflop Raise): % of hands a player raises preflop. A large VPIP–PFR gap signals a passive limper/caller.",
          "AF (Aggression Factor): (Postflop Bets + Raises) / Calls. Values under 1.0 are passive; above 3.0 are very aggressive.",
        ],
      },
      {
        heading: "GTO Baseline vs Exploitative Deviations",
        paragraphs: [
          "Game Theory Optimal (GTO) play guarantees you cannot be exploited even by a perfect opponent. However, when facing players with massive leaks — like a Calling Station who never folds or a Nit who only raises monsters — deviating from GTO captures dramatically more EV.",
        ],
        callout:
          "Key rule: Stop bluffing Calling Stations and widen your value range. Against Nits, attack blinds relentlessly and believe their big raises.",
      },
    ],
    takeaways: [
      "Use VPIP, PFR, and AF to classify opponents quickly — while remembering small samples are noisy.",
      "Bluff less against passive stations; trap and call lighter against maniacs.",
      "Our simulator tracks Bayesian-smoothed HUD stats so the Advisor automatically adjusts exploit tips.",
    ],
    practiceCta: {
      label: "Practice vs Calling Stations →",
      href: "/play?players=6&profile=STATION&advisor=LIVE",
      description:
        "Sit down against five Calling Stations and watch how the Advisor recommends thicker value bets and fewer bluffs.",
    },
  },
  {
    slug: "board-textures-cbetting",
    track: "strategy",
    order: 7,
    title: "Board Textures & Continuation Betting",
    subtitle: "Dry vs semi-wet vs wet boards, range advantage, and bet sizing.",
    readMinutes: 7,
    summary:
      "Decode how flop texture shifts range advantage and dictates whether to c-bet small, bet big, or check back.",
    widget: "board-texture-sandbox",
    widgetTitle: "Live Board Texture Analyzer",
    sections: [
      {
        heading: "Range Advantage vs Nut Advantage",
        paragraphs: [
          "A continuation bet (c-bet) is a flop bet made by the preflop aggressor. Solvers decide c-bet frequency and sizing based on two pillars: Range Advantage (whose entire range has higher average equity on this board) and Nut Advantage (who holds more ultra-strong hands like sets, two pairs, and flushes).",
        ],
      },
      {
        heading: "Adapting Size & Frequency to Wetness",
        bullets: [
          "Dry boards (e.g., A-7-2 rainbow, K-8-3 rainbow): Preflop raiser enjoys a clear range advantage and fewer draws exist. Favor frequent small c-bets (25–33% pot).",
          "Semi-wet boards (e.g., Q-8-4 two-tone): Mixed strategies with medium sizing (50–66% pot) and a more selective range.",
          "Wet/dynamic boards (e.g., 9-8-2 two-tone, J-T-9 monotone): Equities run close and the big blind caller hits many two-pairs and straights. Check more often; when betting, polarize with larger sizes (66–100%+ pot).",
          "Paired boards (e.g., 7-7-2): Reduce the number of strong combos for both players — small range bets are frequently optimal.",
        ],
      },
    ],
    takeaways: [
      "Bet small and often on dry, static, high-card boards where your range dominates.",
      "Check more and size up selectively on wet, low, connected boards.",
      "Always ask which player's preflop range connects better before automatically c-betting.",
    ],
    practiceCta: {
      label: "Analyze a Wet Flop in Equity Calc →",
      href: "/tools/equity?p0=AsKd&p1=QQ,JJ,TT,AQs,KQs&b=9s8s2c",
      description:
        "See how equities and showdown hand categories shift on a dynamic 9s-8s-2c flop.",
    },
  },
  {
    slug: "spr-and-commitment",
    track: "strategy",
    order: 8,
    title: "Stack-to-Pot Ratio (SPR) & Commitment",
    subtitle: "How effective stack depth reshapes hand values postflop.",
    readMinutes: 5,
    summary:
      "Learn to compute SPR on the flop and plan your postflop commitment threshold before making a bet.",
    widget: "spr-planner",
    widgetTitle: "Interactive SPR & Commitment Planner",
    sections: [
      {
        heading: "Calculating SPR",
        paragraphs: [
          "Stack-to-Pot Ratio measures how many pots remain in the effective stack (the smaller of the two stacks contesting the pot). Always compute SPR at the start of the flop using the remaining effective stack.",
        ],
        formula: "SPR = Effective Remaining Stack / Current Pot",
      },
      {
        heading: "Three Strategic SPR Zones",
        bullets: [
          "Low SPR (< 4): Common in 3-bet/4-bet pots or short-stacked games. One pair (top pair / overpair) is strong enough to stack off, while speculative implied-odds hands lose value.",
          "Medium SPR (4 – 8): Standard single-raised pot feel. Top pair good kicker plays well, but deep multi-street pressure requires two pair+, sets, or strong combo draws.",
          "Deep SPR (> 8): Implied-odds hands (suited connectors, small pocket pairs hunting sets) skyrocket in value. One-pair hands should generally play cautiously and control pot size.",
        ],
      },
    ],
    takeaways: [
      "Low SPR favors raw high-card strength (overpairs, top pair top kicker).",
      "Deep SPR favors nut-making potential (sets, suited Aces, suited connectors).",
      "Plan on the flop how many streets of betting match your effective stack.",
    ],
    practiceCta: {
      label: "Plan Streets in EV & Math Lab →",
      href: "/tools/ev",
      description:
        "Use the Geometric Bet Sizing & SPR calculator to build exact 1-, 2-, and 3-street all-in plans.",
    },
  },

  // ---------------------------------------------------------------- Track 3: EV & GTO Theory
  {
    slug: "expected-value-fold-equity",
    track: "gto-math",
    order: 9,
    title: "Expected Value (EV) & Fold Equity",
    subtitle: "Quantifying the true value of calls, bets, and semi-bluffs.",
    readMinutes: 7,
    summary:
      "Understand why profitable plays still lose pots in the short run and calculate the exact break-even fold equity of a bluff.",
    widget: "ev-fold-equity-lab",
    widgetTitle: "Interactive Bet & Semi-Bluff EV Lab",
    sections: [
      {
        heading: "Thinking in Expected Value, Not Outcomes",
        paragraphs: [
          "Expected Value (EV) is the average chip profit or loss if you repeated the exact same decision thousands of times. Folding always establishes the baseline of 0.00 BB EV (relative to the decision point). Every other option is judged against folding.",
        ],
        formula: "EV(bet) = FE × Pot + (1 - FE) × [Eq_called × (Pot + Risk + CallerAdds) - Risk]",
      },
      {
        heading: "The Power of Semi-Bluffing",
        paragraphs: [
          "Unlike a pure bluff (which has 0% equity when called), a semi-bluff (like betting a flush draw or open-ended straight draw) wins in two ways: immediately when the opponent folds (Fold Equity), or at showdown when your draw completes.",
          "Because of that backup equity, semi-bluffs require dramatically less fold equity to show a positive EV than pure air bluffs.",
        ],
      },
    ],
    takeaways: [
      "Judge every decision by EV in big blinds, never by whether the next card happened to bail you out.",
      "Fold equity and showdown equity combine via total expectation to make semi-bluffs highly profitable.",
      "Notice the Simulator grades every decision directly by EV Lost relative to the best evaluated line.",
    ],
    practiceCta: {
      label: "Explore Full Semi-Bluff Calculator →",
      href: "/tools/ev",
      description:
        "Adjust pot, bet size, fold equity, and equity when called to explore break-even curves.",
    },
  },
  {
    slug: "mdf-and-alpha",
    track: "gto-math",
    order: 10,
    title: "Minimum Defense Frequency (MDF) & Alpha",
    subtitle: "Preventing opponents from printing money with any two cards.",
    readMinutes: 6,
    summary:
      "Learn the mathematical link between how often a bluff must work (Alpha) and how often you must defend (MDF).",
    widget: "mdf-alpha-lab",
    widgetTitle: "Interactive MDF vs Alpha Visualizer",
    sections: [
      {
        heading: "Alpha & Minimum Defense Frequency",
        paragraphs: [
          "Alpha answers the bettor's question: 'If I bet with zero equity (a pure bluff), how often must my opponent fold for me to break even?' Minimum Defense Frequency (MDF) is its mirror image — how often the defender must continue (call or raise) so pure bluffs are indifferent between bluffing and checking.",
        ],
        formula: "Alpha = Bet / (Pot + Bet)    |    MDF = Pot / (Pot + Bet) = 1 - Alpha",
      },
      {
        heading: "When to Deviate From MDF",
        bullets: [
          "MDF applies strictly to polarized bluffing scenarios (especially the river) with zero equity.",
          "In multiway pots, defense burden is shared across all callers — each individual player can fold tighter than HU MDF.",
          "When your opponent has a massive nut or range advantage (or simply under-bluffs!), folding more often than MDF is higher EV.",
        ],
      },
    ],
    takeaways: [
      "Against a half-pot bet: Alpha = 33.3%, MDF = 66.7%.",
      "Against a pot-size bet: Alpha = 50.0%, MDF = 50.0%.",
      "MDF is a baseline guardrail, not a blind rule — adjust for population bluffing rates and multiway action.",
    ],
    practiceCta: {
      label: "Test MDF in EV & Math Lab →",
      href: "/tools/ev",
      description:
        "See how bet sizing simultaneously moves required equity, Alpha, and MDF.",
    },
  },
  {
    slug: "polarized-ranges-bluff-ratios",
    track: "gto-math",
    order: 11,
    title: "Polarized vs Merged Ranges & Bluff Ratios",
    subtitle: "Balancing value bets and bluffs to make bluff-catchers indifferent.",
    readMinutes: 6,
    summary:
      "Calculate the exact GTO value-to-bluff ratio on the river for any bet size from 25% pot to overbets.",
    widget: "bluff-ratio-lab",
    widgetTitle: "Interactive Polarized Bluff-to-Value Ratio",
    sections: [
      {
        heading: "Polarized vs Merged Ranges",
        paragraphs: [
          "A polarized range contains very strong value hands (nuts/near-nuts) and bluffs, with medium-strength showdown hands checked back. A merged (linear) range bets strong and medium-strong hands together with fewer pure bluffs.",
          "On the river, when equities are locked and you want to bet big for maximum value, a polarized strategy lets you balance bluffs in exact proportion to your bet size.",
        ],
        formula: "Bluff Share = Bet / (Pot + 2 × Bet)    |    Value : Bluff = (Pot + Bet) / Bet",
      },
      {
        heading: "Why Bigger Bets Contain More Bluffs",
        paragraphs: [
          "Notice something counter-intuitive: the larger your bet size, the higher the percentage of bluffs in a balanced polarized range! Because you are laying worse pot odds, your opponent's bluff-catchers need more equity — so you get to fire more bluffs alongside your nuts.",
        ],
        bullets: [
          "Half-pot bet (0.5×): 25% bluffs, 75% value (3 : 1 value-to-bluff).",
          "Pot-size bet (1.0×): 33.3% bluffs, 66.7% value (2 : 1 value-to-bluff).",
          "2× pot overbet: 40% bluffs, 60% value (1.5 : 1 value-to-bluff).",
        ],
      },
    ],
    takeaways: [
      "The optimal river bluff share equals the caller's required equity.",
      "Larger overbets allow a higher bluff frequency when properly polarized.",
      "Against opponents who over-fold, shift toward more bluffs; against stations, drop bluffs and value-bet thinner.",
    ],
    practiceCta: {
      label: "Build Polarized Ranges in Equity Calc →",
      href: "/tools/equity",
      description:
        "Use weighted 13×13 ranges to test polarized value + bluff combos against a bluff-catching range.",
    },
  },
  {
    slug: "blockers-card-removal",
    track: "gto-math",
    order: 12,
    title: "Blockers, Card Removal & Range Narrowing",
    subtitle: "How the cards in your hand eliminate opponent combinations.",
    readMinutes: 6,
    summary:
      "See mathematically why holding the Ace of the flush suit or a top-pair blocker transforms bluffing and hero-calling EV.",
    widget: "blocker-demo",
    widgetTitle: "Live Blocker & Combo-Removal Demo",
    sections: [
      {
        heading: "What Are Blockers?",
        paragraphs: [
          "Every card you hold in your hand and every card visible on the board cannot be held by your opponent. This phenomenon — card removal or 'blockers' — dramatically changes the exact number of combinations left in an opponent's value and bluffing ranges.",
          "For example, holding a single Ace eliminates 3 of the 6 possible `AA` combos (50%!) and 4 of the 16 `AK` combos (25%!).",
        ],
      },
      {
        heading: "Choosing the Best Bluffs & Calls",
        bullets: [
          "Best bluffs block the opponent's strongest continuing hands (e.g., holding the Ace of the flush suit on a 3-flush board removes the nut flush).",
          "Best bluff-catchers avoid blocking the opponent's bluffs (e.g., holding a busted flush draw can actually hurt your hero-call EV if it removes bluffs from Villain's river range).",
          "In HoldemLab's engine, `RangeTracker` and `EquityCalculator` apply exact joint rejection sampling so every blocker interaction is 100% unbiased.",
        ],
      },
    ],
    takeaways: [
      "Holding 1 Ace cuts an opponent's pocket Aces combos in half (6 -> 3).",
      "On paired/flush/straight boards, the right blocker can swing a decision from -EV to +EV.",
      "Avoid bluff-catching with cards that heavily block your opponent's natural bluffs.",
    ],
    practiceCta: {
      label: "Test Blockers Live in Equity Calc →",
      href: "/tools/equity?p0=As5s&p1=AA,KK,AK&b=Ks9s2d",
      description:
        "Swap `As5s` for `7d6d` and watch exact Equity & combo removal shift against a strong range.",
    },
  },
  {
    slug: "geometric-sizing-variance",
    track: "gto-math",
    order: 13,
    title: "Geometric Sizing, All-In EV & Variance",
    subtitle: "Stacking opponents smoothly and separating skill from short-term luck.",
    readMinutes: 6,
    summary:
      "Learn the formula for equal pot-fraction bets across streets and how to read your Net BB vs All-In EV graph in Stats.",
    widget: "geo-sizing-lab",
    widgetTitle: "Interactive Geometric Sizing Calculator",
    sections: [
      {
        heading: "Geometric Bet Sizing",
        paragraphs: [
          "When you want to commit an effective stack smoothly over 1, 2, or 3 streets using the same fraction of the pot on every street, the pot grows exponentially by `(1 + 2f)` after each called bet.",
        ],
        formula: "Geometric Fraction f = [ ((Pot + 2 × Stack) / Pot)^(1 / Streets) - 1 ] / 2",
        bullets: [
          "Example: Pot = 6 BB, Stack = 97 BB, 3 streets remaining -> bet ~110.9% pot on flop, turn, and river to get all-in cleanly on the river.",
          "With 2 streets left and SPR 4.0 -> geometric sizing is 100% pot on both turn and river.",
        ],
      },
      {
        heading: "Reading All-In EV & Bankroll Variance",
        paragraphs: [
          "Even the best players experience brutal downswings because poker is played over finite samples with high variance. All-In EV compares what you actually won when chips went in before the river against your mathematical equity share of the pot.",
          "In your Session Stats dashboard (`/stats`), watch the gap between your Green Net BB line and Gold All-In EV line (`Luck = Net - EV`). Over the long run, focus relentlessly on minimizing `Total EV Lost` across your graded decisions — skill compounds faster than short-term run-outs.",
        ],
      },
    ],
    takeaways: [
      "Geometric sizing lets you build huge pots systematically without awkward tiny river jams.",
      "Short-term Net BB results are noisy; track All-In EV and Decision Accuracy (`Best + Good %`) instead.",
      "Use `/stats` CSV exports to audit your biggest EV losses by street.",
    ],
    practiceCta: {
      label: "Inspect Your Session Stats →",
      href: "/stats",
      description:
        "Review your Net BB vs All-In EV graph, HUD baselines, and street-by-street EV loss.",
    },
  },
];

export function getTrack(id: string): TrackDef | undefined {
  return TRACKS.find((t) => t.id === id);
}

export function getLessonsByTrack(track: TrackId): LessonDef[] {
  return LESSONS.filter((l) => l.track === track).sort((a, b) => a.order - b.order);
}

export function getLesson(track: string, slug: string): LessonDef | undefined {
  return LESSONS.find((l) => l.track === track && l.slug === slug);
}

export function getAdjacentLessons(
  track: string,
  slug: string
): { prev: LessonDef | null; next: LessonDef | null } {
  const idx = LESSONS.findIndex((l) => l.track === track && l.slug === slug);
  if (idx < 0) return { prev: null, next: null };
  return {
    prev: idx > 0 ? LESSONS[idx - 1] : null,
    next: idx < LESSONS.length - 1 ? LESSONS[idx + 1] : null,
  };
}
