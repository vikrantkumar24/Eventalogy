# Client Planner / Studio Playbook

> Owner: Client Planner / Studio agent. Last reviewed: 1 Jan 2027.
> Related skills (existing): `apple-design`, `frontend-design`, `ui-ux-pro-max`, `vercel-react-best-practices`, `web-design-guidelines`; plus new: `flutter-build-responsive-layout`, `archlang`.
> Read first: `AGENT_ROSTER.md` (agent 4), `../STUD_20_AGENT_AUDIT_2026-12-31.md`, `../PLATFORM_V2_API.md`.

## Scope

- Client-facing 5-step planner (including custom space / BYOV), Studio design generation and revisions, 2D floor plan viewer, tier-gated 3D preview, design share/preview, comments/feedback, family party co-planning.
- Flutter app (`eventology_app/`) is the client/partner app; website + Studio web routes live in the separate checkout `D:\Projects\Eventology-Website` and are not edited from this worktree.
- Out of scope: backend agent graph redesign, payment fee policy, real-time WebSocket chat (group chat is HTTP polling only per audit).

## Key files and surfaces

**Flutter**
- `eventology_app/lib/features/user/planner/user_planner_view.dart` (5 steps + custom space + custom event type/services; sends `initialRequirements` to `/api/agent/chat`)
- `eventology_app/lib/features/user/planner/event_planner_screen.dart`
- `eventology_app/lib/features/user/ai/` (`ai_workspace_screen.dart`, `floating_ai_concierge.dart`)
- Design studio: `eventology_app/lib/features/user/design/design_studio_screen.dart`, `design_3d_browser.dart`, `widgets/design_3d_viewer.dart`, `screens/shared_design_plan_screen.dart`; `eventology_app/lib/models/spatial_floorplan_model.dart`; `eventology_app/lib/features/user/events/widgets/interactive_technical_floorplan_viewer.dart`
- Party/co-planning UI + tests; tests: `five_step_planner_test.dart`, `design_studio_test.dart`, `studio_redesign_test.dart`, `design_collaboration_test.dart`, `booking_checkout_test.dart`, `plan_approval_api_service_test.dart`, `spatial_floorplan_model_test.dart`.

**Backend**
- `eventology_backend/src/api/design_routes.ts`: generate, preview, room-estimate, evaluate, feedback-summary, revision, history, plan-details, ai-review, assistant, ai-brief, draft, share/preview-share, comments, feedback, restore, export (`/:id/export`).
- `eventology_backend/src/api/party_routes.ts`, `services/planning_party_service.ts`: `POST /api/party`, `GET /api/party/mine`, `/:id`, `POST /join`, `PATCH /:id/members/:uid`, `POST /:id/lock`, `/:id/finalize`, `/:id/complete`, `GET /:id/design`, `POST /:id/design/revision`.
- `services/design/design_service.ts`, `design_planner.ts`, `design_renderer.ts`, `design_exporters.ts`, `design_collaboration_service.ts`, `design_preview_share_service.ts`, `design_ai_plan_service.ts`, `design_ai_review_service.ts`, `design_components_service.ts`, `design_room_geometry.ts`.
- `eventology_backend/src/agents/space_planner_agent.ts`, `event_planner_agent.ts`, `event_intake_agent.ts`, `orchestrator_agent.ts` (tier classification exposed on chat/status APIs).

**Tests / QA**
- Backend: `design_planner.test.ts`, `design_routes.test.ts`, `design_security_regressions.test.ts`, `design_custom_outline.test.ts`, `design_room_notch.test.ts`, `design_drawings.test.ts`, `design_preview_share.test.ts`, `design_ai_plan.test.ts`, `design_components.test.ts`, `design_architect_rules.test.ts`, `planning_party.test.ts`, `planner_workspace_streaming.test.ts`.
- Browser QA: `studio-login` (login gate, no anonymous canvas), `app-shell-or-login`, `website-home`, `website-partner`, `website-app`; `GET /api/design/shared/<invalid-token>` -> 404.

## Operating checklist

