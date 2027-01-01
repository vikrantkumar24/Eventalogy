# Admin & Operations Playbook

> Owner: Admin & Operations agent. Last reviewed: 1 Jan 2027.
> Related skills: `firebase-security-rules-auditor`, `xlsx`, `verification-before-completion`.
> Read first: `AGENT_ROSTER.md` (agent 6), `../PLATFORM_V2_API.md` sections 1.3/1.4/3, `../../DATABASE_GUIDE.md`, `../../DATABASE_STATE.md`, `../../AGENTS.md`.

## Scope

- Admin review queue: partner approval/rejection, partner leads status, work-order send/expire, notification outbox inspection.
- Catalog/data hygiene: quality status, reversible deactivation, dedupe bookkeeping, safe seeds, audit reports.
- Out of scope: hard deletes, payment refunds/settlements (Payments agent), production deploys (Hosting/DevOps), secrets handling beyond env vars.

## Key files and endpoints

**Platform V2 admin** (`eventology_backend/src/api/platform_admin_routes.ts`, mounted at `/api/admin` before legacy `admin_routes.ts`; requires Firebase auth + admin role):
- `GET /api/admin/partners?status=`, `GET /api/admin/partners/:id` (`{partner, documents, inventory, catalogDoc}`), `POST /api/admin/partners/:id/approve`, `POST /api/admin/partners/:id/reject` (`{reason}` required).
- `GET /api/admin/partner-leads?status=`, `PATCH /api/admin/partner-leads/:id` (`{status, note?}`; statuses `new|contacted|interested|onboarding|onboarded|not_interested`; appends `statusHistory[]`, `lastNote`).
- `POST /api/admin/work-orders/:id/send` (`{responseWindowHours?}`; draft only).
- `GET /api/admin/notifications/outbox?status=&workOrderId=`.

**Legacy admin** (`admin_routes.ts`): `POST /api/admin/vendors/:id/verify`, `POST /api/admin/vendors/:id/status`, `POST /api/admin/events/:id/cancel`, technical review routes (`/technical-reviews`, sign-off), engineering reviewer management. Admin auth also checks `role === "admin"` (or custom claim); engineering reviewers do not get platform admin routes.

**Supporting**:
- `public_routes.ts` (`/api/public/partners/suggestions`, `/api/public/packages`), `partner_lead_routes.ts`.
- `eventology_backend/src/scripts/seedPlatformV2.ts` (`npm run seed:platform-v2`; dry-run default; `--apply` adds 4 missing VL-01 categories + missing `config/planning_fees` tiers without overwriting admin values), `seedOfficialPackages.ts` (`npm run seed:official-packages`, dry-run default).
- `eventology_backend/scripts/database-info.js --write` -> `DATABASE_STATE.md`; audit scripts under `eventology_backend/scripts/` (`audit-data.js`, `dedupe-catalog.js`, `mark-quality-status.js`, `clean-taxonomy.js`, `apply-launch-regions.js`, etc.; checkpointed/resumable, reports in gitignored `data_audit/`).
- Flutter admin screens: `eventology_app/lib/features/admin/` (`admin_dashboard_screen.dart`, etc.); tests `admin_partner_tabs_test.dart`, `admin_design_quality_tab_test.dart`, `admin_enquiry_dialog_test.dart`, `admin_settlements_tab_test.dart`.
- Backend tests: `partner_platform.test.ts`, `partner_inventory_import.test.ts`, `seed_guard.test.ts`, `seed_platform_v2.test.ts`, `security_rules.test.ts`, `security_vulnerabilities_hardening.test.ts`, `work_order.test.ts`, `planning_fee.test.ts`.

## Operating checklist

