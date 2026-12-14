import { ENGINE_VERSION } from "@jsflow/engine";
import { Download, LifeBuoy } from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { ApiClientError } from "../api/Client";
import { createSessionApi } from "../api/sessionsApi";
import { recordRun, runCount } from "../lib/anonymous-runs";
import { encodeShareCode } from "../lib/share-link";
import { AnalyticsEvents, track } from "../utils/analytics";
import { useAuthSession } from "../utils/auth";
import {
  downloadGraphPng,
  downloadTextFile,
  graphToSvg,
  sessionToJson,
  traceToJson,
} from "../utils/exporters";
import { PlaybackController } from "../workspace/PlaybackController";
import {
  latestScopeAt,
  scopeAtCursor,
  stackAt,
} from "../workspace/trace-state";
import { useEngine } from "../workspace/useEngine";
import { AnonymousWall } from "./AnonymousWall";
import { CallStackPanel } from "./CallStackPanel";
import { TextAreaEditor } from "./editor/TextAreaEditor";
import { ErrorBoundary } from "./ErrorBoundary";
import { ExecutionLog } from "./ExecutionLog";
import { buildFlowGraphData, describeFlowEvent, FlowGraph } from "./FlowGraph";
import { ScopeInspector } from "./ScopeInspector";
import { collectScopeVariables } from "./structure";
import { Timeline } from "./Timeline";
import { Toolbar } from "./Toolbar";
import { Tour, TOUR_SEEN_KEY } from "./Tour";
import { TutorPanel } from "./TutorPanel";
import { Tile, tileSpanClasses } from "./ui/bento";
import { displayValue } from "./value-display";
import { WatchPanel } from "./WatchPanel";

const CodeEditor = lazy(() => import("./editor/CodeEditor"));

export interface WorkspaceProps {
  /** Code to start with (shared link, saved session, or challenge starter). */
  initialCode?: string | undefined;
  /** Event index to pause on after the first run (session deep links). */
  initialStep?: number | undefined;
  /** Notified on every code change (challenge pages mirror code to submit). */
  onCodeChange?: ((code: string) => void) | undefined;
}

const DEFAULT_CODE =
  "function factorial(n) {\n  if (n <= 1) return 1;\n  return n * factorial(n - 1);\n}\nconsole.log(factorial(5));";

