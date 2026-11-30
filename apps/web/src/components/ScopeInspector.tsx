import type { EngineValue, ScopeSnapshot } from "@jsflow/engine";

import { displayValue } from "./value-display";

interface ScopeInspectorProps {
  scope: ScopeSnapshot | undefined;
  changed?: Set<string> | undefined;
}

export function ScopeInspector({ scope, changed }: ScopeInspectorProps) {
  if (!scope) return <p className="text-state-idle">No scopes yet</p>;

  const renderScope = (item: ScopeSnapshot, depth: number) => (
    <div key={`${item.name}-${depth}`} className="ml-[depth]">
      <div style={{ marginLeft: depth * 12 }}>
        <p className="text-accent text-xs font-semibold">{item.name}</p>
        <ul className="font-mono text-xs">
          {Object.entries(item.variables).map(([name, value]) => (
            <li
              key={name}
              className={
                changed?.has(name)
                  ? "text-state-branch-taken"
                  : "text-slate-300"
              }
            >
              {name} = {displayValue(value as EngineValue)}
            </li>
          ))}
        </ul>
      </div>
      {item.parent ? renderScope(item.parent, depth + 1) : null}
    </div>
  );

  return <div data-testid="scope-chain">{renderScope(scope, 0)}</div>;
}
