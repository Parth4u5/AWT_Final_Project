import { builtins, callBuiltin } from "./builtins/index.js";
import {
  ensureEngineInfra,
  type EvalContext,
  evaluate,
  isAwaitMarker,
} from "./expressions.js";
import { parse } from "./parser.js";
import { ScopeChain } from "./scopes.js";
import { cloneEngineValue } from "./serializer.js";
import { execute, hoistVars } from "./statements.js";
import { Tracer } from "./tracer.js";
import type {
  EngineError,
  EngineEvent,
  EngineValue,
  ProgramResult,
} from "./types.js";
import {
  type AstNode,
  locationOf,
  type UserFunction,
} from "./types-internal.js";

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

type SegmentOutcome =
  | { kind: "done"; value: EngineValue }
  | { kind: "error"; error: unknown }
  | { kind: "await"; awaited: EngineValue };

type SegmentAction =
  | { type: "next"; value?: EngineValue | undefined }
  | { type: "throw"; error: Error };

type PromiseValue = Extract<EngineValue, { t: "promise" }>;

/**
 * Execute a user function's body. Assumes ctx.scopes/thisValue/classStack
 * and the stack frame are already installed by the caller (sync wrapper or
 * async segment driver); it hoists, binds params, emits call/return, and
 * runs statements until return/throw.
 */
