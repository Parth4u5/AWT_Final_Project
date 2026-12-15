import { defineClass, type EvalContext, evaluate } from "./expressions.js";
import type { EngineEvent, EngineValue } from "./types.js";
import { type AstNode, locationOf } from "./types-internal.js";

export type Completion =
  | { type: "normal" }
  | { type: "break" }
  | { type: "continue" }
  | { type: "return"; value: EngineValue }
  | { type: "throw"; value: EngineValue };

const NORMAL: Completion = { type: "normal" };
const UNDEFINED: EngineValue = { t: "undefined" };

const functionLike = new Set([
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
]);

/** Collect `var` names in a function body (excluding nested functions). */
export const hoistVars = (node: AstNode, ctx: EvalContext): void => {
  if (functionLike.has(node.type) && node !== undefined) return;
  if (node.type === "VariableDeclaration" && node.kind === "var") {
    for (const declarator of (node.declarations ?? []) as AstNode[]) {
      const id = declarator.id as AstNode;
      if (id.type === "Identifier") {
        ctx.scopes.declare(
          id.name as string,
          UNDEFINED,
          "var",
          locationOf(node).line,
        );
      }
    }
    return;
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) {
      for (const child of value) {
        if (child && typeof child === "object")
          hoistVars(child as AstNode, ctx);
      }
    } else if (value && typeof value === "object") {
      hoistVars(value as AstNode, ctx);
    }
  }
};

function* bindPattern(
  pattern: AstNode,
  value: EngineValue,
  kind: "let" | "const" | "var",
  line: number,
  ctx: EvalContext,
): Generator<EngineEvent, void> {
  if (pattern.type === "AssignmentPattern") {
    if (value.t === "undefined")
      value = yield* evaluate(pattern.right as AstNode, ctx);
    yield* bindPattern(pattern.left as AstNode, value, kind, line, ctx);
    return;
  }
  if (pattern.type === "Identifier") {
    const name = pattern.name as string;
    ctx.scopes.declare(name, value, kind, line);
    ctx.tracer.emit({
      type: "declare",
      line,
      column: 0,
      action: `Set ${name}`,
      variable: name,
      value,
      scope: ctx.scopes.snapshot(),
    });
    return;
  }
  if (pattern.type === "RestElement") {
    const id = pattern.argument as AstNode;
    if (id.type === "Identifier")
      ctx.scopes.declare(id.name as string, value, kind, line);
    return;
  }
  if (pattern.type === "ArrayPattern") {
    const items = value.t === "array" ? value.items : [];
    const elements = (pattern.elements ?? []) as Array<AstNode | null>;
    for (let index = 0; index < elements.length; index += 1) {
      const element = elements[index];
      if (!element) continue;
      if (element.type === "RestElement") {
        const id = element.argument as AstNode;
        if (id.type === "Identifier") {
          ctx.scopes.declare(
            id.name as string,
            { t: "array", items: items.slice(index) },
            kind,
            line,
          );
        }
        continue;
      }
      yield* bindPattern(element, items[index] ?? UNDEFINED, kind, line, ctx);
    }
    return;
  }
  if (pattern.type === "ObjectPattern") {
    const entries = value.t === "object" ? value.entries : {};
    const used = new Set<string>();
    for (const property of (pattern.properties ?? []) as AstNode[]) {
      if (property.type === "RestElement") {
        const rest: Record<string, EngineValue> = {};
        for (const [key, item] of Object.entries(entries)) {
          if (!used.has(key)) rest[key] = item;
        }
        yield* bindPattern(
          property.argument as AstNode,
          { t: "object", entries: rest, proto: "Object" },
          kind,
          line,
          ctx,
        );
        continue;
      }
      const keyNode = (property.key ?? property.argument) as AstNode;
      const key =
        keyNode.type === "Identifier"
          ? (keyNode.name as string)
          : String(keyNode.value);
      used.add(key);
      yield* bindPattern(
        (property.value ?? property.key) as AstNode,
        entries[key] ?? UNDEFINED,
        kind,
        line,
        ctx,
      );
    }
  }
}

function* declaration(
  node: AstNode,
  ctx: EvalContext,
): Generator<EngineEvent, void> {
  const kind = node.kind as "let" | "const" | "var";
  const line = locationOf(node).line;
  const names = ((node.declarations ?? []) as AstNode[])
    .map((d) => {
      const id = d.id as AstNode;
      return id.type === "Identifier" ? (id.name as string) : undefined;
    })
    .filter((name): name is string => typeof name === "string");
  if (kind !== "var") ctx.scopes.prepare(names, kind, line);

  for (const item of (node.declarations ?? []) as AstNode[]) {
    const id = item.id as AstNode;
    const value = item.init
      ? yield* evaluate(item.init as AstNode, ctx)
      : UNDEFINED;
    yield* bindPattern(id, value, kind, line, ctx);
  }
}

