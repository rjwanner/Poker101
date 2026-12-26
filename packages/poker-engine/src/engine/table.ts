import { Card } from "../core/card";
import { Deck } from "../core/deck";
import { evaluateMask, HandEvaluator } from "../core/handEvaluator";
import { createRng, type Rng } from "../core/rng";
import { EquityCalculator } from "../math/equityCalculator";
import { HandSpec } from "../math/handSpec";
import {
  BIG_BLIND,
  copySettings,
  type GameSettings,
  resolveProfile,
  SMALL_BLIND,
  startingStackChips,
} from "./gameSettings";
import { Positions } from "./positions";
import { buildPots, type Pot } from "./pot";
import { Seat } from "./seat";
import type {
  Action,
  ActionType,
  HandResult,
  LegalActions,
  Street,
} from "./types";

export interface TableListener {
  onHandStart?(table: Table): void;
  onAction?(table: Table, action: Action): void;
  onStreet?(table: Table, street: Street): void;
  onHandEnd?(table: Table, result: HandResult): void;
}

/**
 * Complete No-Limit Texas Hold'em table state machine supporting 2-9 players,
 * standard heads-up blind rules, minimum-raise enforcement, short all-ins that
 * do not reopen betting, multiway main/side pots, odd-chip rule, and all-in EV
 * equity tracking.
 */
export class Table {
  private readonly settingsObj: GameSettings;
  private readonly rngObj: Rng;
  private readonly deck: Deck;
  private readonly seatList: Seat[] = [];
  private readonly boardCards: Card[] = [];
  private readonly actionLog: Action[] = [];
  private readonly listeners: TableListener[] = [];

  private handNum = 0;
  private btnSeat = -1;
  private smallBlindSeat = -1;
  private bigBlindSeat = -1;
  private curStreet: Street = "PREFLOP";
  private curBet = 0;
  private lastFullRaise = BIG_BLIND;
  private fullRaiseCount = 0;
  private curActor = -1;
  private inProgress = false;
  private lastAggSeat = -1;
  private pfaSeat = -1;
  private pfRaises = 0;
  private activeAtHandStart: boolean[] = [];
  private activeCountAtStart = 0;
  private allInEvPayouts: number[] | null = null;
  private allInEvComputed = false;
  private lastRes: HandResult | null = null;

  constructor(settings: GameSettings, rng?: Rng) {
    this.settingsObj = copySettings(settings);
    this.rngObj = rng ?? createRng();
    this.deck = new Deck(this.rngObj);
    this.initSeats();
  }

  private initSeats(): void {
    this.seatList.length = 0;
    const n = Math.max(2, Math.min(9, this.settingsObj.numPlayers));
    this.settingsObj.numPlayers = n;
    const start = startingStackChips(this.settingsObj);
    for (let i = 0; i < n; i++) {
      const human = i === 0;
      const prof = human ? null : resolveProfile(this.settingsObj.profiles[i]);
      const name = human ? this.settingsObj.heroName : `${prof!.shortName} ${i}`;
      const s = new Seat(i, name, human, prof, start);
      s.stats.buyIns = start;
      this.seatList.push(s);
    }
    this.activeAtHandStart = new Array(n).fill(false);
  }

  addListener(l: TableListener): void {
    this.listeners.push(l);
  }

  removeListener(l: TableListener): void {
    const idx = this.listeners.indexOf(l);
    if (idx >= 0) {
      this.listeners.splice(idx, 1);
    }
  }

  settings(): GameSettings {
    return this.settingsObj;
  }

  rng(): Rng {
    return this.rngObj;
  }

  bigBlind(): number {
    return BIG_BLIND;
  }

  smallBlind(): number {
    return SMALL_BLIND;
  }

  seats(): readonly Seat[] {
    return this.seatList;
  }

  seat(index: number): Seat {
    return this.seatList[index];
  }

  seatCount(): number {
    return this.seatList.length;
  }

  heroSeat(): number {
    return 0;
  }

  board(): readonly Card[] {
    return this.boardCards;
  }

  boardMask(): { lo: number; hi: number } {
    return Card.maskOf(this.boardCards);
  }

  handActions(): readonly Action[] {
    return this.actionLog;
  }

  handNumber(): number {
    return this.handNum;
  }

  buttonSeat(): number {
    return this.btnSeat;
  }

  sbSeat(): number {
    return this.smallBlindSeat;
  }

