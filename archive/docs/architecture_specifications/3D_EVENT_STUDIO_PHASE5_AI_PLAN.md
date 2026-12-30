# 3D Event Studio ? Phase 5: AI Vision, Planner Wizard & Custom Components (confirmed plan)

Date: 29-30 Dec 2026
Status: **Phase 5A (5-step planner + OpenRouter vision brief + planning helper chat) implemented and live 30 Dec 2026. Phases 5B?5D planned.**
Scope: Web-only `/studio/3d` plus supporting backend design APIs. Android app opens web Studio in-app as before; vendor/venue apps unchanged (registration, inquiries, confirmations only). No Android APK/AAB builds.

## Confirmed product decisions

- One main Studio only. Entry is a 5-step guided planner, then straight into the main 2D/3D Studio.
- Optional "Help me plan" chat inside the wizard only guides/fills the same 5 answers and lands in the same Studio ? never a second Studio or separate product.
- 5 planner questions: (1) event type + plan title, (2) guest count + layout style, (3) room width/length/ceiling + indoor/open-sky, (4) room outline (rectangle or L-shape now; dot-to-dot polygon/multiple halls/outdoor boundary next), (5) venue/reference photos + review.
- User-entered dimensions are always the source of truth. AI output is labelled "AI estimate ? verify on site."
- AI provider: OpenRouter only for now (existing key, backend-only calls), strict JSON outputs, small token caps and minimal per-user daily quotas for testing. No paid third-party 3D APIs, no cracked/paid reverse-engineered services, no own-PC GPU server.
- Existing plans and Phase 4 features remain unchanged and backward compatible; new fields are optional only.
- True image-to-3D meshes: parked as an optional later sub-phase using commercially safe open-source models on free test GPU (Colab/Kaggle) or on-demand rented GPU later; never the user's PC.
- Blender / premium paid 3D renders / paywall are parked for later.
- Custom component chat (5B): 1?3 reference images per request; AI returns a strict parametric 3D component spec built in the browser and saved as a reusable GLB in the user's private library; resizable/movable; planning visual only, no invented prices. Size can be estimated and edited.
- Libraries: CC0 / public-domain only (no attribution-required assets), plus existing verified backend catalog equipment, clearly separated.
- Storage: Firebase / Google Cloud Storage for user photos and generated GLBs; public CDN/bucket for CC0 assets. No VPS purchase.
- Verify every phase on the live website (desktop + mobile, test account, cleanup QA plans, minimal credits).

## Phase 5A ? Guided 5-step planner + OpenRouter vision brief (DONE ? live 30 Dec 2026)

- Frontend (`NewPlanModal.tsx`): replaced one-page modal with a 5-step wizard with validation, progress bar, optional preset auto-fill, L-shape notch inputs, photo picker (up to 8; first 4 used for AI brief), plan summary, optional "Help me plan" chat (suggested answers can be applied to the same wizard).
- Backend:
  - `POST /api/design/planner-help`: OpenRouter text helper returning strict JSON `{reply, updates}` validated for event type/title/guests/layout/dimensions/openSky; never saves a plan.
  - `POST /api/design/:id/ai-brief`: reads up to 4 stored venue/reference photos (owner/admin only), resizes to 512px JPEG for cost control, one OpenRouter vision call returns strict JSON summary, venue notes, optional style palette/mood and up to 4 suggested pieces from the allowed assistant whitelist. Suggestions are applied only through existing validated revision rules; invalid or blocked pieces are skipped; brief is persisted as optional `plan.aiBrief`; style/pieces bump plan version when applied; unavailable/error never blocks the plan.
  - Daily per-user quota in Firestore `event_design_ai_usage` (default 10 AI calls/day, env `DESIGN_AI_DAILY_LIMIT`) plus existing IP AI rate limiter (30/15min).
  - Existing assistant safety helpers exported and reused; LLM provider now supports optional maxTokens cap.
- Studio: after plan create with photos, runs AI brief in background; chat shows "AI venue brief (AI estimate ? verify on site, from N photos)" with summary, photo notes, applied pieces and skips; saved brief also appears in greeting on reload.
- Deployed: backend `fd7ba59` -> Cloud Run `eventology-backend-00005-sbg`; website `c48f601` -> Vercel production and MilesWeb `web-live` (next-server pid 4688; remote chunk `app/studio/3d/page-9396bddea04583bb.js`).
- Verified: backend build + 25 targeted tests pass (including new Phase 5A pure tests); website tsc/build pass; local Playwright and live Playwright on https://eventalogy.com/studio/3d verified 5-step wizard validation, Help me plan chat + apply answers, L-shape toggle, photo upload, plan creation 201, AI brief applied (v2 r2) in chat, no-photo creation path without AI call, 390px mobile no overflow, 0 console errors; QA test plans deleted.

## Phase 5B ? Custom component chat + personal component library (planned)

- In Studio Design Chat, user uploads 1?3 reference images and asks for a new component.
- One OpenRouter vision call returns a strict parametric component spec; browser builds it instantly, exports GLB, saves to user's private library, reusable across plans.
- Planning-only visuals with no invented prices; daily quota shared with Phase 5A; validation/error handling; component size can be estimated or entered and resized later.

## Phase 5C ? Dot-to-dot room layouts + multiple halls/outdoor boundaries (planned)

- Dot-to-dot straight-line outline editor (drag/snap points, close polygon, self-intersection validation).
- Angled walls, multiple halls/rooms, outdoor boundaries (boundary/fence display instead of walls).
- Update planner, validation, 2D drawings, 3D venue builder and exports; old rectangle/L-shape plans unchanged.

## Phase 5D ? Engineering drawings polish + CC0 library (planned)

- Cleaner engineering-style top/front/side views, dimensions, title block, isometric view in SVG/PNG/PDF/DXF.
- Curated CC0/public-domain 3D asset library in cloud storage/CDN; clear labels for verified catalog vs planning asset vs AI-generated.

## Parked for later

- True self-hosted image-to-3D / on-demand GPU generation; Blender premium worker; paid 3D tier/paywall; Android native integration; curves/freehand room shapes.
