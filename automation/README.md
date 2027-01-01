# Eventalogy Automation — QA, Architect Benchmark & Self-Improvement Loop

This folder is a self-contained Node 22 (ESM) harness that:

1. **Visits every platform** — public website, client Studio, partner/vendor app, admin API gates — and runs HTTP + headless Chrome smoke tests (`run-platform-qa.mjs`).
2. **Tests every live integration end-to-end** — planning-fee tiers, auth gates, demo admin access, website/Studio/vendor-app deployment state, optional DigiLocker/WhatsApp/Resend config status — with a dedicated breakpoint report (`run-integration-qa.mjs`).
3. **Benchmarks AI event plans** from the design API (or saved fixtures) against architect / event-planner standards for large events (`run-architect-benchmark.mjs`).
4. **Records faults** as JSON + Markdown and **supports a recurring self-improvement loop** (`run-automation.mjs` + `feedback-loop.mjs`) that runs multiple times a day, re-tests, and can prepare (and optionally ask `opencode` to apply) fixes in a dedicated worktree/branch.

> **Not LLM weight training.** This is continuous evaluation + fix automation. The benchmark never trains or fine-tunes a model. When a plan fails, the failing plan is kept as a fixture and becomes a regression test over time.

---

## Requirements

- Node.js 22+ (uses global `fetch`, `node --test`, ESM)
- Google Chrome installed at the standard path, or set `CHROME_PATH`
- Install the single dependency (`playwright-core`) **inside `automation/` only**:

```powershell
cd automation
npm install
```

`backend` / website / Flutter dependencies are not touched. `node_modules/` and `reports/` are gitignored.

---

## Quick start

```powershell
cd automation

npm test                              # unit tests (scoring + integration helpers + automation/wrapper/loop) (node --test)
npm run qa                            # platform smoke tests  -> reports/LATEST_QA.md
npm run integration-qa                # integration QA suite -> reports/LATEST_INTEGRATION_QA.md
npm run benchmark                     # architect benchmark  -> reports/LATEST_BENCHMARK.md
npm run all                           # all three + merged report -> reports/LATEST_REPORT.md
npm run auto-fix                      # merged report + FIX_PROMPT.md (+ optional opencode in auto/fix worktree)
npm run daily-summary                 # regenerate reports/DAILY_SUMMARY.md from history
node run-automation.mjs               # merged report + history + daily summary (same as npm run all)
```

Useful flags:

| Script | Flags |
|---|---|
| `run-platform-qa.mjs` | `--no-browser` (skip Chrome, API checks only) |
| `run-integration-qa.mjs` | `--no-browser` (skip Chrome, HTTP checks only), `--include-ai` (also call live planner-help LLM; off by default to save AI quota), `--offline` (force offline skip) |
| `run-architect-benchmark.mjs` | `--offline` (no network, fixtures only), `--ids=WR-200-HALL,SAN-250` (subset), `--live-ids=...` (override live briefs), `--all-live` (generate all briefs through API) |
| `run-automation.mjs` | `--auto-fix`, `--no-auto-fix`, `--no-invoke`, `--offline`, `--skip-qa`, `--skip-integration`, `--skip-integration-qa`, `--skip-benchmark`, `--no-browser`, `--daily-summary` |
| `feedback-loop.mjs` | `--no-invoke`, `--in-place` / `--no-worktree` (legacy: edit repo directly instead of a temporary worktree), `--timeout-ms=900000` |

Exit codes are meaningful: `0` = all checks passed / no error faults (also used when a run is skipped because another run holds the lock, or for `--daily-summary`), `1` = failures found (reported, not thrown), `2` = harness/config crash or orchestrator error, `124` = wrapper hard timeout (node killed and reported).

---

## Environment variables

All variables are optional. Missing URLs fall back to production defaults; missing credentials simply skip authenticated checks (recorded as `SKIP`, not failure).

