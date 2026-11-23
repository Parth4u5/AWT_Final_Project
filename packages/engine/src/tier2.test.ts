import { describe, expect, it } from "vitest";

import { run } from "./interpreter";

describe("Tier 2 features", () => {
  it("supports switch with break and default", () => {
    const result = run(`
      let x = 0;
      switch (2) {
        case 1: x = 10; break;
        case 2: x = 20; break;
        default: x = 30;
      }
    `);
    expect(result.error).toBeUndefined();
    expect(result.globals["x"]).toEqual({ t: "number", v: 20 });
  });

  it("iterates object keys with for...in", () => {
    const result = run(`
      let keys = '';
      for (const key in {a: 1, b: 2}) { keys += key; }
    `);
    expect(result.error).toBeUndefined();
    expect(result.globals["keys"]).toEqual({ t: "string", v: "ab" });
  });

  it("binds array and object destructuring with defaults", () => {
    const result = run(`
      const [a, b = 5] = [1];
      const {x, y = 7} = {x: 3};
      let sum = a + b + x + y;
    `);
    expect(result.error).toBeUndefined();
    expect(result.globals["sum"]).toEqual({ t: "number", v: 16 });
  });

  it("supports rest patterns in destructuring", () => {
    const result = run(`
      const [first, ...rest] = [1, 2, 3];
      let tail = rest.length;
    `);
    expect(result.error).toBeUndefined();
    expect(result.globals["tail"]).toEqual({ t: "number", v: 2 });
  });
});
