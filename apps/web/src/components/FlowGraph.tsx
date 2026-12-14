import "@xyflow/react/dist/style.css";

import type { EngineEvent, EngineValue } from "@jsflow/engine";
import {
  Background,
  Controls,
  type Edge,
  Handle,
  MarkerType,
  type Node,
  type NodeProps,
  Position,
  ReactFlow,
  type ReactFlowInstance,
} from "@xyflow/react";
import {
  Check,
  Lightbulb,
  Maximize2,
  Minimize2,
  Play,
  Scan,
  Sparkles,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { cn } from "../lib/cn";
import {
  buildCallTreeData,
  CALL_NODE_WIDTH,
  type CallStepData,
  describeCallTree,
} from "./callTree";
import {
  buildDataGraphData,
  type DataStepData,
  detectStructures,
} from "./structure";
import { displayValue } from "./value-display";

export const FLOW_NODE_WIDTH = 236;
export const FLOW_NODE_SPACING = 104;
const NODE_WIDTH = FLOW_NODE_WIDTH;
const NODE_SPACING = FLOW_NODE_SPACING;
/** Horizontal indent per call nesting level (capped so recursion stays on screen). */
const DEPTH_INDENT = 52;
const MAX_DEPTH_INDENT = 3;

export interface FlowStepDescription {
  tag: string;
  title: string;
  detail?: string | undefined;
  tip: string;
}

export interface FlowStepData {
  label: string;
  tag: string;
  title: string;
  detail?: string | undefined;
  tip: string;
  line: number;
  seq: number;
  state: "done" | "active" | "upcoming";
  [key: string]: unknown;
}

interface FlowGraphProps {
  events: EngineEvent[];
  cursor: number;
  /** Variables from the newest scope snapshot at or before the cursor. */
  scopeVariables?: Record<string, EngineValue> | undefined;
  /** Final program globals, used for the data view before any snapshot. */
  finalGlobals?: Record<string, EngineValue> | undefined;
  /** Extra classes on the root tile (ignored expanded/fullscreen). */
  className?: string;
}

type GraphView = "flow" | "call" | "data";

export type FlowStepNodeType = Node<FlowStepData, "flowStep">;

export interface FlowGraphData {
  nodes: FlowStepNodeType[];
  edges: Edge[];
}

function valueDetail(event: EngineEvent): string | undefined {
  return event.value ? displayValue(event.value) : undefined;
}

/**
 * Plain-language label + learning tip for one trace event. Pure and shared
 * by the live graph and its tests so wording stays in one place.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function describeFlowEvent(event: EngineEvent): FlowStepDescription {
  const detail = valueDetail(event);
  switch (event.type) {
    case "call":
      return {
        tag: "Call",
        title: event.action,
        detail: event.name ? `${event.name}()` : detail,
        tip: "A new call frame is pushed — watch Scope and Call stack gain this function.",
      };
    case "return":
      return {
        tag: "Return",
        title: event.action,
        detail: detail ? `returns ${detail}` : undefined,
        tip: "The frame is popped off the call stack and the value is handed back to the caller.",
      };
    case "log":
      return {
        tag: "Output",
        title: event.action,
        detail,
        tip: "Printed to the output log — new lines appear under the editor as playback reaches them.",
      };
    case "branch":
      return {
        tag: "Branch",
        title: event.action,
        tip: event.action.includes("skipped")
          ? "The condition was false, so this branch is skipped entirely."
          : "The condition was true, so execution follows this branch.",
      };
    case "assign":
      return {
        tag: "Assign",
        title: event.action,
        detail: event.variable
          ? `${event.variable} = ${detail ?? "?"}`
          : detail,
        tip: "The variable is updated in the current scope. Watch its value change in Scope.",
      };
    case "declare":
      return {
        tag: "Declare",
        title: event.action,
        detail: event.variable
          ? `${event.variable} = ${detail ?? "?"}`
          : detail,
        tip: "A new binding is created in the current scope.",
      };
    case "expression": {
      const cleaned = /^Evaluate\s+\w+$/.test(event.action)
        ? "Evaluate expression"
        : event.action;
      return {
        tag: "Evaluate",
        title: cleaned,
        detail:
          detail !== undefined && detail !== "undefined"
            ? detail
            : event.action.replace(/^Evaluate\s+/, ""),
        tip: "This expression is worked out now, before the statement around it completes.",
      };
    }
    case "enter":
      return {
        tag: "Scope",
        title: event.action,
        tip: "A new scope is entered — names declared inside stay local to it.",
      };
    case "exit":
      return {
        tag: "Scope",
        title: event.action,
        tip: "Leaving this scope: its local names are no longer visible.",
      };
    case "error":
      return {
        tag: "Error",
        title: event.action,
        tip: "Execution stops here. Read the message, fix the cause, then run again.",
      };
    default:
      return {
        tag: event.type,
        title: event.action,
        detail,
        tip: "Execution continues to the next step.",
      };
  }
}

const TAG_DOT: Record<string, string> = {
  Call: "bg-cyan-500",
  Return: "bg-emerald-500",
  Output: "bg-amber-500",
  Branch: "bg-teal-500",
  Assign: "bg-sky-500",
  Declare: "bg-sky-500",
  Evaluate: "bg-slate-400",
  Scope: "bg-indigo-400",
  Error: "bg-red-500",
};

/** Rich node card: tag chip, line badge, human title and its value detail. */
function FlowStepNode({ data }: NodeProps) {
  const step = data as FlowStepData;
  const animationDelay = `${Math.min(step.seq * 35, 700)}ms`;
  return (
    <div
      className={[
        "flow-step-card w-[236px] rounded-[10px] border px-3 py-2.5 transition-all duration-300",
        step.state === "active"
          ? "border-accent bg-cyan-50 dark:bg-cyan-950/50"
          : "border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900",
        step.state === "upcoming" ? "border-dashed opacity-50" : "",
        step.state === "done" ? "opacity-90" : "",
      ].join(" ")}
      style={{ animationDelay }}
    >
      <Handle
        type="target"
        position={Position.Top}
        className={
          step.state === "active"
            ? "!border-cyan-600 !bg-cyan-500"
            : "!border-slate-400 !bg-slate-300 dark:!bg-slate-600"
        }
      />
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
          <span
            className={`h-2 w-2 rounded-full ${TAG_DOT[step.tag] ?? "bg-slate-400"}`}
            aria-hidden
          />
          {step.tag}
          {step.state === "done" ? (
            <Check size={12} className="text-emerald-500" aria-hidden />
          ) : step.state === "active" ? (
            <Play size={11} className="text-accent" aria-hidden />
          ) : null}
        </span>
        <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
          Line {step.line}
        </span>
      </div>
      <p className="mt-1 truncate text-[13px] leading-snug font-semibold text-slate-800 dark:text-slate-100">
        {step.title}
      </p>
      {step.detail ? (
        <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
          {step.detail}
        </p>
      ) : null}
      {step.state === "active" ? (
        <p className="mt-1.5 flex gap-1 text-[11px] leading-snug text-cyan-800 dark:text-cyan-300">
          <Lightbulb size={12} className="mt-0.5 shrink-0" aria-hidden />
          <span>{step.tip}</span>
        </p>
      ) : null}
      <Handle
        type="source"
        position={Position.Bottom}
        className={
          step.state === "active"
            ? "!border-cyan-600 !bg-cyan-500"
            : "!border-slate-400 !bg-slate-300 dark:!bg-slate-600"
        }
      />
    </div>
  );
}

/** Compact call-tree node: function name, return detail, stack state. */
function CallStepNode({ data }: NodeProps) {
  const step = data as CallStepData;
  if (step.isRoot) {
    return (
      <div className="flow-step-card w-[198px] rounded-[10px] border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-center dark:border-slate-700 dark:bg-slate-900">
        <p className="text-[13px] font-semibold text-slate-700 dark:text-slate-200">
          Program
        </p>
        <Handle
          type="source"
          position={Position.Bottom}
          className="!border-slate-400 !bg-slate-300 dark:!bg-slate-600"
        />
      </div>
    );
  }
  return (
    <div
      className={[
        "flow-step-card w-[198px] rounded-[10px] border px-3 py-2.5 transition-all duration-300",
        step.state === "active"
          ? "border-accent bg-cyan-50 dark:bg-cyan-950/50"
          : "border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900",
        step.state === "upcoming" ? "border-dashed opacity-50" : "",
      ].join(" ")}
      style={{ animationDelay: `${Math.min(step.depth * 70, 560)}ms` }}
    >
      <Handle
        type="target"
        position={Position.Top}
        className={
          step.state === "active" || step.state === "running"
            ? "!border-cyan-600 !bg-cyan-500"
            : "!border-slate-400 !bg-slate-300 dark:!bg-slate-600"
        }
      />
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
          <span className="h-2 w-2 rounded-full bg-cyan-500" aria-hidden />
          Call
          {step.state === "done" ? (
            <Check size={12} className="text-emerald-500" aria-hidden />
          ) : step.state === "active" ? (
            <Play size={11} className="text-accent" aria-hidden />
          ) : null}
        </span>
        <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
          Line {step.line}
        </span>
      </div>
      <p className="mt-1 truncate text-[13px] leading-snug font-semibold text-slate-800 dark:text-slate-100">
        {step.title}
      </p>
      {step.detail ? (
        <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
          {step.detail}
        </p>
      ) : null}
      {step.returnedDetail ? (
        <p className="truncate font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
          {step.returnedDetail}
        </p>
      ) : null}
      <Handle
        type="source"
        position={Position.Bottom}
        className={
          step.state === "active" || step.state === "running"
            ? "!border-cyan-600 !bg-cyan-500"
            : "!border-slate-400 !bg-slate-300 dark:!bg-slate-600"
        }
      />
    </div>
  );
}

/** Data-structure node: a tree value, a list cell, or an array cell. */
function DataStepNode({ data }: NodeProps) {
  const step = data as DataStepData;
  const horizontalHandles = step.kind === "list";
  const shape =
    step.kind === "tree"
      ? step.isNull
        ? "mx-auto flex h-[52px] w-[64px] items-center justify-center rounded-full border border-dashed border-slate-300 text-[11px] font-medium text-slate-400 dark:border-slate-600 dark:text-slate-500"
        : "mx-auto flex h-[68px] w-[84px] items-center justify-center rounded-full border-2 border-cyan-600 bg-cyan-50 text-[17px] font-bold text-slate-800 dark:bg-cyan-950/50 dark:text-slate-100"
      : step.kind === "list"
        ? step.isNull
          ? "mx-auto flex h-[44px] w-[64px] items-center justify-center rounded-full border border-dashed border-slate-300 text-[11px] font-medium text-slate-400 dark:border-slate-600 dark:text-slate-500"
          : "mx-auto flex h-[60px] w-[96px] items-center justify-center rounded-xl border-2 border-cyan-600 bg-cyan-50 text-[17px] font-bold text-slate-800 dark:bg-cyan-950/50 dark:text-slate-100"
        : "mx-auto flex h-[52px] w-[76px] items-center justify-center rounded-lg border border-cyan-700 bg-cyan-50 font-mono text-[15px] font-semibold text-slate-800 dark:bg-cyan-950/50 dark:text-slate-100";
  return (
    <div className={`flow-step-card ${shape}`}>
      {horizontalHandles ? (
        <>
          <Handle
            type="target"
            position={Position.Left}
            className="!border-cyan-600 !bg-cyan-500"
          />
          <Handle
            type="source"
            position={Position.Right}
            className="!border-cyan-600 !bg-cyan-500"
          />
        </>
      ) : step.kind === "tree" ? (
        <>
          <Handle
            type="target"
            position={Position.Top}
            className="!border-cyan-600 !bg-cyan-500"
          />
          <Handle
            type="source"
            position={Position.Bottom}
            className="!border-cyan-600 !bg-cyan-500"
          />
        </>
      ) : null}
      <span className="max-w-full truncate px-1">{step.title}</span>
    </div>
  );
}

const nodeTypes = {
  flowStep: FlowStepNode,
  callStep: CallStepNode,
  dataStep: DataStepNode,
};

/**
 * Pure derivation of graph nodes/edges from a trace. Shared by the live
 * graph and the exporters so exports always match the screen. Nodes are
 * indented by call nesting (a staircase into recursive calls), already-run
 * steps are marked done, and the edge into the current step animates.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function buildFlowGraphData(
  events: EngineEvent[],
  cursor: number,
): FlowGraphData {
  let depth = 0;
  const nodes: FlowStepNodeType[] = events.map((event) => {
    if (event.type === "return") depth = Math.max(0, depth - 1);
    const indent = Math.min(depth, MAX_DEPTH_INDENT) * DEPTH_INDENT;
    const description = describeFlowEvent(event);
    const state =
      event.seq === cursor
        ? "active"
        : event.seq < cursor
          ? "done"
          : "upcoming";
    if (event.type === "call") depth += 1;
    return {
      id: String(event.seq),
      type: "flowStep",
      position: { x: indent, y: event.seq * NODE_SPACING },
      data: {
        label: `Line ${event.line}: ${event.action}`,
        tag: description.tag,
        title: description.title,
        detail: description.detail,
        tip: description.tip,
        line: event.line,
        seq: event.seq,
        state,
      },
      style: { width: NODE_WIDTH },
      className: [
        event.seq === cursor ? "ring-2 ring-accent flow-node-active" : "",
        state === "done" ? "flow-node-done" : "",
        state === "upcoming" ? "flow-node-upcoming" : "",
      ]
        .filter(Boolean)
        .join(" "),
    };
  });
  const edges: Edge[] = events.slice(1).map((event, index) => {
    const previous = events[index];
    const isIntoActive = event.seq === cursor;
    const isDone = event.seq < cursor;
    return {
      id: `e-${index}`,
      type: "smoothstep",
      pathOptions: { borderRadius: 12, offset: 16 },
      source: String(previous?.seq ?? index),
      target: String(event.seq),
      animated: isIntoActive,
      markerEnd: { type: MarkerType.ArrowClosed },
      className: isIntoActive
        ? "flow-edge-active"
        : isDone
          ? "flow-edge-done"
          : "flow-edge-upcoming",
      style: isIntoActive
        ? { strokeWidth: 2.5 }
        : !isDone
          ? { strokeDasharray: "5 5", opacity: 0.55 }
          : undefined,
    };
  });
  return { nodes, edges };
}

const LEGEND: Array<{ label: string; dot: string }> = [
  { label: "Call", dot: "bg-cyan-500" },
  { label: "Return", dot: "bg-emerald-500" },
  { label: "Output", dot: "bg-amber-500" },
  { label: "Branch", dot: "bg-teal-500" },
  { label: "Assign", dot: "bg-sky-500" },
];

/** A dynamic trace: nodes are executed events, edges are the path actually taken. */
export function FlowGraph({
  events,
  cursor,
  scopeVariables,
  finalGlobals,
  className,
}: FlowGraphProps) {
  const instanceRef = useRef<ReactFlowInstance | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  // Manual tab choice for the current run; a new run re-derives the best
  // view (below) instead of inheriting the previous program's tab.
  const [viewChoice, setViewChoice] = useState<{
    forEvents: EngineEvent[];
    view: GraphView;
  } | null>(null);
  const [selectedVariable, setSelectedVariable] = useState<string | null>(null);
  const dataViewRef = useRef<{ key: string; count: number } | null>(null);

  const { nodes, edges } = useMemo(
    () => buildFlowGraphData(events, cursor),
    [events, cursor],
  );
  const callData = useMemo(
    () => buildCallTreeData(events, cursor),
    [events, cursor],
  );
  const callSummary = useMemo(() => describeCallTree(events), [events]);
  const cursorDetected = useMemo(
    () => detectStructures(scopeVariables ?? {}),
    [scopeVariables],
  );
  const finalDetected = useMemo(
    () => detectStructures(finalGlobals ?? {}),
    [finalGlobals],
  );
  const usingFinal = cursorDetected.length === 0 && finalDetected.length > 0;
  const detectedList =
    cursorDetected.length > 0 ? cursorDetected : finalDetected;
  const effectiveDetected =
    detectedList.find((d) => d.variable === selectedVariable) ??
    detectedList[0];
  const dataData = useMemo(
    () => (effectiveDetected ? buildDataGraphData(effectiveDetected) : null),
    [effectiveDetected],
  );

  // Suit the view to the program on every new run: a detected tree/list
  // data structure wins, then recursion gets the call tree; everything
  // else stays on Flow. A manual tab click overrides for this run only.
  const bestView: GraphView = detectedList.some(
    (d) => d.kind === "tree" || d.kind === "list",
  )
    ? "data"
    : callSummary.hasRecursion
      ? "call"
      : "flow";
  const view: GraphView =
    viewChoice?.forEvents === events ? viewChoice.view : bestView;
  const handleViewChange = useCallback(
    (next: GraphView) => setViewChoice({ forEvents: events, view: next }),
    [events],
  );

  const current = events.find((event) => event.seq === cursor) ?? null;
  const currentTip = current ? describeFlowEvent(current).tip : null;
  const isBig = expanded || isFullscreen;

  const activeCallNode = callData.nodes.find(
    (n) => (n.data as CallStepData).state === "active",
  );
  const callTip =
    callSummary.calls === 0
      ? "No function calls in this trace — straight-line code reads best in Flow view."
      : `${activeCallNode?.data.tip ?? "Every call nests inside its caller."} ${callSummary.calls} call(s), deepest nesting ${callSummary.maxDepth}.`;
  const dataTip = !effectiveDetected
    ? null
    : `${usingFinal ? "Final value (no variable snapshot at this step yet). " : ""}${
        effectiveDetected.kind === "tree"
          ? `Binary tree in ${effectiveDetected.variable}: big circles hold values, L/R edges point to children, dashed circles are empty slots.`
          : effectiveDetected.kind === "list"
            ? `Linked list in ${effectiveDetected.variable}: follow the next arrows from the head.`
            : `Array in ${effectiveDetected.variable}: cells in index order, left to right.`
      }`;
  const tip =
    view === "flow" ? currentTip : view === "call" ? callTip : dataTip;

  const suggestion =
    effectiveDetected && view !== "data"
      ? {
          label: `${effectiveDetected.kind === "tree" ? "Binary tree" : effectiveDetected.kind === "list" ? "Linked list" : "Array"} in ${effectiveDetected.variable} — try Data view`,
          target: "data" as const,
        }
      : view !== "call" && callSummary.hasRecursion
        ? {
            label: "Recursion detected — try Call tree",
            target: "call" as const,
          }
        : view !== "call" && callSummary.calls >= 3
          ? {
              label: `${callSummary.calls} calls — see Call tree`,
              target: "call" as const,
            }
          : null;

  const viewNodes: Node[] =
    view === "flow"
      ? nodes
      : view === "call"
        ? callData.nodes
        : (dataData?.nodes ?? []);
  const viewEdges: Edge[] =
    view === "flow"
      ? edges
      : view === "call"
        ? callData.edges
        : (dataData?.edges ?? []);

  // Keep the executing node in view at readable zoom; fitting the whole
  // trace shrinks long runs to illegibility (65+ events in a 256px panel).
  const centerOnCursor = useCallback(
    (instance: ReactFlowInstance) => {
      const node =
        nodes.find((candidate) => candidate.id === String(cursor)) ??
        nodes[nodes.length - 1];
      if (!node) return;
      void instance.setCenter(
        node.position.x + NODE_WIDTH / 2,
        node.position.y + 40,
        {
          zoom: 1,
          duration: 450,
        },
      );
    },
    [nodes, cursor],
  );

  const centerOnCall = useCallback(
    (instance: ReactFlowInstance) => {
      if (!activeCallNode) {
        // Run finished (or no calls yet): reveal the whole tree.
        void instance.fitView({ padding: 0.2, duration: 450, maxZoom: 1.25 });
        return;
      }
      void instance.setCenter(
        activeCallNode.position.x + CALL_NODE_WIDTH / 2,
        activeCallNode.position.y + 36,
        { zoom: 1, duration: 450 },
      );
    },
    [activeCallNode],
  );

  const centerForView = useCallback(
    (instance: ReactFlowInstance) => {
      if (view === "call") centerOnCall(instance);
      else if (view === "data")
        void instance.fitView({ padding: 0.2, duration: 450, maxZoom: 1.25 });
      else centerOnCursor(instance);
    },
    [view, centerOnCall, centerOnCursor],
  );

  useEffect(() => {
    if (instanceRef.current) centerForView(instanceRef.current);
  }, [centerForView]);

  // Data view: gently fit the whole structure whenever its shape changes
  // (a node inserted during playback), without fighting the user's pan
  // when only values tick along.
  useEffect(() => {
    if (view !== "data" || !dataData || !instanceRef.current) return;
    const key = `${effectiveDetected?.variable ?? ""}`;
    const prev = dataViewRef.current;
    if (prev && prev.key === key && prev.count === dataData.nodes.length)
      return;
    dataViewRef.current = { key, count: dataData.nodes.length };
    if (dataData.nodes.length > 0) {
      void instanceRef.current.fitView({
        padding: 0.2,
        duration: 450,
        maxZoom: 1.25,
      });
    }
  }, [view, dataData, effectiveDetected?.variable]);

  useEffect(() => {
    const onChange = () =>
      setIsFullscreen(document.fullscreenElement === panelRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const fitView = useCallback(() => {
    void instanceRef.current?.fitView({ padding: 0.18, duration: 450 });
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return;
      }
      if (panelRef.current && "requestFullscreen" in panelRef.current) {
        await panelRef.current.requestFullscreen();
        return;
      }
      throw new Error("Fullscreen API unavailable");
    } catch {
      // Environments without the Fullscreen API (embeds, some test runners)
      // still get a viewport-filling expanded panel.
      setExpanded((value) => !value);
    }
  }, []);

  // Re-center after the panel changes size (fullscreen / expand / restore).
  // The browser resizes the fullscreen element asynchronously, so center
  // both immediately and again once the transition has settled.
  useEffect(() => {
    if (!isBig) return;
    const frame = requestAnimationFrame(() => {
      if (instanceRef.current) centerForView(instanceRef.current);
    });
    const settled = setTimeout(() => {
      if (instanceRef.current) centerForView(instanceRef.current);
    }, 400);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(settled);
    };
  }, [isBig, centerForView]);

  return (
    <section
      ref={panelRef}
      data-tour="graph"
      aria-label="Execution flow graph"
      className={
        isFullscreen
          ? "flow-graph flex h-full w-full flex-col bg-white dark:bg-slate-950"
          : expanded
            ? "flow-graph fixed inset-0 z-50 flex flex-col bg-white dark:bg-slate-950"
            : cn(
                "flow-graph rounded-tile shadow-tile flex h-[26rem] flex-col overflow-hidden border border-slate-200 bg-white lg:h-[30rem] dark:border-slate-800 dark:bg-slate-950 dark:shadow-none",
                className,
              )
      }
    >
      <FlowGraphChrome
        currentLine={current?.line}
        cursor={cursor}
        eventsCount={events.length}
        isBig={isBig}
        onFit={fitView}
        onToggleFullscreen={() => void toggleFullscreen()}
        view={view}
        onViewChange={handleViewChange}
        suggestion={suggestion}
        dataLabel={
          effectiveDetected
            ? `Data · ${effectiveDetected.kind === "tree" ? "Tree" : effectiveDetected.kind === "list" ? "List" : "Array"}`
            : "Data"
        }
        dataVariables={detectedList.map((d) => d.variable)}
        selectedVariable={effectiveDetected?.variable}
        onSelectVariable={setSelectedVariable}
      />
      <div className="relative min-h-0 flex-1">
        <ReactFlow
          nodes={viewNodes}
          edges={viewEdges}
          nodeTypes={nodeTypes}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          minZoom={0.2}
          maxZoom={1.75}
          onInit={(instance) => {
            instanceRef.current = instance;
            centerForView(instance);
          }}
        >
          <Background />
          <Controls showInteractive={false} />
        </ReactFlow>
        {view === "flow" && events.length === 0 ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <p className="rounded-card max-w-sm border border-dashed border-slate-300 px-4 py-3 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
              Run your code, then step through it — every action becomes a
              labelled stop on this map.
            </p>
          </div>
        ) : null}
        {view === "data" && !effectiveDetected ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <p className="rounded-card max-w-sm border border-dashed border-slate-300 px-4 py-3 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
              No tree, list, or array variable at this step yet — build one (for
              example nodes with left/right or next pointers) and it will appear
              here.
            </p>
          </div>
        ) : null}
      </div>
      <FlowTipBar tip={tip} />
    </section>
  );
}

