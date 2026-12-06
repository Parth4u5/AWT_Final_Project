/** Version stamped onto saved sessions/challenges for deep-link compatibility. */
export const ENGINE_VERSION = "2.1.0";

export { toLegacySteps } from "./adapter";
export { builtins, callBuiltin } from "./builtins";
export type { EvalContext } from "./expressions";
export { evaluate, evaluateAll } from "./expressions";
export type { GradeResult, TestAssertion } from "./grader";
export { grade } from "./grader";
export type { RunContext, RunOptions } from "./interpreter";
export { createContext, interpret, run } from "./interpreter";
export type { Ast, ParseResult } from "./parser";
export { parse } from "./parser";
export { createSandbox, FORBIDDEN_GLOBALS } from "./sandbox";
export { ScopeChain } from "./scopes";
export { fromEngineValue, toEngineValue } from "./serializer";
export type { Completion } from "./statements";
export { execute, executeAll } from "./statements";
export { Tracer } from "./tracer";
export type {
  AssignInstruction,
  CallFrame,
  EngineError,
  EngineEvent,
  EngineEventType,
  EngineValue,
  Instruction,
  LogInstruction,
  NoopInstruction,
  ProgramResult,
  ProgramStats,
  ScopeSnapshot,
  SimulateResult,
  Step,
} from "./types";
