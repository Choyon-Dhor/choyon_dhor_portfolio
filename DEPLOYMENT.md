# Deployment Guide: Free Cloud Hosting (Cloudflare Pages + Cloudflare Workers + MongoDB Atlas)

This guide documents how to deploy **CHOYON//NEXUS** on a 100% free-tier architecture using **Cloudflare Pages** (frontend), **Cloudflare Workers with a SQLite Durable Object** (backend API), and your existing **MongoDB Atlas M0 Free** cluster—without requiring a credit card or custom domain.

---

## 1. Architecture Overview

```
Browser (Desktop / Mobile)
   │
   ├── Static React SPA & Public Assets ──► Cloudflare Pages (*.pages.dev)
   │     apps/client (Vite build → dist/)
   │     SPA fallback via public/_redirects
   │
   └── HTTPS REST API (/api/*) ───────────► Cloudflare Workers (*.workers.dev)
         apps/worker (src/index.ts)
           └── SQLite Durable Object (MongoApiObject)
                 └── Persistent MongoClient Pool (native mongodb driver)
                       └── Existing MongoDB Atlas M0 Free Cluster
                             Collections: users, sitesettings, pages,
                                          contentitems, contactmessages, mediaassets
```

### Why a SQLite Durable Object + Native MongoDB Driver?
- **Mongoose 8** relies on Node.js long-lived TCP socket internals that are incompatible with Cloudflare Workers' `workerd` runtime and exceed the Free-tier 10 ms CPU budget on cold starts.
- **Plain Workers** cannot reuse TCP connections across requests, causing high latency (~300 ms+) and connection churn against MongoDB Atlas M0's 500-connection limit.
- **Cloudflare's official MongoDB Atlas architecture** places the native `mongodb` Node.js driver inside a **SQLite-backed Durable Object** (`new_sqlite_classes: ["MongoApiObject"]`), which is included on the **Workers Free plan** and keeps a single warm connection pool alive across requests while preserving **100% of your existing Atlas collections and documents**.
- Your original Express 5 + Mongoose 8 server in `apps/server/` is preserved untouched for local Node.js/Docker use and rollback.

---

## 2. Required Free Accounts

1. **GitHub Free** — Hosts your repository (`Choyon-Dhor/choyon_dhor_portfolio`) for automatic Cloudflare Pages deployments.
2. **Cloudflare Free** — Provides Cloudflare Pages (frontend) and Cloudflare Workers + SQLite Durable Objects (backend) with free `.pages.dev` and `.workers.dev` subdomains. No credit card required.
3. **MongoDB Atlas M0 Free** — Your existing cluster and database (no new cluster needed).

---

## 3. Cloudflare Setup

### A. Install Dependencies & Authenticate Wrangler Locally
```bash
npm install
npx wrangler login
```
Verify your login:
```bash
npx wrangler whoami
```

### B. Backend — Cloudflare Workers (`apps/worker`)
Configuration lives in `apps/worker/wrangler.jsonc`:
- **Worker name**: `choyon-nexus-api`
- **Entry point**: `src/index.ts`
- **Compatibility**: `compatibility_date: "2025-12-01"`, `compatibility_flags: ["nodejs_compat"]`
- **Durable Object**: `MONGO_API` → `MongoApiObject` (`new_sqlite_classes` migration `v1`, Free-tier eligible)

> **Important**: Before deploying, update `"CLIENT_URL"` in `apps/worker/wrangler.jsonc` to your actual Cloudflare Pages URL (for example `https://choyon-dhor-portfolio.pages.dev`). You can list multiple allowed origins separated by commas.

### C. Frontend — Cloudflare Pages (`apps/client`)
In the Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**:
1. Select repository: `Choyon-Dhor/choyon_dhor_portfolio`
2. Production branch: `main` (or merge `feat/cloudflare-pages-workers-migration` into `main` first)
3. **Framework preset**: `Vite`
4. **Root directory (advanced)**: `apps/client`
5. **Build command**: `npm run build`
6. **Build output directory**: `dist`
7. **Environment variables (Production)**:
   - `VITE_API_URL` = `https://choyon-nexus-api.<your-subdomain>.workers.dev/api`
   - `NODE_VERSION` = `20`

SPA routing is handled automatically by `apps/client/public/_redirects` (`/* /index.html 200`).

---

## 4. MongoDB Atlas Configuration

