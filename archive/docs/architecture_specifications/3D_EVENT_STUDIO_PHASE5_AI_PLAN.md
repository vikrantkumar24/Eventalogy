# 3D Event Studio ? Phase 5: AI Vision, Planner Wizard & Custom Components (confirmed plan)

Date: 29-30 Dec 2026
Status: **Phases 5A?5C (5-step planner + OpenRouter vision brief + planning helper chat; custom component chat + private Custom library; dot-to-dot custom room outlines + multiple halls/outdoor boundaries) implemented and live 31 Dec 2026. Phase 5D planned.**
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

## Phase 5B ? Custom component chat + personal component library (DONE ? live 30 Dec 2026)

- Studio Design Chat now has an attach button (1?3 reference images, JPEG/PNG/WebP max 5 MB each); images are resized/compressed in the browser (448px JPEG) before sending.
- Backend (`POST /api/design/components/generate`, `GET /api/design/components`, `DELETE /api/design/components/:componentId`): one OpenRouter vision call returns strict JSON (name, category, description, overall dimensions, 4?24 primitives from box/cylinder/sphere/cone/torus with colors/materials/rotations); server validates/lifts/centers parts, clamps size/part count, supports optional user-provided dimensions, stores in owner-scoped Firestore collection `event_design_components`; daily AI quota shared with Phase 5A.
- Frontend: generated component is saved to the user's private Custom library, auto-placed at a safe validated spot via revision (`custom_component` object with `metadata.customComponentId`, `planningOnly: true`, never billable / never in BOM), selected for editing, and shown under a Custom category in the component library for reuse across plans. Parametric spec renders immediately in Three.js (scalable by resizing in Properties) and is included in styled GLB exports. Clearly labelled planning-only visual ? no invented price.
- If a referenced component is deleted or missing, saved plans show a simple placeholder box; old plans remain loadable.
- Verified locally and live on eventalogy.com/studio/3d: 1 reference image + prompt generated "Curved Reception Sofa" (Seating, 2.5?1.8?0.85 m, 5 parts), reply + Custom library + safe placement at v2 r2, Custom category count 1, Properties badge, reuse from library adds second instance, reload persistence, BOM has no custom priced line, 0 console errors, QA component/plan cleaned. 1 live OpenRouter call used.
- Deployed: backend `ac3d15c` -> Cloud Run `eventology-backend-00006-ldw`; website `93a7bc6` -> Vercel production + MilesWeb `web-live` (pid 5213, remote chunk `app/studio/3d/page-16751544efca3267.js`). Backend build + 28 targeted tests pass (3 new Phase 5B tests); website tsc/build pass.

## Phase 5C ? Dot-to-dot room layouts + multiple halls/outdoor boundaries (DONE ? live 31 Dec 2026)

- **Data model:** optional `room.shape: "custom"` + `room.spaces[]` (`id`, `label`, `kind: "indoor"|"outdoor"`, straight-line `points`, optional indoor `ceilingHeightM`); `areaM2` is the sum of polygon areas; bounding `widthM`/`lengthM` keep the room box for backward compatibility. Old plans untouched.
- **Backend geometry (`design_room_geometry.ts`):** validates 1?8 spaces, 3?60 dots per space, coordinates inside room bounds, straight edges min 0.25m, polygon self-intersection, min 1 m? area, no overlapping interiors, max 8 spaces; computes largest axis-aligned rectangle inside the primary space via grid histogram search; auto-layout is generated in that rectangle and shifted into place; indoor spaces inherit the entered ceiling height; exits are assumed on the bounding box with clearance zones shifted safely. Validation adds `OUTSIDE_ROOM_OUTLINE` when a footprint is not fully inside any space (manual moves/adds must stay inside one space). Renderers updated: 2D SVG, 3D isometric SVG + scene JSON spaces, PDF plan polygons, DXF room polylines; PNG inherits SVG; backend GLB remains the simple bounding-box planning model while browser styled GLB includes custom walls/floors.
- **Frontend:** Step 4 adds **Custom outline** option with an SVG dot-to-dot editor: click to place dots (0.5m snap, straight lines connect, auto-close), drag dots to adjust, add indoor hall / outdoor boundary spaces (up to 8), rename per space, toggle indoor/outdoor, make primary, undo/clear dot, remove space, live area/validation. `roomOutline.ts` mirrors backend checks and polygon containment for drag/drop/placement; `validation.ts` enforces `OUTSIDE_ROOM_OUTLINE`; `drawings.ts` top plan renders custom space polygons (outdoor green dashed) + labels; `venueBuilder.ts` builds polygon floors, indoor walls with trim/chandelier for primary space, and low outdoor boundaries under a sky dome; aisles render inside the layout rectangle.
- **Deployed:** backend `3e7ae95` -> Cloud Run `eventology-backend-00007-chr`; website `58ad5ac` -> Vercel production + MilesWeb `web-live` (pid 5741).
- **Verified:** backend build + 64 targeted tests pass (5 new Phase 5C geometry/validation tests); website tsc/build pass; local + live Playwright on https://eventalogy.com/studio/3d: existing plan still loads, 5-step wizard custom outline (cleared dots, drew 4-dot Main hall indoor + 4-dot Outdoor area 2 boundary, 374 m?), create 201, plan shape custom, spaces stored with indoor ceiling 6m, 12 objects all inside spaces, 0 validation errors, SVG/DXF/PNG/PDF/GLB exports 200 with custom labels/magic bytes, Drawings modal shows both space labels, mobile 390px no overflow, 0 console errors, QA plan cleaned; no AI credits used.

## Phase 5D ? Engineering drawings polish + CC0 library (planned)

- Cleaner engineering-style top/front/side views, dimensions, title block, isometric view in SVG/PNG/PDF/DXF.
- Curated CC0/public-domain 3D asset library in cloud storage/CDN; clear labels for verified catalog vs planning asset vs AI-generated.

## Parked for later

- True self-hosted image-to-3D / on-demand GPU generation; Blender premium worker; paid 3D tier/paywall; Android native integration; curves/freehand room shapes.
