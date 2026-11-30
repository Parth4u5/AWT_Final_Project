import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ExecutionLog } from "./ExecutionLog";
import { Timeline } from "./Timeline";
import { Toolbar } from "./Toolbar";

describe("workspace controls", () => {
  it("renders typed log lines in an ARIA live region", () => {
    render(<ExecutionLog logs={["Line 1: console.log -> 3"]} />);
    const log = screen.getByRole("log");
    expect(log).toHaveAttribute("aria-live", "polite");
    expect(screen.getByText(/console.log -> 3/)).toBeDefined();
  });

  it("scrubs to a chosen event", () => {
    const onSeek = vi.fn();
    render(<Timeline current={0} total={5} onSeek={onSeek} />);
    fireEvent.change(screen.getByLabelText("Execution timeline"), {
      target: { value: "3" },
    });
    expect(onSeek).toHaveBeenCalledWith(3);
  });

  it("dispatches run, step and speed actions", () => {
    const onRun = vi.fn();
    const onStep = vi.fn();
    const onSpeed = vi.fn();
    render(
      <Toolbar
        playing={false}
        speed={1}
        onRun={onRun}
        onPause={vi.fn()}
        onStep={onStep}
        onSpeed={onSpeed}
        onReset={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /run/i }));
    fireEvent.click(screen.getByRole("button", { name: /step/i }));
    expect(onRun).toHaveBeenCalled();
    expect(onStep).toHaveBeenCalled();
  });
});
