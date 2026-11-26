import { ScopeChain } from "./scopes";
import { fromEngineValue, toEngineValue } from "./serializer";
import type { Tracer } from "./tracer";
import type { CallFrame, EngineEvent, EngineValue } from "./types";
import {
  type AstNode,
  locationOf,
  type SourceLocation,
  type UserFunction,
} from "./types-internal";

export interface EvalContext {
  location?: SourceLocation | undefined;
  scopes: ScopeChain;
  tracer: Tracer;
  events: EngineEvent[];
  output: EngineValue[];
  stack: CallFrame[];
  globals: Record<string, EngineValue>;
  functions?: Map<string, UserFunction> | undefined;
  call: (
    callee: EngineValue,
    args: EngineValue[],
    line: number,
    column: number,
    receiver?: EngineValue | undefined,
  ) => Generator<EngineEvent, EngineValue>;
  tick: () => void;
}

const host = (value: EngineValue): unknown => fromEngineValue(value);
const tagged = (value: unknown): EngineValue => toEngineValue(value);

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
  if (object.t === "object") return object.entries[key] ?? { t: "undefined" };
  if (object.t === "array") {
    return key === "length"
      ? { t: "number", v: object.items.length }
      : tagged(([] as unknown as Record<string, unknown>)[key]);
  }
  if (object.t === "string") {
    return key === "length"
      ? { t: "number", v: object.v.length }
      : tagged(("" as unknown as Record<string, unknown>)[key]);
  }
  return { t: "undefined" };
};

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
          if (spread.t === "array") items.push(...spread.items);
          continue;
        }
        items.push(yield* evaluate(element, ctx));
      }
      result = { t: "array", items };
      break;
    }
    case "ObjectExpression": {
      const entries: Record<string, EngineValue> = {};
      for (const property of (node.properties ?? []) as AstNode[]) {
        if (property.type === "SpreadElement") {
          const spread = yield* evaluate(property.argument as AstNode, ctx);
          if (spread.t === "object") Object.assign(entries, spread.entries);
          continue;
        }
        const key = propertyKey(property, ctx);
        const valueNode = (property.value ?? property.key) as AstNode;
        entries[key] = yield* evaluate(valueNode, ctx);
      }
      result = { t: "object", entries, proto: "Object" };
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
        objectValue == null ? { t: "undefined" } : memberValue(object, key);
      break;
    }
    case "CallExpression":
    case "OptionalCallExpression": {
      const calleeNode = node.callee as AstNode;
      let receiver: EngineValue | undefined;
      let callee: EngineValue;
      if (
        calleeNode.type === "MemberExpression" ||
        calleeNode.type === "OptionalMemberExpression"
      ) {
        receiver = yield* evaluate(calleeNode.object as AstNode, ctx);
        const key = propertyKey(calleeNode, ctx);
        callee =
          receiver == null ? { t: "undefined" } : memberValue(receiver, key);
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
      result = yield* ctx.call(callee, args, line, column, receiver);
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
      result = right;
      break;
    }
    case "UpdateExpression": {
      const argument = node.argument as AstNode;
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
      ctx.functions?.set(name, { name, node, closure: ctx.scopes.clone() });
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
        args.push(yield* evaluate(argument, ctx));
      }
      const name = callee.type === "Identifier" ? (callee.name as string) : "";
      if (["Error", "TypeError", "ReferenceError"].includes(name)) {
        const message = args[0] ? String(host(args[0])) : "";
        result = { t: "error", name, message };
      } else {
        result = { t: "object", entries: {}, proto: name || "Object" };
      }
      break;
    }
    default:
      result = { t: "undefined" };
  }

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
