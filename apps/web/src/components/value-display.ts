import type { EngineValue } from "@jsflow/engine";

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
    case "date":
      return JSON.stringify(value);
    default:
      return String(value.v);
  }
}
