# Eventalogy Master Plan (confirmed 24 Dec 2026)

## Confirmed decisions
- Brand spelling: **EVENTALOGY** everywhere visible; full rename across website, apps, backend strings, docs and tests where safe. Keep cloud deployment IDs/keys working.
- Remove unverified written claims and AI-written marketing text from website/app. Keep all AI planning agents.
- One **Partner Android app** for vendors + venues only (web optional; Android mandatory).
- Separate **Customer Android app** for clients + admins, plus **Customer/Admin web app**.
- **One admin approval** approves both the AI plan and its inquiries. No inquiry or lead may reach a venue/vendor before that approval.
- Venue/vendor cards only allow **Add to plan** and **Add to shortlist**. No direct inquiry or WhatsApp lead buttons.
- **First-party analytics** across website, apps and backend, with consent banner, updated privacy policy, and one admin analytics dashboard. No external analytics dependency required.
- Room plans: ask **length, width and height first**, then allow 2–4 photos for a draft estimate; user must confirm/correct dimensions before saving. Venues use stored dimensions with manual override.
- Improve the 5-step planner questions: clearer wording, logical order, fewer confusing prompts.
- Hold for now: payments, APK/release builds, hosting moves, and Email/FCM/WhatsApp/Instagram credentials.

## Delivery order
1. Plan approval gate + shortlist + admin approval dashboard + remove direct lead buttons.
2. Brand rename + minimal copy cleanup + planner wording/location UX + UI pass.
3. First-party analytics (website + Flutter + backend) + consent/privacy + admin analytics dashboard.
4. Split Android targets: partner app (vendors/venues) and customer/admin app; keep one codebase where practical.
5. Room measurement-first + 2–4 photos draft estimate flow.
6. Agent quality loop + security review + tests + builds/deploy checks.

## Status (updated 24 Dec 2026)
- [x] Phase 1 — approval gate and flow (backend + app + website).
  - Backend: `plan_approvals` + single admin approval dispatches enquiries/notifications/audit; `shortlist` API; no client enquiry writes (Firestore rules).
  - AI chat approval now submits for admin review (`PlanApprovalService.submitFromState`); orchestrator ends instead of running booking agent.
  - App: venue/vendor details show **Add to plan** + **Add to shortlist**; manual direct-enquiry sheet removed; My Plan Approvals + Shortlist screens; Admin "Plan approvals" tab.
  - Website: browse/detail/packages WhatsApp lead buttons replaced with shortlist; Plan modal drops WhatsApp fallback; `/shortlist` page added (browser-local shortlist).
- [x] Phase 2 — brand rename + planner wording + copy cleanup started.
  - Eventology -> Eventalogy in website, app, backend visible strings; app web manifest/title updated.
  - 5-step planner titles/helpers rewritten; step order remains Event -> Location & room -> Date & guests -> Budget -> Services.
  - Website public copy already largely honest; WhatsApp lead CTAs removed from listing flow. Remaining deep-copy audit can continue.
- [x] Phase 3 — analytics, consent and dashboard.
  - Backend analytics ingest + admin summary API (`/api/analytics/events`, `/api/analytics/admin/summary`), `analytics_events` backend-only.
  - Website first-party tracker replaces PostHog loader; consent banner; automatic page_view + ui_click; privacy policy section 14 added.
  - App `AnalyticsService` with consent overlay; GoRouter screen tracking + shortlist/plan events; Admin "Analytics" tab.
  - Note: Android consent is session-scoped (in-memory store) until persistent storage is added; web uses localStorage.
- [x] Phase 4 - app variant split + true Android flavors (customer `com.eventology_app`, partner `com.eventology_app.partner`), separate Firebase Android apps, debug/release APK + AAB built (release files debug-signed until keystore supplied).
  - `lib/main_partner.dart` / `--dart-define=PARTNER_APP=true` = Partner app (vendors/venues only).
  - Customer build = clients + admins only; vendor accounts redirected to `/partner-required`.
  - Separate Play/App Store package IDs and store listings need Firebase console/Play access (blocked).