**Do NOT delete, drop, or reseed your existing database.** The Worker connects directly to your existing Atlas database and uses the exact same collection names (`users`, `sitesettings`, `pages`, `contentitems`, `contactmessages`, `mediaassets`).

### Connection String
Ensure your `MONGODB_URI` includes the database name in the path:
```
mongodb+srv://<db_user>:<db_password>@<cluster>.mongodb.net/<database_name>?retryWrites=true&w=majority
```

### Network Access & Security Considerations
Cloudflare Workers run from Cloudflare's global edge network and **do not have a static outbound IP address on the Free plan**.
- To allow Workers to connect to MongoDB Atlas M0, you must add `0.0.0.0/0` in **Atlas → Network Access → Add IP Address**.
- **Security implications & mitigations**:
  - Allowing `0.0.0.0/0` means network-level IP filtering is relaxed, so **authentication strength is critical**.
  - Use a dedicated Atlas database user with **least-privilege** (`readWrite` on only this database—never `atlasAdmin` or cluster-wide admin).
  - Use a strong, randomly generated 24+ character database password and rotate it if ever exposed.
  - Keep TLS/SSL enabled (default for `mongodb+srv://`).
  - Never commit `MONGODB_URI` to Git; store it exclusively as an encrypted Wrangler secret.

---

## 5. Environment Variable Configuration

### Frontend (`apps/client` — Public Build-Time Variables Only)
| Variable | Environment | Example |
|---|---|---|
| `VITE_API_URL` | Local (`.env`) | `http://localhost:8787/api` (Worker) or `http://localhost:5000/api` (Express) |
| `VITE_API_URL` | Cloudflare Pages | `https://choyon-nexus-api.<your-subdomain>.workers.dev/api` |

> Never put `MONGODB_URI`, `JWT_SECRET`, or admin passwords in `VITE_*` variables—they are embedded into public client JavaScript.

### Backend (`apps/worker` — Non-Secret Vars in `wrangler.jsonc`)
| Variable | Purpose |
|---|---|
| `NODE_ENV` | `"production"` |
| `COOKIE_SECURE` | `"true"` (enables `Secure; SameSite=None` cookies over HTTPS) |
| `CLIENT_URL` | Exact allowed Cloudflare Pages origin(s), e.g. `https://choyon-dhor-portfolio.pages.dev` |
| `ADMIN_NAME` | Display name for initial admin account if `users` collection is empty |

---

## 6. Secret Management (Wrangler Secrets)

Run these commands from `apps/worker` to store production secrets securely in Cloudflare (encrypted at rest, never committed to Git):

```bash
cd apps/worker
npx wrangler secret put MONGODB_URI
npx wrangler secret put JWT_SECRET
npx wrangler secret put ADMIN_EMAIL
npx wrangler secret put ADMIN_PASSWORD
```

