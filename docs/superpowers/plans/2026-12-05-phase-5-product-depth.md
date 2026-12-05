# Phase 5 — Product Depth Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task in this session (the human partner chose native execution: "just start"). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wire the already-modelled product layer — saved sessions with deep links, server-graded challenges with XP/streaks/leaderboard, public profiles, and the remaining admin console — behind the Phase 4 API and into the web UI (BUILD_LIST §10, tasks 5.1–5.12).

**Architecture:** `packages/shared` gains sessions/challenges/progress/leaderboard Zod contracts (the same schemas validate Fastify requests and type the web client). New Fastify routers (`sessionRoutes`, `challengeRoutes`, `progressRoutes`, `leaderboardRoutes`) follow the existing exampleRoutes pattern (ZodTypeProvider, RBAC preHandlers, audit logging, serializers). Challenge submission runs the sandboxed `@jsflow/engine` **server-side** (step budget + timeout from `run()` options) and grades with `grade()` after bridging stored plain-JSON test expectations to `EngineValue` via `toEngineValue`. The web app adds typed API clients, save/share controls in `Workspace`, challenge + leaderboard pages, dashboard sections, and admin tabs; no new dependencies beyond the existing `@jsflow/engine` workspace link in `apps/api`.

**Tech Stack:** TypeScript 5.9, Fastify 5 + `fastify-type-provider-zod`, Mongoose 9, Zod 4, React 19 + React Router framework mode, Vitest 3 + `mongodb-memory-server`, `nanoid` slugs (already an api dependency).

**Spec:** `docs/BUILD_LIST.md` §10 (tasks 5.1–5.12), §13 (data model), §15 (API surface). Existing assets this plan builds on: `Session`/`Challenge`/`Progress`/`Rating` models, engine `run()`/`grade()`/`toEngineValue`, examples rate API (5.7 API half done in Phase 4), contact pipeline (5.9 done in Phase 4).

## Global Constraints

- pnpm 10 workspaces + catalogs; shared dependency versions only via `catalog:`.
- `strict` + `noUncheckedIndexedAccess` everywhere; zero `any` in `src/` (ESLint-enforced).
- Every request/response body and query is a Zod schema from `packages/shared`; types are `z.infer`, never hand-written DTOs.
- Auth: access token in memory (client), rotating refresh cookie (server); state-changing requests carry the double-submit CSRF token — the existing `apiRequest` helper already does this, reuse it.
- `packages/engine` stays pure TS (no DOM/Node APIs) so the same code grades on the server.
- One test runner (Vitest); API integration tests use `mongodb-memory-server` + `app.inject` (see `apps/api/src/__tests__/api.integration.test.ts`).
- Quality gates per task: `tsc --noEmit` in the touched package, `eslint .`, package `vitest run`. Final gate: all packages + `react-router build`.
- Commits are conventional (`feat:`, `test:`, `docs:`) but this branch's Phase 4 work is still uncommitted; commit only if the human partner asks.

## Review Focus

1. **Hostile/accidental infinite-loop submissions** — server grading must return a failed grade via the engine step budget/timeout, never hang the request. (Task 5 test: `while (true) {}` submission.)
2. **Private session leakage** — another user's private session must 404 by slug and by id for GET/PATCH/DELETE/fork; public sessions increment `stats.views` once per GET. (Task 4 tests.)
3. **Double XP** — submitting a correct solution twice (or racing submits) awards `challenge.xp` exactly once; `Progress` unique `[user, challenge]` index is the guard. (Task 5 test.)
4. **Stale deep links** — a session saved under a different `engineVersion` opens at the code only (step ignored), never crashes or seeks into a foreign event stream. (Task 8/9 behavior + Task 4 schema round-trip.)
5. **Plain-JSON test expectations** — stored `expected` values (numbers, strings, arrays, objects) bridge to `EngineValue` so `global-equals` on an array global and `output-equals` on printed numbers both compare correctly. (Task 5 unit + integration tests.)