interface FlowGraphChromeProps {
  currentLine: number | undefined;
  cursor: number;
  eventsCount: number;
  isBig: boolean;
  onFit: () => void;
  onToggleFullscreen: () => void;
  view: GraphView;
  onViewChange: (view: GraphView) => void;
  suggestion: { label: string; target: GraphView } | null;
  dataLabel: string;
  dataVariables: string[];
  selectedVariable: string | undefined;
  onSelectVariable: (variable: string) => void;
}

const TAB_CLASS =
  "rounded-control px-2.5 py-1.5 text-xs font-semibold transition";
const TAB_ACTIVE_CLASS = "bg-accent text-white";
const TAB_IDLE_CLASS =
  "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700";

const CONTROL_BUTTON_CLASS =
  "inline-flex items-center gap-1.5 rounded-control border border-slate-300 px-2.5 py-1.5 text-xs font-semibold transition hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800";

function FlowGraphChrome({
  currentLine,
  cursor,
  eventsCount,
  isBig,
  onFit,
  onToggleFullscreen,
  view,
  onViewChange,
  suggestion,
  dataLabel,
  dataVariables,
  selectedVariable,
  onSelectVariable,
}: FlowGraphChromeProps) {
  const tabs: Array<{ id: GraphView; label: string }> = [
    { id: "flow", label: "Flow" },
    { id: "call", label: "Call tree" },
    { id: "data", label: dataLabel },
  ];
  return (
    <div className="border-b border-slate-200 dark:border-slate-800">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 pt-3 pb-1">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">
            {view === "flow"
              ? "Execution flow"
              : view === "call"
                ? "Call tree"
                : "Data structure"}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {eventsCount > 0
              ? `Step ${Math.min(cursor + 1, eventsCount)} of ${eventsCount}` +
                (currentLine !== undefined ? ` · Line ${currentLine}` : "")
              : "No steps yet — press Run"}
          </p>
        </div>
        {view !== "flow" ? null : (
          <ul
            aria-label="Step types"
            className="ml-auto hidden flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 xl:flex dark:text-slate-400"
          >
            {LEGEND.map((item) => (
              <li key={item.label} className="inline-flex items-center gap-1.5">
                <span
                  className={`h-2 w-2 rounded-full ${item.dot}`}
                  aria-hidden
                />
                {item.label}
              </li>
            ))}
          </ul>
        )}
        <div
          className={`${view === "flow" ? "ml-auto xl:ml-0" : "ml-auto"} flex items-center gap-2`}
        >
          <button
            type="button"
            onClick={onFit}
            className={CONTROL_BUTTON_CLASS}
            aria-label="Fit whole flow in view"
          >
            <Scan size={14} aria-hidden />
            <span className="hidden sm:inline">Fit</span>
          </button>
          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-expanded={isBig}
            aria-label={isBig ? "Exit full screen" : "Full screen"}
            className={CONTROL_BUTTON_CLASS}
          >
            {isBig ? (
              <Minimize2 size={14} aria-hidden />
            ) : (
              <Maximize2 size={14} aria-hidden />
            )}
            <span className="hidden sm:inline">
              {isBig ? "Exit full screen" : "Full screen"}
            </span>
          </button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 px-4 pt-1 pb-3">
        <div
          role="tablist"
          aria-label="Visualization type"
          className="flex items-center gap-1"
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={view === tab.id}
              onClick={() => onViewChange(tab.id)}
              className={`${TAB_CLASS} ${view === tab.id ? TAB_ACTIVE_CLASS : TAB_IDLE_CLASS}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        {view === "data" && dataVariables.length > 1 ? (
          <select
            aria-label="Data variable"
            value={selectedVariable ?? dataVariables[0]}
            onChange={(event) => onSelectVariable(event.target.value)}
            className="rounded-control border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            {dataVariables.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        ) : null}
        {suggestion ? (
          <button
            type="button"
            onClick={() => onViewChange(suggestion.target)}
            className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-cyan-50 px-3 py-1.5 text-xs font-semibold text-cyan-800 transition hover:bg-cyan-100 dark:bg-cyan-950/60 dark:text-cyan-200 dark:hover:bg-cyan-900/60"
          >
            <Sparkles size={13} aria-hidden />
            {suggestion.label}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function FlowTipBar({ tip }: { tip: string | null }) {
  return (
    <div className="border-t border-slate-200 px-4 py-2.5 dark:border-slate-800">
      {tip ? (
        <p
          key={tip}
          className="flow-tip-in flex items-start gap-2 text-xs leading-snug text-slate-600 dark:text-slate-300"
        >
          <Lightbulb
            size={14}
            className="text-accent mt-0.5 shrink-0"
            aria-hidden
          />
          <span>
            <span className="font-semibold">Tip.</span> {tip}
          </span>
        </p>
      ) : (
        <p className="text-xs leading-snug text-slate-500 dark:text-slate-400">
          Drag to pan, scroll to zoom — use Full screen when a large program's
          trace outgrows this panel.
        </p>
      )}
    </div>
  );
}
