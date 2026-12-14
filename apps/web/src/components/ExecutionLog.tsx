import { cn } from "../lib/cn";

interface ExecutionLogProps {
  logs: string[];
  /** Extra classes on the root tile (e.g. bento spans from Workspace). */
  className?: string;
}

export function ExecutionLog({ logs, className }: ExecutionLogProps) {
  return (
    <section
      data-tour="log"
      className={cn(
        "rounded-tile shadow-tile flex h-full flex-col border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 dark:shadow-none",
        className,
      )}
    >
      <h3 className="text-xs tracking-wide uppercase">Execution Log</h3>
      <div
        role="log"
        aria-live="polite"
        aria-label="Execution output"
        className="mt-3 max-h-64 min-h-0 flex-1 overflow-auto font-mono text-xs"
      >
        {logs.length === 0 ? (
          <p className="text-state-idle">No logs yet</p>
        ) : (
          logs.map((log, index) => (
            <p
              key={`${index}-${log}`}
              className={`border-b border-slate-200 py-1 dark:border-slate-800 ${
                index === logs.length - 1 ? "log-entry-in" : ""
              }`}
            >
              <span className="text-state-idle mr-3">{index + 1}</span>
              {log}
            </p>
          ))
        )}
      </div>
    </section>
  );
}

/** @deprecated Legacy default export used by the Phase 1 workspace until Task 12. */
export default ExecutionLog;
