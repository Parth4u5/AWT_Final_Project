import { ScopeChain } from "./scopes.js";
import { fromEngineValue, toEngineValue } from "./serializer.js";
import type { Tracer } from "./tracer.js";
import type { CallFrame, EngineEvent, EngineValue } from "./types.js";
import {
  type AstNode,
  type EngineClass,
  locationOf,
  type SourceLocation,
  type UserFunction,
} from "./types-internal.js";

export interface EvalContext {
  location?: SourceLocation | undefined;
  scopes: ScopeChain;
  tracer: Tracer;
  events: EngineEvent[];
  output: EngineValue[];
  stack: CallFrame[];
  globals: Record<string, EngineValue>;
  functions?: Map<string, UserFunction> | undefined;
  /** v2.1 (Phase 7.12) runtime registries, initialized lazily. */
  classes?: Map<string, EngineClass> | undefined;
  thisValue?: EngineValue | undefined;
  classStack?: string[] | undefined;
  microtasks?: Array<Generator<EngineEvent, unknown>> | undefined;
  promiseWaiters?:
    Map<EngineValue, Array<Generator<EngineEvent, unknown>>> | undefined;
  fnCounter?: number | undefined;
  call: (
    callee: EngineValue,
    args: EngineValue[],
    line: number,
    column: number,
    receiver?: EngineValue | undefined,
  ) => Generator<EngineEvent, EngineValue>;
  tick: () => void;
}

const UNDEFINED_VALUE: EngineValue = { t: "undefined" };

const host = (value: EngineValue): unknown => fromEngineValue(value);
const tagged = (value: unknown): EngineValue => toEngineValue(value);

/** Marker yielded by `await` so the async driver can suspend the body. */
export interface AwaitMarker {
  __jsflowAwait: true;
  value: EngineValue;
}

export const isAwaitMarker = (value: unknown): value is AwaitMarker =>
  typeof value === "object" &&
  value !== null &&
  (value as { __jsflowAwait?: unknown }).__jsflowAwait === true;

/** Lazily initialize v2.1 registries on any EvalContext-shaped object. */
export function ensureEngineInfra(ctx: EvalContext): void {
  ctx.classes ??= new Map();
  ctx.microtasks ??= [];
  ctx.promiseWaiters ??= new Map();
  ctx.classStack ??= [];
  ctx.fnCounter ??= 0;
}

function nextFnName(ctx: EvalContext, base: string): string {
  ensureEngineInfra(ctx);
  ctx.fnCounter = (ctx.fnCounter ?? 0) + 1;
  return `${base}#${ctx.fnCounter}`;
}

type ClassMapKind =
  | "methods"
  | "getters"
  | "setters"
  | "staticMethods"
  | "staticGetters"
  | "staticSetters";

/** Walk a class + superclasses for a registered function name. */
function findInClassChain(
  ctx: EvalContext,
  className: string | null | undefined,
  key: string,
  kind: ClassMapKind,
): string | undefined {
  let current: string | null | undefined = className;
  while (current) {
    const info: EngineClass | undefined = ctx.classes?.get(current);
    if (!info) return undefined;
    const found = info[kind].get(key);
    if (found) return found;
    current = info.superClass;
  }
  return undefined;
}

const fnValue = (name: string): EngineValue => ({
  t: "function",
  name,
  arity: 0,
});

const propertyKey = (node: AstNode, ctx: EvalContext): string => {
  const keyNode = (node.property ?? node.key) as AstNode | undefined;
  if (node.computed === true) {
    const key = evaluateAll(keyNode!, ctx);
    return String(host(key));
  }
  const key = keyNode!;
  if (key.type === "Identifier") return key.name as string;
  if (key.type === "StringLiteral" || key.type === "NumericLiteral") {
    return String(key.value);
  }
  return String(key.type);
};

const memberValue = (object: EngineValue, key: string): EngineValue => {
  if (object.t === "error") {
    if (key === "name") return { t: "string", v: object.name };
    if (key === "message") return { t: "string", v: object.message };
    if (key === "stack")
      return { t: "string", v: `${object.name}: ${object.message}` };
    return { t: "undefined" };
  }
  if (object.t === "object") return object.entries[key] ?? { t: "undefined" };
  if (object.t === "array") {
    if (key === "length") return { t: "number", v: object.items.length };
    // Index/method lookup must run against the actual items, not a literal.
    const hostArray = fromEngineValue(object) as Record<string, unknown>;
    return tagged(hostArray[key]);
  }
  if (object.t === "string") {
    if (key === "length") return { t: "number", v: object.v.length };
    const hostString = object.v as unknown as Record<string, unknown>;
    return tagged(hostString[key]);
  }
  return { t: "undefined" };
};

