# @jsflow/engine

A pure TypeScript AST interpreter for the JS Flow Visualizer. It runs in a Web Worker
in the browser and on the server for grading — no DOM and no Node-only APIs.

## Public API

```ts
import {
  run,
  createSandbox,
  grade,
  toLegacySteps,
  toEngineValue,
} from "@jsflow/engine";

const result = run("console.log(1 + 2);");
result.output; // [{ t: "number", v: 3 }]
result.events; // sequence-numbered EngineEvent[]
```

- `parse(source)` — Babel AST plus friendly, line/column-bearing errors.
- `run(source, options)` — run to completion into a `ProgramResult`.
- `createContext` / `interpret` — suspendable generator for pausing and breakpoints.
- `createSandbox` — context with only the builtin whitelist.
- `grade(result, tests)` — challenge assertions.
- `toLegacySteps(result)` — the old `{ steps, logs }` UI shape.
- `toEngineValue` / `fromEngineValue` — the serialisable boundary contract.

## Language scope (v2.1)

Declarations (`let`/`const`/`var`), arithmetic/comparison/logical/ternary, `typeof`,
template literals, `if/else`, `for`, `while`, `do…while`, `for…of`, `for…in`,
`break`/`continue`, `switch`, functions, arrows, closures, recursion, default and
rest parameters, spread, array/object destructuring with defaults and rest, computed
and shorthand properties, `try/catch/finally`/`throw`, `?.`, `??`, `**`, `new`, the
builtin whitelist (`console`, `Math`, `JSON`, `Object`, `Array`, `String`, `Number`,
`Boolean`, `parseInt`, `parseFloat`, `isNaN`, read-only `Date`).

Since v2.1 (Phase 7.12): **`class`/`extends`** (constructors, methods, `super(...)`,
`super.method()`, instance fields, statics), **`async`/`await`** over a deterministic
microtask queue drained between steps (rejections reach `try/catch` around the
`await`), and **getters/setters** in classes and object literals.

**Not supported:** generators, modules, JSX, tagged templates, `Proxy`/`Reflect`,
decorators, `Date` mutation, BigInt arithmetic, computed class members, and the
`Promise` constructor/`.then` surface (awaiting engine promises works; host
promises are not modelled). The parser flags unsupported constructs with an
explicit "not supported by the engine" error.

## Published deviations from real JavaScript

- `Date` is read-only and frozen — `new Date()` returns a tagged `{ t: "date", v: iso }` value.
- `Math.random` is not provided; `Date.now` is not exposed to sandboxed programs. The driver uses host `Date.now()` internally only to enforce the 5s timeout.
- Object entries are a plain JS object, so V8's integer-key-first ordering still applies; the engine does not normalise it.
- Loose equality (`==`, `!=`) uses the host operator on serialised values.
- Throw statements are reported through `ProgramResult.error` rather than crashing.
- The step budget (100,000 events) and timeout (5s) bound runaway programs.

These deviations are the contract; the oracle tests only assert agreement with
`node:vm` on the generated expression corpus, not on the whole language.