| Variable | Default / meaning |
|---|---|
| `EVENTOLOGY_WEB_URL` | `https://eventalogy.com` |
| `EVENTOLOGY_STUDIO_URL` | `https://studio.eventalogy.com` |
| `EVENTOLOGY_APP_URL` | `https://app.eventalogy.com` |
| `EVENTOLOGY_API_URL` | `https://api.eventalogy.com` |
| `LOCAL_WEB_URL` | optional local website URL to also smoke-test |
| `EVENTOLOGY_ADMIN_URL` | optional admin web console URL (admin API gates are always tested) |
| `CHROME_PATH` | Chrome executable; default `C:\Program Files\Google\Chrome\Application\chrome.exe` (with fallbacks) |
| `TEST_USER_EMAIL`, `TEST_USER_PASSWORD`, `FIREBASE_API_KEY` | optional demo account for Firebase REST sign-in + authenticated API checks and live plan generation. Read from env or `eventology_backend/.env` (or `EVENTOLOGY_BACKEND_ENV_FILE`), **never printed or written to reports** |
| `EVENTOLOGY_BACKEND_ENV_FILE` | optional override path for the backend `.env` (useful when running from a git worktree) |
| `EVENTOLOGY_QA_TIMEOUT_MS` | HTTP timeout, default `15000` |
| `EVENTOLOGY_QA_BROWSER_TIMEOUT_MS` | navigation timeout, default `30000` |
| `EVENTOLOGY_QA_NO_BROWSER` | `1` = skip browser checks |
| `EVENTOLOGY_QA_HEADED` | `1` = show Chrome window (debugging) |
| `EVENTOLOGY_INTEGRATION_INCLUDE_AI` | `1` = same as `--include-ai` for the integration suite (off by default to preserve AI quota) |
| `EVENTOLOGY_QA_OFFLINE` | `1` = same as `--offline` for the integration suite (skip all network checks, exit 0) |
| `EVENTOLOGY_CLOUD_RUN_SERVICE`, `EVENTOLOGY_GCP_PROJECT`, `EVENTOLOGY_CLOUD_RUN_REGION`, `GCLOUD_BIN` | optional overrides for the Cloud Run env-var-name check (defaults: `eventology-backend`, `eventalogy-p1`, `asia-southeast1`, gcloud on PATH/standard install) |
| `EVENTOLOGY_BENCHMARK_OFFLINE` | `1` = fixtures only, no network |
| `EVENTOLOGY_BENCHMARK_IDS` | comma list to evaluate only some benchmarks |
| `EVENTOLOGY_BENCHMARK_LIVE_IDS` | comma list of briefs to generate live (default list `WR-200-HALL,CORP-THEATRE-300,EXPO-1200,FEST-5000`, capped by `EVENTOLOGY_BENCHMARK_MAX_LIVE`), `all`, or `none`. Benchmarks not generated live use saved fixtures and are labelled `fixture` |
| `EVENTOLOGY_BENCHMARK_MAX_LIVE` | cap on live briefs per run (default `2` -> `WR-200-HALL,CORP-THEATRE-300`; `0` = no cap). `--all-live` and explicit `--live-ids` bypass the cap. Keeps scheduled runs short |
| `EVENTOLOGY_BENCHMARK_ALL_LIVE` | `1` = generate every brief live |
| `EVENTOLOGY_BENCHMARK_TIMEOUT_MS` | per-brief live generation HTTP timeout (default `30000`) |
| `EVENTOLOGY_RUN_TIMEOUT_MINUTES` | wrapper/orchestrator run budget (wrapper default `25`; wrapper passes `timeout - 1` minutes to node; default orchestrator budget `24`) |
| `EVENTOLOGY_AUTO_FIX` | `1` = same as `--auto-fix` |
| `EVENTOLOGY_AUTO_FIX_INVOKE` | `0` = write `FIX_PROMPT.md` only, never invoke `opencode` |
| `EVENTOLOGY_AUTO_FIX_TIMEOUT_MS` | max time for an `opencode run` attempt (default `900000` = 15 min; also capped by remaining run budget) |
| `EVENTOLOGY_AUTO_FIX_WORKTREE` | `0` = legacy in-place mode (edits the current checkout, leaves changes uncommitted). Default is a dedicated worktree/branch |
| `EVENTOLOGY_AUTO_FIX_WORKTREE_ROOT` | where auto-fix worktrees are created (default `%TEMP%\opencode` -> `C:\Users\<you>\AppData\Local\Temp\opencode`) |
| `EVENTOLOGY_OPENCODE_BIN` | override the `opencode` executable name/path (default `opencode`) |
| `EVENTOLOGY_SKIP_INTEGRATION` | `1` = skip optional integration QA even if `automation/run-integration-qa.mjs` exists |

