import { describe, expect, it } from "vitest";

import { run } from "../interpreter";

describe("builtins", () => {
  it("captures console output", () => {
    const result = run("console.log(42);");
    expect(result.output).toEqual([{ t: "number", v: 42 }]);
  });

  it("captures every argument of a multi-arg console call", () => {
    const result = run("console.log(1, 'two', true);");
    expect(result.output).toEqual([
      { t: "number", v: 1 },
      { t: "string", v: "two" },
      { t: "boolean", v: true },
    ]);
    const logEvents = result.events.filter((e) => e.type === "log");
    expect(logEvents).toHaveLength(3);
  });

  it("exposes error name and message properties", () => {
    const result = run(`
      let msg = "";
      try { throw new Error("boom"); } catch (e) { msg = e.message; }
    `);
    expect(result.error).toBeUndefined();
    expect(result.globals["msg"]).toEqual({ t: "string", v: "boom" });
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

  it("mutates arrays with push and pop", () => {
    const result = run(`
      const nums = [1, 2];
      let pushedLength = nums.push(3);
      let popped = nums.pop();
    `);
    expect(result.error).toBeUndefined();
    expect(result.globals["pushedLength"]).toEqual({ t: "number", v: 3 });
    expect(result.globals["popped"]).toEqual({ t: "number", v: 3 });
    expect(result.globals["nums"]).toEqual({
      t: "array",
      items: [
        { t: "number", v: 1 },
        { t: "number", v: 2 },
      ],
    });
  });

  it("bounds exponential string growth with the execution limit", () => {
    const result = run(`
      let s = "a";
      for (let i = 0; i < 40; i = i + 1) { s = s + s; }
      console.log(s.length);
    `);
    expect(result.error?.name).toBe("ExecutionLimitError");
  });

  it("finds substrings with string indexOf", () => {
    const result = run(`
      let at = "hello".indexOf("e");
      let missing = "hello".indexOf("z");
    `);
    expect(result.globals["at"]).toEqual({ t: "number", v: 1 });
    expect(result.globals["missing"]).toEqual({ t: "number", v: -1 });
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
