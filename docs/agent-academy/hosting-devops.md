# Hosting & DevOps Playbook

> Owner: Hosting & DevOps agent. Last reviewed: 1 Jan 2027.
> Related skills: `firebase-security-rules-auditor`, `verification-before-completion`.
> Read first: `AGENT_ROSTER.md` (agent 10), `../../DATABASE_GUIDE.md`, `../../REPO_ORGANIZATION.md` sections 1.4/2.3, `../../AGENTS.md`.

## Infrastructure facts (verify before acting)

| Item | Value / source |
|---|---|
| Firebase project | `eventalogy-p1` (`.firebaserc`) |
| Firestore database | Named database **`user-data`** (not `(default)`; `(default)` is empty) |
| Firestore region | `asia-south1` (Mumbai); Native, Enterprise edition |
| Rules file | `eventology_app/firestore.rules` (referenced by `firebase.json`) |
| Indexes file | `eventology_app/firestore.indexes.json` (66 indexes at last record; 12 V2 indexes added 31 Dec 2026) |
| Backend hosting | Google Cloud Run service `eventology-backend`, project `eventalogy-p1`, region `asia-southeast1`, domain `api.eventalogy.com` |
| Website / Studio | Website checkout `D:\Projects\Eventology-Website` (separate worktree); deploy via MilesWeb web-live after Studio alias/SSL/DNS; Vercel notes are legacy |
| Vendor app web | `app.eventalogy.com` (Flutter web build) |
| Firebase Hosting config | `firebase.json`: public `eventology_app/build/web`, SPA rewrite to `/index.html`, long cache for `js/css/wasm` |
| Local admin credentials | `GOOGLE_APPLICATION_CREDENTIALS` in `eventology_backend/.env` -> `C:/Users/Admin/.config/eventology/firebase-service-account.json` (never commit) |
| Production credentials | `FIREBASE_SERVICE_ACCOUNT` env var (docs still mention Render in places; current runtime is Cloud Run per `REPO_ORGANIZATION.md`) |
| Backups | Firestore PITR ON (7-day window per `DATABASE_GUIDE.md`) |

**Deploy commands (manual, human-approved only):**
```powershell
firebase deploy --only firestore:rules --project eventalogy-p1
firebase deploy --only firestore:indexes --project eventalogy-p1
```
Seed dry-run / apply (after approval):
```powershell
cd eventology_backend
npm run seed:platform-v2            # dry-run; no reads/writes by default
npm run seed:platform-v2 -- --apply # only after review/approval
node scripts/database-info.js --write   # regenerate DATABASE_STATE.md
```
Cloud Run backend deploy and MilesWeb/website deploys follow `REPO_ORGANIZATION.md` section 1.4 gates; do not run from an agent without explicit approval.

## Security rules baseline

- `eventology_app/firestore.rules`: default-deny catch-all; `isAuthenticated()` rejects anonymous sessions; `isAdmin()` from token `role == 'admin'`; `isOwner(uid)`; field-diff helper `notModifying([...])`.
- Catalog reads mostly require auth; `venues`/`vendors` reads: authenticated; writes: admin (vendors have a constrained create path for own userId with `status: 'pending'`, `verified: false`; vendor update restricts fields).
- Sensitive/backend collections (payments, settlements, partner V2 collection, work orders, outbox, planning parties, etc.) are Admin SDK/API-only (`allow write: if false` / safe reads only where documented).
- New Platform V2 collections are Admin SDK/API-only; safe owner/member/admin read patterns only.
- Rules tests are thin (`security_rules.test.ts` has 2 cases) -> use the `firebase-security-rules-auditor` skill for a red-team checklist every time rules change.

## Operating checklist

**Before changing rules**
- [ ] Read `firestore.rules` fully and list affected collections/roles.
- [ ] Run red-team audit with `firebase-security-rules-auditor`: update bypass (create vs update), authority source (never trust request data for role/owner), `hasOnly`/`diff` + ownership check together, type safety (`is string/int/timestamp`), size limits (string/array), business-logic fit, admin bootstrapping.
- [ ] Confirm no rule relies on user-provided `role`/`isAdmin`; check `users/{userId}` role update is admin-only; vendors cannot self-verify.
- [ ] Keep new backend-only collections closed; never loosen a rule just to make client code work without a design decision.
- [ ] Run `security_rules.test.ts`; add test cases for new deny/allow paths where feasible.
- [ ] Get human review before deploy; deploy rules only when approved, then smoke-test auth flows.

**Before changing indexes**
- [ ] Add index definition to `eventology_app/firestore.indexes.json`; avoid unindexed full-collection scans.
- [ ] Ensure queries filter active scope (`status == "active"` for venues/vendors, `active == true` for locations) and use indexed fields (`launchRegion`, `locationId`, `categoryIds`, capacity range order).
- [ ] Document new indexes in `DATABASE_GUIDE.md` and `docs/PLATFORM_V2_API.md` (count + collections); update `DATABASE_STATE.md` if DB state changed.
- [ ] Deploy indexes before/with code that needs them; expect async build time; check query errors after build.