/**
 * Member read honoring (in order): own data entries, own accessors,
 * class accessors/methods up the prototype chain, then statics for
 * class values. Getter invocation goes through ctx.call with the
 * object as receiver.
 */
function* evaluateMember(
  ctx: EvalContext,
  object: EngineValue,
  key: string,
  line: number,
  column: number,
): Generator<EngineEvent, EngineValue> {
  if (object.t === "object") {
    if (key in object.entries) return object.entries[key]!;
    const ownGet = object.accessors?.[key]?.get;
    if (ownGet)
      return yield* ctx.call(fnValue(ownGet), [], line, column, object);
    if (ctx.classes?.has(object.proto)) {
      const getter = findInClassChain(ctx, object.proto, key, "getters");
      if (getter)
        return yield* ctx.call(fnValue(getter), [], line, column, object);
      if (findInClassChain(ctx, object.proto, key, "setters"))
        return UNDEFINED_VALUE;
      const method = findInClassChain(ctx, object.proto, key, "methods");
      if (method) return fnValue(method);
    }
    return UNDEFINED_VALUE;
  }
  if (object.t === "function" && ctx.classes?.has(object.name)) {
    const staticGetter = findInClassChain(
      ctx,
      object.name,
      key,
      "staticGetters",
    );
    if (staticGetter)
      return yield* ctx.call(fnValue(staticGetter), [], line, column, object);
    let current: string | null | undefined = object.name;
    while (current) {
      const info: EngineClass | undefined = ctx.classes?.get(current);
      if (!info) break;
      if (info.statics.has(key)) return info.statics.get(key)!;
      current = info.superClass;
    }
    const staticMethod = findInClassChain(
      ctx,
      object.name,
      key,
      "staticMethods",
    );
    if (staticMethod) return fnValue(staticMethod);
    return UNDEFINED_VALUE;
  }
  return memberValue(object, key);
}

/**
 * Member write honoring setters (own, then class chain), then plain
 * storage. Mutates the target object's entries in place, matching the
 * reference semantics the rest of the engine (e.g. Array.push) uses.
 */
function* assignMember(
  ctx: EvalContext,
  object: EngineValue,
  key: string,
  value: EngineValue,
  line: number,
  column: number,
): Generator<EngineEvent, void> {
  const emitSet = () => {
    ctx.tracer.emit({
      type: "assign",
      line,
      column,
      action: `Set ${key}`,
      variable: key,
      value,
      scope: ctx.scopes.snapshot(),
    });
  };

  if (object.t === "object") {
    const ownSet = object.accessors?.[key]?.set;
    if (ownSet) {
      yield* ctx.call(fnValue(ownSet), [value], line, column, object);
      emitSet();
      return;
    }
    if (ctx.classes?.has(object.proto)) {
      const setter = findInClassChain(ctx, object.proto, key, "setters");
      if (setter) {
        yield* ctx.call(fnValue(setter), [value], line, column, object);
        emitSet();
        return;
      }
      const getterOnly =
        findInClassChain(ctx, object.proto, key, "getters") &&
        !(key in object.entries);
      if (getterOnly) return; // sloppy-mode silent failure, as in JS
    }
    object.entries[key] = value;
    emitSet();
    return;
  }

  if (object.t === "array") {
    const index = Number(key);
    if (Number.isInteger(index) && index >= 0) {
      while (object.items.length < index) object.items.push(UNDEFINED_VALUE);
      object.items[index] = value;
      emitSet();
    }
    return;
  }

  if (object.t === "function" && ctx.classes?.has(object.name)) {
    const staticSetter = findInClassChain(
      ctx,
      object.name,
      key,
      "staticSetters",
    );
    if (staticSetter) {
      yield* ctx.call(fnValue(staticSetter), [value], line, column, object);
      emitSet();
      return;
    }
    ctx.classes.get(object.name)!.statics.set(key, value);
    emitSet();
  }
}

