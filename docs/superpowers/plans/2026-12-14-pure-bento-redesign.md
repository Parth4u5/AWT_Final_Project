# Pure Bento Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Convert every `apps/web` page to a pure bento UI (12/6/1-col `BentoGrid` + `Tile`) with a shared token system, without changing content, routes, forms, APIs, auth, SEO, or analytics.

**Architecture:** Tokens in `src/styles/tokens.css`; reusable `BentoGrid`/`Tile` in `src/components/ui/bento.tsx`; global shell (full-width nav tile + shared footer tile) in `app/root.tsx` + `src/components/Navbar.tsx`/`Footer.tsx`; pages re-spanned onto tiles one gate at a time (Home sample → Playground → rest).

**Tech Stack:** React Router 7, React 19, Tailwind CSS v4 (`@tailwindcss/vite`, CSS-first `@theme`), Radix, Vitest + Testing Library, TypeScript strict.

**Spec:** `docs/superpowers/specs/2026-12-14-pure-bento-redesign-design.md`

## Global Constraints

- All text, images, links, data, routes, forms, API calls, state, auth, SEO tags, analytics, i18n keys, `aria-label`s, and `data-tour` anchors unchanged. No new libraries.
- Grid: 12 cols desktop (`lg`), 6 tablet (`md`), 1 mobile; one gutter `1rem`; tile radius `1.5rem`, inner radius `0.75rem`.
- Hover lift ≤200ms on clickable tiles only, `motion-safe:` guarded; WCAG AA, visible focus, logical DOM order, no horizontal scroll on mobile.
- `/embed` structure exempt (third-party iframe, height postMessage).
- Existing brand colours/fonts/text scale/dark mode kept; gates at 375/768/1280/1920px after each phase.

## Review Focus

- Playground: ReactFlow/CodeMirror container resizing when editor/flow become side-by-side tiles; tour `data-tour` targets must remain the same elements.
- Auth-conditional Home CTAs and Dashboard/Admin `ProtectedRoute` flows must render identically inside tiles.
- Tables (Leaderboard/Admin) and long `<pre>` code (Docs/Lessons) must scroll internally, never widen the page at 375px.
- Navbar mobile menu + theme/language toggles after full-width conversion; `/embed` must stay chromeless.
- i18n (EN/HI) Home/auth strings and hardcoded footer text must survive the shared-footer move verbatim.

---

### Task 1: Bento design tokens

**Files:**

- Modify: `apps/web/src/styles/tokens.css`
- Modify: `apps/web/src/index.css` (`.ui-card` border/shadow; keep all keyframes)
- Test: `apps/web/src/components/ui/design-system.test.ts` (extend)

**Interfaces:**

- Produces: `--radius-tile`, `--radius-card:1.5rem`, `--radius-control:0.75rem`, `--space-gutter:1rem`, `--color-surface-muted`, `--color-surface-dark`, `--shadow-tile`, `--shadow-tile-hover`, `--duration-tile` consumed by `Tile` (Task 2) as `rounded-tile`/`shadow-tile` etc.

- [ ] **Step 1: Write failing test** — extend `design-system.test.ts` to assert `tokens.css` contains `--radius-tile: 1.5rem` and `--space-gutter`.
- [ ] **Step 2: Run test, expect FAIL** — `pnpm --filter @jsflow/web exec vitest run src/components/ui/design-system.test.ts`
- [ ] **Step 3: Implement tokens** in `tokens.css` `@theme`; add hairline border + `shadow-tile` to `.ui-card` in `index.css`.
- [ ] **Step 4: Run test, expect PASS** — same command.
- [ ] **Step 5: Commit** — `feat(web): add pure-bento design tokens` (after gate approval; see ledger ruling)

### Task 2: `BentoGrid` and `Tile` components

**Files:**

- Create: `apps/web/src/components/ui/bento.tsx`
- Test: `apps/web/src/components/ui/bento.test.tsx`

**Interfaces:**

- Consumes: Task 1 tokens via Tailwind utilities.
- Produces: `BentoGrid({children, className})`; `Tile({as?, span?=12, tabletSpan?, mobileSpan?=1, variant?: "default"|"muted"|"accent"|"soft"|"dark", interactive?, className, children, ...rest})` with static span→class lookup maps for cols 1–12. Later tasks consume these exact names/props.

- [ ] **Step 1: Write failing tests** — renders `md:grid-cols-6 lg:grid-cols-12` grid; `Tile span={8}` renders `lg:col-span-8`; `variant="dark"` renders dark surface classes; `interactive` adds `motion-safe:hover:-translate-y-0.5`; custom `as="footer"` renders `<footer>`.
- [ ] **Step 2: Run tests, expect FAIL** (module missing).
- [ ] **Step 3: Implement** `bento.tsx` with lookup maps (full class strings in source so Tailwind v4 generates them), `cn()` from `src/lib/cn.ts`.
- [ ] **Step 4: Run tests, expect PASS** — `pnpm --filter @jsflow/web exec vitest run src/components/ui/bento.test.tsx`.
- [ ] **Step 5: Commit** — `feat(web): add BentoGrid and Tile components`

### Task 3: Global shell — nav tile + shared footer

**Files:**

