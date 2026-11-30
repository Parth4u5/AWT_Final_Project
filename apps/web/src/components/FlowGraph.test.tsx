import type { EngineEvent } from "@jsflow/engine";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@xyflow/react", () => ({
  ReactFlow: ({ nodes }: { nodes: unknown[] }) => (
    <div data-testid="flow">{nodes.length} nodes</div>
  ),
  Background: () => null,
  Controls: () => null,
}));

import { FlowGraph } from "./FlowGraph";

const event = (
  seq: number,
  line: number,
  type: EngineEvent["type"],
): EngineEvent => ({
  seq,
  line,
  column: 0,
  type,
  action: "step",
});

describe("flow graph", () => {
  it("derives nodes from the event trace and follows playback", () => {
    const events = [
      event(0, 1, "assign"),
      event(1, 2, "branch"),
      event(2, 3, "log"),
    ];
    const { rerender } = render(<FlowGraph events={events} cursor={0} />);

    expect(screen.getByTestId("flow").textContent).toContain("3 nodes");
    rerender(<FlowGraph events={events} cursor={2} />);
    expect(screen.getByTestId("flow").textContent).toContain("3 nodes");
  });
});
