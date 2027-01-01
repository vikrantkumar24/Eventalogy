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
- `studio.eventalogy.com/plan` — Chat-first planner with Stud: adaptive grouped questions (event type, title, flexible date, city, guests, budget/event value, layout, indoor/open ground, dimensions/ceiling/outline, must-haves & services, photos), verified venue/vendor suggestion cards from `/api/public/partners/suggestions`, a client-submitted vendor/venue contact panel (`/api/partner-leads`, statuses via `/api/partner-leads/mine`), then 2–3 generated 2D floor plan options. The detailed 5-step form stays available at `/plan?mode=form`.
- Planning fee & 3D tier: `GET /api/payments/planning-fee?eventValue=` returns `{tier, tierLabel, planningFee, threeDMode}`. Under ₹2L is 2D only, ₹2L–₹5L has an optional 3D toggle, above ₹5L includes 3D. Owner exports include 2D formats (SVG, PNG, PDF, DXF) plus tier-gated 3D exports (GLB, Blender script; Tier 1 returns 403 `TIER_3D_NOT_AVAILABLE`).
- `studio.eventalogy.com/workspace?designId=...` — Editable 2D planner workspace (library, richness-validated canvas with legend/dimensions/counts & clearance checks, AI assistant, properties, owner exports incl. DXF/Blender, share dialog, Party entry, tier-gated 3D entry).
- `studio.eventalogy.com/3d?designId=...` — View-only 3D Studio (no export/download controls), tier-gated when an event value is known.
- `studio.eventalogy.com/party` — Family co-planning "Party" rooms: create / join by code or invite link, members & roles (owner/editor/viewer), shared design load & revisions, owner-only lock and finalize (`/api/party/*`).
- `studio.eventalogy.com/work-orders` — Owner work orders: vendor quotations (accept/decline), change requests awaiting pricing approval (approve/reject), payment schedule, draft work order from a saved plan (`/api/work-orders/*`).
- `studio.eventalogy.com/event-tools?designId=...&eventId=...` — Event agent toolkit: weather forecast, tier & 3D gating, legal & licensing, post-event closure, marketing content plan, hospitality (guests/artists), spatial engineering screening, invoices & purchase orders (create from accepted work orders, status transitions, PDF download). Also reachable on the main domain via `/studio/event-tools` (redirects to the Studio host).
- Partner info page: `/partner` is an information-only dark/amber page (no forms, no data collection). All vendor/venue registration, DigiLocker KYC and inventory upload happen in the Partner app at `https://app.eventalogy.com`. See `docs/STUDIO_PLANNER_RESEARCH.md` for the floor-plan conventions used by the library, templates and validation.
- `studio.eventalogy.com/preview/<token>_<slug>` and `studio.eventalogy.com/<slug>-<token>_preview` — Public read-only shared preview (no login, edit or export controls).
- `eventalogy.com/studio-app/*` — Blocked (404) on the main host; internal app routes are only served on the Studio host.
- `eventalogy.com/studio/3d` — Redirects to the Studio host entry/login (never renders the editor on the main domain).
- `eventalogy.com/studio/event-tools` — Redirects to the Studio host `/event-tools` preserving query params.

API proxies:

- `/api/studio/[...path]` — Same-origin proxy for Studio APIs: authenticated roots `design`, `party`, `work-orders`, `partner-leads`, `payments`, `invoices`, `purchase-orders`, `events`, `legal-items`, `marketing`, `agent-feedback` (forwarded to `/api/<root>/*` with the Firebase Bearer token; `content-disposition` and document headers are forwarded for PDF downloads), plus GET-only public roots `public` and `weather` and public GET paths `design/tier-capabilities` and `marketing/content-plan`. Missing backend routes return their 404/501 status so the UI can show a graceful state.
- `/api/auth/studio-handoff` — Public handoff code exchange proxy.
- `/api/public/preview/[token]` — Public read-only preview proxy (`GET /api/public/preview/:token` upstream, no auth).

### Local testing (development only)

Development overrides never activate in production (`NODE_ENV === "production"`):

- Open `http://studio.localhost:3000/` (modern browsers resolve `*.localhost` to loopback).
- Or open the internal path directly in dev: `http://localhost:3000/studio-app`, `/studio-app/login`, `/studio-app/plan`, `/studio-app/workspace`, etc.
- Or send a `Host` header to the dev server, for example:
  `curl -H "Host: studio.eventalogy.com" http://localhost:3000/`
- Optional: set `NEXT_PUBLIC_STUDIO_URL=http://studio.localhost:3000` in `.env.local` so marketing CTAs/redirects and copied share links point at the local Studio host.
- In production, `/studio-app/*` is blocked on the main host and `/studio/3d` + `/studio/event-tools` redirect to `NEXT_PUBLIC_STUDIO_URL` (default `https://studio.eventalogy.com`).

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
