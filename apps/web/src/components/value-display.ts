import type { EngineValue } from "@jsflow/engine";
import { fromEngineValue } from "@jsflow/engine";

export function displayValue(value: EngineValue): string {
  switch (value.t) {
    case "undefined":
      return "undefined";
    case "null":
      return "null";
    case "string":
      return `"${value.v}"`;
    case "error":
      return value.message;
    case "function":
      return `[Function ${value.name}]`;
    case "array":
    case "object":
      return JSON.stringify(fromEngineValue(value));
    case "promise":
      return `[Promise ${value.state}]`;
    case "date":
      return String(fromEngineValue(value));
    default:
      return String(value.v);
  }
}