- [x] Phase 5 — measurement-first room draft + non-rectangular room support (partial).
  - Backend `/api/design/room-estimate` validates user-entered length/width/height first + 2–4 photos, supports rectangle or L-shape notch, returns draft requiring confirmation.
  - Planner custom-space form adds Rectangle / L-shaped room and notch width/depth; passes via `customSpace`.
  - Design planner supports `room.shape = "l_shape"` with `notch` (north-east cut-out), subtracts notch from area, keeps initial layout in main rectangle.
  - Done: image picker on Android/iOS/web, design studio 2-4 photo draft + confirm flow, 2D canvas L-shape notch drawing, backend notch validation, hash share links.
  - Pending: photoreal equipment/CAD/3D improvements.
- [x] Phase 6 — agents, security tests (in progress).
  - Intake prompt rewritten to ask facts in a clear fixed order and avoid vague vibe questions.
  - Security rules tests added (no direct enquiry writes, shortlists/approvals/analytics denied to clients).
  - Pending: full security penetration pass, additional route-level tests, bug bounty style checks.

## Still blocked / needs user
- Separate store app IDs/Play listings need Firebase Console/Play access.
- Email/FCM/WhatsApp/Instagram credentials.
- Payments/payouts credentials and policy approval.
- Signed release APK/AAB and Play upload.
- Live authenticated click-through test accounts.

## Deployment (24 Dec 2026)
- Deployed: Firestore rules, backend (`e3fd2fa`), website marketing pages and rebuilt Flutter web studio (`ffdd33c`). Live smoke passed.

## Update - 28 Dec 2026 (3D Wedding Studio Phase 1 + web-only client/admin strategy)
- **3D Wedding Studio (Phase 1, web only)** added at `/studio/3d` in `Eventology-Website`: Three.js scene rendered from the saved `DesignPlan` geometry (stage/mandap, tables, chairs, FOH, exits, aisles), procedural ballroom + open-sky garden venues, three lighting moods (Day / Reception / Night), camera presets, drag with 0.25m snap, collision/aisle/exit/safe-spacing checks, properties inspector, library click-add + drag/drop, drag-drop ghost, and an in-page design chat assistant (add/move/rotate/remove items, mood switch, deterministic + AI plan review).
- Shared auth: `/studio/3d` uses Firebase Auth with the same browser session as the Flutter Web Studio (verified admin sign-in from 3D opens Flutter Studio as `#/admin`); `/api/studio/[...path]` same-origin proxy forwards Bearer tokens to `/api/design` (no CORS issues on previews).
- Persistence: every add/move/rotate/lock/remove/duplicate uses the existing `/api/design/:id/revision` endpoints (optimistic version lock, revision history, server validation and BOM updates).
- Flutter Web Studio: added **3D Wedding Studio** button in the 2D Space Planner app bar (compact menu + icon), opens `/studio/3d?designId=...`; admins may now open `/design-studio` (still redirected from client home routes).
- Strategy: Android APK/AAB builds now target **only the Eventalogy Partner app** (vendors + venues onboarding/bookings) via `tool/build_android_apps.ps1`; clients and admins plan in the web Studio. No Android APK/AAB was rebuilt in this milestone.
- Website: `/app` gateway and Releases copy updated (3D Studio CTA, Partner app for vendors/venues, Web Studio for clients/admins); marketing chrome and analytics consent bar hidden inside `/studio/3d`; Navbar adds 3D Wedding Studio and updated app links.
- **3D Wedding Studio (Phase 2, live 28 Dec 2026)** added to the same `/studio/3d` page:
  - **Walkthrough mode:** first-person view at 1.65m eye height with WASD/arrow keys, mouse/touch drag look, on-screen hold buttons, collision against room bounds, L-notch and solid furniture, hide overlays while walking and restore them on exit; Esc/Exit returns to the orbit camera.
  - **Insight overlays:** Zones (stage, seating, catering, production, decor tinted floor footprints), Guest flow (animated amber main route + cyan secondary routes from entrances through aisles to the stage), Sound map (relative speaker coverage heatmap + speaker aiming wedges).
  - **Sound:** speaker pair placement button in the Sound coverage panel; coverage stats/legend; procedural Web Audio ambient preview (tanpura-style drone + bells, panned toward nearest speaker/stage as camera moves) — no licensed audio files and clearly labelled as a relative planning preview, not a calibrated acoustic report.
  - **2D Drawings modal:** live-generated SVG top floor plan (exits, clearance zones, aisles, rotated objects, dimensions, north arrow), front elevation and side elevation (heights, ceiling, 1.7m scale figure, title block); per-sheet SVG download and download buttons for all three views.
  - **Chat additions:** “add speaker pair”, “show sound map”, “show guest flow”, “show zones”, “hide overlays”, “start walkthrough”/“exit walkthrough”, “open 2D drawings”, plus help text.
  - Verified locally and live (`eventalogy.com/studio/3d`): sound map (2 speakers, 30% good coverage / 96% peak on the test plan), walkthrough start/exit via chat + Esc, 1200×820 top plan and 1200×760 front/side SVGs, zero console errors.
