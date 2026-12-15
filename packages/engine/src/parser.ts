import { parse as babelParse } from "@babel/parser";

import type { EngineError } from "./types.js";

export type Ast = ReturnType<typeof babelParse>;

export interface ParseResult {
  ast: Ast;
  errors: EngineError[];
}

// v2.1 (Phase 7.12) supports classes, async/await, and accessors, so those
// node types are no longer flagged. Generators/modules remain unsupported.
const UNSUPPORTED_TYPES = new Set([
  "YieldExpression",
  "ImportDeclaration",
  "ExportNamedDeclaration",
  "ExportDefaultDeclaration",
  "TaggedTemplateExpression",
  "MetaProperty",
]);

type BabelError = {
  loc?: { line?: number; column?: number } | null;
  message?: string;
};

const toEngineError = (error: BabelError, name: string): EngineError => ({
  name,
  message: error.message ?? "Syntax error",
  line: error.loc?.line ?? 1,
  column: error.loc?.column ?? 0,
});

const walk = (node: unknown, errors: EngineError[]): void => {
  if (node === null || typeof node !== "object") return;

  if (Array.isArray(node)) {
    for (const child of node) walk(child, errors);
    return;
  }

  const object = node as Record<string, unknown>;
  const type = object.type;

  if (typeof type === "string") {
    if (UNSUPPORTED_TYPES.has(type) || object.generator === true) {
      const loc = object.loc as {
        start?: { line?: number; column?: number };
      } | null;
      errors.push({
        name: "UnsupportedSyntax",
        message: `${type} is not supported by the engine`,
        line: loc?.start?.line ?? 1,
        column: loc?.start?.column ?? 0,
      });
      return;
    }
  }

  for (const value of Object.values(object)) {
    if (typeof value === "object" && value !== null) walk(value, errors);
  }
};

/** Parse source into a Babel AST with friendly, line/column-bearing errors. */
export function parse(source: string): ParseResult {
  const errors: EngineError[] = [];
  let ast: Ast;

  try {
    ast = babelParse(source, {
      sourceType: "script",
      errorRecovery: true,
      plugins: [],
    });
  } catch (error) {
    const babelError = error as BabelError;
    errors.push(toEngineError(babelError, "SyntaxError"));
    ast = babelParse("", { sourceType: "script" });
  }

  const recovered = (ast as unknown as { errors?: BabelError[] }).errors ?? [];
  for (const error of recovered)
    errors.push(toEngineError(error, "SyntaxError"));

  walk(ast, errors);
  return { ast, errors };
}
