# 3D Event Studio — Phase 4 Plan (draft)

Date: 28 Dec 2026
Status: **Milestones 1-5 (Concert + Campus; Venue photos + Android in-app browser; Style + Budget; Realism + Sound; Exports) implemented and live 29 Dec 2026 ? Phase 4 complete**
Scope: Web-only `/studio/3d` plus supporting backend design APIs. No Android APK/AAB builds.

## 1. Goal

Take 3D Event Studio from weddings / corporate / birthday to a broader planning tool:

1. **Concert + Campus layouts** — new event types and presets.
2. **AI style + pricing** — manual colour palettes/style commands and a real budget view based on catalog prices.
3. **Realism + sound** — better visuals and event-aware ambient preview.
4. **Exports** — expose existing backend exports + add 3D screenshot and richer GLB.
5. **Venue photos + app access** — attach actual venue/room/hall photos to a plan (web + Flutter), and open 3D Event Studio in an in-app browser on Android.

Everything stays a **preliminary planning aid**. No bookings, payments, approvals, or certified safety/structural claims are added.

## 2. Current baseline (what already exists)

- `/studio/3d` web page: Three.js venue scene, shared Firebase login, `/api/studio/[...path]` same-origin proxy, saves through `/api/design/:id/revision` with version lock.
- Event types: `wedding`, `corporate_conference`, `birthday`.
- 9 presets across those 3 types; 28 built-in library pieces (including stage, LED wall, truss, speakers, DJ booth, podium, exhibition booth).
- 3 visual moods: `day`, `reception`, `night`.
- Walkthrough mode, Zones / Guest flow / Sound map overlays, procedural Web Audio ambient preview, sound coverage panel, 2D SVG drawings (top / front / side).
- Backend LLM assistant (`POST /api/design/:id/assistant`): strict JSON, validates every edit through revision rules, repairs/skips unsafe edits.
- Backend export route already supports: `svg`, `svg3d`, `scene3d`, `json`, `png`, `pdf`, `dxf`, **`glb`**.
- Every saved plan already carries a **BOM** (item list: label, quantity, unit, unit price, line total, pricing status: `catalog_priced`, `missing_catalog_price`, `solver_estimate_not_priced`).
- Not yet exposed in the 3D UI: BOM/budget view, PDF/PNG/DXF/GLB exports, 3D screenshot, style palettes beyond the 3 lighting moods.
- Backend planner currently normalises only the 3 event types above; layout modes: `banquet`, `cabaret`, `cocktail`, `theatre`, `classroom`, `exhibition`.

## 3. Guardrails

- Keep `/studio/3d` web-only for clients/admins; Android stays Partner app only.
- No unverified claims, no invented prices or ratings, no hardcoded "market rate" numbers.
- Budget numbers come from real catalog BOM prices; unpriced lines stay visibly unpriced (never shown as ₹0).
- Style/mood changes must not silently change geometry, BOM, or validation.
- All plan edits still go through backend validation + optimistic version lock.
- Keep existing wedding/corporate/birthday plans loading and editing exactly as before (backward-compatible fields only).
- No new external texture/audio files unless self-hosted and licence-safe; prefer procedural assets.
- Deploy path unchanged: backend main → Render branch `eventology_system_documentation`; website branch `ui/website-redesign` → Vercel prod.
- Every phase needs local build/tests before deploy + live smoke after deploy.
- **Venue photos are user references only.** They never override entered dimensions, never claim to be measured, and are not automatically analysed.
- **Explicitly out of scope:** AI style extraction from 2 reference images, photo-to-3D reconstruction, or guessing room dimensions from photos.
- Android uses an **in-app browser** for `/studio/3d`; full native 3D rebuild is not part of this phase.

## 4. Track A — Concert + Campus event types and presets

### 4.1 Event types
Add two canonical event types (backend + website, plus Flutter label sync):

| ID | Label | Example uses |
| --- | --- | --- |
| `concert_festival` | Concert / Festival | Live music night, college fest headliner, open-ground festival |
| `campus_event` | Campus Programme | Convocation, tech fest, student summit, campus cultural day |

Aliases to normalise: concert/festival/live music/music night → `concert_festival`; campus/college fest/university/school/convocation/tech fest → `campus_event`.

### 4.2 New layout mode
Add one opt-in layout mode for open-ground/concert use:

- `standing` — standing floor (general admission) zone facing the stage, with front barricade line, side/rear aisles, FOH desk.
- Capacity estimate uses the existing preliminary `0.5 m² per visitor` assumption, shown with the same "preliminary planning estimate — verify against local fire norms" wording already used for exhibition standing areas.
- Existing `theatre`, `banquet`, `cabaret`, `cocktail`, `classroom`, `exhibition` continue unchanged.