Use `EVENTOLOGY_BACKEND_ENV_FILE=D:\Projects\Eventology\eventology_backend\.env` when running from a worktree that has no `.env`.

---

## 1. Platform QA (`run-platform-qa.mjs`)

HTTP/API checks (no auth unless noted):

- `GET /health` → 200 healthy.
- `GET /api/payments/planning-fee?eventValue=250000` → `planningFee: 9999` (`threeDMode` recorded, optional).
- `GET /api/public/packages` → every package includes `planningFee` and `threeDMode`.
- `GET /api/public/partners/suggestions?type=vendor&limit=5` → empty or only `verified: true` approved/active items.
- `GET /api/design/shared/<invalid-token>` → 404.
- `GET /api/work-orders/shared/<invalid-token>` without auth → 401 (login-gated).
- `GET /api/admin/partners` and `/api/admin/partner-leads` without auth → 401/403.
- With demo credentials: Firebase REST sign-in, then both admin endpoints with Bearer token. A 401/403 for a non-admin demo user is recorded as `WARN` (not a failure, not a pass).

Headless Chrome checks (graceful `SKIP` if Chrome or URL is unreachable):

- **Public website home** loads with title + content.
- **`/partner`** has **zero** `form`/`input`/`textarea`/`select` elements, at least one CTA link to `app.eventalogy.com`, and sections + FAQ exist.
- **`/app`** loads.
- **Studio** lands on login/sign-in (password/sign-in form) and does **not** show an anonymous planner canvas.
- **App (`app.eventalogy.com`)** loads a login UI or vendor/partner shell.
- **Admin console** browser check runs only if `EVENTOLOGY_ADMIN_URL` is set.
- **`LOCAL_WEB_URL`** home check runs only if set.

Evidence: console errors, page errors, failed requests and HTTP ≥400 responses are captured per page. Failure screenshots go to `automation/reports/screenshots/` (gitignored). Outputs: `reports/platform-qa.json` + `reports/LATEST_QA.md`.

---

## 2. Integration QA (`run-integration-qa.mjs`)

Continuous tester for every integration surface, with a breakpoint report at `reports/LATEST_INTEGRATION_QA.md` + `reports/integration-qa.json` (including an actionable `faults[]` array consumed by the loop/auto-fix prompt).

**Backend live API**

