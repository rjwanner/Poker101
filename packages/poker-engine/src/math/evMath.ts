/** Core expected-value and game-theory formulas (amounts in chips or BB). */
export const EvMath = {
  /** Equity needed to break even on a call: call / (pot + call), where pot already includes the bet faced. */
  requiredEquity(call: number, potIncludingBet: number): number {
    if (call <= 0) {
      return 0;
    }
    const denom = potIncludingBet + call;
    return denom <= 0 ? 1 : call / denom;
  },

  /** Minimum defense frequency vs a bet: pot / (pot + bet), with pot measured before the bet. */
  mdf(potBeforeBet: number, bet: number): number {
    if (bet <= 0) {
      return 1;
    }
    const denom = potBeforeBet + bet;
    return denom <= 0 ? 0 : Math.max(0, Math.min(1, potBeforeBet / denom));
  },

  /** Alpha: how often a pure bluff must succeed to break even: bet / (pot + bet). */
  alpha(potBeforeBet: number, bet: number): number {
    if (bet <= 0) {
      return 0;
    }
    const denom = potBeforeBet + bet;
    return denom <= 0 ? 1 : Math.max(0, Math.min(1, bet / denom));
  },

  /** Share of bluffs in a balanced, polarized river betting range: bet / (pot + 2*bet). */
  bluffShare(potBeforeBet: number, bet: number): number {
    if (bet <= 0) {
      return 0;
    }
    const denom = potBeforeBet + 2 * bet;
    return denom <= 0 ? 0.5 : Math.max(0, Math.min(0.5, bet / denom));
  },

  /** Value combos per bluff combo in a balanced polarized range: (pot + bet) / bet. */
  valuePerBluff(potBeforeBet: number, bet: number): number {
    if (bet <= 0) {
      return Number.POSITIVE_INFINITY;
    }
    return (potBeforeBet + bet) / bet;
  },

  /** EV of calling (relative to folding) = eq * (pot + call) - call. */
  evCall(equity: number, potIncludingBet: number, call: number): number {
    return equity * (potIncludingBet + call) - call;
  },

  /**
   * EV of a bet/raise with fold equity (relative to folding now):
   * FE * pot + (1 - FE) * (eqCalled * (pot + risk + callerAdds) - risk).
   */
  evBet(
    foldEquity: number,
    eqCalled: number,
    pot: number,
    risk: number,
    callerAdds: number
  ): number {
    const whenCalled = eqCalled * (pot + risk + callerAdds) - risk;
    return foldEquity * pot + (1 - foldEquity) * whenCalled;
  },

  /** Fold equity at which a bet/semi-bluff breaks even (0 if already profitable when called). */
  breakEvenFoldEquity(
    eqCalled: number,
    pot: number,
    risk: number,
    callerAdds: number
  ): number {
    const whenCalled = eqCalled * (pot + risk + callerAdds) - risk;
    if (whenCalled >= 0) {
      return 0;
    }
    const denom = pot - whenCalled;
    return denom <= 0 ? 1 : Math.max(0, Math.min(1, -whenCalled / denom));
  },

  /** Stack-to-pot ratio. */
  spr(effectiveStack: number, pot: number): number {
    return pot <= 0 ? Number.POSITIVE_INFINITY : effectiveStack / pot;
  },

  /** Geometric bet fraction f (of pot) that gets effectiveStack all-in after `streets` called bets. */
  geometricFraction(
    effectiveStack: number,
    pot: number,
    streets: number
  ): number {
    if (effectiveStack <= 0 || streets <= 0 || pot <= 0) {
      return 0;
    }
    const growth = Math.pow((pot + 2 * effectiveStack) / pot, 1.0 / streets);
    return (growth - 1) / 2;
  },

  /** Rule-of-2-and-4 equity estimate from clean outs. */
  ruleOf2And4(outs: number, cardsToCome: number): number {
    if (outs <= 0 || cardsToCome <= 0) {
      return 0;
    }
    return Math.min(1.0, outs * (cardsToCome >= 2 ? 0.04 : 0.02));
  },

  /** Exact probability of hitting at least one of `outs` with the given unseen cards. */
  hitProbability(
    outs: number,
    unseen: number,
    cardsToCome: number
  ): number {
    if (outs <= 0 || unseen <= 0) {
      return 0;
    }
    let miss = 1;
    for (let i = 0; i < cardsToCome; i++) {
      const rem = unseen - i;
      if (rem <= 0) break;
      miss *= Math.max(0, rem - outs) / rem;
    }
    return 1 - miss;
  },
} as const;