### 4.3 Presets (6 new, total 15)
Recommended set (final dimensions/guest counts to be confirmed during implementation):

**Concert / Festival**
1. `concert_festival_open` — **Open-Air Music Festival** — open sky, standing, ~42m × 28m, ~500 guests. Wide festival stage, truss, line-array speakers, LED wall, FOH desk, barricades.
2. `concert_arena` — **Arena Concert Night** — indoor, standing/theatre, ~32m × 24m, ~320 guests. LED wall, beam lighting, DJ/FOH, side speakers.
3. `concert_campus_gig` — **Campus Auditorium Gig** — indoor, theatre, ~22m × 16m, ~180 guests. Stage, podium/mic, speakers, simple lighting truss.

**Campus Programme**
4. `campus_fest_grounds` — **Campus Fest Grounds** — open sky, standing, ~36m × 24m, ~300 guests. Stage, food stalls, registration desk, banners.
5. `campus_convocation` — **Convocation Hall** — indoor, theatre, ~24m × 18m, ~220 guests. Stage, podium, LED backdrop, registration desk.
6. `campus_tech_expo` — **Campus Tech Expo** — indoor, exhibition, ~26m × 18m, ~180 guests. Booth grid, registration desk, stage/podium.

### 4.4 New 3D pieces (about 5–6)
- `line_array_speaker` — flown/tower line-array speaker stack (taller than existing speaker stack).
- `barricade` — front-of-stage crowd barrier segment.
- `food_stall` — campus/festival food stall.
- `registration_desk` — campus/entry desk.
- `festival_banner` — tall sponsor/campus banner.
- Optional: `stage_roof_truss` for open-sky festival stage cover/wind note (planning visual only; no structural certification).

Add to: website `library.ts`, `objectBuilders.ts`, backend `ASSISTANT_PIECES` (so AI can add them), and backend planner BOM/assumptions where needed.

### 4.5 Stage & venue visuals
- Add concert stage builder: wide truss frame, line-array sides, LED screen, beam fixtures; open-sky variant has no roof unless truss cover used.
- Add campus stage builder: clean backdrop/banner, podium, screen; convocation style.
- Add new `festival_ground` venue for open-sky concert/campus (turf floor, perimeter fence, floodlight poles, night sky), while existing garden/ballroom remain for smaller setups.
- Event-type icons/hints in `NewPlanModal.tsx`, chat suggestions in `StudioRightPanel.tsx`, greeting copy in `Wedding3DStudio.tsx`.

### 4.6 Backend extras
- Update event type normalisation, validation, agent tool enum, evaluation cases.
- Add run-of-show templates for concert (load-in, soundcheck, doors, opener, headliner, curfew/close) and campus (registration, ceremony/sessions, cultural block, close).
- Update `design_operations_service.ts` flags (e.g. keynote/awards where relevant) so downstream drafts stay sensible.
- Assistant prompt: add concert/campus vocabulary and example pieces.
- Flutter `design_studio_screen.dart`: add the 2 new event type labels to the dropdown (no APK build).

## 5. Track B — AI style and pricing

### 5.1 Style palettes
Add 5–6 curated palette presets layered on top of the 3 lighting moods:

- Royal Gold & Ivory
- Pastel Blush
- Emerald & Gold
- Midnight Modern
- Sunset / Tropical
- Minimal White

Each palette changes preview colours/materials for drapes, florals, stage panels, screen accents, floor/carpet accents, and venue tints — **preview only**.

Persistence plan (recommended):
- Add an optional backward-compatible `style` object on `DesignPlan` (e.g. `{ mood: "day" | "reception" | "night", paletteId: string }`) or store inside existing plan metadata if schema churn is to be avoided.
- Add one validated revision operation (e.g. `{ op: "set_style", style }`) so style is saved, versioned, and undoable like geometry edits.
- Old plans without `style` default to current behaviour (`reception` + default palette).

### 5.2 AI style commands
- Local parser handles known commands quickly: "make it royal gold", "use pastel blush", "emerald and gold theme", "minimal white look", "switch to night mood", "what style is this?".
- Backend LLM assistant may return a whitelisted `style` change alongside/without geometry ops; reject unknown palette IDs.
- Reply must clearly say style is a **visual preview only** and does not change geometry or BOM.
- UI: palette swatches in the Studio panel + suggestion chips (e.g. "Try royal gold palette").

