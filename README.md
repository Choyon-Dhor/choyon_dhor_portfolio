# CHOYON//NEXUS

A full-stack portfolio built with React, TypeScript, Vite, Node.js, and MongoDB Atlas. It features a glassmorphism public portfolio, interactive terminal, Data Highway mini-game, and a secured admin dashboard for managing projects, research, skills, pages, media, and contact messages.

## Architecture

- **Frontend (`apps/client`)**: React 19 + TypeScript + Vite — configured for **Cloudflare Pages Free** (`dist/`, SPA routing via `public/_redirects`, API configured via `VITE_API_URL`).
- **Cloudflare Workers Backend (`apps/worker`)**: Cloudflare Worker + SQLite Durable Object (`MongoApiObject`) using the native `mongodb` driver with persistent connection pooling to **MongoDB Atlas M0 Free**.
- **Node.js / Express Backend (`apps/server`)**: Express 5 + Mongoose 8 server preserved for local Node.js and Docker workflows.

See [DEPLOYMENT.md](./DEPLOYMENT.md) for the complete free-tier Cloudflare Pages + Cloudflare Workers + MongoDB Atlas deployment guide.

## Features

- Public pages: Home, About, Projects, Research & Academic Work, Research & Presentations, Technical Skills, Experience & Leadership, Activities, Events, Achievements, Notes & Writing, and Contact
- Interactive terminal (`Ctrl+K`) and optional Data Highway canvas mini-game
- MongoDB Atlas-backed content management with graceful starter-data fallback
- Secured Admin Dashboard (`/admin/login`) with CRUD for content, pages, site settings, media library, and contact inbox
- JWT authentication (HttpOnly cookies + Bearer header fallback for cross-origin `.pages.dev` → `.workers.dev` requests)
- Zod request validation, restrictive CORS, and security headers
- Responsive desktop and mobile design with reduced-motion support

## Local Development

1. Install Node.js 20+ and workspace dependencies:
   ```bash
   npm install
   ```

2. **Cloudflare Worker + Frontend (matches production)**:
   - Copy `apps/worker/.dev.vars.example` to `apps/worker/.dev.vars` and set your `MONGODB_URI`, `JWT_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`.
   - Copy `apps/client/.env.example` to `apps/client/.env` and set `VITE_API_URL=http://localhost:8787/api`.
   - Start both:
     ```bash
     npm run dev:worker
     npm run dev -w apps/client
     ```

3. **Express + Mongoose (legacy local dev)**:
   - Copy `.env.example` to `apps/server/.env` and set `MONGODB_URI`.
   - Start both:
     ```bash
     npm run dev
     ```

## Scripts

- `npm run typecheck` — TypeScript check across `apps/server`, `apps/client`, and `apps/worker`
- `npm run build` — Build server and client (`apps/client/dist` + root `dist/`)
- `npm run build:worker` — Dry-run bundle verification for Cloudflare Workers (`wrangler deploy --dry-run`)
- `npm run deploy:worker` — Deploy backend Worker to Cloudflare Workers
- `npm run dev:worker` — Run Cloudflare Worker locally with Wrangler

## Docker

```bash
cp .env.example apps/server/.env
docker compose up --build
```
