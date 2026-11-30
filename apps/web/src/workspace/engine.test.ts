import { run } from "@jsflow/engine";
import { describe, expect, it } from "vitest";

import type { WorkerResponse } from "./messages";

describe("engine worker protocol", () => {
  it("produces a serialisable ProgramResult for a loop program", () => {
    const result = run(
      "let sum = 0; for (let i = 0; i < 3; i++) { sum += i; } console.log(sum);",
    );
    const message: WorkerResponse = { type: "result", result };

    expect(result.error).toBeUndefined();
    expect(result.globals["sum"]).toEqual({ t: "number", v: 3 });
    expect(result.output).toEqual([{ t: "number", v: 3 }]);
    expect(JSON.parse(JSON.stringify(message)).type).toBe("result");
  });

  it("reports sandbox errors without throwing across the boundary", () => {
    const result = run("console.log(window);");
    expect(result.error?.name).toBe("ReferenceError");
  });
});