  bbSeat(): number {
    return this.bigBlindSeat;
  }

  street(): Street {
    return this.curStreet;
  }

  currentBet(): number {
    return this.curBet;
  }

  lastFullRaiseSize(): number {
    return this.lastFullRaise;
  }

  actingSeat(): number {
    return this.curActor;
  }

  isHandInProgress(): boolean {
    return this.inProgress;
  }

  lastAggressorSeat(): number {
    return this.lastAggSeat;
  }

  preflopAggressorSeat(): number {
    return this.pfaSeat;
  }

  preflopRaises(): number {
    return this.pfRaises;
  }

  lastResult(): HandResult | null {
    return this.lastRes;
  }

  totalPot(): number {
    let sum = 0;
    for (let i = 0; i < this.seatList.length; i++) {
      sum += this.seatList[i].handCommitted;
    }
    return sum;
  }

  pots(): Pot[] {
    const committed = this.seatList.map((s) => s.handCommitted);
    const contesting = this.seatList.map((s) => s.inHand());
    return buildPots(committed, contesting);
  }

  inHandCount(): number {
    let c = 0;
    for (let i = 0; i < this.seatList.length; i++) {
      if (this.seatList[i].inHand()) c++;
    }
    return c;
  }

  canActCount(): number {
    let c = 0;
    for (let i = 0; i < this.seatList.length; i++) {
      if (this.seatList[i].canAct()) c++;
    }
    return c;
  }

  effectiveRemainingStack(seatIdx: number): number {
    const hero = this.seatList[seatIdx];
    let maxOpp = 0;
    for (let i = 0; i < this.seatList.length; i++) {
      const s = this.seatList[i];
      if (s.index !== seatIdx && s.inHand() && s.stack > maxOpp) {
        maxOpp = s.stack;
      }
    }
    return Math.min(hero.stack, maxOpp);
  }

  activeCount(): number {
    return this.activeCountAtStart;
  }

  positionOf(seatIdx: number): string {
    if (this.activeCountAtStart < 2 || !this.activeAtHandStart[seatIdx]) {
      return "-";
    }
    const names = Positions.names(this.activeCountAtStart);
    const start =
      this.activeCountAtStart === 2
        ? this.btnSeat
        : this.nextActiveFromStart(this.bigBlindSeat);
    let idx = start;
    for (let i = 0; i < this.activeCountAtStart; i++) {
      if (idx === seatIdx) {
        return names[i];
      }
      idx = this.nextActiveFromStart(idx);
    }
    return "-";
  }

  isInPosition(seatIdx: number): boolean {
    if (this.inHandCount() <= 1) {
      return true;
    }
    let last = -1;
    const n = this.seatList.length;
    for (let step = 1; step <= n; step++) {
      const i = (this.btnSeat + step) % n;
      if (this.seatList[i].inHand()) {
        last = i;
      }
    }
    return last === seatIdx;
  }

  postflopOrder(seatIdx: number): number {
    let order = 0;
    const n = this.seatList.length;
    for (let step = 1; step <= n; step++) {
      const i = (this.btnSeat + step) % n;
      if (i === seatIdx) {
        return order;
      }
      if (this.seatList[i].inHand()) {
        order++;
      }
    }
    return order;
  }

  isBigBlind(seatIdx: number): boolean {
    return seatIdx === this.bigBlindSeat;
  }

  isSmallBlind(seatIdx: number): boolean {
    return seatIdx === this.smallBlindSeat;
  }

  static formatBb(chips: number): string {
    const bb = chips / BIG_BLIND;
    if (Math.abs(bb - Math.round(bb)) < 0.05) {
      return `${Math.round(bb)} BB`;
    }
    return `${bb.toFixed(1)} BB`;
  }

  static formatChipsAsBb(chips: number): string {
    return (chips / BIG_BLIND).toFixed(2);
  }

  // ------------------------------------------------------------------ hand lifecycle

