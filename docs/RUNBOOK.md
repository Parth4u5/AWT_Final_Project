# Runbook — JS Flow Visualizer

Operational reference for provisioning, rotating, revoking, deploying and rolling back
the services behind the deployed demo. Read [`INSTALLATION.md`](./INSTALLATION.md) for
local fail-fast gates first; this document covers what happens **after** a developer
has a working checkout.

> **Status (Phase 0):** all dashboard URLs below are placeholders. The human owner of
> Task 0 (`docs/BUILD_LIST.md` §5.7) must fill them in and complete the credential
> rotation before the Phase 0 gate can be declared green. No real credential belongs
> in this file or in any `.env.example`.

## Service inventory

| Service             | Purpose                              | Dashboard URL (fill in)                                                              | Credential stored in      |
| ------------------- | ------------------------------------ | ------------------------------------------------------------------------------------ | ------------------------- |
| MongoDB Atlas       | Primary database (prod + shared dev) | `<ATLAS_DASHBOARD_URL>`                                                              | `MONGO_URI`               |
| Vercel — web        | React app, SSR + static pages        | `<NEW_V3_WEB_URL>` (old v2: jsflow-web-v2.vercel.app, retired)                       | Vercel dashboard env vars |
| Vercel — api        | Fastify/Express API, serverless      | `<NEW_V3_API_URL>` (old v2: jsflow-api-v2.vercel.app, broken — see DEPLOYMENT-FRESH) | Vercel dashboard env vars |
| Upstash Redis       | Shared rate-limit store (Phase 4+)   | `<UPSTASH_URL>`                                                                      | `REDIS_URL`               |
| OpenRouter          | AI tutor (Phase 6+, free models)     | `<OPENROUTER_CONSOLE_URL>`                                                           | `OPENROUTER_API_KEY`      |
| Sentry              | Error tracking, both apps            | `<SENTRY_URL>`                                                                       | `SENTRY_DSN`              |
| Plausible / PostHog | Funnel analytics (Phase 7)           | `<ANALYTICS_URL>`                                                                    | client-side site id       |
| Uptime monitor      | Pings `/api/health/ready`            | `<UPTIME_URL>`                                                                       | monitor URL only          |

**Vercel monorepo settings (Phase 1 task 1.10 — dashboard, human-owned):** the Vercel
Root Directory setting is per project, not a file. Set Root Directory to `apps/web` for
the web project and `apps/api` for the API project, and pin **Node.js Version 22.x** on
both (the old v2 projects ran Node 26.x). The API project builds
`src/api/index.ts` with `@vercel/node` (see `apps/api/vercel.json`) and its Install
Command must run from the repo root and build the workspace packages
(`cd ../.. && pnpm install --frozen-lockfile && pnpm --filter @jsflow/shared --filter @jsflow/engine build`)
so `@jsflow/shared`/`@jsflow/engine` resolve to `dist/*.js` in the function; the web
project uses the React Router framework preset
(see "Deployment — exact commands" below and [DEPLOYMENT-FRESH.md](./DEPLOYMENT-FRESH.md)).
Copy every env var from `.env.example` into Production,
Preview and Development separately; never share production credentials with previews.

The uptime monitor target is `https://<api-domain>/api/health/ready`. Liveness is
`GET /api/health`; readiness is `GET /api/health/ready` (pings MongoDB). A red readiness
check means the app may still render from cache but cannot save or authenticate — treat
it as an incident.

## Provisioning

1. **Atlas** — create the cluster and a database user with the least privilege needed
   (`readWrite` on the app database). Copy the connection string into `MONGO_URI`.
   Never reuse the credential revoked in Task 0.
2. **Vercel** — create one project per app. Set Root Directory to `apps/web` and
   `apps/api` respectively after Phase 1 moves the apps. Fill env vars per environment
   (production, preview, development); preview and production must not share secrets
   that would let a PR write production data.
3. **Upstash** — create a Redis database in the same region as the API; copy the URL
   into `REDIS_URL` (consumed from Phase 4).
4. **OpenRouter** — create an API key (free models only by default); store it
   only in the API's environment. The key must never reach the browser.
5. **Sentry** — create one project per app; copy each DSN. Upload source maps in the
   deploy pipeline once Phase 7 lands.
6. **Plausible / PostHog** — add the site; record the public site id (not a secret).
7. **Uptime** — add a 60-second HTTP monitor on `/api/health/ready` with an alert
   channel the owner actually reads.

After provisioning every service, run **G7** (`pnpm exec tsx scripts/check-env.ts` with the
variables exported) and **G12** (deploy health) from `docs/INSTALLATION.md` before
starting feature work. Both must pass locally and on a Vercel preview deploy.

## Deployment — exact commands (task 7.11)

Everything except the Vercel browser login is scriptable from this checkout.
Run in PowerShell from the repo root. Values for secrets are prompted by
`vercel env add` (never type them into chat, git, or a `.env` you commit).

