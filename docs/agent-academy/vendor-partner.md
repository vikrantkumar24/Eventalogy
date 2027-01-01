# Vendor & Venue Partnerships Playbook

> Owner: Vendor & Venue Partnerships agent. Last reviewed: 1 Jan 2027.
> Related skills: `xlsx`, `firebase-security-rules-auditor`, `verification-before-completion`.
> Read first: `AGENT_ROSTER.md` (agent 3), `../PLATFORM_V2_API.md` section 1, `../../DATABASE_GUIDE.md`, `../../AGENTS.md`.

## Scope

- App-only partner onboarding for vendors and venues (`draft -> submitted -> under_review -> approved | rejected`), document/KYC upload, admin review, partner leads and public suggestions.
- CSV/XLSX inventory import/templates and inventory CRUD.
- DigiLocker integration is present but deferred/fail-closed; manual document verification is the live path until keys are configured.
- Out of scope: hard-deleting catalog records, changing scraped catalog records through onboarding, tax/legal advice, payment settlement.

## Key files, endpoints and services

**Onboarding API** (`eventology_backend/src/api/partner_routes.ts`, `/api/partner`, auth required except DigiLocker callback):
- `POST /register` creates/updates `partner_onboarding/{uid}` + draft catalog doc (`vendors/{partner_vendor_<uid>}` or `venues/{partner_venue_<uid>}`) with `approvalStatus: draft`, `verified: false`, `status: draft` (never public). `partnerType` immutable after first registration (`409 PARTNER_TYPE_IMMUTABLE`).
- `GET /me`, `POST /submit` (validates mandatory fields, sets `submitted`), `GET/POST /documents`, `GET /documents/:id/download`.
- `GET /digilocker/status`, `GET /digilocker/start` (`503 DIGILOCKER_NOT_CONFIGURED` when env missing), `GET /digilocker/callback?code=&state=`.
- `GET /inventory`, `POST /inventory`, `PUT /inventory/:itemId`, `DELETE /inventory/:itemId`, `GET /inventory/template?categoryId=&format=csv|xlsx`, `POST /inventory/import`.

**Admin and public** (`platform_admin_routes.ts` mounted at `/api/admin` before legacy `admin_routes.ts`, `partner_lead_routes.ts`, `public_routes.ts`):
- `GET /api/admin/partners?status=`, `GET /api/admin/partners/:id`, `POST /api/admin/partners/:id/approve`, `POST /api/admin/partners/:id/reject` (reason required).
- `GET /api/admin/partner-leads?status=`, `PATCH /api/admin/partner-leads/:id` (statuses `new|contacted|interested|onboarding|onboarded|not_interested`, records `statusHistory[]`, `lastNote`).
- `POST /api/partner-leads` (client), `GET /api/partner-leads/mine`.
- `GET /api/public/partners/suggestions?type=vendor|venue&city=&categoryId=&q=&minCapacity=&maxBudget=&limit=20` returns only `approvalStatus === approved` AND `verified === true` AND `status === active`.

**Services**
- `partner_service.ts` (validation, status, approval/rejection, public suggestion mapping), `partner_inventory_service.ts` (template 20 headers, CSV/XLSX parsing, row validation, commit only when `invalid === 0`), `partner_digilocker_service.ts` (OAuth state TTL 10 min, env config, fail-closed), `vendor_verification_service.ts` (24h verification requests, preferred vendors, deny-and-swap backup recommendations), `seedPlatformV2.ts` (adds 4 missing VL-01 categories, seeds `config/planning_fees`; dry-run default).

**Collections:** `partner_onboarding`, `partner_documents`, `partner_document_chunks`, `partner_digilocker_states`, `partner_digilocker_links`, `partner_inventory`, `partner_leads`, plus published `vendors`/`venues`; `vendor_verification_requests`, `user_preferred_vendors` (from vendor_verification_service). All new collections are Admin SDK/API-only in `eventology_app/firestore.rules`.

