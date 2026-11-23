import { describe, expect, it } from "vitest";

import { run } from "../interpreter";

describe("builtins", () => {
  it("captures console output", () => {
    const result = run("console.log(42);");
    expect(result.output).toEqual([{ t: "number", v: 42 }]);
  });

  it("provides Math, JSON and Object helpers", () => {
    const result = run(`
      let m = Math.max(1, 5);
      let j = JSON.stringify({a: 1});
      let k = Object.keys({a: 1, b: 2});
    `);
    expect(result.globals["m"]).toEqual({ t: "number", v: 5 });
    expect(result.globals["j"]).toEqual({ t: "string", v: '{"a":1}' });
    expect(result.globals["k"]).toEqual({
      t: "array",
      items: [
        { t: "string", v: "a" },
        { t: "string", v: "b" },
      ],
    });
  });

  it("runs array methods with callbacks", () => {
    const result = run(`
      let doubled = [1, 2, 3].map(function (x) { return x * 2; });
      let total = [1, 2, 3].reduce(function (a, b) { return a + b; }, 0);
    `);
    expect(result.error).toBeUndefined();
    expect(result.globals["doubled"]).toEqual({
      t: "array",
      items: [
        { t: "number", v: 2 },
        { t: "number", v: 4 },
        { t: "number", v: 6 },
      ],
    });
    expect(result.globals["total"]).toEqual({ t: "number", v: 6 });
  });

  it("supports string methods and conversions", () => {
    const result = run(`
      let upper = 'hello'.toUpperCase();
      let parsed = parseInt('42', 10);
      let text = String(123);
    `);
    expect(result.globals["upper"]).toEqual({ t: "string", v: "HELLO" });
    expect(result.globals["parsed"]).toEqual({ t: "number", v: 42 });
    expect(result.globals["text"]).toEqual({ t: "string", v: "123" });
  });
});
