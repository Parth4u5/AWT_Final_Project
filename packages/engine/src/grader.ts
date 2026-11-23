import type { EngineValue, ProgramResult } from "./types";

export type TestAssertion =
  | { type: "output-equals"; expected: EngineValue[] }
  | { type: "output-contains"; expected: EngineValue }
  | { type: "global-equals"; name: string; expected: EngineValue };

export interface GradeResult {
  passed: number;
  total: number;
  score: number;
  results: boolean[];
}

const equals = (left: EngineValue, right: EngineValue): boolean =>
  JSON.stringify(left) === JSON.stringify(right);

/** Grade a finished program against challenge assertions. Pure and server-safe. */
export function grade(
  result: ProgramResult,
  tests: TestAssertion[],
): GradeResult {
  const results = tests.map((test) => {
    switch (test.type) {
      case "output-equals":
        return (
          result.output.length === test.expected.length &&
          result.output.every((value, index) =>
            equals(value, test.expected[index]!),
          )
        );
      case "output-contains":
        return result.output.some((value) => equals(value, test.expected));
      case "global-equals":
        return equals(
          result.globals[test.name] ?? { t: "undefined" },
          test.expected,
        );
    }
  });

  const passed = results.filter(Boolean).length;
  return {
    passed,
    total: results.length,
    score: results.length === 0 ? 0 : passed / results.length,
    results,
  };
}