/**
 * Normalize a ClassMethod/ObjectMethod to a FunctionExpression-shaped node.
 * This Babel version puts params/body directly on the method node.
 */
const methodFnNode = (member: AstNode): AstNode => {
  const value = member.value as AstNode | undefined;
  if (
    value &&
    (value.type === "FunctionExpression" ||
      value.type === "ArrowFunctionExpression")
  )
    return value;
  return {
    type: "FunctionExpression",
    params: member.params ?? [],
    body: member.body ?? null,
    async: member.async === true,
    generator: false,
    id: null,
    loc: member.loc,
  };
};

function staticKeyOf(node: AstNode): string {
  const keyNode = node.key as AstNode | undefined;
  if (!keyNode) return "";
  if (keyNode.type === "Identifier") return keyNode.name as string;
  return String(keyNode.value);
}

/**
 * Define a class from a ClassDeclaration/ClassExpression node (v2.1):
 * register methods/accessors/statics in the function + class tables,
 * bind the class name, and evaluate static fields. Generator because
 * static field initializers are arbitrary expressions.
 */
export function* defineClass(
  node: AstNode,
  ctx: EvalContext,
): Generator<EngineEvent, EngineClass> {
  const { line, column } = locationOf(node);
  ensureEngineInfra(ctx);
  const idNode = node.id as AstNode | null;
  const className =
    typeof idNode?.name === "string"
      ? (idNode.name as string)
      : `anonymous@${line}`;

  let superClass: string | null = null;
  const superNode = node.superClass as AstNode | null;
  if (superNode) {
    if (superNode.type === "Identifier") {
      superClass = superNode.name as string;
    } else {
      const superValue = yield* evaluate(superNode, ctx);
      if (superValue.t === "function") superClass = superValue.name;
    }
  }

  const info: EngineClass = {
    name: className,
    superClass,
    methods: new Map(),
    getters: new Map(),
    setters: new Map(),
    staticMethods: new Map(),
    staticGetters: new Map(),
    staticSetters: new Map(),
    statics: new Map(),
    fields: [],
  };
  ctx.classes!.set(className, info);

  // Bind before registering members so closures capture the class name.
  if (idNode) {
    ctx.scopes.declare(
      className,
      { t: "function", name: className, arity: 0 },
      "let",
      line,
    );
  }

  const body = node.body as AstNode | null;
  const members = (body?.body ?? []) as AstNode[];
  for (const member of members) {
    if (member.computed === true) continue; // computed keys: v2.1 subset
    const key = staticKeyOf(member);
    if (!key) continue;
    const isStatic = member.static === true;
    if (member.type === "ClassMethod") {
      const fnNode = methodFnNode(member);
      const kind = member.kind as string;
      const registeredName =
        kind === "constructor" && !isStatic
          ? `${className}.constructor`
          : kind === "get" || kind === "set"
            ? `${className}.${isStatic ? "static." : ""}${kind}.${key}`
            : isStatic
              ? `${className}.static.${key}`
              : `${className}.${key}`;
      ctx.functions?.set(registeredName, {
        name: registeredName,
        node: fnNode,
        closure: ctx.scopes.clone(),
        className,
        isAsync: fnNode.async === true,
      });
      if (kind === "constructor" && !isStatic) {
        info.constructorFnName = registeredName;
      } else if (kind === "get") {
        (isStatic ? info.staticGetters : info.getters).set(key, registeredName);
      } else if (kind === "set") {
        (isStatic ? info.staticSetters : info.setters).set(key, registeredName);
      } else {
        (isStatic ? info.staticMethods : info.methods).set(key, registeredName);
      }
    } else if (
      member.type === "ClassProperty" ||
      member.type === "PropertyDefinition"
    ) {
      const valueNode = (member.value as AstNode | null) ?? null;
      if (isStatic) {
        const value = valueNode
          ? yield* evaluate(valueNode, ctx)
          : UNDEFINED_VALUE;
        info.statics.set(key, value);
      } else {
        info.fields.push({ key, valueNode });
      }
    }
  }

  ctx.tracer.emit({
    type: "declare",
    line,
    column,
    action: `Define class ${className}`,
    variable: className,
    value: { t: "function", name: className, arity: 0 },
    scope: ctx.scopes.snapshot(),
  });
  return info;
}

