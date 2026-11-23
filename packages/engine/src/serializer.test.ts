import { describe, expect, it } from "vitest";

import { fromEngineValue, toEngineValue } from "./serializer";

describe("engine value serializer", () => {
  it("round-trips primitives", () => {
    expect(fromEngineValue(toEngineValue(42))).toBe(42);
    expect(fromEngineValue(toEngineValue("hi"))).toBe("hi");
    expect(fromEngineValue(toEngineValue(null))).toBeNull();
    expect(fromEngineValue(toEngineValue(undefined))).toBeUndefined();
  });

  it("renders cycles as ↺ instead of throwing", () => {
    const obj: Record<string, unknown> = {};
    obj.self = obj;

    const value = toEngineValue(obj);
    expect(value).toMatchObject({
      t: "object",
      entries: { self: { t: "string", v: "↺" } },
    });
    expect(() => JSON.stringify(value)).not.toThrow();
  });

  it("serialises arrays and functions with tagged shapes", () => {
    expect(toEngineValue([1, "a"])).toEqual({
      t: "array",
      items: [
        { t: "number", v: 1 },
        { t: "string", v: "a" },
      ],
    });
    expect(
      toEngineValue(function add(a: number, b: number) {
        return a + b;
      }),
    ).toEqual({
      t: "function",
      name: "add",
      arity: 2,
    });
  });
});
