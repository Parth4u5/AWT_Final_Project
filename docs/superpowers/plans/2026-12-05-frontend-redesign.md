# Frontend Redesign — Minimalism + Bento Grid (FRONTEND.md)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task in this session. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Restyle the existing frontend per `docs/FRONTEND.md` (minimalism + bento grid + consistent design system) without changing any functionality, API integration, routing, or backend code.

**Architecture:** Keep the existing stack (React 19, React Router framework mode, Tailwind v4 `@theme` tokens, shadcn-style primitives). Introduce shared component classes in `src/index.css`, load the already-named fonts (Inter + JetBrains Mono), darken the accent for contrast, then restyle screen by screen: shell (Navbar), marketing/auth/static pages (bento), and app screens (dashboard/admin/challenges/leaderboard/playground panels) flattened to one surface/border/radius system. The `data-ui` playground preview on Home is the skill's "real interface fragment" + live element (clickable lines step the explanation).

**Tech Stack:** Tailwind v4, lucide-react (already a dependency), existing `ui/button` cva primitives.

**Spec:** `docs/FRONTEND.md` (human partner's master instruction, authoritative); design-taste-frontend skill (app-screens rules for workspace screens, house rules for pages). Conflicts resolved in favour of the human partner's document (bento cards with borders are requested explicitly).

## Global Constraints

- No functionality changes: routes, API calls, auth, forms, validation, and state all preserved verbatim.
- No backend changes. No new dependencies. Tailwind only (no other styling system).
- Dark/light both restyled consistently via the existing `.dark` variant; semantic execution-state colors unchanged.
- Reduced-motion: global CSS already neutralizes animation; new motion must be transform/opacity-only and short.
- Verification per task: `tsc --noEmit`, `eslint .`, web `vitest run` in touched packages.

## Audit findings (before state, inspect.mjs home: 7 FAIL / 8 WARN)

- Eyebrow pill above hero; glass (backdrop-blur) cards; gradient/glow buttons; shadows at rest (53 `shadow-*` uses); purple admin palette with gradients; `rounded-3xl/2xl/xl` mixed with token radii; `font-black` (14×); emoji icons; fonts named in tokens but never loaded (system fallback); two `<h1>` (Navbar logo + page); nav overflows at 768px; hero void (33% of first screen); cyan-600 buttons fail contrast (3.6:1).

---

### Task 1: Foundations — fonts, tokens, shared component classes

**Files:**

- Modify: `apps/web/app/root.tsx` (Google Fonts links: Inter + JetBrains Mono)
- Modify: `apps/web/src/styles/tokens.css` (accent `#0891b2` → `#0e7490` for ≥4.5:1 white-on-accent; add `--font-sans`; keep state colors)
- Modify: `apps/web/src/index.css` (body font-family; `.ui-card`, `.ui-input`, `.ui-label` component classes via `@layer components`; `.reveal` entrance animation + delay utilities; `prefers-reduced-motion` already present)

**Interfaces:** Produces classes `ui-card` (flat surface + 1px border + `rounded-card`, solid bg in both themes), `ui-input`, and token names unchanged (`bg-accent`, `rounded-card`, `font-display`, `text-state-*`).

- [ ] Step 1: Tokens + fonts + component classes. Step 2: `tsc` + web tests green.

### Task 2: Navbar shell

**Files:** Modify `apps/web/src/components/Navbar.tsx`

- Logo: lucide `Workflow` mark in accent-soft square + wordmark (no `<h1>`; page owns the h1). Solid surface, bottom border only, no blur/shadow. Links: Home, How It Works (hidden <lg), Contact, Challenges, Leaderboard, Login/Register or Dashboard/Admin (Shield icon, accent-soft solid) /Logout; theme toggle = Sun/Moon icon button with aria-label. Container `mx-auto max-w-6xl px-4` (16px phone margin). Fix 768px overflow by hiding secondary links below lg.

### Task 3: Home bento redesign

**Files:** Modify `apps/web/src/pages/Home.tsx`

- `max-w-6xl` bento grid: hero card (col-span-2: h1 display size, one supporting sentence, one primary + one secondary Link CTA, real-facts line), live preview card (`data-ui`, clickable code lines step a one-line explanation; footer chips `Step n / 5` + scope values), three feature cards (first spans 2 with a mini scope-table fragment), closing band (accent-soft flat, "5 free runs" + CTA). No eyebrow pill, no gradients/glass/shadows. `.reveal` staggered entrances.

### Task 4: Auth + static pages flatten

**Files:** Modify `Login.tsx`, `Register.tsx`, `ContactUs.tsx`, `HowItWorks.tsx`, docs route page if present

- Replace glass/shadow/rounded-3xl cards with `ui-card`; inputs use `ui-input` + `ui-label`; submit buttons `bg-accent` solid (contrast fixed by token). No copy/logic changes.

### Task 5: App screens flatten

**Files:** Modify `UserDashboard.tsx`, `AdminDashboard.tsx`, `Challenges.tsx`, `ChallengeDetail.tsx`, `Leaderboard.tsx`, TutorPanel classes if needed

- Remove purple/gradient styling (admin) → slate + accent system; `rounded-card` everywhere; drop `shadow-lg/md/xl` and `backdrop-blur` at rest; emoji (🗑️ ➕ 🔐) → lucide `Trash2`/`Plus`/`Shield`; ◀ ▶ → `ChevronLeft/Right`; KPI stat cards → one divided strip container; hover translate removed (border/background feedback only). Workspace/editor internals: untouched except TutorPanel surface alignment.

### Task 6: Verification

- [ ] `inspect.mjs` after: home (0 FAIL target; defend remaining WARNs in report) + playground `--app`.
- [ ] CDP/browser sweep: every route loads, nav links work, theme toggle flips both modes, login form works, playground Run/Step, challenges list → detail, leaderboard, dashboard (logged-out redirect), admin route guard. Console clean.
- [ ] Full gates: typecheck + lint + tests (all packages) + `react-router build`; commit + push + watch CI.

---

## Self-Review

- **Spec coverage:** FRONTEND.md §1 audit→findings above; §2 minimalism+bento→Tasks 3/5 layout rules; §3 design system→Task 1; §4 responsiveness→Task 2 nav + grids use responsive prefixes, verified Task 6 at 390px; §5 interactions→`.reveal` + hover states Task 1/3; §6 dark/light→token-based surfaces both themes; §7 functionality preserved→no logic edits (grep-able: only className/structure changes in pages, handlers untouched); §8 code quality→shared classes, no new deps; §9 consistency→one surface system; §10 workflow→this plan + Task 6 verification.
- **Review Focus:** (1) 768px nav overflow must be gone (inspector re-check); (2) contrast of primary buttons ≥4.5:1 (token change); (3) single h1 per page (Navbar demoted); (4) no functionality regression (full suites + CDP click-through); (5) fonts actually loaded (inspector families check).