> **Brand-new deployment?** Follow [DEPLOYMENT-FRESH.md](./DEPLOYMENT-FRESH.md)
> instead — it creates a new `jsflow_v3` database, a new Upstash database,
> and new `jsflow-api-v3` / `jsflow-web-v3` Vercel projects step by step.
> The commands below are the same flow in compact form. Either way, commit
> and push the serverless-dist fix first (`@jsflow/shared`/`@jsflow/engine`
> build to `dist/*.js`) — deploying without it reproduces the v2 API crash
> (`ERR_MODULE_NOT_FOUND` on `@jsflow/shared/src/index.ts`).

**0. Prerequisites (one-time, browser steps only you can do)**

```powershell
npm install -g vercel
vercel login
```

Also create the two free-tier backing services now (dashboard URLs go in the
inventory table above once created):

- **Upstash** (console.upstash.com → Create Database → Redis, any region):
  copy the **REST URL** and **REST Token** from the database's REST API panel.
  These are `REDIS_URL` (the `https://…upstash.io` URL, **not** a `redis://`
  string) and `REDIS_TOKEN`. Without them rate limits fall back to
  per-process memory, which serverless instances can bypass.
- **Sentry** (optional): create `node` and `react` projects; copy each DSN.
  Without them error tracking stays disabled (safe no-op).

**1. Link both projects (no deploy yet; note the assigned domains)**

For a brand-new deployment first remove stale v2 links/artifacts
(`.vercel/` in root, `apps/api`, `apps/web`, plus pulled `.env.local`
files), then link the **new v3 projects**:

```powershell
cd apps\api
vercel link --project jsflow-api-v3
cd ..\web
vercel link --project jsflow-web-v3
```

