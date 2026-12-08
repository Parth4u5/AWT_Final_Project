import { describe, expect, it } from "vitest";

import { createContext, interpret, run } from "./interpreter";
import { parse } from "./parser";
import { fromEngineValue } from "./serializer";
import type { AstNode } from "./types-internal";

describe("generator interpreter", () => {
  it("evaluates recursive functions with a call stack", () => {
    const result = run(`
      function factorial(n) {
        if (n <= 1) return 1;
        return n * factorial(n - 1);
      }
      let answer = factorial(5);
    `);

    expect(result.error).toBeUndefined();
    expect(result.globals["answer"]).toEqual({ t: "number", v: 120 });
    expect(
      result.events.some(
        (event) => event.type === "call" && event.name === "factorial",
      ),
    ).toBe(true);
    expect(result.events.some((event) => event.type === "return")).toBe(true);
  });

  it("stamps call events with parameter names and argument values", () => {
    const result = run(`
      function factorial(n) {
        if (n <= 1) return 1;
        return n * factorial(n - 1);
      }
      let answer = factorial(5);
    `);

    const calls = result.events.filter((event) => event.type === "call");
    expect(calls).toHaveLength(5);
    expect(calls[0]?.params).toEqual(["n"]);
    expect(calls[0]?.args).toEqual([{ t: "number", v: 5 }]);
    expect(calls[1]?.args).toEqual([{ t: "number", v: 4 }]);
    expect(calls[4]?.args).toEqual([{ t: "number", v: 1 }]);
    // Frame scopes must carry the bound parameters, not an empty snapshot
    // taken before binding — the Scope panel reads them from call events.
    expect(calls[0]?.stack?.at(-1)?.scope.variables["n"]).toEqual({
      t: "number",
      v: 5,
    });
    expect(calls[1]?.stack?.at(-1)?.scope.variables["n"]).toEqual({
      t: "number",
      v: 4,
    });
    expect(calls[1]?.stack).toHaveLength(2);
  });

  it("snapshots mutable argument values at call time, not by reference", () => {
    const result = run(`
      function subsets(arr, i, cur, out) {
        if (i === arr.length) { out.push(cur.slice()); return; }
        cur.push(arr[i]);
        subsets(arr, i + 1, cur, out);
        cur.pop();
        subsets(arr, i + 1, cur, out);
      }
      let out = [];
      subsets([1], 0, [], out);
    `);

    const calls = result.events.filter((event) => event.type === "call");
    const curAtCall = calls.map((c) => fromEngineValue(c.args?.[2] as never));
    expect(curAtCall).toEqual([[], [1], []]);
    expect(fromEngineValue(result.globals["out"] as never)).toEqual([[1], []]);
  });

  it("keeps the global tree intact across recursive BST inserts", () => {
    const result = run(`
      function makeNode(v) { return { value: v, left: null, right: null }; }
      function insert(root, v) {
        if (root === null) return makeNode(v);
        if (v < root.value) root.left = insert(root.left, v);
        else root.right = insert(root.right, v);
        return root;
      }
      let root = null;
      root = insert(root, 10);
      root = insert(root, 5);
      root = insert(root, 15);
      root = insert(root, 3);
      root = insert(root, 7);
    `);

    expect(result.error).toBeUndefined();
    expect(fromEngineValue(result.globals["root"] as never)).toEqual({
      value: 10,
      left: {
        value: 5,
        left: { value: 3, left: null, right: null },
        right: { value: 7, left: null, right: null },
      },
      right: { value: 15, left: null, right: null },
    });
  });

  it("captures closures", () => {
    const result = run(`
      function makeCounter() {
        let count = 0;
        return function () { count++; return count; };
      }
      const next = makeCounter();
      let a = next();
      let b = next();
    `);

    expect(result.error).toBeUndefined();
    expect(result.globals["a"]).toEqual({ t: "number", v: 1 });
    expect(result.globals["b"]).toEqual({ t: "number", v: 2 });
  });

  it("can pause and resume at event boundaries", () => {
    const { ast } = parse("let x = 1; let y = 2;");
    const ctx = createContext();
    const generator = interpret(ast as unknown as AstNode, ctx);

    const first = generator.next();
    expect(first.done).toBe(false);
    expect(() => ctx.scopes.lookup("y", 1)).toThrow(/not defined/);

    let step = first;
    while (!step.done) step = generator.next();
    expect(step.value.globals["x"]).toEqual({ t: "number", v: 1 });
    expect(step.value.globals["y"]).toEqual({ t: "number", v: 2 });
  });

  it("records a friendly error for invalid programs", () => {
    const result = run("throw new Error('boom');");
    expect(result.error).toBeDefined();
    expect(result.events.some((event) => event.type === "error")).toBe(true);
  });
});