---

## File Structure

**Create:**

- `packages/shared/src/sessions.ts` — session DTO, create/update bodies, responses, list query.
- `packages/shared/src/challenges.ts` — challenge DTO (no solution), admin create/update bodies, submit body/result, progress DTO, leaderboard entry/response, public profile schema.
- `apps/api/src/routes/sessionRoutes.ts` — `/api/sessions` CRUD + fork.
- `apps/api/src/routes/challengeRoutes.ts` — `/api/challenges` list/detail/submit + admin CRUD.
- `apps/api/src/routes/progressRoutes.ts` — `/api/progress` (mine).
- `apps/api/src/routes/leaderboardRoutes.ts` — `/api/leaderboard`.
- `apps/api/src/utils/streak.ts` — `$setWindowFields` island aggregation + pure `computeStreaks(days, today)` helper.
- `apps/api/src/utils/gradeSubmission.ts` — plain-JSON `ChallengeTest[]` → engine `TestAssertion[]` bridge + `run()` wrapper.
- `apps/api/src/__tests__/phase5.integration.test.ts` — sessions/challenges/progress/leaderboard/profile coverage.
- `apps/web/src/api/sessionsApi.ts`, `apps/web/src/api/challengesApi.ts` — typed clients over `apiRequest`.
- `apps/web/app/routes/challenges.tsx`, `apps/web/app/routes/challenge-detail.tsx`, `apps/web/app/routes/leaderboard.tsx` — framework routes.
- `apps/web/src/pages/Challenges.tsx`, `apps/web/src/pages/ChallengeDetail.tsx`, `apps/web/src/pages/Leaderboard.tsx` — page components.
- `apps/web/src/lib/share-link.ts` — base64url encode/decode for anonymous sharing (+ test).

**Modify:**

- `packages/engine/package.json` — version `2.0.0`, `exports: { ".": "./src/index.ts" }` (mirrors shared).
- `packages/engine/src/index.ts` — export `ENGINE_VERSION = "2.0.0"`.
- `packages/shared/src/index.ts` — export the two new modules.
- `apps/api/package.json` — add `"@jsflow/engine": "workspace:*"`.
- `apps/api/tsconfig.json`, `apps/api/tsconfig.vercel.json` — path alias `@jsflow/engine` → `../../packages/engine/src/index.ts` (mirrors shared).
- `apps/api/src/plugins/rbac.ts` — add `challenges:write` / `challenges:delete` permissions (moderator: write; admin: both).
- `apps/api/src/models/Progress.ts` — add `xpEarned: number` (default 0, set on first solve; leaderboard sums this).
- `apps/api/src/models/serializers.ts` — `toSessionDto`, `toChallengeDto` (solution only for author/admin view), `toProgressDto`.
- `apps/api/src/routes/userRoutes.ts` — add `GET /:id/profile` (public, no email).
- `apps/api/src/app.ts` — register the four new routers.
- `scripts/seed-core.ts` — challenge `solutionCode`/`tests`/`hints`, function-challenge starters gain driver `console.log` calls, examples get real `expectedOutput`.
- `scripts/seed-upsert.ts` — content collections (`challenges`, `examples`) also `$set` seed-owned fields on re-seed (so Atlas copies gain tests), preserving stats.
- `apps/web/src/components/Workspace.tsx` — props `initialCode?`, `initialStep?`, `onCodeChange?`; Save-session + Share-anonymous controls (signed-in only for Save).
- `apps/web/app/routes/playground.tsx` — read `?code=` / `?session=&step=`, fetch session, pass props.
- `apps/web/app/routes.ts` — add `challenges`, `challenges/:slug`, `leaderboard`.
- `apps/web/src/components/Navbar.tsx` — Challenges + Leaderboard links.
- `apps/web/src/pages/UserDashboard.tsx` — stats row (XP/streak/solved), My Sessions section (open/fork/delete/public toggle), My Progress list, star-rating buttons on example cards.
- `apps/web/src/pages/AdminDashboard.tsx` — add `messages`, `audit`, `challenges` tabs (inbox + status change, audit log list, challenge CRUD).
- `apps/web/src/api/adminApi.ts` — add challenge + message-status client calls if missing (check first).

