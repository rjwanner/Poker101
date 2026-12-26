import { describe, expect, it } from "vitest";
import {
  Card,
  createRng,
  EquityCalculator,
  EvMath,
  HandSpec,
} from "../src";

describe("EquityCalculator & EvMath (SelfTest port)", () => {
  it("computes classic preflop Monte Carlo equities accurately", () => {
    const rng = createRng(42);
    const aaKk = EquityCalculator.calculate(
      [HandSpec.parse("AsAh"), HandSpec.parse("KcKd")],
      0,
      0,
      0,
      0,
      50_000,
      { rng }
    );
    expect(Math.abs(aaKk.equityOf(0) - 0.8195)).toBeLessThanOrEqual(0.012);

    const akoQq = EquityCalculator.calculate(
      [HandSpec.parse("AsKd"), HandSpec.parse("QcQh")],
      0,
      0,
      0,
      0,
      50_000,
      { rng }
    );
    expect(Math.abs(akoQq.equityOf(0) - 0.43)).toBeLessThanOrEqual(0.015);

    const aks22 = EquityCalculator.calculate(
      [HandSpec.parse("AsKs"), HandSpec.parse("2c2d")],
      0,
      0,
      0,
      0,
      50_000,
      { rng }
    );
    expect(Math.abs(aks22.equityOf(0) - 0.5)).toBeLessThanOrEqual(0.015);
  });

  it("uses exact enumeration on the flop (990 runouts)", () => {
    const flop = Card.maskOf(Card.parseList("9s8s2c"));
    const drawVsOp = EquityCalculator.calculate(
      [HandSpec.parse("AsTs"), HandSpec.parse("KdKh")],
      flop.lo,
      flop.hi,
      0,
      0,
      10_000
    );
    expect(drawVsOp.exact).toBe(true);
    expect(drawVsOp.samples).toBe(990);
    expect(drawVsOp.equityOf(0)).toBeGreaterThan(0.45);
    expect(drawVsOp.equityOf(0)).toBeLessThan(0.56);
  });

  it("handles range vs range with blockers", () => {
    const rng = createRng(123);
    const rr = EquityCalculator.calculate(
      [HandSpec.parse("AA"), HandSpec.parse("KK+, AK")],
      0,
      0,
      0,
      0,
      20_000,
      { rng }
    );
    expect(rr.equityOf(0)).toBeGreaterThan(0.8);
    expect(rr.equityOf(0)).toBeLessThan(0.9);
  });

  it("satisfies core EvMath identities", () => {
    expect(EvMath.mdf(100, 50)).toBeCloseTo(2 / 3, 9);
    expect(EvMath.alpha(100, 50)).toBeCloseTo(1 / 3, 9);
    expect(EvMath.bluffShare(100, 100)).toBeCloseTo(1 / 3, 9);
    expect(EvMath.valuePerBluff(100, 100)).toBeCloseTo(2.0, 9);
    expect(EvMath.bluffShare(100, 50)).toBeCloseTo(0.25, 9);
    expect(EvMath.valuePerBluff(100, 50)).toBeCloseTo(3.0, 9);

    const beFe = EvMath.breakEvenFoldEquity(0.2, 10, 7.5, 7.5);
    expect(EvMath.evBet(beFe, 0.2, 10, 7.5, 7.5)).toBeCloseTo(0.0, 9);

    const pot0 = 6.0;
    const stack = 97.0;
    const f = EvMath.geometricFraction(stack, pot0, 3);
    let p = pot0;
    let invested = 0;
    for (let s = 0; s < 3; s++) {
      const b = p * f;
      invested += b;
      p += 2 * b;
    }
    expect(invested).toBeCloseTo(stack, 6);
  });

  it("rejects overlapping board/dead cards, deck exhaustion, and river rule-of-2-and-4", () => {
    const bm = Card.maskOf(Card.parseList("As9s2c"));
    const dm = Card.maskOf(Card.parseList("As"));
    expect(() =>
      EquityCalculator.calculate(
        [HandSpec.parse("KhKd"), HandSpec.parse("QcQd")],
        bm.lo,
        bm.hi,
        dm.lo,
        dm.hi,
        500
      )
    ).toThrow(/board and dead/i);

    const manyPlayers = Array.from({ length: 24 }, () => HandSpec.parse("random"));
    expect(() =>
      EquityCalculator.calculate(manyPlayers, 0, 0, 0, 0, 500)
    ).toThrow(/not enough cards/i);

    expect(EvMath.ruleOf2And4(9, 0)).toBe(0);
    expect(EvMath.geometricFraction(-5, 10, 2)).toBe(0);
  });
});
