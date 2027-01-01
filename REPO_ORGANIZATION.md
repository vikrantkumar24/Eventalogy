# Eventalogy Repository Organization

> **Living register.** Last updated: **1 Jan 2027 (evening IST)** by the docs steward.
> This pass records the post-V2/V3 live state: merged PRs #21–#26, Cloud Run revision, MilesWeb website/Studio cutover, automation/QA loop and active vendor-app work. Docs only; no code, branches, worktrees or PRs were moved or deleted.
> Update §1 and §3 whenever a branch, worktree, PR, deploy or gate changes; add a dated line to §8.

## 1. Current state (2027-01-01)

### 1.1 GitHub, branches and PRs

- **Repo:** private `DeepannkarGupta0/Eventalogy` (single repo for main + website branch line; no split yet).
- **PRs #21–#26 are merged/closed** (all merged into their base on 1 Jan 2027):
  - **#21** `feat/services-full-catalog` → `ui/website-redesign` — open-canvas `/services` redesign, 12 event types, 18 services, zero dead-end links.
  - **#22** `fix/browse-vendor-categories` → `ui/website-redesign` — vendor filters wired to server `categoryId`, diversified unfiltered page 1.
  - **#23** `fix/vendor-category-filtering` → `main` — Firestore `categoryIds` query, diversified page 1 vendors.
  - **#24** `feat/browse-filters-and-rich-profiles` → `ui/website-redesign` — budget/rating filters, honest price units, rich partner profiles.
  - **#25** `feat/catalog-policy-unit-fields` → `main` — pass through `priceUnit`, `rating`, `reviewCount`, `address`, `cancellationPolicy`.
  - **#26** `feat/consolidate-hub-pages-seo` → `ui/website-redesign` — 5-pillar navbar, 12-page SEO hub consolidation, real video snippets, UX polish.
  - Earlier: **#17, #18, #20 merged**; **#19, #16, #15 closed** as superseded.
- **`main` line includes:** V3 backend gaps — party paid seats + shared AI, work-order AI copy and payment timing gate (`feat/v3-backend-gaps` merged at `c7b1dd3`, commit `83fda51`), **PR #23** (`b7e541e`) and **PR #25** (`37e8cf1`), planner fixes, QA automation, the self-improve automation merge (`f9f7683`) and the live integration QA suite merge (`0c78075` ← `feat/integration-qa`).
- **Refs at this audit:** local `main` = `0c78075` (ahead of `origin/main` = `37e8cf1`; automation agents are still merging branches into local `main`); website `origin/ui/website-redesign` = `431b786`; website checkout `integrate/studio-ux` = `431b786`.
- **Backend live revision:** Cloud Run `eventology-backend-00015-l99` (service `eventology-backend`, project `eventalogy-p1`, region `asia-southeast1`, domain `api.eventalogy.com`).
- **Website / Studio live:** `origin/ui/website-redesign` at `431b786` deployed to **MilesWeb `web-live`**; **DNS cutover to `45.199.139.33` completed**; **Studio SSL is live**; `https://eventalogy.com` and `https://studio.eventalogy.com` answer HTTP 200 via LiteSpeed (milesweb-litespeed).
- **Automation on `main`:** self-improve workflow (`automation/run-automation.mjs`, `automation/feedback-loop.mjs`, `automation/run-scheduled.ps1`, `automation/install-schedule.ps1`) plus live integration QA suite (`automation/run-integration-qa.mjs`, merged via `feat/integration-qa` at `0c78075`; agents continue merging branches).
- **Scheduler:** Windows scheduled task **`EventalogyQA`** re-registered to run **every 4 hours** (~6 runs/day, 25-minute timeout) with auto-fix enabled; auto-fix runs in dedicated temporary worktrees on branches **`auto/fix-<timestamp>`**. Latest run created `auto/fix-20270101-193802` (worktree `C:\Users\Admin\AppData\Local\Temp\opencode\automation-fix-20270101-193802`, preserved for debugging after the auto-fix invocation exited 1).
- **Vendor app in progress:** manual verification flow + **DigiLocker "Coming Soon"** visual remake (partner onboarding/admin approvals) is active WIP in `vendor-manual-onboarding` (see §3). **Production web builds must use `--dart-define=API_URL=https://api.eventalogy.com`** (`eventology_app/lib/core/config/api_config.dart` reads `API_URL`, falling back to `http://127.0.0.1:3000`).