  startHand(): boolean {
    if (this.inProgress) {
      return false;
    }
    const n = this.seatList.length;
    if (this.settingsObj.resetStacksEachHand) {
      const target = startingStackChips(this.settingsObj);
      for (let i = 0; i < n; i++) {
        const s = this.seatList[i];
        const delta = target - s.stack;
        if (delta !== 0) {
          s.stack = target;
          s.stats.buyIns += delta;
        }
      }
    } else if (this.settingsObj.autoRebuy) {
      const target = startingStackChips(this.settingsObj);
      for (let i = 0; i < n; i++) {
        const s = this.seatList[i];
        if (s.stack < BIG_BLIND) {
          const add = target - s.stack;
          if (add > 0) {
            s.stack += add;
            s.stats.buyIns += add;
          }
        }
      }
    }

    let playableCount = 0;
    for (let i = 0; i < n; i++) {
      if (this.seatList[i].stack > 0) {
        playableCount++;
      }
    }
    if (playableCount < 2) {
      this.inProgress = false;
      this.curActor = -1;
      return false;
    }

    this.activeAtHandStart = new Array(n).fill(false);
    this.activeCountAtStart = 0;
    for (let i = 0; i < n; i++) {
      const s = this.seatList[i];
      s.resetForHand();
      if (s.stack > 0) {
        this.activeAtHandStart[i] = true;
        this.activeCountAtStart++;
      }
    }

    this.handNum++;
    this.deck.reset();
    this.deck.shuffle();
    this.boardCards.length = 0;
    this.actionLog.length = 0;
    this.curStreet = "PREFLOP";
    this.lastRes = null;
    this.allInEvPayouts = null;
    this.allInEvComputed = false;
    this.lastAggSeat = -1;
    this.pfaSeat = -1;
    this.pfRaises = 0;

    this.btnSeat = this.nextActiveFromStart(
      this.btnSeat < 0 ? n - 1 : this.btnSeat
    );
    if (this.activeCountAtStart === 2) {
      this.smallBlindSeat = this.btnSeat;
      this.bigBlindSeat = this.nextActiveFromStart(this.btnSeat);
    } else {
      this.smallBlindSeat = this.nextActiveFromStart(this.btnSeat);
      this.bigBlindSeat = this.nextActiveFromStart(this.smallBlindSeat);
    }

    // Deal 2 hole cards per active seat, starting left of the button.
    for (let round = 0; round < 2; round++) {
      let idx = this.nextActiveFromStart(this.btnSeat);
      for (let k = 0; k < this.activeCountAtStart; k++) {
        const s = this.seatList[idx];
        s.hole[round] = this.deck.deal();
        if (round === 1) {
          s.hasCards = true;
          s.stats.startHand();
        }
        idx = this.nextActiveFromStart(idx);
      }
    }

    this.inProgress = true;
    this.curBet = 0;
    this.lastFullRaise = BIG_BLIND;
    this.fullRaiseCount = 0;

    for (const l of this.listeners.slice()) {
      l.onHandStart?.(this);
    }

    this.postBlind(this.smallBlindSeat, SMALL_BLIND, "POST_SB");
    this.postBlind(this.bigBlindSeat, BIG_BLIND, "POST_BB");
    this.curBet = BIG_BLIND;
    this.lastFullRaise = BIG_BLIND;
    this.fullRaiseCount = 0;

    const first =
      this.activeCountAtStart === 2
        ? this.smallBlindSeat
        : this.nextActiveFromStart(this.bigBlindSeat);
    this.curActor = this.findNextCanAct(first, true);
    if (
      this.curActor < 0 ||
      this.canActCount() === 0 ||
      (this.canActCount() === 1 &&
        this.seatList[this.curActor].streetBet >=
          this.maxOtherContestingStreetBet(this.curActor))
    ) {
      this.advanceAfterRound();
    }
    return true;
  }

  private maxOtherContestingStreetBet(seatIdx: number): number {
    let maxBet = 0;
    for (let i = 0; i < this.seatList.length; i++) {
      const other = this.seatList[i];
      if (other.index !== seatIdx && other.inHand() && other.streetBet > maxBet) {
        maxBet = other.streetBet;
      }
    }
    return maxBet;
  }

  private otherContestantHasChips(seatIdx: number): boolean {
    for (let i = 0; i < this.seatList.length; i++) {
      const other = this.seatList[i];
      if (other.index !== seatIdx && other.inHand() && other.stack > 0) {
        return true;
      }
    }
    return false;
  }

  private postBlind(
    seatIdx: number,
    amount: number,
    type: "POST_SB" | "POST_BB"
  ): void {
    const s = this.seatList[seatIdx];
    const potBefore = this.totalPot();
    const paid = Math.min(s.stack, amount);
    s.stack -= paid;
    s.streetBet += paid;
    s.handCommitted += paid;
    if (s.stack === 0) {
      s.allIn = true;
    }
    s.lastActionText = `${type === "POST_SB" ? "SB" : "BB"} ${Table.formatBb(paid)}`;
    const a: Action = {
      seat: seatIdx,
      type,
      amountTo: s.streetBet,
      added: paid,
      allIn: s.allIn,
      street: "PREFLOP",
      potBefore,
      toCallBefore: 0,
    };
    this.actionLog.push(a);
    for (const l of this.listeners.slice()) {
      l.onAction?.(this, a);
    }
  }

