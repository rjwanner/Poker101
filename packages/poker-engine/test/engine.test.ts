import { describe, expect, it } from "vitest";
import {
  BotPlayer,
  buildPots,
  Card,
  createDefaultSettings,
  createRng,
  startingStackChips,
  Table,
} from "../src";

describe("Betting engine rules & chip conservation", () => {
  it("enforces heads-up blind and acting order", () => {
    const hu = createDefaultSettings({ numPlayers: 2 });
    const t = new Table(hu, createRng(7));
    expect(t.startHand()).toBe(true);
    expect(t.sbSeat()).toBe(t.buttonSeat());
    expect(t.actingSeat()).toBe(t.buttonSeat());
    t.applyAction("CALL", 0);
    t.applyAction("CHECK", 0);
    expect(t.street()).toBe("FLOP");
    expect(t.actingSeat()).toBe(t.bbSeat());
  });

  it("does NOT reopen betting after a short all-in", () => {
    const s3 = createDefaultSettings({ numPlayers: 3, autoRebuy: false });
    const t3 = new Table(s3, createRng(11));
    t3.startHand();
    const p1 = t3.actingSeat();
    const p2 = (p1 + 1) % 3;
    const p3 = (p1 + 2) % 3;
    t3.seat(p1).stack = 10_000 - t3.seat(p1).handCommitted;
    t3.seat(p2).stack = 10_000 - t3.seat(p2).handCommitted;
    t3.seat(p3).stack = 1_300 - t3.seat(p3).handCommitted;

    t3.applyAction("RAISE", 1000);
    t3.applyAction("CALL", 0);
    t3.applyAction("RAISE", 1300);

    const la = t3.legalActions()!;
    expect(t3.actingSeat()).toBe(p1);
    expect(la.canRaise).toBe(false);
    expect(la.canCall).toBe(true);
    expect(la.callAmount).toBe(300);
  });

  it("builds multiway main pot, side pot, and uncalled excess", () => {
    const pots = buildPots([500, 1000, 1500, 300], [true, true, true, false]);
    expect(pots.length).toBe(3);
    expect(pots[0].amount).toBe(1800);
    expect(pots[0].eligible.length).toBe(3);
    expect(pots[1].amount).toBe(1000);
    expect(pots[1].eligible.length).toBe(2);
    expect(pots[2].amount).toBe(500);
    expect(pots[2].eligible.length).toBe(1);
  });

  it("conserves chips across 500 simulated hands for 2, 6, and 9 players", () => {
    for (const n of [2, 6, 9]) {
      const gs = createDefaultSettings({ numPlayers: n });
      const tbl = new Table(gs, createRng(100 + n));
      for (let h = 0; h < 500; h++) {
        expect(tbl.startHand()).toBe(true);
        while (tbl.isHandInProgress()) {
          const d = BotPlayer.choose(tbl, tbl.actingSeat());
          tbl.applyAction(d.type, d.raiseTo);
        }
        let totalStacks = 0;
        let totalBuyIns = 0;
        for (const s of tbl.seats()) {
          totalStacks += s.stack;
          totalBuyIns += s.stats.buyIns;
        }
        expect(totalStacks).toBe(totalBuyIns);
      }
    }
  });

  it("resets all seat stacks to starting stack before each hand when resetStacksEachHand is enabled", () => {
    const gs = createDefaultSettings({
      numPlayers: 6,
      startingStackBb: 100,
      resetStacksEachHand: true,
    });
    const target = startingStackChips(gs);
    const tbl = new Table(gs, createRng(42));
    let sawChangedStack = false;

    for (let h = 0; h < 20; h++) {
      expect(tbl.startHand()).toBe(true);
      for (const s of tbl.seats()) {
        expect(s.stack + s.handCommitted).toBe(target);
      }
      while (tbl.isHandInProgress()) {
        const d = BotPlayer.choose(tbl, tbl.actingSeat());
        tbl.applyAction(d.type, d.raiseTo);
      }
      let totalStacks = 0;
      let totalBuyIns = 0;
      for (const s of tbl.seats()) {
        if (s.stack !== target) {
          sawChangedStack = true;
        }
        totalStacks += s.stack;
        totalBuyIns += s.stats.buyIns;
      }
      expect(totalStacks).toBe(totalBuyIns);
    }

    expect(sawChangedStack).toBe(true);
  });

  it("handles short all-in BB (< BIG_BLIND) without illegal action or uncalled award", () => {
    // HU: SB=10000, BB=40 -> SB posts 50, BB all-in 40 -> hand runs straight to showdown
    const hu = createDefaultSettings({ numPlayers: 2, autoRebuy: false });
    const t = new Table(hu, createRng(7));
    t.seat(0).stack = 10_000;
    t.seat(1).stack = 40;
    expect(t.startHand()).toBe(true);
    expect(t.isHandInProgress()).toBe(false);
    expect(t.seat(0).stack + t.seat(1).stack).toBe(10_040);

    // HU: SB=10000, BB=70 -> SB only needs to call 20 (to 70), not 50 (to 100)
    const t2 = new Table(hu, createRng(8));
    t2.seat(0).stack = 10_000;
    t2.seat(1).stack = 70;
    expect(t2.startHand()).toBe(true);
    expect(t2.isHandInProgress()).toBe(true);
    const la = t2.legalActions()!;
    expect(la.callAmount).toBe(20);
    expect(la.canRaise).toBe(false);
  });

  it("reopens betting on cumulative short all-ins >= 1 full raise (TDA Rule 47)", () => {
    const gs = createDefaultSettings({ numPlayers: 4, autoRebuy: false });
    const t = new Table(gs, createRng(13));
    t.startHand();
    // Fold around preflop and advance to flop manually with controlled stacks
    const sb = t.sbSeat();
    const bb = t.bbSeat();
    while (t.street() === "PREFLOP" && t.isHandInProgress()) {
      const la = t.legalActions()!;
      t.applyAction(la.canCheck ? "CHECK" : "CALL", 0);
    }
    expect(t.street()).toBe("FLOP");
    const s0 = t.actingSeat();
    const s1 = (s0 + 1) % 4;
    const s2 = (s0 + 2) % 4;
    const s3 = (s0 + 3) % 4;
    t.seat(s0).stack = 5000;
    t.seat(s1).stack = 800; // +300 short shove
    t.seat(s2).stack = 1100; // +300 short shove (cumulative +600 >= 500)
    t.seat(s3).stack = 5000;

    t.applyAction("BET", 500); // s0 bets 500
    t.applyAction("RAISE", 800); // s1 shoves 800
    t.applyAction("RAISE", 1100); // s2 shoves 1100
    t.applyAction("CALL", 0); // s3 calls 1100

    expect(t.actingSeat()).toBe(s0);
    expect(t.legalActions()!.canRaise).toBe(true);
    void sb;
    void bb;
  });

  it("does NOT reopen betting after a < 1 BB postflop opening all-in", () => {
    const gs = createDefaultSettings({ numPlayers: 3, autoRebuy: false });
    const t = new Table(gs, createRng(17));
    t.startHand();
    while (t.street() === "PREFLOP" && t.isHandInProgress()) {
      const la = t.legalActions()!;
      t.applyAction(la.canCheck ? "CHECK" : "CALL", 0);
    }
    const s0 = t.actingSeat();
    const s1 = (s0 + 1) % 3;
    const s2 = (s0 + 2) % 3;
    t.seat(s0).stack = 5000;
    t.seat(s1).stack = 40; // < BIG_BLIND (100)
    t.seat(s2).stack = 5000;

    t.applyAction("CHECK", 0); // s0 checks
    t.applyAction("BET", 40); // s1 shoves 40 (< 1 BB)
    t.applyAction("CALL", 0); // s2 calls 40

    expect(t.actingSeat()).toBe(s0);
    expect(t.legalActions()!.canRaise).toBe(false);
    expect(t.legalActions()!.callAmount).toBe(40);
  });

  it("guards startHand() mid-hand and sanitizes NaN raiseTo", () => {
    const gs = createDefaultSettings({ numPlayers: 3, autoRebuy: false });
    const t = new Table(gs, createRng(19));
    expect(t.startHand()).toBe(true);
    const totalBefore = t.seats().reduce((s, x) => s + x.stack + x.handCommitted, 0);
    expect(t.startHand()).toBe(false); // must NOT destroy chips mid-hand
    const totalAfter = t.seats().reduce((s, x) => s + x.stack + x.handCommitted, 0);
    expect(totalAfter).toBe(totalBefore);

    t.applyAction("RAISE", Number.NaN);
    expect(t.seats().every((x) => Number.isFinite(x.stack))).toBe(true);
  });

  it("accounts for exposed main-pot dead cards in 3-way side-pot All-In EV", () => {
    const gs = createDefaultSettings({ numPlayers: 3, autoRebuy: false });
    const t = new Table(gs, createRng(23));
    t.startHand();
    while (t.street() === "PREFLOP") {
      const la = t.legalActions()!;
      t.applyAction(la.canCheck ? "CHECK" : "CALL", 0);
    }
    while (t.street() === "FLOP") {
      t.applyAction("CHECK", 0);
    }
    while (t.street() === "TURN") {
      if (t.actingSeat() === 0) break;
      t.applyAction("CHECK", 0);
    }
    // Check basic all-in EV sanity and zero-sum across all 3 seats when forced on turn
    const s0 = t.actingSeat();
    const s1 = (s0 + 1) % 3;
    const s2 = (s0 + 2) % 3;
    const b0 = Card.parse("2c");
    const b1 = Card.parse("5d");
    const b2 = Card.parse("9h");
    const b3 = Card.parse("Jc");
    const board = (t as unknown as { boardCards: Card[] }).boardCards;
    board[0] = b0;
    board[1] = b1;
    board[2] = b2;
    board[3] = b3;
    t.seat(s0).hole[0] = Card.parse("As");
    t.seat(s0).hole[1] = Card.parse("Ks");
    t.seat(s1).hole[0] = Card.parse("Ah");
    t.seat(s1).hole[1] = Card.parse("Kh");
    t.seat(s2).hole[0] = Card.parse("Qc");
    t.seat(s2).hole[1] = Card.parse("Qd");
    t.seat(s0).stack = 1000;
    t.seat(s1).stack = 5000;
    t.seat(s2).stack = 5000;

    t.applyAction("BET", 1000); // s0 all-in 1000
    t.applyAction("RAISE", 5000); // s1 all-in 5000
    t.applyAction("CALL", 0); // s2 calls 5000

    const res = t.lastResult()!;
    expect(res.allInAdjusted).toBe(true);
    const evSum = res.evNet.reduce((a, b) => a + b, 0);
    expect(evSum).toBeCloseTo(0, 6);
    // Side pot = 8000, s1 has 4 outs out of 42 (NOT 6 out of 44 because s0 holds As Ks dead)
    // Plus main pot = 3000 + preflop 300 = 3300 where s0 and s1 tie for 4 outs -> s1 evPayout ~ 761.9 + 142.9 = 904.8
    const s1EvPayout = res.evNet[s1] + t.seat(s1).handCommitted;
    const expectedSide = (4 / 42) * 8000; // 761.90
    const expectedMain = (4 / 42) * 0.5 * 3300; // 157.14
    expect(s1EvPayout).toBeCloseTo(expectedSide + expectedMain, 1);
  });
});
