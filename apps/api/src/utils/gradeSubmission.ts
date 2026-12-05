import type { GradeResult, TestAssertion } from "@jsflow/engine";
import { grade, run, toEngineValue } from "@jsflow/engine";
import type { ChallengeTest } from "@jsflow/shared";

/**
 * Challenge tests are stored as plain JSON values (`expected: unknown`), while
 * the engine grader compares tagged `EngineValue`s. Bridge each stored
 * expectation through `toEngineValue` so authored JSON like `[5, 0]` or
 * `"hello"` compares equal to the interpreter's output values.
 */
export function toTestAssertions(
  tests: readonly ChallengeTest[],
): TestAssertion[] {
  return tests.map((test): TestAssertion => {
    switch (test.type) {
      case "output-equals": {
        const expected = Array.isArray(test.expected)
          ? test.expected
          : [test.expected];
        return {
          type: "output-equals",
          expected: expected.map((value) => toEngineValue(value)),
        };
      }
      case "output-contains":
        return {
          type: "output-contains",
          expected: toEngineValue(test.expected),
        };
      case "global-equals":
        return {
          type: "global-equals",
          name: test.name ?? "",
          expected: toEngineValue(test.expected),
        };
    }
  });
}

export interface GradedSubmission {
  grade: GradeResult;
  error?: string;
}

/**
 * Run a submission in the sandboxed engine (step budget + timeout) and grade
 * it. Engine errors become a zero-score grade with an `error` message — this
 * function never throws for bad user code.
 */
export function gradeSubmission(
  code: string,
  tests: readonly ChallengeTest[],
): GradedSubmission {
  const result = run(code, { maxSteps: 100_000, timeoutMs: 5_000 });
  if (result.error) {
    // A program that threw (or hit the execution limit) never passes, even
    // if output produced before the error happens to match an expectation.
    return {
      grade: {
        passed: 0,
        total: tests.length,
        score: 0,
        results: tests.map(() => false),
      },
      error: result.error.message,
    };
  }
  return { grade: grade(result, toTestAssertions(tests)) };
}
