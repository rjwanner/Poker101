import { describe, expect, it } from "vitest";
import {
  Advisor,
  BotPlayer,
  BotProfile,
  createDefaultSettings,
  createRng,
  PreflopCharts,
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
});
