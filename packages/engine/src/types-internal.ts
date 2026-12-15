import type { ScopeChain } from "./scopes.js";

/** A user function captured with its defining scope (a closure). */
export interface UserFunction {
  name: string;
  node: AstNode;
  closure: ScopeChain;
  /** True for `async function` / async methods (v2.1). */
  isAsync?: boolean;
  /** Owning class name for methods/accessors, when applicable. */
  className?: string;
}

/** A declared class: prototype chain, accessors, statics, and fields (v2.1). */
export interface EngineClass {
  name: string;
  superClass: string | null;
  constructorFnName?: string;
  /** key -> registered function name */
  methods: Map<string, string>;
  getters: Map<string, string>;
  setters: Map<string, string>;
  staticMethods: Map<string, string>;
  staticGetters: Map<string, string>;
  staticSetters: Map<string, string>;
  /** key -> eagerly evaluated static field value */
  statics: Map<string, import("./types.js").EngineValue>;
  fields: Array<{ key: string; valueNode: AstNode | null }>;
}

/** Minimal Babel AST node shape used internally by the interpreter. */
export interface AstNode {
  type: string;
  [key: string]: unknown;
}

export interface SourceLocation {
  line: number;
  column: number;
}

export const locationOf = (node: AstNode): SourceLocation => {
  const loc = node.loc as
    { start?: { line?: number; column?: number } } | null | undefined;
  return {
    line: loc?.start?.line ?? 1,
    column: loc?.start?.column ?? 0,
  };
};