### 1.2 V3 / V2 feature scope (live or merged)

- **Partner onboarding / KYC:** app-only partner registration/onboarding; DigiLocker integration is config-gated with **Coming Soon / manual admin verification** until provider keys arrive.
- **Partner inventory:** CSV/XLSX bulk import plus in-app item entry.
- **Admin approvals:** mandatory admin approval before partner/service listings go live; suggestions limited to verified + admin-approved partners.
- **Pricing and payouts:** one-time tier planning fee billed to client separately (**₹4,999 / ₹9,999 / ₹19,999**, 3D mode none/optional/included); packages include `planningFee` + `threeDMode`; vendors receive **100% of accepted quote**; the 4 payment plans are client instalments only.
- **Dynamic work orders:** quote acceptance, owner pricing approval, change requests, login-gated share links, AI copy enrichment (title/scope/schedule notes only — never prices/totals), payment timing gate (payments allowed only after `accepted` or `change_approved`).
- **Family party rooms:** paid event plan allows 6 members (owner + 5), unpaid 2 (owner + 1); shared chat + Stud AI; completed parties are read-only.
- **Notifications:** WhatsApp + email outbox; **SMS is not enabled**; missing WhatsApp/Resend keys are reported as BLOCKED, not failures.
- **`/partner` redesign:** no web forms; registration and onboarding run in the app only.
- **Studio:** chat-first planner → 2D workspace → view-only 3D, tier-gated; shared work-order viewer page live on website.
- **Deferred:** Android APK build remains deferred; DigiLocker keys come later.

## 2. Verified Integration Status (2027-01-01)

Integration QA report `automation/reports/LATEST_INTEGRATION_QA.md` (run 2027-01-01 19:37 IST / 14:07 UTC; targets `https://eventalogy.com`, `https://studio.eventalogy.com`, `https://app.eventalogy.com`, `https://api.eventalogy.com`):

- **Checks: 57 total = 52 PASS, 1 FAIL, 0 WARN, 3 BLOCKED, 1 SKIP.**
- **FAIL (fix assigned):** `app-api-base` — production vendor web bundle at `https://app.eventalogy.com/main.dart.js` contains 44 hardcoded `http://127.0.0.1:3000` references and 0 `api.eventalogy.com` references. Rebuild the Flutter web app with **`--dart-define=API_URL=https://api.eventalogy.com`** and redeploy.
- **3 BLOCKED keys (not code failures):**
  - DigiLocker KYC — missing `DIGILOCKER_CLIENT_ID`, `DIGILOCKER_CLIENT_SECRET`, `DIGILOCKER_REDIRECT_URI`; coming soon / manual verification by product decision.
  - WhatsApp outbox — missing `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`.
  - Email (Resend) — missing `RESEND_API_KEY`, `EMAIL_FROM` (or `NOTIFICATION_EMAIL_FROM`).
- **1 SKIP:** admin console host (`EVENTOLOGY_ADMIN_URL` not set; admin tabs live inside the Partner app at `app.eventalogy.com`).
- **Website/Studio:** live on the new **MilesWeb** build (LiteSpeed, DNS `45.199.139.33`, HTTP 200; Studio SSL live). Partner app is also served from MilesWeb LiteSpeed; its live bundle is dated 31 Dec 2026 15:07 UTC and already shows the new onboarding/DigiLocker labels.

## 3. Active workstreams and worktrees (2027-01-01)

| Workstream | Location | Branch / commit | State |
|---|---|---|---|
| **Vendor app manual verification + DigiLocker Coming Soon remake** | `...\worktree\8ba6fa\vendor-manual-onboarding` | `feat/vendor-manual-onboarding` @ `9e922f2` | **Active WIP (dirty)**: edits in `partner_onboarding_screen.dart`, `admin_partner_approvals_tab.dart`, `partner_models.dart` + related tests; generated plugin registrants modified; untracked `testout.txt`. Do not clean. |
| **Integration QA suite** | `...\worktree\8ba6fa\integration-qa` | `feat/integration-qa` @ `a2c1129` | Clean; suite merged into `main` at `0c78075` (`automation/run-integration-qa.mjs`). Cleanup candidate after confirmation. |
| **Website / Studio** | `D:\Projects\Eventology-Website` | `integrate/studio-ux` @ `431b786` | Clean; equals `origin/ui/website-redesign`; deployed live on MilesWeb. |
| **Docs & Git steward** | `...\worktree\8ba6fa\docs-steward` (this update committed from main working tree) | `docs/repo-steward` @ `31e0e6b` | Docs register; commit this update on `main`. |
| **Automation auto-fix (latest)** | `C:\Users\Admin\AppData\Local\Temp\opencode\automation-fix-20270101-193802` | `auto/fix-20270101-193802` @ `f9f7683` | Preserved temp worktree from scheduled QA run for debugging/review; not merged. |

