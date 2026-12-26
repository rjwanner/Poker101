import { describe, expect, it } from "vitest";
import {
  Advisor,
  BotPlayer,
  BotProfile,
  Card,
  Combos,
  createDefaultSettings,
  createRng,
  EvMath,
  PreflopCharts,
  Range,
  RangeTracker,
  SessionTracker,
  Table,
} from "../src";

describe("Bot calibration, preflop chart sanity, Advisor & Session CSV", () => {
  it("matches published 100bb preflop frequency bands", () => {
    const huBtn = PreflopCharts.rfiChart(2, "BTN").raiseFreq();
    const btn6 = PreflopCharts.rfiChart(6, "BTN").raiseFreq();
    const utg6 = PreflopCharts.rfiChart(6, "UTG").raiseFreq();
    const utg9 = PreflopCharts.rfiChart(9, "UTG").raiseFreq();
    const bbVsBtnCall = PreflopCharts.vsOpenChart(6, "BB", "BTN").callFreq();
    const bbVsBtn3b = PreflopCharts.vsOpenChart(6, "BB", "BTN").raiseFreq();

    expect(huBtn).toBeGreaterThanOrEqual(0.78);
    expect(huBtn).toBeLessThanOrEqual(0.88);
    expect(btn6).toBeGreaterThanOrEqual(0.39);
    expect(btn6).toBeLessThanOrEqual(0.48);
    expect(utg6).toBeGreaterThanOrEqual(0.14);
    expect(utg6).toBeLessThanOrEqual(0.19);
    expect(utg9).toBeGreaterThanOrEqual(0.09);
    expect(utg9).toBeLessThanOrEqual(0.14);
    expect(bbVsBtnCall + bbVsBtn3b).toBeGreaterThanOrEqual(0.46);
    expect(bbVsBtnCall + bbVsBtn3b).toBeLessThanOrEqual(0.58);
  });

  it("calibrates all 6 bot profiles across 2,000 6-max hands", () => {
    const gs = createDefaultSettings({
      numPlayers: 6,
      profiles: ["GTO", "TAG", "LAG", "NIT", "STATION", "MANIAC", "GTO", "TAG", "LAG"],
    });
    const t = new Table(gs, createRng(2026));
    t.seat(0).human = false;
    t.seat(0).profile = BotProfile.GTO;
    t.seat(0).name = "GTO 0";

    const t0 = performance.now();
    for (let h = 0; h < 2000; h++) {
      t.startHand();
      while (t.isHandInProgress()) {
        const d = BotPlayer.choose(t, t.actingSeat());
        t.applyAction(d.type, d.raiseTo);
      }
    }
    const dt = (performance.now() - t0) / 1000;
    console.log(`Simulated 2,000 6-max hands in ${dt.toFixed(2)} s`);
    for (let i = 0; i < 6; i++) {
      const s = t.seat(i);
      const st = s.stats;
      console.log(
        `  ${s.profile!.id.padEnd(8)}: VPIP ${(st.vpip() * 100).toFixed(1)}% | PFR ${(st.pfr() * 100).toFixed(1)}% | AF ${st.af().toFixed(2)} | FoldBet ${(st.foldToBet() * 100).toFixed(1)}%`
      );
    }

    const gtoVpip = t.seat(0).stats.vpip();
    const tagVpip = t.seat(1).stats.vpip();
    const lagVpip = t.seat(2).stats.vpip();
    const nitVpip = t.seat(3).stats.vpip();
    const stnVpip = t.seat(4).stats.vpip();
    const manVpip = t.seat(5).stats.vpip();

    expect(nitVpip).toBeLessThan(tagVpip);
    expect(tagVpip).toBeLessThan(lagVpip);
    expect(stnVpip).toBeGreaterThan(0.35);
    expect(t.seat(4).stats.pfr()).toBeLessThan(0.14);
    expect(t.seat(4).stats.af()).toBeLessThan(1.2);
    expect(manVpip).toBeGreaterThan(0.42);
    expect(t.seat(5).stats.af()).toBeGreaterThan(3.0);
    expect(nitVpip).toBeLessThan(0.17);
    expect(gtoVpip).toBeGreaterThanOrEqual(0.16);
    expect(gtoVpip).toBeLessThanOrEqual(0.32);
  });

  it("evaluates hero decision, grades best option as BEST, and exports 17-column CSV", () => {
    const gs = createDefaultSettings({ numPlayers: 6 });
    const tbl = new Table(gs, createRng(99));
    const rt = new RangeTracker();
    tbl.addListener(rt);
    tbl.startHand();
    while (tbl.isHandInProgress() && tbl.actingSeat() !== 0) {
      const d = BotPlayer.choose(tbl, tbl.actingSeat());
      tbl.applyAction(d.type, d.raiseTo);
    }
    expect(tbl.isHandInProgress() && tbl.actingSeat() === 0).toBe(true);
    const snap = Advisor.snapshot(tbl, rt, 0);
    // Verify snapshot is 100% JSON-serializable for Web Workers
    const roundTripped = JSON.parse(JSON.stringify(snap));
    const adv = Advisor.evaluate(roundTripped, 2000);
    expect(adv.options.length).toBeGreaterThan(0);
    expect(adv.equity).toBeGreaterThanOrEqual(0);
    expect(adv.equity).toBeLessThanOrEqual(1);

    const rec = Advisor.grade(adv, adv.bestOption.type, adv.bestOption.amountTo);
    expect(rec.grade).toBe("BEST");
    expect(rec.evLossBb).toBe(0);

    const st = new SessionTracker();
    st.recordHand(2.5, 1.2);
    st.recordDecision(rec);
    const csvLines = st.exportCsvString().trim().split("\n");
    expect(csvLines.length).toBe(2);
    expect(csvLines[0].startsWith("Hand,Street,Position,Hole,Board")).toBe(true);
  });

  it("verifies Advisor EV, required equity, MDF, Alpha, and effective stack caps", () => {
    // 1. hitProbability guard when outs >= unseen cards
    expect(EvMath.hitProbability(50, 47, 2)).toBe(1);
    expect(EvMath.hitProbability(9, 0, 1)).toBe(0);

    // 2. Short-stack Hero facing huge overbet shove: uncalled chips excluded from EV/reqEq/MDF
    const gsHu = createDefaultSettings({ numPlayers: 2, startingStackBb: 100 });
    const tbl1 = new Table(gsHu, createRng(11));
    const rt1 = new RangeTracker();
    tbl1.addListener(rt1);
    tbl1.seat(0).stack = 1000; // 10 BB total stack
    tbl1.seat(1).stack = 10500; // 105 BB total stack
    tbl1.startHand();
    // Force both to invest 5 BB each -> pot = 10 BB, Hero left = 5 BB, Villain shoves 100 BB more
    const act0 = tbl1.actingSeat();
    const heroSeat = 0;
    const isPreflop3Bet = act0 === heroSeat;
    if (isPreflop3Bet) {
      // Preflop: Hero opens 5 BB, Villain 3-bets all-in 105 BB (effective 3-bet = 9 BB into 6 BB pot)
      tbl1.applyAction("RAISE", 500);
      tbl1.applyAction("RAISE", 10500);
    } else {
      // Flop: pot = 10 BB, Villain shoves 100 BB (effective bet = 5 BB into 10 BB pot)
      tbl1.applyAction("RAISE", 500);
      tbl1.applyAction("CALL", 0);
      if (tbl1.actingSeat() === heroSeat) {
        tbl1.applyAction("CHECK", 0);
      }
      tbl1.applyAction("BET", 10000);
    }
    const snap1 = Advisor.snapshot(tbl1, rt1, heroSeat);
    const adv1 = Advisor.evaluate(snap1, 1000);
    // Contestable pot = 15 BB, toCall = 5 BB -> reqEq = 5/20 = 25%
    expect(adv1.requiredEquity).toBeCloseTo(0.25, 3);
    if (isPreflop3Bet) {
      // Effective 3-bet risks 9 BB into 6 BB pot -> MDF = 6/15 = 0.40, Alpha = 9/15 = 0.60
      expect(adv1.mdf).toBeCloseTo(6 / 15, 3);
      expect(adv1.alpha).toBeCloseTo(9 / 15, 3);
    } else {
      // Effective flop bet risks 5 BB into 10 BB pot -> MDF = 10/15, Alpha = 5/15
      expect(adv1.mdf).toBeCloseTo(10 / 15, 3);
      expect(adv1.alpha).toBeCloseTo(5 / 15, 3);
    }
    const callOpt = adv1.options.find((o) => o.type === "CALL")!;
    expect(callOpt.evBb).toBeCloseTo(adv1.realizedEquity * 20 - 5, 2);

    // 3. Hero deep-stacked shoving vs 20 BB short stack: riskBb capped at 20 BB
    const tbl2 = new Table(gsHu, createRng(22));
    const rt2 = new RangeTracker();
    tbl2.addListener(rt2);
    tbl2.seat(0).stack = 10000; // 100 BB
    tbl2.seat(1).stack = 2000; // 20 BB
    tbl2.startHand();
    if (tbl2.actingSeat() === 1) {
      tbl2.applyAction("CALL", 0); // SB limps to 1 BB
    }
    const snap2 = Advisor.snapshot(tbl2, rt2, 0);
    const adv2 = Advisor.evaluate(snap2, 1000);
    for (const opt of adv2.options) {
      expect(opt.riskBb).toBeLessThanOrEqual(20.01);
    }

    // 4. Preflop BB facing 2.5 BB open (SB=0.5, BB=1.0, BTN=2.5 -> pot=4.0, toCall=1.5, facedBet=2.5)
    const gs6 = createDefaultSettings({ numPlayers: 6, startingStackBb: 100 });
    const tbl3 = new Table(gs6, createRng(33));
    const rt3 = new RangeTracker();
    tbl3.addListener(rt3);
    tbl3.startHand();
    // Fold around until we reach BTN or Hero BB; find Hero seat & force BTN open if needed
    const bbIdx = tbl3.bbSeat();
    const btnIdx = tbl3.buttonSeat();
    while (tbl3.isHandInProgress() && tbl3.actingSeat() !== btnIdx) {
      tbl3.applyAction("FOLD", 0);
    }
    tbl3.applyAction("RAISE", 250);
    while (tbl3.isHandInProgress() && tbl3.actingSeat() !== bbIdx) {
      tbl3.applyAction("FOLD", 0);
    }
    const snap3 = Advisor.snapshot(tbl3, rt3, bbIdx);
    const adv3 = Advisor.evaluate(snap3, 1000);
    expect(adv3.requiredEquity).toBeCloseTo(1.5 / 5.5, 3);
    expect(adv3.mdf).toBeCloseTo(1.5 / 4.0, 3);
    expect(adv3.alpha).toBeCloseTo(2.5 / 4.0, 3);
  });

  it("recommends raising AA/AKs from UTG, folding 72o, and uses rFactor=1.0 on all-in calls", () => {
    for (const [hand, n, shouldRaise] of [
      ["AsAh", 6, true],
      ["AsKs", 6, true],
      ["7c2d", 6, false],
      ["AsAh", 9, true],
    ] as const) {
      const gs = createDefaultSettings({ numPlayers: n, startingStackBb: 100 });
      const tbl = new Table(gs, createRng(1));
      const rt = new RangeTracker();
      tbl.addListener(rt);
      tbl.startHand();
      const utg = tbl.actingSeat();
      tbl.seat(utg).hole[0] = Card.parse(hand.slice(0, 2));
      tbl.seat(utg).hole[1] = Card.parse(hand.slice(2, 4));
      const adv = Advisor.evaluate(Advisor.snapshot(tbl, rt, utg), 3000);
      if (shouldRaise) {
        expect(adv.bestOption.type).toBe("RAISE");
        expect(adv.bestOption.evBb).toBeGreaterThan(0);
      } else {
        expect(adv.bestOption.type).toBe("FOLD");
      }
    }

    // All-in call must use equity realization = 1.0 (not 0.86 OOP discount)
    const hu = createDefaultSettings({ numPlayers: 2, startingStackBb: 20 });
    const tAll = new Table(hu, createRng(7));
    const rtAll = new RangeTracker();
    tAll.addListener(rtAll);
    tAll.startHand();
    tAll.applyAction("RAISE", 2000); // SB shoves 20 BB
    const bb = tAll.actingSeat();
    tAll.seat(bb).hole[0] = Card.parse("Js");
    tAll.seat(bb).hole[1] = Card.parse("Jd");
    const advAll = Advisor.evaluate(Advisor.snapshot(tAll, rtAll, bb), 2000);
    expect(advAll.rFactor).toBeCloseTo(1.0, 6);
    expect(advAll.realizedEquity).toBeCloseTo(advAll.equity, 6);

    // Custom 50 BB open-raise with AA is evaluated directly (not snapped to 3.5 BB!)
    const gs6 = createDefaultSettings({ numPlayers: 6, startingStackBb: 100 });
    const tblC = new Table(gs6, createRng(1));
    const rtC = new RangeTracker();
    tblC.addListener(rtC);
    tblC.startHand();
    const u = tblC.actingSeat();
    tblC.seat(u).hole[0] = Card.parse("As");
    tblC.seat(u).hole[1] = Card.parse("Ah");
    const advC = Advisor.evaluate(Advisor.snapshot(tblC, rtC, u), 2000);
    const rec50 = Advisor.grade(advC, "RAISE", 5000);
    expect(rec50.chosenLabel).toBe("Raise 50.0 BB");
    expect(rec50.chosenEvBb).toBeLessThan(5.0);
  });

  it("fixes Range.parse percent weights, diagonal ranges, 10-combos, and handStrengthData inversions", () => {
    const r1 = Range.parse("AKs:1%");
    expect(r1.weight(Combos.index(Card.parse("As").id, Card.parse("Ks").id))).toBeCloseTo(0.01, 9);

    const rDiag = Range.parse("87s-54s");
    expect(rDiag.combos()).toBeCloseTo(16, 9);

    const r10 = Range.parse("As10s");
    expect(r10.combos()).toBeCloseTo(1, 9);

    expect(() => Range.parse("foo%")).toThrow();
    expect(() => Range.parse("A5s-A2o")).toThrow();

    const top3 = Range.parse("top3%");
    expect(top3.weight(Combos.index(Card.parse("As").id, Card.parse("Ks").id))).toBeGreaterThan(0.5);
  });
});