- Create: `apps/web/src/components/Footer.tsx` (Home's footer content verbatim: brand, nav links, tagline)
- Modify: `apps/web/src/components/Navbar.tsx` (full-width tile surface; keep all links, toggles, `motion` active pill, mobile menu behaviour/`aria-*`)
- Modify: `apps/web/app/root.tsx` (render `Footer` except `/embed`; spacer adjusts to sticky nav)
- Test: existing suites (`a11y.test.tsx`, navbar consumers) + typecheck

**Interfaces:**

- Consumes: `Tile`/`BentoGrid` shell classes from Task 2.
- Produces: `Footer` component; root layout shell later pages sit inside.

- [ ] **Step 1: Write failing test** — render `Footer`, expect nav links `/how-it-works`, `/challenges`, `/leaderboard`, `/contact` and tagline text.
- [ ] **Step 2: Run test, expect FAIL** (component missing).
- [ ] **Step 3: Implement** Footer + Navbar tile conversion + root wiring; remove Home's inline footer only in Task 4 (same commit range).
- [ ] **Step 4: Run** `vitest run src/components/ui/bento.test.tsx src/components/a11y.test.tsx` + `pnpm --filter @jsflow/web typecheck`, expect PASS.
- [ ] **Step 5: Commit** — `feat(web): full-width nav tile and shared footer tile`

### Task 4: Home sample page

**Files:**

- Modify: `apps/web/src/pages/Home.tsx` (outer shell → `BentoGrid`; hero `8`, preview `4` dark, features `7`, learn `5`, debug/challenges/tutor `4` each, CTA `12` accent, shared `Footer` removes inline one; keep `PREVIEW_LINES` logic, analytics `onClick`s, auth-conditional CTAs, screenshots/`alt`s, i18n keys exactly)

- [ ] **Step 1: Write failing test** — render Home (anonymous), expect heading, 5 preview buttons with `aria-pressed`, Login/Register links; expect FAIL on missing tile structure assertion (preview tile has dark variant class).
- [ ] **Step 2: Run test, expect FAIL.**
- [ ] **Step 3: Implement** Home conversion only; no copy/class-semantics changes beyond layout/variant.
- [ ] **Step 4: Run** Home/bento/a11y tests + typecheck + lint for touched files, expect PASS. Screenshot at 375/768/1280/1920 (dev server) and eyeball for gaps/overflow.
- [ ] **Step 5: GATE — stop, present sample to user. No commit of later tasks until approved.**

### Task 5: Playground + Compare full bento (after Gate 1)

**Files:**

- Modify: `apps/web/src/components/Workspace.tsx` (controls `12`; editor `5` + FlowGraph `7`; timeline `12`; scope/call-stack/watch `4`×3; log/tutor `6`+`6`; DOM order = mobile order; keep every `data-tour`, `aria-label`, handler, height behaviour or explicitly preserve via tile content classes)
- Modify: `apps/web/app/routes/compare.tsx` (A/B stacked full-width), `apps/web/app/routes/playground.tsx` (header tile)
- Test: `workspace.test.tsx`, `Tour.test.tsx`, `inspectors.test.tsx`, `FlowGraph.test.tsx`

- [ ] **Step 1:** Add/adjust a failing workspace layout test (tile spans) — expect FAIL.
- [ ] **Step 2:** Implement re-layout; run workspace/tour/flow tests + typecheck — expect PASS.
- [ ] **Step 3:** Screenshot 4 widths; verify Run/Step/Save/Share/Export/Tour/Tutor still work. **GATE — user approval before Task 6.**

### Task 6: Marketing/text pages

**Files:** Modify `src/pages/HowItWorks.tsx`, `app/routes/docs.tsx`, `src/pages/Lessons.tsx`, `src/pages/ContactUs.tsx`, `app/routes/offline.tsx`, `app/routes/styleguide.tsx` per spec tile map (Contact form/honeypot/`submitContactApi` untouched; Lessons quiz state untouched).
**Test:** `auth-pages.test.tsx` unaffected; add tile assertions only where a page has tests, else rely on typecheck + screenshots.

- [ ] **Step 1:** Failing assertion per page where tests exist; else screenshot-first RED via missing `Tile` usage check.
- [ ] **Step 2:** Implement conversions. **Step 3:** Run web tests + typecheck + 4-width screenshots.

### Task 7: App/account pages

**Files:** Modify `src/pages/Challenges.tsx`, `src/pages/ChallengeDetail.tsx`, `src/pages/Leaderboard.tsx`, `app/routes/profile.tsx`, `app/routes/dashboard.tsx` + `src/components/DashboardSections.tsx`, `src/pages/AdminDashboard.tsx`, `src/pages/Login.tsx`, `src/pages/Register.tsx` per spec tile map (all fetch/mutation/`ProtectedRoute` logic untouched).
**Test:** `profile.test.tsx`, `auth-pages.test.tsx`, full web suite.

- [ ] **Step 1:** Run existing targeted tests first (baseline). **Step 2:** Implement conversions. **Step 3:** Full suite + typecheck + lint + build + 4-width screenshots; verify every link/form manually (login, register, contact, challenge submit, admin tabs, dashboard fork/delete confirm).

### Task 8: Final verification

- [ ] `pnpm --filter @jsflow/web test`, `typecheck`, `lint`, `build` — all PASS (record output).
- [ ] Confirm `/embed` unchanged structurally; dark + light spot-check; reduced-motion spot-check.
- [ ] Report changed files + anything incomplete, per user Step 6.