**Before any deploy**
- [ ] Read `REPO_ORGANIZATION.md` section 1.4 deployment gates and execute in order: merge worktrees -> automated checks (backend tests + typecheck; website `tsc`/build; Flutter analyze + tests) -> DB seed dry-run then `--apply` -> `database-info.js --write` -> Cloud Run backend -> website/Studio (MilesWeb after alias/SSL/DNS) -> app web build -> smoke tests (site, Studio, API health/auth/webhooks, vendor app, outbox; no SMS).
- [ ] Check `eventology_app/firestore.rules`/indexes are included in the approved release; check `firebase.json` `"database": "user-data"` still set.
- [ ] Confirm all secrets are env-only (DigiLocker keys, Razorpay/RazorpayX, WhatsApp, Resend, Firebase service account); nothing committed.
- [ ] Verify smoke: API `/health` 200; platform QA; rules deny unauth admin routes; outbox sends or records skipped; DigiLocker returns fail-closed 503 when unconfigured.
- [ ] Record deploy result/date; update `REPO_ORGANIZATION.md` if branch/deploy state changed.

## Known pitfalls from our history

- **Named database trap.** Always use `user-data` (project `eventalogy-p1`). `(default)` is empty. Scripts/console queries must select the named database; `firebase.json` sets `"database": "user-data"`.
- **Paths are relative to repo root.** `firebase.json` points to `eventology_app/firestore.rules` and `eventology_app/firestore.indexes.json`; moving folders breaks deploy.
- **Region split is intentional but confusing.** Firestore is in `asia-south1`; Cloud Run backend runs in `asia-southeast1`. Do not "fix" one to match the other without a latency/cost decision.
- **Stale hosting/deploy references.** `DATABASE_GUIDE.md` mentions Render creds and old hosting; current V2 gate is Cloud Run backend + MilesWeb website/Studio + `app.eventalogy.com` app web. Website code lives in the separate checkout (`D:\Projects\Eventology-Website`), not in this worktree.
- **Rules tests are minimal.** Only 2 cases in `security_rules.test.ts`; passing them does not prove rules are safe. Do the red-team checklist.
- **V2 collections are backend-only.** Partner onboarding, documents, inventory, leads, work orders, outbox, planning parties, DigiLocker state are Admin SDK/API-only; clients use APIs, not direct Firestore writes.
- **Admin role is token/claim based.** `isAdmin()` checks `request.auth.token.role == 'admin'`; `users/{uid}.role` in Firestore alone is not enough for rules. Backend `isAdminUser` handles API role checks.
- **DigiLocker and payouts fail closed.** Missing DigiLocker env -> `/api/partner/digilocker/start` 503 `DIGILOCKER_NOT_CONFIGURED`; RazorpayX payouts `payout_not_configured`. Do not add fake fallbacks.
- **SMS is disabled** (`SMS_CHANNEL_ENABLED = false`); only WhatsApp + email outbox channels are active.
- **Index count can drift.** Docs recorded 66 indexes after 12 V2 additions; verify count in `firestore.indexes.json` before quoting. Index deploys are async and can take time.
- **Don't use built-in browser for company accounts.** For Firebase console/Google Cloud/GitHub/Drive/MilesWeb use real Chrome logged in as `info.eventalogyint@gmail.com` and verify the account first.
- **Secrets:** never commit `.env*`, `.vercel/`, service-account JSON, DigiLocker keys or Firebase keys. Local admin credentials are read from the gitignored backend `.env`.

## Escalation

- Any production deploy (rules, indexes, hosting, Cloud Run, MilesWeb), IAM/service account, billing, DNS/SSL/alias, region or database change -> human operator.
- Security finding (privilege escalation, PII exposure, public admin data, missing ownership check) -> stop, report privately, do not deploy a quick patch without review.
- Missing credentials/config or provider outage -> record skipped/failed status and escalate; do not fabricate success.

## Reference sources

- `../../DATABASE_GUIDE.md` (connection, rules, indexes, scripts, changelog)
- `../../REPO_ORGANIZATION.md` (1.4 deployment gates, 2.3 live infra, 5 rules)
- `../../AGENTS.md` (DB + browser rules)
- `../PLATFORM_V2_API.md` section 5 (env/index/rules notes)
- `../../eventology_app/firestore.rules`, `../../eventology_app/firestore.indexes.json`, `../../firebase.json`
- skills.sh sources: `https://skills.sh/firebase/agent-skills/firebase-security-rules-auditor` (Apache-2.0), `https://skills.sh/obra/superpowers/verification-before-completion`
