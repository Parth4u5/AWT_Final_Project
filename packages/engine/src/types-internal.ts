import type { ScopeChain } from "./scopes";

/** A user function captured with its defining scope (a closure). */
export interface UserFunction {
  name: string;
  node: AstNode;
  closure: ScopeChain;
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