### 5.3 Budget / BOM panel
- New **Budget** tab/panel in the 3D Studio right or left panel showing `plan.bom`:
  - Line items: label, quantity/unit, catalog unit price (₹), line total, status badge.
  - Status badges: `Catalog price` / `Missing catalog price` / `Planning estimate (unpriced)`.
  - Summary: **Priced catalog subtotal** + **N item(s) need a confirmed quote**. Never show unpriced items as zero.
  - Note: "Preliminary BOM from saved plan and verified catalog prices only. Not a quotation."
- Refresh automatically after each saved revision (plan response already returns BOM).
- AI chat:
  - "what is the budget?" / "show cost breakdown" / "which items are unpriced?" answered from the saved BOM.
  - Optional later: budget target comparison, clearly labelled planning check; no savings claims.

## 6. Track C — Realism and sound

### 6.1 Visual realism (performance-safe)
- Procedural textures: wood/marble floor, carpet, linen, turf/grass, fabric drapes; improve gold/brass/metal and glass materials.
- Better lighting: tuned shadows/tone mapping per venue; concert/campus beam sweep preview using stage/truss fixtures (animated only in live 3D view, not in drawings).
- Venue polish: festival fence/floodlights, campus banner details, better garden/ballroom depth.
- Quality guardrails: cap pixel ratio on low-end/mobile devices, reduced shadow cost option, keep interactions smooth with 30+ objects; fall back gracefully if WebGL is slow.

### 6.2 Event-aware ambient sound preview
Extend `soundPreview.ts` (Web Audio, procedural only, off by default):
- Wedding: existing tanpura-style drone + bells.
- Birthday: soft upbeat pulse/percussion.
- Concert: low crowd bed + simple bass/kick groove, panned toward stage/speakers.
- Campus: light crowd murmur / soft ambience.
- Corporate: subtle room ambience / cue chime.
- Controls: play/stop, mute/volume, always labelled "Relative planning preview — not a calibrated acoustic simulation."
- Keep audio gesture-triggered (browser autoplay rules), no external audio files.

## 7. Track D — Exports and sharing

### 7.1 Wire existing backend exports into the 3D UI
- Add an Export menu (top bar and/or Drawings modal) with:
  - Floor plan SVG (already local)
  - PNG floor plan — `/api/design/:id/export?format=png`
  - PDF plan pack — `?format=pdf`
  - DXF CAD — `?format=dxf`
  - GLB planning model — `?format=glb`
  - Plan JSON — `?format=json`
- Use the existing studio proxy with auth; show loading/disabled/error state; filenames include plan title + version/revision.
- Clarify in UI: GLB from backend is a simple coloured planning model; PDF/PNG/DXF are preliminary planning drawings.

### 7.2 3D screenshot
- "Download 3D view (PNG)" — capture the current Three.js canvas at current camera, hiding selection outlines/overlays if desired (or toggle "include overlays").
- Include plan title + version/revision in filename; no UI chrome in image.

### 7.3 Styled GLB (stretch)
- Optional browser-side GLB export from the styled Three.js scene using Three.js `GLTFExporter` (materials + geometry, no overlays/helpers/lights unless safe), clearly labelled "Styled planning model (GLB)".
- Evaluate file size and material/texture export first; keep backend GLB as the reliable fallback.

## 8. Track E — Venue photos and app access

### 8.1 Venue / room photo attachments (web + Flutter)
**What the user asked for:** if a user is planning something, they enter dimensions if they have them, then attach images of the actual venue / place / room / hall where the event will happen, and can attach more images later.

**No AI style matching or photo-to-3D reconstruction** — photos are planning references only.

- **Entry flow (web Studio + Flutter 2D Studio):**
  - Optional dimensions: user enters length / width / ceiling (or open ground) if known.
  - Photo step: upload 1 or more photos of the real venue / room / hall from device camera/gallery on mobile, or file picker on web.
  - Allow adding more photos later and removing individual photos; show a thumbnail strip with name/count.
  - Existing `2–4 photos` draft-estimate flow stays optional; normal planning should not force a minimum of 2 photos.
  - Photos are not analysed for dimensions or style; entered dimensions remain the source of truth. Notes say "Photos are planning references only; not measurements."
- **Storage plan:**
  - Current Flutter flow stores compressed base64 data URLs inside `plan.room.photos` (up to 4). For multiple/add-later photos, move to Firebase Storage or existing GCS upload path under the user's own folder, storing only small metadata in the plan: `{ id, path, name, mime, size, width, height, uploadedAt }`.
  - Owner/admin access only; signed/download URLs via auth; compress/resize before upload; delete storage files when a plan/photo is removed; migrate old inline photos safely so existing plans still load.
  - Backend validates count, type, size; add rate limit; no public bucket.
