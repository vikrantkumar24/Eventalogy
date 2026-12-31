# Stud 20-Agent Swarm — Codebase Audit & Verification Report

**Date:** 31 Dec 2026  
**Worktree:** `feat/agents-20-verify` (based on `main` 7779085)  
**Scope:** `eventology_backend/src`, `eventology_app`, `architecture_specifications/` — baseline audit of main 7779085 (sections 1–5). **Section 6** records the follow-up P0/P1 first implementation (tier policy, 80/20 margin guardian, 24h vendor verification/deny-and-swap, event group chat) added in this worktree. No production Firestore writes, no deploys.

---

## 1. Verdict (what is actually shipped)

- **The runtime is a 15-node LangGraph, not a 20-agent swarm.** `eventology_backend/src/graph/index.ts` registers 15 nodes (orchestrator + 14). The Flutter pipeline tracker shows 14 of them (it omits `space_planner_agent`). There is no 20-agent registry or tier activation anywhere.
- **Budget-tier gating is missing.** No code classifies events into Tier 1 (<₹2L, 9 active) / Tier 2 (₹2L–₹5L, 14 active) / Tier 3 (₹5L+, 19 active). Every workflow compiles and runs the same 15 nodes regardless of budget. (Only unrelated uses of "tier" exist: vendor KYC tiers, cancellation window tiers, venue tier marketing copy.)
- **80/20 Margin Guardian is missing.** The `80_20` in code is a customer **payment model** (80% at booking / 20% on completion), not an 80% vendor pool / 20% Eventalogy margin split. Settlement fees require an admin-supplied `platformFeeBps` with no default or vendor-pool accounting; there is no margin guardian. The public pre-plan split (45% venue / 35% production / 20% contingency) is budget advice, not margin.
- **30/50/20 payment schedule works, but it is not real escrow.** `30_50_20` is the default payment model (`payment_models.ts`), server-side tranche amounts, Razorpay order + signature verify + webhook + partial→paid milestone sync all work and are tested. Escrow is an internal milestone ledger: live payouts are blocked as `payout_not_configured` unless RazorpayX credentials are configured, and no date rule enforces that the 50% is collected before event-day pre-production.
- **24-hour vendor verification requests and deny-and-swap auto backup are missing.** Vendor signup sets `verified: false`; an admin can manually call `POST /api/admin/vendors/:id/verify`. There is no verification request record/24h expiry/escalation, no auto backup selection, and no deny-and-swap. The Flutter vendor screen sends `preferredVendorId` to chat, but the backend never reads it.
- **Matcher + BYOV is partially working.** Venue/vendor/service agents run in parallel via LangGraph `Send[]`; packages are resolved/priced from Firestore (only 7 active packages). "BYOV" exists as **custom space mode** in the 5-step planner (`spaceMode: "custom"`, dimensions, photos, notes) and in intake → venue (`custom-client-space`, ₹0) → budget → engineering. Gaps: no BYOV venue verification, narrow package catalog, no preferred-vendor enforcement.
- **Parallel `Send[]` fan-out works, but only for `specialist_search`** (`venue_agent`, `vendor_agent`, `service_agent`). Everything else is sequential hub-and-spoke through `orchestrator_agent`.
- **Shared group chat is missing.** One user↔Stud thread per `conversationId` (`conversationHistory`); WhatsApp/Instagram bridges map DMs to the same single-user thread. Design-plan share links + comments exist, but that is design review, not a multi-agent/group chat.
- **Human approval gate works.** `approval_agent` uses a genuine LangGraph `interrupt()`; customer approval submits to a single admin plan-approval gate (`PlanApprovalService`) before any enquiry dispatch; `technical_review_agent` is a second interrupt for engineering safety holds; `booking_agent` hard-blocks unless `approvalStatus === "approved"`.
- **Stud 5-step front door works** in Flutter (`user_planner_view.dart`) and seeds the graph through `/api/agent/chat` `initialRequirements` (including custom space). It does not classify a budget tier.

---

## 2. The 20 expected agents vs actual code

Status: **Working** = implemented and tested; **Partial** = useful subset exists; **Missing** = no implementation.  
Tier gating: the sheet's per-tier activation (9 / 14 / 19) is **not implemented for any agent** — every row below is currently always registered in the 15-node graph. The repo does not contain the sheet's exact per-tier agent allow-list (there is no 20-agent doc in the repo; the only agent spec is `architecture_specifications/eventology_agent_contracts.md` with 7 **PROPOSED** contracts).

