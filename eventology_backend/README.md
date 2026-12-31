# Eventology Backend (`eventology_backend`)

TypeScript / Node.js Express API and deterministic engineering backend for **Eventology** (LangGraph planner, spatial/egress solvers, Razorpay payments with 4 checkout models — 80-20, 30-50-20, 50-50, 100% at once — Firebase Auth/Firestore, and WhatsApp/Instagram webhooks).

## Prerequisites

- **Node.js:** `>=20.0.0` (recommended `v22.x`)
- **Firebase Admin credentials** (`GOOGLE_APPLICATION_CREDENTIALS` or ADC)

## Setup & Local Development

```bash
npm install
cp .env.example .env
# Populate required secrets in .env (never commit .env)

npm run dev
```

## Scripts

- `npm run dev` — Start development server via `ts-node src/index.ts`
- `npm run build` — Compile TypeScript to `dist/` (`tsc`)
- `npm run start` — Run compiled production server (`node dist/index.js`)
- `npm run typecheck` — Type-check without emitting (`tsc --noEmit`)
- `npm test` — Run Jest test suite (`jest --runInBand`)
- `npm run set-role` — Assign custom Firebase Auth role (`ts-node src/scripts/setRole.ts`)
- `npm run seed:official-packages` — Dry-run preview of the 3 official plan packages; add `-- --apply` to write them to Firestore

## Environment Variables

See `.env.example` for the full list:

- **Server & CORS:** `PORT`, `CORS_ORIGIN`, `EVENTOLOGY_WEB_URL`
- **LLM Providers:** `GEMINI_API_KEY`, `OPENROUTER_API_KEY`
- **Payments (Razorpay):** `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- **WhatsApp Cloud API:** `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`

## Deployment

Deployed as a container on Google Cloud Run (`eventology-backend`, project `eventalogy-p1`, `asia-southeast1`) behind `api.eventalogy.com` using `Dockerfile`. Legacy Render config is kept in `archive/config/render.yaml` only for history.
