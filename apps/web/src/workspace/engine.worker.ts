/// <reference lib="webworker" />

import type { ProgramResult } from "@jsflow/engine";
import { createContext, interpret, parse } from "@jsflow/engine";

import { matchingBreakpoint } from "./breakpoints";
import type { WorkerRequest, WorkerResponse } from "./messages";

const post = (message: WorkerResponse): void => self.postMessage(message);

let iterator: ReturnType<typeof interpret> | null = null;
let breakpoints: number[] = [];
let lastResult: ProgramResult | null = null;

function drainUntilNextBreak(): void {
  if (!iterator) return;
  while (true) {
    const step = iterator.next();
    if (step.done) {
      lastResult = step.value;
      post({ type: "result", result: step.value });
      iterator = null;
      return;
    }
    const event = step.value;
    if (matchingBreakpoint(breakpoints, event.line) !== null) {
      post({ type: "paused", line: event.line });
      return;
    }
  }
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  switch (request.type) {
    case "dispose":
      iterator = null;
      self.close();
      return;
    case "run": {
      try {
        const { ast, errors } = parse(request.source);
        if (errors.length > 0) {
          post({ type: "error", message: errors[0]!.message });
          return;
        }
        breakpoints = request.breakpoints;
        lastResult = null;
        iterator = interpret(ast as never, createContext());
        drainUntilNextBreak();
      } catch (error) {
        post({
          type: "error",
          message: error instanceof Error ? error.message : String(error),
        });
      }
      return;
    }
    case "step":
      drainUntilNextBreak();
      return;
    case "pause":
      return;
    case "seek":
      if (lastResult) {
        post({
          type: "progress",
          events: lastResult.events.slice(0, request.index + 1),
        });
      }
      return;
  }
};
