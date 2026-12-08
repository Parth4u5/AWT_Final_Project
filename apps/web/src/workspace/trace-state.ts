import type { CallFrame, EngineEvent, ScopeSnapshot } from "@jsflow/engine";

/**
 * The engine only attaches scope/stack snapshots to some event types
 * (declare/assign/log carry scope; call/return carry stack), so the
 * panels cannot read them from the current event alone. These helpers
 * derive the effective state at the cursor from the trace history:
 * the newest explicit snapshot wins, falling back to the newest stack
 * frame's scope (which carries the current call's parameters).
 */

export function latestScopeAt(
  events: EngineEvent[],
  cursor: number,
): ScopeSnapshot | undefined {
  for (let i = Math.min(cursor, events.length - 1); i >= 0; i--) {
    const scope = events[i]?.scope;
    if (scope) return scope;
  }
  return undefined;
}

/** Stack from the newest stack-bearing event at or before the cursor. */
export function stackAt(events: EngineEvent[], cursor: number): CallFrame[] {
  for (let i = Math.min(cursor, events.length - 1); i >= 0; i--) {
    const stack = events[i]?.stack;
    if (stack) return [...stack];
  }
  return [];
}

function hasAnyVariable(scope: ScopeSnapshot | undefined): boolean {
  let current = scope;
  while (current) {
    if (Object.keys(current.variables).length > 0) return true;
    current = current.parent;
  }
  return false;
}

/**
 * Scope to display at the cursor: newest explicit snapshot, else the
 * top stack frame's scope (parameters of the currently running call).
 */
export function scopeAtCursor(
  events: EngineEvent[],
  cursor: number,
): ScopeSnapshot | undefined {
  const explicit = latestScopeAt(events, cursor);
  if (explicit) return explicit;
  const frames = stackAt(events, cursor);
  const top = frames[frames.length - 1];
  return top && hasAnyVariable(top.scope) ? top.scope : undefined;
}