- `GET /health` healthy.
- Planning fee for all 3 tiers: event value 1,00,000 → `4999` / `threeDMode:"none"`; 2,50,000 → `9999` / `"optional"`; 6,00,000 → `19999` / `"included"`, plus boundary values 199999/200000/499999/500000.
- `/api/public/packages` (`planningFee` + `threeDMode` on every package), `/api/public/categories` (id + name), `/api/public/partners/suggestions` (verified + approved + active only, limit respected).
- Invalid preview token `/api/design/shared/<bad>` → 404; shared work-order token unauth → 401.
- Auth gates (401/403 without token): party mine, work-orders mine/list, partner me/inventory/DigiLocker status, partner-leads mine, admin partners/partner-leads/outbox, design list, notifications delivery-status, planner-help POST.
- Demo account sign-in via Firebase REST (credentials from env/backend `.env`, token kept in memory): authenticated planning-fee via API **and** website `/api/studio` proxy, `/api/party/mine`, `/api/work-orders/mine`, `/api/partner-leads/mine`, `/api/design`, `/api/partner/inventory`, `/api/partner/me` (404 `PARTNER_NOT_FOUND` is valid for non-partner demo accounts), notifications status, DigiLocker status, and admin endpoints `/api/admin/partners`, `/api/admin/partner-leads`, `/api/admin/notifications/outbox` (401/403 for a non-admin demo user is `WARN`, not a fail). Optional live `planner-help` LLM call only with `--include-ai`.

**Public website**

- Home loads, `/app` loads, `/partner` has zero `form/input/select/textarea`, a CTA link to `app.eventalogy.com`, sections + FAQ.
- `/work-order/test-token` shows login UI and no order details before sign-in; `/studio/3d` redirects (3xx) to the Studio host; Studio 3D route exposes no public `.glb/.gltf`/export links; website `/api/studio/*` proxy rejects anonymous calls (401).

**Studio, vendor app, admin**

- `studio.eventalogy.com` serves the app over HTTPS (TLS valid), lands on login with no anonymous planner canvas, `/login` renders email/password form; optional browser demo login (`studio-e2e-login`) reaches the planner without logging credentials.
- `app.eventalogy.com` loads the new Partner login (Flutter web, `#/login`, title "Eventalogy Partner"); `main.dart.js` bundle labels checked for DigiLocker / Work Orders / Inventory / Onboarding, with byte size + `Last-Modified` recorded (`app.dart.js` is reported as an HTML SPA fallback, not a JS bundle). `app-api-base` fails if the production bundle still calls dev `http://127.0.0.1:3000` / `localhost:3000` (missing Flutter `--dart-define` API base URL at build time).
- Admin API gates + demo admin access; browser admin console only when `EVENTOLOGY_ADMIN_URL` is set, otherwise the report notes that admin tabs live inside the Partner app (`app.eventalogy.com`).

**Deployment snapshot (old Vercel vs new MilesWeb)**

Every run records timestamp, DNS IPs, `Server` header, HTTP status and build signals per domain, then classifies website as `old-build-on-vercel`, `new-build-on-vercel`, `new-build-on-milesweb`, `mixed-build-on-*`, etc. A final probe re-checks hosts and flags `cutoverObserved` when a DNS/deploy cutover changes servers mid-run.

**Optional integrations / config status**

Reads Cloud Run env var **names only** (never values; `gcloud run services describe ... --format=json`) plus runtime flags (`channels.*.configured`, `digilocker/status`). Missing keys are status `BLOCKED` (not failures):

| Integration | Required env names (current status blocked) |
|---|---|
| DigiLocker partner KYC | `DIGILOCKER_CLIENT_ID`, `DIGILOCKER_CLIENT_SECRET`, `DIGILOCKER_REDIRECT_URI` — coming soon by product decision |
| WhatsApp outbox | `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` |
| Email (Resend) | `RESEND_API_KEY`, `EMAIL_FROM` (or `NOTIFICATION_EMAIL_FROM`) |

**Statuses & exit code**

- `PASS`, `FAIL` (real code/integration breakpoint → exit code 1), `WARN` (advisory), `SKIP` (optional/browser/offline not run), `BLOCKED` (missing optional integration keys → never fails the run).
- `--offline` / unreachable network → all checks skipped, exit 0. Exit 2 only on harness crash.
- Cross-checked API contract failures are listed under "API contract mismatches" with URL/status/body snippet (secrets redacted).
- When run by `run-automation.mjs`, its `faults[]`/checks flow into the merged report, `FIX_PROMPT.md` and auto-fix; `run-automation.mjs` passes `--no-browser` through when requested.

