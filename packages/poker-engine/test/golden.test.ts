import { describe, expect, it } from "vitest";
import golden from "./fixtures/golden.json";
import {
  BoardTextureAnalyzer,
  Card,
  EquityCalculator,
  EvMath,
  HandEvaluator,
  HandFeaturesAnalyzer,
  HandSpec,
  PreflopCharts,
  Range,
  type ChartScenario,
} from "../src";

describe("Golden parity vs Java CardGame", () => {
  it("HandEvaluator matches every golden vector", () => {
    for (const row of golden.handEvaluator) {
      const cards = Card.parseList(row.cards);
      const val = HandEvaluator.evaluate(cards);
      expect(val, `value for ${row.cards}`).toBe(row.value);
      expect(HandEvaluator.category(val), `category for ${row.cards}`).toBe(
        row.category
      );
      expect(HandEvaluator.describe(val), `description for ${row.cards}`).toBe(
        row.description
      );
    }
  });

  it("Range parsing and toNotation match every golden vector", () => {
    for (const row of golden.ranges) {
      const r = Range.parse(row.input);
      expect(r.combos(), `combos for ${row.input}`).toBeCloseTo(row.combos, 9);
      expect(r.fraction(), `fraction for ${row.input}`).toBeCloseTo(
        row.fraction,
        9
      );
      expect(r.toNotation(), `notation for ${row.input}`).toBe(row.notation);
    }
    expect(Range.parse("top 20%").combos()).toBeCloseTo(
      Range.parse("top20%").combos(),
      9
    );
  });

  it("PreflopCharts frequencies match every golden vector", () => {
    for (const row of golden.preflopCharts) {
      const chart = PreflopCharts.chart(
        row.players,
        row.pos,
        row.scenario as ChartScenario,
        row.opener
      );
      expect(chart.title).toBe(row.title);
      expect(chart.openSizeBb).toBeCloseTo(row.openSizeBb, 6);
      expect(chart.raiseFreq(), `${row.title} raise`).toBeCloseTo(
        row.raiseFreq,
        9
      );
      expect(chart.callFreq(), `${row.title} call`).toBeCloseTo(
        row.callFreq,
        9
      );
      expect(chart.foldFreq(), `${row.title} fold`).toBeCloseTo(
        row.foldFreq,
        9
      );
    }
  });

  it("BoardTexture matches every golden vector", () => {
    for (const row of golden.boardTextures) {
      const bm = row.board ? Card.maskOf(Card.parseList(row.board)) : { lo: 0, hi: 0 };
      const bt = BoardTextureAnalyzer.analyze(bm.lo, bm.hi);
      expect(bt.cards).toBe(row.cards);
      expect(bt.paired).toBe(row.paired);
      expect(bt.tripsOnBoard).toBe(row.tripsOnBoard);
      expect(bt.maxSuit).toBe(row.maxSuit);
      expect(bt.flushPossible).toBe(row.flushPossible);
      expect(bt.flushDrawPossible).toBe(row.flushDrawPossible);
      expect(bt.straightPossible).toBe(row.straightPossible);
      expect(bt.connectedness).toBe(row.connectedness);
      expect(bt.highRank).toBe(row.highRank);
      expect(bt.wetness).toBe(row.wetness);
      expect(bt.label).toBe(row.label);
      expect(bt.suitText).toBe(row.suitText);
      expect(bt.advice).toBe(row.advice);
    }
  });

  it("HandFeatures matches every golden vector", () => {
    for (const row of golden.handFeatures) {
      const hm = Card.maskOf(Card.parseList(row.hole));
      const bm = row.board ? Card.maskOf(Card.parseList(row.board)) : { lo: 0, hi: 0 };
      const f = HandFeaturesAnalyzer.analyze(hm.lo, hm.hi, bm.lo, bm.hi);
      expect(f.value).toBe(row.value);
      expect(f.category).toBe(row.category);
      expect(f.madeHand).toBe(row.madeHand);
      expect(f.flushDraw).toBe(row.flushDraw);
      expect(f.nutFlushDraw).toBe(row.nutFlushDraw);
      expect(f.oesd).toBe(row.oesd);
      expect(f.gutshot).toBe(row.gutshot);
      expect(f.overcards).toBe(row.overcards);
      expect(f.outs).toBe(row.outs);
      expect(f.drawText).toBe(row.drawText);
    }
  });

  it("Exact EquityCalculator matches every golden vector", () => {
    for (const row of golden.exactEquity) {
      const specs = row.players.map((p) => HandSpec.parse(p));
      const bm = row.board ? Card.maskOf(Card.parseList(row.board)) : { lo: 0, hi: 0 };
      const dm = row.dead ? Card.maskOf(Card.parseList(row.dead)) : { lo: 0, hi: 0 };
      const r = EquityCalculator.calculate(
        specs,
        bm.lo,
        bm.hi,
        dm.lo,
        dm.hi,
        1000
      );
      expect(r.exact).toBe(row.exact);
      expect(r.samples).toBe(row.samples);
      for (let p = 0; p < row.players.length; p++) {
        expect(r.equityOf(p)).toBeCloseTo(row.equity[p], 10);
        expect(r.winOf(p)).toBeCloseTo(row.win[p], 10);
        expect(r.tieOf(p)).toBeCloseTo(row.tie[p], 10);
      }
    }
  });

  it("EvMath matches every golden vector", () => {
    const ev = golden.evMath;
    expect(EvMath.requiredEquity(50, 150)).toBeCloseTo(ev.requiredEquity_50_150, 12);
    expect(EvMath.requiredEquity(0, 100)).toBeCloseTo(ev.requiredEquity_0_100, 12);
    expect(EvMath.mdf(100, 50)).toBeCloseTo(ev.mdf_100_50, 12);
    expect(EvMath.mdf(100, 100)).toBeCloseTo(ev.mdf_100_100, 12);
    expect(EvMath.alpha(100, 50)).toBeCloseTo(ev.alpha_100_50, 12);
    expect(EvMath.bluffShare(100, 100)).toBeCloseTo(ev.bluffShare_100_100, 12);
    expect(EvMath.bluffShare(100, 50)).toBeCloseTo(ev.bluffShare_100_50, 12);
    expect(EvMath.valuePerBluff(100, 75)).toBeCloseTo(ev.valuePerBluff_100_75, 12);
    expect(EvMath.evCall(0.35, 150, 50)).toBeCloseTo(ev.evCall_035_150_50, 12);
    expect(EvMath.evBet(0.4, 0.25, 10, 7.5, 7.5)).toBeCloseTo(ev.evBet_04_025_10_75_75, 12);
    expect(EvMath.breakEvenFoldEquity(0.2, 10, 7.5, 7.5)).toBeCloseTo(ev.breakEvenFoldEquity_02_10_75_75, 12);
    expect(EvMath.spr(97, 6)).toBeCloseTo(ev.spr_97_6, 12);
    expect(EvMath.geometricFraction(97, 6, 3)).toBeCloseTo(ev.geometricFraction_97_6_3, 12);
    expect(EvMath.ruleOf2And4(9, 2)).toBeCloseTo(ev.ruleOf2And4_9_2, 12);
    expect(EvMath.hitProbability(9, 47, 2)).toBeCloseTo(ev.hitProbability_9_47_2, 12);
  });
});
