import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { run } from "./interpreter";

const literal = () => fc.integer({ min: -50, max: 50 });
const operator = () => fc.constantFrom("+", "-", "*", "==", "<", ">");

describe("engine oracle", () => {
  it("agrees with node:vm on a fixed-seed expression corpus", () => {
    fc.assert(
      fc.property(literal(), literal(), operator(), (left, right, op) => {
        const expression = `${left} ${op} ${right}`;
        const expected = vm.runInNewContext(`(${expression})`);
        const engine = run(`console.log(${expression});`);
        expect(engine.error).toBeUndefined();
        expect(engine.output[0]).toEqual(
          expected === null
            ? { t: "null" }
            : typeof expected === "boolean"
              ? { t: "boolean", v: expected }
              : { t: "number", v: expected },
        );
      }),
      { numRuns: 100, seed: 42 },
    );
  });

  it("matches hand-authored golden snapshots", () => {
    const golden = JSON.parse(
      readFileSync(join(__dirname, "fixtures/golden.json"), "utf8"),
    ) as Record<string, { output: unknown[] }>;

    for (const [name, expected] of Object.entries(golden)) {
      const source = readFileSync(
        join(__dirname, "fixtures", `${name}.js`),
        "utf8",
      );
      const result = run(source);
      expect(result.error, name).toBeUndefined();
      expect(JSON.parse(JSON.stringify(result.output)), name).toEqual(
        expected.output,
      );
    }
  });
});