---

## 3. Architect benchmark (`run-architect-benchmark.mjs`)

### Benchmark library

`benchmarks/architect-benchmarks.json` has 14 presets derived from the 31 Dec 2026 research report (`floorplan_research_2026-12-31.md`, sections 1.5, 2.1–2.5, 4, 7.2, 8):

`WR-200-HALL`, `WR-240-HANGAR`, `WR-400-HANGAR`, `WR-200-LAWN-TENT` (wedding open ground), `SAN-250`, `MEH-120`, `CORP-THEATRE-300`, `CORP-CLASS-120`, `EXPO-1200`, `BDAY-60`, `CONCERT-1000-IN`, `FEST-5000`, `CAMPUS-1500`, `JOBFAIR-1000`.

Each preset declares: room footprint, exits, expected area per guest, occupant-load factor and basis, capacity target, minimum exit count/width, aisle minimum/recommended width, event value + expected planning-fee tier/3D mode, and weighted object requirements (stage size/height, table count, seats, dance-floor area, buffet/bar length, generator, toilets, tents, booths, FOH, LED wall, food stalls, etc.).

### Where plans come from

- If demo credentials exist and the brief is in the live set (default list of 4 capped to 2 live briefs by `EVENTOLOGY_BENCHMARK_MAX_LIVE=2`: `WR-200-HALL`, `CORP-THEATRE-300`), the runner signs in via Firebase REST and calls `POST {API}/api/design/generate`, then labels the result `api`.
- Briefs not generated live use saved fixtures in `fixtures/plans/live-<ID>.json`, labelled `fixture` with capture metadata.
- If live generation fails, the runner records an `API_GENERATION_FAILED` error fault and falls back to a fixture if one exists (never fakes a pass).
- Offline mode (`--offline` / `EVENTOLOGY_BENCHMARK_OFFLINE=1`) skips all network calls; the tier-gating factor is then marked `skipped` and weights are normalised (score is out of 90 available).

### Scoring (0–100)

| Factor | Weight | What it checks |
|---|---:|---|
| Area & capacity | 20 | m²/guest vs report minimum/recommended; capacity provided vs target + guest count; room/openSky/guestCount match the brief; both guest-count and area-based occupant loads computed |
| Required objects & densities | 25 | weighted requirements per preset: presence, count, seats, stage dimensions/height, dance-floor/buffet/booth area, buffet/bar line length |
| BOM / count consistency | 15 | BOM exists; billable objects vs BOM quantities; linked chair BOM covers table seats; `seatedCapacity` matches object seats; line totals = qty × price |
| Validation & egress | 20 | exit count, total clear width, per-exit minimum, leave-one-out ≥ 50%; backend validation issues; **independent** geometry check (bounds, overlaps, blocked aisles, blocked exit clearances); aisle width vs standard |
| Text completeness | 10 | schema/units/origin, room area consistency, title, safety disclaimer, assumptions, warnings, review flag, exit/aisle metadata, audit fields, labels |
| Tier / 3D gating | 10 | `/api/payments/planning-fee?eventValue=...` returns expected tier, planning fee and `threeDMode` (5/3/2 points). HTTP failure is an error fault; unreachable/offline is skipped |

**Pass gate:** zero `error`-severity faults (warnings do not block but reduce score). Grades: A ≥ 90, B ≥ 75, C ≥ 60, D ≥ 45, F < 45. Every fault carries an actionable message, affected benchmark(s), recommended fix and relevant code files; `topFaults` aggregates them by code. Outputs: `reports/benchmark.json` + `reports/LATEST_BENCHMARK.md`.

### Fixtures & unit tests

