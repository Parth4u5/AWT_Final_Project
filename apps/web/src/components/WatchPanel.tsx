import type { EngineValue } from "@jsflow/engine";

import { cn } from "../lib/cn";
import { Button } from "./ui/button";
import { displayValue } from "./value-display";

interface WatchPanelProps {
  variables: Record<string, EngineValue>;
  watch: string[];
  onAdd: (name: string) => void;
  onRemove: (name: string) => void;
  /** Extra classes on the root tile (e.g. bento spans from Workspace). */
  className?: string;
}

export function WatchPanel({
  variables,
  watch,
  onRemove,
  className,
}: WatchPanelProps) {
  return (
    <section
      aria-label="Watched variables"
      className={cn(
        "rounded-tile shadow-tile border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 dark:shadow-none",
        className,
      )}
    >
      <h3 className="text-sm font-semibold">Watched variables</h3>
      {watch.length === 0 ? (
        <p className="text-state-idle mt-2 text-xs">
          No watched variables — values you pin here update live.
        </p>
      ) : (
        <ul className="mt-2 space-y-1 font-mono text-xs">
          {watch.map((name) => {
            const text = displayValue(variables[name] ?? { t: "undefined" });
            return (
              <li key={name} className="flex items-center justify-between">
                <span>
                  {name} ={" "}
                  <span key={text} className="scope-value-flash">
                    {text}
                  </span>
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onRemove(name)}
                >
                  Remove
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
