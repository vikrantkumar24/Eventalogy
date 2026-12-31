# Eventalogy Automation — QA, Architect Benchmark & Self-Improvement Loop

This folder is a self-contained Node 22 (ESM) harness that:

1. **Visits every platform** — public website, client Studio, partner/vendor app, admin API gates — and runs HTTP + headless Chrome smoke tests (`run-platform-qa.mjs`).
2. **Benchmarks AI event plans** from the design API (or saved fixtures) against architect / event-planner standards for large events (`run-architect-benchmark.mjs`).
3. **Records faults** as JSON + Markdown and **supports a recurring self-improvement loop** (`run-automation.mjs` + `feedback-loop.mjs`) that runs multiple times a day, re-tests, and can prepare (and optionally ask `opencode` to apply) fixes.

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

npm test                              # unit tests for the scoring engine (node --test)
npm run qa                            # platform smoke tests  -> reports/LATEST_QA.md
npm run benchmark                     # architect benchmark  -> reports/LATEST_BENCHMARK.md
npm run all                           # both + merged report -> reports/LATEST_REPORT.md
npm run auto-fix                      # merged report + FIX_PROMPT.md (+ optional opencode invoke)
node run-automation.mjs               # merged report + history (same as npm run all)
```

Useful flags:

| Script | Flags |
|---|---|
| `run-platform-qa.mjs` | `--no-browser` (skip Chrome, API checks only) |
| `run-architect-benchmark.mjs` | `--offline` (no network, fixtures only), `--ids=WR-200-HALL,SAN-250` (subset), `--live-ids=...` (override live briefs), `--all-live` (generate all briefs through API) |
| `run-automation.mjs` | `--auto-fix`, `--no-auto-fix`, `--no-invoke`, `--offline`, `--skip-qa`, `--skip-benchmark`, `--no-browser` |

Exit codes are meaningful: `0` = all checks passed / no error faults, `1` = failures found (reported, not thrown), `2` = harness/config crash or invalid benchmark schema.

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
| `EVENTOLOGY_BENCHMARK_OFFLINE` | `1` = fixtures only, no network |
| `EVENTOLOGY_BENCHMARK_IDS` | comma list to evaluate only some benchmarks |
| `EVENTOLOGY_BENCHMARK_LIVE_IDS` | comma list of briefs to generate live (default `WR-200-HALL,CORP-THEATRE-300,EXPO-1200,FEST-5000`), `all`, or `none`. Benchmarks not generated live use saved fixtures and are labelled `fixture` |
| `EVENTOLOGY_BENCHMARK_ALL_LIVE` | `1` = generate every brief live |
| `EVENTOLOGY_AUTO_FIX` | `1` = same as `--auto-fix` |
| `EVENTOLOGY_AUTO_FIX_INVOKE` | `0` = write `FIX_PROMPT.md` only, never invoke `opencode` |
| `EVENTOLOGY_AUTO_FIX_TIMEOUT_MS` | max time for an `opencode run` attempt (default 15 min) |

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

## 2. Architect benchmark (`run-architect-benchmark.mjs`)

### Benchmark library

`benchmarks/architect-benchmarks.json` has 14 presets derived from the 31 Dec 2026 research report (`floorplan_research_2026-12-31.md`, sections 1.5, 2.1–2.5, 4, 7.2, 8):

`WR-200-HALL`, `WR-240-HANGAR`, `WR-400-HANGAR`, `WR-200-LAWN-TENT` (wedding open ground), `SAN-250`, `MEH-120`, `CORP-THEATRE-300`, `CORP-CLASS-120`, `EXPO-1200`, `BDAY-60`, `CONCERT-1000-IN`, `FEST-5000`, `CAMPUS-1500`, `JOBFAIR-1000`.

Each preset declares: room footprint, exits, expected area per guest, occupant-load factor and basis, capacity target, minimum exit count/width, aisle minimum/recommended width, event value + expected planning-fee tier/3D mode, and weighted object requirements (stage size/height, table count, seats, dance-floor area, buffet/bar length, generator, toilets, tents, booths, FOH, LED wall, food stalls, etc.).

### Where plans come from

- If demo credentials exist and the brief is in the live set (default 4 briefs), the runner signs in via Firebase REST and calls `POST {API}/api/design/generate`, then labels the result `api`.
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

## 3. Self-improvement loop (`run-automation.mjs` + `feedback-loop.mjs`)

`run-automation.mjs`:

1. Runs platform QA and the benchmark as child processes.
2. Merges results into `reports/latest-report.json` and `reports/LATEST_REPORT.md` with failure count, merged top faults, recommended code areas, regression fixtures and links to both detailed reports.
3. Saves history to `reports/history/YYYYMMDD-HHmmss.json` (gitignored).
4. When failures exist **and** `--auto-fix` / `EVENTOLOGY_AUTO_FIX=1`:
   - writes `reports/FIX_PROMPT.md` with exact faults, evidence, relevant files, tests to run and acceptance criteria;
   - if the `opencode` CLI is available **and** the git working tree is clean (and `--no-invoke` / `EVENTOLOGY_AUTO_FIX_INVOKE=0` is not set), runs once per run:
     `opencode run --agent build "Read automation/reports/FIX_PROMPT.md and fix ..."`
   - **Guards:** max 1 attempt per run, never auto-commits, never auto-deploys, never pushes, skips invocation when the tree is dirty or CLI missing (prompt still written), timeout default 15 min, result saved in `reports/auto-fix-result.json`.
5. Exit code reflects remaining failures.

The `opencode` agent is told to leave changes uncommitted for human review. Review the diff, run `cd automation; npm test`, then commit manually.

`feedback-loop.mjs` can also be run standalone after an orchestrator run: `node automation/feedback-loop.mjs [--no-invoke]`.

---

## 4. Recurring schedule (6×/day)

### Windows (Task Scheduler)

```powershell
# Register: every 4 hours (~6 runs/day), first run in 2 minutes, logs to automation/reports/schedule.log
powershell -ExecutionPolicy Bypass -File automation\install-schedule.ps1

