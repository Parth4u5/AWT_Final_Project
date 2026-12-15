import type { EngineValue, ProgramResult } from "./types.js";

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

/**
 * Canonical form for equality: object key order is insignificant (entries are
 * sorted), array order is significant, and `proto` is ignored (JS objects
 * created by literals vs. `new` should grade the same).
 */
const canonical = (value: EngineValue): string => {
  switch (value.t) {
    case "undefined":
      return "undefined";
    case "null":
      return "null";
    case "array":
      return `array[${value.items.map(canonical).join(",")}]`;
    case "object":
      return `object{${Object.keys(value.entries)
        .sort()
        .map(
          (key) => `${JSON.stringify(key)}:${canonical(value.entries[key]!)}`,
        )
        .join(",")}}`;
    default:
      return JSON.stringify(value);
  }
};

const equals = (left: EngineValue, right: EngineValue): boolean =>
  canonical(left) === canonical(right);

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