function* evaluate(
  node: AstNode,
  ctx: EvalContext,
): Generator<EngineEvent, EngineValue> {
  const { line, column } = locationOf(node);
  ctx.location = { line, column };
  let result: EngineValue;

  switch (node.type) {
    case "NumericLiteral":
      result = { t: "number", v: Number(node.value) };
      break;
    case "StringLiteral":
      result = { t: "string", v: String(node.value) };
      break;
    case "BooleanLiteral":
      result = { t: "boolean", v: Boolean(node.value) };
      break;
    case "NullLiteral":
      result = { t: "null" };
      break;
    case "BigIntLiteral":
      result = { t: "bigint", v: String(node.value).replace(/n$/, "") };
      break;
    case "Identifier": {
      const name = node.name as string;
      if (name === "undefined") {
        result = { t: "undefined" };
        break;
      }
      if (name === "NaN") {
        result = { t: "number", v: Number.NaN };
        break;
      }
      if (name === "Infinity") {
        result = { t: "number", v: Number.POSITIVE_INFINITY };
        break;
      }
      try {
        result = ctx.scopes.lookup(name, line);
      } catch (error) {
        const fromGlobal = ctx.globals[name];
        if (!fromGlobal) throw error;
        result = fromGlobal;
      }
      break;
    }
    case "TemplateLiteral": {
      const quasis = node.quasis as Array<{
        value: { cooked?: string; raw: string };
      }>;
      const expressions = node.expressions as AstNode[];
      let text = "";
      for (let index = 0; index < quasis.length; index += 1) {
        text += quasis[index]!.value.cooked ?? quasis[index]!.value.raw;
        const expression = expressions[index];
        if (expression) {
          const value = yield* evaluate(expression, ctx);
          text += String(host(value));
        }
      }
      result = { t: "string", v: text };
      break;
    }
    case "UnaryExpression": {
      const operand = yield* evaluate(node.argument as AstNode, ctx);
      const value = host(operand);
      switch (node.operator) {
        case "-":
          result = tagged(-Number(value));
          break;
        case "+":
          result = tagged(Number(value));
          break;
        case "!":
          result = { t: "boolean", v: !value };
          break;
        case "~":
          result = tagged(~Number(value));
          break;
        case "typeof":
          result = { t: "string", v: typeof value };
          break;
        case "void":
          result = { t: "undefined" };
          break;
        default:
          result = { t: "undefined" };
      }
      break;
    }
    case "BinaryExpression": {
      const left = host(yield* evaluate(node.left as AstNode, ctx));
      const right = host(yield* evaluate(node.right as AstNode, ctx));
      result = tagged(binaryOperation(node.operator as string, left, right));
      break;
    }
    case "LogicalExpression": {
      const left = yield* evaluate(node.left as AstNode, ctx);
      const operator = node.operator as string;
      if (operator === "&&") {
        result = host(left)
          ? yield* evaluate(node.right as AstNode, ctx)
          : left;
      } else if (operator === "||") {
        result = host(left)
          ? left
          : yield* evaluate(node.right as AstNode, ctx);
      } else {
        const isNullish = left.t === "null" || left.t === "undefined";
        result = isNullish ? yield* evaluate(node.right as AstNode, ctx) : left;
      }
      break;
    }
    case "ConditionalExpression": {
      const test = yield* evaluate(node.test as AstNode, ctx);
      result = host(test)
        ? yield* evaluate(node.consequent as AstNode, ctx)
        : yield* evaluate(node.alternate as AstNode, ctx);
      break;
    }
    case "ArrayExpression": {
      const items: EngineValue[] = [];
      for (const element of (node.elements ?? []) as Array<AstNode | null>) {
        if (!element) {
          items.push({ t: "undefined" });
          continue;
        }
        if (element.type === "SpreadElement") {
          const spread = yield* evaluate(element.argument as AstNode, ctx);
          if (spread.t === "array") {
            // Tick periodically so huge spreads stay within the step budget.
            for (let i = 0; i < spread.items.length; i += 1000) {
              ctx.tick();
              items.push(...spread.items.slice(i, i + 1000));
            }
          }
          continue;
        }
        items.push(yield* evaluate(element, ctx));
      }
      result = { t: "array", items };
      break;
    }
    case "ObjectExpression": {
      const entries: Record<string, EngineValue> = {};
      const accessors: Record<string, { get?: string; set?: string }> = {};
      for (const property of (node.properties ?? []) as AstNode[]) {
        if (property.type === "SpreadElement") {
          const spread = yield* evaluate(property.argument as AstNode, ctx);
          if (spread.t === "object") {
            let copied = 0;
            for (const [key, value] of Object.entries(spread.entries)) {
              if (copied % 1000 === 0) ctx.tick();
              entries[key] = value;
              copied += 1;
            }
          }
          continue;
        }
        if (property.type === "ObjectMethod") {
          const key = propertyKey(property, ctx);
          const fnNode = methodFnNode(property);
          const kind = property.kind as string;
          const registeredName = nextFnName(ctx, `${key}.${kind}`);
          ctx.functions?.set(registeredName, {
            name: registeredName,
            node: fnNode,
            closure: ctx.scopes.clone(),
            isAsync: fnNode.async === true,
          });
          if (kind === "get") (accessors[key] ??= {}).get = registeredName;
          else if (kind === "set") (accessors[key] ??= {}).set = registeredName;
          else
            entries[key] = {
              t: "function",
              name: registeredName,
              arity: ((fnNode.params ?? []) as AstNode[]).length,
            };
          continue;
        }
        const key = propertyKey(property, ctx);
        const valueNode = (property.value ?? property.key) as AstNode;
        entries[key] = yield* evaluate(valueNode, ctx);
      }
      result =
        Object.keys(accessors).length > 0
          ? { t: "object", entries, proto: "Object", accessors }
          : { t: "object", entries, proto: "Object" };
      break;
    }
    case "MemberExpression":
    case "OptionalMemberExpression": {
      const object = yield* evaluate(node.object as AstNode, ctx);
      const objectValue = host(object);
      if (
        (objectValue === null || objectValue === undefined) &&
        node.type === "OptionalMemberExpression"
      ) {
        result = { t: "undefined" };
        break;
      }
      const key = propertyKey(node, ctx);
      result =
        objectValue == null
          ? { t: "undefined" }
          : yield* evaluateMember(ctx, object, key, line, column);
      break;
    }
    case "ThisExpression":
      result = ctx.thisValue ?? UNDEFINED_VALUE;
      break;
    case "Super": {
      const currentClass = ctx.classStack?.[ctx.classStack.length - 1] ?? null;
      const parentName = currentClass
        ? (ctx.classes?.get(currentClass)?.superClass ?? "")
        : "";
      result = { t: "object", entries: {}, proto: parentName };
      break;
    }
    case "AwaitExpression": {
      const awaited = yield* evaluate(node.argument as AstNode, ctx);
      // The async driver intercepts this marker, suspends the body, and
      // resumes with the settled value. In synchronous drains the yield
      // returns undefined, so fall back to the awaited value itself.
      const settled = (yield {
        __jsflowAwait: true,
        value: awaited,
      } as unknown as EngineEvent) as EngineValue | undefined;
      result =
        settled ??
        (awaited.t === "promise"
          ? (awaited.value ?? UNDEFINED_VALUE)
          : awaited);
      break;
    }
    case "ClassExpression": {
      const info = yield* defineClass(node, ctx);
      result = { t: "function", name: info.name, arity: 0 };
      break;
    }
    case "CallExpression":
    case "OptionalCallExpression": {
      const calleeNode = node.callee as AstNode;
      let receiver: EngineValue | undefined;
      let callee: EngineValue;
      let skipCall = false;
      if (calleeNode.type === "Super") {
        // super(args): invoke the parent constructor with the current this.
        const currentClass =
          ctx.classStack?.[ctx.classStack.length - 1] ?? null;
        const parentName = currentClass
          ? ctx.classes?.get(currentClass)?.superClass
          : null;
        const parentCtor = parentName
          ? ctx.classes?.get(parentName)?.constructorFnName
          : undefined;
        receiver = ctx.thisValue;
        if (parentCtor) {
          callee = fnValue(parentCtor);
        } else {
          callee = UNDEFINED_VALUE;
          skipCall = true; // e.g. derived class without explicit parent ctor
        }
      } else if (
        calleeNode.type === "MemberExpression" ||
        calleeNode.type === "OptionalMemberExpression"
      ) {
        const key = propertyKey(calleeNode, ctx);
        if ((calleeNode.object as AstNode).type === "Super") {
          // super.method(): look up on the parent, call with this receiver.
          receiver = ctx.thisValue ?? UNDEFINED_VALUE;
          const currentClass =
            ctx.classStack?.[ctx.classStack.length - 1] ?? null;
          const parentName = currentClass
            ? (ctx.classes?.get(currentClass)?.superClass ?? "")
            : "";
          const shim: EngineValue = {
            t: "object",
            entries: {},
            proto: parentName,
          };
          callee = yield* evaluateMember(ctx, shim, key, line, column);
        } else {
          receiver = yield* evaluate(calleeNode.object as AstNode, ctx);
          callee =
            receiver == null
              ? { t: "undefined" }
              : yield* evaluateMember(ctx, receiver, key, line, column);
        }
      } else {
        callee = yield* evaluate(calleeNode, ctx);
      }
      if (callee.t === "undefined" && node.type === "OptionalCallExpression") {
        result = { t: "undefined" };
        break;
      }
      const args: EngineValue[] = [];
      for (const argument of (node.arguments ?? []) as AstNode[]) {
        if (argument.type === "SpreadElement") {
          const spread = yield* evaluate(argument.argument as AstNode, ctx);
          if (spread.t === "array") args.push(...spread.items);
          continue;
        }
        args.push(yield* evaluate(argument, ctx));
      }
      result = skipCall
        ? UNDEFINED_VALUE
        : yield* ctx.call(callee, args, line, column, receiver);
      break;
    }
    case "AssignmentExpression": {
      const right = yield* evaluate(node.right as AstNode, ctx);
      const left = node.left as AstNode;
      if (left.type === "Identifier") {
        const name = left.name as string;
        if (node.operator === "=") {
          ctx.scopes.assign(name, right, line);
          ctx.tracer.emit({
            type: "assign",
            line,
            column,
            action: `Set ${name}`,
            variable: name,
            value: right,
            scope: ctx.scopes.snapshot(),
          });
        } else if (
          typeof node.operator === "string" &&
          node.operator.endsWith("=")
        ) {
          const operator = node.operator.slice(0, -1);
          const current = ctx.scopes.lookup(name, line);
          const updated = tagged(
            binaryOperation(operator, host(current), host(right)),
          );
          ctx.scopes.assign(name, updated, line);
          result = updated;
          break;
        }
      }
      if (
        left.type === "MemberExpression" ||
        left.type === "OptionalMemberExpression"
      ) {
        const object = yield* evaluate(left.object as AstNode, ctx);
        const key = propertyKey(left, ctx);
        let value = right;
        if (node.operator !== "=") {
          const current = yield* evaluateMember(ctx, object, key, line, column);
          const operator = (node.operator as string).slice(0, -1);
          value = tagged(binaryOperation(operator, host(current), host(right)));
        }
        yield* assignMember(ctx, object, key, value, line, column);
        result = value;
        break;
      }
      result = right;
      break;
    }
    case "UpdateExpression": {
      const argument = node.argument as AstNode;
      if (
        argument.type === "MemberExpression" ||
        argument.type === "OptionalMemberExpression"
      ) {
        const object = yield* evaluate(argument.object as AstNode, ctx);
        const key = propertyKey(argument, ctx);
        const prev = yield* evaluateMember(ctx, object, key, line, column);
        const updated = tagged(
          Number(host(prev)) + (node.operator === "++" ? 1 : -1),
        );
        yield* assignMember(ctx, object, key, updated, line, column);
        result = node.prefix === true ? updated : prev;
        break;
      }
      const previous = yield* evaluate(argument, ctx);
      const current = tagged(
        Number(host(previous)) + (node.operator === "++" ? 1 : -1),
      );
      if (argument.type === "Identifier")
        ctx.scopes.assign(argument.name as string, current, line);
      result = node.prefix === true ? current : previous;
      break;
    }
    case "FunctionExpression":
    case "ArrowFunctionExpression": {
      const id = node.id as AstNode | null;
      const name = typeof id?.name === "string" ? id.name : `anonymous@${line}`;
      ctx.functions?.set(name, {
        name,
        node,
        closure: ctx.scopes.clone(),
        isAsync: node.async === true,
      });
      result = {
        t: "function",
        name,
        arity: ((node.params ?? []) as AstNode[]).length,
      };
      break;
    }
    case "NewExpression": {
      const callee = node.callee as AstNode;
      const args: EngineValue[] = [];
      for (const argument of (node.arguments ?? []) as AstNode[]) {
        if (argument.type === "SpreadElement") {
          const spread = yield* evaluate(argument.argument as AstNode, ctx);
          if (spread.t === "array") args.push(...spread.items);
          continue;
        }
        args.push(yield* evaluate(argument, ctx));
      }
      const name = callee.type === "Identifier" ? (callee.name as string) : "";
      ensureEngineInfra(ctx);
      const calleeValue =
        callee.type === "Identifier" || callee.type === "Super"
          ? undefined
          : yield* evaluate(callee, ctx);
      const classNameToConstruct =
        name && ctx.classes!.has(name)
          ? name
          : calleeValue?.t === "function" && ctx.classes!.has(calleeValue.name)
            ? calleeValue.name
            : undefined;
      if (["Error", "TypeError", "ReferenceError"].includes(name)) {
        const message = args[0] ? String(host(args[0])) : "";
        result = { t: "error", name, message };
      } else if (classNameToConstruct) {
        const info = ctx.classes!.get(classNameToConstruct)!;
        const instance: EngineValue = {
          t: "object",
          entries: {},
          proto: classNameToConstruct,
        };
        // Field initializers run at construction, with this = instance,
        // before the constructor body (JS defines them in order there).
        const previousThis = ctx.thisValue;
        ctx.thisValue = instance;
        try {
          for (const field of info.fields) {
            const fieldValue = field.valueNode
              ? yield* evaluate(field.valueNode, ctx)
              : UNDEFINED_VALUE;
            if (instance.t === "object")
              instance.entries[field.key] = fieldValue;
          }
        } finally {
          ctx.thisValue = previousThis;
        }
        result = instance;
        if (info.constructorFnName) {
          const returned = yield* ctx.call(
            fnValue(info.constructorFnName),
            args,
            line,
            column,
            instance,
          );
          // A constructor returning an object overrides the new instance.
          if (returned.t === "object" || returned.t === "error")
            result = returned;
        }
      } else {
        result = { t: "object", entries: {}, proto: name || "Object" };
      }
      break;
    }
    default:
      result = { t: "undefined" };
  }

  assertValueBounded(result);

  ctx.tick();
  yield ctx.tracer.emit({
    type: "expression",
    line,
    column,
    action: `Evaluate ${node.type}`,
    value: result,
  });
  return result;
}

