import { describe, expect, it } from "vitest";

import { ScopeChain } from "./scopes";

const num = (v: number) => ({ t: "number" as const, v });

describe("scope chain", () => {
  it("keeps let block-scoped", () => {
    const scopes = new ScopeChain();
    scopes.declare("x", num(1), "let", 1);
    scopes.push("block");
    scopes.declare("y", num(2), "let", 2);
    scopes.pop();

    expect(scopes.lookup("x", 3)).toEqual(num(1));
    expect(() => scopes.lookup("y", 3)).toThrow(/not defined/);
  });

  it("hoists var to the nearest function scope", () => {
    const scopes = new ScopeChain();
    scopes.push("function");
    scopes.push("block");
    scopes.declare("v", num(1), "var", 2);
    scopes.pop();

    expect(scopes.lookup("v", 3)).toEqual(num(1));
  });

  it("enforces TDZ before declaration", () => {
    const scopes = new ScopeChain();
    scopes.prepare(["x"], "let", 1);

    expect(() => scopes.lookup("x", 2)).toThrow(/before initialization/);
    scopes.declare("x", num(5), "let", 3);
    expect(scopes.lookup("x", 4)).toEqual(num(5));
  });

  it("rejects reassignment of const", () => {
    const scopes = new ScopeChain();
    scopes.declare("c", num(1), "const", 1);

    expect(() => scopes.assign("c", num(2), 2)).toThrow(
      /assignment to constant/i,
    );
  });

  it("allows shadowing in inner scopes", () => {
    const scopes = new ScopeChain();
    scopes.declare("x", num(1), "let", 1);
    scopes.push("block");
    scopes.declare("x", num(2), "let", 2);

    expect(scopes.lookup("x", 3)).toEqual(num(2));
    scopes.pop();
    expect(scopes.lookup("x", 4)).toEqual(num(1));
  });
});
