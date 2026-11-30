import { lazy, Suspense, useEffect, useMemo, useState } from "react";

import { recordRun } from "../lib/anonymous-runs";
import { PlaybackController } from "../workspace/PlaybackController";
import { useEngine } from "../workspace/useEngine";
import { AnonymousWall } from "./AnonymousWall";
import { CallStackPanel } from "./CallStackPanel";
import { TextAreaEditor } from "./editor/TextAreaEditor";
import { ErrorBoundary } from "./ErrorBoundary";
import { ExecutionLog } from "./ExecutionLog";
import { FlowGraph } from "./FlowGraph";
import { ScopeInspector } from "./ScopeInspector";
import { Timeline } from "./Timeline";
import { Toolbar } from "./Toolbar";
import { displayValue } from "./value-display";
import { WatchPanel } from "./WatchPanel";

const CodeEditor = lazy(() => import("./editor/CodeEditor"));

/** The screen that matters: editor, live visualizer, log and inspectors. */
export function Workspace() {
  const [code, setCode] = useState(
    "function factorial(n) {\n  if (n <= 1) return 1;\n  return n * factorial(n - 1);\n}\nconsole.log(factorial(5));",
  );
  const [breakpoints, setBreakpoints] = useState<Set<number>>(new Set());
  const [watch, setWatch] = useState<string[]>(["n"]);
  const [wallOpen, setWallOpen] = useState(false);
  const [walled, setWalled] = useState(false);
  const { runCode, step, pause, seek, result, pausedLine, error } = useEngine();
  const controller = useMemo(() => new PlaybackController(), []);
  const [state, setState] = useState(() => controller.snapshot);

  useEffect(() => controller.subscribe(setState), [controller]);
  useEffect(() => () => controller.dispose(), [controller]);
  useEffect(() => {
    if (result) {
      controller.load(result);
      controller.play();
    }
  }, [result, controller]);

  const handleRun = () => {
    if (!recordRun()) {
      setWallOpen(true);
      setWalled(true);
      return;
    }
    runCode(code, [...breakpoints]);
  };

  const toggleBreakpoint = (line: number) => {
    setBreakpoints((current) => {
      const next = new Set(current);
      if (next.has(line)) next.delete(line);
      else next.add(line);
      return next;
    });
  };

  const variables = state.current?.scope?.variables ?? {};

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <section className="lg:col-span-1">
        <Toolbar
          playing={state.playing}
          speed={state.speed}
          onRun={handleRun}
          onPause={() => {
            pause();
            controller.pause();
          }}
          onStep={() => {
            if (walled) return;
            step();
            controller.step();
          }}
          onSpeed={(speed) => controller.setSpeed(speed)}
          onReset={() => {
            controller.reset();
            seek(0);
          }}
        />
        {pausedLine !== null ? (
          <p role="status" className="text-state-running mt-2 text-xs">
            Paused at line {pausedLine}
          </p>
        ) : null}
        <Suspense fallback={<TextAreaEditor value={code} onChange={setCode} />}>
          <div className="mt-3 h-[24rem]">
            <CodeEditor
              value={code}
              onChange={walled ? () => undefined : setCode}
              breakpoints={breakpoints}
              onToggleBreakpoint={toggleBreakpoint}
              activeLine={state.current?.line}
            />
          </div>
        </Suspense>
      </section>

      <section className="space-y-3 lg:col-span-2">
        <Timeline
          current={state.cursor}
          total={state.events.length}
          onSeek={(index) => {
            if (walled) return;
            controller.seek(index);
            seek(index);
          }}
        />
        <div className="grid gap-3 md:grid-cols-2">
          <ErrorBoundary label="scope inspector">
            <ScopeInspector scope={state.current?.scope} />
          </ErrorBoundary>
          <CallStackPanel
            frames={state.current?.stack ?? []}
            onSeek={(line) => {
              const index = state.events.findIndex(
                (event) => event.line === line,
              );
              if (index >= 0) controller.seek(index);
            }}
          />
        </div>
        <FlowGraph events={state.events} cursor={state.cursor} />
        <WatchPanel
          variables={variables}
          watch={watch}
          onAdd={(name) => setWatch((current) => [...current, name])}
          onRemove={(name) =>
            setWatch((current) => current.filter((item) => item !== name))
          }
        />
        {error ? (
          <div
            role="alert"
            className="rounded-card border-state-error border p-3"
          >
            {error}
          </div>
        ) : null}
        <ExecutionLog
          logs={state.events
            .filter((event) => event.type === "log")
            .map(
              (event) =>
                `Line ${event.line}: console.log -> ${displayValue(event.value ?? { t: "undefined" })}`,
            )}
        />
      </section>

      <AnonymousWall open={wallOpen} onClose={() => setWallOpen(false)} />
    </div>
  );
}
