import { createWorkerHandler } from "./handler";
import type { WorkerRequest, WorkerResponse } from "./protocol";

export { createWorkerHandler } from "./handler";
export type { WorkerRequest, WorkerResponse } from "./protocol";

interface WorkerScopeLike {
  postMessage(msg: WorkerResponse): void;
  onmessage: ((event: { data: WorkerRequest }) => void) | null;
}

if (
  typeof globalThis !== "undefined" &&
  !("window" in globalThis) &&
  typeof (globalThis as unknown as Partial<WorkerScopeLike>).postMessage ===
    "function"
) {
  const scope = globalThis as unknown as WorkerScopeLike;
  const dispatch = createWorkerHandler((msg) => scope.postMessage(msg));
  scope.onmessage = (event) => {
    dispatch(event.data);
  };
}