/** The screen that matters: editor, live visualizer, log and inspectors. */
export function Workspace({
  initialCode,
  initialStep,
  onCodeChange,
}: WorkspaceProps = {}) {
  const [code, setCode] = useState(initialCode ?? DEFAULT_CODE);
  const { user, initialized } = useAuthSession();
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveTitle, setSaveTitle] = useState("Untitled session");
  const [savePublic, setSavePublic] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedSlug, setSavedSlug] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  // First playground visit: offer the onboarding tour once (Phase 7, 7.7).
  // Scoped to /playground so tests/other routes never auto-open it.
  const [tourOpen, setTourOpen] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    if (window.location.pathname !== "/playground") return false;
    try {
      return !window.localStorage.getItem(TOUR_SEEN_KEY);
    } catch {
      return false;
    }
  });
  const appliedStepRef = useRef(false);
  const runCodeRef = useRef<string | null>(null);

  const handleCodeChange = (next: string) => {
    setCode(next);
    // Editing invalidates any previously saved slug/snapshot pair.
    setSavedSlug(null);
    onCodeChange?.(next);
  };
  const [breakpoints, setBreakpoints] = useState<Set<number>>(new Set());
  const [watch, setWatch] = useState<string[]>(["n"]);
  const [wallOpen, setWallOpen] = useState(false);
  const [walled, setWalled] = useState(false);
  // The wall only applies to resolved-anonymous visitors: signing in
  // (here or in another tab) lifts it immediately.
  const isWalled = walled && !user && initialized;
  const wallIsOpen = wallOpen && !user;
  const { runCode, step, pause, seek, result, pausedLine, error } = useEngine();
  const controller = useMemo(() => new PlaybackController(), []);
  const [state, setState] = useState(() => controller.snapshot);

  useEffect(() => controller.subscribe(setState), [controller]);
  useEffect(() => () => controller.dispose(), [controller]);
  useEffect(() => {
    if (result) {
      controller.load(result);
      if (initialStep !== undefined && !appliedStepRef.current) {
        appliedStepRef.current = true;
        controller.seek(initialStep);
      } else {
        controller.play();
      }
    }
  }, [result, controller, initialStep]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const session = await createSessionApi({
        title: saveTitle.trim() || "Untitled session",
        code,
        engineVersion: ENGINE_VERSION,
        // Only persist a snapshot produced from the exact current code.
        eventSnapshot:
          result && runCodeRef.current === code
            ? (result.events as unknown[])
            : [],
        tags: [],
        isPublic: savePublic,
      });
      track(AnalyticsEvents.SessionSaved, { isPublic: savePublic });
      setSavedSlug(session.slug);
      setSaveOpen(false);
      toast.success("Session saved");
    } catch (error) {
      toast.error(
        error instanceof ApiClientError
          ? error.message
          : "Could not save this session",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleShare = async () => {
    const origin = window.location.origin;
    const link = savedSlug
      ? `${origin}/playground?session=${savedSlug}&step=${state.cursor}`
      : `${origin}/playground?code=${encodeShareCode(code)}`;
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Share link copied to clipboard");
    } catch {
      toast.error("Clipboard unavailable — copy the link from the address bar");
    }
  };

  const handleExportSession = () => {
    downloadTextFile(
      "jsflow-session.json",
      sessionToJson({
        title: saveTitle.trim() || "Untitled session",
        code,
        isPublic: savePublic,
      }),
      "application/json",
    );
    setExportOpen(false);
    toast.success("Session JSON downloaded");
  };

  const handleExportTrace = () => {
    downloadTextFile(
      "jsflow-trace.json",
      traceToJson(state.events),
      "application/json",
    );
    setExportOpen(false);
    toast.success("Trace JSON downloaded");
  };

  const handleExportGraphSvg = () => {
    downloadTextFile(
      "jsflow-graph.svg",
      graphToSvg(buildFlowGraphData(state.events, state.cursor)),
      "image/svg+xml",
    );
    setExportOpen(false);
    toast.success("Graph SVG downloaded");
  };

  const handleExportGraphPng = () => {
    setExportOpen(false);
    void downloadGraphPng(buildFlowGraphData(state.events, state.cursor))
      .then(() => toast.success("Graph PNG downloaded"))
      .catch(() => toast.error("Could not export the graph as PNG"));
  };

  const handleRun = () => {
    // Signed-in accounts run unlimited times; while auth is still
    // initializing we don't know yet, so never count or wall then.
    const signedIn = Boolean(user) || !initialized;
    const runsBefore = runCount();
    if (!recordRun(signedIn)) {
      track(AnalyticsEvents.UpgradeWallShown);
      setWallOpen(true);
      setWalled(true);
      return;
    }
    if (user) {
      track(AnalyticsEvents.Run, {});
    } else if (initialized) {
      track(AnalyticsEvents.Run, { count: runsBefore + 1 });
      if (runsBefore === 0) track(AnalyticsEvents.FirstRun);
    }
    runCodeRef.current = code;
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

  // Newest scope snapshot at or before the cursor drives the data view,
  // so structures appear as the step that built them plays. (Plain
  // computation; the React Compiler handles memoization in this codebase.)
  const scopeVariables = collectScopeVariables(
    latestScopeAt(state.events, state.cursor) ?? state.current?.scope,
  );
  // Scope/stack panels read the derived state at the cursor: most events
  // carry neither snapshot, so history + frame scopes fill the gaps.
  const effectiveScope = scopeAtCursor(state.events, state.cursor);
  const effectiveStack = stackAt(state.events, state.cursor);

  // The editor canvas grows with the program (capped, then it scrolls
  // internally); the tile wrapper only sets this as a minimum height and
  // the canvas fills the rest of its tile beside the flow graph.
  const editorHeightRem = Math.min(
    30,
    Math.max(12, code.split("\n").length * 1.5 + 3.5),
  );

  // Output only appears once playback actually reaches each log line.
  const visibleLogs = state.events
    .slice(0, state.cursor + 1)
    .filter((event) => event.type === "log")
    .map(
      (event) =>
        `Line ${event.line}: console.log -> ${displayValue(event.value ?? { t: "undefined" })}`,
    );

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-6 lg:grid-cols-12">
      {/* Controls tile: playback transport plus session actions. */}
      <Tile as="section" span={12} className="p-4">
        <Toolbar
          playing={state.playing}
          speed={state.speed}
          onRun={handleRun}
          onPause={() => {
            pause();
            controller.pause();
          }}
          onStep={() => {
            if (isWalled) return;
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
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {user ? (
            <button
              type="button"
              onClick={() => setSaveOpen((open) => !open)}
              className="rounded-control bg-slate-200 px-3 py-1.5 text-xs font-semibold transition hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-100 dark:hover:bg-slate-600"
            >
              Save session
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void handleShare()}
            className="rounded-control bg-slate-200 px-3 py-1.5 text-xs font-semibold transition hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-100 dark:hover:bg-slate-600"
          >
            Share
          </button>
          <div className="relative">
            <button
              type="button"
              aria-expanded={exportOpen}
              aria-haspopup="menu"
              onClick={() => setExportOpen((open) => !open)}
              className="rounded-control inline-flex items-center gap-1.5 bg-slate-200 px-3 py-1.5 text-xs font-semibold transition hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-100 dark:hover:bg-slate-600"
            >
              <Download size={14} aria-hidden />
              Export
            </button>
            {exportOpen ? (
              <div
                role="menu"
                className="ui-card absolute left-0 z-30 mt-2 flex w-52 flex-col p-2 text-sm"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleExportSession}
                  className="rounded-control px-3 py-2 text-left transition hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Session JSON
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={state.events.length === 0}
                  onClick={handleExportTrace}
                  className="rounded-control px-3 py-2 text-left transition hover:bg-slate-100 disabled:opacity-40 dark:hover:bg-slate-800"
                >
                  Trace JSON
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={state.events.length === 0}
                  onClick={handleExportGraphSvg}
                  className="rounded-control px-3 py-2 text-left transition hover:bg-slate-100 disabled:opacity-40 dark:hover:bg-slate-800"
                >
                  Graph SVG
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={state.events.length === 0}
                  onClick={handleExportGraphPng}
                  className="rounded-control px-3 py-2 text-left transition hover:bg-slate-100 disabled:opacity-40 dark:hover:bg-slate-800"
                >
                  Graph PNG
                </button>
              </div>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => setTourOpen(true)}
            className="rounded-control inline-flex items-center gap-1.5 bg-slate-200 px-3 py-1.5 text-xs font-semibold transition hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-100 dark:hover:bg-slate-600"
          >
            <LifeBuoy size={14} aria-hidden />
            Tour
          </button>
          {savedSlug ? (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Saved — Share copies a link to this exact step
            </span>
          ) : null}
        </div>
        {saveOpen && user ? (
          <form
            className="mt-2 flex flex-wrap items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void handleSave();
            }}
          >
            <input
              aria-label="Session title"
              value={saveTitle}
              onChange={(event) => setSaveTitle(event.target.value)}
              className="rounded-control border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-600 dark:bg-slate-900"
            />
            <label className="flex items-center gap-1 text-xs">
              <input
                type="checkbox"
                checked={savePublic}
                onChange={(event) => setSavePublic(event.target.checked)}
              />
              Public link
            </label>
            <button
              type="submit"
              disabled={saving}
              className="rounded-control bg-accent px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </form>
        ) : null}
      </Tile>

      {/* Timeline tile directly under the transport controls: scrubbing is
          part of the same step loop, so it stays adjacent at every width. */}
      <Tile span={12} className="px-4 py-3">
        <Timeline
          current={state.cursor}
          total={state.events.length}
          onSeek={(index) => {
            if (isWalled) return;
            controller.seek(index);
            seek(index);
          }}
        />
      </Tile>

      {/* Editor tile */}
      <Tile span={5} tabletSpan={6} className="p-3 sm:p-4">
        <Suspense
          fallback={<TextAreaEditor value={code} onChange={handleCodeChange} />}
        >
          <div
            className="h-full"
            style={{ minHeight: `${editorHeightRem}rem` }}
            data-tour="editor"
          >
            <CodeEditor
              value={code}
              onChange={isWalled ? () => undefined : handleCodeChange}
              breakpoints={breakpoints}
              onToggleBreakpoint={toggleBreakpoint}
              activeLine={state.current?.line}
            />
          </div>
        </Suspense>
        {error ? (
          <div
            role="alert"
            className="rounded-card border-state-error mt-3 border p-3"
          >
            {error}
          </div>
        ) : null}
      </Tile>

      {/* Flow graph tile — the dominant visual */}
      <FlowGraph
        events={state.events}
        cursor={state.cursor}
        scopeVariables={scopeVariables}
        finalGlobals={state.result?.globals}
        className={tileSpanClasses(7, 6)}
      />

      <ErrorBoundary label="scope inspector" className={tileSpanClasses(4, 3)}>
        <ScopeInspector
          scope={effectiveScope}
          frames={effectiveStack}
          className={tileSpanClasses(4, 3)}
        />
      </ErrorBoundary>
      <CallStackPanel
        className={tileSpanClasses(4, 3)}
        frames={effectiveStack}
        operation={
          state.current ? describeFlowEvent(state.current).title : undefined
        }
        onSeek={(line) => {
          const index = state.events.findIndex((event) => event.line === line);
          if (index >= 0) controller.seek(index);
        }}
      />
      <WatchPanel
        variables={variables}
        watch={watch}
        onAdd={(name) => setWatch((current) => [...current, name])}
        onRemove={(name) =>
          setWatch((current) => current.filter((item) => item !== name))
        }
        className={tileSpanClasses(4, 6)}
      />
      <ExecutionLog
        logs={visibleLogs}
        className={tileSpanClasses(
          user || !initialized ? 6 : 12,
          user || !initialized ? 3 : 6,
        )}
      />
      {user ? (
        <TutorPanel
          code={code}
          line={state.current?.line ?? 1}
          event={state.current}
          scope={state.current?.scope}
          stack={state.current?.stack}
          error={error}
          className={tileSpanClasses(6, 3)}
        />
      ) : null}

      <AnonymousWall open={wallIsOpen} onClose={() => setWallOpen(false)} />
      <Tour open={tourOpen} onClose={() => setTourOpen(false)} />
    </div>
  );
}
