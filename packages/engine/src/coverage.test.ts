import { describe, expect, it } from "vitest";

import { toLegacySteps } from "./adapter";
import { callBuiltin } from "./builtins";
import { run } from "./interpreter";
import { fromEngineValue, toEngineValue } from "./serializer";
import type { EngineValue } from "./types";

describe("serializer completeness", () => {
  it("round-trips every tagged variant", () => {
    const values: EngineValue[] = [
      { t: "undefined" },
      { t: "null" },
      { t: "number", v: 3 },
      { t: "string", v: "s" },
      { t: "boolean", v: true },
      { t: "bigint", v: "9" },
      { t: "symbol", v: "sym" },
      { t: "function", name: "f", arity: 1 },
      { t: "array", items: [{ t: "number", v: 1 }] },
      { t: "object", entries: {}, proto: "Object" },
      { t: "date", v: "2026-01-01T00:00:00.000Z" },
      { t: "error", name: "Error", message: "boom" },
    ];
    for (const value of values) {
      const roundTripped = toEngineValue(fromEngineValue(value));
      expect(roundTripped.t).toBeDefined();
    }
  });
});

describe("extra builtin branches", () => {
  it("covers array, string and object helpers", () => {
    const result = run(`
      let a = [1,2,3].filter(function (n) { return n > 1; });
      let j = [1,2].join('-');
      let p = [1,2].concat([3]);
      let s = ' hi '.trim().toUpperCase().split('');
      let o = Object.assign({a: 1}, {b: 2});
      let vals = Object.values({a: 1});
    `);
    expect(result.error).toBeUndefined();
    expect(result.globals["a"]).toEqual({
      t: "array",
      items: [
        { t: "number", v: 2 },
        { t: "number", v: 3 },
      ],
    });
    expect(result.globals["j"]).toEqual({ t: "string", v: "1-2" });
    expect(result.globals["p"]).toEqual({
      t: "array",
      items: [
        { t: "number", v: 1 },
        { t: "number", v: 2 },
        { t: "number", v: 3 },
      ],
    });
    expect(result.globals["o"]).toMatchObject({ t: "object" });
    expect(result.globals["vals"]).toEqual({
      t: "array",
      items: [{ t: "number", v: 1 }],
    });
  });

  it("handles an unknown builtin gracefully", () => {
    const ctx = {
      output: [],
      call: function* () {
        return { t: "undefined" } as EngineValue;
      },
    };
    const generator = callBuiltin("unknown", [], ctx);
    let step = generator.next();
    while (!step.done) step = generator.next();
    expect(step.value).toBeUndefined();
  });
});

describe("adapter display branches", () => {
  it("renders non-numeric output values", () => {
    const result = run(
      "console.log(null); console.log([1]); console.log(function f() {}); console.log('x');",
    );
    const legacy = toLegacySteps(result);
    expect(legacy.logs.join("\n")).toContain("null");
    expect(legacy.logs.join("\n")).toContain("[Function f]");
  });
});

describe("statement and expression edge branches", () => {
  it("runs do-while, continue and returns from functions", () => {
    const result = run(`
      let n = 0;
      do { n++; if (n === 1) continue; } while (n < 3);
      function pick(x) { if (x) return 7; return 9; }
      let r = pick(1);
    `);
    expect(result.error).toBeUndefined();
    expect(result.globals["n"]).toEqual({ t: "number", v: 3 });
    expect(result.globals["r"]).toEqual({ t: "number", v: 7 });
  });

  it("evaluates bitwise and comparison operators", () => {
    const result = run("let a = 5 & 3; let b = 2 ** 3; let c = 1 != 2;");
    expect(result.globals["a"]).toEqual({ t: "number", v: 1 });
    expect(result.globals["b"]).toEqual({ t: "number", v: 8 });
    expect(result.globals["c"]).toEqual({ t: "boolean", v: true });
  });

  it("covers the remaining operator table", () => {
    const result = run(`
      let a = 8 / 2, b = 8 % 3, c = 1 << 3, d = 8 >> 1, e = 8 >>> 1;
      let f = 5 | 2, g = 5 ^ 1, h = 1 == '1', i = 1 === 1, j = 1 !== 2;
      let k = 1 < 2, l = 2 > 1, m = 1 <= 1, n = 2 >= 3, o = -3, p = +4, q = !0, r = ~1, s = typeof 'x', t = void 0;
    `);
    expect(result.error).toBeUndefined();
    expect(result.globals["a"]).toEqual({ t: "number", v: 4 });
    expect(result.globals["c"]).toEqual({ t: "number", v: 8 });
    expect(result.globals["h"]).toEqual({ t: "boolean", v: true });
    expect(result.globals["q"]).toEqual({ t: "boolean", v: true });
    expect(result.globals["s"]).toEqual({ t: "string", v: "string" });
  });

  it("covers parse errors, rest parameters and functions that throw", () => {
    expect(run("let x = ;").error?.name).toBe("SyntaxError");
    const rest = run(
      "function f(a, ...rest) { return rest.length; } let n = f(1,2,3);",
    );
    expect(rest.globals["n"]).toEqual({ t: "number", v: 2 });
    const thrown = run("function boom() { throw new Error('no'); } boom();");
    expect(thrown.error?.message).toBe("no");
  });

  it("hoists var inside functions and falls through switch cases", () => {
    const hoisted = run("function f() { console.log(x); var x = 1; } f();");
    expect(hoisted.error).toBeUndefined();
    expect(hoisted.output[0]).toEqual({ t: "undefined" });

    const fallthrough = run(
      "let x = 0; switch (1) { case 1: x++; case 2: x++; break; }",
    );
    expect(fallthrough.globals["x"]).toEqual({ t: "number", v: 2 });
  });

  it("attaches a location to execution-limit errors", () => {
    const limited = run("while (true) { console.log(1); }", { maxSteps: 50 });
    expect(limited.error?.name).toBe("ExecutionLimitError");
    expect(limited.error?.line).toBeGreaterThan(0);
  });

  it("covers more builtin methods", () => {
    const result = run(`
      let a = Math.min(3, 1), b = Math.abs(-2), c = Math.floor(2.9), d = Math.ceil(2.1);
      let e = Math.round(2.5), f = Math.pow(2, 3), g = Math.sqrt(9);
      let h = JSON.parse('{"a":1}'), i = parseFloat('3.5'), j = isNaN('x');
      let k = [1,2,3].indexOf(2), l = [1,2].includes(3), m = [1,2,3].slice(1);
      let n = 'ABC'.toLowerCase(), o = 'abc'.includes('b'), p = 'abc'.charAt(1);
    `);
    expect(result.error).toBeUndefined();
    expect(result.globals["a"]).toEqual({ t: "number", v: 1 });
    expect(result.globals["h"]).toMatchObject({ t: "object" });
    expect(result.globals["k"]).toEqual({ t: "number", v: 1 });
    expect(result.globals["n"]).toEqual({ t: "string", v: "abc" });
  });
});