| # | Sheet agent | Actual code / surface | Status | Tests on record | Key gaps |
|---|---|---|---|---|---|
| 1 | Stud Orchestrator / Lead Router | `agents/orchestrator_agent.ts`, `graph/index.ts`, `api/agent_routes.ts` (chat/stream/approve), 5-step planner seed | **Working** | `orchestrator_invalidation` (6), `p0_orchestration_fixes` (8), `wave1_agent_fixes` (13), `agents_upgrades` (4), new audit test | No tier router/activation (9/14/19); sequential hub except 3-specialist `Send[]`; no shared group chat |
| 2 | Budget & 80/20 Margin Guardian | `agents/budget_agent.ts` + pricing tools; `settlement_service.ts` (explicit `platformFeeBps`); `public_routes.ts` pre-plan split | **Partial** | `wave1_agent_fixes` budget tests, `agent_quality_upgrade` budget tests, `venue/vendor/service_optimization_test.ts` | No 80% vendor pool / 20% Eventalogy margin split or guard; no default fee policy; no ₹50L margin worked example |
| 3 | Vendor, Package & Venue Matcher | `agents/venue_agent.ts`, `vendor_agent.ts`, `service_agent.ts`; `package_catalog.ts`; `tools/*`; BYOV custom-space path | **Working (partial)** | `agent_quality_upgrade` (venue/vendor/service sections), `wave2_agent_p1_fixes`, `p0_orchestration_fixes`, `agents_upgrades` customSpace, new audit test | Only 7 packages; BYOV limited to dimensions/photos (no venue verification/address); `preferredVendorId` ignored; no 24h verify / deny-and-swap |
| 4 | Showrunner / ROS Agent | `agents/logistics_agent.ts`; `services/logistics/*` (CPM, ROS, dock/elevator, curfew, live ops); `services/ops/stage_cue_engine.ts`; app operations screens | **Working** | `logistics_scheduling` (22), `stage_cue_engine` (3), `curfew_compression` (8), `live_operations_service` (8), `live_operations_stream` (5), `live_operations_no_demo` (3), `call_sheet_export` (5) | Folded into logistics node; runs only after budget + engineering; no standalone showrunner agent |
| 5 | Host & Vendor Coordinator | `agents/communication_agent.ts`; `vendor_rfq_service.ts`; `quotation_service.ts`; `procurement_notification_service.ts`; `whatsapp_agent_bridge.ts`, `instagram_agent_bridge.ts`, `channel_conversation_service.ts`; `notification_delivery_service.ts` | **Partial** | `agent_quality_upgrade` communication, `whatsapp` (16), `omnichannel_identity` (15), `vendor_rfq_dispatch` (41), `quotation_workflow` (16), `notification_delivery` (3) | No host/artist coordinator; email/push optional (need keys); coordination is RFQ + notifications, not a shared group chat |
| 6 | Contract & Escrow Agent (30/50/20) | `services/payment_models.ts`, `api/payment_routes.ts`, `services/razorpay_service.ts`, `quotation_service.ts`, `settlement_service.ts`, `agents/booking_agent.ts` | **Partial** | `booking_payment_checkout` (22), `payment_escrow` (20), `quotation_workflow` (16), `settlement_live_payout` (2), `vendor_settlement` (44), `razorpay` (2), `payment_provider_live` (5), new audit test | No real escrow/nodal (internal ledger, `payout_not_configured` by default); no contract/e-sign generation; tranche timing not enforced against event date |
| 7 | Invoicing, Work Orders & PO Agent | No invoice/PO/work-order code. Adjacent: `vendor_rfq_service.ts` (RFQ packages, accept → milestone id), `fulfillment_service.ts`, `reverse_auction_service.ts`, artifact PDFs | **Missing** | RFQ/quote/fulfillment tests exist; zero invoice/PO tests | No invoice (GST), purchase order, or work-order entities/routes/PDFs |
| 8 | Legal, Permits & Compliance Agent | Partial scaffolding only: `physics/life_safety_service.ts` disclaimers/jurisdiction notes, `engineering_reviewer_service.ts`, venue provenance, vendor KYC fields | **Missing** | `engineering_reviewer_auth` (26), `life_safety_egress` (19), `security_rules` (2) | No permit checklist/workflow, no contract/legal review, no compliance agent |
| 9 | Documentation & Archive Agent | LangGraph `artifacts` reducer, `api/artifact_routes.ts`, `services/storage/artifact_storage_service.ts`, `pdf/pdf_generator_service.ts`, `design/design_exporters.ts` (PDF/SVG/DXF/GLB/DrawIO), `document_ingestion_service.ts`, `run_of_show_export_service.ts` | **Partial / Working** | `artifact_flow` (20), `production_artifact` (13), `production_pdf_artifacts` (12), `design_drawings` (7), `drawio_xml_serializer` (8), `spatial_cad_export` (18), `call_sheet_export` (5) | Artifact generation/storage works; no retention/archive policy or dedicated archive agent |
| 10 | Creative, Branding & Management Agent | `event_intake_agent.ts`, `event_planning_agent.ts`, `visual/image_generation_service.ts` + concept-visual tool, `design_ai_plan_service.ts`, `design_ai_review_service.ts`, palettes, `event_curator_oversight_service.ts` | **Partial** | `visual_concept_generation` (5), `design_ai_plan` (4), `event_curator_oversight` (15), `design_preview_share` (6), `design_routes` (21) | No branding/marketing asset output; creative work split across planning, visual and design AI |
| 11 | 2D Layout Engineer | `services/spatial/*` (layout generator, constraint solver, SVG/DXF/DrawIO serializers, egress engine), `design/design_planner.ts`, `design_renderer.ts`, `design_agent_tools.ts`, `agents/space_planner_agent.ts` | **Working** | `spatial_cad_export` (18), `spatial_constraint_solver` (4), `spatial_egress_engine` (5), `drawio_xml_serializer` (8), `design_planner` (31), `design_drawings` (7), `design_custom_outline` (5), `room_estimate` (5), `space_planner_chat_tools` (5) | Preliminary plans only (explicit disclaimers); no separate agent node except space_planner |
| 12 | 3D Visual & Stage Preview Agent | `spatial/spatial_3d_generator.ts` (Box3D/Line3D scene), `design_renderer.ts` (`buildDesignScene3d`, `renderDesignSvg3d`), `design_exporters.ts` (`renderDesignGlb` binary glTF), Flutter `design_3d_viewer.dart` + design studio | **Working (partial)** | `spatial_3d_elevation` (5), `design_drawings` (7), `design_routes` GLB export test | Deterministic schematic/isometric 3D + GLB, not photoreal; no live stage/rigging simulation |
| 13 | 3D Blender & Spatial Engineering Agent | None. No Blender/DCC integration in repo. Closest: GLB export (`design_exporters.ts`) + spatial/physics services | **Missing** | None | No Blender pipeline, no 3D engineering/DCC automation |
| 14 | Production & Rigging Engineer | `physics/rigging_service.ts`, `structural_staging_service.ts`, `wind_load_ballast_service.ts`, `production_network_service.ts`, `electrical_service.ts`, `agents/engineering_verification_agent.ts` (electrical + static rigging + bridle), `engineering_hold_service.ts` | **Working (partial)** | `physics` (25), `physics_bridle_voltage_drop` (11), `specialist_engineering_mechanics` (7), `wind_load_ballast` (2), `engineering_safety_hold` (9), `engineering_verification_agent` (9), `engineering_verification_bridle_voltage_integration` (4) | Preliminary deterministic screening only; no PE stamp/live structural sign-off; no rigging vendor work order |
| 15 | Audio Engineer | `physics/acoustic_service.ts`, `acoustic_raytracing_service.ts`, `rf_coordination_service.ts`, `production_network_service.ts`, audio checks in `engineering_verification_agent.ts` | **Working (partial)** | `acoustic_raytracing` (4), `specialist_engineering_services` (10), `physics` (25), `engineering_verification_agent` (9) | Preliminary only; no acoustic simulation beyond deterministic formulas; no separate audio node |
| 16 | Lighting Engineer | `physics/dmx_patch_service.ts`, `electrical_service.ts`, lighting/power checks in `engineering_verification_agent.ts`, lighting cues in `stage_cue_engine.ts` / live operations | **Partial** | `physics` (25), `specialist_engineering_services` (10), `stage_cue_engine` (3), `live_operations_service` (8) | No lux/illuminance/beam design or lighting plot tool (grep found no lux calc) |
| 17 | Venue & Weather Intelligence Agent | `venue_technical_service.ts` (provenance, rigging prohibition, dimensions), `document_ingestion_service.ts`, `spatial/blueprint_vision_service.ts`, pilot venue fixtures; wind load / open-sky warnings | **Partial** | `venue_technical_ingestion` (10), `pilot_venue_profiles` (14), `blueprint_vision_service` (4), `wind_load_ballast` (2) | Venue intelligence works; **weather intelligence missing** (no forecast/weather API/alert) |
| 18 | Hospitality, Guest & Artist Manager | Only seed categories (hospitality/staffing/entertainment) + `event_curator_oversight_service.ts` catering-vs-guest check | **Missing** | `event_curator_oversight` catering tests only | No guest list/RSVP, hospitality/staffing ops, artist rider/advance or travel management |
| 19 | On-Ground QA & SOP Compliance Agent | `logistics/live_operations_service.ts` + routes/SSE stream (cues, crew stations, emergency hold), `stage_cue_engine.ts`, `curfew_compression_engine.ts`, engineering holds, `event_curator_oversight_service.ts`, `fulfillment_service.ts` evidence/review | **Partial / Working** | `live_operations_service` (8), `live_operations_stream` (5), `live_operations_no_demo` (3), `engineering_safety_hold` (9), `curfew_compression` (8), `event_curator_oversight` (15), `fulfillment_workflow` (15) | No SOP checklist / on-ground inspection forms; QA tied to live ROS + engineering holds |
| 20 | Post-Event Analytics & Feedback Agent | `post_event_analytics_service.ts` (variance/reliability), `logistics/post_event_closeout_service.ts` (reconciliation + PKU), `analytics_service.ts`, `fulfillment_service.ts` completion review, `training/*` (evaluation/improvement) | **Partial / Working** | `post_event_closeout` (5), `analytics_service` (2), `procurement_omnichannel_analytics` (4), `training_and_self_improvement` (7), `fulfillment_workflow` (15) | No customer feedback/review capture loop; no automatic vendor rating writeback or replanning trigger; closeout is API-triggered |

