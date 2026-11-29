# Phase 3 — UI/UX Rebuild Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the Phase 1 workspace shell into a polished, accessible visualizer that actually uses the Phase 2 engine: a CodeMirror editor, a live event-driven workspace with breakpoints, scope/call-stack/graph panels, and a real design system — while keeping the public pages honest.

**Architecture:** `apps/web` becomes a React Router v7 framework-mode app with file-based routes. The playground is a client island that loads the engine in a Web Worker; the driver owns playback, breakpoints and event cursors. All visual panels derive from the engine's `EngineEvent[]` via a single `PlaybackController`. CodeMirror and `@xyflow/react` are dynamically imported only when the playground opens. Public pages are SSR/prerendered. The Phase 1 legacy simulator is removed once the worker path is green.

**Tech Stack:** React 19, React Router v7 framework mode, CodeMirror 6 (`@codemirror/*`), `@xyflow/react`, Tailwind v4 `@theme`, Radix/shadcn-style primitives, `lucide-react`, `sonner`, Vitest + Testing Library, axe-core, size-limit.

**Spec:** [`docs/BUILD_LIST.md`](../../BUILD_LIST.md) §8 (Phase 3), §16 (design direction), §14 (anonymous wall), §4.2 (loader split), §19 (DoD).

## Global Constraints

- TDD: failing test first, minimal implementation, full suite green, ledger evidence.
- Memory management: event arrays are bounded by the engine's 100k step budget; the worker terminates on unmount; no retained subscriptions.
- Caching: CodeMirror, worker and graph chunks lazy-loaded; deterministic keys for any memoisation.
- No `any` in `apps/web/src`; strict TypeScript; a11y rules stay enabled (the Phase 1 rule disables are removed here).
- Accessibility: keyboard-only workspace, visible focus rings, ARIA live log, WCAG 2.1 AA, `prefers-reduced-motion`.
- Bundle budget: `size-limit` gate in CI; Lighthouse ≥ 90 target.

## Review Focus

1. **Engine-driven workspace** — a pasted function with a loop produces real events, scope/stack panels and breakpoints, not the regex simulator.
2. **Worker isolation** — a heavy program never freezes the UI; worker is terminated on unmount.
3. **Anonymous wall** — 5 free runs, modal, read-only but visible workspace; reset total.
4. **Accessibility** — axe clean; keyboard shortcuts work; reduced motion honoured.
5. **Marketing honesty** — no claim that loops/functions work in the UI until the engine path is wired.

---

## File Structure

```
apps/web/
├── app/routes.ts, app/root.tsx, app/routes/*.tsx   # framework mode
├── src/workspace/Playground.tsx, PlaybackController.ts, engine.worker.ts
├── src/components/editor/CodeEditor.tsx, fallback/TextAreaEditor.tsx
├── src/components/{VisualizerStage,ExecutionLog,ScopeInspector,CallStackPanel,FlowGraph,WatchPanel,Timeline,Toolbar,ErrorPanel}.tsx
├── src/components/ui/*                              # shadcn-style Radix primitives
├── src/styles/tokens.css                            # @theme tokens
└── tests/                                           # component + a11y tests
```

---

## Task 1: Design tokens, icons, toasts and dialogs (3.14, 3.15)

**Files:** `src/styles/tokens.css`, `src/components/ui/*`, `src/main.tsx`/`App.tsx`, package deps.
**Interfaces:** produces `Button`, `Dialog`, `AlertDialog`, `Tabs`, `Tooltip`, `Select`, `Accordion`, `Label`, `Slot`; `toast()` from sonner.

- [ ] RED: test that `alert(` / `confirm(` are absent from `src/`.
- [ ] Implement tokens + primitives; replace all alert/confirm call sites with toasts/AlertDialog.
- [ ] GREEN: tests + lint + typecheck. Commit `feat: add design system primitives`.

## Task 2: React Router framework mode and public routes (3.17, 3.22)

**Files:** `app/routes.ts`, `app/root.tsx`, `app/routes/{home,how-it-works,contact,docs,styleguide}.tsx`, `vite.config.ts`.

- [ ] RED: `Test-Path app/routes.ts` false.
- [ ] Configure framework plugin, file routes, prerender public pages; `/docs` and `/styleguide` routes.
- [ ] GREEN: build produces prerendered HTML; route tests pass. Commit.

