# Eventalogy Repository Organization

> **Living register.** Last updated: **31 Dec 2026 (night IST)** by the docs steward (`docs/repo-steward`).
> This pass registers the **active V2 build**, its feature scope and deployment gates. No code, branches, worktrees or PRs were moved or deleted.
> Update §1 whenever a V2 branch, worktree, merge or gate changes; add a dated line to §6.

## 1. Active V2 build register (31 Dec 2026)

### 1.1 Baseline and repo shape

- **Core baseline:** `main` @ **`477bf8d`** (`feat(partner): wire vendor verification, event chat and margin split`) — includes the merged `vendor-app-update` work. Both V2 code worktrees below start from `477bf8d`.
- **During this pass:** `main` and `origin/main` advanced by one commit to **`bde4eb6`** (`chore(v2-db): add idempotent script for new canonical categories, services and planning fee config`). That is the V2 DB seed script; it is additive and does not change the V2 worktree baseline.
- **Website checkout:** `D:\Projects\Eventology-Website` is still a second local checkout (worktree) of this repo on the website branch line, not a separate GitHub repo yet.
- **One repo, multiple worktrees:** main checkout `D:\Projects\Eventology` holds core app/backend; agent worktrees live under `C:\Users\Admin\.local\share\opencode\worktree\8ba6fa\`.

### 1.2 Active workstreams and worktrees

| Workstream | Location | Branch / commit | Owner / state |
|---|---|---|---|
| **Backend V2** | `...\worktree\8ba6fa\platform-backend` | `feat/platform-backend-v2` @ `477bf8d` | Backend V2 agent; active WIP, based on `477bf8d`. Do not merge or clean until ready. |
| **Vendor app V2** | `...\worktree\8ba6fa\vendor-app-update` | `feat/vendor-app-update` @ `477bf8d` | Vendor app V2 agent; active WIP, based on `477bf8d`. |
| **Web V2** | `D:\Projects\Eventology-Website` (primary checkout) + worktree `studio-chat-flow` | `integrate/studio-ux` @ `50a9da8` (worktree `feat/studio-chat-first-flow`) | Web V2 agent; active integration branch on the website checkout. |
| **V2 research temp doc** | Temporary research notes (not tracked in git) | n/a | Working input for V2 design only; fold settled decisions into tracked docs/specs, never commit the temp copy. |
| **Docs & Git steward** | `...\worktree\8ba6fa\docs-steward` | `docs/repo-steward` | This register update. |

**Other existing worktrees (frozen; keep until cleanup is approved):** `agents-20-verify` (`feat/agents-20-verify` @ `b077e2c`), `competition-deck` (`docs/competition-deck` @ `883d9cc`), `payments-four-models` (detached `e1192ba`, has unique commits not on `main`), `studio-backend-preview` (detached `ac8db8a`), `studio-3d-assets` (`feat/studio-3d-reference-assets` @ `84e253b`, already merged into `integrate/studio-ux` via `bb91924`), `studio-web` (`feat/studio-subdomain-flow` @ `51b59ff`), `web-competition` (`feat/competition-disclosures` @ `b692059`).

### 1.3 V2 feature scope summary

- **Partner onboarding / KYC:** DigiLocker-based KYC; provider API keys are deferred to later. Partner onboarding/registration happens in the app only.
- **Partner inventory:** bulk import via CSV/XLSX plus in-app item entry.
- **Admin approvals:** every partner/service listing needs mandatory admin approval before it goes live.
- **Client-supplied partner leads:** clients can suggest/lead partners they already know.
- **Suggestions rule:** only verified and admin-approved partners can be suggested to clients.
- **Pricing and payouts:** tier-based **one-time planning fee** billed to the client; vendors receive **100% payout** (the 20% vendor cut is removed).
- **Dynamic work orders:** vendor quote acceptance + owner pricing approval; any price delta is added to the unpaid or final instalment.
- **Family planning:** in-app family party planning rooms.
- **Share links:** work-order share links, gated behind login.
- **Notifications:** WhatsApp + email outbox; **SMS is not enabled**.
- **`/partner` redesign:** no web forms; registration and onboarding run through the app only.
- **Studio:** multiple 2D options leading to a 3D view-only experience with tier gating; richer 2D/3D asset library.

### 1.4 Deployment gates checklist

Execute in order after V2 work is reviewed:

- [ ] **Merge worktrees:** land `platform-backend` (`feat/platform-backend-v2`), `vendor-app-update` (`feat/vendor-app-update`) and the website `integrate/studio-ux` work onto the agreed release branches; resolve conflicts.
- [ ] **Automated checks:** backend tests + typecheck; website `tsc` / production build; Flutter `analyze` + tests.
- [ ] **DB seed script:** run the new V2 seed (`apply_v2_database_changes.js`) in **dry-run** mode first, review output, then run with **`--apply`**.
- [ ] **Refresh DB state:** regenerate `DATABASE_STATE.md` with `eventology_backend/scripts/database-info.js --write`.
- [ ] **Backend deploy:** release to **Google Cloud Run** (`eventology-backend`, `api.eventalogy.com`).
- [ ] **Website deploy:** build the website and run the **MilesWeb web-live deploy** only after the Studio alias, SSL certificate and DNS are in place. (Vercel project/config notes remain until cutover is confirmed.)
- [ ] **Vendor app web deploy:** build the Flutter web app and publish to **`app.eventalogy.com`**.
- [ ] **Live smoke tests:** marketing site, Studio routes, API health/auth/webhooks, vendor app login/flows, WhatsApp/email outbox (no SMS).

**Deferred / disabled for this V2 release:** Android APK build is deferred; SMS is not enabled; DigiLocker keys come later (keep the integration behind config).

## 2. Repo map and deployment facts

### 2.1 Main checkout (`D:\Projects\Eventology`)

| Path | What it is | Notes |
|---|---|---|
| `eventology_app/` | Flutter multiplatform app (`lib/`, `test/`, platform folders, Firestore rules/indexes) | Vendor/client app; web build serves `app.eventalogy.com` |
| `eventology_backend/` | Node/TypeScript Express API, agents, payments, scripts, `Dockerfile` | Live on Cloud Run as `eventology-backend` |
| `README.md`, `REPO_ORGANIZATION.md`, `AGENTS.md` | Overview, this register, agent rules | Active docs |
| `DATABASE_GUIDE.md`, `DATABASE_STATE.md` | Firestore schema/changelog and generated live counts | Firestore `eventalogy-p1` / named DB `user-data`, region `asia-south1`; never use `(default)` |
| `architecture_specifications/`, `archive/` | Active specs; historical docs and retired code/configs | Archive is history only, not deployed |
| `packages/eventology-mcp/`, `skills/eventology-planner/`, `.agents/` | MCP bridge, planner skill, shared agent skills | Keep tracked |
| `video_studio/`, `eventology_web/` | Standalone video scripts/assets; legacy 12-file Next.js skeleton | Not app runtime; website work belongs in `D:\Projects\Eventology-Website` |
| `INTERNAL_EMAILS.md` | Internal MilesWeb mailbox guide | Private repo only; never publish |
| `firebase.json`, `.firebaserc` | Firebase project `eventalogy-p1`; rules/indexes under `eventology_app/` | Moving folders requires updating relative paths |
| `ANTIGRAVITY_TASK_QUEUE.md` | Antigravity prompt queue | Untracked in main checkout only |
| `.kilo/`, `data_audit/`, `node_modules/` | Local/generated | Never commit |

### 2.2 Website checkout (`D:\Projects\Eventology-Website`, `integrate/studio-ux`)

| Path | What it is | Notes |
|---|---|---|
| `src/` | Next.js 15 App Router pages, API proxies, Studio host middleware | Marketing site + Studio web routes |
| `public/studio/`, `public/studio-preview/` | Compiled Flutter web Studio bundles | Generated from `eventology_app`; don't hand-edit |
| `public/brand-deck/`, `public/images/`, `public/past-work/`, `public/partners/` | Static marketing assets | Keep with website |
| `README.md`, `package.json`, `vercel.json`, `next.config.ts` | Website docs and build/deploy config | Contains older Vercel notes; V2 gate uses MilesWeb web-live after alias/SSL/DNS |
| `.next/`, `node_modules/`, `.vercel/`, `.env*` | Local build/env | Never commit |

### 2.3 Live infrastructure facts

- **Backend:** Google Cloud Run service `eventology-backend`, project `eventalogy-p1`, region `asia-southeast1`, domain `api.eventalogy.com`.
- **Firestore:** project `eventalogy-p1`, database `user-data`, region `asia-south1`.
- **Website / Studio:** website checkout built and deployed per §1.4 (MilesWeb web-live after Studio alias/SSL/DNS); Studio routes exist under `studio.eventalogy.com`.
- **Vendor app web:** `app.eventalogy.com`.
- **Email/mailboxes:** MilesWeb (`INTERNAL_EMAILS.md`, private). Outbox for V2: WhatsApp + email only; SMS off.
- **Secrets:** never commit `.env*`, `.vercel/`, service account JSON, DigiLocker keys, Firebase keys. Local admin credentials: `C:\Users\Admin\.config\eventology\firebase-service-account.json`.

## 3. Repo split plan (proposal only, paused during V2)

Target repos if/when approved after V2 settles:

| Suggested repo | Scope | Deploy |
|---|---|---|
| `eventology-website` | Website checkout (`src/`, static assets, Next config); optionally CI-built Studio bundle instead of committed `public/studio*` | MilesWeb/Vercel as decided at cutover |
| `eventology-backend` | `eventology_backend/`, MCP package, DB docs/state, Firestore rules/indexes + Firebase config | Cloud Run + Firestore rules/indexes |
| `eventology-app` | `eventology_app/` minus Firebase config files (moved to backend/infra) | App builds + web bundle |
| `eventology-infra` / docs (optional) | Root README, this register, AGENTS.md, specs, skills/.agents, `INTERNAL_EMAILS.md` (private), `video_studio/` | Docs only |

- Keep existing repo links/releases working until cutover; move history with `git filter-repo`/subtree where practical, not file copies.
- Fix relative-path assumptions when splitting: `firebase.json` paths, `database-info.js` output path (`../../DATABASE_STATE.md`), MCP release tarball links, env/CORS URLs.
- Do not start the split until V2 is deployed and the active worktrees are merged/cleaned.

## 4. Open cleanup items (execute only after approval)

- Decide fate of frozen worktrees in §1.2; preserve `payments-four-models` `e1192ba` before removing anything.
- Push/confirm `main` history and closed/merged PR housekeeping on GitHub.
- Decide whether `ANTIGRAVITY_TASK_QUEUE.md` stays local or is tracked under docs/infra.
- Retire legacy `eventology_web/` and the stale website-root `EVENTOLOGY_MASTER_SYSTEM_DOCUMENTATION.md`; fix stale docs (Render references, `eventology_app/README.md` API URL, `packages/eventology-mcp/README.md`, `archive/README.md` path).
- Decide handling of committed Studio build output (`public/studio*`): prefer CI/copy step; never hand-edit.

## 5. Rules for future agents

- **Branch/worktree:** one task = one branch = one worktree; never edit another agent's worktree. Use `<type>/<scope>-<task>` names.
- **V2 work:** stay in the assigned worktree (`platform-backend`, `vendor-app-update`, website checkout, or docs-steward); docs stewardship edits only docs files.
- **Docs routine:** update §1 registers and §6 log after merges, branch changes or gate completion. After DB changes, update `DATABASE_GUIDE.md` and regenerate `DATABASE_STATE.md` with `--write`. Keep one canonical doc per topic; no secrets in public docs.
- **V2 product guardrails:** mandatory admin approval; verified/admin-approved-only suggestions; planning fee billed to client; 100% vendor payout; login-gated share links; SMS off; app-only partner registration.

## 6. Update log

- **31 Dec 2026 (night IST):** Rewrote this file as the concise active V2 build register in `docs/repo-steward`: baseline `main` @ `477bf8d` (vendor-app-update merged), active worktrees (`platform-backend`, `vendor-app-update`, website `integrate/studio-ux`, research temp doc), V2 feature scope, deployment gates (DB dry-run → apply → state regen → Cloud Run → website MilesWeb web-live after alias/SSL/DNS → app.eventalogy.com web build → smoke; APK deferred, SMS off). No code, branches or worktrees changed.
- **31 Dec 2026 (afternoon IST):** Initial repo audit, branch/worktree/PR inventory and split proposal created in `docs/repo-steward` (base `7779085`), merged to `main` via `c008362`.