- [ ] Planner: guest/anonymous cannot use Studio; login gate works. 5-step flow works at phone and desktop widths (breakpoint 960).
- [ ] Custom space: dimensions/photos/notes flow through `initialRequirements` to `venue_agent` (`custom-client-space`) -> budget -> engineering; do not drop the payload fields.
- [ ] Design generation returns plan with `PRELIMINARY_UNAPPROVED` safety disclaimer and assumptions; no legal certification claims.
- [ ] Tier gating: `threeDMode` from planning fee (tier_1 `none`, tier_2 `optional`, tier_3 `included`) matches what Studio offers; check `payments.md` for current fee/threshold source of truth.
- [ ] Party room: non-member -> 403 `PARTY_FORBIDDEN`; viewer revise -> 403 `PARTY_ROLE_FORBIDDEN`; locked party -> 409 `PARTY_LOCKED`; join idempotent; owner cannot be removed; finalize/complete idempotency; `complete` marks room read-only.
- [ ] Shares: design preview share token vs work-order share (work-order requires login); invalid/expired tokens 404; rate limiters stay on routes.
- [ ] Export: `/:id/export` returns valid SVG/DXF/DrawIO/PDF/GLB for the design; no unbounded file sizes; no internal identifiers leaked in public preview.
- [ ] UI review: apply design skills for website/Studio web; apply Flutter responsive guidance for app; verify loading/empty/error states, keyboard/safe areas, reduced motion where relevant.
- [ ] Run targeted Flutter + backend tests and browser QA; add regression test for any bug.

## Known pitfalls from our history

- **Planner does not display budget tier yet** (audit section 6.1) and LangGraph still compiles all 15 nodes; tier rosters are policy metadata, not enforced node filtering. Do not claim full 9/14/19 activation.
- **`preferredVendorId` was ignored historically**; now preserved in `EventRequirements` and honoured by `vendor_agent` (preferred score 10, inactive skipped). Don't reintroduce filtering that drops it.
- **3D is schematic.** Deterministic isometric/GLB preview, not photoreal; no Blender pipeline. Tier gate controls access; do not promise photorealism.
- **Anonymous planning is blocked.** Studio must land on login; QA checks `studio-login` and app shell/login.
- **Website checkout is a separate worktree.** Marketing site + Studio host routes live in `D:\Projects\Eventology-Website`; `eventology_web/` here is a legacy skeleton. Do not edit website from this repo.
- **Group/family chat is HTTP polling only**; no WebSocket/SSE live streaming yet; family party API is in-app and auth-required (no public route).
- **Party lock rules:** locked party blocks joins and design revisions; finalize is allowed after lock; complete makes it read-only.
- **Custom space is still partial:** BYOV dimensions/photos/notes and `custom-client-space` path exist, but venue verification/address for BYOV is a known gap.
- **Design routes use multiple rate limiters** (preview, mutation, ai, share, feedback, export); don't remove them to fix tests.
- **Public share preview is token-based**; don't expose raw design ids or owner data in public preview HTML/JSON.
- **Test isolation:** Flutter tests use fakes/mocks; backend design tests mock Firestore; avoid live backend calls in unit tests.

## Escalation

- UX/product decisions (tier UI, new step, 3D entitlement) -> product owner.
- Backend schema/route contract changes -> backend owner + update `PLATFORM_V2_API.md`.
- CSS/website work -> website workstream (separate checkout).
- Security/share privacy concerns -> stop and escalate before shipping.

## Reference sources

- `../STUD_20_AGENT_AUDIT_2026-12-31.md` (working/partial/missing table, tier gap)
- `../PLATFORM_V2_API.md` (design, party, planning-fee, work-order share contracts)
- `../../automation/README.md` (browser QA checks, env vars)
- `../../eventology_app/lib/features/user/planner/user_planner_view.dart`
- skills.sh sources (existing): `anthropics/skills` frontend-design, `nextlevelbuilder/ui-ux-pro-max-skill` ui-ux-pro-max, `vercel-labs/agent-skills` web-design-guidelines + vercel-react-best-practices, `emilkowalski/skills` apple-design; new: `https://skills.sh/flutter/agent-plugins/flutter-build-responsive-layout` (BSD-3-Clause), `https://skills.sh/chanmeng666/archlang/archlang` (MIT)
