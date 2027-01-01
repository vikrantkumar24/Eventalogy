# Architect / Space Planner Playbook

> Owner: Architect / Space Planner agent. Last reviewed: 1 Jan 2027.
> Related skills: `archlang`, `verification-before-completion`, `systematic-debugging`.
> Read first: `AGENT_ROSTER.md` (agent 1), `../../automation/README.md`, `../STUD_20_AGENT_AUDIT_2026-12-31.md` sections on 2D layout/3D.

## Scope

- Turn an event brief and room/open-ground geometry into a deterministic layout with objects, BOM, egress checks, assumptions and warnings.
- Validate plans against the code profiles and research standards used by the benchmark harness.
- Produce exports: SVG, DXF, Draw.io XML, PDF, GLB/isometric 3D; optionally author/check floor plans as code with the `archlang` skill.
- Out of scope: legal/fire certification, PE structural sign-off, photoreal renders, Blender/DCC pipeline, real-time rigging simulation. Mark outputs `PRELIMINARY_UNAPPROVED`.

## Key files and endpoints

**Backend**
- `eventology_backend/src/agents/space_planner_agent.ts`
- `eventology_backend/src/services/design/design_planner.ts`, `design_types.ts`, `equipment_catalog.ts`, `design_layout_packing.ts`, `design_room_geometry.ts`, `design_renderer.ts`, `design_exporters.ts`, `design_ai_plan_service.ts`, `design_ai_review_service.ts`, `design_evaluation_service.ts`, `equipment_spec_reader.ts`
- `eventology_backend/src/services/spatial/`: `spatial_layout_generator.ts`, `spatial_constraint_solver.ts`, `spatial_egress_engine.ts`, `spatial_3d_generator.ts`, `spatial_svg_serializer.ts`, `spatial_dxf_serializer.ts`, `drawio_xml_serializer.ts`, `blueprint_vision_service.ts`, `venue_technical_service.ts`
- `eventology_backend/src/services/design/plan_quality_advisor_service.ts`: deterministic plan quality advisor (score/grade, capacity/egress/validation/composition/budget/tier checks, actionable suggestions, alternatives; pure analysis <100 ms).
- `eventology_backend/src/api/design_routes.ts`: `POST /api/design/generate` (201), `POST /api/design/preview`, `POST /api/design/room-estimate`, `GET /api/design/evaluate`, `GET /api/design/feedback-summary`, `POST /api/design/:id/revision`, `POST /api/design/:id/advisor` (owner/admin, optional `{ eventValue, budget, guestCount }`), `POST /api/design/advisor` (saved `designId` required), `GET /api/design/:id/export`, `POST /api/design/:id/share`, `GET /api/design/shared/:token` (invalid token -> 404), `POST /api/design/components/generate`.

**Flutter**
- `eventology_app/lib/models/spatial_floorplan_model.dart` and `eventology_app/test/models/spatial_floorplan_model_test.dart`
- `eventology_app/lib/features/user/events/widgets/interactive_technical_floorplan_viewer.dart`
- Studio/planner tests: `eventology_app/test/features/user/design_studio_test.dart`, `design_collaboration_test.dart`, `five_step_planner_test.dart`; all screens switch at width `>= 960` (`flutter-build-responsive-layout` skill).

**Automation / benchmark**
- `automation/benchmarks/architect-benchmarks.json`: 14 presets (`WR-200-HALL`, `WR-240-HANGAR`, `WR-400-HANGAR`, `WR-200-LAWN-TENT`, `SAN-250`, `MEH-120`, `CORP-THEATRE-300`, `CORP-CLASS-120`, `EXPO-1200`, `BDAY-60`, `CONCERT-1000-IN`, `FEST-5000`, `CAMPUS-1500`, `JOBFAIR-1000`).
- `automation/lib/standards.mjs` (code profiles: `IBC-2021`, `IN-NBC-2016`, `UK-ADB`; occupant load, exit stats, geometry, area stats) and `automation/lib/plan-scoring.mjs` (weights/faults).
- `automation/run-architect-benchmark.mjs`; `automation/tests/scoring.test.mjs` (17 tests); fixtures `automation/fixtures/plans/wr-200-pass.json` (must score 100), `wr-200-fail.json` (must fail), `live-<ID>.json` (sanitised captures).

**Scoring weights (0-100):** area & capacity 20; required objects & densities 25; BOM/count consistency 15; validation & egress 20 (incl. independent geometry check); text completeness 10; tier/3D gating 10. Pass gate = 0 error faults. Grades: A >= 90, B >= 75, C >= 60, D >= 45, F < 45.

## Operating checklist

- [ ] Restate brief: event type, guest count, layout mode, room length/width/ceiling height, exits (wall, position, clear width), indoor/open-ground, event value.
- [ ] Choose the code profile explicitly (`IBC-2021`, `IN-NBC-2016`, `UK-ADB`); do not mix thresholds without stating which profile applies.
- [ ] Check occupant load both ways (guest count and area factor) and capacity against target; check m2/guest vs minimum/recommended.
- [ ] Check exits: minimum count, total clear width, per-exit minimum, leave-one-out >= 50%, 1.0 m clearance zone inside room, no object blocking exit or aisle.
- [ ] Check required objects per preset (stage size/height, tables, seats, dance floor area, buffet/bar length, generator, toilets, tents, booths, FOH, LED wall, food stalls) and density/line-length rules.
- [ ] Check BOM consistency: every billable object has BOM quantity, linked chairs cover table seats, `seatedCapacity` matches object seats, line totals = qty x price, units/origin/room area match text fields.
- [ ] Check text completeness: title, schema/units/origin, safety disclaimer, assumptions, warnings, review flag (`PRELIMINARY_UNAPPROVED`), exit/aisle metadata, audit fields, labels.
- [ ] Check tier/3D gating against `/api/payments/planning-fee?eventValue=...` expectations in the benchmark preset (e.g. `WR-200-HALL` expects eventValue 250000 -> `tier_2`, 9999, `optional`).
- [ ] Use `archlang` only as an independent floor-plan authoring/checking aid (`.arch` -> SVG/DXF/PDF/PNG; `validate --strict`, `describe`). Do not replace repo solver outputs with hand-drawn plans.
- [ ] Run the gates below; for any failure, add a minimal fixture/test before fixing.

