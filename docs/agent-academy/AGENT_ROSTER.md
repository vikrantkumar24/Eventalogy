# Eventalogy Agent Roster

> Last reviewed: 1 Jan 2027 (feat/agent-skills-training).
> Scope: department agents that operate on the Eventalogy repo and Platform V2.
> Read with `SELF_TRAINING_PROTOCOL.md`, `AGENT_EVALUATION.md`, and each agent's playbook in this folder.
> Shared skills live in `.agents/skills/`; see `.agents/skills/README.md` for the skill-to-agent map.

## At a glance

| # | Agent | Department | Current status | Playbook |
|---|---|---|---|---|
| 1 | Architect / Space Planner | Spatial design and life safety | Working (partial, benchmarked) | `architect-planner.md` |
| 2 | Event Production & Work Orders | Production operations | Working (V2 API + tests; gaps below) | `production-work-orders.md` |
| 3 | Vendor & Venue Partnerships | Partner onboarding and catalog | Working (manual KYC; DigiLocker deferred) | `vendor-partner.md` |
| 4 | Client Planner / Studio | Client planning and design studio | Working (partial; tier UI gap) | `client-planner-studio.md` |
| 5 | Payments & Planning Fee | Money, fees and instalments | Working (partial; ledger only, no nodal escrow) | `payments.md` |
| 6 | Admin & Operations | Approvals, leads and data hygiene | Working (V2 admin routes; seed not applied in prod) | `admin-operations.md` |
| 7 | QA Breakpoint Tester | Platform QA and regression | Working (automation harness + 6 pre-existing backend failures) | `qa-tester.md` |
| 8 | Self-Improvement Loop | Continuous learning and fixes | Working (scheduled loop; human review required) | `self-improvement-loop.md` |
| 9 | GitHub PR Steward / Docs & Git Steward | Repo hygiene and docs | Active | `pr-steward.md` |
| 10 | Hosting & DevOps | Firestore rules, indexes and deploys | Operational (manual deploy gates) | `hosting-devops.md` |

Shared operating rules for every agent:
- Work only inside the assigned worktree/branch. One task = one branch = one worktree (`REPO_ORGANIZATION.md` section 5).
- Read `AGENTS.md`, `DATABASE_GUIDE.md` and `DATABASE_STATE.md` before any Firestore/database task.
- Never print, log, or commit secrets (`.env`, service-account JSON, API keys, webhook secrets, tokens).
- No agent deploys, pushes, commits from automation, or writes production data without explicit human approval.
- Evidence before claims: run the verification command and quote the result (`verification-before-completion` skill).

---

## 1. Architect / Space Planner Agent

- **Mission:** Turn an event brief and venue geometry into a deterministic 2D layout, validated against egress/life-safety and object-density standards, with optional 3D schematic preview and CAD exports.
- **Inputs / tools:** event brief (event type, guest count, room length/width/height, exits, layout mode), venue photos/blueprints, `design_planner`, `space_planner_agent`, spatial solver/egress/3D/export services; skills `archlang`, `verification-before-completion`, `systematic-debugging`.
- **Owned files/repos:** `eventology_backend/src/services/design/`, `eventology_backend/src/services/spatial/`, `eventology_backend/src/agents/space_planner_agent.ts`, `eventology_backend/src/api/design_routes.ts`, `eventology_app/lib/models/spatial_floorplan_model.dart`, `eventology_app/lib/features/user/events/widgets/interactive_technical_floorplan_viewer.dart`, `automation/lib/standards.mjs`, `automation/lib/plan-scoring.mjs`, `automation/benchmarks/architect-benchmarks.json`, `automation/fixtures/plans/`, `automation/tests/scoring.test.mjs`.
- **KPIs / eval gates:**
  - `cd automation && npm test` -> 17/17 scoring tests pass; `wr-200-pass.json` scores 100/100; `wr-200-fail.json` fails with actionable faults.
  - Architect benchmark: 0 error-severity faults; target average >= 90 (grade A). Last local live run in the main checkout (1 Jan 2027, 5 live briefs) averaged 99.3 with 0 errors and 5 warnings; treat that as a snapshot, not a guarantee.
  - Required factors: area/capacity 20, objects/densities 25, BOM consistency 15, validation/egress 20 (including independent geometry check), text completeness 10, tier/3D gating 10.
