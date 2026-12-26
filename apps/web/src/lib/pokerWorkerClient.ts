"use client";

import {
  createWorkerHandler,
  type Advice,
  type DecisionSnapshot,
  type EquityResultData,
  type WorkerRequest,
  type WorkerResponse,
} from "@holdem/poker-engine";

interface PendingJob {
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
  onProgress?: (partial: EquityResultData, done: number, total: number) => void;
}

let workerInstance: Worker | null = null;
let workerFailed = false;
let fallbackDispatch: ((req: WorkerRequest) => void) | null = null;
let nextToken = 1;
const pending = new Map<number, PendingJob>();

function handleResponse(msg: WorkerResponse): void {
  const job = pending.get(msg.token);
  if (!job) return;
  if (msg.type === "EQUITY_PROGRESS") {
    job.onProgress?.(msg.result, msg.done, msg.total);
    return;
  }
  pending.delete(msg.token);
  if (msg.type === "EQUITY_DONE") {
    job.resolve(msg.result);
  } else if (msg.type === "DECISION_DONE") {
    job.resolve(msg.advice);
  } else if (msg.type === "ERROR") {
    job.reject(new Error(msg.message));
  }
}

function getBackend(): { post: (req: WorkerRequest) => void } {
  if (!workerFailed && typeof window !== "undefined" && typeof Worker !== "undefined") {
    if (!workerInstance) {
      try {
        workerInstance = new Worker(
          new URL("../workers/poker.worker.ts", import.meta.url),
          { type: "module" }
        );
        workerInstance.onmessage = (event: MessageEvent<WorkerResponse>) => {
          handleResponse(event.data);
        };
        const resetFailedWorker = (message: string) => {
          try {
            workerInstance?.terminate();
          } catch {
            // Ignore termination error
          }
          workerInstance = null;
          workerFailed = true;
          for (const [, job] of pending) {
            job.reject(new Error(message));
          }
          pending.clear();
        };
        workerInstance.onerror = (err) => {
          resetFailedWorker(err.message || "Worker execution error");
        };
        workerInstance.onmessageerror = () => {
          resetFailedWorker("Worker message deserialization error");
        };
      } catch {
        workerInstance = null;
        workerFailed = true;
      }
    }
    if (workerInstance) {
      return { post: (req) => workerInstance!.postMessage(req) };
    }
  }

  if (!fallbackDispatch) {
    fallbackDispatch = createWorkerHandler((msg) => {
      queueMicrotask(() => handleResponse(msg));
    });
  }
  return {
    post: (req) => {
      setTimeout(() => fallbackDispatch!(req), 0);
    },
  };
}

export interface RunEquityParams {
  players: string[];
  board: string;
  dead?: string;
  iterations: number;
  seed?: number;
  progressInterval?: number;
}

export function runEquityWorker(
  params: RunEquityParams,
  onProgress?: (partial: EquityResultData, done: number, total: number) => void
): { promise: Promise<EquityResultData>; cancel: () => void } {
  const token = nextToken++;
  const backend = getBackend();

  const promise = new Promise<EquityResultData>((resolve, reject) => {
    pending.set(token, {
      resolve: (v) => resolve(v as EquityResultData),
      reject,
      onProgress,
    });
    backend.post({
      type: "COMPUTE_EQUITY",
      token,
      players: params.players,
      board: params.board,
      dead: params.dead ?? "",
      iterations: params.iterations,
      seed: params.seed,
      progressInterval: params.progressInterval ?? 5000,
    });
  });

  const cancel = () => {
    if (pending.has(token)) {
      pending.delete(token);
      backend.post({ type: "CANCEL", token });
    }
  };

  return { promise, cancel };
}

export function evaluateDecisionWorker(
  snapshot: DecisionSnapshot,
  iterations: number
): { promise: Promise<Advice>; cancel: () => void } {
  const token = nextToken++;
  const backend = getBackend();

  const promise = new Promise<Advice>((resolve, reject) => {
    pending.set(token, {
      resolve: (v) => resolve(v as Advice),
      reject,
    });
    backend.post({
      type: "EVALUATE_DECISION",
      token,
      snapshot,
      iterations,
    });
  });

  const cancel = () => {
    if (pending.has(token)) {
      pending.delete(token);
      backend.post({ type: "CANCEL", token });
    }
  };

  return { promise, cancel };
}