## Commands and gates

```powershell
cd automation
npm test                                  # 17 scoring tests; pass fixture 100, fail fixture must fail
npm run benchmark -- --offline            # fixtures only; tier gating skipped and weights normalised to 90
npm run benchmark -- --ids=WR-200-HALL    # subset; live uses demo creds if available
npm run benchmark                         # live set default: WR-200-HALL, CORP-THEATRE-300, EXPO-1200, FEST-5000
```

Backend checks for planner changes:
```powershell
cd eventology_backend
npx tsc --noEmit
npx jest --runInBand src/tests/design_planner.test.ts src/tests/design_routes.test.ts src/tests/spatial_egress_engine.test.ts src/tests/spatial_constraint_solver.test.ts src/tests/spatial_cad_export.test.ts src/tests/design_drawings.test.ts src/tests/design_custom_outline.test.ts src/tests/room_estimate.test.ts src/tests/spatial_3d_elevation.test.ts src/tests/design_architect_rules.test.ts src/tests/life_safety_egress.test.ts
```

Acceptance: 0 error faults on the benchmark; no score regression on the pass fixture; new warnings explained in `LEARNING_LOG.md`; all targeted tests pass; exports open (SVG/DXF/XML/GLB/PDF) and invalid share token -> 404.

## Known pitfalls from our history

- **Research report is not in this worktree.** `automation/README.md` cites `floorplan_research_2026-12-31.md` (31 Dec 2026 research report, sections 1.5, 2.1-2.5, 4, 7.2, 8) as the standards source; the file itself is not committed here. Read `automation/lib/standards.mjs` and the benchmark presets for what the scorer actually enforces.
- **Standards are planning checks, not certification.** `standards.mjs` says "planning checks, not legal certification". Never output PE/fire/structural claims.
- **Offline mode changes the denominator.** `--offline` skips tier gating and normalises weights out of 90; an offline score is not directly comparable to a 100-point live score. Fixtures are labelled `fixture`, never `api`.
- **Live generation writes Firestore docs** for the demo account. Keep the live ID list small for frequent runs or use `EVENTOLOGY_BENCHMARK_OFFLINE=1`.
- **Pass and fail fixtures are guards.** `wr-200-pass.json` must stay 100/100; `wr-200-fail.json` must produce actionable faults. Do not edit fixtures to hide a solver bug; sanitise any new live capture (no identifiers).
- **Independent geometry check.** The scorer re-checks bounds/overlaps/aisle/exit clearance itself; backend validation passing is not enough. Check both validation issues and QA geometry faults.
- **Warnings still count.** Example from the 1 Jan 2027 local report (main checkout): 5 live benchmarks averaged 99.3 with 0 errors and 5 warnings (`EXIT_WIDTH_WARNING` on 1.2 m exits in CORP-THEATRE-300, `AISLE_BELOW_RECOMMENDED` / `OBJECT_BELOW_RECOMMENDED` on EXPO-1200, `AREA_PER_GUEST_BELOW_RECOMMENDED`). Warnings lower score and need rationale/fixes, not dismissal.
- **Tier gating expectation drift.** Benchmark presets expect `eventValue: 250000` -> `tier_2`, fee 9999, `optional`; verify against `payment_routes.ts`/`planning_fee_service.ts` before changing presets (see `payments.md` for stale docs).
- **3D is schematic.** `spatial_3d_generator.ts`/`design_exporters.ts` produce deterministic box/line/isometric/GLB, not photoreal; no Blender pipeline exists.
- **Blueprint vision is preliminary.** `blueprint_vision_service.ts` does not replace measured survey/venue verification; keep provenance (`measured|calculated|assumed|vendor_certified`) and mark assumptions.
- **Plan share tokens vs login gates.** `GET /api/design/shared/:token` is the public preview path (invalid token 404); work-order shares require login. Do not mix them.

## Escalation

- Any egress, occupancy, structural, rigging, electrical or fire-code question -> human technical reviewer; never self-approve.
- New code profile, threshold, benchmark preset or change to scoring weights -> product/architect owner; document source and date.
- A fix that would require changing building-code assumptions or adding external services -> stop and escalate.

## Reference sources

- `../../automation/README.md` (benchmark presets, scoring, commands, env vars)
- `../PLATFORM_V2_API.md` (design/share and planning-fee endpoints)
- `../STUD_20_AGENT_AUDIT_2026-12-31.md` (2D layout, 3D preview, engineering gaps)
- `../../AGENTS.md` (DB and company-browser rules)
- skills.sh sources: `https://skills.sh/chanmeng666/archlang/archlang` (MIT), `https://skills.sh/obra/superpowers/systematic-debugging`, `https://skills.sh/obra/superpowers/verification-before-completion`
- 31 Dec 2026 floor-plan research report (`floorplan_research_2026-12-31.md`; cited in `automation/README.md`, not committed in this worktree)
