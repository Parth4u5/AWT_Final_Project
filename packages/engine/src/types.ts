/** Legacy instruction types — kept so the Phase 1 web app keeps compiling. */
export interface InstructionBase {
  lineNumber: number;
  raw: string;
  normalized: string;
  expression: string;
}

export interface LogInstruction extends InstructionBase {
  type: "log";
}

export interface AssignInstruction extends InstructionBase {
  type: "assign";
  variable: string;
}

export interface NoopInstruction extends InstructionBase {
  type: "noop";
}

export type Instruction = LogInstruction | AssignInstruction | NoopInstruction;

export interface Step {
  line: number;
  action: string;
  variables: Record<string, unknown>;
}

export interface SimulateResult {
  steps: Step[];
  logs: string[];
}

/** Tagged, explicitly serialisable value — the ONLY boundary representation. */
export type EngineValue =
  | { t: "undefined" }
  | { t: "null" }
  | { t: "number"; v: number }
  | { t: "string"; v: string }
  | { t: "boolean"; v: boolean }
  | { t: "bigint"; v: string }
  | { t: "symbol"; v: string }
  | { t: "function"; name: string; arity: number }
  | { t: "array"; items: EngineValue[] }
  | {
      t: "object";
      entries: Record<string, EngineValue>;
      proto: string;
      /** Accessor function names (registered in the function table) by key. */
      accessors?: Record<string, { get?: string; set?: string }>;
    }
  | {
      t: "promise";
      state: "pending" | "fulfilled" | "rejected";
      value: EngineValue | null;
      reason: string;
    }
  | { t: "date"; v: string }
  | { t: "error"; name: string; message: string };

export type EngineEventType =
  | "assign"
  | "log"
  | "call"
  | "return"
  | "branch"
  | "error"
  | "declare"
  | "expression"
  | "enter"
  | "exit";

export interface EngineEvent {
  seq: number;
  type: EngineEventType;
  line: number;
  column: number;
  action: string;
  value?: EngineValue | undefined;
  variable?: string | undefined;
  name?: string | undefined;
  /** Parameter names for `call` events, in declaration order. */
  params?: string[] | undefined;
  /** Argument values for `call` events, aligned with `params`. */
  args?: EngineValue[] | undefined;
  scope?: ScopeSnapshot | undefined;
  stack?: CallFrame[] | undefined;
}

export interface ScopeSnapshot {
  name: string;
  variables: Record<string, EngineValue>;
  parent?: ScopeSnapshot | undefined;
}

export interface CallFrame {
  name: string;
  line: number;
  scope: ScopeSnapshot;
}

export interface EngineError {
  name: string;
  message: string;
  line?: number | undefined;
  column?: number | undefined;
}

export interface ProgramStats {
  steps: number;
  durationMs: number;
}

export interface ProgramResult {
  events: EngineEvent[];
  output: EngineValue[];
  globals: Record<string, EngineValue>;
  error?: EngineError | undefined;
  stats: ProgramStats;
}