- [ ] Confirm caller is admin; `GET /api/admin/partners` and `/api/admin/partner-leads` without auth must return 401/403 (QA checks).
- [ ] Partner review: read onboarding + documents + inventory + draft catalog doc; approve only `submitted`/`under_review` with complete fields + verification evidence; reject with clear reason; check errors (`409 PARTNER_DOCUMENTS_REQUIRED`, `PARTNER_NOT_SUBMITTED`, `PARTNER_ALREADY_APPROVED`).
- [ ] Leads: verify owner (client sees own leads only), update status with optional note; never erase status history.
- [ ] Work orders: send only `draft`; review `responseDueAt`, share token and outbox records; confirm `skipped` reasons when providers are missing (SMS never sends).
- [ ] Data hygiene: read `DATABASE_GUIDE.md` + `DATABASE_STATE.md` first; filter active launch regions `CG, MP, OD, MH, UK, DEL-NCR, TG, GJ`; keep partial profiles below complete; use reversible `status:"inactive"` + `deactivationReason`/`duplicateOf`; never hard-delete.
- [ ] Seeds: run dry-run first, review output, get approval for `--apply`; verify existing admin config values are preserved; update `DATABASE_GUIDE.md` changelog and regenerate `DATABASE_STATE.md` after DB changes.
- [ ] Reports: generate CSVs locally (gitignored `data_audit/`); never commit raw vendor PII or secrets; use `xlsx` skill for ad-hoc workbook analysis, not for writing back to production.
- [ ] Security: check admin routes require role; do not use built-in browser for company console accounts (use real Chrome `info.eventalogyint@gmail.com` and verify account).

## Known pitfalls from our history

- **Two admin routers.** `platform_admin_routes.ts` is mounted before legacy `admin_routes.ts`; both require admin role. Engineering reviewer role does not grant platform admin access.
- **Approval requires evidence.** Complete mandatory fields + at least one verification document OR DigiLocker verified; draft stays non-public until approved. Never publish scraped/partial records through approval.
- **Progress/status vocabulary.** Leads use `new|contacted|interested|onboarding|onboarded|not_interested`; partner lifecycle `draft|submitted|under_review|approved|rejected`; work orders have their own statuses - do not mix them.
- **Outbox `skipped` is normal without keys** (WhatsApp/email); SMS is disabled/future. Do not retry blindly or mark as sent.
- **Production seed not confirmed applied.** `seed:platform-v2` is safe/idempotent and dry-run by default; production still needed approval per `DATABASE_GUIDE.md` (31 Dec 2026 note). Do not assume `config/planning_fees` or new categories exist in production without checking.
- **Planning fee/industry policy drift.** Admin config can override `config/planning_fees`; code defaults are 4999/9999/19999 with thresholds 200000/500000. See `payments.md`; don't edit fees casually.
- **Data quality semantics.** `verified:true` on scraped records means live source + name match, not phone/address verification. `profileComplete`/`qualityStatus` means actionable profile. Don't relabel partial records as verified.
- **Never hard-delete.** Deactivate with reason/duplicateOf; keep history reversible. Reports/scraped raw data in `data_audit/` are gitignored.
- **Admin console browser check is optional.** QA only runs it when `EVENTOLOGY_ADMIN_URL` is set; leave it unset means not tested.
- **Don't touch another agent's worktree.** Data/admin changes belong in a dedicated branch; production writes need explicit approval and backup awareness (PITR 7 days).

## Commands and gates

```powershell
cd eventology_backend
npx tsc --noEmit
npx jest --runInBand src/tests/partner_platform.test.ts src/tests/partner_inventory_import.test.ts src/tests/seed_guard.test.ts src/tests/seed_platform_v2.test.ts src/tests/security_rules.test.ts src/tests/security_vulnerabilities_hardening.test.ts src/tests/work_order.test.ts
npm run seed:platform-v2            # dry-run
node scripts/database-info.js --write
```

```powershell
cd automation
npm run qa                          # API admin 401/403 checks; optional admin console check
```

## Escalation

- Production Firestore writes/deletes/migrations, data repair scripts, `--apply` seeds -> human operator after dry-run review and backup check.
- Ambiguous partner approval/rejection, document fraud, duplicate catalog decisions -> human admin/owner.
- Refund/settlement/pricing changes -> Payments agent + human finance.
- Security/role anomaly (unexpected admin access, missing auth gate) -> Hosting/DevOps + human immediately.

## Reference sources

- `../PLATFORM_V2_API.md` sections 1.3, 1.4, 3
- `../../DATABASE_GUIDE.md` + `../../DATABASE_STATE.md`
- `../../AGENTS.md` (DB rules, company browser rule)
- `../STUD_20_AGENT_AUDIT_2026-12-31.md` (follow-up admin/verification status)
- `../../automation/README.md` (QA checks)
- skills.sh sources: `https://skills.sh/firebase/agent-skills/firebase-security-rules-auditor` (Apache-2.0), `https://skills.sh/anthropics/skills/xlsx` (Apache-2.0)
