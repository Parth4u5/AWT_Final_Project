import type { EngineValue } from "./types.js";

const CYCLE = "↺";

/** Convert a live interpreter value into its tagged, serialisable form. */
export function toEngineValue(
  value: unknown,
  seen: WeakSet<object> = new WeakSet(),
): EngineValue {
  if (value === undefined) return { t: "undefined" };
  if (value === null) return { t: "null" };

  switch (typeof value) {
    case "number":
      return { t: "number", v: value };
    case "string":
      return { t: "string", v: value };
    case "boolean":
      return { t: "boolean", v: value };
    case "bigint":
      return { t: "bigint", v: String(value) };
    case "symbol":
      return { t: "symbol", v: String(value.description ?? "") };
    case "function":
      return {
        t: "function",
        name: value.name || "anonymous",
        arity: value.length,
      };
    default:
      break;
  }

  if (seen.has(value as object)) return { t: "string", v: CYCLE };
  seen.add(value as object);

  if (Array.isArray(value)) {
    return {
      t: "array",
      items: value.map((item) => toEngineValue(item, seen)),
    };
  }
  if (value instanceof Date) {
    return { t: "date", v: value.toISOString() };
  }
  if (value instanceof Error) {
    return { t: "error", name: value.name, message: value.message };
  }

  const entries: Record<string, EngineValue> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    entries[key] = toEngineValue(item, seen);
  }
  return { t: "object", entries, proto: "Object" };
}

/**
 * Deep-clone a tagged value so later mutations cannot rewrite history.
 * Snapshots and call-event arguments must freeze the value at capture
 * time; otherwise a shared array/object shows its final state at every
 * step. Cyclic links (possible via self-referential objects) are
 * preserved as shared references within the clone via memoization.
 */
export function cloneEngineValue(
  value: EngineValue,
  seen: Map<object, EngineValue> = new Map(),
): EngineValue {
  switch (value.t) {
    case "array": {
      const memo = seen.get(value);
      if (memo) return memo;
      const copy: Extract<EngineValue, { t: "array" }> = {
        t: "array",
        items: [],
      };
      seen.set(value, copy);
      copy.items = value.items.map((item) => cloneEngineValue(item, seen));
      return copy;
    }
    case "object": {
      const memo = seen.get(value);
      if (memo) return memo;
      const entries: Record<string, EngineValue> = {};
      const copy: Extract<EngineValue, { t: "object" }> = {
        t: "object",
        entries,
        proto: value.proto,
        ...(value.accessors
          ? {
              accessors: Object.fromEntries(
                Object.entries(value.accessors).map(([key, acc]) => [
                  key,
                  { ...acc },
                ]),
              ),
            }
          : {}),
      };
      seen.set(value, copy);
      for (const [key, item] of Object.entries(value.entries)) {
        entries[key] = cloneEngineValue(item, seen);
      }
      return copy;
    }
    case "promise":
      return {
        t: "promise",
        state: value.state,
        value: value.value ? cloneEngineValue(value.value, seen) : null,
        reason: value.reason,
      };
    default:
      return { ...value };
  }
}

/** Convert a tagged value back into a plain JS value. */
export function fromEngineValue(value: EngineValue): unknown {
  switch (value.t) {
    case "undefined":
      return undefined;
    case "null":
      return null;
    case "number":
    case "string":
    case "boolean":
      return value.v;
    case "bigint":
      return BigInt(value.v);
    case "symbol":
      return Symbol(value.v);
    case "date":
      return new Date(value.v);
    case "error": {
      const error = new Error(value.message);
      error.name = value.name;
      return error;
    }
    case "array":
      return value.items.map((item) => fromEngineValue(item));
    case "function":
      return function () {
        return undefined;
      };
    case "object": {
      const result: Record<string, unknown> = {};
      for (const [key, item] of Object.entries(value.entries)) {
        result[key] = fromEngineValue(item);
      }
      return result;
    }
    case "promise":
      // Never materialize a real host Promise: a rejected one would surface
      // as an unhandled rejection in the host. Expose an inert marker.
      return {
        __jsflowPromise: true,
        state: value.state,
        value: value.value ? fromEngineValue(value.value) : null,
        reason: value.reason,
      };
  }
}