- `fixtures/plans/wr-200-pass.json` — hand-built passing example (not live output) mirroring WR-200-HALL; **must score 100/100**.
- `fixtures/plans/wr-200-fail.json` — deliberately broken example; **must fail** with actionable faults.
- `fixtures/plans/live-<ID>.json` — sanitized live responses captured once per benchmark (identifiers removed), used for offline runs and as labelled fallbacks.
- `tests/scoring.test.mjs` — 17 `node --test` tests covering standards math, occupant loads, geometry, requirements, BOM, text, tier gating, fail/pass scoring and fault aggregation.

To add a regression: drop a failing plan JSON in `fixtures/plans/`, add an assertion in `tests/scoring.test.mjs`, and it runs on every `npm test`.

---

## 4. Self-improvement loop (`run-automation.mjs` + `feedback-loop.mjs`)

`run-automation.mjs`:

1. Runs platform QA, integration QA (`automation/run-integration-qa.mjs`; reads `reports/integration-qa.json` / `LATEST_INTEGRATION_QA.md`, with generic fallback), and the benchmark as child processes with budget-aware timeouts.
2. Merges results into `reports/latest-report.json` and `reports/LATEST_REPORT.md` with failure count, merged top faults, recommended code areas, regression fixtures, a **What changed since last run** delta section and a **Needs attention** section. Also writes `reports/DAILY_SUMMARY.md` (last 24 h runs, auto-fix branches/patches, handoffs).
3. Saves history to `reports/history/YYYYMMDD-HHmmss.json` (gitignored).
4. Holds `reports/.automation.lock` for the whole run so overlapping runs exit `0` with a skip message instead of stacking.
5. When failures exist **and** `--auto-fix` / `EVENTOLOGY_AUTO_FIX=1`:
   - writes `reports/FIX_PROMPT.md` with exact faults, evidence, relevant files, tests to run and acceptance criteria;
   - **Git guard:** only uncommitted changes to **tracked** files block invocation (`git status --porcelain --untracked-files=no`). Untracked files such as `ANTIGRAVITY_TASK_QUEUE.md` and gitignored `reports/` never block auto-fix;
   - if the `opencode` CLI is available (`--no-invoke` / `EVENTOLOGY_AUTO_FIX_INVOKE=0` disables), runs once per run:
     `opencode run --agent build "Read automation/reports/FIX_PROMPT.md and fix ..."` inside a **dedicated temporary git worktree** on a new branch `auto/fix-<timestamp>` created from current HEAD (default under `%TEMP%\opencode\automation-fix-<timestamp>`). The main checkout stays untouched and clean. `node_modules` folders are junction-linked into the worktree so tests can run;
   - after `opencode` finishes, the orchestrator commits any remaining changes on that branch (subject starts with `chore(auto-fix): ...`), or keeps commits the agent already made on the branch, and writes a reviewable patch to `reports/auto-fix-<timestamp>.patch` plus branch/commit/diffstat/changed-file list in `reports/auto-fix-result.json` and the merged report;
   - if there are no changes, the worktree and branch are cleaned up automatically;
   - **Guards:** max 1 attempt per run, hard timeout (default 15 min, capped to remaining run budget) killing the whole process tree, never merges, never pushes, never deploys, never edits the main checkout. Timeouts/failures preserve the worktree for debugging and record its path + cleanup command.
6. Review/merge workflow (manual): read `reports/auto-fix-<timestamp>.patch`, inspect branch `auto/fix-<timestamp>`, run `cd automation; npm test` and the backend tests from `FIX_PROMPT.md`, then merge manually: `git merge --no-ff auto/fix-<timestamp>` (or `git apply reports/auto-fix-<timestamp>.patch`). Clean up with the `cleanupHint` command in `auto-fix-result.json`.
7. Exit code reflects remaining failures (`1`) or orchestrator errors (`2`).

**Scope / handoffs:** the auto-fix worktree is the Eventology main repo only, so `eventology_backend/` and `automation/` faults can be fixed there. The public website lives in the separate repo `D:\Projects\Eventology-Website`; the Flutter app is `eventology_app/`. The prompt tells the agent NOT to edit the wrong repo or the main checkout and instead write ready-to-use handoff prompts to `automation/reports/HANDOFF_PROMPTS.md`, which the orchestrator copies to `reports/auto-fix-<timestamp>-handoff.md`.