- **Visibility:**
  - 2D Studio (web + Flutter): thumbnail strip + tap to preview, add more, remove.
  - 3D Event Studio web: "Venue photos" button/panel showing uploaded reference photos while planning, with add/remove if signed in as owner.
  - Plan details / drawings may show "Venue reference photos: N attached" (no fake dimensions/claims).
- **Pending decisions:** max photo count (suggest up to 8), max size after compression (suggest ≤5 MB each), and whether dimensions may be skipped until the user is ready to generate a layout (layout still needs real/confirmed dimensions).

### 8.2 App access (web app + Flutter app)
- **Main web app (`eventalogy.com`)**: full Phase 4 features as planned.
- **Flutter Web Studio (`/studio/`)**: already opens `/studio/3d` in a new tab; all 3D features and venue photos work there automatically.
- **Native Android Flutter app:** add an **in-app browser** (WebView) screen to open `/studio/3d?designId=...` inside the app.
  - Add `webview_flutter` (or equivalent maintained WebView package), full-screen web page with close/back controls, loading/error/retry states, safe URL allowlist (`eventalogy.com/studio/3d` only), no arbitrary external navigation.
  - Login handoff: app sends a short-lived one-time handoff code from the signed-in Firebase user; the `/studio/3d` page exchanges it for a Firebase sign-in so the user does not sign in twice. Keep code single-use, short TTL, auth-rate-limited; never put long-lived tokens in URLs. If a simpler first pass is needed: allow login inside the in-app browser, then add handoff.
  - Flutter 2D Studio: add new event-type labels, venue photo upload/append/remove UI, and keep existing "3D Preview" painter as-is.
  - No fully native Three.js rebuild; no Android APK/AAB build unless user asks later.

## 9. Suggested delivery order

Recommended: build in 5 independently deployable milestones.

1. **Milestone 1 — Concert + Campus (DONE — live 29 Dec 2026)**
   - Backend event types + `standing` mode + run-of-show + assistant pieces.
   - 6 presets, 5–6 pieces, concert/campus stages + festival venue, UI copy/icons.
   - Flutter labels only.
2. **Milestone 2 — Venue photos + app access (DONE — live 29 Dec 2026)**
   - Venue photo upload/append/remove in Flutter app + web Studio + 3D photo reference panel.
   - Storage upload/migration + validation/security.
   - Android in-app browser WebView for `/studio/3d` + login handoff.
3. **Milestone 3 - Style + Budget (DONE - live 29 Dec 2026)**
   - Palette presets + saved style op + local/LLM style commands (manual palettes only; no image style extraction).
   - Budget/BOM panel + chat cost questions.
4. **Milestone 4 - Realism + Sound (DONE - live 29 Dec 2026)**
   - Materials/textures/lighting polish + concert beams.
   - Event-aware procedural sound preview.
5. **Milestone 5 - Exports (DONE - live 29 Dec 2026)**
   - Backend PNG/PDF/DXF/GLB/JSON buttons + 3D screenshot.
   - Optional styled GLB.

Can reorder if you want Venue photos + app access first. Each milestone ends with: backend tsc/build/tests, website tsc/build + browser smoke, Flutter analyze/tests, commit, Render deploy branch sync, Vercel prod deploy, live verification. No APK/AAB.

## 10. File touch map

### Eventology (main + backend)
- `eventology_backend/src/services/design/design_planner.ts` — event types, `standing` layout, stages, capacity, BOM metadata.
- `eventology_backend/src/services/design/design_types.ts` — canonical event type / optional style type / revision op types.
- `eventology_backend/src/services/design/design_chat_service.ts` — allowed pieces, aliases, style intent, prompt, BOM context.
- `eventology_backend/src/services/design/design_planning_extras.ts` — run-of-show / details for new event types.
- `eventology_backend/src/services/design/design_operations_service.ts` — downstream flags.
- `eventology_backend/src/services/design/design_agent_tools.ts`, `design_evaluation_service.ts` — enums/eval cases.
- `eventology_backend/src/api/design_routes.ts` — validate style op/response if needed (export route exists); venue photo metadata updates/upload endpoints.
- `eventology_backend/src/services/design/design_service.ts`, `design_types.ts` — store photo metadata, allow adding/removing venue photos via validated revision/mutation, clean up references on delete.
- `eventology_backend/src/services/storage/` (existing storage helper) — upload/delete venue photo files if using backend/GCS path.
- Backend tests: `design_planner.test.ts`, `design_routes.test.ts`, `design_security_regressions.test.ts`, assistant/style tests, photo metadata/validation tests.
- `eventology_app/lib/features/user/design/design_studio_screen.dart` — labels for new event types, venue photo upload/append/remove UI.
- `eventology_app/lib/features/user/planner/web_photo_picker*.dart` — picker limits (more than 4 if approved), compression, platform parity.
- `eventology_app/lib/features/user/design/` — new in-app browser WebView screen for `/studio/3d`, entry button + designId handoff.
- `eventology_app/pubspec.yaml`, Android manifest — WebView package + permissions (no camera permission needed beyond picker).
- `eventology_backend/src/api/auth_routes.ts` (or appropriate auth route) — one-time studio handoff code issue/exchange, rate-limited/TTL.
- Firestore/Storage rules — owner/admin venue photo access, safe migration path.

