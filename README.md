# JS Flow Visualizer

<!-- status: phase-7-development-complete -->

[![CI](https://github.com/Parth4u5/AWT_Final_Project/actions/workflows/ci.yml/badge.svg)](https://github.com/Parth4u5/AWT_Final_Project/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

A learning tool that aims to show JavaScript code executing step by step — the call stack, scope, and
control flow rendered as a live graph you can scrub, step, and break on.

> **Status: Phases 0–7 development complete.** A real AST interpreter (Web Worker) with CodeMirror,
> breakpoints, timeline scrubbing, scope/call-stack panels and a dynamic flow graph; secure session auth
> (rotating refresh tokens), saved sessions and sharing, server-graded challenges with XP/streaks and a
> leaderboard, an SSE **AI tutor** on free-tier OpenRouter models, OAuth, PWA/offline, embeds, export and
> EN/Hindi chrome — behind asserted CI gates (200+ tests, Lighthouse scores, bundle budget, engine
> coverage ≥ 90%). The old v2 API deployment broke (serverless workspace-import crash, since fixed
> in-repo); a brand-new v3 deployment is prepared — follow
> [docs/DEPLOYMENT-FRESH.md](./docs/DEPLOYMENT-FRESH.md) (runbook:
> [docs/RUNBOOK.md](./docs/RUNBOOK.md)).

**Live demo:** https://jsflow-web-v2.vercel.app (v2 web only — API being redeployed as v3)

## What works today

Current state: every phase through 7 (development) is implemented and CI-green.

| Capability                            | Today                                                                                                    | Lands in        |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------- | --------------- |
| Monorepo, pinned toolchain, CI        | ✅ Lint, typecheck, test, build on Node 22 & 24                                                          | Phase 0 (done)  |
| Strict TypeScript apps + contracts    | ✅ `strict`, zero `any`, shared Zod `z.infer`                                                            | Phase 1 (done)  |
| Typed API client + engine tests       | ✅ 6 web + 3 API + 3 shared tests; 2 compile-time type assertions (`typecheck`)                          | Phase 1 (done)  |
| Local MongoDB + seed                  | ✅ Present, unit-tested (live check needs Docker)                                                        | Phase 0 (done)  |
| Engine (AST interpreter + events)     | ✅ `packages/engine`, 66 tests, 92.15% statements/lines (≥90% CI gate)                                   | Phase 2 (done)  |
| Step-by-step execution UI             | ✅ Workspace runs the engine in a Web Worker with timeline and step controls                             | Phase 3 (done)  |
| Loops and conditions                  | ✅ Engine and workspace support them                                                                     | Phase 3 (done)  |
| Function call tracking / call stack   | ✅ Call/return events shown in the call-stack panel                                                      | Phase 3 (done)  |
| Scopes, closures, replay, breakpoints | ✅ Scope inspector, scrubber and gutter breakpoints                                                      | Phase 3 (done)  |
| CodeMirror editor + flow graph        | ✅ CodeMirror 6 + dynamic trace graph with engine-aware lint/autocomplete                                | Phase 3 (done)  |
| Accounts, saved sessions, sharing     | ✅ Rotating-refresh session auth, saved sessions + step deep links, anonymous URL sharing                | Phases 4–5 done |
| Challenges, XP, streaks, leaderboard  | ✅ Server-graded by the same sandboxed engine; public profiles included                                  | Phase 5 done    |
| AI tutor                              | ✅ SSE explanations of the current step (30-day cache, 50/day per user)                                  | Phase 6 done    |
| OAuth, PWA, embeds, i18n, analytics   | ✅ Env-gated: Google/GitHub sign-in, offline playground, embed widget, EN/Hindi chrome, funnel analytics | Phase 7 done    |

The original "engine" this project started from was a regex line-splitter that could do none of the above;
it was replaced wholesale by the AST interpreter (see [docs/CASE_STUDY.md](./docs/CASE_STUDY.md)).

## Roadmap

| Phase | Name                      | Length     | Ships                                     |
| ----- | ------------------------- | ---------- | ----------------------------------------- |
| 0     | Setup & Foundation        | ~1 week    | Agent tasks done; human Task 0 pending    |
| 1     | TypeScript Migration      | ~1 week    | Done — typed app, contracts, engine tests |
| 2     | The Engine                | ~3 weeks   | The app finally works                     |
| 3     | UI/UX Rebuild             | ~2 weeks   | A polished, accessible visualizer         |
| 4     | Backend v2                | ~1.5 weeks | Secure auth, real data model              |
| 5     | Product Depth             | ~2 weeks   | Challenges, XP, sessions, admin           |
| 6     | The AI Tutor              | ~5 days    | AI explanations of any step               |
| 7     | Portfolio Polish & Launch | ~1.5 weeks | Deploy-ready portfolio piece              |

Development for every phase above is complete; the remaining step is the brand-new
production deployment (v3) — follow [docs/DEPLOYMENT-FRESH.md](./docs/DEPLOYMENT-FRESH.md)
step by step (runbook: [docs/RUNBOOK.md](./docs/RUNBOOK.md)).

## Getting started (about five minutes)

The full, fail-fast walkthrough lives in **[docs/INSTALLATION.md](./docs/INSTALLATION.md)**. The short
version:

```powershell
# 1. Prerequisites: Node 22 LTS (.nvmrc), pnpm via corepack, Docker
corepack enable
git clone https://github.com/Parth4u5/AWT_Final_Project.git
cd AWT_Final_Project

# 2. Install from the repository root (never inside a package)
pnpm install --frozen-lockfile

# 3. Copy the examples to .env in each app and fill in real values
#    (see the environment table below and INSTALLATION.md §9):
#      apps/api/.env.example -> apps/api/.env   (API)
#      apps/web/.env.example -> apps/web/.env   (web)

# 4. Start MongoDB and seed it. The seed is idempotent — a second run inserts
#    nothing (verified by `pnpm test:seed`). Export SEED_ADMIN_EMAIL and
#    SEED_ADMIN_PASSWORD first; see docs/RUNBOOK.md.
docker compose up -d
pnpm seed

# 5. Run the web app and API together
pnpm dev
```

If any gate fails, **stop and fix it** — INSTALLATION.md documents every threshold and its remedy.

### Environment variables

| Variable                                      | Required   | Rule                                                                         |
| --------------------------------------------- | ---------- | ---------------------------------------------------------------------------- |
| `MONGO_URI`                                   | Always     | Must use the rotated Atlas user; never the leaked credential                 |
| `JWT_SECRET`                                  | Always     | ≥ 32 random characters; never `dev_secret_change_me`                         |
| `CSRF_SECRET`                                 | Always     | ≥ 32 random characters; distinct from `JWT_SECRET`                           |
| `ALLOWED_ORIGINS`                             | Always     | Explicit comma-separated list; `*` is forbidden                              |
| `REDIS_URL` + `REDIS_TOKEN`                   | Production | Upstash REST endpoint + token; in-memory limits are bypassable on serverless |
| `OPENROUTER_API_KEY`                          | Phase 6+   | Server-only; warning if absent — the tutor hides, visualizer still works     |
| `OPENROUTER_MODEL` / `OPENROUTER_CHEAP_MODEL` | Optional   | Free-model defaults (`nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free`)   |
| `SENTRY_DSN`                                  | Deploy     | Warning if absent locally                                                    |
| `PORT`                                        | API        | Defaults to `5000`                                                           |

The API fails fast at boot on a missing or placeholder secret. Never commit a `.env` file.

## Architecture

The target is a pnpm/Turborepo monorepo: `apps/web` (React 19), `apps/api` (Fastify 5), `packages/engine`
(a pure TypeScript interpreter that runs in a Web Worker and on the server), and `packages/shared` (Zod
schemas that define the client/server contract once).

For the full picture — request flows, the Run pipeline, auth, and deployment — read the
**[System Flow Guide](./docs/SYSTEM_FLOW.md)**. The build order and rationale are in
**[docs/BUILD_LIST.md](./docs/BUILD_LIST.md)**.

## Documentation

- [BUILD_LIST.md](./docs/BUILD_LIST.md) — the specification and phase plan
- [SYSTEM_FLOW.md](./docs/SYSTEM_FLOW.md) — architecture and runtime flows
- [INSTALLATION.md](./docs/INSTALLATION.md) — fail-fast setup checklist
- [RUNBOOK.md](./docs/RUNBOOK.md) — service inventory, exact deploy commands, rotation/rollback
- [DEPLOYMENT-FRESH.md](./docs/DEPLOYMENT-FRESH.md) — brand-new (v3) deployment from scratch, step by step
- [ADRs](./docs/adr/) — architecture decision records (001–006)
- [CASE_STUDY.md](./docs/CASE_STUDY.md) — the written project write-up, built alongside the code

## License

[MIT](./LICENSE) © 2026 Parth Thanki.