---

### Task 1: Engine version + api↔engine wiring

**Files:**

- Modify: `packages/engine/package.json`, `packages/engine/src/index.ts`
- Modify: `apps/api/package.json`, `apps/api/tsconfig.json`, `apps/api/tsconfig.vercel.json`

**Interfaces:**

- Produces: `ENGINE_VERSION: string = "2.0.0"` exported from `@jsflow/engine`; `import { run, grade, toEngineValue } from "@jsflow/engine"` typechecks and resolves under `tsx`/Vitest in `apps/api`.

- [ ] **Step 1:** Bump engine `version` to `2.0.0`, add `exports`, export `ENGINE_VERSION` from `index.ts`.
- [ ] **Step 2:** Add `@jsflow/engine: workspace:*` to api dependencies + both tsconfig path aliases; run `corepack pnpm install` at root.
- [ ] **Step 3:** Verify: `tsc --noEmit` in `packages/engine` and `apps/api`; `node -e` smoke via tsx importing `@jsflow/engine` from `apps/api` prints `2.0.0`.

### Task 2: Shared contracts (sessions, challenges, progress, leaderboard, profile)

**Files:**

- Create: `packages/shared/src/sessions.ts`, `packages/shared/src/challenges.ts`
- Modify: `packages/shared/src/index.ts` (export both; keep `challengeTestSchema` in `anon.ts` and re-use its type here)
- Test: `packages/shared/src/index.test.ts` (extend only if it enumerates exports)

**Interfaces:**

- Produces (exact names later tasks use):
  - `sessionStatsSchema`, `sessionSchema` (`id, title, code, language: "javascript", engineVersion, eventSnapshot: unknown[], tags, isPublic, slug, forkedFrom: string|null, ownerEmail?…` — owner as `{id,name,email?}` union mirroring `exampleAuthorSchema`; `stats`, timestamps), `createSessionSchema` (`title, code, engineVersion?, eventSnapshot?, tags?, isPublic?`), `updateSessionSchema` (partial of create, all optional), `sessionResponseSchema {message?, session}`, `sessionsListSchema {sessions, pagination}`, `sessionsListQuerySchema = listQuerySchema.extend({ publicOnly: coerce-boolean optional })`.
  - `challengeSchema` (public DTO: `id, slug, title, prompt, starterCode, tests, difficulty, category, xp, hints, isPublished, engineVersion, author?, timestamps` — **no `solutionCode`**), `createChallengeSchema` (public fields + `solutionCode, slug`), `updateChallengeSchema` partial, `challengeResponseSchema`, `challengesListSchema`, `submitChallengeSchema { code: string max 20_000 }`, `submitResultSchema { passed, total, score, results: boolean[], solved: boolean, xpAwarded: number, error?: string }`, `submitResponseSchema { message, grade: submitResultSchema, progress: progressSchema }`.
  - `progressSchema { id, challengeId, slug?, title?, status, attempts, bestScore, xpEarned, completedAt: string|null, createdAt, updatedAt }`, `progressListSchema { progress: progressSchema[] }`.
  - `leaderboardEntrySchema { rank, userId, name, xp, solved }`, `leaderboardSchema { range: "week"|"month"|"all", entries }`, `leaderboardQuerySchema { range default "all" }`.
  - `publicProfileSchema { id, name, avatarUrl, bio, role, stats, createdAt }` (no email).

- [ ] **Step 1:** Write schemas; `tsc --noEmit` + shared `vitest run` green.

### Task 3: Serializers, Progress.xpEarned, streak utility