---

## 3. Workflow & feature verification

| Requirement | Result | Where / evidence | Gaps |
|---|---|---|---|
| Budget tier classification & 9/14/19 agent activation | **Missing** | No threshold code (`₹2L`/`₹5L`, 200000/500000) or agent allow-list; all 15 nodes always compiled. `public_routes.ts` `recommendedTier` (₹1L/₹2L) is unrelated marketing copy | Add tier policy + graph activation + boundary tests |
| 80/20 margin guardian (80% vendor pool / 20% Eventalogy) | **Missing** | `80_20` is a customer payment model (`payment_models.ts`); `settlement_service.ts` requires explicit admin `platformFeeBps`; no vendor-pool split | Implement margin calc + guard + default policy |
| 30/50/20 escrow payment logic | **Partial** | `payment_models.ts` (default `30_50_20`: `booking_30` 0.3, `production_50` 0.5, `final_20` 0.2); `payment_routes.ts` server-derived amounts; `razorpay_service.ts` partial→paid; tests pass. No real escrow: `settlement_service.ts` `payout_not_configured`; `payment_provider_service.ts` needs RazorpayX env | No tranche due-date enforcement (50% before event-day load-in), no contract/e-sign, no nodal/escrow account; "escrow" copy in `public_routes.ts` is misleading |
| 24h vendor verification + deny-and-swap | **Missing** | Manual `POST /api/admin/vendors/:id/verify` (`admin_routes.ts`); signup sets `verified: false`; RFQ match only filters `verified === false` (`vendor_rfq_service.ts`). App sends `preferredVendorId` (`vendor_detail_screen.dart`), backend ignores it | Add verification request with 24h SLA, admin queue/escalation, deny/expire → auto swap to backup vendor, audit trail, preferred-vendor support |
| Package / venue / vendor matcher with BYOV | **Partial / Working** | `venue_agent` / `vendor_agent` / `service_agent` + pricing tools; `package_catalog.ts` + package checkout; BYOV custom space in `user_planner_view.dart` → `agent_routes.ts` `normalizeInitialRequirements` → `venue_agent` (`custom-client-space`, ₹0) → `budget_agent` → engineering; tests `agents_upgrades`, `wave2`, `p0` | Package catalog small (7 packages); BYOV has no venue verification/address; no preferred vendor enforcement; no BYOV-specific photos processing beyond design venue photos |
| Parallel `Send[]` orchestration | **Working (limited)** | `graph/index.ts` `orchestratorRoute`: `specialist_search` → `Send(agent, state)` for venue/vendor/service, filters `completedTasks`, returns `availability_agent` when done. Verified in new `stud_20_agent_audit.test.ts` (graph nodes + edges + Send source) | Fan-out only for 3 specialists; rest is hub-and-spoke sequential |
| Shared group chat | **Missing** | Single-user thread `conversationId`/`conversationHistory` (`graph/state.ts`); `/api/agent/chat`; WhatsApp/Instagram DM bridges each map to per-user conversation. Design share/comments (`design_collaboration_service.ts`) are plan-specific | No event-scoped multi-participant chat or agent group thread |
| Human approval gate | **Working** | `approval_agent.ts` real LangGraph `interrupt()`; customer approval queues `PlanApprovalService`; admin approval (`admin_routes`/`plan_approval_routes`) dispatches enquiries/notifications; `technical_review_agent.ts` interrupt; `booking_agent.ts` hard gate; tests: `plan_approval_gate` (6), `engineering_safety_hold` (9), `event_curator_oversight` (15), new audit test | Customer chat approval + separate admin approval exists (intentional single admin gate); no per-vendor contract acceptance signature |
| Stud front door + 5-step planning | **Working (no tier)** | `eventology_app/lib/features/user/planner/user_planner_view.dart` (5 steps + custom space + custom event type/services); payload `initialRequirements` handled by `agent_routes.ts` `normalizeInitialRequirements`; Flutter tests 2 in `five_step_planner_test.dart` | No tier classification/spawn of tier-specific agents from planner |

