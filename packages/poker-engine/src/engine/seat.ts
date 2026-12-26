import type { Card } from "../core/card";
import type { BotProfileDef } from "../strategy/botProfile";
import { PlayerStats } from "./playerStats";

/** A seat at the table and the state of its player during a hand. */
export class Seat {
  readonly index: number;
  name: string;
  human: boolean;
  profile: BotProfileDef | null;
  stack: number;

  readonly hole: [Card | null, Card | null] = [null, null];
  hasCards = false;
  folded = false;
  allIn = false;
  streetBet = 0;
  handCommitted = 0;
  actedThisRound = false;
  fullRaiseCountSeen = 0;
  lastActedBet = 0;
  showCards = false;
  lastActionText = "";

  readonly stats = new PlayerStats();

  constructor(
    index: number,
    name: string,
    human: boolean,
    profile: BotProfileDef | null,
    stack: number
  ) {
    this.index = index;
    this.name = name;
    this.human = human;
    this.profile = profile;
    this.stack = stack;
  }

  inHand(): boolean {
    return this.hasCards && !this.folded;
  }

  canAct(): boolean {
    return this.inHand() && !this.allIn;
  }

  holeLo(): number {
    if (!this.hasCards || !this.hole[0] || !this.hole[1]) return 0;
    return this.hole[0].lo | this.hole[1].lo;
  }

  holeHi(): number {
    if (!this.hasCards || !this.hole[0] || !this.hole[1]) return 0;
    return this.hole[0].hi | this.hole[1].hi;
  }

  resetForHand(): void {
    this.hole[0] = null;
    this.hole[1] = null;
    this.hasCards = false;
    this.folded = false;
    this.allIn = false;
    this.streetBet = 0;
    this.handCommitted = 0;
    this.actedThisRound = false;
    this.fullRaiseCountSeen = 0;
    this.lastActedBet = 0;
    this.showCards = false;
    this.lastActionText = "";
  }
}
