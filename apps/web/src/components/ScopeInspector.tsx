import type { CallFrame, EngineValue, ScopeSnapshot } from "@jsflow/engine";

import { cn } from "../lib/cn";
import { displayValue } from "./value-display";

interface ScopeInspectorProps {
  scope: ScopeSnapshot | undefined;
  changed?: Set<string> | undefined;
  /** Live call frames (outermost first) used to name function scopes. */
  frames?: CallFrame[] | undefined;
  /** Extra classes on the root tile (e.g. bento spans from Workspace). */
  className?: string;
}

interface ScopeLevel {
  label: string;
  entries: Array<[string, EngineValue]>;
}

/**
 * The variable layers visible at the current step, innermost first, each
 * labelled by the call it belongs to. Inner names shadow outer ones —
 * that is why recursive calls each see their own `n`.
 */
export function ScopeInspector({
  scope,
  changed,
  frames,
  className,
}: ScopeInspectorProps) {
  const levels: ScopeLevel[] = [];
  if (scope) {
    let functionIndex = 0;
    let current: ScopeSnapshot | undefined = scope;
    while (current) {
      const levelScope: ScopeSnapshot = current;
      const entries = Object.entries(levelScope.variables).filter(
        ([, value]) => value.t !== "function",
      );
      let label: string;
      if (levelScope.name === "global") {
        label = "Global";
      } else if (levelScope.name === "function") {
        const frame = frames?.[frames.length - 1 - functionIndex];
        const base = frame?.name ?? "function";
        label = `${base} — ${functionIndex === 0 ? "current call" : "outer call"}`;
        functionIndex += 1;
      } else if (levelScope.name === "block") {
        label = functionIndex === 0 ? "Current block" : "Block scope";
      } else {
        label = levelScope.name;
      }
      if (entries.length > 0) levels.push({ label, entries });
      current = levelScope.parent;
    }
  }

  return (
    <section
      aria-label="Scope"
      className={cn(
        "rounded-tile shadow-tile flex h-full flex-col border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 dark:shadow-none",
        className,
      )}
    >
      <h3 className="text-sm font-semibold">Scope</h3>
      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
        Variables each layer can see — inner names shadow outer ones.
      </p>
      {!scope ? (
        <p className="text-state-idle mt-2 text-xs">
          No scopes yet — run the code to see live variables.
        </p>
      ) : levels.length === 0 ? (
        <p className="text-state-idle mt-2 text-xs">
          No variables in scope at this step yet.
        </p>
      ) : (
        <div data-testid="scope-chain" className="mt-2 space-y-3">
          {levels.map((level, levelIndex) => (
            <div key={`${level.label}-${levelIndex}`}>
              <p className="text-accent text-xs font-semibold">{level.label}</p>
              <ul className="font-mono text-xs">
                {level.entries.map(([name, value]) => {
                  const text = displayValue(value);
                  const isChanged = changed?.has(name);
                  return (
                    <li
                      key={name}
                      className={
                        isChanged
                          ? "text-state-branch-taken"
                          : "text-slate-600 dark:text-slate-300"
                      }
                    >
                      {name} ={" "}
                      <span
                        key={text}
                        className={isChanged ? "scope-value-flash" : undefined}
                      >
                        {text}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
