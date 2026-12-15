import {
  createContext,
  type RunContext,
  type RunOptions,
} from "./interpreter.js";

/** Host globals the interpreter deliberately never exposes. */
export const FORBIDDEN_GLOBALS = [
  "window",
  "document",
  "fetch",
  "eval",
  "Function",
  "require",
  "process",
  "globalThis",
] as const;

/**
 * A fresh, isolated execution context. The global object is the builtin
 * whitelist only — none of the forbidden host globals are installed, so reads
 * of them throw ReferenceError from the scope chain.
 */
export function createSandbox(options: RunOptions = {}): RunContext {
  return createContext(options);
}