**Merged/frozen worktrees (keep until cleanup is approved):** `platform-backend` (`feat/platform-backend-v2` @ `f704743`), `vendor-app-update` (`feat/vendor-app-update` @ `287f19f`), `v3-backend` (`feat/v3-backend-gaps` @ `83fda51`), `qa-automation` (`feat/qa-automation` @ `b07a790`), `self-improve-automation` (`feat/self-improve-automation` @ `ef44d90`), `planner-fixes` (`feat/planner-architect-fixes` @ `08426a9`), `pr-main` (`integrate/pr-main-2027` @ `37e8cf1`), `pr-website` (`integrate/pr-merge-2027` @ `431b786`), `studio-chat-flow` (`feat/studio-chat-first-flow` @ `50a9da8`), `studio-3d-assets` (`feat/studio-3d-reference-assets` @ `84e253b`), `studio-web` (`feat/studio-subdomain-flow` @ `51b59ff`), `web-competition` (`feat/competition-disclosures` @ `b692059`), `agents-20-verify` (`feat/agents-20-verify` @ `b077e2c`), `competition-deck` (`docs/competition-deck` @ `883d9cc`), `agent-skills-training` (`feat/agent-skills-training` @ `37e8cf1`), `payments-four-models` (detached `e1192ba`, unique commits not on `main`), `studio-backend-preview` (detached `ac8db8a`).

## 4. Repo map and deployment facts

### 4.1 Main checkout (`D:\Projects\Eventology`, `main`)

| Path | What it is | Notes |
|---|---|---|
| `eventology_app/` | Flutter multiplatform app (`lib/`, `test/`, platform folders, `firestore.rules`, `firestore.indexes.json`) | Vendor/client app; web build serves `app.eventalogy.com`; production define: `--dart-define=API_URL=https://api.eventalogy.com` |
| `eventology_backend/` | Node/TypeScript Express API, agents, payments, scripts, `Dockerfile` | Live on Cloud Run as `eventology-backend` revision `eventology-backend-00015-l99` |
| `automation/` | Platform QA, architect benchmark, self-improve loop, integration QA suite, scheduler scripts and reports | Reports in `automation/reports/` (ignored/local); scheduled task `EventalogyQA` every 4h; auto-fix branch `auto/fix-*` |
| `docs/` | `PLATFORM_V2_API.md`, `STUD_20_AGENT_AUDIT_2026-12-31.md`, `competition/` | V2/V3 API contract updated 1 Jan 2027 (planning fees, packages, 100% vendor payout, client-only instalments) |
| `README.md`, `REPO_ORGANIZATION.md`, `AGENTS.md` | Overview, this register, agent rules | Active docs |
| `DATABASE_GUIDE.md`, `DATABASE_STATE.md` | Firestore schema/changelog and generated live counts | Firestore `eventalogy-p1` / named DB `user-data`, region `asia-south1`; never use `(default)` |
| `architecture_specifications/`, `archive/` | Active specs; historical docs and retired code/configs | Archive is history only, not deployed |
| `packages/eventology-mcp/`, `skills/eventology-planner/`, `.agents/` | MCP bridge, planner skill, shared agent skills | Keep tracked |
| `video_studio/`, `eventology_web/` | Standalone video scripts/assets; legacy 12-file Next.js skeleton | Not app runtime; website work belongs in `D:\Projects\Eventology-Website` |
| `INTERNAL_EMAILS.md` | Internal MilesWeb mailbox guide | Private repo only; never publish |
| `firebase.json`, `.firebaserc` | Firebase project `eventalogy-p1`; rules/indexes under `eventology_app/` | Moving folders requires updating relative paths |
| `ANTIGRAVITY_TASK_QUEUE.md` | Antigravity prompt queue | Untracked in main checkout only |
| `.kilo/`, `data_audit/`, `node_modules/` | Local/generated | Never commit |

