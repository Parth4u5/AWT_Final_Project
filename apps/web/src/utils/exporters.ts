/**
 * File exporters for the workspace (Phase 7, task 7.2): session JSON,
 * raw trace JSON, and the flow graph as SVG/PNG. Pure string builders
 * are kept separate from DOM download helpers so they are unit-testable.
 */
import type { EngineEvent } from "@jsflow/engine";

import type { FlowGraphData } from "../components/FlowGraph";

export interface ExportableSession {
  title: string;
  code: string;
  language?: string;
  isPublic?: boolean;
  tags?: string[];
}

const SVG_PADDING = 32;
export const EXPORT_NODE_WIDTH = 210;
const EXPORT_NODE_HEIGHT = 52;

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** Word-wrap a label to at most `maxChars` per line (hard-breaks long tokens). */
export function wrapLabel(label: string, maxChars = 26): string[] {
  const words = label.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    let rest = word;
    while (rest.length > maxChars) {
      if (current) {
        lines.push(current);
        current = "";
      }
      lines.push(rest.slice(0, maxChars));
      rest = rest.slice(maxChars);
    }
    if (!current) current = rest;
    else if (current.length + 1 + rest.length <= maxChars)
      current += ` ${rest}`;
    else {
      lines.push(current);
      current = rest;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [label];
}

export function sessionToJson(
  session: ExportableSession,
  exportedAt: string = new Date().toISOString(),
): string {
  return JSON.stringify(
    {
      title: session.title,
      code: session.code,
      language: session.language ?? "javascript",
      isPublic: session.isPublic ?? false,
      tags: session.tags ?? [],
      exportedAt,
    },
    null,
    2,
  );
}

export function traceToJson(
  events: EngineEvent[],
  exportedAt: string = new Date().toISOString(),
): string {
  return JSON.stringify({ exportedAt, events }, null, 2);
}

/** Deterministic SVG rendering of the flow graph (dark theme, like the app). */
export function graphToSvg(data: FlowGraphData): string {
  const { nodes, edges } = data;
  if (nodes.length === 0) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="274" height="116" viewBox="0 0 274 116"><rect width="274" height="116" fill="#0f172a"/><text x="137" y="62" text-anchor="middle" font-family="Inter, sans-serif" font-size="14" fill="#94a3b8">No execution trace yet</text></svg>`;
  }
  const maxY = Math.max(...nodes.map((node) => node.position.y));
  const maxX = Math.max(...nodes.map((node) => node.position.x));
  const width = maxX + EXPORT_NODE_WIDTH + SVG_PADDING * 2;
  const height = maxY + EXPORT_NODE_HEIGHT + SVG_PADDING * 2;
  const byId = new Map(nodes.map((node) => [node.id, node]));

  const edgeLines = edges
    .map((edge) => {
      const from = byId.get(edge.source);
      const to = byId.get(edge.target);
      if (!from || !to) return "";
      const x1 = SVG_PADDING + from.position.x + EXPORT_NODE_WIDTH / 2;
      const y1 = SVG_PADDING + from.position.y + EXPORT_NODE_HEIGHT;
      const x2 = SVG_PADDING + to.position.x + EXPORT_NODE_WIDTH / 2;
      const y2 = SVG_PADDING + to.position.y;
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#cbd5e1" stroke-width="1.5"/>`;
    })
    .join("");

  const nodeShapes = nodes
    .map((node) => {
      const x = SVG_PADDING + node.position.x;
      const y = SVG_PADDING + node.position.y;
      const isCurrent = (node.className ?? "").includes("ring-2");
      const label =
        typeof node.data?.label === "string" ? node.data.label : node.id;
      const lines = wrapLabel(label);
      const textY = y + EXPORT_NODE_HEIGHT / 2 - (lines.length - 1) * 8 + 5;
      const text = lines
        .map(
          (line, i) =>
            `<text x="${x + 12}" y="${textY + i * 16}" font-family="Inter, sans-serif" font-size="12" fill="#e2e8f0">${escapeXml(line)}</text>`,
        )
        .join("");
      return `<g><rect x="${x}" y="${y}" width="${EXPORT_NODE_WIDTH}" height="${EXPORT_NODE_HEIGHT}" rx="8" fill="#1e293b" stroke="${isCurrent ? "#22d3ee" : "#334155"}" stroke-width="${isCurrent ? 2 : 1}"/>${text}</g>`;
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="#0f172a"/>${edgeLines}${nodeShapes}</svg>`;
}

/** Trigger a browser download for in-memory text content. */
export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Render the graph SVG to a PNG blob (2x for crispness) and download it. */
export async function downloadGraphPng(data: FlowGraphData): Promise<void> {
  const svg = graphToSvg(data);
  const svgUrl = URL.createObjectURL(
    new Blob([svg], { type: "image/svg+xml;charset=utf-8" }),
  );
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Could not render graph PNG"));
      image.src = svgUrl;
    });
    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth * scale;
    canvas.height = image.naturalHeight * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is unavailable");
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/png"),
    );
    if (!blob) throw new Error("Could not encode graph PNG");
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "jsflow-graph.png";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}
