import type { EngineEvent, ProgramResult } from "@jsflow/engine";

export type WorkerRequest =
  | { type: "run"; source: string; breakpoints: number[] }
  | { type: "step" }
  | { type: "pause" }
  | { type: "seek"; index: number }
  | { type: "dispose" };

export type WorkerResponse =
  | { type: "result"; result: ProgramResult }
  | { type: "paused"; line: number }
  | { type: "progress"; events: EngineEvent[] }
  | { type: "error"; message: string };