**Flutter / tests:** `eventology_app/lib/features/vendor/` partner onboarding/inventory/work-order screens; tests `partner_onboarding_test.dart`, `partner_api_service_test.dart`, `vendor_inventory_test.dart`, `admin_partner_tabs_test.dart`, `admin_design_quality_tab_test.dart`. Backend tests: `partner_platform.test.ts`, `partner_inventory_import.test.ts`, `vendor_verification.test.ts`, `vendor_preferred_match.test.ts`, `seed_guard.test.ts`, `security_rules.test.ts`.

## Operating checklist

**Onboarding / approval**
- [ ] Confirm partner uses the app, not the website. `/partner` is a static marketing page: 0 form/input/textarea/select, >=1 CTA link to `app.eventalogy.com`, FAQ/sections present (`website-partner` QA check).
- [ ] Validate mandatory submit fields: `partnerType`, `businessName` >=2 chars, `ownerName` >=2 chars, valid email, phone 10-13 digits, `entityType` (`individual|company`; company needs at least one of `cin`/`gstin`/`pan`), address >=5 chars, city, state, 6-digit pincode, non-empty `categoryIds[]`. Errors return `400 PARTNER_VALIDATION_FAILED` with `missingFields[]`.
- [ ] Documents: allowed types `id_proof`, `gst_certificate`, `trade_licence`, `fssai`, `psara`, `dgca`, `vehicle_rc`, `fire_permission`, `portfolio`, `other`; max 15 MB (`413 DOCUMENT_TOO_LARGE`); GCS bucket when `PARTNER_UPLOAD_BUCKET` is set, otherwise Firestore chunks (~700 KB chunks) or URL metadata.
- [ ] DigiLocker: check `GET /digilocker/status` -> `{configured, linked, verified, provider:"digilocker"}`. If `configured:false`, tell partner manual document upload is the active path; do not treat missing provider as verified.
- [ ] Admin approval: status must be `submitted` or `under_review`; mandatory fields complete; at least one verification document (`id_proof`, `gst_certificate`, `trade_licence`, `fssai`, `psara`, `dgca`) OR DigiLocker `verified:true`. Approval sets onboarding `approved`, catalog `approvalStatus:"approved", verified:true, status:"active", publishedAt`, source `partner_onboarding`. Rejection needs a reason and keeps draft non-public.
- [ ] Confirmation: never change or overwrite scraped catalog records through onboarding; only the partner's own draft doc is published.
- [ ] Verify `GET /api/public/partners/suggestions` never returns unapproved/partial/unverified records.

**Inventory (VL-01 section 7)**
- [ ] Template has 20 headers: `categoryId, itemName, specification, unit, quantity, rateType, rentalRate, oneTimeRate, rateCover, extraCharge, manpowerIncluded, manpowerCharge, transportIncludedKm, transportCharge, setupTime, strikeTime, stagesIncluded[], photoUrl, licenseRef, notes`.
- [ ] Every row needs `unit`, `quantity > 0`, valid rate(s) (`rentalRate` for rental, `oneTimeRate` for one_time, both for both) and at least one `photoUrl` (http/https). Invalid rows block commit (`invalid === 0`; `committed:false, imported:0`).
- [ ] CSV/XLSX import preview first (`commit:false`), then commit; check row-level `errors[]` and summary.
- [ ] Ownership: partner can only update/delete own inventory items.
- [ ] Use the `xlsx` skill only for offline workbook/analysis tasks; never attach customer/vendor PII to prompts or fixtures.

**Leads and 24h verification**
- [ ] Lead `userId` is always the authenticated caller's uid; client-supplied `userId` is stored only as `requestedUserId`.
- [ ] Preferred vendor flow: `POST /api/rfq/preferred-vendors` creates preference + 24h verification request; `vendor_agent` includes preferred vendor at score 10 and skips inactive vendors.
- [ ] Verification requests: statuses `pending|verified|denied|expired`; expiry is lazy (on read/list or `/verifications/expire`). Deny/expiry returns backup recommendations (top 5 active vendors, rating-sorted, excludes denied) but does not auto-dispatch RFQs. Verify side effect best-effort sets vendor `verified:true, status:"active", payoutStatus:"verified"`.

## Commands and gates

```powershell
cd eventology_backend
npx tsc --noEmit
npx jest --runInBand src/tests/partner_platform.test.ts src/tests/partner_inventory_import.test.ts src/tests/vendor_verification.test.ts src/tests/vendor_preferred_match.test.ts src/tests/seed_guard.test.ts src/tests/security_rules.test.ts
npm run seed:platform-v2            # dry-run (default, no reads/writes); use --apply only after approval
```