### 30/50/20 worked example on ₹50,00,000 (verified by new test)

| Tranche | Key | Share | Amount |
|---|---|---:|---:|
| Advance at booking | `booking_30` | 30% | ₹15,00,000 |
| Pre-production (before event) | `production_50` | 50% | ₹25,00,000 |
| Post-event completion | `final_20` | 20% | ₹10,00,000 |
| **Total** | | **100%** | **₹50,00,000** |

Code computes these server-side via `getTranchesForModel("30_50_20")` + `computeTrancheAmountInPaise(500_000_000 paise, ratio)`; `resolveBookingPaymentSelection` walks unpaid tranches in order. The 50% payment is labelled "Production" and is not date-gated to event-day pre-production, and funds are held only in the internal milestone ledger (not a regulated escrow/nodal account).

---

## 4. Tests run (31 Dec 2026)

| Command | Result |
|---|---|
| `cd eventology_backend && npx tsc --noEmit` | Clean (exit 0) |
| Targeted backend jest (8 suites: `orchestrator_invalidation`, `p0_orchestration_fixes`, `plan_approval_gate`, `booking_payment_checkout`, `payment_escrow`, `vendor_rfq_dispatch`, `quotation_workflow`, `settlement_live_payout`) | **121 / 121 passed**, 8/8 suites (~77 s) |
| New audit test: `npx jest --runInBand src/tests/stud_20_agent_audit.test.ts` | **5 / 5 passed** |
| Full backend `npx jest --runInBand` | See section 4.1 below |
| Flutter: `flutter test test/features/user/five_step_planner_test.dart test/features/user/booking_checkout_test.dart test/services/plan_approval_api_service_test.dart test/features/user/design_collaboration_test.dart` | **22 / 22 passed** (~6 s) |

