import { lazy, Suspense, useEffect, useMemo, useState } from "react";

import { recordRun } from "../lib/anonymous-runs";
import { PlaybackController } from "../workspace/PlaybackController";
import { useEngine } from "../workspace/useEngine";
import { AnonymousWall } from "./AnonymousWall";
import { CallStackPanel } from "./CallStackPanel";
import { TextAreaEditor } from "./editor/TextAreaEditor";
import { ExecutionLog } from "./ExecutionLog";
import { FlowGraph } from "./FlowGraph";
import { ScopeInspector } from "./ScopeInspector";
import { Timeline } from "./Timeline";
import { Toolbar } from "./Toolbar";

const CodeEditor = lazy(() => import("./editor/CodeEditor"));

/** The screen that matters: editor, live visualizer, log and inspectors. */
export function Workspace() {
  const [code, setCode] = useState(
    "function factorial(n) {\n  if (n <= 1) return 1;\n  return n * factorial(n - 1);\n}\nconsole.log(factorial(5));",
  );
  const [breakpoints, setBreakpoints] = useState<Set<number>>(new Set());
  const [wallOpen, setWallOpen] = useState(false);
  const { runCode, result, error } = useEngine();
  const controller = useMemo(() => new PlaybackController(), []);
  const [state, setState] = useState(() => controller.snapshot);

  useEffect(() => controller.subscribe(setState), [controller]);
  useEffect(() => () => controller.dispose(), [controller]);
  useEffect(() => {
    if (result) controller.load(result);
  }, [result, controller]);

  const handleRun = () => {
    if (!recordRun()) {
      setWallOpen(true);
      return;
    }
    runCode(code);
  };

  const toggleBreakpoint = (line: number) => {
    setBreakpoints((current) => {
      const next = new Set(current);
      if (next.has(line)) next.delete(line);
      else next.add(line);
      return next;
    });
  };

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <section className="lg:col-span-1">
        <Toolbar
          playing={state.playing}
          speed={state.speed}
          onRun={handleRun}
          onStep={() => controller.step()}
          onSpeed={(speed) => controller.setSpeed(speed)}
          onReset={() => controller.reset()}
        />
        <Suspense fallback={<TextAreaEditor value={code} onChange={setCode} />}>
          <div className="mt-3 h-[24rem]">
            <CodeEditor
              value={code}
              onChange={setCode}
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
          onSeek={(index) => controller.seek(index)}
        />
        <div className="grid gap-3 md:grid-cols-2">
          <ScopeInspector scope={state.current?.scope} />
          <CallStackPanel
            frames={state.current?.stack ?? []}
            onSeek={(line) => controller.seek(Math.max(0, line - 1))}
          />
        </div>
        <FlowGraph events={state.events} cursor={state.cursor} />
        {error ? (
          <div
            role="alert"
            className="rounded-card border-state-error border p-3"
          >
            {error}
          </div>
        ) : null}
        <ExecutionLog
          logs={(state.result?.output ?? []).map(
            (value, index) =>
              `Line ${state.events[index]?.line ?? 1}: ${JSON.stringify(value)}`,
          )}
        />
      </section>

      <AnonymousWall open={wallOpen} onClose={() => setWallOpen(false)} />
    </div>
  );
}
