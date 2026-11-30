import type { EngineValue } from "@jsflow/engine";

import { Button } from "./ui/button";
import { displayValue } from "./value-display";

interface WatchPanelProps {
  variables: Record<string, EngineValue>;
  watch: string[];
  onAdd: (name: string) => void;
  onRemove: (name: string) => void;
}

export function WatchPanel({ variables, watch, onRemove }: WatchPanelProps) {
  return (
    <section aria-label="Watched variables" className="text-xs">
      {watch.length === 0 ? (
        <p className="text-state-idle">No watched variables</p>
      ) : (
        <ul className="space-y-1 font-mono">
          {watch.map((name) => (
            <li key={name} className="flex items-center justify-between">
              <span>
                {name} = {displayValue(variables[name] ?? { t: "undefined" })}
              </span>
              <Button variant="ghost" size="sm" onClick={() => onRemove(name)}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
