/** Running HUD-style statistics for one player, plus Bayesian (Beta-prior) estimates. */
export class PlayerStats {
  hands = 0;
  vpipHands = 0;
  pfrHands = 0;
  postflopBetsRaises = 0;
  postflopCalls = 0;
  postflopChecks = 0;
  facedPostflopBet = 0;
  foldedToPostflopBet = 0;
  sawFlop = 0;
  wentToShowdown = 0;
  wonAtShowdown = 0;
  handsWon = 0;
  buyIns = 0;
  netChips = 0;
  allInEvNetChips = 0;

  // per-hand flags
  vpipThisHand = false;
  pfrThisHand = false;

  startHand(): void {
    this.hands++;
    this.vpipThisHand = false;
    this.pfrThisHand = false;
  }

  vpip(): number {
    return this.hands === 0 ? 0 : this.vpipHands / this.hands;
  }

  pfr(): number {
    return this.hands === 0 ? 0 : this.pfrHands / this.hands;
  }

  af(): number {
    return this.postflopCalls === 0
      ? this.postflopBetsRaises
      : this.postflopBetsRaises / this.postflopCalls;
  }

  foldToBet(): number {
    return this.facedPostflopBet === 0
      ? 0
      : this.foldedToPostflopBet / this.facedPostflopBet;
  }

  wtsd(): number {
    return this.sawFlop === 0 ? 0 : this.wentToShowdown / this.sawFlop;
  }

  static posterior(
    successes: number,
    trials: number,
    prior: number,
    weight: number
  ): number {
    return (successes + prior * weight) / (trials + weight);
  }

  vpipEstimate(prior: number): number {
    return PlayerStats.posterior(this.vpipHands, this.hands, prior, 25);
  }

  pfrEstimate(prior: number): number {
    return PlayerStats.posterior(this.pfrHands, this.hands, prior, 25);
  }

  foldToBetEstimate(prior: number): number {
    return PlayerStats.posterior(
      this.foldedToPostflopBet,
      this.facedPostflopBet,
      prior,
      20
    );
  }

  afEstimate(prior: number): number {
    const pseudoCalls = 10;
    return (
      (this.postflopBetsRaises + prior * pseudoCalls) /
      (this.postflopCalls + pseudoCalls)
    );
  }
}