/**
 * Hard cap on any single value's size. The step budget alone cannot bound
 * memory: string-doubling (`s = s + s`) grows exponentially between ticks.
 * Exceeding the cap raises the same ExecutionLimitError family as the budget.
 */
const MAX_VALUE_SIZE = 100_000;

function assertValueBounded(value: EngineValue): void {
  const size =
    value.t === "string"
      ? value.v.length
      : value.t === "array"
        ? value.items.length
        : value.t === "object"
          ? Object.keys(value.entries).length
          : 0;
  if (size > MAX_VALUE_SIZE) {
    const error = new Error(
      "Execution limit reached: value too large",
    ) as Error & { name: string };
    error.name = "ExecutionLimitError";
    throw error;
  }
}

function binaryOperation(
  operator: string,
  left: unknown,
  right: unknown,
): unknown {
  const a = Number(left);
  const b = Number(right);
  switch (operator) {
    case "+":
      return (left as number) + (right as number);
    case "-":
      return a - b;
    case "*":
      return a * b;
    case "/":
      return a / b;
    case "%":
      return a % b;
    case "**":
      return a ** b;
    case "==":
      return left == right;
    case "!=":
      return left != right;
    case "===":
      return left === right;
    case "!==":
      return left !== right;
    case "<":
      return a < b;
    case ">":
      return a > b;
    case "<=":
      return a <= b;
    case ">=":
      return a >= b;
    case "&":
      return a & b;
    case "|":
      return a | b;
    case "^":
      return a ^ b;
    case "<<":
      return a << b;
    case ">>":
      return a >> b;
    case ">>>":
      return a >>> b;
    default:
      return undefined;
  }
}

export { evaluate };

/** Drain an expression generator to its final value (used by statements/tests). */
export function evaluateAll(node: AstNode, ctx: EvalContext): EngineValue {
  const generator = evaluate(node, ctx);
  let step = generator.next();
  while (!step.done) step = generator.next();
  return step.value;
}