- `JWT_SECRET`: Generate a strong 32+ character random string (e.g., `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).
- `ADMIN_EMAIL` / `ADMIN_PASSWORD`: Used only if the `users` collection is completely empty; existing Atlas users are preserved untouched.

---

## 7. Local Development Instructions

### Option A: Local Worker + Vite Frontend (Matches Production)
1. Copy `apps/worker/.dev.vars.example` to `apps/worker/.dev.vars` and fill in your local/dev Atlas URI and secrets.
2. Start the Worker locally:
   ```bash
   npm run dev:worker
   ```
   Worker runs on `http://localhost:8787`.
3. In `apps/client/.env`, set `VITE_API_URL=http://localhost:8787/api` and start the frontend:
   ```bash
   npm run dev -w apps/client
   ```
   Frontend runs on `http://localhost:5173`.

### Option B: Legacy Express + Mongoose Local Dev (Preserved)
```bash
npm run dev
```

---

## 8. Production Deployment Commands

### Step 1: Verify Typecheck & Builds Locally
```bash
npm run typecheck
npm run build
npm run build:worker
```

### Step 2: Deploy Backend Worker
```bash
npm run deploy:worker
```
Note the deployed URL printed by Wrangler, e.g.:
`https://choyon-nexus-api.<your-subdomain>.workers.dev`

### Step 3: Connect & Deploy Frontend on Cloudflare Pages
1. Set `VITE_API_URL=https://choyon-nexus-api.<your-subdomain>.workers.dev/api` in Cloudflare Pages settings.
2. Push your merged `main` branch to GitHub to trigger an automatic Cloudflare Pages build.
3. Update `CLIENT_URL` in `apps/worker/wrangler.jsonc` if your `.pages.dev` URL differs, then re-run `npm run deploy:worker`.

---

## 9. Testing & Verification Instructions

After deploying, verify each layer:

```bash
# 1. Health & MongoDB Atlas connectivity
curl https://choyon-nexus-api.<your-subdomain>.workers.dev/api/health
# Expected: {"status":"ok","service":"choyon-nexus-worker-api","database":"connected",...}

# 2. Public portfolio bootstrap
curl https://choyon-nexus-api.<your-subdomain>.workers.dev/api/public/bootstrap

# 3. Auth protection check (must return 401)
curl -i https://choyon-nexus-api.<your-subdomain>.workers.dev/api/auth/me

# 4. CORS check (must allow your Pages origin and omit Access-Control-Allow-Origin for unknown origins)
curl -i -X OPTIONS https://choyon-nexus-api.<your-subdomain>.workers.dev/api/public/bootstrap \
  -H "Origin: https://choyon-dhor-portfolio.pages.dev"
```

In your browser:
1. Open your `.pages.dev` URL in an incognito window (desktop & mobile) and confirm `/profile-portrait.png`, all sections, and client routes (`/projects`, `/research`, `/publications`, `/skills`, `/about`, `/contact`) load with zero console errors.
2. Log in at `/admin/login`, create a temporary test item, edit it, and delete it (confirming full CRUD against MongoDB Atlas without touching real records).

---

## 10. Troubleshooting

- **`database: "disconnected"` on `/api/health`**:
  - Verify `MONGODB_URI` secret is set (`npx wrangler secret list` inside `apps/worker`).
  - Verify `0.0.0.0/0` is allowed in MongoDB Atlas → Network Access.
  - Check live logs with `npx wrangler tail` inside `apps/worker`.
- **CORS blocked in browser**:
  - Ensure `CLIENT_URL` in `apps/worker/wrangler.jsonc` matches your exact `.pages.dev` origin (including `https://`, no trailing slash) and re-deploy the Worker.
- **404 on page refresh (e.g., `/projects`)**:
  - Confirm Cloudflare Pages Root Directory is `apps/client` and `apps/client/public/_redirects` exists in `dist/_redirects`.
- **Admin login works on desktop but fails on Safari/iOS**:
  - The frontend automatically sends `Authorization: Bearer <token>` from `sessionStorage` alongside the `HttpOnly` cookie so cross-origin `.pages.dev` → `.workers.dev` authentication works even when third-party cookies are blocked.

---

## 11. Free-Tier Usage Limits

| Service | Free-Tier Allowance | Paid Upgrade Risk |
|---|---|---|
| **Cloudflare Pages Free** | Unlimited sites, unlimited requests & bandwidth, 500 builds/month | None unless you opt into paid plans |
| **Cloudflare Workers Free** | 100,000 requests/day, 10 ms CPU/invocation, 128 MB RAM, 3 MiB compressed bundle (current bundle: ~337 KiB gzip) | Hard-capped on Free plan (returns error instead of billing) |
| **SQLite Durable Objects (Free)** | 100,000 requests/day, 13,000 GB-s/day duration, 5 GB total storage, 30s CPU/request | Included on Workers Free plan (`new_sqlite_classes` only; legacy KV Durable Objects require Paid) |
| **MongoDB Atlas M0 Free** | 512 MB storage, shared RAM/vCPU, max 500 connections | Never auto-upgrades or bills without explicit upgrade |

---

## 12. Security Recommendations

- Keep `CLIENT_URL` restricted to your exact Cloudflare Pages domain(s); never use `*` for authenticated APIs.
- Rotate `JWT_SECRET` and your Atlas DB password periodically.
- Never commit `.env`, `.dev.vars`, or credentials to GitHub (`.gitignore` already excludes them).
- Review Cloudflare Workers logs (`npx wrangler tail`) after initial launch to verify no unexpected 401/500 spikes.

---

## 13. Rollback Instructions

- **Git rollback**: The migration lives on branch `feat/cloudflare-pages-workers-migration`. Your previous `main` branch (`apps/server` + `api/` Vercel setup) remains untouched.
- **Cloudflare Pages rollback**: In Cloudflare Dashboard → Pages → Deployments → select any previous deployment → **Rollback to this deployment**.
- **Cloudflare Workers rollback**:
  ```bash
  cd apps/worker
  npx wrangler rollback
  ```
- **Database safety**: Because no destructive schema changes or collection drops were performed, rolling back the frontend or backend requires zero database restoration.
