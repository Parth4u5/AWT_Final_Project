# JS Flow Visualizer — Case Study

> **Status: written alongside the code.** Sections are filled in as each phase lands, from real decisions
> and real numbers — never retro-fitted to look good after the fact. Headings without content are still
> placeholders for later phases.

## The problem

## Why the regex simulator failed

## The event-stream design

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
  deltas, and never caches empty or failed answers.
- **A `GET /tutor/status` endpoint** exists so the UI can hide the panel
  entirely when no key is configured, instead of showing a dead button.

Verified live: a real explain-step request against the free model streamed a
grounded answer ("Line 4 is just the closing brace…") with the scope/call-stack
context intact. UI is functional-only in this phase by design; the visual
redesign is a separate, later instruction.

## What I'd do differently
