import { cloneEngineValue } from "./serializer.js";
import type { EngineValue, ScopeSnapshot } from "./types.js";

type ScopeKind = "global" | "function" | "block";
type DeclarationKind = "var" | "let" | "const";

interface Binding {
  value: EngineValue;
  kind: DeclarationKind;
  initialized: boolean;
  line: number;
}

interface Scope {
  kind: ScopeKind;
  bindings: Map<string, Binding>;
}

const UNDEFINED: EngineValue = { t: "undefined" };

/** Global → function → block scope chain with hoisting, TDZ and const safety. */
export class ScopeChain {
  private readonly scopes: Scope[] = [];

  constructor() {
    this.push("global");
  }

  push(kind: ScopeKind): void {
    this.scopes.push({ kind, bindings: new Map() });
  }

  pop(): void {
    if (this.scopes.length > 1) this.scopes.pop();
  }

  private current(): Scope {
    return this.scopes[this.scopes.length - 1]!;
  }

  private functionScope(): Scope {
    for (let index = this.scopes.length - 1; index >= 0; index -= 1) {
      const scope = this.scopes[index]!;
      if (scope.kind === "function" || scope.kind === "global") return scope;
    }
    return this.current();
  }

  private find(name: string): Binding | undefined {
    for (let index = this.scopes.length - 1; index >= 0; index -= 1) {
      const binding = this.scopes[index]!.bindings.get(name);
      if (binding) return binding;
    }
    return undefined;
  }

  /** Pre-register let/const names so reads before declaration hit TDZ. */
  prepare(names: readonly string[], kind: "let" | "const", line: number): void {
    for (const name of names) {
      this.current().bindings.set(name, {
        value: UNDEFINED,
        kind,
        initialized: false,
        line,
      });
    }
  }

  declare(
    name: string,
    value: EngineValue,
    kind: DeclarationKind,
    line: number,
  ): void {
    const scope = kind === "var" ? this.functionScope() : this.current();
    scope.bindings.set(name, { value, kind, initialized: true, line });
  }

  lookup(name: string, line: number): EngineValue {
    const binding = this.find(name);
    if (!binding) {
      throw new ReferenceError(`${name} is not defined (line ${line})`);
    }
    if (!binding.initialized) {
      throw new ReferenceError(
        `Cannot access '${name}' before initialization (line ${line})`,
      );
    }
    return binding.value;
  }

  assign(name: string, value: EngineValue, line: number): void {
    const binding = this.find(name);
    if (!binding) {
      throw new ReferenceError(`${name} is not defined (line ${line})`);
    }
    if (!binding.initialized) {
      throw new ReferenceError(
        `Cannot access '${name}' before initialization (line ${line})`,
      );
    }
    if (binding.kind === "const") {
      throw new TypeError(
        `Assignment to constant variable '${name}' (line ${line})`,
      );
    }
    binding.value = value;
  }

  /** Copy the chain so a function can capture its defining environment. */
  clone(): ScopeChain {
    const copy = new ScopeChain();
    copy.scopes.length = 0;
    for (const scope of this.scopes) {
      const bindings = new Map<string, Binding>();
      for (const [name, binding] of scope.bindings)
        bindings.set(name, { ...binding });
      copy.scopes.push({ kind: scope.kind, bindings });
    }
    return copy;
  }

  globalVariables(): Record<string, EngineValue> {
    const variables: Record<string, EngineValue> = {};
    for (const [name, binding] of this.scopes[0]!.bindings) {
      variables[name] = binding.value;
    }
    return variables;
  }

  snapshot(): ScopeSnapshot {
    let result: ScopeSnapshot | undefined;
    for (const scope of this.scopes) {
      const variables: Record<string, EngineValue> = {};
      for (const [name, binding] of scope.bindings) {
        // Freeze the value at snapshot time: later mutations of a shared
        // array/object must not rewrite earlier steps' scopes.
        variables[name] = cloneEngineValue(binding.value);
      }
      const next: ScopeSnapshot = {
        name: scope.kind,
        variables,
        parent: result,
      };
      result = next;
    }
    return result ?? { name: "global", variables: {} };
  }
}
