<p align="center">
  <img src="./docs/assets/repo-banner.svg" alt="JS Flow Visualizer — watch JavaScript execute, step by step" width="100%">
</p>

# JS Flow Visualizer

<!-- status: phase-7-development-complete -->

[![CI](https://github.com/Parth4u5/AWT_Final_Project/actions/workflows/ci.yml/badge.svg)](https://github.com/Parth4u5/AWT_Final_Project/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-Online-brightgreen.svg)](https://jsflow-web-v3.vercel.app)
[![Node](https://img.shields.io/badge/Node-%3E%3D22-green.svg)](https://nodejs.org)
[![Tests](https://img.shields.io/badge/Tests-301%20passing-brightgreen.svg)](#testing--quality-gates)

**Learn JavaScript by watching it execute.** Write code, then step through it like a debugger —
watch the call stack grow, inspect scopes and closures, and follow control flow as a live graph.
Progress with server-graded challenges, save and share your sessions, and ask an AI tutor to explain
any step you're stuck on.

|             | URL                                                                |
| ----------- | ------------------------------------------------------------------ |
| **Web app** | https://jsflow-web-v3.vercel.app                                   |
| **API**     | https://js-flow-v3.vercel.app/api (`/api/health/ready` for status) |

## Screenshots

<p align="center">
  <img src="./apps/web/public/screenshots/playground.png" alt="Playground: code editor with step-by-step execution, timeline and flow graph" width="31%">
  <img src="./apps/web/public/screenshots/challenges.png" alt="Challenges: coding exercises graded by the engine" width="31%">
  <img src="./apps/web/public/screenshots/leaderboard.png" alt="Leaderboard: XP rankings" width="31%">
</p>
<p align="center">
  <sub>Playground execution · Challenges · Leaderboard</sub>
</p>

## Features

| Area                    | What you get                                                                                                                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Execution engine**    | A real AST interpreter (not regex line-splitting) running in a Web Worker — step, scrub the timeline, set breakpoints, inspect scopes and the call stack, with runaway-program and sandbox limits |
| **Editor & flow graph** | CodeMirror 6 with JavaScript-aware lint/autocomplete and a dynamic trace graph that reacts to every step                                                                                          |
| **Accounts & sharing**  | Secure session auth with rotating refresh tokens, CSRF protection, saved sessions with step deep-links, and anonymous URL sharing                                                                 |
| **Challenges**          | Server-graded exercises using the same sandboxed engine — XP, streaks, progress, public profiles, and a leaderboard                                                                               |
| **AI tutor**            | Streaming (SSE) explanations of the current step, line, or error — cached for 30 days, rate-limited per user, on free-tier OpenRouter models                                                      |
| **Platform**            | Optional Google/GitHub OAuth, installable PWA with offline playground, embeddable widget, export, EN/Hindi UI, and privacy-friendly analytics hooks — all env-gated                               |

## How it works

```mermaid
flowchart LR
    subgraph Browser["Browser"]
        Editor["CodeMirror editor"] --> Worker["Engine in Web Worker"]
        Worker --> Timeline["Timeline, scope and call-stack panels"]
        Worker --> Graph["Live flow graph"]
    end
    Browser -->|"REST + cookies / JWT"| API["Fastify API"]
    API --> DB[("MongoDB Atlas")]
    API -->|"Server-graded submissions"| Engine["packages/engine"]
    API -->|"SSE explanations"| Tutor["OpenRouter AI tutor"]
    API --> Redis[("Upstash Redis<br/>rate limiting")]
```

- **One contract, defined once** — request/response shapes live as Zod schemas in `packages/shared` and are inferred as types on both sides; there are no hand-written duplicate types.
- **One engine, two runtimes** — `packages/engine` is a pure TypeScript interpreter with no DOM/Node APIs, so it runs identically in the browser (for visualization) and on the server (for grading challenges fairly).
- **Fail-fast configuration** — the API refuses to boot on missing or placeholder secrets, so misconfiguration is loud and early instead of a silent fallback.

Deeper flows (auth, the Run pipeline, deployment) are documented in [docs/SYSTEM_FLOW.md](./docs/SYSTEM_FLOW.md).

## Tech stack

| Layer           | Choices                                                                                                                                    |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Frontend        | React 19 · React Router 7 (SSR + prerender) · Vite 8 · Tailwind CSS 4 · CodeMirror 6 · XYFlow · Zustand · TanStack Query                   |
| Backend         | Fastify 5 · Zod validation · Mongoose 9 · Argon2id password hashing · JWT + rotating refresh tokens · CSRF · rate limiting (Upstash Redis) |
| Engine & shared | Pure TypeScript AST interpreter (`@babel/parser` for parsing only) · Zod schemas shared via `z.infer`                                      |
| AI tutor        | OpenRouter chat completions over SSE, free-tier models, server-side only                                                                   |
| Platform        | pnpm 10 workspaces + Turborepo · MongoDB Atlas · Vercel (web + API) · GitHub Actions CI (Node 22 & 24)                                     |

## Quick start

Prerequisites: [Node.js](https://nodejs.org) 22 LTS (`.nvmrc`), pnpm via corepack, and Docker (for local MongoDB) or a MongoDB Atlas URI.

```powershell
git clone https://github.com/Parth4u5/AWT_Final_Project.git
cd AWT_Final_Project
corepack enable

# Install from the repository root (never inside a package)
pnpm install --frozen-lockfile

# Configure: copy each example and fill in real values (never commit a filled .env)
#   apps/api/.env.example -> apps/api/.env
#   apps/web/.env.example -> apps/web/.env

# Local database + idempotent seed (1 admin, 22 examples, challenges)
docker compose up -d
$env:SEED_ADMIN_EMAIL = "admin@example.com"        # your admin login
$env:SEED_ADMIN_PASSWORD = 'choose-a-strong-one'   # hashed automatically by the seed
pnpm seed

# Run web + API together
pnpm dev
```

Then open:

- Web app: http://localhost:5173 (proxies `/api` to the API)
- API health: http://localhost:5000/api/health · ready: `/api/health/ready`

The full fail-fast setup checklist — every gate, threshold, and remedy — is in [docs/INSTALLATION.md](./docs/INSTALLATION.md). If any gate fails, stop and fix it there before continuing.

### Environment variables (essentials)

| Variable                     | Required   | Notes                                                                  |
| ---------------------------- | ---------- | ---------------------------------------------------------------------- |
| `MONGO_URI`                  | Always     | MongoDB connection string using a dedicated DB user                    |
| `JWT_SECRET` / `CSRF_SECRET` | Always     | ≥ 32 random characters each, and distinct from each other              |
| `ALLOWED_ORIGINS`            | Always     | Explicit comma-separated origins; `*` is forbidden                     |
| `REDIS_URL` + `REDIS_TOKEN`  | Production | Upstash REST endpoint + token for shared rate limiting                 |
| `OPENROUTER_API_KEY`         | Optional   | Server-only; without it the tutor hides and the visualizer still works |
| `VITE_API_BASE_URL` (web)    | Production | e.g. `https://<api-domain>/api` — the `/api` suffix is required        |

## Project structure

```
apps/
  web/            React 19 + React Router app (playground, accounts, challenges, tutor UI)
  api/            Fastify 5 API (auth, sessions, challenges, leaderboard, AI tutor)
packages/
  engine/         Pure TypeScript AST interpreter — runs in a Web Worker and on the server
  shared/         Zod contracts shared by web and API (single source of truth)
scripts/          Seed, migrations, and repo checks (docs, workspace, env)
docs/             Installation, system flow, runbook, ADRs, case study
tooling/          Shared TypeScript / lint configuration
```

## Deployment

Production runs on two Vercel projects from this monorepo: **`jsflow-web-v3`** (Root Directory `apps/web`, React Router preset) and **`js-flow-v3`** (Root Directory `apps/api`, function entry `api/index.ts`). The API's install command builds the workspace packages to `dist/` from the repo root — see [docs/DEPLOYMENT-FRESH.md](./docs/DEPLOYMENT-FRESH.md) for the complete brand-new-deployment walkthrough and [docs/RUNBOOK.md](./docs/RUNBOOK.md) for day-2 operations (rotation, rollback, health checks).

## Testing & quality gates

301 tests across 61 files, all passing locally and in CI (Node 22 & 24):

| Package           | Tests |
| ----------------- | ----- |
| `packages/engine` | 92    |
| `apps/web`        | 121   |
| `apps/api`        | 84    |
| `packages/shared` | 4     |

```bash
pnpm typecheck   # strict TypeScript, zero errors
pnpm lint        # ESLint, zero errors
pnpm test        # Vitest unit + integration (in-memory MongoDB)
pnpm build       # Turborepo build (web SSR + prerender, packages)
pnpm seed        # idempotent database seed
pnpm size        # bundle budget check (~57 kB brotlied vs 300 kB budget)
```

CI additionally gates on engine coverage (≥ 90%), Lighthouse scores, bundle size, and accessibility checks. See [docs/INSTALLATION.md](./docs/INSTALLATION.md) for thresholds.

## Documentation

- [Installation](./docs/INSTALLATION.md) — fail-fast setup checklist (about five minutes)
- [System Flow](./docs/SYSTEM_FLOW.md) — architecture, request flows, and the Run pipeline
- [Deployment (fresh)](./docs/DEPLOYMENT-FRESH.md) — brand-new v3 deployment from scratch
- [Runbook](./docs/RUNBOOK.md) — service inventory, exact deploy commands, rotation/rollback
- [Frontend](./docs/FRONTEND.md) — web app structure and conventions
- [Build list](./docs/BUILD_LIST.md) — the original specification and phase plan
- [ADRs](./docs/adr/) — architecture decision records (001–006)
- [Case study](./docs/CASE_STUDY.md) — how the regex prototype became a real AST interpreter

## Contributing

Contributions are welcome — please see [CONTRIBUTING.md](./CONTRIBUTING.md) for setup and conventions (Conventional Commits are enforced by commitlint + Husky). Found a security issue? See [SECURITY.md](./SECURITY.md) for responsible disclosure.

## License

[MIT](./LICENSE) © 2026 Parth Thanki.
