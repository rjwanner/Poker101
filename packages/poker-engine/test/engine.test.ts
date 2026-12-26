import { describe, expect, it } from "vitest";
import {
  BotPlayer,
  buildPots,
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
});
