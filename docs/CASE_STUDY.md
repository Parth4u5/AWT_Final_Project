# JS Flow Visualizer — Case Study

> **Status: complete through Phase 7 development (2026-12-06).** Sections were filled in as each phase
> landed, from real decisions and real numbers. The only remaining build-list item is production
> deployment (7.11), which is an operations step, not a code one.

## The problem

"Why didn't my code do what I expected?" is the most common question in every JavaScript classroom, and
the usual tooling answers it badly: the console shows final output, debuggers show state only to people
already fluent in debuggers, and print-statement archaeology doesn't scale past toy examples. JS Flow
Visualizer exists to show the _recording_ of a program — every assignment, branch, call, and log line —
in sync, scrub-able, and readable by someone who has never used a breakpoint.

## Why the regex simulator failed

The original app simulated execution with regular expressions over the source text. It broke in all the
ways text substitution breaks: identifiers inside strings and comments were "executed", nested calls and
block scoping had no representation at all, and there was no value model to show — only edited text.
Every fix for one construct silently broke another, because there was no program state to reason about.

## The event-stream design

Phase 2 replaced simulation with interpretation. `@babel/parser` produces an AST; a suspendable
generator interpreter (`packages/engine`) walks it and yields a typed `EngineEvent` per observable
action — assignment, branch, call, return, log, error — each carrying the line, column, and a scope
snapshot. Because execution is a generator, playback, stepping, and breakpoints are just cursor
movements over the recorded stream; the UI never re-runs code to show an earlier state. Values travel
as a tagged `EngineValue` union with an explicit serializer, which is also what makes server-side
grading and trace export safe: the wire format is data, never live objects or `eval`.

## Key decisions and trade-offs

### Phase 1 — the TypeScript migration (complete)

Phase 1 moved the existing JavaScript app into the monorepo without changing what it does. Three
decisions are worth recording because they traded short-term convenience for later safety:

- **Zod schemas are type-only in Phase 1.** `packages/shared` defines the request/response contract, but the
  Express controllers keep their existing hand-written validation. Moving validation onto Zod in the same
  commit would have changed user-visible error messages — exactly what a "no-op refactor" must not do.
  Phase 4 task 4.2 makes Zod the runtime validator once behaviour changes are allowed.
- **Raw TS source in dev, declarations for build.** `apps/web` aliases `packages/*` to their `src/index.ts`
  via Vite, so `pnpm dev` never needs a package build. `pnpm build` still emits `.d.ts` files with
  `tsc --emitDeclarationOnly`, giving the packages a real distribution contract without slowing the loop.
- **Characterization before correction.** The legacy regex engine is locked by tests that assert its exact
  quirks — a failed evaluation returns the expression text, control flow becomes a `noop`, and an empty
  source yields empty `steps`/`logs`. Those tests made the Phase 2 engine replacement a deliberate
  change rather than an accidental one.

What did **not** change: routes, status codes, error strings, the browser UI, and the anonymous behaviour.
The only visible differences are import specifiers (`react-router-dom` → `react-router`, per React Router v7)
and file extensions.

### Phase 2 — the engine (complete)

The interpreter is a generator over the AST with an explicit scope chain (Tier 1+2: block scopes,
closures over defining environments, hoisting rules for `var`/functions). Three choices mattered:

- **`@babel/parser` only — no traverse/generator/ecosystem.** The AST shapes the engine consumes are
  its own; pulling in traverse would have frozen us to its visitor model.
- **Step budget + value-size caps instead of a sandbox thread.** Every loop iteration and spread
  consumes budget, and oversized values are truncated at serialization time, so `while (true) {}` and
  `const a = [a]` both terminate with a named error instead of freezing the worker.
- **Characterization oracle tests.** An independent, deliberately naive second implementation in the
  test suite cross-checks semantics on generated programs, which is how member-indexing (`text[i]`,
  `nums[0]`) and `push`/`pop` mutation bugs were caught and pinned with regression tests.

### Phase 3 — the workspace UI (complete)