  legalActions(seatIdx?: number): LegalActions | null {
    if (seatIdx === undefined) {
      if (!this.inProgress || this.curActor < 0) {
        return null;
      }
      return this.legalActionsFor(this.curActor);
    }
    return this.legalActionsFor(seatIdx);
  }

  legalActionsFor(seatIdx: number): LegalActions {
    const s = this.seatList[seatIdx];
    if (!s.canAct()) {
      return {
        canCheck: false,
        canCall: false,
        callAmount: 0,
        canRaise: false,
        minRaiseTo: s.streetBet,
        maxRaiseTo: s.streetBet,
        isBet: false,
        currentBet: this.curBet,
        streetBet: s.streetBet,
      };
    }
    const otherHasChips = this.otherContestantHasChips(seatIdx);
    const effectiveCurBet = otherHasChips
      ? this.curBet
      : Math.min(this.curBet, this.maxOtherContestingStreetBet(seatIdx));
    const toCall = Math.max(0, effectiveCurBet - s.streetBet);
    const canCheck = toCall === 0;
    const canCall = toCall > 0 && s.stack > 0;
    const callAmount = Math.min(toCall, s.stack);
    const minRaiseStep = Math.max(this.lastFullRaise, BIG_BLIND);
    const reopened =
      !s.actedThisRound || this.curBet - s.lastActedBet >= minRaiseStep;
    const canRaise = s.stack > toCall && otherHasChips && reopened;
    const maxRaiseTo = s.streetBet + s.stack;
    const minRaiseTo = Math.min(maxRaiseTo, this.curBet + minRaiseStep);
    const isBet = this.curBet === 0;
    return {
      canCheck,
      canCall,
      callAmount,
      canRaise,
      minRaiseTo,
      maxRaiseTo,
      isBet,
      currentBet: effectiveCurBet,
      streetBet: s.streetBet,
    };
  }