- **3D Event Studio (Phase 3, live 28 Dec 2026)** — free-form AI assistant + new event types/pieces:
  - **Backend LLM assistant** `POST /api/design/:id/assistant` (`design_chat_service.ts`): authenticated owner/admin only, rate-limited with the AI limiter; LLM returns strict `{reply, operations}` JSON; operations are sanitized to move/update/add/remove/lock/duplicate, validated one-by-one through `applyDesignRevision`, unsafe adds are repaired by nearest valid 0.5m grid search (bounded), unsafe moves/updates skipped with honest notes, all saved via `DesignService.reviseDesign` with optimistic version lock and label `AI assistant: …`. No bookings/payments/approvals; malformed prose responses never apply operations.
  - **Website chat integration:** local deterministic commands remain the fast path for known actions; unrecognised free-form requests fall back to the backend assistant, reload on 409 conflicts, show safe-save notes and update the 3D scene/plan list. New event-aware suggestion chips for wedding/corporate/birthday. New pieces: Baraat Welcome Gate, Mehendi Swing, Haldi Marigold Backdrop, Live Counter, Podium & Mic, Balloon Arch (+ exhibition booth builder).
  - **New event types:** Corporate Conference and Birthday layouts are supported in the New Plan modal and welcome screen (3 presets each, all 9 presets validated clean via `/api/design/preview`). Corporate stages render a WELCOME LED wall, navy panels, truss lights and lounge chairs; Birthday stages render a HAPPY BIRTHDAY screen, drapes, balloon garlands and a tiered cake pedestal. General copy renamed from 3D Wedding Studio to **3D Event Studio** (web + Flutter launch button).
  - **Deploy/verify:** backend main `54a4103`, `7984565`; Render deployment branch `eventology_system_documentation` at `49191e3` (live assistant returns mode llm); Eventology main `f2fb1a6`; website `2a0a18f` deployed to Vercel. Live test: corporate plan AI edit “Decorate the front of the stage with a balloon arch and a flower pillar” saved v3→v4 with server safety repair notes, 0 console errors; app + Flutter bundle expose 3D Event Studio.
  - Remaining candidates: concert/campus-specific presets (backend planner currently supports wedding, corporate_conference, birthday only), richer asset/canvas/GLB downloads from the 3D studio, and more AI intent coverage for themes/materials beyond geometry edits.