### Eventology-Website
- `src/components/wedding3d/presets.ts` — new event types + presets + layout option.
- `src/components/wedding3d/library.ts` — new pieces.
- `src/components/wedding3d/objectBuilders.ts` — builders for new pieces/stages; palette-aware materials.
- `src/components/wedding3d/venueBuilder.ts`, `sceneKit.ts` — festival venue, palettes, material/texture upgrades.
- `src/components/wedding3d/engine.ts` — palette/theme application, beams, screenshot capture hooks.
- `src/components/wedding3d/types.ts`, `api.ts` — style field, export/helper calls.
- `src/components/wedding3d/NewPlanModal.tsx`, `StudioLeftPanel.tsx`, `StudioRightPanel.tsx`, `Wedding3DStudio.tsx`, `DrawingsModal.tsx` — new types/presets, palette picker, Budget tab, export menu, screenshots, chat.
- `src/components/wedding3d/assistant.ts`, `soundPreview.ts`, `insights.ts` — style/cost intents, event-aware sound, coverage tweaks.
- `src/app/api/studio/[...path]/route.ts` — confirm export binary responses pass through safely; venue photo metadata/add/remove and handoff exchange paths if routed through same-origin proxy.
- `src/components/wedding3d/` — new Venue Photos panel/lightbox; upload/add/remove for owner; photo count shown without claims.
- `src/components/wedding3d/firebaseAuth.ts` — support one-time handoff sign-in inside `/studio/3d` for Android WebView.
- No changes to tracking/consent or public marketing claims.

## 11. Acceptance checks

- Old plans (wedding/corporate/birthday) still open, render, edit, and export unchanged.
- New concert/campus presets all generate clean through `/api/design/generate`; room size vs guest count honesty (warnings when capacity is short).
- Standing mode clearly shows preliminary capacity assumptions and never claims fire-code certification.
- Budget panel totals only priced catalog lines; unpriced count visible; AI budget answers match BOM.
- Style commands change visuals only; saving/reloading keeps chosen style; undo/restore works.
- Export downloads return 200 with expected content type; GLB opens in a standard viewer; screenshot has no UI chrome.
- Live smoke on `https://eventalogy.com/studio/3d`: desktop + mobile, zero console errors, assistant `mode: llm` still works.
- Venue photos: upload 1 photo and multiple photos, add more later, remove one, reload plan and see thumbnails in Flutter app + web + 3D Studio; dimensions untouched by photos; unauthorized user cannot open/delete another user's photo; old inline 2–4 photo plans still load.
- Android in-app browser: "Open 3D Event Studio" opens `/studio/3d?designId=...` inside the app, login handoff works once, back/close returns to Studio, no external site can load in the WebView, error/retry states work.
- Backend tsc/build + targeted Jest pass; website tsc/build pass; Flutter analyze/tests pass; Render + Vercel live checks pass.
- No Android APK/AAB rebuilt.

## 12. Decisions needed before implementation

1. **No dimensions case:** if a user does not have room dimensions, what should happen?
   - (a) require rough length/width/ceiling before generating a layout (photos can still be attached first), or
   - (b) let them pick a standard room size preset as a starting point, then edit later?
2. **Photo limit:** up to how many venue photos? Suggested up to **8** images, compressed before upload (≤5 MB each), add more later.
3. **Photo visibility:** show attached venue photos inside 3D Event Studio as a reference panel, with add/remove for owner? (recommended yes)
4. **Android login handoff:** automatic one-time sign-in handoff okay (recommended), or fine to let user sign in again inside the in-app browser for first pass?
5. **Order:** start with Concert/Campus then Venue photos + app access, or do Venue photos + app access first?
6. **Remaining defaults from earlier:** `standing` layout mode with preliminary `0.5 m²/person` assumption; 6 palette names; catalog BOM prices only (unpriced count visible); Flutter new event-type labels without APK build — any changes?
