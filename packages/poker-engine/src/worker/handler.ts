import { Card } from "../core/card";
import { createRng } from "../core/rng";
import { EquityCalculator } from "../math/equityCalculator";
import { HandSpec } from "../math/handSpec";
import { Advisor } from "../strategy/advisor";
import type { WorkerRequest, WorkerResponse } from "./protocol";

/**
 * Pure message dispatcher so the worker logic can be executed inside a real
 * browser Web Worker OR unit-tested directly in Node/Vitest with zero globals.
 */
export function createWorkerHandler(post: (msg: WorkerResponse) => void) {
  const cancelledTokens = new Set<number>();

  return function handleMessage(req: WorkerRequest): void {
    try {
      if (!req || typeof req !== "object") {
        post({ type: "ERROR", token: -1, message: "Invalid worker request" });
        return;
      }

      if (req.type === "CANCEL") {
        if (cancelledTokens.size > 256) {
          const oldest = cancelledTokens.values().next().value;
          if (oldest !== undefined) cancelledTokens.delete(oldest);
        }
        cancelledTokens.add(req.token);
        return;
      }

      if (cancelledTokens.delete(req.token)) {
        return;
      }

      if (req.type === "COMPUTE_EQUITY") {
        const specs = req.players.map((p) => HandSpec.parse(p));
        const bm = Card.maskOf(Card.parseList(req.board));
        const dm = Card.maskOf(Card.parseList(req.dead ?? ""));
        const res = EquityCalculator.calculate(
          specs,
          bm.lo,
          bm.hi,
          dm.lo,
          dm.hi,
          req.iterations,
          {
            rng: req.seed !== undefined ? createRng(req.seed) : undefined,
            progressInterval: req.progressInterval ?? 5000,
            shouldCancel: () => cancelledTokens.has(req.token),
            onProgress: (partial, done, total) => {
              if (!cancelledTokens.has(req.token)) {
                post({
                  type: "EQUITY_PROGRESS",
                  token: req.token,
                  result: partial.toData(),
                  done,
                  total,
                });
              }
            },
          }
        );
        if (cancelledTokens.delete(req.token)) {
          return;
        }
        post({
          type: "EQUITY_DONE",
          token: req.token,
          result: res.toData(),
        });
        return;
      }

      if (req.type === "EVALUATE_DECISION") {
        const advice = Advisor.evaluate(req.snapshot, req.iterations);
        if (cancelledTokens.delete(req.token)) {
          return;
        }
        post({
          type: "DECISION_DONE",
          token: req.token,
          advice,
        });
      }
    } catch (err) {
      const tok =
        req && typeof req === "object" && "token" in req && typeof req.token === "number"
          ? req.token
          : -1;
      cancelledTokens.delete(tok);
      post({
        type: "ERROR",
        token: tok,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  };
}
