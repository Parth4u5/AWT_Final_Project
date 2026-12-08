# Multi-View Visualizer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Extend the workspace graph panel from a single flow chart to three views — Flow (existing), Call tree (recursion/backtracking state-space), and Data structure (auto-detected binary tree/BST, linked list, array) — with a smart suggestion chip.

**Architecture:** Pure derivation modules (`callTree.ts`, `structure.ts`) turn engine events / scope variables into React Flow nodes+edges with tidy layouts; `FlowGraph.tsx` gains tabs in its existing panel chrome (header, fullscreen, tip bar shared) and swaps datasets per view. Workspace passes cursor variables (latest scope snapshot, outermost-scope-wins) plus final globals.

**Tech Stack:** React 19, @xyflow/react, Tailwind v4, Vitest + Testing Library.

**Spec:** Approved in-session design (2026-12-08): three tabs, call tree from call/return events, data detection from `{value,left,right}` trees / `{value,next}` lists / arrays, suggestion chip after run, subtle 200–300ms entrances, reduced-motion safe.

## Global Constraints

- Existing Flow view behavior, exports (SVG/PNG), and `ring-2` current-node marker must not regress; existing tests stay green.
- No new dependencies. Animations limited to the existing CSS keyframe patterns; `prefers-reduced-motion` global rule must cover new motion.
- Variable detection is heuristic and honest: when nothing matches, Data tab shows an empty state, never a guessed picture.

## Review Focus

- Deep/wide trees (100+ nodes): layout must stay readable via pan/zoom/fit; cap derived nodes and say so.
- Cyclic object graphs (`a.next = a`): detector must terminate (visited-path guard).
- Cursor before any scope snapshot exists: Data view falls back to final globals, labelled as final.
- Call/return imbalance in error traces: tree builder must not crash or go negative depth.
- Multiple candidate variables: user can pick; default is the first tree-shaped, then list, then array.

---

### Task 1: Call-tree derivation

**Files:**

- Create: `apps/web/src/components/callTree.ts`
- Test: `apps/web/src/components/callTree.test.ts`

**Interfaces:**

- Consumes: `EngineEvent[]`, cursor `number`.
- Produces: `buildCallTreeData(events, cursor): { nodes, edges }` (React Flow, `type: "callStep"`), `describeCallTree(events): { calls, maxDepth, hasRecursion }` for the suggestion chip. Node data: `{ label, title, detail?, tip, state, depth }`.

- [x] Write failing tests: factorial-shaped event list yields a 4-deep chain; two sibling calls share a parent; return aligns children correctly; states done/active/upcoming by cursor; suggestion detects recursion.
- [x] Run tests — expect FAIL (module missing).
- [x] Implement tidy layout: x by leaf span, y by depth; parent from call stack tracking (call pushes, return pops, mismatches clamped).
- [x] Run tests — expect PASS.

### Task 2: Data-structure detection + graph builders

**Files:**

- Create: `apps/web/src/components/structure.ts`
- Test: `apps/web/src/components/structure.test.ts`

**Interfaces:**

- Consumes: `Record<string, EngineValue>` variables.
- Produces: `collectScopeVariables(scope): Record<string, EngineValue>` (outermost wins); `detectStructures(vars): DetectedStructure[]` where `DetectedStructure = { variable, kind: "tree"|"list"|"array", value: EngineValue }`; `buildDataGraphData(detected): { nodes, edges }` with path-stable ids (`root`, `root.left`, …), edge labels `L`/`R`/`next`, newest-node entrance animation class only.

- [x] Write failing tests: BST-shaped object detected as tree with 5 nodes and L/R edges; `{value,next}` chain detected as list; plain array detected; cycle terminates; plain object `{a:1}` not detected; collectScopeVariables prefers outermost.
- [x] Run tests — expect FAIL.
- [x] Implement detection (value-key ∈ value/val/data/key; tree child keys left/right or l/r holding object|null; list next key) + tidy tree layout, horizontal list layout.
- [x] Run tests — expect PASS.

### Task 3: Tabbed panel + suggestion chip

**Files:**

- Modify: `apps/web/src/components/FlowGraph.tsx` (tabs in chrome, view datasets, per-view tips, data variable picker)
- Modify: `apps/web/src/components/Workspace.tsx` (pass `variablesAtCursor` + `finalGlobals`)
- Test: extend `apps/web/src/components/FlowGraph.test.tsx`

**Interfaces:**

- Consumes: Task 1/2 builders; new optional props `scopeVariables?`, `finalGlobals?` on `FlowGraph`.
- Produces: tabs `Flow | Call tree | Data…` (`role="tablist"`), suggestion chip button that switches view, Data empty state, variable `<select>` when >1 candidate.

- [x] Write failing tests: tabs render; Call tree tab shows call nodes; suggestion chip appears for recursive trace and switches view; Data tab empty state when nothing detected.
- [x] Run tests — expect FAIL.
- [x] Implement: view state, dataset memo per view, camera behavior (flow/call: follow active; data: fit on node-count change), tip text per view.
- [x] Run full web tests + typecheck + lint — expect PASS.

### Task 4: Visual verification

- [x] Production build passes.
- [x] Browser-check factorial (call tree), BST insert (data tree grows), linked list, array program; screenshots at desktop + fullscreen; fix worst visual issue; re-check.