### 4.2 Website checkout (`D:\Projects\Eventology-Website`, `integrate/studio-ux`)

| Path | What it is | Notes |
|---|---|---|
| `src/` | Next.js 15 App Router pages, API proxies, Studio host middleware | Marketing site + Studio web routes (new 5-pillar navbar/SEO hubs live) |
| `public/studio/`, `public/studio-preview/` | Compiled Flutter web Studio bundles | Generated from `eventology_app`; don't hand-edit |
| `public/brand-deck/`, `public/images/`, `public/past-work/`, `public/partners/`, `public/masoom-sharma/` | Static marketing assets | Keep with website |
| `README.md`, `package.json`, `vercel.json`, `next.config.ts` | Website docs and build/deploy config | Vercel notes are older; current live deploy is MilesWeb `web-live` |
| `.next/`, `node_modules/`, `.vercel/`, `.env*` | Local build/env | Never commit |

### 4.3 Live infrastructure facts

- **Backend:** Google Cloud Run service `eventology-backend`, project `eventalogy-p1`, region `asia-southeast1`, domain `api.eventalogy.com`; live revision **`eventology-backend-00015-l99`**.
- **Firestore:** project `eventalogy-p1`, database `user-data`, region `asia-south1`.
- **Website / Studio:** MilesWeb `web-live` (LiteSpeed) — DNS cutover to **`45.199.139.33`** completed; **Studio SSL live**; `eventalogy.com` + `studio.eventalogy.com` HTTP 200. Source ref: `origin/ui/website-redesign` @ `431b786`.
- **Vendor app web:** `app.eventalogy.com` (live partner app served on MilesWeb LiteSpeed; current bundle has the localhost API-base defect below — rebuild with `--dart-define=API_URL=https://api.eventalogy.com`).
- **Email/mailboxes:** MilesWeb (`INTERNAL_EMAILS.md`, private). Outbox channels: WhatsApp + email; keys pending; SMS off.
- **Secrets:** never commit `.env*`, `.vercel/`, service account JSON, DigiLocker keys, Firebase keys. Local admin credentials: `C:\Users\Admin\.config\eventology\firebase-service-account.json`.
- **Open deployment fix:** vendor web bundle `app-api-base` FAIL (localhost API base) — fix assigned, see §2.

## 5. Repo split plan (proposal only, paused during V2/V3 rollout)

Target repos if/when approved after active work settles:

| Suggested repo | Scope | Deploy |
|---|---|---|
| `eventology-website` | Website checkout (`src/`, static assets, Next config); optionally CI-built Studio bundle instead of committed `public/studio*` | MilesWeb `web-live` (Vercel notes legacy) |
| `eventology-backend` | `eventology_backend/`, MCP package, DB docs/state, Firestore rules/indexes + Firebase config | Cloud Run + Firestore rules/indexes |
| `eventology-app` | `eventology_app/` minus Firebase config files (moved to backend/infra) | App builds (production define `API_URL=https://api.eventalogy.com`) + web bundle |
| `eventology-infra` / docs (optional) | Root README, this register, AGENTS.md, specs, skills/.agents, `INTERNAL_EMAILS.md` (private), `video_studio/`, `automation/` | Docs/automation only |

- Keep existing repo links/releases working until cutover; move history with `git filter-repo`/subtree where practical, not file copies.
- Fix relative-path assumptions when splitting: `firebase.json` paths, `database-info.js` output path (`../../DATABASE_STATE.md`), MCP release tarball links, env/CORS URLs.
- Do not start the split until active worktrees are merged/cleaned and the vendor-app fail/blocked keys are handled.

## 6. Open cleanup items (execute only after approval)