**Integration QA:** `automation/run-integration-qa.mjs` is part of this repo. `run-automation.mjs` runs it automatically (passing `--no-browser` when requested; `--skip-integration` / `EVENTOLOGY_SKIP_INTEGRATION=1` skips it) and its faults (JSON `faults` array, `checks` with `fail`/`warn`, or summary-only fallback) flow into the merged report, `FIX_PROMPT.md` and auto-fix, with integration-specific recommended files and handoff notes. If the script is ever absent, the report notes it as optional.

`feedback-loop.mjs` can also be run standalone after an orchestrator run: `node automation/feedback-loop.mjs [--no-invoke]` (default worktree mode).

---

## 5. Recurring schedule (6×/day)

### Windows (Task Scheduler)

```powershell
# Register: every 4 hours (~6 runs/day), first run in 2 minutes, 25 min wrapper timeout,
# logs to automation/reports/schedule.log + per-run files in reports\logs\ and reports\runs\
powershell -ExecutionPolicy Bypass -File automation\install-schedule.ps1

# With auto-fix prompt + opencode invocation (in auto/fix-* worktree) and an immediate test run
powershell -ExecutionPolicy Bypass -File automation\install-schedule.ps1 -AutoFix -RunNow

# Custom interval / timeout / node path / task name
powershell -ExecutionPolicy Bypass -File automation\install-schedule.ps1 -IntervalHours 6 -TimeoutMinutes 25 -NodePath "C:\nvm4w\nodejs\node.exe" -TaskName "EventalogyQA"

# Optional: run whether the user is logged on or not (S4U principal; needs Administrator)
powershell -ExecutionPolicy Bypass -File automation\install-schedule.ps1 -AutoFix -RunWhetherLoggedOn

# Remove
powershell -ExecutionPolicy Bypass -File automation\install-schedule.ps1 -Uninstall
```

The task runs `powershell.exe -NoLogo -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File automation\run-scheduled.ps1 -NodePath <node> -TimeoutMinutes 25 [-AutoFix]`, which invokes `node automation\run-automation.mjs` with a hard timeout guard, a lock file (`reports\.scheduler.lock`) and UTF-8 logs:

- `reports\schedule.log`: live human-readable log (header, streamed stdout/stderr, exit footer).
- `reports\logs\<stamp>.stdout.log` / `.stderr.log`: raw per-run OS-redirected output (UTF-8, written directly by the child so nothing buffers forever).
- `reports\runs\run-<stamp>.start.json` / `.end.json`: run start/end records with pid, args, exit code, duration, timeout flag.
- On timeout the wrapper kills the whole process tree (`taskkill /PID <pid> /T /F`) and exits `124`.
- Task settings enable start on batteries, do not stop on battery/idle changes, and set the Windows execution limit to wrapper timeout + 5 min. `install-schedule.ps1` uses an interactive-token principal by default (works without admin); `-RunWhetherLoggedOn` uses S4U and needs an elevated shell.

**Reliability note (2027-01-01 17:37 failure):** the old task action was a manually started `InteractiveToken` PowerShell run using `*>>` pipeline redirection (buffered, header-only log) and returned `0xC000013A` (`STATUS_CONTROL_C_EXIT`) because the console process was terminated mid-run (e.g. stopped task/console close; Windows Task Scheduler operational log had no event for that manual run). The old task XML also stopped on battery/idle changes and had a 2 h limit, and had no run-start/end records. The wrapper now avoids PowerShell pipeline buffering, survives console/close issues (non-interactive hidden child + OS redirect + S4U option), kills runaway runs at 25 min, and the Node loop has its own lock + budget.

After pulling these automation changes into the main repo, re-register the real task (path for the main repo):