**Files:**

- Modify: `apps/api/src/models/Progress.ts` (add `xpEarned`), `apps/api/src/models/serializers.ts`
- Create: `apps/api/src/utils/streak.ts`
- Test: `apps/api/src/utils/streak.test.ts`

**Interfaces:**

- Produces: `toSessionDto(doc)`, `toChallengeDto(doc, { includeSolution: boolean })`, `toProgressDto(doc & {challengeTitle?, challengeSlug?})`; `computeStreaks(days: readonly string[], today: string): { current: number; longest: number }` (pure, UTC `YYYY-MM-DD` list); `refreshUserStreak(userId): Promise<{current,longest}>` — aggregation: match solved+completedAt → `$dateToString` day → group by day → `$setWindowFields` (`$rank` position) → island key `epochDay - position` → group islands (size, maxDay) → feed `computeStreaks` over island boundaries... implementation detail left to executor but must use `$setWindowFields`; DB wrapper stamps `User.stats.streak/longestStreak` and returns them.

- [ ] **Step 1 (test):** `computeStreaks` cases: empty→0/0; single today→1/1; 3 consecutive ending today→3/3; gap breaks current but longest kept; latest yesterday→current counts, 2 days ago→current 0.
- [ ] **Step 2:** Run → FAIL (module missing). **Step 3:** Implement util + serializers + model field. **Step 4:** Run → PASS; `tsc --noEmit` api green.

### Task 4: Sessions API (5.1, 5.2 server half)

**Files:**

- Create: `apps/api/src/routes/sessionRoutes.ts`; register in `app.ts` (`/api/sessions`)
- Test: `apps/api/src/__tests__/phase5.integration.test.ts` (sessions describe block)

**Interfaces:**

- Consumes: Task 2 schemas, Task 3 `toSessionDto`, `authenticate`/`optionalAuthenticate`, `recordAuditLog`, `nanoid`.
- Produces endpoints: `GET /` (auth; own sessions, paginated, `?publicOnly=`), `POST /` (auth; slug=nanoid, owner=authUser, 201), `GET /:slug` (`optionalAuthenticate`; owner or public else 404; public GET `$inc stats.views`), `PATCH /:id` (owner; ObjectId param), `DELETE /:id` (owner), `POST /:id/fork` (auth; source must be own-or-public else 404; new slug, copy code/title/tags/eventSnapshot/engineVersion, `forkedFrom=source._id`, `isPublic=false`, source `stats.forks $inc`, 201). Audit: `session.create/update/delete/fork`.

- [ ] **Step 1 (test):** create→list mine only; stranger GET private slug → 404; public GET → 200 + views+1; PATCH by non-owner → 404; fork increments source forks and copies fields; delete then GET → 404.
- [ ] **Step 2:** Run → FAIL (404 route). **Step 3:** Implement router + register. **Step 4:** Run → PASS.

### Task 5: Challenges API + server grading (5.4, 5.5 award half)

**Files:**

- Create: `apps/api/src/routes/challengeRoutes.ts`, `apps/api/src/utils/gradeSubmission.ts`
- Modify: `apps/api/src/plugins/rbac.ts` (permissions), `apps/api/src/app.ts`
- Test: phase5 integration (challenges block) + `gradeSubmission` bridging cases inside it.

**Interfaces:**

