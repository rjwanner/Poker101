import { describe, expect, it } from "vitest";
import {
  Advisor,
  BotPlayer,
  createDefaultSettings,
  createRng,
  createWorkerHandler,
  RangeTracker,
  Table,
  type WorkerResponse,
} from "../src";

describe("Worker protocol handler", () => {
  it("streams EQUITY_PROGRESS for Monte Carlo range equity and finishes with EQUITY_DONE", () => {
    const messages: WorkerResponse[] = [];
    const handle = createWorkerHandler((msg) => messages.push(msg));

    handle({
      type: "COMPUTE_EQUITY",
      token: 7,
      players: ["AsAh", "KK+, AK"],
      board: "",
      iterations: 15_000,
      progressInterval: 5_000,
      seed: 42,
    });

    const progress = messages.filter((m) => m.type === "EQUITY_PROGRESS");
    const done = messages.filter((m) => m.type === "EQUITY_DONE");
    expect(progress.length).toBe(2);
    expect(done.length).toBe(1);
    const last = done[0];
    if (last.type === "EQUITY_DONE") {
      expect(last.token).toBe(7);
      expect(last.result.exact).toBe(false);
      expect(last.result.equity[0]).toBeGreaterThan(0.8);
      expect(last.result.equity[0]).toBeLessThan(0.9);
    }
  });

  it("evaluates a serialized DecisionSnapshot and emits DECISION_DONE", () => {
    const gs = createDefaultSettings({ numPlayers: 6 });
    const tbl = new Table(gs, createRng(99));
    const rt = new RangeTracker();
    tbl.addListener(rt);
    tbl.startHand();
    while (tbl.isHandInProgress() && tbl.actingSeat() !== 0) {
      const d = BotPlayer.choose(tbl, tbl.actingSeat());
      tbl.applyAction(d.type, d.raiseTo);
    }
    const snap = JSON.parse(JSON.stringify(Advisor.snapshot(tbl, rt, 0)));

    const messages: WorkerResponse[] = [];
    const handle = createWorkerHandler((msg) => messages.push(msg));
    handle({
      type: "EVALUATE_DECISION",
      token: 42,
      snapshot: snap,
      iterations: 1500,
    });

    expect(messages.length).toBe(1);
    expect(messages[0].type).toBe("DECISION_DONE");
    if (messages[0].type === "DECISION_DONE") {
      expect(messages[0].token).toBe(42);
      expect(messages[0].advice.options.length).toBeGreaterThan(0);
    }
  });

  it("emits ERROR on malformed input", () => {
    const messages: WorkerResponse[] = [];
    const handle = createWorkerHandler((msg) => messages.push(msg));
    handle({
      type: "COMPUTE_EQUITY",
      token: 99,
      players: ["AsAh", "AsKd"],
      board: "",
      iterations: 1000,
    });
    expect(messages.length).toBe(1);
    expect(messages[0].type).toBe("ERROR");
  });

  it("short-circuits pre-cancelled tokens and handles null request safely", () => {
    const messages: WorkerResponse[] = [];
    const handle = createWorkerHandler((msg) => messages.push(msg));
    handle({ type: "CANCEL", token: 123 });
    handle({
      type: "COMPUTE_EQUITY",
      token: 123,
      players: ["AsAh", "KK+, AK"],
      board: "",
      iterations: 5000,
    });
    expect(messages.length).toBe(0);

    // @ts-expect-error testing runtime malformed payload
    handle(null);
    expect(messages.length).toBe(1);
    expect(messages[0].type).toBe("ERROR");
  });
});
