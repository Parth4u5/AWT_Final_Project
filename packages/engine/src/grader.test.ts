import { describe, expect, it } from "vitest";

import { grade, type TestAssertion } from "./grader";
import { run } from "./interpreter";

describe("grader", () => {
  const program = run("let x = 5; console.log(x);");

  it("grades output-equals assertions", () => {
    const tests: TestAssertion[] = [
      { type: "output-equals", expected: [{ t: "number", v: 5 }] },
    ];
    expect(grade(program, tests)).toEqual({
      passed: 1,
      total: 1,
      score: 1,
      results: [true],
    });
  });

  it("grades global-equals and output-contains", () => {
    const tests: TestAssertion[] = [
      { type: "global-equals", name: "x", expected: { t: "number", v: 5 } },
      { type: "output-contains", expected: { t: "number", v: 5 } },
      { type: "global-equals", name: "x", expected: { t: "number", v: 9 } },
    ];
    const result = grade(program, tests);
    expect(result.passed).toBe(2);
    expect(result.total).toBe(3);
    expect(result.results).toEqual([true, true, false]);
  });
});