- Consumes: `@jsflow/engine` `run(code, { maxSteps: 100_000, timeoutMs: 5_000 })`, `grade(result, assertions)`, `toEngineValue(plain)`.
- Produces: `gradeSubmission(code: string, tests: ChallengeTest[]): { grade: GradeResult; error?: string }` — bridges each stored test: `output-equals` expected array → `expected.map(toEngineValue)`, `output-contains` → `toEngineValue(expected)`, `global-equals` → `{name: test.name ?? "", expected: toEngineValue(expected)}`; engine `result.error` → grade all-false with `error` message (score 0), never throws.
- Endpoints (`/api/challenges`): `GET /` (published only unless `examples:write`-equivalent `challenges:write`; reuse `buildFilterQuery`/`resolveSort`/`buildPaginationMeta` from `utils/query.js`), `GET /:slug` (published or author/admin; DTO without solution unless requester has `challenges:write` and asks `?includeSolution=true` — simpler: solution included iff permission), `POST /` + `PATCH /:id` + `DELETE /:id` (auth + `challenges:write`/`challenges:delete`), `POST /:slug/submit` (auth): grade → upsert `Progress` (`attempts $inc`, `bestScore = max`, on first `score === 1`: `status=solved`, `completedAt=now`, `xpEarned=challenge.xp`, `User.stats.xp $inc`, recompute `completedChallenges`, `refreshUserStreak`), audit `challenge.submit`. Response per Task 2 schemas.

- [ ] **Step 1 (test):** seed a challenge doc directly via model (`tests: [{type:"output-equals", expected:[5]}]`, starter prints sum) → submit correct code → 200, `solved:true, xpAwarded:10`, Progress solved, user xp 10; resubmit → `xpAwarded:0`, xp still 10, attempts 2; wrong code → `solved:false`, `bestScore<1`; `while(true){}` → 200 failed grade with error (Review Focus 1) inside test timeout; anon submit → 401; non-admin POST challenge → 403.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement (bridge util first, then router, rbac, register). **Step 4:** Run → PASS.

### Task 6: Progress, leaderboard, public profile (5.5 read half, 5.6, 5.11 API)

**Files:**

- Create: `apps/api/src/routes/progressRoutes.ts`, `apps/api/src/routes/leaderboardRoutes.ts`
- Modify: `apps/api/src/routes/userRoutes.ts` (`GET /:id/profile`), `apps/api/src/app.ts`
- Test: phase5 integration (progress/leaderboard/profile block)

**Interfaces:**

- `GET /api/progress` (auth): caller’s Progress rows joined with challenge `slug/title` (populate), sorted `updatedAt desc`.
- `GET /api/leaderboard?range=week|month|all` (public): aggregate Progress solved with `completedAt >= rangeStart` (all = no bound), group by user summing `xpEarned` + counting solved, `$lookup` users for name, sort xp desc, limit 50, add `rank`. Response per Task 2.
- `GET /api/users/:id/profile` (public): 404 if missing; body per `publicProfileSchema` (never email/passwordHash).

- [ ] **Step 1 (test):** after Task 5 solves in fixtures, progress lists solved row with slug; leaderboard `all` ranks solver first with xp; `week` includes it; profile response has no `email` key (assert `"email" in body === false` → expect body.user.email undefined / key absent per schema strip).
- [ ] **Steps 2–4:** as usual (fail → implement → pass).

### Task 7: Seed content authoring (5.12) + reseed sync

**Files:**

- Modify: `scripts/seed-core.ts`, `scripts/seed-upsert.ts`
- Test: `scripts/seed.test.ts`, `scripts/seed-upsert.test.ts` (extend), plus engine checks in Task 5 fixtures already cover grading mechanics.

**Interfaces:**

- Every seeded challenge gains: working `solutionCode` (complete program incl. driver logs), `tests` (plain-JSON expectations matching that output, e.g. sum → `[{type:"output-equals", expected:[5,0]}]`), 1–3 `hints`. Function-style starters gain the same driver `console.log` calls so starter and solution differ only in the function body.
- Examples gain correct `expectedOutput: string[]` — generated by running each example through the engine once during authoring (via a scratch `tsx` script importing `packages/engine/src/index.ts`) and formatting values with the same rules as `apps/web/src/components/value-display.ts`; paste results into `seed-core.ts`.
- `seed-upsert.ts`: for `challenges`/`examples`, update becomes `{ $setOnInsert: document, $set: {…seed-owned content fields…} }` (exclude `stats`, author refs resolved later by seed.ts as today).

