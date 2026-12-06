import type { EngineEvent } from "@jsflow/engine";
import { describe, expect, it } from "vitest";

import { buildFlowGraphData } from "../components/FlowGraph";
import { graphToSvg, sessionToJson, traceToJson, wrapLabel } from "./exporters";

const events: EngineEvent[] = [
  { seq: 0, line: 1, column: 0, type: "assign", action: "assign n = 5" },
  { seq: 1, line: 3, column: 2, type: "log", action: "console.log → 120" },
];

describe("exporters", () => {
  it("sessionToJson round-trips the essential fields", () => {
    const parsed = JSON.parse(
      sessionToJson(
        { title: "Demo", code: "let a = 1;", isPublic: true },
        "2026-12-06T00:00:00.000Z",
      ),
    ) as Record<string, unknown>;
    expect(parsed.title).toBe("Demo");
    expect(parsed.code).toBe("let a = 1;");
    expect(parsed.language).toBe("javascript");
    expect(parsed.isPublic).toBe(true);
    expect(parsed.exportedAt).toBe("2026-12-06T00:00:00.000Z");
  });

  it("traceToJson embeds every event", () => {
    const parsed = JSON.parse(
      traceToJson(events, "2026-12-06T00:00:00.000Z"),
    ) as { events: EngineEvent[] };
    expect(parsed.events).toHaveLength(2);
    expect(parsed.events[1]?.action).toContain("120");
  });

  it("graphToSvg renders every node label and edge, highlighting current", () => {
    const svg = graphToSvg(buildFlowGraphData(events, 1));
    expect(svg).toContain("Line 1");
    expect(svg).toContain("assign n = 5");
    expect(svg).toContain("console.log");
    expect(svg).toContain("<line");
    expect(svg).toContain('stroke="#22d3ee"');
    expect(svg).toContain('width="274"');
  });

  it("graphToSvg is safe for an empty trace and escapes XML", () => {
    expect(graphToSvg({ nodes: [], edges: [] })).toContain(
      "No execution trace yet",
    );
    const evil: EngineEvent[] = [
      {
        seq: 0,
        line: 1,
        column: 0,
        type: "assign",
        action: 'a < b && "x"',
      },
    ];
    const svg = graphToSvg(buildFlowGraphData(evil, 0));
    expect(svg).toContain("&lt;");
    expect(svg).not.toContain('a < b && "x"');
  });

  it("wrapLabel hard-breaks long tokens", () => {
    const lines = wrapLabel("supercalifragilisticexpialidocious", 10);
    expect(lines.every((line) => line.length <= 10)).toBe(true);
    expect(lines.join("")).toContain("super");
  });
});
