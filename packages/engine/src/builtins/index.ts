import { fromEngineValue, toEngineValue } from "../serializer.js";
import type { EngineEvent, EngineValue } from "../types.js";

export interface BuiltinContext {
  output: EngineValue[];
  call: (
    callee: EngineValue,
    args: EngineValue[],
    line: number,
    column: number,
    receiver?: EngineValue | undefined,
  ) => Generator<EngineEvent, EngineValue>;
}

const fn = (name: string, arity: number): EngineValue => ({
  t: "function",
  name,
  arity,
});
const objectOf = (entries: Record<string, EngineValue>): EngineValue => ({
  t: "object",
  entries,
  proto: "Object",
});
const host = (value: EngineValue): unknown => fromEngineValue(value);
const tagged = (value: unknown): EngineValue => toEngineValue(value);
const argsOf = (args: EngineValue[]): unknown[] => args.map(host);

/** Frozen singleton whitelist of globals available inside the sandbox. */
export const builtins: Readonly<Record<string, EngineValue>> = Object.freeze({
  console: objectOf({
    log: fn("console.log", 1),
    warn: fn("console.warn", 1),
    error: fn("console.error", 1),
    info: fn("console.info", 1),
  }),
  Math: objectOf({
    max: fn("Math.max", 2),
    min: fn("Math.min", 2),
    abs: fn("Math.abs", 1),
    floor: fn("Math.floor", 1),
    ceil: fn("Math.ceil", 1),
    round: fn("Math.round", 1),
    pow: fn("Math.pow", 2),
    sqrt: fn("Math.sqrt", 1),
    PI: { t: "number", v: Math.PI },
    E: { t: "number", v: Math.E },
  }),
  JSON: objectOf({
    stringify: fn("JSON.stringify", 1),
    parse: fn("JSON.parse", 1),
  }),
  Object: objectOf({
    keys: fn("Object.keys", 1),
    values: fn("Object.values", 1),
    entries: fn("Object.entries", 1),
    assign: fn("Object.assign", 2),
  }),
  Number: fn("Number", 1),
  String: fn("String", 1),
  Boolean: fn("Boolean", 1),
  Date: fn("Date", 0),
  parseInt: fn("parseInt", 2),
  parseFloat: fn("parseFloat", 1),
  isNaN: fn("isNaN", 1),
});

export function* callBuiltin(
  name: string,
  args: EngineValue[],
  ctx: BuiltinContext,
  receiver?: EngineValue | undefined,
): Generator<EngineEvent, EngineValue | undefined> {
  const values = argsOf(args);

  if (name.startsWith("console.")) {
    if (args.length === 0) {
      ctx.output.push({ t: "undefined" });
    } else {
      for (const arg of args) ctx.output.push(arg);
    }
    return undefined;
  }

  switch (name) {
    case "Math.max":
      return tagged(Math.max(...values.map(Number)));
    case "Math.min":
      return tagged(Math.min(...values.map(Number)));
    case "Math.abs":
      return tagged(Math.abs(Number(values[0])));
    case "Math.floor":
      return tagged(Math.floor(Number(values[0])));
    case "Math.ceil":
      return tagged(Math.ceil(Number(values[0])));
    case "Math.round":
      return tagged(Math.round(Number(values[0])));
    case "Math.pow":
      return tagged(Number(values[0]) ** Number(values[1]));
    case "Math.sqrt":
      return tagged(Math.sqrt(Number(values[0])));
    case "JSON.stringify":
      return tagged(JSON.stringify(values[0]));
    case "JSON.parse":
      return tagged(JSON.parse(String(values[0])));
    case "Number":
      return tagged(Number(values[0]));
    case "String":
      return tagged(String(values[0]));
    case "Boolean":
      return tagged(Boolean(values[0]));
    case "parseInt":
      return tagged(
        Number.parseInt(String(values[0]), Number(values[1] ?? 10)),
      );
    case "parseFloat":
      return tagged(Number.parseFloat(String(values[0])));
    case "isNaN":
      return tagged(Number.isNaN(Number(values[0])));
    case "Date":
      return tagged(new Date().toISOString());
    default:
      break;
  }

  if (name.startsWith("Object.")) {
    const source = host(args[0] ?? { t: "undefined" }) as Record<
      string,
      unknown
    >;
    switch (name) {
      case "Object.keys":
        return tagged(Object.keys(source));
      case "Object.values":
        return tagged(Object.values(source));
      case "Object.entries":
        return tagged(Object.entries(source));
      case "Object.assign": {
        const target = { ...source };
        for (const value of values.slice(1)) Object.assign(target, value);
        return tagged(target);
      }
      default:
        break;
    }
  }

  if (receiver?.t === "array") {
    const items = receiver.items.map(host);
    switch (name) {
      case "map": {
        const callback = args[0];
        if (!callback) return undefined;
        const mapped: EngineValue[] = [];
        for (const item of items) {
          mapped.push(yield* ctx.call(callback, [tagged(item)], 0, 0));
        }
        return { t: "array", items: mapped };
      }
      case "filter": {
        const callback = args[0];
        if (!callback) return undefined;
        const kept: EngineValue[] = [];
        for (const item of items) {
          const included = yield* ctx.call(callback, [tagged(item)], 0, 0);
          if (host(included)) kept.push(tagged(item));
        }
        return { t: "array", items: kept };
      }
      case "reduce": {
        const callback = args[0];
        if (!callback) return undefined;
        let accumulator: EngineValue =
          args.length > 1
            ? args[1]!
            : items[0] !== undefined
              ? tagged(items[0])
              : { t: "undefined" };
        const rest = args.length > 1 ? items : items.slice(1);
        for (const item of rest) {
          accumulator = yield* ctx.call(
            callback,
            [accumulator, tagged(item)],
            0,
            0,
          );
        }
        return accumulator;
      }
      case "join":
        return tagged(items.join(String(values[0] ?? ",")));
      case "indexOf":
        return tagged(items.indexOf(values[0]));
      case "includes":
        return tagged(items.includes(values[0]));
      case "slice":
        return tagged(
          items.slice(
            Number(values[0] ?? 0),
            Number(values[1] ?? items.length),
          ),
        );
      case "concat":
        return tagged(items.concat(...values));
      case "push":
        // Mutate the receiver's tagged items — `items` here is a host copy.
        receiver.items.push(...args);
        return tagged(receiver.items.length);
      case "pop": {
        const popped = receiver.items.pop();
        return popped ?? { t: "undefined" };
      }
      default:
        break;
    }
  }

  if (receiver?.t === "string") {
    const text = receiver.v;
    switch (name) {
      case "toUpperCase":
        return tagged(text.toUpperCase());
      case "toLowerCase":
        return tagged(text.toLowerCase());
      case "trim":
        return tagged(text.trim());
      case "split":
        return tagged(text.split(String(values[0] ?? "")));
      case "includes":
        return tagged(text.includes(String(values[0])));
      case "indexOf":
        return tagged(text.indexOf(String(values[0] ?? "")));
      case "slice":
        return tagged(
          text.slice(Number(values[0] ?? 0), Number(values[1] ?? text.length)),
        );
      case "charAt":
        return tagged(text.charAt(Number(values[0] ?? 0)));
      default:
        break;
    }
  }

  return undefined;
}
