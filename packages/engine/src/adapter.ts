import { fromEngineValue } from "./serializer.js";
import type {
  EngineValue,
  ProgramResult,
  SimulateResult,
  Step,
} from "./types.js";

const plainVariables = (event: {
  scope?: { variables: Record<string, EngineValue> } | undefined;
}): Record<string, unknown> => {
  const variables: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(event.scope?.variables ?? {})) {
    variables[name] = fromEngineValue(value);
  }
  return variables;
};

export const displayValue = (value: EngineValue): string => {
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
    case "promise":
      return `[Promise ${value.state}]`;
    case "array":
    case "object":
    case "date":
      return JSON.stringify(value);
    default:
      return String(value.v);
  }
};

/** Convert the rich event stream into the legacy {steps, logs} UI shape. */
export function toLegacySteps(result: ProgramResult): SimulateResult {
  const steps: Step[] = [];
  const logs: string[] = [];

  for (const event of result.events) {
    const variables = plainVariables(event);
    if (event.type === "declare" || event.type === "assign") {
      steps.push({ line: event.line, action: event.action, variables });
      const name = event.variable ?? "";
      logs.push(
        `Line ${event.line}: ${name} = ${displayValue(event.value ?? { t: "undefined" })}`,
      );
    } else if (event.type === "log") {
      steps.push({ line: event.line, action: "Console output", variables });
      logs.push(
        `Line ${event.line}: console.log -> ${displayValue(event.value ?? { t: "undefined" })}`,
      );
    }
  }

  return { steps, logs };
}