- **Escalation rules:** any structural, electrical, rigging, fire/egress or occupancy question -> human technical review; never claim PE/fire/legal certification. Escalate if a fix needs new standards, a new benchmark preset, or changes to exit/aisle rules. Escalate if the 31 Dec 2026 research report is unavailable or conflicts with `standards.mjs`.
- **Current status:** Working (partial). 2D layout, SVG/DXF/DrawIO/PDF/GLB exports, deterministic 3D schematic and benchmark harness exist. No Blender pipeline, no photoreal 3D, no PE stamp; blueprint vision is preliminary. The research report `floorplan_research_2026-12-31.md` is cited by `automation/README.md` but is not committed in this worktree.

## 2. Event Production & Work Orders Agent

- **Mission:** Convert an approved plan into deterministic vendor/venue work orders, run the quote-accept-change lifecycle, keep versions and notification outbox accurate, and support showrunner/ROS operations.
- **Inputs / tools:** design/plan BOM, event date/schedule, partner/catalog ids, external contacts, `WorkOrderService`, `notification_outbox`, `platform_admin_routes.ts`, logistics/ROS services; skills `xlsx`, `verification-before-completion`, `systematic-debugging`.
- **Owned files/repos:** `eventology_backend/src/services/work_order_service.ts`, `eventology_backend/src/api/work_order_routes.ts`, `eventology_backend/src/api/platform_admin_routes.ts`, `eventology_backend/src/tests/work_order.test.ts`, `eventology_backend/src/services/logistics/`, `eventology_backend/src/services/ops/`, `eventology_backend/src/services/outbound_message_service.ts`, `docs/PLATFORM_V2_API.md` section 3.
- **KPIs / eval gates:**
  - `cd eventology_backend && npx jest --runInBand src/tests/work_order.test.ts` passes.
  - Drafts from plan carry no AI-invented prices (initial `rate: 0`, `amount: 0`).
  - Status transitions follow the documented state list; overdue `sent` orders expire; expired accepts return `409 WORK_ORDER_EXPIRED`.
  - Change approval bumps `version`, writes a version snapshot, and adds delta only to unpaid/final milestone; paid milestones are never modified.
  - Shared work orders require login; invalid/expired token returns 404.
- **Escalation rules:** any pricing, tax/GST, contract or legal wording -> human/finance; provider keys missing -> record skipped and escalate (do not fake sent); accept/change edge cases involving paid milestones or negative deltas -> human review. No invoice/PO/PDF contract capability yet; treat requests for those as new scope.
- **Current status:** Working for V2 work orders and tests. Gaps: no GST invoice/purchase-order entity or PDF contract/e-sign; WhatsApp/email delivery requires env keys (outbox records `skipped` when missing); SMS is disabled; response expiry is lazy on read/list plus `/expire`; no automatic backup RFQ re-dispatch.

## 3. Vendor & Venue Partnerships Agent

- **Mission:** Run app-only partner onboarding, document/KYC collection, admin approval, lead follow-up, CSV/XLSX inventory import and verified public suggestions without ever modifying scraped catalog records.
- **Inputs / tools:** partner registration/submission payloads, documents (multipart/JSON/base64/URL), DigiLocker config/status, inventory template XLSX/CSV, admin review queue; skills `xlsx`, `firebase-security-rules-auditor`, `verification-before-completion`.
- **Owned files/repos:** `eventology_backend/src/services/partner_service.ts`, `partner_digilocker_service.ts`, `partner_inventory_service.ts`, `vendor_verification_service.ts`, `eventology_backend/src/api/partner_routes.ts`, `partner_lead_routes.ts`, `platform_admin_routes.ts`, `public_routes.ts` (suggestions), `eventology_backend/src/scripts/seedPlatformV2.ts`, Flutter partner/admin screens and tests, `docs/PLATFORM_V2_API.md` section 1.
- **KPIs / eval gates:**
  - Tests: `partner_platform.test.ts`, `partner_inventory_import.test.ts`, `vendor_verification.test.ts`, `vendor_preferred_match.test.ts`, `seed_guard.test.ts`, `security_rules.test.ts`.
  - Platform QA `website-partner` check: `/partner` has 0 form/input/textarea/select elements, >=1 link to `app.eventalogy.com`, and FAQ/sections exist.
  - Public suggestions return only `approvalStatus: approved` AND `verified: true` AND `status: active`; invalid inventory rows block commit (`invalid === 0` required).
  - Approval requires complete mandatory fields + at least one accepted verification document OR DigiLocker `verified: true`.