- [ ] **Step 1:** Author challenge solutions/tests/hints + starter drivers in `seed-core.ts`; generate example outputs; extend upsert + tests.
- [ ] **Step 2:** `vitest run scripts/seed.test.ts scripts/seed-upsert.test.ts` PASS; run `tsx scripts/seed.ts` with apps/api `.env` values → challenge docs in Atlas now carry tests (verify via API `GET /api/challenges/sum-two-numbers`).

### Task 8: Web clients + Workspace save/share + playground deep links (5.1 UI, 5.2, 5.3)

**Files:**

- Create: `apps/web/src/lib/share-link.ts` (+ `share-link.test.ts`), `apps/web/src/api/sessionsApi.ts`, `apps/web/src/api/challengesApi.ts`
- Modify: `apps/web/src/components/Workspace.tsx`, `apps/web/app/routes/playground.tsx`
- Test: `share-link.test.ts`; extend `apps/web/src/components/workspace.test.tsx` for save/share visibility if harness supports (else cover by CDP smoke in Task 11).

**Interfaces:**

- `encodeShareCode(code): string` / `decodeShareCode(param): string | null` (base64url, unicode-safe via `TextEncoder`, try/catch → null).
- `sessionsApi`: `createSessionApi`, `fetchMySessionsApi`, `fetchSessionBySlugApi`, `updateSessionApi`, `deleteSessionApi`, `forkSessionApi` (all over `apiRequest`, shared types).
- `challengesApi`: `fetchChallengesApi`, `fetchChallengeApi(slug)`, `submitChallengeApi(slug, code)`, `fetchProgressApi`, `fetchLeaderboardApi(range)`, admin `createChallengeApi/updateChallengeApi/deleteChallengeApi`.
- `Workspace` props: `{ initialCode?: string; initialStep?: number; onCodeChange?: (code: string) => void }`. Internal additions: mirror code changes to `onCodeChange`; when `result` first loads and `initialStep` set and session version matched (prop `initialStepEnabled?: boolean` — simpler: playground route only passes `initialStep` when versions match), `controller.seek(initialStep)` + pause instead of play. **Save** button (rendered only when `useAuthSession().user`): title input + Public checkbox inline form; posts `{title, code, engineVersion: ENGINE_VERSION, eventSnapshot: result?.events ?? [], tags: [], isPublic}`; toast success/failure; stores returned slug for sharing. **Share** button: copies `?session=<slug>&step=<cursor>` if savedSlug else `?code=<base64url>`; toast "Link copied".
- `playground.tsx`: on mount read `URLSearchParams`: `code` → decode → `initialCode`; `session` → `fetchSessionBySlugApi` → set code, pass `initialStep` only if `session.engineVersion === ENGINE_VERSION`; failures → toast, fall back to default sample.

- [ ] **Step 1 (test):** share-link round-trip incl. unicode + malformed → null. **Step 2:** implement lib + clients. **Step 3:** Workspace props/save/share + playground param handling. **Step 4:** web `vitest run` + `tsc --noEmit` green.

### Task 9: Challenges + Leaderboard pages (5.4 UI, 5.6 UI)

**Files:**

- Create: `apps/web/src/pages/Challenges.tsx`, `apps/web/src/pages/ChallengeDetail.tsx`, `apps/web/src/pages/Leaderboard.tsx`, route wrappers in `apps/web/app/routes/{challenges,challenge-detail,leaderboard}.tsx`
- Modify: `apps/web/app/routes.ts`, `apps/web/src/components/Navbar.tsx` (Challenges, Leaderboard links)

**Interfaces:**

- List page: fetch challenges + (if signed in) progress → cards with difficulty/xp/category + Solved badge. Detail page: prompt, hints (details/summary), `<Workspace initialCode={starterCode} onCodeChange={setCode} />`, Submit button (disabled + login hint when anonymous) → `submitChallengeApi` → result panel listing per-test pass/fail (`results` booleans), score, xp awarded; toast on solve. Leaderboard page: range tabs (week/month/all) → ranked table.