```powershell
cd automation
npm run qa                          # includes website-partner no-form + CTA check
```

```powershell
cd eventology_app
flutter test test/features/vendor/partner_onboarding_test.dart test/features/vendor/partner_api_service_test.dart test/features/vendor/vendor_inventory_test.dart test/features/vendor/admin_partner_tabs_test.dart
```

## Known pitfalls from our history

- **DigiLocker is fail-closed by design.** Missing `DIGILOCKER_CLIENT_ID` / `DIGILOCKER_CLIENT_SECRET` / `DIGILOCKER_REDIRECT_URI` -> `/api/partner/digilocker/start` returns 503 `DIGILOCKER_NOT_CONFIGURED`; status shows `configured:false`. Never assume linked/verified; only mark verified from a real provider result.
- **Manual verification is still required evidence.** Approval needs at least one verification document type OR DigiLocker verified. `409 PARTNER_DOCUMENTS_REQUIRED`, `409 PARTNER_NOT_SUBMITTED`, `409 PARTNER_ALREADY_APPROVED` are expected guards.
- **PartnerType is immutable** after first registration; don't "fix" a vendor to venue by editing partnerType - escalate.
- **Rejected can resubmit** (`POST /partner/register` or `/submit` resets rejected -> draft); draft catalog stays non-public.
- **`/partner` web page lost its form in V2 by design.** QA expects 0 form controls; onboarding is app-only. Do not re-add a lead form there.
- **Scraped records are separate.** Onboarding updates only `partner_vendor_<uid>` / `partner_venue_<uid>`; never touch scraped `v_*`/`vend_*` docs.
- **Inventory photo requirement is strict.** `photoUrl` must be http/https; missing photo is the most common import error.
- **Seed script is safe but real writes wait.** `npm run seed:platform-v2` is dry-run by default; `--apply` adds only 4 missing active categories and fills missing planning fee tiers without overwriting admin values. Production seed was not confirmed applied at last record.
- **24h expiry has no background cron.** It runs when requests are read/listed or `/expire` is called; deny-and-swap only recommends backups. No automatic RFQ swap/notification yet.
- **V2 admin router ordering.** `platform_admin_routes.ts` is mounted before legacy `admin_routes.ts`; `/api/admin/partners*` require admin role. Legacy `POST /api/admin/vendors/:id/verify` still exists for role claim/audit.
- **Public suggestions filter is strict.** Only approved + verified + active; partial scraped records must never appear. `verified` means live source + name match for scraped records, not phone/address verification.
- **Data quality and deletes.** Never hard-delete catalog records; use `status:"inactive"` with `deactivationReason`/`duplicateOf`. Keep partial profiles below complete ones. See `../../DATABASE_GUIDE.md` quality rules.
- **PII and documents.** Partner docs may include ID/GST/PAN/FSSAI; never put them in prompts, logs, fixtures or reports. Local admin access uses the gitignored service account in `eventology_backend/.env`.

## Escalation

- Fraud/forged documents, ambiguous KYC, document type mismatches, rejection wording -> human admin.
- DigiLocker credentials/provider issues, GCS bucket setup, storage quota -> hosting/DevOps.
- Public catalog corrections, dedupe/deactivation of scraped records -> Admin & Operations with reversible status change.
- Any request to approve without evidence or skip mandatory fields -> refuse and escalate.

## Reference sources

- VL-01 Partner Onboarding SOP (Google Drive; company Chrome profile only) - mandatory fields, document types and inventory section 7.
- `../PLATFORM_V2_API.md` section 1 (complete request/response contract)
- `../../DATABASE_GUIDE.md` (collections, quality semantics, seed script)
- `../STUD_20_AGENT_AUDIT_2026-12-31.md` (verification/deny-and-swap follow-up status)
- `../../automation/README.md` (QA checks and env vars)
- skills.sh sources: `https://skills.sh/anthropics/skills/xlsx` (Apache-2.0), `https://skills.sh/firebase/agent-skills/firebase-security-rules-auditor` (Apache-2.0)
