import type { EngineValue, ProgramResult, SimulateResult, Step } from "./types";

const display = (value: EngineValue): string => {
  switch (value.t) {
    case "undefined":
      return "undefined";
    case "null":
      return "null";
    case "string":
      return value.v;
    case "error":
      return value.message;
    case "function":
      return `[Function ${value.name}]`;
    case "array":
    case "object":
      return JSON.stringify(value);
    default:
      return String(value.v);
  }
};

/** Convert the rich event stream into the legacy {steps, logs} UI shape. */
export function toLegacySteps(result: ProgramResult): SimulateResult {
  const steps: Step[] = [];

  for (const event of result.events) {
    if (event.type === "declare" || event.type === "assign") {
      steps.push({
        line: event.line,
        action: event.action,
        variables: event.scope?.variables ?? {},
      });
    } else if (event.type === "log") {
      steps.push({
        line: event.line,
        action: "Console output",
        variables: event.scope?.variables ?? {},
      });
    }
  }

  const callLine =
    result.events.find((event) => event.action.includes("CallExpression"))
      ?.line ?? 1;

  const logs = result.output.map(
    (value) => `Line ${callLine}: console.log -> ${display(value)}`,
  );

  return { steps, logs };
}
