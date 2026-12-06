# Phase 7 Development Tasks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. The user has directed native inline execution in this session (complete all development tasks; deployment 7.11 excluded by user).

**Goal:** Complete every Phase 7 _development_ task (7.1–7.10, 7.12) from `docs/BUILD_LIST.md` §12 so the app is deploy-ready; the user performs production deployment (7.11) later.

**Architecture:** Env-gated integrations mirror the Phase 6 tutor pattern (`GET /api/tutor/status`): features needing credentials (OAuth providers, analytics) stay hidden until configured. No new runtime dependency is added unless a task's own test proves it necessary (OAuth flow and PWA are hand-rolled behind small utils; analytics is a script-injection loader). UI additions reuse existing tokens/components (`ui-card`, `ui-input`, lucide icons) and preserve all existing routes, APIs, and tests.

**Tech Stack:** React Router v7 framework mode SSR, Fastify 5 + Zod shared contracts, `@babel/parser` engine with generator interpreter, Tailwind v4, Vitest.

**Spec:** `docs/BUILD_LIST.md` §12 (Phase 7 table), §14 (anonymous freemium), §7.4 (v2.1 engine roadmap).

## Global Constraints

- Existing functionality, routes, APIs, auth/session model, and test suites must keep passing after every task (web 44 tests, api, engine suitesAll green at each commit).
- No paid external services: AI/analytics/OAuth must work with free tiers or stay disabled without keys (consistent with the Phase 6 free-model ruling for OpenRouter).
- Secrets only via env (`apps/api/.env` / host env); never committed.
- Frontend changes follow `docs/FRONTEND.md`: flat tone-step surfaces, no gradients/glass/at-rest shadows, one radius system, responsive at 1440/768/390.
- SEO/analytics changes must not break SSR hydration (no raw `<link>`/`<script>` tags rendered through React in `<head>` beyond the existing theme-script pattern; use React Router `meta`/`links` exports and client-side loaders).
- Engine v2.1 (7.12) extends the supported subset only through `packages/engine` with regression tests; unsupported constructs keep producing clear editor flags.

## Review Focus

- OAuth callback with a forged/mismatched `state` must be rejected before any user/session is created.
- Export of a session/trace must not leak another user's private session (reuse existing ownership checks / public-only rules).
- Comparison mode and embed must not double-count the anonymous 5-run wall or bypass it.
- i18n toggle must not break existing English-text component tests (English remains the default).
- `async`/`await` stepping must drain microtasks deterministically between steps — no real timers, no unhandled rejections escaping the worker.

---

### Task 1: SEO foundations (7.9)

**Files:**

- Modify: `apps/web/app/root.tsx` (add `meta` export: title, description, OG/Twitter, JSON-LD via a single script in body end? — use `meta` + a `JsonLd` client component rendered in Layout body end)
- Create: `apps/web/public/robots.txt`, `apps/web/public/sitemap.xml` (static routes: /, /playground, /challenges, /leaderboard, /how-it-works, /contact, /docs, /lessons, /compare)
- Create: `apps/web/public/og-image.png` (reuse `screenshots/playground.png` copy? — reference `/screenshots/playground.png` for og:image to avoid binary generation)

**Interfaces:**

- Consumes: existing route list in `apps/web/app/routes.ts`.
- Produces: `meta()` export in root; sitemap/robots served at `/sitemap.xml` / `/robots.txt`.

- [ ] **Step 1:** Add `meta` export (title template, description, `og:*`, `twitter:card=summary_large_image`) and JSON-LD `WebSite`/`SoftwareApplication` script rendered client-side once.
- [ ] **Step 2:** Add `public/robots.txt` (allow all, sitemap URL placeholder host) and `public/sitemap.xml`.
- [ ] **Step 3:** Verify: `pnpm --filter web build` passes; `curl localhost:5173/sitemap.xml` returns XML; page `<head>` contains title/OG in SSR HTML.
- [ ] **Step 4:** Commit `feat(web): SEO meta, sitemap, robots, JSON-LD (7.9)`.

### Task 2: Analytics funnel (7.8)

**Files:**

- Create: `apps/web/src/utils/analytics.ts` (`track(event, props?)`, `initAnalytics()` reading `VITE_ANALYTICS_PROVIDER`/`VITE_PLAUSIBLE_DOMAIN`/`VITE_POSTHOG_KEY`; no-op when unset)
- Modify: `apps/web/app/root.tsx` (call `initAnalytics()` once in `App` effect), `apps/web/src/components/Workspace.tsx` (track `first_run`, `run`, `upgrade_wall_shown`), auth pages (track `register`, `login`), Home CTA (`landing_cta_click`)