- **PR / branch housekeeping:** #21–#26 are merged; still open cleanup of merged local/remote branches. Confirm push state of local `main` (ahead of `origin/main` at audit; latest local merge `0c78075`).
- **Active WIP — do not clean:** `vendor-manual-onboarding` (manual verification + DigiLocker Coming Soon remake), auto-fix worktree/branch `auto/fix-20270101-193802` (review/patch first).
- **Merged/frozen worktrees:** remove only after owner confirmation; preserve `payments-four-models` `e1192ba` before removing anything. Verify `studio-backend-preview` content is on `main` first.
- **QA follow-ups:** rebuild/redeploy vendor web bundle with `--dart-define=API_URL=https://api.eventalogy.com` to clear `app-api-base` FAIL; add keys when ready for DigiLocker (coming soon/manual for now), WhatsApp and Resend (3 BLOCKED); admin console SKIP stays by design.
- **Docs cleanup:** retire legacy `eventology_web/` and stale website-root `EVENTOLOGY_MASTER_SYSTEM_DOCUMENTATION.md`; fix remaining stale docs (`eventology_app/README.md` old Render URLs, `packages/eventology-mcp/README.md`, `archive/README.md` path, old Render references); update `README.md` active-V2 note (done 1 Jan 2027).
- **Minimal reminder (non-blocking):** runtime `classifyBudgetTier` puts exactly ₹5,00,000 in Tier 3 (`>= 500000`), while seed config labels Tier 2 inclusive; align separately if exact boundary matters.
- Decide whether `ANTIGRAVITY_TASK_QUEUE.md` stays local or is tracked under docs/infra.
- Decide handling of committed Studio build output (`public/studio*`): prefer CI/copy step; never hand-edit.

## 7. Rules for future agents

- **Branch/worktree:** one task = one branch = one worktree; never edit another agent's worktree. Use `<type>/<scope>-<task>` names. Active dirty worktree right now: `vendor-manual-onboarding` — leave it alone.
- **Production Flutter web builds:** always pass `--dart-define=API_URL=https://api.eventalogy.com`; never ship a bundle containing `127.0.0.1:3000` / `localhost:3000` (checked by integration QA `app-api-base`).
- **Automation:** scheduled task `EventalogyQA` runs every 4h with auto-fix worktree branches `auto/fix-<timestamp>`; auto-fix commits stay on the branch for manual review (never auto-merge/push/deploy). Latest report in `automation/reports/LATEST_INTEGRATION_QA.md` / `LATEST_REPORT.md`.
- **Docs routine:** update §1 and §3 registers and §8 log after merges, branch/worktree changes, deploys or gate completions. After DB changes, update `DATABASE_GUIDE.md` and regenerate `DATABASE_STATE.md` with `eventology_backend/scripts/database-info.js --write`. Keep one canonical doc per topic; no secrets in public docs.
- **V2/V3 product guardrails:** mandatory admin approval; verified/admin-approved-only suggestions; planning fee billed to client separately; 100% vendor payout; payment timing gate for work orders; login-gated share links; SMS off; app-only partner registration; DigiLocker stays config-gated/Coming Soon until keys exist.

## 8. Update log

- **1 Jan 2027 (evening IST):** Updated for post-V2/V3 live state: PRs #21–#26 merged/closed; main includes V3 backend (party paid seats/shared AI/work-order AI/payment gate) + PR #23/#25 + self-improve automation; Cloud Run live revision `eventology-backend-00015-l99`; website `origin/ui/website-redesign` @ `431b786` live on MilesWeb `web-live` with DNS cutover to `45.199.139.33` and Studio SSL live; integration QA suite + `EventalogyQA` every 4h with auto-fix worktree branches; vendor app manual verification + DigiLocker Coming Soon remake WIP; added Verified Integration Status (57 checks = 52 PASS, 1 FAIL `app-api-base`, 3 BLOCKED keys, 1 SKIP). Fixed `docs/PLATFORM_V2_API.md` §2 planning fee tiers/boundaries, package fields and payout notes. Docs only.
- **31 Dec 2026 (night IST):** Rewrote this file as the concise active V2 build register in `docs/repo-steward`: baseline `main` @ `477bf8d` (vendor-app-update merged), active worktrees (`platform-backend`, `vendor-app-update`, website `integrate/studio-ux`, research temp doc), V2 feature scope, deployment gates (DB dry-run → apply → state regen → Cloud Run → website MilesWeb web-live after alias/SSL/DNS → app.eventalogy.com web build → smoke; APK deferred, SMS off). No code, branches or worktrees changed.
- **31 Dec 2026 (afternoon IST):** Initial repo audit, branch/worktree/PR inventory and split proposal created in `docs/repo-steward` (base `7779085`), merged to `main` via `c008362`.
