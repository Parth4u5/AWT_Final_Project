import "@xyflow/react/dist/style.css";

import type { EngineEvent } from "@jsflow/engine";
import {
  Background,
  Controls,
  type Edge,
  type Node,
  ReactFlow,
  type ReactFlowInstance,
} from "@xyflow/react";
import { useCallback, useEffect, useMemo, useRef } from "react";

const NODE_WIDTH = 210;
const NODE_SPACING = 76;

interface FlowGraphProps {
  events: EngineEvent[];
  cursor: number;
}

/** A dynamic trace: nodes are executed events, edges are the path actually taken. */
export function FlowGraph({ events, cursor }: FlowGraphProps) {
  const instanceRef = useRef<ReactFlowInstance | null>(null);

  // Keep the executing node in view at readable zoom; fitting the whole
  // trace shrinks long runs to illegibility (65+ events in a 256px panel).
  const centerOnCursor = useCallback(
    (instance: ReactFlowInstance) => {
      const current =
        events.find((event) => event.seq === cursor) ??
        events[events.length - 1];
      if (!current) return;
      void instance.setCenter(NODE_WIDTH / 2, current.seq * NODE_SPACING + 32, {
        zoom: 1,
        duration: 250,
      });
    },
    [events, cursor],
  );

  useEffect(() => {
    if (instanceRef.current) centerOnCursor(instanceRef.current);
  }, [centerOnCursor]);

  // Topology is derived once per event stream; cursor changes only alter a class.
  const nodes: Node[] = useMemo(
    () =>
      events.map((event) => ({
        id: String(event.seq),
        position: { x: 0, y: event.seq * NODE_SPACING },
        data: { label: `Line ${event.line}: ${event.action}` },
        style: { width: NODE_WIDTH },
        className: event.seq === cursor ? "ring-2 ring-accent" : "",
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [events],
  );

  const edges: Edge[] = useMemo(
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
      className="flow-graph rounded-card h-64 border border-slate-200 dark:border-slate-800"
      aria-label="Execution flow graph"
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        onInit={(instance) => {
          instanceRef.current = instance;
          centerOnCursor(instance);
        }}
      >
        <Background />
        <Controls />
      </ReactFlow>
    </div>
  );
}