**Interfaces:**

- Consumes: existing anon-run counter + wall in Workspace.
- Produces: `track(name: string, props?: Record<string, unknown>)` — queue-safe before provider loads.

- [ ] **Step 1:** Write failing unit test for `track` no-op-without-provider + queue flush on init (mock window).
- [ ] **Step 2:** Implement loader (Plausible script or PostHog stub snippet) injected after first paint; events buffered in-module until loaded.
- [ ] **Step 3:** Wire funnel events; run web tests + build.
- [ ] **Step 4:** Commit `feat(web): env-gated analytics + funnel events (7.8)`.

### Task 3: Export — session JSON, trace, graph PNG/SVG (7.2)

**Files:**

- Create: `apps/web/src/utils/exporters.ts` (`downloadFile(name, content, mime)`, `sessionToJson(session)`, `traceToJson(events)`, `graphToSvg(nodes, edges)`, `graphToPng(nodes, edges)` drawing the SVG into a canvas)
- Modify: `apps/web/src/components/Workspace.tsx` (Export menu: Session JSON — when logged in/saved, Trace JSON, Graph SVG, Graph PNG), `apps/web/src/components/FlowGraph.tsx` (export current nodes/edges via callback prop `onExportReady` or expose `getGraphData` ref — simplest: Workspace already owns `events`+`cursor`, derive nodes/edges there via shared `buildFlowGraphData(events, cursor)` exported from FlowGraph)

**Interfaces:**

- Consumes: `EngineEvent[]` from tracer; saved `Session` DTO from `@jsflow/shared`.
- Produces: pure `buildFlowGraphData(events, cursor): { nodes, edges }` reused by FlowGraph and exporters; `graphToSvg(data): string` deterministic (fixed layout from node positions).

- [ ] **Step 1:** Write failing tests: `traceToJson` shape, `graphToSvg` contains every node label + edges count, `sessionToJson` round-trips title/code.
- [ ] **Step 2:** Extract `buildFlowGraphData` in FlowGraph.tsx; implement exporters (SVG hand-built from positions/labels; PNG via `Image`+canvas from SVG blob).
- [ ] **Step 3:** Add Export menu buttons in Workspace toolbar; verify manually via CDP click (download attribute present).
- [ ] **Step 4:** Commit `feat(web): export session/trace/graph PNG+SVG (7.2)`.

### Task 4: Docs route + case study (7.10)

**Files:**

- Modify: `apps/web/app/routes/docs.tsx` → full sections (Getting started, Playground controls, Supported JavaScript subset incl. v2.1 features once Task 9 lands, Challenges/XP, AI Tutor, Privacy/security model, API overview), keeping the slim centered reading layout (`max-w-3xl`) which is correct for long-form text.
- Modify: `docs/CASE_STUDY.md` — finish problem/architecture/decisions/results/resume-bullets with real numbers from the repo (phase commits, test counts).

- [ ] **Step 1:** Rewrite docs route with anchored `<section id>`s and nav list; all links resolve to real routes.
- [ ] **Step 2:** Finish CASE_STUDY.md (no invented metrics — use verifiable repo facts).
- [ ] **Step 3:** Build + inspect docs page at desktop/mobile.
- [ ] **Step 4:** Commit `docs: complete in-app docs + case study (7.10)`.

### Task 5: OAuth Google + GitHub (7.4)

**Files:**

- Modify: `apps/api/src/config/env.ts` (`GOOGLE_CLIENT_ID/SECRET`, `GITHUB_CLIENT_ID/SECRET`, `OAUTH_REDIRECT_BASE` optional fields; placeholder `<` rejection like OpenRouter)
- Create: `apps/api/src/utils/oauth.ts` (provider configs, `buildAuthorizeUrl(provider, state)`, `exchangeCode(provider, code)`, `fetchProfile(provider, accessToken)` via `fetch` — no new dependency; interface matches what `arctic` would expose so a later swap is local)
- Create: `apps/api/src/routes/oauthRoutes.ts` (`GET /api/auth/providers`, `GET /api/auth/oauth/:provider` → redirect with signed `state` cookie (HMAC via JWT_SECRET, 10-min), `GET /api/auth/oauth/:provider/callback` → validate state, exchange code, find-or-create user by provider id/email link, issue existing session cookies, redirect to frontend `/dashboard`)
- Modify: `apps/api/src/index.ts` (register routes), `apps/api/src/models/User.ts` if provider fields needed (`oauthProviders: { google?: string, github?: string }`)
- Modify: web `Login.tsx`/`Register.tsx` (provider buttons shown only when `GET /api/auth/providers` reports them configured) + `src/api/authApi.ts` (`fetchAuthProviders`)