If asked for a framework preset: web = **React Router** (build command
defaults to this repo's `react-router build`), api = **Other**. Copy both
assigned domains from the Vercel dashboard (e.g. `jsflow-api-v3.vercel.app`,
`jsflow-web-v3.vercel.app`) — the steps below need them.

Dashboard settings that must be set on the new projects (see
[DEPLOYMENT-FRESH.md](./DEPLOYMENT-FRESH.md) §6 for the full table):
Root Directory `apps/api` / `apps/web`, **Node.js Version 22.x** on both,
and on the API project the Install Command
`cd ../.. && pnpm install --frozen-lockfile && pnpm --filter @jsflow/shared --filter @jsflow/engine build`
(which builds the workspace packages to `dist/*.js` for the function).
Skipping that install command reproduces the v2 crash.

**2. API environment variables (Production), then deploy the API**

```powershell
cd ..\api
vercel env add MONGO_URI production            # new jsflow_v3 Atlas URI (DEPLOYMENT-FRESH §3/§5)
vercel env add JWT_SECRET production           # 32+ random chars (openssl rand -hex 32)
vercel env add CSRF_SECRET production          # different 32+ random chars
vercel env add ALLOWED_ORIGINS production      # exactly https://<web-domain> (no trailing slash)
vercel env add REDIS_URL production            # Upstash REST URL (https://…)
vercel env add REDIS_TOKEN production          # Upstash REST token
vercel env add OPENROUTER_API_KEY production   # from apps/api/.env (server-only)
vercel env add OPENROUTER_MODEL production     # nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free
vercel env add OPENROUTER_CHEAP_MODEL production
vercel deploy --prod
```

(`apps/api/vercel.json` uses modern `functions` + `rewrites`: `/api/*` is
rewritten to `src/api/index.ts` with `maxDuration: 60` for the tutor SSE
stream. The `@jsflow/shared` / `@jsflow/engine` imports in that function
resolve to their built `dist/*.js` — ensure the API project's Install
Command in step 1 built them, or the function crashes at import with
`ERR_MODULE_NOT_FOUND`.)

**3. Web environment variable, then deploy the web app**

```powershell
cd ..\web
vercel env add VITE_API_BASE_URL production    # https://<api-domain>/api  (the /api suffix is required)
vercel deploy --prod
```

Optional web vars follow the same pattern: `VITE_SENTRY_DSN`,
`VITE_ANALYTICS_PROVIDER` + `VITE_PLAUSIBLE_DOMAIN` **or**
`VITE_POSTHOG_KEY`/`VITE_POSTHOG_HOST`. Optional API vars: `SENTRY_DSN`,
`GOOGLE_CLIENT_ID/SECRET`, `GITHUB_CLIENT_ID/SECRET` (redirect URIs:
`https://<api-domain>/api/auth/oauth/<provider>/callback`),
`OAUTH_REDIRECT_BASE`.

**4. Verify the deployment**

```powershell
curl.exe https://<api-domain>/api/health/ready
curl.exe https://<api-domain>/api/tutor/status
```

Expect `{"db":"connected",…}` and `{"enabled":true,…}`. Then open
`https://<web-domain>` incognito, run a playground example, register, save
a session, and solve one challenge. Finally replace the `<…>` URLs in the
inventory table above, put the live URL in `README.md` (the marked
`LIVE_DEMO_URL` comment), and point the uptime monitor at
`https://<api-domain>/api/health/ready`.

## Rotation and revocation

| Secret                 | Rotate by                                                                                                                   | Invalidates                                                 | Revoke by                                               |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------- |
| Atlas DB user password | Create a **new** DB user on the **same** cluster, update `MONGO_URI` everywhere, verify, then delete the old user           | Old connections only — data and cluster are preserved (D13) | Delete the old DB user in Atlas                         |
| `JWT_SECRET`           | Generate 32+ random bytes (`openssl rand -hex 32`), set in every environment                                                | **All** previously issued access tokens — intended          | Overwrite the old value; no token can be forged with it |
| Refresh-token families | `PATCH` the user's status to `banned` or revoke the family record (Phase 4)                                                 | All refresh tokens in that family                           | Mark `revokedAt` on the `RefreshToken` documents        |
| `CSRF_SECRET`          | Generate a new independent 32+ char value                                                                                   | Outstanding CSRF cookies                                    | Update every environment together                       |
| `REDIS_URL`            | Create a new Upstash database, update env, verify rate limits, delete the old database                                      | Rate-limit counters (reset is acceptable)                   | Delete old database                                     |
| `OPENROUTER_API_KEY`   | Create a new key, update API env, verify the tutor, then revoke the old key                                                 | In-flight tutor requests only                               | Revoke in the OpenRouter console                        |
| `SENTRY_DSN`           | Recreate the project key if exposed; update env                                                                             | Event ingestion from old builds                             | Revoke the DSN key in Sentry                            |
| Seed admin password    | Set a new `SEED_ADMIN_PASSWORD`, re-run `pnpm seed` **after** clearing the old hash (Phase 4 owns the proper rotation path) | Local/admin login with the old password                     | Replace the stored `passwordHash`                       |

Rules: rotate in the same order everywhere (local `.env` → Vercel preview → Vercel
production), verify the app boots after each step, and never commit a filled env file.
The cluster **host** does not change on rotation — the revoked credential is the DB
user, so `apps/api/src/config/env.ts` deliberately matches the user marker, not the host.

## Task 0 — credential incident response (human-owned)

The leaked `backend/.env` was public from the initial commit. Rotation alone is not
enough; follow §5.7 of the build list in order:

1. Confirm **preserve data** (Q1/D13 — confirmed by the owner 2026-11-21).
2. Create a new Atlas DB user, update `MONGO_URI` locally and in every Vercel
   environment, verify the connection, then **delete the old DB user**.
3. Audit Atlas access logs for unexpected connections, collections, users or data.
   Assume the database was read. Record the findings here.
4. Rotate `JWT_SECRET` — every old token becomes forgeable otherwise.
5. Purge history with `git filter-repo --path backend/.env --invert-paths`, force-push,
   then verify `git log --all -p | Select-String "MONGO_URI"` is empty. Do this
   **before** branch protection is enabled.
6. Delete the backdoor-created `admin@jsflow.local` user; the admin comes from
   `pnpm seed` (see `scripts/seed.ts`) using `SEED_ADMIN_*` env vars.
7. Rotate any other credential ever committed. Delete the stale local `backend/.env`
   once the new one is in place.

Local convenience: `docker compose up -d` starts `mongo:7`, then export `MONGO_URI`,
`SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` (and optionally `SEED_ADMIN_NAME`) and run
`pnpm seed`. The seed is idempotent: natural keys plus `$setOnInsert` mean a second
run inserts nothing. Verify with `pnpm test:seed`.

## Rollback

1. **Deploy** — in Vercel, open the deployment and choose "Promote to Production"
   on the last known-good deployment. Do not re-run a migration as a rollback.
2. **Schema/data** — Phase 0 changes no production data besides the deliberate admin
   cleanup. Later migrations must be forward-only and reversible by restoring an
   Atlas snapshot; take a snapshot before any migration.
3. **Secret** — if a rotated secret breaks the deploy, restore the previous value
   from the password manager (never from git), redeploy, then investigate. Never
   restore a credential that Task 0 revoked.
4. **Verify** — after rollback, `GET /api/health/ready` must be green and the uptime
   monitor must recover. Record the incident in `docs/CASE_STUDY.md` only when it is
   safe to disclose.

## Health checks and gates

- Local: `pnpm exec tsx scripts/check-env.ts` (**G7** — hard stop on missing/placeholder env),
  `pnpm exec tsx scripts/check-env.regression.ts`, `node scripts/check-docs.mjs`.
- Boot: `GET /api/health` (liveness), `GET /api/health/ready` (MongoDB ping).
- CI: `pnpm lint && pnpm typecheck && pnpm test && pnpm test:seed && pnpm build`
  on Node 22 and 24; branch protection requires all of them plus one review.
- Deploy: **G12** — a preview deploy must boot and serve `/api/health/ready` before
  merging to `main`.
