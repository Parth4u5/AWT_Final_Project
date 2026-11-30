import { render } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it } from "vitest";

import { AnonymousWall } from "./AnonymousWall";
import { ExecutionLog } from "./ExecutionLog";
import { Toolbar } from "./Toolbar";

const noop = () => undefined;

describe("accessibility", () => {
  it("reports zero serious axe violations on workspace controls", async () => {
    const { container } = render(
      <div>
        <Toolbar
          playing={false}
          speed={1}
          onRun={noop}
          onPause={noop}
          onStep={noop}
          onSpeed={noop}
          onReset={noop}
        />
        <ExecutionLog logs={["Line 1: console.log -> 1"]} />
        <AnonymousWall open={false} onClose={noop} />
      </div>,
    );

    const results = await axe.run(container);
    const serious = results.violations.filter(
      (violation) =>
        violation.impact === "serious" || violation.impact === "critical",
    );
    expect(serious).toEqual([]);
  });
});
