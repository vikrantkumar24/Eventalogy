# Eventology Website (`eventology-web`)

Next.js 15 marketing website and web portal for **Eventology**, including the hosted Flutter Web Studio bundle under `public/studio/`.

## Tech Stack

- **Framework:** Next.js 15 (`next ^15.1.6`), React 19, TypeScript 5
- **Styling:** Tailwind CSS 3.4, `lucide-react`, `clsx`, `tailwind-merge`
- **Studio App:** Next.js Studio app served on the Studio host (routed via `src/middleware.ts` to `src/app/studio-app/`)
- **Legacy Embedded Web App:** Flutter Web Studio bundle served from `public/studio/`

## Project Structure

```text
Eventology-Website/
├── public/
│   ├── icon.svg
│   ├── logo.png
│   └── studio/              # Compiled Flutter Web Studio bundle
├── src/
│   ├── app/
│   │   ├── page.tsx         # Landing page (/)
│   │   ├── app/             # Studio / Mobile app portal (/app)
│   │   ├── browse/          # Catalog & detail views (/browse, /browse/[id])
│   │   ├── venues/          # Venues overview (/venues)
│   │   ├── vendors/         # Vendors overview (/vendors)
│   │   ├── escrow/          # Milestone escrow (/escrow)
│   │   ├── technology/      # Engineering & architecture (/technology)
│   │   ├── contact/         # Contact page (/contact)
│   │   ├── privacy/         # Privacy policy (/privacy)
│   │   └── terms/           # Terms of service (/terms)
│   ├── components/          # Navbar, Footer, CallbackModal, DemoPlannerChat, etc.
│   ├── data/catalog.ts      # Catalog data
│   └── hooks/               # Custom React hooks
├── next.config.ts
├── tailwind.config.ts
└── tsconfig.json
```

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### Production Build

```bash
npm run build
npm run start
```

## Eventalogy Studio subdomain flow

The studio app lives on its own host and is routed internally with Next.js middleware (`src/middleware.ts`):

- `studio.eventalogy.com/` — Studio entry (Firebase login, then Studio home with **Plan with us** + recent plans).
- `studio.eventalogy.com/login` — Login (email/password, Google, and the existing in-app handoff code).
- `studio.eventalogy.com/plan` — Chat-first planner with Stud (quick replies, free text, editable brief card, then straight to the 2D Workspace). The detailed 5-step form stays available at `/plan?mode=form`.
- `studio.eventalogy.com/workspace?designId=...` — Editable 2D planner workspace (library, canvas, AI assistant, properties, owner exports, share dialog).
- `studio.eventalogy.com/3d?designId=...` — View-only 3D Studio (no export/download controls).
- `studio.eventalogy.com/preview/<token>_<slug>` and `studio.eventalogy.com/<slug>-<token>_preview` — Public read-only shared preview (no login, edit or export controls).
- `eventalogy.com/studio-app/*` — Blocked (404) on the main host; internal app routes are only served on the Studio host.
- `eventalogy.com/studio/3d` — Redirects to the Studio host entry/login (never renders the editor on the main domain).

API proxies:

- `/api/studio/[...path]` — Authenticated proxy for design APIs (`/api/design/*` upstream), including `POST /api/studio/design/:id/preview-share`.
- `/api/auth/studio-handoff` — Public handoff code exchange proxy.
- `/api/public/preview/[token]` — Public read-only preview proxy (`GET /api/public/preview/:token` upstream, no auth).

### Local testing (development only)

Development overrides never activate in production (`NODE_ENV === "production"`):

- Open `http://studio.localhost:3000/` (modern browsers resolve `*.localhost` to loopback).
- Or open the internal path directly in dev: `http://localhost:3000/studio-app`, `/studio-app/login`, `/studio-app/plan`, `/studio-app/workspace`, etc.
- Or send a `Host` header to the dev server, for example:
  `curl -H "Host: studio.eventalogy.com" http://localhost:3000/`
- Optional: set `NEXT_PUBLIC_STUDIO_URL=http://studio.localhost:3000` in `.env.local` so marketing CTAs/redirects and copied share links point at the local Studio host.
- In production, `/studio-app/*` is blocked on the main host and `/studio/3d` redirects to `NEXT_PUBLIC_STUDIO_URL` (default `https://studio.eventalogy.com`).

## Environment Variables

Create `.env.local` (never commit `.env*` files):

- `NEXT_PUBLIC_STUDIO_URL` — Public Studio origin used by marketing CTAs, legacy `/studio/3d` redirects and share links. Defaults to `https://studio.eventalogy.com`.
- `STUDIO_HOSTS` — Optional comma-separated list of extra hostnames treated as the Studio host (for preview deployments). Defaults to `studio.eventalogy.com`.
- `NEXT_PUBLIC_APP_URL` — Optional override for the legacy Eventology app entry URL.
- `NEXT_PUBLIC_API_URL` — Backend API origin used by the `/api/*` proxies. Defaults to `https://api.eventalogy.com`.
- `NEXT_PUBLIC_SITE_URL` — Main marketing site origin (used for account links). Defaults to `https://eventalogy.com`.

## Deployment (Vercel)

- Deployed on Vercel. Ensure `.vercel/` and `.env*.local` remain gitignored.
- When hosting the Flutter Web SPA under `/studio/`, ensure `vercel.json` includes SPA rewrites for `/studio/(.*)` -> `/studio/index.html` and appropriate security/cache headers.
