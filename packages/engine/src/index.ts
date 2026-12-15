/** Version stamped onto saved sessions/challenges for deep-link compatibility. */
export const ENGINE_VERSION = "2.1.0";

export { toLegacySteps } from "./adapter.js";
export { builtins, callBuiltin } from "./builtins/index.js";
export type { EvalContext } from "./expressions.js";
export { evaluate, evaluateAll } from "./expressions.js";
export type { GradeResult, TestAssertion } from "./grader.js";
export { grade } from "./grader.js";
export type { RunContext, RunOptions } from "./interpreter.js";
export { createContext, interpret, run } from "./interpreter.js";
export type { Ast, ParseResult } from "./parser.js";
export { parse } from "./parser.js";
export { createSandbox, FORBIDDEN_GLOBALS } from "./sandbox.js";
export { ScopeChain } from "./scopes.js";
export { fromEngineValue, toEngineValue } from "./serializer.js";
export type { Completion } from "./statements.js";
export { execute, executeAll } from "./statements.js";
export { Tracer } from "./tracer.js";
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
} from "./types.js";