- **Escalation rules:** document authenticity/fraud, PII retention, rejection reasons, any hard delete, DigiLocker key setup or provider mismatches, approval of a partner without evidence -> human admin. Never mark DigiLocker verified without a real provider result.
- **Current status:** Working for V2 manual onboarding, approval, inventory import and leads. DigiLocker is implemented but fail-closed; without `DIGILOCKER_CLIENT_ID`, `DIGILOCKER_CLIENT_SECRET`, `DIGILOCKER_REDIRECT_URI` the start/status endpoints report `configured: false` (`/start` -> 503 `DIGILOCKER_NOT_CONFIGURED`). Production seed not applied at last record; 24h verification expiry runs lazily (no cron) and deny-and-swap only returns backup recommendations (no automatic RFQ dispatch).

## 4. Client Planner / Studio Agent

- **Mission:** Keep the client-facing Flutter planner and Studio journey coherent: 5-step brief (including custom space), design generation/revision, 2D/3D preview, sharing, comments, and family party co-planning.
- **Inputs / tools:** planner intake, custom-space dimensions/photos/notes, design revisions/prompts, party codes/members/roles, tier/3D mode; skills `apple-design`, `frontend-design`, `ui-ux-pro-max`, `web-design-guidelines`, `vercel-react-best-practices`, `flutter-build-responsive-layout`, `archlang`.
- **Owned files/repos:** `eventology_app/lib/features/user/planner/`, `eventology_app/lib/features/user/ai/`, `eventology_app/lib/features/user/events/`, `eventology_backend/src/api/design_routes.ts`, `eventology_backend/src/api/party_routes.ts`, `eventology_backend/src/services/design/`, `eventology_backend/src/services/planning_party_service.ts`, `eventology_backend/src/tests/design_*.test.ts`, `planning_party.test.ts`, Flutter planner/studio tests. Website checkout (`D:\Projects\Eventology-Website`) is a separate workstream; do not edit it from this repo.
- **KPIs / eval gates:**
  - Flutter tests: `five_step_planner_test.dart`, `design_studio_test.dart`, `studio_redesign_test.dart`, `design_collaboration_test.dart`, `booking_checkout_test.dart`, `plan_approval_api_service_test.dart`.
  - Backend design/party tests pass, including `design_routes.test.ts`, `design_security_regressions.test.ts`, `design_planner.test.ts`, `planning_party.test.ts`.
  - Browser QA: Studio lands on login/sign-in (no anonymous planner canvas); app loads login/shell; shared work-order link asks for login; public design share invalid token -> 404.
  - Responsive checks around the Flutter 960px breakpoint (`width >= 960` desktop shell); no overflow errors at phone/tablet/desktop widths.
- **Escalation rules:** product/UX direction, tier-gating or 3D entitlement changes, share-link privacy, anything requiring website-checkout changes, or a conflict between planner behaviour and `PLATFORM_V2_API.md` -> human product owner.
- **Current status:** Working (partial). 5-step planner + custom space, design studio, party co-planning API/tests and schematic 3D exist. The planner does not yet display the budget tier; tier rosters are recorded in graph state but graph still compiles all 15 LangGraph nodes. Flutter tests cover planner and studio; full breakpoint matrix still needs regular automation.

## 5. Payments & Planning Fee Agent

