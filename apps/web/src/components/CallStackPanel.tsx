import type { CallFrame } from "@jsflow/engine";
import { Zap } from "lucide-react";

import { cn } from "../lib/cn";
import { Button } from "./ui/button";
import { displayValue } from "./value-display";

interface CallStackPanelProps {
  frames: CallFrame[];
  onSeek: (line: number) => void;
  /** Plain-language description of the operation at the current step. */
  operation?: string | undefined;
  /** Extra classes on the root tile (e.g. bento spans from Workspace). */
  className?: string;
}

function argsSummary(frame: CallFrame): string {
  const parts = Object.entries(frame.scope?.variables ?? {})
    .filter(([, value]) => value.t !== "function")
    .slice(0, 3)
    .map(([name, value]) => `${name}=${displayValue(value)}`);
  return parts.join(", ");
}

/**
 * Live call stack, newest first: every row is a function call that has
 * started but not yet returned, with its arguments and call-site line.
 * Clicking a frame jumps the timeline to that call's line.
 */
export function CallStackPanel({
  frames,
  onSeek,
  operation,
  className,
}: CallStackPanelProps) {
  const newestFirst = [...frames].reverse();
  return (
    <section
      aria-label="Call stack"
      className={cn(
        "rounded-tile shadow-tile flex h-full flex-col border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 dark:shadow-none",
        className,
      )}
    >
      <h3 className="text-sm font-semibold">Call stack</h3>
      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
        Live calls, newest first — a row disappears when its call returns.
      </p>
      {operation ? (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-cyan-800 dark:text-cyan-300">
          <Zap size={12} className="shrink-0" aria-hidden />
          <span>
            <span className="font-semibold">Now:</span> {operation}
          </span>
        </p>
      ) : null}
      {newestFirst.length === 0 ? (
        <p className="text-state-idle mt-2 text-xs">
          No frames — function calls will stack up here.
        </p>
      ) : (
        <ol className="mt-2 space-y-1 text-xs">
          {newestFirst.map((frame, index) => {
            const args = argsSummary(frame);
            const isCurrent = index === 0;
            return (
              <li
                key={`${frame.name}-${frame.line}-${index}`}
                className={
                  isCurrent
                    ? "border-accent border-l-2 pl-2"
                    : "border-l-2 border-slate-700 pl-2"
                }
              >
                <Button
                  variant="ghost"
                  onClick={() => onSeek(frame.line)}
                  className="flex w-full items-center justify-between gap-2 px-1 text-left"
                >
                  <span className="min-w-0">
                    <span className="font-semibold">{frame.name}</span>
                    {args ? (
                      <span className="ml-2 font-mono text-slate-500 dark:text-slate-400">
                        {args}
                      </span>
                    ) : null}
                  </span>
                  <span className="shrink-0">
                    <span
                      className={
                        isCurrent
                          ? "font-semibold text-emerald-600 dark:text-emerald-400"
                          : "text-slate-500 dark:text-slate-400"
                      }
                    >
                      {isCurrent ? "running now" : "waiting"}
                    </span>{" "}
                    <span className="text-slate-400 dark:text-slate-500">
                      line {frame.line}
                    </span>
                  </span>
                </Button>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
