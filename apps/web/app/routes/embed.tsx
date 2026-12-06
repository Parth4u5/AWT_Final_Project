import { type EngineEvent, run } from "@jsflow/engine";
import { ChevronLeft, ChevronRight, Play } from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";

import { TextAreaEditor } from "../../src/components/editor/TextAreaEditor";
import { displayValue } from "../../src/components/value-display";
import { decodeShareCode } from "../../src/lib/share-link";

const CodeEditor = lazy(() => import("../../src/components/editor/CodeEditor"));

const DEFAULT_CODE = `function factorial(n) {
  if (n <= 1) return 1;
  return n * factorial(n - 1);
}
console.log(factorial(5));`;

/**
 * Minimal read-only runner for the <jsflow-embed> widget (Phase 7, 7.5).
 * Runs the engine synchronously on the main thread — embeds are small —
 * with no auth, persistence, or tutor. Code arrives as the same base64url
 * `?code=` param used by playground share links.
 */
export default function Embed() {
  const [params] = useSearchParams();
  const code = useMemo(
    () => decodeShareCode(params.get("code")) ?? DEFAULT_CODE,
    [params],
  );
  const title = params.get("title") ?? "JS Flow Visualizer";

  const [events, setEvents] = useState<EngineEvent[]>([]);
  const [cursor, setCursor] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const current = events[cursor];
  const variables = useMemo(
    () => Object.entries(current?.scope?.variables ?? {}).slice(0, 8),
    [current],
  );
  const logs = useMemo(
    () =>
      events
        .slice(0, cursor + 1)
        .filter((event) => event.type === "log")
        .map((event) => event.action),
    [events, cursor],
  );

  // Let the host page resize the iframe to fit content.
  useEffect(() => {
    window.parent.postMessage(
      { type: "jsflow-embed-resize", height: document.body.scrollHeight },
      "*",
    );
  }, [events, cursor, error]);

  const handleRun = () => {
    try {
      const result = run(code);
      setEvents(result.events);
      setCursor(0);
      setError(
        result.error ? `${result.error.name}: ${result.error.message}` : null,
      );
    } catch (caught) {
      setEvents([]);
      setCursor(0);
      setError(caught instanceof Error ? caught.message : "The engine failed");
    }
  };

  const buttonClass =
    "rounded-control inline-flex items-center gap-1.5 bg-slate-200 px-3 py-1.5 text-xs font-semibold transition hover:bg-slate-300 disabled:opacity-40 dark:bg-slate-700 dark:text-slate-100 dark:hover:bg-slate-600";

  return (
    <main className="mx-auto w-full max-w-3xl p-4">
      <div className="ui-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-display text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
            {title}
          </h1>
          <a
            href="/playground"
            target="_top"
            className="text-accent text-xs font-semibold hover:underline dark:text-cyan-300"
          >
            Open in JS Flow
          </a>
        </div>

        <div className="mt-3 h-44">
          <Suspense
            fallback={
              <TextAreaEditor value={code} onChange={() => undefined} />
            }
          >
            <CodeEditor
              value={code}
              onChange={() => undefined}
              breakpoints={new Set()}
              onToggleBreakpoint={() => undefined}
              activeLine={current?.line}
            />
          </Suspense>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRun}
            className="rounded-control bg-accent inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-110"
          >
            <Play size={14} aria-hidden />
            Run
          </button>
          <button
            type="button"
            disabled={cursor <= 0}
            onClick={() => setCursor((c) => Math.max(0, c - 1))}
            className={buttonClass}
          >
            <ChevronLeft size={14} aria-hidden />
            Prev
          </button>
          <button
            type="button"
            disabled={cursor >= events.length - 1}
            onClick={() => setCursor((c) => Math.min(events.length - 1, c + 1))}
            className={buttonClass}
          >
            Next
            <ChevronRight size={14} aria-hidden />
          </button>
          <span className="ml-auto text-xs text-slate-500 tabular-nums dark:text-slate-400">
            {events.length === 0
              ? "Not run yet"
              : `Step ${cursor + 1} / ${events.length}`}
          </span>
        </div>

        {error ? (
          <p
            role="alert"
            className="mt-3 text-sm text-rose-600 dark:text-rose-400"
          >
            {error}
          </p>
        ) : null}

        {current ? (
          <p className="mt-3 font-mono text-xs text-slate-700 dark:text-slate-200">
            Line {current.line}: {current.action}
          </p>
        ) : null}

        {variables.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Variables">
            {variables.map(([name, value]) => (
              <span
                key={name}
                className="rounded-control bg-slate-100 px-2 py-1 font-mono text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {name} = {displayValue(value)}
              </span>
            ))}
          </div>
        ) : null}

        {logs.length > 0 ? (
          <ul
            className="mt-3 space-y-0.5 font-mono text-xs text-slate-600 dark:text-slate-300"
            aria-label="Console output"
          >
            {logs.map((log, index) => (
              <li key={`${index}-${log}`}>{log}</li>
            ))}
          </ul>
        ) : null}
      </div>
    </main>
  );
}