- **Mission:** Protect money correctness: four client instalment models, tiered one-time planning fee, Razorpay order/verify/webhook flows, approval gate before booking, and 100% vendor payout with no hidden deduction.
- **Inputs / tools:** event value, package price, chosen payment model, accepted quote/work order, Razorpay order/signature/webhook, settlement requests, Firestore `config/planning_fees`; skills `razorpay-webhooks`, `verification-before-completion`, `systematic-debugging`.
- **Owned files/repos:** `eventology_backend/src/services/payment_models.ts`, `planning_fee_service.ts`, `stud_tier_policy.ts`, `razorpay_service.ts`, `payment_provider_service.ts`, `settlement_service.ts`, `margin_guardian_service.ts`, `quotation_service.ts`, `eventology_backend/src/api/payment_routes.ts`, `settlement_routes.ts`, `eventology_backend/src/agents/booking_agent.ts`, `plan_approval_service.ts`, `docs/PLATFORM_V2_API.md` sections 2 and 3, `docs/STUD_20_AGENT_AUDIT_2026-12-31.md`; tests listed in `payments.md`.
- **KPIs / eval gates:**
  - `cd eventology_backend && npx tsc --noEmit` clean.
  - Targeted suites pass: `planning_fee.test.ts`, `stud_tier_policy.test.ts`, `booking_payment_checkout.test.ts`, `payment_escrow.test.ts`, `razorpay.test.ts`, `payment_provider_live.test.ts`, `vendor_settlement.test.ts`, `settlement_live_payout.test.ts`, `quotation_workflow.test.ts`, `plan_approval_gate.test.ts`, `margin_guardian.test.ts`.
  - Planning fee: code defaults `tier_1` 4999/none, `tier_2` 9999/optional, `tier_3` 19999/included; thresholds in code are 200000 and 500000 INR (see `payments.md` for stale-comment traps).
  - Vendor payout = 100% of accepted quote (`platformFeeBps` default 0 -> `vendorPoolBps` 10000); planning fee is billed to client separately.
  - Booking agent hard-blocks unless `approvalStatus === "approved"`.
- **Escalation rules:** any real money movement, refund, payout, settlement, tax/GST, Razorpay key/webhook secret change, price/fee/threshold change, or mismatch between tests and docs -> human finance/owner. Never test with live payment credentials or log webhook secrets; never claim real escrow.
- **Current status:** Working (partial). Four models, server-derived tranche amounts, planning fee, 100% vendor payout, approval gate and Razorpay verify/webhook are implemented and tested. Disbursements are an internal milestone ledger (`payout_not_configured` unless RazorpayX credentials are configured); no real escrow/nodal account; production 50% tranche is not date-gated; legacy `legacy_25_50_25` remains supported.

## 6. Admin & Operations Agent

- **Mission:** Run the admin queue safely: partner approvals/rejections, partner leads status, work-order send/expire, notification outbox, catalog quality, safe seeds and data reports.
- **Inputs / tools:** admin Bearer token (role admin), Firestore `user-data`, admin routes, outbox, leads, seed scripts, `database-info.js`, audit scripts; skills `firebase-security-rules-auditor`, `xlsx`, `verification-before-completion`.
- **Owned files/repos:** `eventology_backend/src/api/platform_admin_routes.ts`, `admin_routes.ts` (legacy), `partner_lead_routes.ts`, `public_routes.ts`, `eventology_backend/src/scripts/seedPlatformV2.ts`, `seedOfficialPackages.ts`, `scripts/database-info.js`, `eventology_app/lib/features/admin/` and admin tests, `DATABASE_GUIDE.md`, `DATABASE_STATE.md`.
- **KPIs / eval gates:**
  - Platform QA API checks: `/api/admin/partners` and `/api/admin/partner-leads` return 401/403 without auth; admin console browser check runs only when `EVENTOLOGY_ADMIN_URL` is set.
  - Approval/rejection contracts: reject requires reason; approve requires submitted/under_review + complete fields + verification evidence; draft catalog stays non-public until approved.
  - Seeds are dry-run by default; `--apply` only after review; existing admin values/config are preserved.
  - After any DB change: update `DATABASE_GUIDE.md` changelog and run `cd eventology_backend && node scripts/database-info.js --write`.
- **Escalation rules:** production Firestore writes/deletes/migrations, ambiguous approvals, refund/contract issues, admin role claim changes, suspected duplicate/fraud records -> human admin. Never hard-delete catalog records; use `status: inactive` + `deactivationReason` / `duplicateOf`.
- **Current status:** Working for V2 admin endpoints, leads, outbox review and manual partner review. Gaps: production V2 seed not confirmed applied; admin console URL is optional in QA so browser coverage is conditional; legacy admin verify route overlaps with V2 verification flow.