- [ ] **Step 1:** Implement pages + routes + nav. **Step 2:** `tsc` + web tests green; CDP smoke in Task 11 covers rendering.

### Task 10: Dashboard + Admin completion (5.7 UI, 5.8 UI, 5.10, 5.11 UI)

**Files:**

- Modify: `apps/web/src/pages/UserDashboard.tsx`, `apps/web/src/pages/AdminDashboard.tsx`, `apps/web/src/api/adminApi.ts` (add missing challenge/message calls after reading it)

**Interfaces:**

- Dashboard: stats row from session user (`stats.xp/streak/completedChallenges`), **My Sessions** section (list from `fetchMySessionsApi`: Open → `/playground?session=<slug>`, Fork, Delete w/ confirm dialog, Public toggle via `updateSessionApi`), **My Progress** (from `fetchProgressApi`: title, status, attempts, bestScore), star buttons (1–5) on example cards calling existing `rateExampleApi` + toast.
- Admin: tabs `messages` (list from existing admin API, status select → PATCH), `audit` (list), `challenges` (list + create form with slug/title/prompt/starter/solution/tests-JSON/difficulty/category/xp/hints + publish toggle + delete). Reuse existing tab state/toast patterns; no native `alert/confirm`.

- [ ] **Step 1:** Implement sections/tabs. **Step 2:** typecheck + web tests green.

### Task 11: Full verification + live smoke

**Steps:**

- [ ] Per-package `tsc --noEmit`, `eslint .`, `vitest run` (engine, shared, api, web) + root script tests (`seed*`, `migrate-v2`) + `check:docs`/`check:workspace`.
- [ ] `react-router build` in `apps/web`; prerendered HTML contains no abort template.
- [ ] Live stack (already-running dev servers pick up changes via watch/HMR): curl register → create session via API → GET public slug → submit correct challenge solution → GET `/api/progress` + `/api/leaderboard` + `/api/users/:id/profile` (assert no email); CDP browser check: playground loads `?code=` share link into editor, Run works; challenges page renders seeded challenges.
- [ ] Re-run seed (Task 7) so Atlas challenges carry tests before UI smoke.

### Task 12: Docs

- [ ] Append Phase 5 section to `docs/CASE_STUDY.md` (decisions: server-side grading bridge, starter-driver authoring choice, xpEarned-on-Progress, `$setWindowFields` streak islands) with real numbers from Task 11.
- [ ] Tick/annotate BUILD_LIST §10 status line if the file convention allows (it is still marked proposal — add a dated status note, do not rewrite).

---

## Self-Review

- **Spec coverage:** 5.1→T4+T8, 5.2→T4+T8, 5.3→T8, 5.4→T5+T9, 5.5→T3+T5+T6, 5.6→T6+T9, 5.7→API exists (Phase 4) + T10 UI, 5.8→API exists (Phase 4) + T10 UI, 5.9→done Phase 4 (verify in T11 smoke), 5.10→T10, 5.11→T6+T10, 5.12→T7. §13 collections all covered; §15 endpoints all covered (admin challenge CRUD placed in challengeRoutes like examples precedent).
- **Step scan:** each task ends with its own test cycle; code steps name exact files/signatures; no undecided placeholders (the two open implementation choices — streak island reduction, tests-JSON admin form — are bounded and test-pinned).
- **Type consistency:** names (`createSessionApi`, `submitChallengeApi`, `toSessionDto`, `refreshUserStreak`, `ENGINE_VERSION`, routes) are defined once in Interfaces and reused verbatim later.
- **Review Focus:** all five lines map to tests in T3/T4/T5/T7/T8 as noted.
- **Proportion:** plan is dense but each task is independently testable; no full-code transcripts.
