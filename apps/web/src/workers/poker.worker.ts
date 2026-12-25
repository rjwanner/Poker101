import {
  createWorkerHandler,
  type WorkerRequest,
  type WorkerResponse,
} from "@holdem/poker-engine";

const dispatch = createWorkerHandler((msg: WorkerResponse) => {
  self.postMessage(msg);
});

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  dispatch(event.data);
};