## Update - 29 Dec 2026 (3D Event Studio Phase 4 — Milestone 1: Concert + Campus live)
- Added backend canonical event types `concert_festival` ("Concert / Festival") and `campus_event` ("Campus Programme"), new `standing` layout mode (preliminary 0.5 m2/person capacity estimate with warning), run-of-show templates, planner aliases, agent tool enum and evaluation cases.
- Added 5 new library/assistant pieces (Line Array Speaker, Crowd Barricade, Food Stall, Registration Desk, Festival Banner), concert and campus 3D stage builders, and open-sky festival-ground venue with perimeter fencing and floodlight towers.
- Website: 6 new presets (Open-Air Music Festival, Arena Concert Night, Campus Auditorium Gig, Campus Fest Grounds, Convocation Hall, Campus Tech Expo; all validated clean via backend), event tabs/icons/copy and event-aware chat suggestions. Flutter 2D Studio adds Concert/Campus labels and Standing floor option; Flutter web Studio rebuilt.
- Deployed: Eventology main `d7435f3` (merged PR #13), Render branch `eventology_system_documentation` `fe0722d`, website `f5be77c` Vercel prod. Live smoke: Concert and Campus presets visible/created in 3D Event Studio, new pieces added via chat, zero console errors.
- Still planned: venue photo attachments + Android in-app browser (Milestone 2), style/budget (3), realism/sound (4), exports (5). Photo details pending user: dimensions-unknown flow, max photo count, login handoff preference.

## Hosting / deployment map checked 29 Dec 2026
- **Website + 3D Event Studio**: Vercel production (`eventalogy.com`, `ui/website-redesign`); Vercel team is on **Hobby (free)**. Website server API routes now default to `https://api.eventalogy.com` (updated 0774408).
- **Backend**: Google Cloud Run service `eventology-backend` in `asia-southeast1`, custom domain `api.eventalogy.com`; image rebuilt from main and deployed revision `eventology-backend-00002-7tk` (29 Dec 2026). Old revision `00001-b5l` from 24 Dec was stale; now latest code live (robots/noindex, metrics fail-closed, Concert/Campus types, AI assistant mode llm verified). Render `eventology-backend-kffn.onrender.com` still exists but is no longer used by website (old cold start ~33s).
- **MilesWeb**: `app.eventalogy.com` A record 45.199.139.33, LiteSpeed server, serving old Flutter Web build from 24 Dec (`main.dart.js` ~4.92 MB, no 3D Event Studio button/Concert labels) calling `https://api.eventalogy.com`. Main domain `www`/apex on Vercel; DNS nameservers mydnsvault (MilesWeb network). Shared-hosting vs VPS plan details still need customer-area check.
- **Flutter Studio web bundle** rebuilt with `API_URL=https://api.eventalogy.com` and deployed with website; CSP connect-src and public llms/releases/MCP links updated from Render to api.eventalogy.com.

## Update - 29 Dec 2026 (3D Event Studio Phase 4 — Milestone 2: Venue photos + in-app 3D browser live)
- Venue photos: up to 8 per plan (1+ allowed), add/remove later, JPEG/PNG/WebP up to 5 MB input -> server compresses via sharp to <=800KB base64 JPEG and stores per-photo in Firestore `event_design_photos` (owner/admin access; no public bucket). Plan stores only metadata in `room.venuePhotos`. Photos never modify dimensions, geometry, validation or BOM. Backend routes: `POST/GET/DELETE /api/design/:id/photos(/:photoId)`; old inline 2D draft photos remain backward compatible.
- Web Studio: New Plan modal has Venue photos picker (upload first or alongside dimensions/presets, preview/remove, max 8); Photos modal in /studio/3d lists thumbnails with add/remove; plan creation uploads queued photos after generate and updates the plan count. Flutter 2D Studio: venue photo queue (max 8, thumbnails/remove) uploads after generate; saved plan photos upload/delete directly with thumbnails; removed old auto 2-photo room-draft call from generate flow. Flutter web bundle rebuilt with API_URL=https://api.eventalogy.com.
- Android in-app browser: new `Design3DBrowserScreen` using webview_flutter opens `/studio/3d?designId=...#handoff=CODE` in-app, allowlists eventalogy.com, shows loading/error/retry; Flutter app calls new `POST /api/auth/studio-handoff` (one-time hashed 48-char code, 120s TTL, rate limited) and website exchanges via `/api/auth/studio-handoff` proxy + Firebase `signInWithCustomToken`; code deleted inside a Firestore transaction; no long-lived token in URL. AuthGate shows "Signing you in from the app..." and cleans the URL fragment. Native fallback button on Android now opens the in-app browser instead of doing nothing.
- Hosting: `eventalogy.com` DNS moved to MilesWeb (45.199.139.33, LiteSpeed) during this pass; production website deployed there as Next.js standalone Node app (`/var/www/.../web-live`) with SSH key deploy, auto-restarting next-server; `/studio`, `/brand-deck` rewrites added to next.config.ts for MilesWeb. Vercel Hobby still exists but no longer serves apex; backend remains Cloud Run `api.eventalogy.com` revision `eventology-backend-00003-bm5` (main e8606fc).
- Commits: Eventology main `e8606fc`; website `151dd5e` (M2 UI), `60a95f6` (MilesWeb rewrites); website branch also includes merged PR #14 brand deck (`68bbaa6`) and email cleanup (`ed3816d`).
- Verification: backend tsc/build + 57 targeted tests pass; website tsc/build pass; Flutter analyze no errors (pre-existing infos only) + 7 design/studio/planner tests pass; live API photo upload (PNG->JPEG 1440x900, 177KB), auth GET 200, unauth 401, delete 200; handoff create 201/exchange 200/custom-token sign-in same UID/replay 401; Playwright live: handoff login from `#handoff=`, photo picker in New Plan modal (1/8 preview), create 201, Photos modal thumbnail + remove 0/8, zero console errors; Flutter Studio live loaded with test account and 3D popup works, zero console errors. No Android APK/AAB built.
- Still planned: Milestone 3 Style + Budget, Milestone 4 Realism + Sound, Milestone 5 Exports.
﻿
## Update - 29 Dec 2026 (3D Event Studio Phase 4 — Milestone 3: Style + Budget live; DNS/build audit)
- **Style palettes**: added optional `style: { paletteId, mood }` to backend DesignPlan (default royal_gold/reception) and `set_style` revision op with whitelist validation (6 palettes + 3 moods). Style-only revisions bump version/history without changing geometry, BOM, validation or marking downstream stale. Backend LLM assistant can return whitelisted style patches (palette/mood) alongside validated ops.
- **Web Studio**: Style palette panel in left sidebar (Royal Gold & Ivory, Pastel Blush, Emerald & Gold, Midnight Modern, Sunset/Tropical, Minimal White) with swatches, saved via revision; engine applies palette colors to shared scene materials via palettes.ts/applyScenePalette. Budget tab in right panel reads saved BOM: shows priced catalog subtotal, line qty/unit/price, unpriced badges (Quote needed / Planning estimate), explicit "No priced items yet" when zero priced lines (never shows unpriced as ₹0), and quotation disclaimer. Chat commands: "what's the budget?", "which items are unpriced?", "use emerald & gold palette"/"make it royal gold", "what style is this?" + updated suggestion chips/help.
- **Deployed**: backend main `762c469` → Cloud Run revision `eventology-backend-00004-m4r`; website `1410513` + `1c8bd89` → Vercel production and MilesWeb `web-live` standalone build (pid restarted, `/brand-deck` 200, `/studio` 200, M3 chunk).
- **DNS/build audit**: DNS currently apex A → Vercel, www CNAME → Vercel 308 → apex, api CNAME → Cloud Run ghs.googlehosted.com, app/admin/analytics/blog/docs/partners A → MilesWeb 45.199.139.33; HTTP→HTTPS redirects and TLS certs valid (Mar 2027); MX mail.eventalogy.com, SPF includes relay.mailbaby.net, DMARC quarantine present; no common DKIM selector found (check MailBaby DKIM if deliverability issue). Updated stale `app.eventalogy.com` Flutter build (base-href /, API_URL=https://api.eventalogy.com) with current M2 bundle (5.0 MB main.dart.js; venue photo labels, Concert labels). App subdomain `.htaccess` preserved.
- **Verified**: backend tsc/build + 58 targeted tests pass (new set_style palette/mood test); website tsc/build pass; live API style revision 200 with objects/BOM unchanged, restore 200; Playwright live M3 smoke: Emerald palette save + reload persistence, Budget tab shows unpriced state and no ₹0 headline, budget/unpriced chat replies correct, Royal Gold chat switch saves, 0 console errors. No APK/AAB built.
- Still planned: Milestone 4 Realism + Sound, Milestone 5 Exports.


## Update - 29 Dec 2026 (3D Event Studio Phase 4 ? Milestone 4: Realism + Sound live)
- **Visual realism (website only)**: procedural bump maps added to wood, marble, stone, carpet, grass, dance floor, plaster walls and all fabrics (shared fabric weave bump); tuned gold/brass/silver/metal/glass/ceramic materials and stronger candle/screen emissive. Lighting: PCF soft shadows on desktop, event-aware concert/campus stage spot colors, soft additive floodlight wash beams on festival grounds, and a new procedural "CAMPUS EVENT" welcome banner above the campus stage.
- **Concert/campus beams**: additive stage beam cones with pivot animation (concert moving-head array, lighting truss, par lights, corporate/birthday stage wash). Engine gently sweeps them only in the live 3D view, leaves them static for prefers-reduced-motion, and never affects 2D drawings/exports.
- **Quality guardrails**: pixel ratio capped 1.75 desktop / 1.2 on coarse-pointer & low-core devices; low-power mode uses PCF shadow map, 1024 shadow map and skips bloom. One-time runtime fallback drops bloom and sets pixel ratio 1 if measured fps is under 24 after ~2.8s. Owned beam materials are disposed on rebuild.
- **Event-aware sound preview** (`soundPreview.ts`): five procedural Web Audio profiles ? wedding tanpura drone + bells, birthday marimba pulse + soft percussion, concert crowd bed + kick/bass groove, campus crowd murmur + acoustic plucks, corporate room ambience + cue chime ? panned toward stage/speakers via existing spatial updates. Sound coverage panel shows the profile label, play/stop, mute toggle and volume slider (default 80%), always labelled "Relative planning preview ? not a calibrated acoustic simulation." No external audio files; gesture-triggered and off by default.
- **Deployed**: website `00493d5` ? Vercel production and MilesWeb `web-live` standalone build (next-server pid 3472; remote chunk `app/studio/3d/page-1e1788a385376ecb.js` has M4 + M3 strings; /brand-deck 200, /studio 200, /studio/3d 200). Backend unchanged (Cloud Run stays revision `eventology-backend-00004-m4r`).
- **Verified**: website tsc/build pass; local Playwright (concert festival floodlight beams + frames differ, concert sound preview start / volume 55% / mute / unmute / stop, campus banner + campus preview label, arena stage close-up, 0 console errors); live Vercel Playwright smoke at 1440x900: existing plan loads canvas, created Open-Air Music Festival (201), frames differ, preview label + disclaimer, play/stop/mute/slider, 0 console errors; QA plans cleaned up via API. No Android APK/AAB built.
- Still planned: Milestone 5 Exports.


## Update - 29 Dec 2026 (3D Event Studio Phase 4 ? Milestone 5: Exports live; Phase 4 complete)
- **Export menu (top bar)** and **export toolbar in 2D Drawings modal** wired to existing backend exports through the same-origin studio proxy with auth: Floor plan SVG (local top plan), PNG floor plan, PDF plan pack, DXF CAD, GLB planning model, Plan JSON ? all downloaded with filenames containing plan title + version/revision (e.g. `our-wedding-v5-r5-floor-plan.png`).
- **3D view screenshot:** "Download 3D view (PNG)" captures the current Three.js canvas at the current camera with no UI chrome; selection outlines and ghost preview always hidden; optional "Include overlays in 3D capture" toggle (zones, guest flow, sound map) off by default. Default capture ~728 KB, 795x848 px on desktop viewport.
- **Styled planning model (GLB, stretch):** browser-side Three.js `GLTFExporter` export of the current styled scene (current palette/materials, 364 meshes, 32 materials, 10 embedded textures, 5.8 MB, ~5s in headless SwiftShader); excludes overlays, lights, cameras, helpers, sky domes, outer ground and additive beams. Structured GLB validation passed (glTF 2.0, JSON+BIN chunks aligned, accessors/nodes/scene roots valid). Backend GLB remains the small reliable fallback (21 KB) and is clearly labelled as a simple coloured planning model.
- **UI states:** per-item loading spinners, disabled rows while an export runs/saving, inline error banner + error toast (verified with mocked 500 and retry success), Escape/outside click closes the dropdown; mobile uses the Drawings modal toolbar (no horizontal overflow at 390x844). Clear notes that PNG/PDF/DXF are preliminary planning drawings, not construction/fire-safety documents.
- **Deployed:** website `5e24415` (rebased over `60331d4` brand-deck fix) ? Vercel production and MilesWeb `web-live` standalone build (next-server pid 3998; remote chunk `app/studio/3d/page-c84ca23d71afb1ce.js` has M5 + M4 strings; /brand-deck 200, /studio/3d 200). Backend unchanged (Cloud Run stays revision `eventology-backend-00004-m4r`); backend build + `design_routes.test.ts` (21 tests) still pass.
- **Verified live (https://eventalogy.com/studio/3d):** all seven downloads (SVG, PNG, PDF, DXF, GLB planning model, JSON, 3D view PNG) validated magic bytes/headers/content; styled GLB 5.8 MB valid glTF 2.0 with 364 meshes; Drawings modal export toolbar 7 buttons and PDF download works; 0 console errors. Normalised shadow map type to `PCFShadowMap` (three r188 removed `PCFSoftShadowMap`, removing the console warning). No Android APK/AAB built.
- **Phase 4 status:** all five milestones (Concert/Campus, Venue photos + Android in-app browser, Style + Budget, Realism + Sound, Exports) implemented and live. No remaining planned Phase 4 milestones.


## Update - 30 Dec 2026 (3D Event Studio Phase 5A: 5-step planner + OpenRouter vision brief live)
- Confirmed Phase 5 direction: one main Studio; 5-step guided planner enters it; optional "Help me plan" chat only guides/fills the same wizard; user-ertered dimensions stay source of truth; OpenRouter-only with strict JSON + tiny daily quotas; no paid 3D APIs, no own GPU server; paywall/Blender/self-hosted image-to-3D/CC0 library parked for later phases.
- Phase 5A shipped: replaced one-page New Plan modal with 5-step wizard (event type/title, guests/layout, room dimensions/indoor-open-sky, room outline rectangle/L-shape with notch, venue/reference photos + summary), optional "Help me plan" chat with apply-suggested-answers, background AI venue brief after create.
- Backend (`fd7ba59`): new `POST /api/design/planner-help` and `POST /api/design/:id/ai-brief`; OpenRouter vision reads up to 4 stored venue photos (resized 512px JPEG), returns strict JSON summary/notes/style/suggested pieces; allowed pieces applied only via validated safe placement (blocked pieces skipped); optional `plan.aiBrief` persisted; daily per-user quota `event_design_ai_usage` default 10/day (env `DESIGN_AI_DAILY_LIMIT`) plus IP limiter; LLM provider maxTokens support. Cloud Run revision `eventology-backend-00005-sbg`.
- Website (`c48f601`): `NewPlanModal.tsx` 5-step wizard + Help me plan chat + L-shape inputs; `Wedding3DStudio.tsx` background AI brief request, chat brief display labelled "AI venue brief (AI estimate ? verify on site)", saved-brief greeting; `api.ts`/`types.ts` planner-help/ai-brief/L-shape/aiBrief types. Deployed Vercel production and MilesWeb `web-live` (next-server pid 4688, remote M5A chunk `page-9396bddea04583bb.js`).
- Verified: backend build + 25 targeted tests (new Phase 5A tests), website tsc/build; local + live Playwright on https://eventalogy.com/studio/3d: wizard step validation, help chat reply + apply answers, L-shape toggle, photo upload, plan create 201, AI brief applied (v2 r2) with chat message, no-photo path without AI call, mobile 390px no overflow, 0 console errors, QA plans cleaned. No APK/AAB built.
- Note: live smoke used 2 OpenRouter calls (helper + vision) on test account; Phase 5A plan saved at `archive/docs/architecture_specifications/3D_EVENT_STUDIO_PHASE5_AI_PLAN.md`. Next: Phase 5B custom component chat + personal library.
