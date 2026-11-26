# JS Flow Visualizer

<!-- status: phase-2-engine-complete -->

[![CI](https://github.com/Parth4u5/AWT_Final_Project/actions/workflows/ci.yml/badge.svg)](https://github.com/Parth4u5/AWT_Final_Project/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

A learning tool that aims to show JavaScript code executing step by step — the call stack, scope, and
control flow rendered as a live graph you can scrub, step, and break on.

> **Status: Phase 2 engine complete; the UI still uses the legacy simulator.** `packages/engine` now has a
> real AST interpreter with closures, recursion, control flow, a sandbox, builtins, a grader and a typed
> event stream (66 tests, 92.15% statement/line coverage — gated at ≥90% in CI; branch coverage is reported but not gated). The workspace UI is intentionally unchanged until Phase 3 wires
> it directly to the event stream. Human-owned gates remain: credential rotation (Task 0), the Vercel API
> deploy, and live Mongo checks needing Docker. See [docs/RUNBOOK.md](./docs/RUNBOOK.md).

## What works today

Be honest about the current state: this is a foundation, not a finished product.

| Capability                            | Today                                                                           | Lands in       |
| ------------------------------------- | ------------------------------------------------------------------------------- | -------------- |
| Monorepo, pinned toolchain, CI        | ✅ Lint, typecheck, test, build on Node 22 & 24                                 | Phase 0 (done) |
| Strict TypeScript apps + contracts    | ✅ `strict`, zero `any`, shared Zod `z.infer`                                   | Phase 1 (done) |
| Typed API client + engine tests       | ✅ 6 web + 3 API + 3 shared tests; 2 compile-time type assertions (`typecheck`) | Phase 1 (done) |
| Local MongoDB + seed                  | ✅ Present, unit-tested (live check needs Docker)                               | Phase 0 (done) |
| Engine (AST interpreter + events)     | ✅ `packages/engine`, 66 tests, 92.15% statements/lines (≥90% CI gate)          | Phase 2 (done) |
| Step-by-step execution UI             | ❌ Workspace still uses the legacy simulator; event-stream UI lands in Phase 3  | Phase 3        |
| Loops and conditions                  | ✅ Engine supports them; UI wiring pending                                      | Phase 2/3      |
| Function call tracking / call stack   | ✅ Engine emits call/return events; UI wiring pending                           | Phase 2/3      |
| Scopes, closures, replay, breakpoints | ✅ Generator interpreter supports pause/resume; UI wiring pending               | Phase 2/3      |
| CodeMirror editor + flow graph        | ❌ Not implemented                                                              | Phase 3        |
| Accounts, saved sessions, sharing     | ❌ Not implemented                                                              | Phases 4–5     |
| AI tutor                              | ❌ Not implemented                                                              | Phase 6        |

The pre-existing UI shell advertised loops, conditions, and function-call tracking, but those claims were
never true — the old "engine" was a regex line-splitter. They are listed above as targets, not features.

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

| Variable            | Required  | Rule                                                         |
| ------------------- | --------- | ------------------------------------------------------------ |
| `MONGO_URI`         | Always    | Must use the rotated Atlas user; never the leaked credential |
| `JWT_SECRET`        | Always    | ≥ 32 random characters; never `dev_secret_change_me`         |
| `CSRF_SECRET`       | Always    | ≥ 32 random characters; distinct from `JWT_SECRET`           |
| `ALLOWED_ORIGINS`   | Always    | Explicit comma-separated list; `*` is forbidden              |
| `REDIS_URL`         | Phases 4+ | Shared store; in-memory rate limits are bypassable           |
| `ANTHROPIC_API_KEY` | Phase 6+  | Warning if absent — the tutor hides, visualizer still works  |
| `SENTRY_DSN`        | Deploy    | Warning if absent locally                                    |
| `PORT`              | API       | Defaults to `5000`                                           |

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
- [ADRs](./docs/adr/) — architecture decision records (001–006)
- [CASE_STUDY.md](./docs/CASE_STUDY.md) — the written project write-up, built alongside the code

## License

[MIT](./LICENSE) © 2026 Parth Thanki.