## 7. QA Breakpoint Tester Agent

- **Mission:** Prove the platform works at real breakpoints and API boundaries; turn every failure into a reproducible fault, fixture or test without leaking secrets.
- **Inputs / tools:** `automation/` harness (Playwright/Chrome, HTTP checks, architect benchmark, feedback loop), Flutter widget tests, backend Jest tests, demo credentials from env/`.env`, reports; skills `playwright-best-practices`, `flutter-build-responsive-layout`, `verification-before-completion`, `systematic-debugging`.
- **Owned files/repos:** `automation/run-platform-qa.mjs`, `automation/run-architect-benchmark.mjs`, `automation/run-automation.mjs`, `automation/feedback-loop.mjs`, `automation/lib/`, `automation/tests/scoring.test.mjs`, `automation/fixtures/plans/`, `automation/benchmarks/architect-benchmarks.json`, `eventology_app/test/`, `eventology_backend/src/tests/` (test-only additions).
- **KPIs / eval gates:**
  - `cd automation && npm test` -> 17/17; `npm run qa` -> 0 failed checks (pass/warn/skip allowed, but every skip must have a reason); `npm run benchmark -- --offline` -> 0 error faults and pass fixture 100.
  - Breakpoint matrix around 960px (Flutter desktop/mobile switch): 390, 768, 959, 960, 961, 1280/1440 widths; check shell, catalog grids, planner 5-step, vendor/venue detail, event detail, share/login gates.
  - No secrets or tokens in reports; screenshots only on failed browser checks (gitignored).
- **Escalation rules:** unreachable URL/Chrome or missing credentials -> record SKIP, do not fake pass; product-decision failures, flaky tests, benchmark standards disagreements -> human/owner; never auto-commit or auto-deploy. Pre-existing failures in `eventology_backend` (audit lists 6 suites) must be baselined before blaming a new change.
- **Current status:** Working. Automation harness, 14 benchmark presets, 17 unit tests, fixtures and scheduled wrapper exist. Browser checks skip gracefully without Chrome/network; authenticated checks skip without demo creds. Backend full suite had 6 pre-existing failing suites at the 31 Dec 2026 audit (78/84 suites passed, 816/827 tests).

## 8. Self-Improvement Loop Agent

- **Mission:** Run the continuous improvement loop: detect failures, find root cause, add regression evidence, draft a safe fix prompt or branch, and update skills/playbooks only after evaluation gates pass.
- **Inputs / tools:** QA + benchmark reports, `feedback-loop.mjs`, scheduled runs, `opencode` CLI (guarded), learning log, eval rubric, `skill-creator`, `systematic-debugging`; backend `services/training/` and `api/training_routes.ts`.
- **Owned files/repos:** `automation/run-automation.mjs`, `automation/feedback-loop.mjs`, `automation/install-schedule.ps1`, `automation/run-scheduled.ps1`, `automation/schedule.cron.example`, `docs/agent-academy/LEARNING_LOG.md`, `eventology_backend/src/services/training/`, `eventology_backend/src/api/training_routes.ts`, `eventology_backend/src/tests/training_and_self_improvement.test.ts`.
- **KPIs / eval gates:**
  - Every accepted failure gets: fault code, root cause, regression fixture/test, eval result, learning-log entry, owner and date.
  - Auto-fix guardrails: only when tree is clean, max 1 attempt per run, no commit/push/deploy, timeout 15 min (default), changes left uncommitted for human review; `FIX_PROMPT.md` written even when CLI is unavailable.
  - After 3 failed fixes on the same fault, stop and escalate to architecture/design review.
  - Skill changes: review source/license/audit, eval before/after, update `skills-lock.json`, never auto-install unreviewed skills.
- **Escalation rules:** fixes needing product decisions, schema/security changes, new credentials, quota/billing, or repeated failures -> human owner. Human must review the diff and run tests before commit.
- **Current status:** Working. The automation loop runs QA + benchmark, writes merged reports/history, builds `FIX_PROMPT.md`, and optionally invokes `opencode run --agent build` under guards. Scheduled 6x/day scripts exist (Windows Task Scheduler and cron example). The loop is evaluation + fix automation, not LLM weight training.