## Task 3: Engine Web Worker + driver (3.12, 3.6)

**Files:** `src/workspace/engine.worker.ts`, `src/workspace/PlaybackController.ts`, `src/workspace/useEngine.ts`.
**Interfaces:** `PlaybackController` with `play()`, `pause()`, `step()`, `seek(index)`, `setSpeed()`, `subscribe()`.

- [ ] RED: worker test that `run(source)` returns `ProgramResult` and terminates.
- [ ] Implement worker message protocol `{ run, pause, step, seek }` and controller with 0.25×–instant speeds.
- [ ] GREEN: worker/controller tests. Commit.

## Task 4: CodeMirror editor + fallback + diagnostics (3.1, 3.2, 3.3)

**Files:** `src/components/editor/CodeEditor.tsx`, `TextAreaEditor.tsx`, `src/lib/engineLint.ts`, `src/lib/engineCompletion.ts`.

- [ ] RED: test that unsupported `class` is flagged with engine message and autocomplete excludes `async`.
- [ ] Lazy-load `@codemirror/*`, custom gutter for breakpoints, line decoration, one-dark theme restyled to tokens; textarea fallback.
- [ ] GREEN: editor tests. Commit.

## Task 5: Toolbar, timeline scrubber and log (3.5, 3.6, 3.13, 3.11)

**Files:** `src/components/{Toolbar,Timeline,ExecutionLog,ErrorPanel}.tsx`.

- [ ] RED: log renders typed values; keyboard shortcuts dispatch controller actions.
- [ ] Implement toolbar (run/step/speed/reset), scrubber, ARIA live log, inline error marker.
- [ ] GREEN: component tests. Commit.

## Task 6: Scope inspector, call stack, watch expressions (3.7, 3.8, 3.10)

**Files:** `src/components/{ScopeInspector,CallStackPanel,WatchPanel}.tsx`.

- [ ] RED: scope diff highlights changed variables; frame click seeks.
- [ ] Implement panels driven by `EngineEvent.scope/stack`.
- [ ] GREEN: tests. Commit.

## Task 7: Flow graph from event trace (3.9)

**Files:** `src/components/FlowGraph.tsx`.

- [ ] RED: graph has nodes/edges from a loop trace and active node follows playback.
- [ ] Lazy-load `@xyflow/react`; build dynamic trace; animate active node/edge.
- [ ] GREEN: graph tests. Commit.

## Task 8: Breakpoints and real stepping (3.4)

**Files:** gutter integration + controller pause/resume.

- [ ] RED: breakpoint at line 3 pauses before execution of that line; resume continues.
- [ ] Wire `interpret` generator pause/resume via worker messages.
- [ ] GREEN: breakpoint test. Commit.

## Task 9: Anonymous wall (3.16)

**Files:** `src/lib/anonymousRuns.ts`, `components/AnonymousWall.tsx`.

- [ ] RED: 6th run blocked; modal shown; read-only workspace still visible.
- [ ] Implement localStorage counter + modal with AI-tutor preview; respect reset policy.
- [ ] GREEN: tests. Commit.

## Task 10: Responsive + a11y + error boundaries (3.18, 3.19, 3.20)

- [ ] RED: axe reports violations on current workspace.
- [ ] Fix focus rings, ARIA live regions, reduced motion, stacking panels, route/workspace error boundaries.
- [ ] GREEN: axe zero violations; keyboard-only test. Commit.

## Task 11: Performance and bundle budget (3.21)

- [ ] RED: `size-limit` budget absent.
- [ ] Add route-level splitting, lazy worker/editor/graph, Sentry/analytics after first paint, size-limit CI gate.
- [ ] GREEN: budget passes. Commit.

## Task 12: Wire simulator to engine + remove legacy (3.1–3.12 integration)

- [ ] RED: workspace still imports legacy `simulateCodeFlow`.
- [ ] Replace with controller; remove legacy engine files; keep adapter exported for API consumers only.
- [ ] GREEN: full suite; beginner scenario test (loop + call stack + breakpoint). Commit.

---

## Phase 3 Gate

```powershell
pnpm typecheck; pnpm lint; pnpm test; pnpm test:coverage; pnpm build; pnpm check:docs; pnpm check:workspace; pnpm typecheck:vercel
# axe + size-limit + Lighthouse once those jobs land
```

Only after all pass — and the Vercel API 500 is resolved separately — is Phase 3 complete.