  applyAction(type: ActionType, raiseTo = 0): void {
    if (!this.inProgress || this.curActor < 0) {
      throw new Error("No hand or actor waiting");
    }
    const s = this.seatList[this.curActor];
    const la = this.legalActionsFor(this.curActor);
    const potBefore = this.totalPot();
    const toCallBefore = la.callAmount;
    const postflop = this.curStreet !== "PREFLOP";

    let actualType: ActionType = type;
    let added = 0;
    let amountTo = s.streetBet;

    switch (type) {
      case "FOLD":
        if (la.canCheck) {
          actualType = "CHECK";
          if (postflop) s.stats.postflopChecks++;
          s.lastActionText = "Check";
        } else {
          s.folded = true;
          if (postflop) {
            s.stats.facedPostflopBet++;
            s.stats.foldedToPostflopBet++;
          }
          s.lastActionText = "Fold";
        }
        break;
      case "CHECK":
        if (!la.canCheck) {
          throw new Error(`Cannot check facing a bet of ${toCallBefore}`);
        }
        if (postflop) s.stats.postflopChecks++;
        s.lastActionText = "Check";
        break;
      case "CALL":
        if (la.canCheck) {
          actualType = "CHECK";
          if (postflop) s.stats.postflopChecks++;
          s.lastActionText = "Check";
        } else {
          added = la.callAmount;
          s.stack -= added;
          s.streetBet += added;
          s.handCommitted += added;
          amountTo = s.streetBet;
          if (s.stack === 0) s.allIn = true;
          if (!postflop) {
            this.markVpip(s, false);
          } else {
            s.stats.facedPostflopBet++;
            s.stats.postflopCalls++;
          }
          s.lastActionText = s.allIn
            ? `All-In ${Table.formatBb(added)}`
            : `Call ${Table.formatBb(added)}`;
        }
        break;
      case "BET":
      case "RAISE": {
        if (!la.canRaise) {
          this.applyAction(la.canCheck ? "CHECK" : "CALL", 0);
          return;
        }
        actualType = la.isBet ? "BET" : "RAISE";
        let target = Number.isFinite(raiseTo)
          ? Math.round(raiseTo)
          : la.minRaiseTo;
        if (target >= la.maxRaiseTo) {
          target = la.maxRaiseTo;
        } else if (target < la.minRaiseTo) {
          target = la.minRaiseTo;
        }
        added = target - s.streetBet;
        const prevCurrent = this.curBet;
        const increment = target - prevCurrent;
        s.stack -= added;
        s.streetBet = target;
        s.handCommitted += added;
        amountTo = target;
        if (s.stack === 0) s.allIn = true;
        if (prevCurrent === 0) {
          this.curBet = target;
          this.lastFullRaise = Math.max(BIG_BLIND, target);
          if (target >= BIG_BLIND) {
            this.fullRaiseCount++;
          }
        } else if (increment >= this.lastFullRaise) {
          this.curBet = target;
          this.lastFullRaise = increment;
          this.fullRaiseCount++;
        } else {
          if (target > this.curBet) {
            this.curBet = target;
          }
        }
        this.lastAggSeat = s.index;
        if (!postflop) {
          this.markVpip(s, true);
          this.pfaSeat = s.index;
          this.pfRaises++;
        } else {
          if (toCallBefore > 0) s.stats.facedPostflopBet++;
          s.stats.postflopBetsRaises++;
        }
        s.lastActionText = s.allIn
          ? `All-In ${Table.formatBb(amountTo)}`
          : `${actualType === "BET" ? "Bet" : "Raise"} ${Table.formatBb(amountTo)}`;
        break;
      }
      default:
        throw new Error(`Unsupported action type: ${type}`);
    }

    s.actedThisRound = true;
    s.fullRaiseCountSeen = this.fullRaiseCount;
    s.lastActedBet = this.curBet;

    const action: Action = {
      seat: s.index,
      type: actualType,
      amountTo,
      added,
      allIn: s.allIn,
      street: this.curStreet,
      potBefore,
      toCallBefore,
    };
    this.actionLog.push(action);
    for (const l of this.listeners.slice()) {
      l.onAction?.(this, action);
    }

    if (this.isRoundOver()) {
      this.advanceAfterRound();
    } else {
      this.curActor = this.findNextCanAct(
        (s.index + 1) % this.seatList.length,
        true
      );
      if (this.curActor < 0) {
        this.advanceAfterRound();
      }
    }
  }

  private markVpip(s: Seat, raise: boolean): void {
    if (!s.stats.vpipThisHand) {
      s.stats.vpipThisHand = true;
      s.stats.vpipHands++;
    }
    if (raise && !s.stats.pfrThisHand) {
      s.stats.pfrThisHand = true;
      s.stats.pfrHands++;
    }
  }

  private isRoundOver(): boolean {
    if (this.inHandCount() <= 1) {
      return true;
    }
    const liveCount = this.canActCount();
    if (liveCount === 0) {
      return true;
    }
    if (liveCount === 1) {
      for (let i = 0; i < this.seatList.length; i++) {
        const s = this.seatList[i];
        if (s.canAct()) {
          return s.streetBet >= this.maxOtherContestingStreetBet(s.index);
        }
      }
    }
    for (let i = 0; i < this.seatList.length; i++) {
      const s = this.seatList[i];
      if (s.canAct() && (!s.actedThisRound || s.streetBet < this.curBet)) {
        return false;
      }
    }
    return true;
  }

  private advanceAfterRound(): void {
    if (this.inHandCount() <= 1) {
      this.finishByFold();
      return;
    }
    if (this.curStreet === "RIVER") {
      this.finishShowdown();
      return;
    }

    const runningOut = this.canActCount() <= 1;
    if (runningOut && !this.allInEvComputed) {
      this.computeAllInEv();
    }

    for (let i = 0; i < this.seatList.length; i++) {
      const s = this.seatList[i];
      s.streetBet = 0;
      s.actedThisRound = false;
      s.fullRaiseCountSeen = 0;
      s.lastActedBet = 0;
      if (!s.folded && !s.allIn) {
        s.lastActionText = "";
      }
    }
    this.curBet = 0;
    this.lastFullRaise = BIG_BLIND;
    this.fullRaiseCount = 0;
    this.lastAggSeat = -1;

    if (this.curStreet === "PREFLOP") {
      this.curStreet = "FLOP";
      this.deck.deal(); // burn
      this.boardCards.push(this.deck.deal(), this.deck.deal(), this.deck.deal());
      for (let i = 0; i < this.seatList.length; i++) {
        if (this.seatList[i].inHand()) {
          this.seatList[i].stats.sawFlop++;
        }
      }
    } else if (this.curStreet === "FLOP") {
      this.curStreet = "TURN";
      this.deck.deal(); // burn
      this.boardCards.push(this.deck.deal());
    } else if (this.curStreet === "TURN") {
      this.curStreet = "RIVER";
      this.deck.deal(); // burn
      this.boardCards.push(this.deck.deal());
    }

    for (const l of this.listeners.slice()) {
      l.onStreet?.(this, this.curStreet);
    }

    if (runningOut) {
      this.advanceAfterRound();
      return;
    }

    const firstPostflop = (this.btnSeat + 1) % this.seatList.length;
    this.curActor = this.findNextCanAct(firstPostflop, true);
    if (this.curActor < 0) {
      this.advanceAfterRound();
    }
  }