```powershell
powershell -ExecutionPolicy Bypass -File D:\Projects\Eventology\automation\install-schedule.ps1 -AutoFix
# optional immediate test run (or use -RunNow above):
Start-ScheduledTask -TaskName EventalogyQA
Get-ScheduledTask -TaskName EventalogyQA | Get-ScheduledTaskInfo
```

Check status with `Get-ScheduledTask -TaskName EventalogyQA | Get-ScheduledTaskInfo`; LastTaskResult `0` = clean, `1` = faults reported, `2` = harness error, `124` = wrapper timeout.

### Linux / macOS (cron)

See `schedule.cron.example` — one line runs every 4 hours at minute 5; prefix `EVENTOLOGY_AUTO_FIX=1` to enable the fix loop.

---

## Reports (all gitignored under `automation/reports/`)

| File | Content |
|---|---|
| `LATEST_QA.md` / `platform-qa.json` | platform check table, failures, warnings/skips, evidence |
| `LATEST_INTEGRATION_QA.md` / `integration-qa.json` | integration breakpoints, deployment snapshot (old Vercel vs new MilesWeb, cutover flag), integration key status (BLOCKED env names), API contract mismatches, actionable `faults[]`, full check table |
| `LATEST_BENCHMARK.md` / `benchmark.json` | per-benchmark scores, factor breakdown, top faults, per-plan fault details |
| `LATEST_REPORT.md` / `latest-report.json` | merged summary for the latest run with delta, needs-attention, integration and auto-fix branch/patch details |
| `DAILY_SUMMARY.md` | last 24 h runs, auto-fix branches/patches awaiting review, latest needs-attention list, wrapper run records |
| `history/YYYYMMDD-HHmmss.json` | full history of automation runs |
| `screenshots/` | PNGs of failed browser checks |
| `FIX_PROMPT.md`, `auto-fix-result.json` | generated when auto-fix is enabled and failures exist (result includes branch, worktree, commit, patchFile, diffstat, changedFiles, timeout/cleanup hint) |
| `auto-fix-<timestamp>.patch` | reviewable git patch for the branch `auto/fix-<timestamp>` (never auto-applied/merged/pushed) |
| `auto-fix-<timestamp>-handoff.md` | copied handoff prompts for the website/Flutter agents when a fault is out of scope for the main-repo worktree |
| `schedule.log`, `logs/`, `runs/` | scheduled wrapper append-only log, raw per-run stdout/stderr logs, and run start/end JSON records |
| `.automation.lock`, `.scheduler.lock` | active-run lock files (removed automatically, stale locks reclaimed) |

---

## Safety & limits

- No secrets are required in the repo. Credentials come from env or a gitignored `.env`; tokens live in memory only; errors/outputs are redacted for bearer tokens/API keys.
- If Chrome or a URL is unreachable, browser checks record `SKIP` instead of crashing; if the API is unreachable, HTTP checks record `SKIP` and the benchmark falls back to fixtures.
- Automated checks are planning aids, not legal, fire, structural, rigging or electrical certification. Verify with local authorities and licensed professionals.
- Live plan generation creates design documents in Firestore for the demo account; live briefs default to 2 (`EVENTOLOGY_BENCHMARK_MAX_LIVE=2`), keep it small for frequent scheduled runs or use `EVENTOLOGY_BENCHMARK_OFFLINE=1`.
- Auto-fix never touches the main checkout, never merges, never pushes and never deploys; it commits only on `auto/fix-*` branches in temporary worktrees and exports a patch. Worktrees with changes are kept for review; delete them with the `cleanupHint` command after merging or discarding the patch.
- Test: `cd automation; npm test` runs 55 unit tests (scoring, integration QA helpers/fault mapping, locks, delta/integration normalization, git guard, prompt generation, worktree auto-fix with mocked agent, timeout/failure handling, and Windows scheduled-wrapper timeout/tree-kill/lock tests).
