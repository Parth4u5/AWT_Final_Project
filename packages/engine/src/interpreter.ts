import { builtins, callBuiltin } from "./builtins";
import { type EvalContext, evaluate } from "./expressions";
import { parse } from "./parser";
import { ScopeChain } from "./scopes";
import { execute, hoistVars } from "./statements";
import { Tracer } from "./tracer";
import type {
  EngineError,
  EngineEvent,
  EngineValue,
  ProgramResult,
} from "./types";
import { type AstNode, locationOf, type UserFunction } from "./types-internal";

const UNDEFINED: EngineValue = { t: "undefined" };

export interface RunOptions {
  maxSteps?: number;
  timeoutMs?: number;
  globals?: Record<string, EngineValue>;
}

export interface RunContext extends EvalContext {
  functions: Map<string, UserFunction>;
  steps: number;
  maxSteps: number;
  deadline: number;
}

const asEngineError = (
  error: unknown,
  location?: { line: number; column: number },
): EngineError => ({
  name: error instanceof Error ? error.name : "Error",
  message: error instanceof Error ? error.message : String(error),
  ...(location ?? {}),
});

function* callFunction(
  ctx: RunContext,
  callee: EngineValue,
  args: EngineValue[],
  line: number,
  column: number,
  receiver?: EngineValue | undefined,
): Generator<EngineEvent, EngineValue> {
  if (callee.t !== "function") throw new TypeError("Value is not callable");
  const fn = ctx.functions.get(callee.name);
  if (!fn) {
    if (callee.name.startsWith("console.")) {
      // One log event per argument, matching real console output.
      for (const arg of args.length > 0 ? args : [UNDEFINED]) {
        ctx.tracer.emit({
          type: "log",
          line,
          column,
          action: "Console output",
          value: arg,
          scope: ctx.scopes.snapshot(),
          stack: ctx.stack.slice(),
        });
      }
    }
    const builtinResult = yield* callBuiltin(callee.name, args, ctx, receiver);
    return builtinResult ?? UNDEFINED;
  }

  const previousScopes = ctx.scopes;
  // Share the captured scope so closures mutate persistent state across calls.
  ctx.scopes = fn.closure;
  ctx.scopes.push("function");
  hoistVars(fn.node.body as AstNode, ctx);

  try {
    const params = (fn.node.params ?? []) as AstNode[];
    for (let index = 0; index < params.length; index += 1) {
      const param = params[index]!;
      if (param.type === "RestElement") {
        const id = param.argument as AstNode;
        ctx.scopes.declare(
          id.name as string,
          { t: "array", items: args.slice(index) },
          "let",
          line,
        );
        continue;
      }
      if (param.type === "Identifier") {
        ctx.scopes.declare(
          param.name as string,
          args[index] ?? UNDEFINED,
          "let",
          line,
        );
      }
    }

    ctx.stack.push({ name: fn.name, line, scope: ctx.scopes.snapshot() });
    ctx.tracer.emit({
      type: "call",
      line,
      column,
      action: `Call ${fn.name}`,
      name: fn.name,
      stack: ctx.stack.slice(),
    });

    let value: EngineValue = UNDEFINED;
    const body = fn.node.body as AstNode;
    if (body.type === "BlockStatement") {
      // Execute statements directly so the function scope (with `let count`)
      // survives as the captured closure instead of being popped as a block.
      for (const statement of (body.body ?? []) as AstNode[]) {
        const completion = yield* execute(statement, ctx);
        if (completion.type === "return") {
          value = completion.value;
          break;
        }
        if (completion.type === "throw") {
          const thrown = completion.value;
          const error = new Error(
            thrown.t === "error"
              ? thrown.message
              : thrown.t === "string"
                ? thrown.v
                : thrown.t,
          );
          error.name = thrown.t === "error" ? thrown.name : "Error";
          throw error;
        }
      }
    } else {
      value = yield* evaluate(body, ctx);
    }

    ctx.tracer.emit({
      type: "return",
      line,
      column,
      action: `Return from ${fn.name}`,
      value,
      stack: ctx.stack.slice(),
    });
    return value;
  } finally {
    ctx.stack.pop();
    ctx.scopes = previousScopes;
  }
}

export function createContext(options: RunOptions = {}): RunContext {
  const events: EngineEvent[] = [];
  const scopes = new ScopeChain();
  const tracer = new Tracer(events);
  const timeoutMs = options.timeoutMs ?? 5000;

  const ctx: RunContext = {
    location: { line: 1, column: 0 },
    scopes,
    tracer,
    events,
    output: [],
    stack: [],
    globals: { ...builtins, ...(options.globals ?? {}) },
    functions: new Map(),
    steps: 0,
    maxSteps: options.maxSteps ?? 100_000,
    deadline: Date.now() + timeoutMs,
    call: (callee, args, line, column, receiver) =>
      callFunction(ctx, callee, args, line, column, receiver),
    tick: () => {
      ctx.steps += 1;
      if (ctx.steps > ctx.maxSteps || Date.now() > ctx.deadline) {
        const error = new Error("Execution limit reached") as Error & {
          line?: number | undefined;
          column?: number | undefined;
        };
        error.name = "ExecutionLimitError";
        error.line = ctx.location?.line;
        error.column = ctx.location?.column;
        throw error;
      }
    },
  };
  return ctx;
}

/** Suspendable interpreter: yields one event at a time, returns the final result. */
export function* interpret(
  ast: AstNode,
  ctx: RunContext,
): Generator<EngineEvent, ProgramResult> {
  const started = Date.now();
  let error: EngineError | undefined;

  try {
    const completion = yield* execute(ast, ctx);
    if (completion.type === "throw") {
      const thrown = completion.value;
      const line = locationOf(ast).line;
      error =
        thrown.t === "error"
          ? { name: thrown.name, message: thrown.message, line }
          : {
              name: "Error",
              message: String(thrown.t === "string" ? thrown.v : thrown.t),
              line,
            };
      ctx.tracer.emit({
        type: "error",
        line,
        column: 0,
        action: error.message,
        value: { t: "error", name: error.name, message: error.message },
      });
    }
  } catch (caught) {
    error = asEngineError(caught, ctx.location);
    const line = error.line ?? locationOf(ast).line;
    ctx.tracer.emit({
      type: "error",
      line,
      column: error.column ?? 0,
      action: error.message,
      value: { t: "error", name: error.name, message: error.message },
    });
  }

  return {
    events: ctx.events,
    output: ctx.output,
    globals: ctx.scopes.globalVariables(),
    error,
    stats: { steps: ctx.steps, durationMs: Date.now() - started },
  };
}

/** Run source to completion with a fresh context. */
export function run(source: string, options: RunOptions = {}): ProgramResult {
  const { ast, errors } = parse(source);
  const ctx = createContext(options);
  const generator = interpret(ast as unknown as AstNode, ctx);
  let step = generator.next();
  while (!step.done) step = generator.next();
  if (errors.length > 0 && !step.value.error) {
    step.value.error = { name: errors[0]!.name, message: errors[0]!.message };
  }
  return step.value;
}