**Interfaces:**

- Consumes: existing session-cookie issuance in auth routes (`issueSession` helper — reuse exact function).
- Produces: `providers: { google: boolean, github: boolean }` for UI gating.

- [ ] **Step 1:** Write failing API tests: providers endpoint shape with env unset; callback rejects bad state (400) before user creation.
- [ ] **Step 2:** Implement env + oauth util + routes; find-or-create logic (link by verified email only when provider asserts verified email).
- [ ] **Step 3:** Web buttons gated by providers endpoint; manual local check of authorize URLs (no real provider keys in dev unless user supplies).
- [ ] **Step 4:** API + web tests, build; Commit `feat: OAuth sign-in Google/GitHub, env-gated (7.4)`.

### Task 6: PWA + offline playground (7.1)

**Files:**

- Create: `apps/web/public/manifest.webmanifest` (name, short_name, display standalone, theme/background from tokens, icons: `/favicon.svg` + generated PNG entries referencing existing assets)
- Create: `apps/web/public/sw.js` (precache app shell on install: `/`, `/playground`, manifest, icons; runtime cache-first for same-origin GETs; navigation fallback to cached `/playground` when offline; editor chunk not aggressively precached — network-first for hashed assets with cache fallback)
- Create: `apps/web/src/components/PwaInstallPrompt.tsx` (captures `beforeinstallprompt`, shows install button in navbar area/home; dismiss persisted in localStorage)
- Create: `apps/web/app/routes/offline.tsx` (offline fallback page)
- Modify: `apps/web/app/root.tsx` (manifest `<link>` via `links` export; register SW in production effect only)

- [ ] **Step 1:** Add manifest + links export entry; verify served at `/manifest.webmanifest`.
- [ ] **Step 2:** Implement SW with versioned cache name; register only in `import.meta.env.PROD`.
- [ ] **Step 3:** Install prompt component + offline route; verify build output includes sw.js/manifest copies.
- [ ] **Step 4:** Commit `feat(web): PWA manifest, offline service worker, install prompt (7.1)`.

### Task 7: Embeddable widget (7.5)

**Files:**

- Create: `apps/web/public/embed.js` (defines `<jsflow-embed>` custom element: attrs `src` (page URL) or inline `code`; renders responsive iframe to `/embed` with `code`+`title` query params)
- Create: `apps/web/app/routes/embed.tsx` (minimal read-only runner: code pane + Run/Step using engine directly, no auth, no tutor, respects a `readonly` flag)
- Modify: `apps/web/app/routes/docs.tsx` (embed snippet section with copyable code sample) — folded into Task 4 if order shifts; otherwise append here.

- [ ] **Step 1:** Implement embed route reusing `CodeEditor` (readOnly) + tracer playback state minimal (Run → events → step through lines; no graph/persistence).
- [ ] **Step 2:** Implement custom element with ResizeObserver height sync via `postMessage` (fixed default 480px fallback).
- [ ] **Step 3:** Verify in a scratch HTML via CDP screenshot that `<jsflow-embed>` renders the runner.
- [ ] **Step 4:** Commit `feat: embeddable <jsflow-embed> widget + embed route (7.5)`.

### Task 8: Onboarding tour + interactive lessons (7.7)

**Files:**

- Create: `apps/web/src/components/onboarding/Tour.tsx` (Workspace tour:-driving steps anchored by `data-tour` ids — editor, Run, Step, timeline, log, tutor; Next/Back/Skip; `localStorage["jsflow:tourSeen"]`; replay via Help button)
- Modify: `apps/web/src/components/Workspace.tsx` (add `data-tour` anchors + Help button mounting `Tour`)
- Create: `apps/web/src/pages/Lessons.tsx` + route `app/routes/lessons.tsx` (3 guided lessons — variables/scope, recursion, closures — each with preset code deep-linking `/playground?code=…` base64 consistent with existing sharing, plus checkpoint questions with instant feedback)
- Modify: Navbar links (Lessons) at the widest tier only.

