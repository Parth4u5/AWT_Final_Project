import "@xyflow/react/dist/style.css";

import type { EngineEvent } from "@jsflow/engine";
import { Background, Controls, ReactFlow } from "@xyflow/react";
import { useMemo } from "react";

interface FlowGraphProps {
  events: EngineEvent[];
  cursor: number;
}

/** A dynamic trace: nodes are executed events, edges are the path actually taken. */
export function FlowGraph({ events, cursor }: FlowGraphProps) {
  // Topology is derived once per event stream; cursor changes only alter a class.
  const nodes = useMemo(
    () =>
      events.map((event) => ({
        id: String(event.seq),
        position: { x: 0, y: event.seq * 60 },
        data: { label: `Line ${event.line}: ${event.action}` },
        className: event.seq === cursor ? "ring-2 ring-accent" : "",
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [events],
  );

  const edges = useMemo(
    () =>
      events.slice(1).map((event, index) => ({
        id: `e-${index}`,
        source: String(index),
        target: String(event.seq),
      })),
    [events],
  );

  return (
    <div
      className="rounded-card h-64 border border-slate-200 dark:border-slate-800"
      aria-label="Execution flow graph"
    >
      <ReactFlow nodes={nodes} edges={edges} fitView>
        <Background />
        <Controls />
      </ReactFlow>
    </div>
  );
}