const truthy = (value: EngineValue): boolean => {
  switch (value.t) {
    case "undefined":
    case "null":
      return false;
    case "boolean":
      return value.v;
    case "number":
      return value.v !== 0 && !Number.isNaN(value.v);
    case "string":
      return value.v.length > 0;
    default:
      return true;
  }
};

export function* execute(
  node: AstNode,
  ctx: EvalContext,
): Generator<EngineEvent, Completion> {
  const { line, column } = locationOf(node);
  ctx.location = { line, column };

  switch (node.type) {
    case "File":
      return yield* execute(node.program as AstNode, ctx);

    case "Program": {
      hoistVars(node, ctx);
      for (const statement of (node.body ?? []) as AstNode[]) {
        const completion = yield* execute(statement, ctx);
        if (completion.type !== "normal") return completion;
      }
      return NORMAL;
    }

    case "VariableDeclaration":
      yield* declaration(node, ctx);
      return NORMAL;

    case "ExpressionStatement":
      yield* evaluate(node.expression as AstNode, ctx);
      return NORMAL;

    case "BlockStatement": {
      ctx.scopes.push("block");
      try {
        for (const statement of (node.body ?? []) as AstNode[]) {
          const completion = yield* execute(statement, ctx);
          if (completion.type !== "normal") return completion;
        }
        return NORMAL;
      } finally {
        ctx.scopes.pop();
      }
    }

    case "IfStatement": {
      const test = yield* evaluate(node.test as AstNode, ctx);
      const taken = truthy(test);
      ctx.tracer.emit({
        type: "branch",
        line,
        column,
        action: taken ? "Branch taken" : "Branch skipped",
        value: { t: "boolean", v: taken },
      });
      const branch = taken ? node.consequent : node.alternate;
      if (!branch) return NORMAL;
      return yield* execute(branch as AstNode, ctx);
    }

    case "ForStatement": {
      ctx.scopes.push("block");
      try {
        if (node.init) {
          if ((node.init as AstNode).type === "VariableDeclaration")
            yield* declaration(node.init as AstNode, ctx);
          else yield* evaluate(node.init as AstNode, ctx);
        }
        for (;;) {
          if (node.test && !truthy(yield* evaluate(node.test as AstNode, ctx)))
            break;
          ctx.tick();
          const completion = yield* execute(node.body as AstNode, ctx);
          if (completion.type === "break") return NORMAL;
          if (completion.type === "return" || completion.type === "throw")
            return completion;
          if (node.update) yield* evaluate(node.update as AstNode, ctx);
        }
        return NORMAL;
      } finally {
        ctx.scopes.pop();
      }
    }

    case "WhileStatement": {
      for (;;) {
        if (!truthy(yield* evaluate(node.test as AstNode, ctx))) break;
        ctx.tick();
        const completion = yield* execute(node.body as AstNode, ctx);
        if (completion.type === "break") return NORMAL;
        if (completion.type === "return" || completion.type === "throw")
          return completion;
      }
      return NORMAL;
    }

    case "DoWhileStatement": {
      for (;;) {
        ctx.tick();
        const completion = yield* execute(node.body as AstNode, ctx);
        if (completion.type === "break") return NORMAL;
        if (completion.type === "return" || completion.type === "throw")
          return completion;
        if (!truthy(yield* evaluate(node.test as AstNode, ctx))) break;
      }
      return NORMAL;
    }

    case "ForOfStatement": {
      ctx.scopes.push("block");
      try {
        const iterable = yield* evaluate(node.right as AstNode, ctx);
        if (iterable.t !== "array") return NORMAL;
        for (const item of iterable.items) {
          const left = node.left as AstNode;
          if (left.type === "VariableDeclaration") {
            // Each iteration creates a fresh mutable binding (as JS does for `for (const x of …)`).
            const declarations = (left.declarations ?? []) as AstNode[];
            const id = declarations[0]?.id as AstNode | undefined;
            if (id?.type === "Identifier") {
              ctx.scopes.declare(id.name as string, item, "let", line);
            }
          } else if (left.type === "Identifier") {
            ctx.scopes.assign(left.name as string, item, line);
          }
          ctx.tick();
          const completion = yield* execute(node.body as AstNode, ctx);
          if (completion.type === "break") return NORMAL;
          if (completion.type === "return" || completion.type === "throw")
            return completion;
        }
        return NORMAL;
      } finally {
        ctx.scopes.pop();
      }
    }

    case "SwitchStatement": {
      const discriminant = yield* evaluate(node.discriminant as AstNode, ctx);
      const cases = (node.cases ?? []) as AstNode[];
      let matched: AstNode | undefined;
      for (const entry of cases) {
        if (entry.test == null) continue;
        const caseValue = yield* evaluate(entry.test as AstNode, ctx);
        if (JSON.stringify(caseValue) === JSON.stringify(discriminant)) {
          matched = entry;
          break;
        }
      }
      matched ??= cases.find((entry) => entry.test == null);
      if (!matched) return NORMAL;
      const startIndex = cases.indexOf(matched);
      // JS switch falls through subsequent cases until break/return/throw.
      for (let index = startIndex; index < cases.length; index += 1) {
        for (const statement of (cases[index]!.consequent ?? []) as AstNode[]) {
          const completion = yield* execute(statement, ctx);
          if (completion.type === "break") return NORMAL;
          if (completion.type !== "normal") return completion;
        }
      }
      return NORMAL;
    }

    case "ForInStatement": {
      ctx.scopes.push("block");
      try {
        const object = yield* evaluate(node.right as AstNode, ctx);
        const keys = object.t === "object" ? Object.keys(object.entries) : [];
        for (const key of keys) {
          const left = node.left as AstNode;
          const declarationNode =
            left.type === "VariableDeclaration"
              ? ((left.declarations ?? []) as AstNode[])[0]
              : undefined;
          const pattern = (declarationNode?.id ?? left) as AstNode;
          yield* bindPattern(
            pattern,
            { t: "string", v: key },
            "let",
            line,
            ctx,
          );
          ctx.tick();
          const completion = yield* execute(node.body as AstNode, ctx);
          if (completion.type === "break") return NORMAL;
          if (completion.type === "return" || completion.type === "throw")
            return completion;
        }
        return NORMAL;
      } finally {
        ctx.scopes.pop();
      }
    }

    case "BreakStatement":
      return { type: "break" };
    case "ContinueStatement":
      return { type: "continue" };
    case "ReturnStatement": {
      const value = node.argument
        ? yield* evaluate(node.argument as AstNode, ctx)
        : UNDEFINED;
      return { type: "return", value };
    }
    case "ThrowStatement": {
      const value = yield* evaluate(node.argument as AstNode, ctx);
      return { type: "throw", value };
    }

    case "TryStatement": {
      const tryHandler = node.handler as AstNode | null;
      let completion: Completion = NORMAL;
      try {
        completion = yield* execute(node.block as AstNode, ctx);
      } catch (caught) {
        // Host errors raised while evaluating the block (including await
        // rejections resumed via generator.throw) behave like JS throws
        // for catch purposes — except the engine's own execution limit,
        // which always aborts the program.
        const isLimit =
          caught instanceof Error && caught.name === "ExecutionLimitError";
        if (!tryHandler || isLimit) throw caught;
        completion = {
          type: "throw",
          value:
            caught instanceof Error
              ? { t: "error", name: caught.name, message: caught.message }
              : { t: "string", v: String(caught) },
        };
      }
      const handler = node.handler as AstNode | null;
      if (completion.type === "throw" && handler) {
        ctx.scopes.push("block");
        try {
          const param = handler.param as AstNode | null;
          if (param?.type === "Identifier") {
            ctx.scopes.declare(
              param.name as string,
              completion.value,
              "let",
              line,
            );
          }
          completion = yield* execute(handler.body as AstNode, ctx);
        } finally {
          ctx.scopes.pop();
        }
      }
      const finalizer = node.finalizer as AstNode | null;
      if (finalizer) {
        const finalCompletion = yield* execute(finalizer, ctx);
        if (finalCompletion.type !== "normal") return finalCompletion;
      }
      return completion;
    }

    case "FunctionDeclaration": {
      const id = node.id as AstNode;
      const name = id.name as string;
      ctx.scopes.declare(
        name,
        {
          t: "function",
          name,
          arity: ((node.params ?? []) as AstNode[]).length,
        },
        "var",
        line,
      );
      // Register AFTER declaring so the closure contains its own name (recursion).
      ctx.functions?.set(name, {
        name,
        node,
        closure: ctx.scopes.clone(),
        isAsync: node.async === true,
      });
      return NORMAL;
    }

    case "ClassDeclaration":
      yield* defineClass(node, ctx);
      return NORMAL;

    default:
      return NORMAL;
  }
}

/** Drain a statement/program generator to its completion. */
export function executeAll(node: AstNode, ctx: EvalContext): Completion {
  const generator = execute(node, ctx);
  let step = generator.next();
  while (!step.done) step = generator.next();
  return step.value;
}