### 4.1 Full backend suite

Command: `npx jest --runInBand --testPathIgnorePatterns "firebase_emulator_e2e|availability_reconciliation_emulator"` (the two emulator suites were excluded because no local Firebase emulators are running on 127.0.0.1:8080/9099).

- **84 suites run: 78 passed, 6 failed. 827 tests run: 816 passed, 11 failed.** (~157 s)
- Failing suites (all pre-existing at base 7779085; no product code was changed by this audit):
  1. `agent_quality_upgrade.test.ts` — 2 budget validation tests fail: `budgetAgentNode` now silently filters unknown vendors / bad line items instead of returning `failedTasks: ["budget_agent"]`.
  2. `wave1_agent_fixes.test.ts` — 2 budget honesty tests fail for the same reason (ghost vendor / negative cost are filtered, not rejected).
  3. `agents_upgrades.test.ts` — 1 failure: forced tool_choice failure gating for `venueAgentNode` (custom-space path passes; this assertion expects `failedTasks`, gets `undefined`).
  4. `wave2_agent_p1_fixes.test.ts` — 2 failures: availability marks `v2` available despite mock; `search_venues` returns an object instead of an array in this test.
  5. `call_sheet_export.test.ts` — 3 of 5 tests fail because the route's `isAuthorizedForEvent` hits real Firestore without credentials mocking in this worktree (no `.env`), plus `afterAll` hook timeout; the 2 pure CSV/PDF service tests pass.
  6. `integration.test.ts` — 1 failure: live-LLM intake test ("if API key is present") fails without provider/credentials in this environment.

The earlier core-suite run (8 files, 121 tests) and the new audit test (5 tests) all passed; the failures above are in agent-hardening/route/LLM integration tests and should be cleaned up separately (see P2 fix list).

### Added verification test

`eventology_backend/src/tests/stud_20_agent_audit.test.ts` (5 tests) locks in the audit facts that are currently true:
- compiled graph has exactly the 15 expected nodes (sentinels excluded) and the three specialists are wired both ways with the orchestrator, with `Send[]` fan-out present in `graph/index.ts`;
- `30_50_20` is the default model and splits ₹50L into ₹15L / ₹25L / ₹10L;
- tranche selection progresses `booking_30` → `production_50` → `final_20`;
- `booking_agent` blocks without `approvalStatus === "approved"`.