  private computeAllInEv(): void {
    this.allInEvComputed = true;
    const n = this.seatList.length;
    this.allInEvPayouts = new Array<number>(n).fill(0);
    const potList = this.pots();
    const bm = this.boardMask();
    for (let i = 0; i < potList.length; i++) {
      const p = potList[i];
      if (p.eligible.length === 1) {
        this.allInEvPayouts[p.eligible[0]] += p.amount;
        continue;
      }
      const specs = p.eligible.map((seatIdx) =>
        HandSpec.ofMask(
          this.seatList[seatIdx].holeLo(),
          this.seatList[seatIdx].holeHi()
        )
      );
      let deadLo = 0;
      let deadHi = 0;
      for (let sIdx = 0; sIdx < n; sIdx++) {
        const other = this.seatList[sIdx];
        if (other.inHand() && !p.eligible.includes(sIdx)) {
          deadLo |= other.holeLo();
          deadHi |= other.holeHi();
        }
      }
      const eq = EquityCalculator.calculate(
        specs,
        bm.lo,
        bm.hi,
        deadLo,
        deadHi,
        4000,
        { rng: createRng(this.rngObj.nextUint32()) }
      );
      for (let k = 0; k < p.eligible.length; k++) {
        this.allInEvPayouts[p.eligible[k]] += eq.equityOf(k) * p.amount;
      }
    }
  }

  private finishByFold(): void {
    const n = this.seatList.length;
    let winner = -1;
    for (let i = 0; i < n; i++) {
      if (this.seatList[i].inHand()) {
        winner = i;
        break;
      }
    }
    const total = this.totalPot();
    const res: HandResult = {
      handNumber: this.handNum,
      showdown: false,
      awards: [],
      shownHands: {},
      net: new Array(n).fill(0),
      evNet: new Array(n).fill(0),
      allInAdjusted: false,
    };
    if (winner >= 0) {
      const w = this.seatList[winner];
      let mainWin = total;
      if (w.allIn) {
        mainWin = 0;
        for (let i = 0; i < n; i++) {
          const s = this.seatList[i];
          if (i === winner) {
            mainWin += s.handCommitted;
          } else if (s.handCommitted > w.handCommitted) {
            const excess = s.handCommitted - w.handCommitted;
            mainWin += w.handCommitted;
            s.stack += excess;
            res.awards.push({
              seat: i,
              amount: excess,
              potName: "Uncalled Bet",
              handDescription: "",
            });
          } else {
            mainWin += s.handCommitted;
          }
        }
      }
      w.stack += mainWin;
      w.stats.handsWon++;
      res.awards.unshift({
        seat: winner,
        amount: mainWin,
        potName: "Main Pot",
        handDescription: "Uncontested",
      });
    }
    this.finalizeResult(res);
  }

  private finishShowdown(): void {
    this.curStreet = "SHOWDOWN";
    const n = this.seatList.length;
    const res: HandResult = {
      handNumber: this.handNum,
      showdown: true,
      awards: [],
      shownHands: {},
      net: new Array(n).fill(0),
      evNet: new Array(n).fill(0),
      allInAdjusted: false,
    };
    const bm = this.boardMask();
    const evals = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const s = this.seatList[i];
      if (s.inHand()) {
        s.showCards = true;
        s.stats.wentToShowdown++;
        evals[s.index] = evaluateMask(s.holeLo() | bm.lo, s.holeHi() | bm.hi);
        res.shownHands[s.index] = HandEvaluator.describe(evals[s.index]);
      }
    }