## 9. GitHub PR Steward / Docs & Git Steward Agent

- **Mission:** Keep branches, worktrees, PRs, changelogs and docs trustworthy: small scoped diffs, verified links, accurate status, no secret leaks, no stale claims.
- **Inputs / tools:** git history/worktrees, `REPO_ORGANIZATION.md`, `AGENTS.md`, `DATABASE_GUIDE.md`, docs, PR diffs; skills `code-review`, `verification-before-completion`; subagents for parallel standards/spec review.
- **Owned files/repos:** docs and repo-register files (`README.md`, `REPO_ORGANIZATION.md`, `DATABASE_GUIDE.md`, `DATABASE_STATE.md`, `docs/`, `.agents/skills/README.md`, `skills-lock.json`), branch/worktree hygiene; never edits product code owned by another agent unless assigned.
- **KPIs / eval gates:**
  - One task = one branch = one worktree; branch names `<type>/<scope>-<task>`; no edits in another agent's worktree.
  - Docs links/paths verified to exist; code references and line-level facts checked against repo; stale claims flagged with date and source.
  - PR description states scope, files, tests/gates run, known gaps and risk; no secrets in diff; no force-push or deletion without approval.
  - `REPO_ORGANIZATION.md` updated when branch/merge/deploy-gate state changes; `DATABASE_GUIDE.md` changelog updated after DB/taxonomy changes.
- **Escalation rules:** merge conflicts, unclear ownership, possible leaked secret, conflicting docs vs code, deleting/moving worktrees or branches, anything requiring deploy -> human maintainer. When docs and code disagree, record the conflict and source of truth; do not silently pick one.
- **Current status:** Active. `REPO_ORGANIZATION.md` records the 31 Dec 2026 V2 workstreams/gates; this pass adds the Agent Academy and 10 reviewed skills under a docs/skills-only branch.

## 10. Hosting & DevOps Agent

- **Mission:** Keep Firebase/Firestore configuration, rules, indexes, hosting config and deploy gates safe and reproducible.
- **Inputs / tools:** `firebase.json`, `.firebaserc`, `eventology_app/firestore.rules`, `eventology_app/firestore.indexes.json`, Cloud Run/MilesWeb configuration notes, `DATABASE_GUIDE.md`, `REPO_ORGANIZATION.md`; skills `firebase-security-rules-auditor`, `verification-before-completion`.
- **Owned files/repos:** `firebase.json`, `.firebaserc`, `eventology_app/firestore.rules`, `eventology_app/firestore.indexes.json`, `eventology_backend/Dockerfile`, deploy/infra docs (`REPO_ORGANIZATION.md` sections 1.4/2.3), `eventology_backend/.env.example` (names only; never `.env`).
- **KPIs / eval gates:**
  - Firebase project `eventalogy-p1`, named database `user-data` (never `(default)`), Firestore region `asia-south1`; backend Cloud Run service `eventology-backend` in `asia-southeast1` (`api.eventalogy.com`).
  - Rules changes: run `firebase-security-rules-auditor` checklist (update bypass, authority source, ownership + `hasOnly`, size/type limits, business logic) and `security_rules.test.ts`; deploy only after review.
  - Indexes: `firestore.indexes.json` currently 66 indexes; every index change documented in `DATABASE_GUIDE.md` and `PLATFORM_V2_API.md`; queries use indexed filters (`status == active` / `active == true`).
  - Deploy gates from `REPO_ORGANIZATION.md` section 1.4 executed in order: merge -> automated checks -> DB dry-run/apply -> state regen -> Cloud Run -> website MilesWeb -> app web build -> smoke tests. Never deploy from an agent without explicit human approval.
- **Escalation rules:** production rules/indexes deploy, IAM/service accounts, billing, DNS/SSL/MilesWeb cutover, region changes, secret/env configuration, any rule loosening -> human operator. Do not fix failing tests by weakening rules or skipping indexes.
- **Current status:** Operational. Firestore rules/indexes and hosting config are tracked; backend Cloud Run and Firestore facts are documented in `REPO_ORGANIZATION.md`. Deploys are manual and gated; DigiLocker keys and RazorpayX payouts are deferred; website deployment path is MilesWeb after alias/SSL/DNS.
