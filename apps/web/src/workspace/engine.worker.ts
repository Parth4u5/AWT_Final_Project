/// <reference lib="webworker" />

import { run } from "@jsflow/engine";

import type { WorkerRequest, WorkerResponse } from "./messages";

const post = (message: WorkerResponse): void => {
  self.postMessage(message);
};

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  if (request.type === "dispose") {
    self.close();
    return;
  }

  try {
    const result = run(request.source);
    if (result.error) {
      post({ type: "error", message: result.error.message });
      return;
    }
    post({ type: "result", result });
  } catch (error) {
    post({
      type: "error",
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