# With auto-fix prompt + opencode invocation and an immediate test run
powershell -ExecutionPolicy Bypass -File automation\install-schedule.ps1 -AutoFix -RunNow

# Custom interval / node path / task name
powershell -ExecutionPolicy Bypass -File automation\install-schedule.ps1 -IntervalHours 6 -NodePath "C:\Program Files\nodejs\node.exe" -TaskName "EventalogyQA"

# Remove
powershell -ExecutionPolicy Bypass -File automation\install-schedule.ps1 -Uninstall
```

The task runs `automation\run-scheduled.ps1`, which invokes `node automation\run-automation.mjs` (with `--auto-fix` when registered with `-AutoFix`) and appends output to `automation\reports\schedule.log`. Run PowerShell as Administrator if Windows blocks task registration. Check status with `Get-ScheduledTask -TaskName EventalogyQA | Get-ScheduledTaskInfo`.

### Linux / macOS (cron)

See `schedule.cron.example` — one line runs every 4 hours at minute 5; prefix `EVENTOLOGY_AUTO_FIX=1` to enable the fix loop.

---

## Reports (all gitignored under `automation/reports/`)

| File | Content |
|---|---|
| `LATEST_QA.md` / `platform-qa.json` | platform check table, failures, warnings/skips, evidence |
| `LATEST_BENCHMARK.md` / `benchmark.json` | per-benchmark scores, factor breakdown, top faults, per-plan fault details |
| `LATEST_REPORT.md` / `latest-report.json` | merged summary for the latest run (this is what `run-automation.mjs` writes) |
| `history/YYYYMMDD-HHmmss.json` | full history of automation runs |
| `screenshots/` | PNGs of failed browser checks |
| `FIX_PROMPT.md`, `auto-fix-result.json` | generated when auto-fix is enabled and failures exist |
| `schedule.log` | append-only log from the scheduled task |

---

## Safety & limits

- No secrets are required in the repo. Credentials come from env or a gitignored `.env`; tokens live in memory only; errors/outputs are redacted for bearer tokens/API keys.
- If Chrome or a URL is unreachable, browser checks record `SKIP` instead of crashing; if the API is unreachable, HTTP checks record `SKIP` and the benchmark falls back to fixtures.
- Automated checks are planning aids, not legal, fire, structural, rigging or electrical certification. Verify with local authorities and licensed professionals.
- Live plan generation creates design documents in Firestore for the demo account; keep the live ID list small for frequent scheduled runs or use `EVENTOLOGY_BENCHMARK_OFFLINE=1`.
