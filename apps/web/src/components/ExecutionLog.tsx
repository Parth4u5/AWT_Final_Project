interface ExecutionLogProps {
  logs: string[];
}

export function ExecutionLog({ logs }: ExecutionLogProps) {
  return (
    <section
      data-tour="log"
      className="rounded-card flex max-h-64 flex-col border border-slate-200 p-4 dark:border-slate-800"
    >
      <h3 className="text-xs tracking-wide uppercase">Execution Log</h3>
      <div
        role="log"
        aria-live="polite"
        aria-label="Execution output"
        className="mt-3 min-h-0 flex-1 overflow-auto font-mono text-xs"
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
