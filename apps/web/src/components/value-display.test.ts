import { describe, expect, it } from "vitest";

import { displayValue } from "./value-display";

describe("displayValue", () => {
  it("renders arrays and objects as plain JSON", () => {
    expect(
      displayValue({
        t: "array",
        items: [
          { t: "number", v: 2 },
          { t: "number", v: 4 },
        ],
      }),
    ).toBe("[2,4]");
    expect(
      displayValue({
        t: "object",
        entries: { a: { t: "number", v: 1 } },
        proto: "Object",
      }),
    ).toBe('{"a":1}');
  });

  it("renders nested tagged values recursively", () => {
    expect(
      displayValue({
        t: "array",
        items: [
          {
            t: "object",
            entries: { x: { t: "string", v: "hi" } },
            proto: "Object",
          },
        ],
      }),
    ).toBe('[{"x":"hi"}]');
  });
});
