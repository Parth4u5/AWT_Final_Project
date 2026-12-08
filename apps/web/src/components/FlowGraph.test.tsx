import type { EngineEvent } from "@jsflow/engine";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@xyflow/react", () => ({
  ReactFlow: ({ nodes }: { nodes: unknown[] }) => (
    <div data-testid="flow">{nodes.length} nodes</div>
  ),
  Background: () => null,
  Controls: () => null,
  Handle: () => null,
  MarkerType: { ArrowClosed: "arrowclosed" },
  Position: { Top: "top", Bottom: "bottom" },
}));

import { buildFlowGraphData, describeFlowEvent, FlowGraph } from "./FlowGraph";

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

interface FlowNodeData {
  label?: unknown;
  tag?: string;
  title?: string;
  tip?: string;
}

const asFlowData = (node: { data: unknown }): FlowNodeData =>
  node.data as FlowNodeData;

describe("describeFlowEvent", () => {
  it("labels calls, returns, output and branches with human tags and tips", () => {
    expect(
      describeFlowEvent({
        seq: 0,
        line: 5,
        column: 0,
        type: "call",
        action: "Call factorial",
        name: "factorial",
      }).tag,
    ).toBe("Call");
    expect(
      describeFlowEvent({
        seq: 1,
        line: 3,
        column: 0,
        type: "return",
        action: "Return from factorial",
        value: { t: "number", v: 120 },
      }).tip,
    ).toMatch(/hands|pops|back to/i);
    expect(
      describeFlowEvent({
        seq: 2,
        line: 5,
        column: 0,
        type: "log",
        action: "Console output",
        value: { t: "number", v: 120 },
      }),
    ).toMatchObject({ tag: "Output", detail: "120" });
    expect(
      describeFlowEvent({
        seq: 3,
        line: 2,
        column: 0,
        type: "branch",
        action: "Branch taken",
      }).tag,
    ).toBe("Branch");
    expect(
      describeFlowEvent({
        seq: 4,
        line: 1,
        column: 0,
        type: "expression",
        action: "Evaluate BinaryExpression",
      }).title,
    ).toBe("Evaluate expression");
  });
});

describe("flow graph data", () => {
  it("indents nested calls and marks done, active and upcoming steps", () => {
    const events: EngineEvent[] = [
      {
        seq: 0,
        line: 5,
        column: 0,
        type: "call",
        action: "Call factorial",
        name: "factorial",
      },
      { seq: 1, line: 2, column: 0, type: "branch", action: "Branch skipped" },
      {
        seq: 2,
        line: 3,
        column: 0,
        type: "call",
        action: "Call factorial",
        name: "factorial",
      },
      {
        seq: 3,
        line: 3,
        column: 0,
        type: "return",
        action: "Return from factorial",
        value: { t: "number", v: 24 },
      },
    ];
    const { nodes, edges } = buildFlowGraphData(events, 1);

    expect(nodes[0]?.position.x).toBe(0);
    expect(nodes[1]?.position.x).toBeGreaterThan(0);
    expect(nodes[2]?.position.x).toBe(nodes[1]?.position.x);
    // A return aligns with the call that opened its frame (staircase closes).
    expect(nodes[3]?.position.x).toBe(nodes[2]?.position.x);
    expect(nodes[0]?.className).toContain("flow-node-done");
    expect(nodes[1]?.className).toContain("ring-2");
    expect(nodes[1]?.className).toContain("flow-node-active");
    expect(nodes[2]?.className).toContain("flow-node-upcoming");
    expect(asFlowData(nodes[1] as { data: unknown }).tag).toBe("Branch");
    expect(asFlowData(nodes[1] as { data: unknown }).tip).toBeTruthy();

    const intoActive = edges.find((edge) => edge.target === "1");
    const intoUpcoming = edges.find((edge) => edge.target === "2");
    expect(intoActive?.animated).toBe(true);
    expect(intoUpcoming?.animated).toBeFalsy();
  });
});

describe("flow graph panel", () => {
  it("shows a tip for the current step and expands to full screen", () => {
    const events = [event(0, 5, "call"), event(1, 2, "branch")];
    render(<FlowGraph events={events} cursor={0} />);

    expect(screen.getByText(/execution flow/i)).toBeDefined();
    expect(screen.getByText(/new call frame/i)).toBeDefined();

    const expand = screen.getByRole("button", { name: /full screen/i });
    fireEvent.click(expand);
    expect(expand).toHaveAttribute("aria-expanded", "true");
  });
});

describe("visualizer views", () => {
  const recursive = [
    event(0, 1, "call"),
    event(1, 1, "call"),
    event(2, 1, "return"),
    event(3, 1, "return"),
  ];
  const num = (v: number) => ({ t: "number", v }) as never;
  const treeVars = {
    root: {
      t: "object",
      proto: "Object",
      entries: {
        value: num(10),
        left: {
          t: "object",
          proto: "Object",
          entries: { value: num(5), left: { t: "null" }, right: { t: "null" } },
        },
        right: { t: "null" },
      },
    } as never,
  };

  it("auto-switches to the call tree view for recursive code", () => {
    render(<FlowGraph events={recursive} cursor={0} />);
    expect(screen.getByRole("tab", { name: /call tree/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    // Program root + 2 calls.
    expect(screen.getByTestId("flow").textContent).toContain("3 nodes");
  });

  it("auto-switches to the data view for a detected tree variable", () => {
    render(
      <FlowGraph events={recursive} cursor={0} scopeVariables={treeVars} />,
    );
    expect(screen.getByRole("tab", { name: /data/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    // 2 values + 3 null leaves.
    expect(screen.getByTestId("flow").textContent).toContain("5 nodes");
  });

  it("explains when no data structure is detected yet", () => {
    render(<FlowGraph events={recursive} cursor={0} />);
    fireEvent.click(screen.getByRole("tab", { name: /data/i }));
    expect(screen.getByText(/no tree, list, or array/i)).toBeDefined();
  });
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