function* executeBody(
  ctx: RunContext,
  fn: UserFunction,
  args: EngineValue[],
  line: number,
  column: number,
): Generator<EngineEvent, EngineValue> {
  hoistVars(fn.node.body as AstNode, ctx);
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

  // Refresh the top frame's scope now that parameters are bound: the frame
  // was pushed (in callFunction/driveSegment) with a pre-binding snapshot,
  // so without this the Scope panel would see empty variables for calls.
  const topFrame = ctx.stack[ctx.stack.length - 1];
  if (topFrame) topFrame.scope = ctx.scopes.snapshot();

  ctx.tracer.emit({
    type: "call",
    line,
    column,
    action: `Call ${fn.name}`,
    name: fn.name,
    params: params.map((param) => {
      if (param.type === "RestElement") {
        const id = param.argument as AstNode;
        return `...${(id.name as string) ?? "rest"}`;
      }
      if (param.type === "AssignmentPattern") {
        const left = param.left as AstNode;
        return (left.name as string) ?? "arg";
      }
      return (param.name as string) ?? "arg";
    }),
    args: args.map((arg) => cloneEngineValue(arg)),
    stack: ctx.stack.slice(),
  });

  let value: EngineValue = UNDEFINED;
  const body = fn.node.body as AstNode;
  if (body.type === "BlockStatement") {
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
}

/**
 * Async function call (v2.1): drives the body until it completes or hits an
 * `await`, then returns a pending promise immediately. Continuations are
 * queued as microtasks (or as waiters on a pending promise) and drained by
 * `interpret` after the synchronous stack unwinds — matching JS ordering:
 * synchronous caller code runs before awaited continuations.
 */
function* callAsyncFunction(
  ctx: RunContext,
  fn: UserFunction,
  args: EngineValue[],
  line: number,
  column: number,
  receiver: EngineValue | undefined,
): Generator<EngineEvent, EngineValue> {
  ensureEngineInfra(ctx);
  const promise: PromiseValue = {
    t: "promise",
    state: "pending",
    value: null,
    reason: "",
  };
  const callerScopes = ctx.scopes;
  const callerThis = ctx.thisValue;
  const callerClassStack = ctx.classStack;
  const fnScopes = fn.closure;
  fnScopes.push("function");
  const bodyGen = executeBody(ctx, fn, args, line, column);

  const reasonOf = (error: unknown): string =>
    error instanceof Error ? error.message : String(error);

  function flushWaiters(): void {
    const waiters = ctx.promiseWaiters!.get(promise) ?? [];
    ctx.promiseWaiters!.delete(promise);
    for (const waiter of waiters) ctx.microtasks!.push(waiter);
  }

  function settleFulfilled(value: EngineValue): void {
    if (promise.state !== "pending") return;
    if (value.t === "promise") {
      adopt(value);
      return;
    }
    promise.state = "fulfilled";
    promise.value = value;
    flushWaiters();
  }

  function settleRejected(reason: string): void {
    if (promise.state !== "pending") return;
    promise.state = "rejected";
    promise.reason = reason;
    flushWaiters();
  }

  function* adoptWhenSettled(
    inner: PromiseValue,
  ): Generator<EngineEvent, void> {
    if (inner.state === "rejected") settleRejected(inner.reason);
    else settleFulfilled(inner.value ?? UNDEFINED);
  }

  function adopt(inner: PromiseValue): void {
    if (inner.state === "fulfilled") settleFulfilled(inner.value ?? UNDEFINED);
    else if (inner.state === "rejected") settleRejected(inner.reason);
    else {
      const waiters = ctx.promiseWaiters!.get(inner) ?? [];
      waiters.push(adoptWhenSettled(inner));
      ctx.promiseWaiters!.set(inner, waiters);
    }
  }

  function* driveSegment(
    firstAction: SegmentAction,
  ): Generator<EngineEvent, SegmentOutcome> {
    let action = firstAction;
    for (;;) {
      ctx.scopes = fnScopes;
      ctx.thisValue = receiver;
      ctx.classStack = fn.className
        ? [...(callerClassStack ?? []), fn.className]
        : callerClassStack;
      ctx.stack.push({ name: fn.name, line, scope: fnScopes.snapshot() });
      let step: IteratorResult<EngineEvent, EngineValue>;
      try {
        step =
          action.type === "throw"
            ? bodyGen.throw(action.error)
            : bodyGen.next(action.value);
      } catch (caught) {
        ctx.stack.pop();
        ctx.scopes = callerScopes;
        ctx.thisValue = callerThis;
        ctx.classStack = callerClassStack;
        return { kind: "error", error: caught };
      }
      ctx.stack.pop();
      ctx.scopes = callerScopes;
      ctx.thisValue = callerThis;
      ctx.classStack = callerClassStack;
      action = { type: "next", value: undefined };
      if (step.done) return { kind: "done", value: step.value };
      const yielded: unknown = step.value;
      if (isAwaitMarker(yielded))
        return { kind: "await", awaited: yielded.value };
      yield step.value;
    }
  }

  function* resumeSegment(action: SegmentAction): Generator<EngineEvent, void> {
    const outcome = yield* driveSegment(action);
    if (outcome.kind === "done") settleFulfilled(outcome.value);
    else if (outcome.kind === "error") settleRejected(reasonOf(outcome.error));
    else scheduleContinuation(outcome.awaited);
  }

  function* resumeWhenSettled(
    settled: PromiseValue,
  ): Generator<EngineEvent, void> {
    if (settled.state === "rejected")
      yield* resumeSegment({
        type: "throw",
        error: new Error(settled.reason),
      });
    else
      yield* resumeSegment({
        type: "next",
        value: settled.value ?? UNDEFINED,
      });
  }

  function scheduleContinuation(awaited: EngineValue): void {
    if (awaited.t === "promise" && awaited.state === "pending") {
      const waiters = ctx.promiseWaiters!.get(awaited) ?? [];
      waiters.push(resumeWhenSettled(awaited));
      ctx.promiseWaiters!.set(awaited, waiters);
      return;
    }
    if (awaited.t === "promise" && awaited.state === "rejected") {
      ctx.microtasks!.push(
        resumeSegment({ type: "throw", error: new Error(awaited.reason) }),
      );
      return;
    }
    const value =
      awaited.t === "promise" ? (awaited.value ?? UNDEFINED) : awaited;
    ctx.microtasks!.push(resumeSegment({ type: "next", value }));
  }

  const outcome = yield* driveSegment({ type: "next", value: undefined });
  if (outcome.kind === "done") settleFulfilled(outcome.value);
  else if (outcome.kind === "error") settleRejected(reasonOf(outcome.error));
  else scheduleContinuation(outcome.awaited);
  return promise;
}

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

  if (fn.isAsync) {
    return yield* callAsyncFunction(ctx, fn, args, line, column, receiver);
  }

  ensureEngineInfra(ctx);
  const previousScopes = ctx.scopes;
  const previousThis = ctx.thisValue;
  const previousClassStack = ctx.classStack;
  // Share the captured scope so closures mutate persistent state across calls.
  ctx.scopes = fn.closure;
  ctx.scopes.push("function");
  ctx.thisValue = receiver;
  ctx.classStack = fn.className
    ? [...(previousClassStack ?? []), fn.className]
    : previousClassStack;

  ctx.stack.push({ name: fn.name, line, scope: ctx.scopes.snapshot() });
  try {
    // Execute statements directly so the function scope (with `let count`)
    // survives as the captured closure instead of being popped as a block.
    return yield* executeBody(ctx, fn, args, line, column);
  } finally {
    ctx.stack.pop();
    // Pop the function scope pushed for this call. Without this the shared
    // closure chain accumulates stale scopes whose bindings shadow the
    // current call's parameters on later calls (e.g. every other recursive
    // BST insert saw a previous call's `root` instead of its own).
    ctx.scopes.pop();
    ctx.scopes = previousScopes;
    ctx.thisValue = previousThis;
    ctx.classStack = previousClassStack;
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
    classes: new Map(),
    thisValue: undefined,
    classStack: [],
    microtasks: [],
    promiseWaiters: new Map(),
    fnCounter: 0,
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

  // Drain the microtask queue (async continuations) after the synchronous
  // stack unwinds — continuations may enqueue further microtasks.
  ensureEngineInfra(ctx);
  while (ctx.microtasks!.length > 0) {
    const continuation = ctx.microtasks!.shift()!;
    try {
      yield* continuation;
    } catch {
      // Continuation failures settle their own promises; nothing escapes.
    }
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