No production code was changed. No Firestore data was read or written; no deploys.

---

## 5. Prioritized fix list

### P0 — core 20-agent gaps
1. **Tier policy + agent activation (sheet 9/14/19).** Add a single tier classifier (₹2L / ₹5L boundaries) and a per-tier agent allow-list; compile/filter graph nodes by tier and store the tier in graph state; tests at boundaries (₹1,99,999 / ₹2,00,000 / ₹5,00,000). Files: new `eventology_backend/src/services/stud_tier_policy.ts`, `graph/index.ts`, `graph/state.ts`.
2. **80/20 Margin Guardian.** Add vendor-pool vs Eventalogy margin computation (default 80/20, configurable), persist it on budget breakdown and settlement, enforce margin floor/cap before approval; replace required manual `platformFeeBps` with a stored policy (20% = 2000 bps). Files: `budget_agent.ts`, `settlement_service.ts`, `settlement_routes.ts`, `payment_models.ts` (separate concept from `80_20` payment model).
3. **Vendor verification request (24h) + deny-and-swap.** Add verification-request entity with 24h expiry and audit log; endpoints for request/status/approve/deny; on deny/expiry auto-select next best backup vendor (reuse `VendorRfqService.matchVendorsToPackage` top-3), re-dispatch RFQ and notify; consume `preferredVendorId` in matcher/planner. Files: `vendor_rfq_service.ts`, new verification service, `api/vendor_rfq_routes.ts`, `admin_routes.ts`, `agent_routes.ts`.

### P1 — close spec/behavior gaps
4. **Escrow/contract hardening.** Make 30/50/20 tranches date-aware (30% at booking, 50% due before load-in/event-day pre-production, 20% after fulfillment completion approval), block fulfillment transitions until required tranche paid, add quotation/contract acceptance PDF and clarity that payouts are ledger-only until RazorpayX/nodal is configured.
5. **Invoicing / Work Orders / PO agent.** Add numbered GST invoice, purchase order and work order generation from accepted RFQs/allocations (PDF + routes), tied to settlement ledger.
6. **Shared event group chat.** Event-scoped thread (customer + Stud + assigned vendors/crew/admin roles) persisted per event; reuse existing design-share comment mechanics for design plans; keep WhatsApp/Instagram bridges as channel adapters.
7. **Weather intelligence + Lighting Engineer depth.** Add weather forecast/alert service for outdoor/open-sky events (wind/rain/heat) and a deterministic lighting design (lux/beam/fixture counts) service; keep engineering review holds for unsafe results.
8. **Hospitality, Guest & Artist Manager.** Guest list/RSVP, room/travel/hospitality checklist, artist riders/advance and schedule; tie to budget lines and logistics.
9. **Legal/Permits & Feedback loop.** Permit/compliance checklist service (fire NOC, temporary structure, electrical, noise curfew) with document tracking; post-event feedback capture that writes vendor ratings back to vendor profiles and feeds `ImprovementAnalyzerService`.

### P2 — cleanup / docs
10. Fix stale graph comment ("Register all 14 nodes" → 15), add the 20-agent tier sheet to `docs/`/`architecture_specifications/`, expand `architecture.test.ts` beyond trivial checks, remove misleading "escrowSchedule" wording until real escrow exists, and seed curated platform packages beyond the current 7.
11. Repair the 6 pre-existing failing test suites listed in section 4.1 (budget validation expectations vs filtering behavior, wave2 availability/tool tests, call-sheet route Firestore mocking and `afterAll` cleanup, live-LLM integration guard).

---

## 6. Follow-up implementation — P0/P1 first pass (31 Dec 2026)

Sections 1–5 above are the baseline audit. This section lists what was implemented in this follow-up, across the backend only (no production Firestore writes, no deploy). All 13 targeted Jest suites pass (124 tests) and `tsc --noEmit` + `npm run build` are clean.

### 6.1 Budget tier classification & agent activation

