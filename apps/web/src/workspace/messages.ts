import type { ProgramResult } from "@jsflow/engine";

export type WorkerRequest =
  { type: "run"; source: string; breakpoints: number[] } | { type: "dispose" };

export type WorkerResponse =
  | { type: "result"; result: ProgramResult }
  | { type: "paused"; line: number }
  | { type: "error"; message: string };
