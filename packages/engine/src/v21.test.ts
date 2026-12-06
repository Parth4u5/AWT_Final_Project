import { describe, expect, it } from "vitest";

import { run } from "./interpreter";
import { parse } from "./parser";
import type { EngineValue } from "./types";

const UNDEFINED: EngineValue = { t: "undefined" };

/** Console-log argument values in order, as plain JS scalars. */
function logsOf(source: string): unknown[] {
  const result = run(source);
  expect(result.error).toBeUndefined();
  return result.events
    .filter((event) => event.type === "log")
    .map((event) => {
      const value = event.value ?? UNDEFINED;
      if (value.t === "string" || value.t === "number" || value.t === "boolean")
        return value.v;
      return value.t;
    });
}

describe("engine v2.1 — parser", () => {
  it("no longer flags classes, async functions, or await as unsupported", () => {
    const { errors } = parse(
      "class A {}\nasync function f() { await g(); }\nconst o = { get x() { return 1; } };",
    );
    expect(errors.filter((e) => e.name === "UnsupportedSyntax")).toEqual([]);
  });
});

describe("engine v2.1 — classes", () => {
  it("supports constructor, methods, this, and field mutation", () => {
    const logs = logsOf(`
class Counter {
  constructor(start) { this.count = start; }
  inc() { this.count++; return this.count; }
}
const c = new Counter(5);
console.log(c.inc());
console.log(c.inc());
console.log(c.count);`);
    expect(logs).toEqual([6, 7, 7]);
  });

  it("supports extends, super(...) and super.method()", () => {
    const logs = logsOf(`
class Animal {
  constructor(name) { this.name = name; }
  speak() { return this.name + " makes a sound"; }
}
class Dog extends Animal {
  constructor(name) { super(name); this.good = true; }
  speak() { return this.name + " barks"; }
  describe() { return super.speak() + "!"; }
}
const d = new Dog("Rex");
console.log(d.speak());
console.log(d.describe());
console.log(d.name);
console.log(d.good);`);
    expect(logs).toEqual(["Rex barks", "Rex makes a sound!", "Rex", true]);
  });

  it("supports field initializers and statics", () => {
    const logs = logsOf(`
class Point {
  x = 1;
  static kind = "point";
  static origin() { return "0,0"; }
}
const p = new Point();
console.log(p.x);
console.log(Point.kind);
console.log(Point.origin());`);
    expect(logs).toEqual([1, "point", "0,0"]);
  });
});

describe("engine v2.1 — getters and setters", () => {
  it("invokes class accessors on read and write", () => {
    const logs = logsOf(`
class Box {
  constructor() { this._v = 3; }
  get value() { return this._v; }
  set value(v) { this._v = v * 2; }
}
const b = new Box();
console.log(b.value);
b.value = 10;
console.log(b.value);
console.log(b._v);`);
    expect(logs).toEqual([3, 20, 20]);
  });

  it("invokes object-literal accessors with the object as this", () => {
    const logs = logsOf(`
const o = {
  _x: 2,
  get x() { return this._x; },
  set x(v) { this._x = v + 1; }
};
console.log(o.x);
o.x = 10;
console.log(o.x);`);
    expect(logs).toEqual([2, 11]);
  });
});

describe("engine v2.1 — async/await", () => {
  it("suspends at await and resumes on the microtask queue, after sync code", () => {
    const logs = logsOf(`
async function later() { return 42; }
async function main() {
  const v = await later();
  console.log(v);
  console.log("main done");
}
console.log("start");
main();
console.log("after main call");`);
    expect(logs).toEqual(["start", "after main call", 42, "main done"]);
  });

  it("delivers async rejections to awaiting try/catch blocks", () => {
    const logs = logsOf(`
async function fail() { throw new Error("boom"); }
async function main() {
  try {
    await fail();
  } catch (e) {
    console.log(e.message);
  }
}
main();
console.log("queued");`);
    expect(logs).toEqual(["queued", "boom"]);
  });

  it("awaits in return statements", () => {
    const logs = logsOf(`
async function inner() { return 7; }
async function outer() { return await inner(); }
async function main() {
  const v = await outer();
  console.log(v);
}
main();`);
    expect(logs).toEqual([7]);
  });
});