- [ ] **Step 1:** Write component test: tour advances steps and persists dismissal.
- [ ] **Step 2:** Implement Tour anchored overlay (positioned from target rects, recomputed on resize; no-op when anchors missing).
- [ ] **Step 3:** Implement Lessons page with presets + quiz checks.
- [ ] **Step 4:** Tests + build + screenshot; Commit `feat(web): onboarding tour + interactive lessons (7.7)`.

### Task 9: Comparison mode (7.3)

**Files:**

- Create: `apps/web/app/routes/compare.tsx` (two `<Workspace/>` panels side-by-side on `lg`, stacked below; shared label headers "A"/"B"; each panel independent state/code/runs counting — note in UI copy that each run counts toward the anon wall)
- Modify: `apps/web/src/pages/Home.tsx` or Workspace toolbar (link "Compare two snippets" → `/compare`)

- [ ] **Step 1:** Implement route reusing Workspace unchanged.
- [ ] **Step 2:** Verify both panels Run independently via CDP; responsive stack at 390px.
- [ ] **Step 3:** Commit `feat(web): comparison mode — side-by-side workspaces (7.3)`.

### Task 10: i18n English + Hindi (7.6)

**Files:**

- Create: `apps/web/src/i18n/index.tsx` (`LanguageProvider`, `useT()`, `t(key)` with `en`/`hi` dictionaries, `localStorage["jsflow:lang"]`, sets `document.documentElement.lang`)
- Create: `apps/web/src/i18n/dictionaries.ts` (keys for navbar links, home hero/buttons/cards headings, auth page titles/buttons, playground toolbar labels — the chrome surface; long-form docs body excluded initially)
- Modify: `apps/web/src/components/Navbar.tsx` (language toggle EN/हिन्दी next to theme toggle), `Home.tsx`, `Login.tsx`, `Register.tsx` (consume `t()`; default `en` so existing tests are unaffected)

- [ ] **Step 1:** Write failing test: provider defaults to en; switching sets hi strings + persists choice.
- [ ] **Step 2:** Implement provider + dictionaries (Hindi translations for chrome keys only).
- [ ] **Step 3:** Wire Navbar/Home/auth; verify toggle flips visible strings in browser screenshot.
- [ ] **Step 4:** Commit `feat(web): i18n English/Hindi for app chrome (7.6)`.

### Task 11: Engine v2.1 — class, async/await, getters/setters (7.12)

**Files:**

- Modify: `packages/engine/src/types.ts` + `types-internal.ts` (new `EngineValue` kinds if needed: `class`, `instance`, `promise`; event actions for `construct`, `await`, `get`, `set`)
- Modify: `packages/engine/src/statements.ts` (ClassDeclaration, methods incl. constructor/get/set, `extends`+`super` calls), `expressions.ts` (`new`, `this`, member get/set honoring accessor descriptors, `await`), `interpreter.ts` (microtask queue drained between steps; async function invocation returns a pending promise value resolved by queued continuations), `serializer.ts` (round-trip new kinds), `sandbox.ts`/`builtins` (accessor-aware property storage)
- Test: `packages/engine/src/v21.test.ts` (class+extends+super, async/await ordering with deterministic microtask drain, getter/setter invocation counts, serializer round-trip)

- [ ] **Step 1:** Write failing v2.1 tests for the three features (small programs, exact expected logs/scopes).
- [ ] **Step 2:** Implement classes subset: declaration, constructor, methods, `extends`/`super(...)`, `new`, instance fields, `this`.
- [ ] **Step 3:** Implement async subset: `async` functions, `await` on engine values/promises from async calls, microtask queue drained deterministically per step; rejected async errors surface as trace events (no unhandled rejections).
- [ ] **Step 4:** Implement getters/setters in object literals and class bodies via accessor descriptors honored by member access.
- [ ] **Step 5:** Full engine suite + grader suite green (existing challenge solutions unaffected); update engine README + docs route supported-subset text. Commit `feat(engine): v2.1 class/extends, async/await, accessors (7.12)`.

### Task 12: Phase 7 close-out

- [ ] **Step 1:** Update `docs/BUILD_LIST.md` status line (Phases 0–7 development complete; 7.11 deployment pending user) and `docs/CASE_STUDY.md` numbers if changed.
- [ ] **Step 2:** Full gates: `tsc --noEmit`, `eslint .`, `vitest run` (web/api/engine/shared), `react-router build`, API build/typecheck per package scripts; inspector sweep home/playground/docs/lessons/compare at 1440.
- [ ] **Step 3:** Push; watch CI to green; report remaining (deployment only) to the user.
