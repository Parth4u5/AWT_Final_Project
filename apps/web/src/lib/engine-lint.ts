import { builtins, parse } from "@jsflow/engine";

export interface EngineDiagnostic {
  line: number;
  column: number;
  message: string;
}

/** Drive CodeMirror's linter from the engine's own parser, not a generic JS linter. */
export function engineDiagnostics(source: string): EngineDiagnostic[] {
  const { errors } = parse(source);
  return errors.map((error) => ({
    line: error.line ?? 1,
    column: error.column ?? 0,
    message: error.message,
  }));
}

export interface EngineCompletion {
  label: string;
  type: "constant" | "function" | "class";
}

/** Only builtins the sandbox can actually run are offered. */
export function engineCompletions(): EngineCompletion[] {
  const labels = Object.keys(builtins);
  return labels.map((label) => ({
    label,
    type:
      label === "console" ||
      label === "Math" ||
      label === "JSON" ||
      label === "Object"
        ? "class"
        : "constant",
  }));
}