| Item | Status |
|---|---|
| Tier thresholds & rosters (Tier 1 < ₹2L = 9, Tier 2 ₹2L–<₹5L = 14, Tier 3 ≥ ₹5L = 19 of 20 agents) | **Implemented** in `eventology_backend/src/services/stud_tier_policy.ts` |
| Classify from budget string / numeric budget / quote total (INR or paise) | **Implemented** (`classifyBudgetTier`, `classifyTierFromRequirements`) with boundary tests at ₹1,99,999 / ₹2,00,000 / ₹4,99,999 / ₹5,00,000 |
| Record in graph/workflow state | **Implemented**: `GraphState.budgetTier`, `GraphState.activeAgents` (`graph/state.ts`); `orchestrator_agent` re-classifies on every pass; `prepareChatExecution` seeds tier on new conversations |
| Expose in API / planner response | **Implemented**: `/api/agent/chat`, `/api/agent/chat/stream`, `/api/agent/status`, `/api/agent/approve` via `extractPublicState` (`budgetTier`, `tierLabel`, `activeAgents`, `activeAgentCount`); `GET /api/agent/tier-policy`; `POST /api/agent/tier-preview`; `POST /api/public/pre-plan`; MCP `plan_event` result |
| Explicit roster assumption | Tier 1 = orchestrator, budget/margin, matcher, showrunner, host/vendor coordinator, contract/escrow, documentation, venue/weather, on-ground QA. Tier 2 adds creative, 2D layout, production/rigging, audio, lighting. Tier 3 adds invoicing/PO, legal/permits, 3D preview, hospitality/guest/artist, post-event analytics. **#13 3D Blender & Spatial Engineering is the one agent outside Tier 3** (19/20). Close this list with the approved sheet if it differs. |
| Remaining | Graph still compiles all 15 LangGraph nodes regardless of tier; tier roster is recorded/exposed and drives policy metadata but does not yet skip/conditionally spawn optional nodes or restrict downstream capabilities per tier. Frontend 5-step planner does not yet display the tier. |

### 6.2 80/20 Margin Guardian

| Item | Status |
|---|---|
| Default 20% Eventalogy margin / 80% vendor pool (2000 / 8000 bps) with explicit override | **Implemented** in `eventology_backend/src/services/margin_guardian_service.ts` (`resolvePolicy`, `computeMargin`, `getPolicyMetadata`); rejects non-integer/out-of-range bps |
| Settlement integration | **Implemented**: `settlement_service.proposeSettlement` defaults omitted `platformFeeBps` to 2000 bps (no longer errors), accepts explicit overrides, stores `marginGuard` + `calculationInputs.vendorPoolBps/vendorPoolPaise/marginGuardDefaultApplied/marginGuardOverrideUsed`; `settlement_routes.ts` no longer rejects missing `platformFeeBps`; added `GET /api/settlements/margin-policy` |
| Quote integration | **Implemented**: `quotation_service.submitQuotation` computes and stores `marginGuard` on each quotation from `totalAmountPaise` (default 20% margin / 80% vendor pool; optional `platformFeeBps` override via `POST /api/quotations`) |
| Verified example | ₹50L gross → ₹10L Eventalogy margin + ₹40L vendor pool; ₹2,00,000 gross settlement → ₹40,000 margin / ₹1,60,000 vendor pool |
| Remaining | Margin is defaulted, stored and visible but does not hard-block an override (only validates 0–100%); other pricing paths (package checkout/RFQ accept/budget BOM) do not yet carry the marginGuard breakdown; existing settlement tests using explicit bps still pass unchanged. |

### 6.3 Vendor 24-hour verification + deny-and-swap + preferred vendor

| Item | Status |
|---|---|
| 24h verification request model & service | **Implemented** in `eventology_backend/src/services/vendor_verification_service.ts` (`vendor_verification_requests` collection + memory fallback): `createVerificationRequest` (24h TTL, idempotent while pending), `getRequest`, `listPendingRequests`, `expireOverdueRequests`, `verifyRequest`, `denyRequest`, `findBackupRecommendations`, `addPreferredVendor`, `listPreferredVendors` (`user_preferred_vendors` collection) |
| Expiry & status | **Implemented**: statuses `pending | verified | denied | expired`; expiry is enforced lazily on `getRequest`/`listPendingRequests` and in bulk via `expireOverdueRequests`; engine marks `decidedBy: "system_auto_expiry"` and triggers backup recommendations |
| Deny-and-swap | **Implemented**: `denyRequest` requires pending status, records reason/decision, queries active vendors by category (rating-sorted, excludes denied vendor, top 5) or accepts explicit `backupCandidates`, sets `swapTriggered: true` and `backupRecommendations` on the request. Expiry also produces backups. Automatic RFQ re-dispatch to the backup vendor is not yet done (recommendations are returned for coordinator/UI action). |
| Verify side effect | **Implemented**: `verifyRequest` marks the request verified and best-effort updates the vendor doc (`verified: true`, `status: "active"`, `payoutStatus: "verified"`). Existing `POST /api/admin/vendors/:id/verify` remains for role claims/audit. |
| Preferred vendor add | **Implemented**: app's existing `preferredVendorId` / `preferredVendorName` flow now preserved in `EventRequirements` (`normalizeInitialRequirements`) and honoured by `vendor_agent` (preferred vendor always included at score 10, inactive vendors skipped); new `POST/GET /api/rfq/preferred-vendors` creates/reads preference + 24h verification request |
| Routes (`api/vendor_rfq_routes.ts`, mounted `/api/rfq`) | `POST /verifications/request`, `GET /verifications/pending`, `GET /verifications/:requestId`, `POST /verifications/:requestId/verify`, `POST /verifications/:requestId/deny`, `POST /verifications/expire`, `POST /preferred-vendors`, `GET /preferred-vendors` |
| Remaining | No background cron/timer — expiry runs when requests are read/listed or when coordinator calls `/expire`; no automatic RFQ swap dispatch/notification to backup vendors yet; no vendor-facing verification request inbox UI; Firestore composite indexes/rules for the two new collections (routes are backend-only via Admin SDK, default-deny still applies). |

