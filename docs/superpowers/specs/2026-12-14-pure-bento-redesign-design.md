# Pure Bento Redesign — Design

**Intent:** Convert JS Flow Visualizer (`apps/web`, React Router 7 + Tailwind v4) from its current bento+minimalist mix ("bento" only on Home; single centred columns elsewhere) into a pure bento UI: every content piece inside a tile, CSS-Grid page layout, one dominant tile per screen. Visual/layout change only.

**Approved decisions (2026-12-14):** full bento re-layout of Playground (behind its own gate after the Home sample); full-width nav tile + shared footer tile; Home is the first sample page; `/embed` exempt from grid changes, `/styleguide` gains Tile specimens.

## Goals / non-goals / anti-goals

- Goals: pure-bento pages at 375/768/1280/1920px; reusable `BentoGrid`/`Tile`; design tokens in one place; WCAG AA, focus/keyboard, reduced-motion, no layout shift.
- Non-goals: new copy, images, features, libraries, routes, API/state/auth/SEO/analytics changes.
- Anti-goals: breaking the Playground's editor/flow sizing, tour anchors (`data-tour`), form behaviour, tests keyed on text/roles/labels, or embed iframe resizing.

## Constraints (unchanged)

All text, images, links, data; routes; forms; API calls; auth; SEO tags/meta/JSON-LD; analytics `onClick`s; i18n keys; `aria-label`s; existing tech stack.

## Current state (verified)

- Tailwind v4 CSS-first (`src/styles/tokens.css` `@theme`): accent `#0e7490`, accent-soft, state colours; Inter + JetBrains Mono; `--radius-card:0.875rem`, `--radius-control:0.5rem`; shifted text scale. `index.css`: class-based dark mode, `.ui-card` (bg only, no border despite its comment), `.ui-input`/`.ui-label`, reveal + flow/tutor keyframes, global `prefers-reduced-motion` kill-switch.
- `app/root.tsx`: fixed pill `Navbar` (hidden on `/embed`), 76/80px spacer, `PwaInstallPrompt`, `Outlet`, `Toaster`. No global footer, no page shell — pages hand-roll widths (`max-w-xl`…`1600px`).
- Home is already a 12-col `ui-card` grid (hero 8 + preview 4, features 7 + learn 5, three 4s, CTA band 12, inline footer 12).
- Playground: `lg:grid-cols-3` — sticky left column (Toolbar, save/share/export/tour, CodeEditor, ExecutionLog, WatchPanel) beside right column (Timeline, Scope+CallStack, FlowGraph, TutorPanel). Compare stacks two Workspaces at `xl`. Dashboard reuses Workspace + `DashboardSections`.

## Design system

Tokens: `--radius-tile:1.5rem` (tile), `--radius-card` becomes tile alias for legacy `ui-card`, `--radius-control:0.75rem` (inner), `--space-gutter:1rem`, `--color-surface-muted` (slate-100/slate-800), `--color-surface-dark` (slate-950), `--shadow-tile`, `--shadow-tile-hover`, `--duration-tile:200ms`. Colours/fonts/text scale/dark mode unchanged. `.ui-card` gains its intended hairline border.

Components (`src/components/ui/bento.tsx`):

- `BentoGrid` — `grid grid-cols-1 md:grid-cols-6 lg:grid-cols-12 gap-4`, shell `mx-auto w-full max-w-[1600px] px-4 sm:px-6 lg:px-10`.
- `Tile` — polymorphic `as` (`div|section|article|header|footer|nav|aside`), `span`/`tabletSpan`/`mobileSpan` via static Tailwind class lookup maps (never interpolated class names), variants `default|muted|accent|soft|dark`, `interactive` (hover lift shadow/translate, `motion-safe:` only, 200ms).

## Per-page tile map

Global: Navbar → wide tile aligned to shell (sticky top, same links/toggles/mobile menu semantics); shared `Footer` tile (Home's current footer content) in root on all routes except `/embed`.

- **Home:** hero `8`, dark live-preview `4`; features-image `7`, learn `5`; debug/challenges/tutor `4`×3; CTA `12` accent; footer `12`.
- **How it works:** intro `12`; steps `4+4+4` then `6+6`; amber scope `12`.
- **Docs:** intro `12`, TOC `12`; sections `6+6`, Supported JS `12`, Challenges/Tutor `6+6`, Privacy/Embed `6+6`, API `12`.
- **Lessons:** intro `12`; per lesson code/Try-it `7` + questions/check `5`.
- **Contact:** form `7`, Quick Help `5`, support-email `6`, social `6`.
- **Challenges:** intro `12`; cards `4`×3. **Challenge detail:** header `12`, Workspace, submit/result `12`.
- **Leaderboard:** header+tabs `12`, table `12`. **Profile:** identity `8`, stats `3`×4, CTA `12`.
- **Dashboard:** header `12`, Workspace, stats `4`×3, sessions `7`, progress `5`.
- **Admin:** header `12`, stats `3`×4, tabs `12`, panel `12`.
- **Login/Register:** single centred tile `5` (OAuth inside). **Offline:** single centred tile. **Styleguide:** buttons + Tile specimens.
- **Playground (full re-layout):** controls `12`; editor `5` + flow graph `7` (dominant); timeline `12`; scope/call-stack/watch `4`×3; log/tutor `6`+`6`. DOM order = mobile importance order. Compare: A then B full-width.
- **Embed:** exempt (inherits radius tokens only).

## Interaction/quality

Hover lift on clickable tiles only; visible `focus-visible` rings preserved; logical DOM order (no CSS reordering); mobile single-column by importance, no horizontal scroll (tables/code keep internal `overflow-x-auto`); reduced-motion via existing global rule + `motion-safe:`; screenshots at 375/768/1280/1920 per gate.

## Gates

1. Tokens + components + Home sample (+ shell) → user approval.
2. Playground (+Compare) → user approval.
3. Remaining pages → final verification, changed-files list.