    const potList = this.pots();
    let maxComm = 0;
    let secondMaxComm = 0;
    for (let i = 0; i < n; i++) {
      const c = this.seatList[i].handCommitted;
      if (c >= maxComm) {
        secondMaxComm = maxComm;
        maxComm = c;
      } else if (c > secondMaxComm) {
        secondMaxComm = c;
      }
    }
    const gotPot = new Array<boolean>(n).fill(false);
    const wonShowdown = new Array<boolean>(n).fill(false);
    for (let pIdx = 0; pIdx < potList.length; pIdx++) {
      const pot = potList[pIdx];
      const elig = pot.eligible;
      if (elig.length === 1) {
        const sIdx = elig[0];
        const uncalledExcess = Math.max(
          0,
          this.seatList[sIdx].handCommitted - secondMaxComm
        );
        const refund = Math.min(pot.amount, uncalledExcess);
        const uncontestedSide = pot.amount - refund;
        this.seatList[sIdx].stack += pot.amount;
        if (refund > 0) {
          res.awards.push({
            seat: sIdx,
            amount: refund,
            potName: "Uncalled Bet",
            handDescription: "",
          });
        }
        if (uncontestedSide > 0) {
          gotPot[sIdx] = true;
          res.awards.push({
            seat: sIdx,
            amount: uncontestedSide,
            potName: pIdx === 0 ? "Main Pot" : `Side Pot ${pIdx}`,
            handDescription: "Uncontested",
          });
        }
        continue;
      }
      let bestVal = -1;
      for (let i = 0; i < elig.length; i++) {
        const v = evals[elig[i]];
        if (v > bestVal) bestVal = v;
      }
      const winners: number[] = [];
      for (let step = 1; step <= n; step++) {
        const sIdx = (this.btnSeat + step) % n;
        if (elig.includes(sIdx) && evals[sIdx] === bestVal) {
          winners.push(sIdx);
        }
      }
      const share = Math.floor(pot.amount / winners.length);
      const rem = pot.amount % winners.length;
      const potName = pIdx === 0 ? "Main Pot" : `Side Pot ${pIdx}`;
      const desc = HandEvaluator.describe(bestVal);
      for (let k = 0; k < winners.length; k++) {
        const wIdx = winners[k];
        const won = share + (k < rem ? 1 : 0);
        this.seatList[wIdx].stack += won;
        gotPot[wIdx] = true;
        wonShowdown[wIdx] = true;
        res.awards.push({
          seat: wIdx,
          amount: won,
          potName,
          handDescription: desc,
        });
      }
    }
    for (let i = 0; i < n; i++) {
      if (gotPot[i]) {
        this.seatList[i].stats.handsWon++;
      }
      if (wonShowdown[i]) {
        this.seatList[i].stats.wonAtShowdown++;
      }
    }
    this.finalizeResult(res);
  }

  private finalizeResult(res: HandResult): void {
    const n = this.seatList.length;
    const awarded = new Int32Array(n);
    for (let i = 0; i < res.awards.length; i++) {
      awarded[res.awards[i].seat] += res.awards[i].amount;
    }
    res.allInAdjusted = this.allInEvComputed && this.allInEvPayouts !== null;
    for (let i = 0; i < n; i++) {
      const s = this.seatList[i];
      const net = awarded[i] - s.handCommitted;
      res.net[i] = net;
      const evNet = res.allInAdjusted
        ? this.allInEvPayouts![i] - s.handCommitted
        : net;
      res.evNet[i] = evNet;
      s.stats.netChips += net;
      s.stats.allInEvNetChips += evNet;
    }
    this.inProgress = false;
    this.curActor = -1;
    this.lastRes = res;
    for (const l of this.listeners.slice()) {
      l.onHandEnd?.(this, res);
    }
  }

  private nextActiveFromStart(from: number): number {
    const n = this.seatList.length;
    for (let step = 1; step <= n; step++) {
      const i = (from + step) % n;
      if (this.activeAtHandStart[i]) {
        return i;
      }
    }
    return -1;
  }

  private findNextCanAct(start: number, inclusive: boolean): number {
    const n = this.seatList.length;
    const off = inclusive ? 0 : 1;
    for (let step = 0; step < n; step++) {
      const i = (start + off + step) % n;
      if (this.seatList[i].canAct()) {
        return i;
      }
    }
    return -1;
  }
}