### 6.4 Shared event group chat / coordinator

| Item | Status |
|---|---|
| Data model & service | **Implemented** in `eventology_backend/src/services/event_group_chat_service.ts`: `event_group_chats` (one room per event; default participants host + Eventalogy coordinator + Stud) and `event_group_chat_messages` (sender roles `host | vendor | coordinator | stud | system`). Methods: `getOrCreateRoom`, `getRoom`, `addParticipant`, `postMessage`, `postInternalMessage`, `postStudMessage`, `postCoordinatorMessage`, `listMessages` |
| Routes (`api/group_chat_routes.ts`, mounted `/api/group-chat`, Firebase auth) | `GET /:eventId` (open/create room), `POST /:eventId/participants`, `GET /:eventId/messages`, `POST /:eventId/messages`, `POST /:eventId/stud-messages` (admin/coordinator) |
| Access control | Host/admin create room; only host/admin add participants; participants (matched by userId or vendorId) post/read; outsiders 403; message text 1–4000 chars validated |
| Integration hook | `PlanApprovalService.approveAndDispatch` best-effort posts a Stud message to the event room once a plan is approved and inquiries are dispatched; failures never block dispatch |
| Remaining | No WebSocket/SSE live streaming for the room (HTTP polling only); no Flutter/Web UI yet; no automatic Stud LLM replies inside the room (messages are appended via hook or admin/coordinator endpoint); vendor user→vendorId participant resolution relies on token `vendorId` claim or explicit userId in request. |

### 6.5 Follow-up tests & verification

| Command | Result |
|---|---|
| `cd eventology_backend && npx tsc --noEmit` | Clean |
| `cd eventology_backend && npm run build` | Clean (`tsc` emit to ignored `dist/`) |
| New tests (29 tests total): `stud_tier_policy.test.ts` (10), `margin_guardian.test.ts` (4), `vendor_verification.test.ts` (7), `vendor_preferred_match.test.ts` (2), `event_group_chat.test.ts` (6) | **29 / 29 passed** (included in run below) |
| Targeted follow-up run (13 suites): new 5 suites + `vendor_settlement`, `quotation_workflow`, `settlement_live_payout`, `plan_approval_gate`, `p0_orchestration_fixes`, `orchestrator_invalidation`, `stud_20_agent_audit`, `mcp_server` | **124 / 124 passed**, 13/13 suites (~20 s) |
| `mcp_server.test.ts` re-run (after MCP `plan_event` tier fields) | **8 / 8 passed** |
| Pre-existing failures checked (not caused by this pass) | `agent_quality_upgrade` (2 budget tests), `wave1_agent_fixes` (2 budget tests), `agents_upgrades` (1 forced-tool-choice test) still fail as documented in section 4.1; `wave2_agent_p1_fixes`, `call_sheet_export`, `integration` likewise untouched |

### 6.6 Remaining gaps after this pass (prioritized)

1. Enforce tier gating in graph routing / node spawning (currently roster recorded & exposed; all 15 nodes still available) and confirm the exact Tier 1/2/3 allow-list with the sheet owner.
2. Extend marginGuard breakdown into package checkout, RFQ acceptance, budget BOM and vendor settlement summaries; decide whether overrides require an admin approval flag rather than simple validation.
3. Automate verification expiry (scheduled job) and RFQ re-dispatch/notification to backup vendors on deny/expire; add vendor verification inbox UI and Firestore indexes for new queries.
4. Add realtime transport (SSE/WebSocket) and frontend UI for event group chat; optionally let Stud generate replies in the room from agent state.
5. Original audit P1/P2 items not touched here: date-enforced 30/50/20 escrow/contract hardening, invoicing/PO/work orders, legal/permits, 3D Blender, weather intelligence, lighting design depth, hospitality/guest/artist manager, post-event feedback writeback, plus the 6 pre-existing failing test suites.