The playground is three synchronized views over one event stream (React Flow graph, scope/call-stack
inspector, execution log) driven by a playback controller in a Web Worker, so stepping costs a cursor
move, not a re-run. Two production findings came out of this phase: the editor's default highlight
palette fails contrast on the dark chrome theme (1.4:1), fixed with a custom bright palette; and
React Flow's white default controls are illegible on dark surfaces, fixed with scoped dark overrides.
The app also moved to React Router v7 framework mode with true streaming SSR (`renderToPipeableStream`)
after `renderToString` silently broke hydration — a reminder that "it renders" is not "it hydrates".

### Phase 4 — Backend v2 (complete)

Express gave way to Fastify 5 with Zod-validated contracts from `@jsflow/shared`. Auth is our own
session model: Argon2id password hashing, rotating refresh-token families with reuse detection (a
replayed token revokes the whole family), CSRF double-submit, per-route rate limits, RBAC, ban
enforcement, and an audit log for sensitive actions. The migration's lesson was credential hygiene at
the infrastructure level — a placeholder secret and a revoked Atlas credential marker both became
fail-fast boot errors rather than runtime surprises.

### Phase 5 — product depth (complete, 2026-12-05)

Phase 5 wired the modelled-but-unrouted layer: saved sessions with step deep
links, anonymous code sharing, server-graded challenges with XP/streaks, a
leaderboard, public profiles, and the remaining admin tabs (messages, audit,
challenges). Four decisions are worth recording:

- **The Session `language` field is stored as `lang`.** MongoDB's text index
  on sessions uses the default `language_override: "language"`, so any
  document carrying `language: "javascript"` is rejected on insert
  (error 17262, only once the index exists — which is why it hid until
  Atlas). The API DTO still exposes `language`; storage uses `lang`.
- **Grading bridges plain JSON to `EngineValue`.** Challenge tests are
  authored/stored as host JSON (`expected: [5, 0]`); `gradeSubmission`
  converts each expectation with the engine's own serializer before calling
  `grade()`, and engine errors (including the step-budget kill for
  `while (true) {}`) become a zero-score grade with a message, never a hang.
- **Function challenges ship with driver calls.** A bare `function sum(…)`
  produces no console output to grade, so starters include the driver
  `console.log(sum(2, 3))` lines; starter and solution differ only in the
  function body. All 10 seeded solutions were verified to score 1.0 and all
  starters 0 through the real grading bridge before seeding.
- **Seed content now syncs on re-seed.** Seed-owned content fields for
  examples/challenges are `$set` (split out of `$setOnInsert`, which MongoDB
  rejects when paths overlap), so improved tests/hints reach existing
  databases while stats and authorship are preserved.

Building the content also flushed out three Phase 2 engine bugs, fixed with
regression tests: `memberValue` indexed empty string/array literals instead
of the actual receiver (so `text[i]` and `nums[0]` were `undefined`),
`Array.push`/`pop` never mutated the tagged receiver, and string `indexOf`
was not dispatched. Engine coverage after the fixes: 92.2% lines.

What did not change: the anonymous 5-run wall (challenge submit and session
saving are account-only server-side), the engine's language scope, and the
Phase 4 session model.

### Phase 6 — the AI tutor (complete, 2026-12-05)

The tutor explains the exact step on screen: the request carries the code
window (±15 lines), the current engine event, the scope snapshot, and the
call stack, and the system prompt treats all of it — code comments included —
as inert data, never instructions. Answers stream over SSE from a server-side
proxy, are cached for 30 days keyed by `sha256(code+line+scope+mode+question)`,
and are rate-limited to 50/day per user. The endpoint is account-only, which
makes the tutor the strongest reason to register past the 5-run wall.

Two decisions diverged from the original build list, both the human partner's:

- **OpenRouter free models instead of paid Anthropic models.** The tutor runs
  on `baidu/ernie-5.5-flash-preview:free` (both tiers; env-overridable). The
  original picks were abandoned after live testing showed the reasoning-heavy
  free providers returning empty content (budget spent thinking) or 429s;
  ERNIE answered in ~2s with real content. Free upstreams are flaky, so the
  route silently retries once when an attempt produced no content and no
  deltas, and never caches empty or failed answers. (Update, Dec 2026 v3
  redeploy: OpenRouter withdrew the ERNIE `:free` variant; the default is
  now `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free`, verified live —
  see [DEPLOYMENT-FRESH.md](./DEPLOYMENT-FRESH.md).)
- **A `GET /tutor/status` endpoint** exists so the UI can hide the panel
  entirely when no key is configured, instead of showing a dead button.

Verified live: a real explain-step request against the free model streamed a
grounded answer ("Line 4 is just the closing brace…") with the scope/call-stack
context intact. UI is functional-only in this phase by design; the visual
redesign is a separate, later instruction.

### Phase 7 — portfolio polish & launch development (complete, 2026-12-06)

With the product complete, Phase 7 made it launchable: SEO metadata/JSON-LD/sitemap, env-gated
analytics with a real funnel (landing → first run → wall → register → save), session/trace/graph
export, Google/GitHub OAuth behind the same session model, a PWA with an offline playground fallback,
an embeddable `<jsflow-embed>` widget, an onboarding tour plus interactive lessons, side-by-side
comparison mode, English/Hindi chrome i18n, this documentation pass — and engine v2.1: classes with
`extends`/`super`, `async`/`await` over a deterministic microtask queue drained between steps, and
getter/setter accessors. The standing pattern from Phase 6 held throughout: anything needing a
credential (OAuth providers, analytics) is env-gated and hides itself when unconfigured, so the app
is never deployed with dead buttons. Deployment itself (7.11) is deliberately the human's final step.

## What I'd do differently

- **Browser audits earlier.** The Phase 3→7 layout and hydration bugs (a 600px content column on wide
  screens, raw `<link>` tags breaking hydration, unguarded framework routes) were all found by
  automated inspection — I would run that sweep after every phase, not at the end.
- **Worker-thread grading sooner.** In-process bounds work and are tested, but a worker thread would
  make the step budget a hard wall instead of a cooperative one.
- **The deferred list is now closed in-repo (2026-12-07):** tutor prompt delimiting (fence neutralization
  plus explicit data sections), SSE CRLF/EOF framing, dashboard stats via `/admin/stats` (the tab
  previously derived counts from a paginated user list), admin example-edit and role/ban UI, the
  public-profile page, XP levels (`100 × (level−1)²`, derived from stored XP — see
  `apps/web/src/lib/levels.ts`), deletion of the orphaned legacy `App.tsx`/`UserDashboard`/regex shim,
  env-gated Sentry wiring in both apps, and Lighthouse CI asserting measured floors (home performance
  89 → asserts 85; playground 78 → asserts 70; accessibility/best-practices/SEO ≥ 90). Still open:
  production deployment (7.11 — owner-run commands in `RUNBOOK.md`) and a playground performance pass
  to reach the aspirational mobile 90.

## Results (verifiable in this repo)

- Monorepo: pnpm + Turborepo, TypeScript throughout; CI on Node 22 + 24 (lint, typecheck, test, build,
  bundle budget) plus asserted Lighthouse CI scores and env-gated Sentry error tracking in both apps.
- Engine: suspendable interpreter with scope/call-stack fidelity, oracle-tested semantics, seeded
  challenge solutions verified through the real grading bridge (starters score 0, solutions 1.0).
- Product surface: anonymous sharing + 5-run funnel, sessions, graded challenges with XP/streaks,
  leaderboard, admin console, AI tutor on free-tier models, OAuth, PWA, embeds, export.
- Resume bullets: _Built a step-through JavaScript execution visualizer (custom AST interpreter
  emitting a typed event stream; React Flow trace graph; worker-based playback) with rotating-refresh
  session auth, server-graded challenges, and an SSE AI tutor on free-tier LLMs; shipped as a
  pnpm/Turborepo monorepo with full CI on Node 22/24._
