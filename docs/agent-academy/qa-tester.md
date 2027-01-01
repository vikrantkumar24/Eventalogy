# QA Breakpoint Tester Playbook

> Owner: QA Breakpoint Tester agent. Last reviewed: 1 Jan 2027.
> Related skills: `playwright-best-practices`, `flutter-build-responsive-layout`, `verification-before-completion`, `systematic-debugging`.
> Read first: `AGENT_ROSTER.md` (agent 7), `../../automation/README.md`, `../STUD_20_AGENT_AUDIT_2026-12-31.md`.

## Scope

- Run platform QA (HTTP/API + headless Chrome), architect benchmark, and regression checks; report faults with evidence, not guesses.
- Test responsive/breakpoint behaviour of the Flutter app and Studio/website pages, especially around the `960px` desktop/mobile switch.
- Keep reports free of secrets and turn failures into reproducible fixtures/tests (`SELF_TRAINING_PROTOCOL.md`).
- Out of scope: fixing product code inside the harness, deploying, committing auto-fixes, using real production customer data.

## Harness map (`automation/`)

| File | Role |
|---|---|
| `run-platform-qa.mjs` | HTTP/API checks + headless Chrome smoke tests; writes `reports/platform-qa.json` + `LATEST_QA.md`; failure screenshots in `reports/screenshots/` (gitignored) |
| `run-architect-benchmark.mjs` | Scores 14 benchmark presets using live API (small live set with demo creds) or fixtures; writes `benchmark.json` + `LATEST_BENCHMARK.md` |
| `run-automation.mjs` | Runs QA + benchmark, merges `LATEST_REPORT.md`, saves history JSON, optional `--auto-fix` |
| `feedback-loop.mjs` | Builds `FIX_PROMPT.md`; optional guarded `opencode run --agent build` (clean tree, 1 attempt, no commit/push/deploy, timeout 15 min) |
| `lib/config.mjs`, `lib/http.mjs`, `lib/plan-scoring.mjs`, `lib/standards.mjs` | env/config, HTTP/auth helpers, scoring and standards |
| `benchmarks/architect-benchmarks.json`, `fixtures/plans/` | 14 presets, pass/fail fixtures, sanitised live captures |
| `tests/scoring.test.mjs` | 17 `node --test` scoring tests |
| `install-schedule.ps1`, `run-scheduled.ps1`, `schedule.cron.example` | 6x/day schedule (~every 4h) |

**Environment variables:** `EVENTOLOGY_WEB_URL`, `EVENTOLOGY_STUDIO_URL`, `EVENTOLOGY_APP_URL`, `EVENTOLOGY_API_URL` (defaults to production), optional `LOCAL_WEB_URL`, `EVENTOLOGY_ADMIN_URL`, `CHROME_PATH`, `TEST_USER_EMAIL`/`TEST_USER_PASSWORD`/`FIREBASE_API_KEY` (or `EVENTOLOGY_BACKEND_ENV_FILE`), timeouts, offline flags. See `../../automation/README.md` for the full table.

## Check coverage (what QA verifies today)

**API checks:** `GET /health` 200; `GET /api/payments/planning-fee?eventValue=250000` -> `planningFee: 9999`; `GET /api/public/packages` every package has `planningFee` + `threeDMode`; `GET /api/public/partners/suggestions?type=vendor&limit=5` empty or only `verified:true` approved/active items; `GET /api/design/shared/<invalid-token>` -> 404; `GET /api/work-orders/shared/<invalid-token>` without auth -> 401; `/api/admin/partners` and `/api/admin/partner-leads` without auth -> 401/403; with demo Bearer token, admin endpoints' 401/403 for non-admin is `WARN` (not pass/fail).

**Browser checks (Chrome, may `SKIP`):** website home loads; `/partner` has 0 form/input/textarea/select, >=1 link to `app.eventalogy.com`, sections + FAQ; `/app` loads; shared work-order link requires login before showing order; Studio shows login/sign-in (no anonymous planner canvas); app loads login/shell; admin console only if `EVENTOLOGY_ADMIN_URL` set; local web if `LOCAL_WEB_URL` set. Evidence captures console errors, page errors, failed requests, HTTP >=400 responses, failure screenshots.

## Operating checklist

**Platform QA / benchmark**
- [ ] Choose mode: fixtures vs live (`--offline` / `EVENTOLOGY_BENCHMARK_OFFLINE=1`), browser vs `--no-browser`, live IDs subset (`--ids=...`, `--live-ids=...`). Keep live runs small (they write design docs for the demo account).
- [ ] Install once inside `automation/` only: `cd automation; npm install` (playwright-core; do not touch backend/website/Flutter deps).
- [ ] Run `cd automation; npm test` (17/17), `npm run qa`, `npm run benchmark -- --offline`, or `npm run all`.
- [ ] Read reports: `LATEST_QA.md`, `LATEST_BENCHMARK.md`, `LATEST_REPORT.md`; check exit codes (0 pass, 1 failures found, 2 harness/config crash).
- [ ] For every `fail`, capture check id, expected vs actual, URL, evidence, screenshot path; turn it into a regression check/fixture and log it.
- [ ] Verify reports contain no bearer tokens/API keys (harness redacts, but check new evidence fields).

**Breakpoint / responsive testing (Flutter + responsive web)**
- [ ] Test widths on both sides of the 960px threshold: `390` (phone), `768` (tablet), `959` and `960` and `961` (boundary), `1280`/`1440` (desktop). The Flutter app uses `MediaQuery.of(context).size.width >= 960` (and `LayoutBuilder` where present) across shells, planner, catalog, event detail, connectors and admin dashboard.
- [ ] At each width check: no `RenderFlex` overflow / yellow-black stripe, no clipped buttons, navigation switches between bottom nav (mobile) and pinned top nav (desktop), catalog grids adapt, 5-step planner buttons reachable, vendor/venue detail and event detail readable, work-order share/login gates intact.
- [ ] For Flutter widgets, add/extend widget tests with `tester.view.physicalSize`/`devicePixelRatio` (and reset in `addTearDown`) or use `LayoutBuilder` constraints; run `flutter test <file>` and `flutter analyze`.
- [ ] For browser pages, use Playwright viewports/device emulation; assertions should be user-visible (role/text/label), not brittle CSS classes; use auto-waiting locators, no arbitrary sleeps.
- [ ] Treat a SKIP (no Chrome, URL unreachable, missing creds, missing admin URL) as **not tested**, never as pass.

## Commands

```powershell
cd automation
npm install
npm test
npm run qa
npm run qa -- --no-browser
npm run benchmark -- --offline
npm run benchmark -- --ids=WR-200-HALL,CORP-THEATRE-300
npm run all
node run-automation.mjs --auto-fix --no-invoke     # writes FIX_PROMPT.md, never invokes opencode
```

```powershell
cd eventology_app
flutter analyze
flutter test test/features/user/five_step_planner_test.dart test/features/user/design_studio_test.dart test/features/user/booking_checkout_test.dart test/features/user/design_collaboration_test.dart test/services/plan_approval_api_service_test.dart test/features/vendor/partner_onboarding_test.dart test/features/vendor/vendor_inventory_test.dart test/features/vendor/vendor_work_orders_test.dart test/features/admin/admin_partner_tabs_test.dart
```

```powershell
cd eventology_backend
npx tsc --noEmit
npx jest --runInBand --testPathIgnorePatterns "firebase_emulator_e2e|availability_reconciliation_emulator"
```

Full backend suite baseline (31 Dec 2026 audit, base without later merges): 84 suites run, 78 passed, 6 failed; 827 tests, 816 passed, 11 failed. The 6 failing suites were `agent_quality_upgrade` (2 budget tests), `wave1_agent_fixes` (2 budget tests), `agents_upgrades` (1 forced tool choice), `wave2_agent_p1_fixes` (2), `call_sheet_export` (3, route Firestore mock/timeout), `integration` (1 live LLM without key). Re-baseline before attributing failures to a new change.

## Known pitfalls from our history

- **SKIP is not pass.** Browser checks skip without Chrome/network; authenticated checks skip without demo creds; `/api/design/shared/<invalid-token>` and work-order auth checks are deliberate negative tests.
- **Demo credentials handling.** Credentials come from env or `eventology_backend/.env` (or `EVENTOLOGY_BACKEND_ENV_FILE` when running from a worktree without `.env`); tokens live in memory only, never printed/written to reports.
- **Non-admin demo token gives WARN.** Admin endpoint checks with a non-admin demo user are recorded as WARN by design, not fail.
- **Offline benchmark changes scoring.** `--offline` skips tier gating and normalises weights to 90; results are labelled fixtures, not live. Pass gate remains 0 error faults.
- **Live generation writes Firestore docs.** Default live IDs: `WR-200-HALL`, `CORP-THEATRE-300`, `EXPO-1200`, `FEST-5000`; use small sets or offline for frequent scheduled runs.
- **Passing/failing fixtures are required guards.** `wr-200-pass.json` must score 100/100; `wr-200-fail.json` must fail with actionable faults (17 tests in `scoring.test.mjs`).
- **Planning fee check expects 9999 for eventValue 250000**, matching current code/tests; stale docs with other numbers must not change the QA expectation without product approval (see `payments.md`).
- **`/partner` must stay form-free** (app-only onboarding). Reintroducing a form on the marketing page fails QA.
- **Shared work-order link is login-gated**; anonymous access cannot render the order (`website-workorder-share`).
- **Admin console browser check is conditional** on `EVENTOLOGY_ADMIN_URL`; unset means skipped, not verified.
- **Chrome path** defaults to standard Windows/macOS/Linux locations; set `CHROME_PATH` if missing. `--no-browser` runs API checks only.
- **Node version.** Harness requires Node 22+ (ESM, global fetch, `node --test`); `skills` CLI docs require Node >=22.20 for latest features (local Node 22.13 ran skills CLI 1.5.18; check version before upgrades).
- **Emulator suites excluded** unless emulators run on 127.0.0.1:8080/9099; do not report them as passed without running them.
- **Reports/history are gitignored.** Do not commit `automation/reports/*`; attach sanitised excerpts in issue/learning log instead.

## Escalation

- Environment gaps (no Chrome, no creds, API unreachable) -> record SKIP, tell owner; do not mark green.
- Failures that need product decisions or standards changes -> Architect agent/product owner.
- Flaky tests or route tests hitting real Firestore -> backend owner/PR steward; add mocks, don't weaken assertions.
- Auto-fix invocation or opencode CLI issue -> Self-Improvement Loop agent; never auto-commit/deploy.

## Reference sources

- `../../automation/README.md` (full check list, flags, env vars, reports, schedule, safety)
- `../PLATFORM_V2_API.md` (route contracts used by checks)
- `../STUD_20_AGENT_AUDIT_2026-12-31.md` (baseline test results and known failures)
- `../../AGENTS.md` (browser and database rules)
- skills.sh sources: `https://skills.sh/currents-dev/playwright-best-practices-skill/playwright-best-practices` (MIT), `https://skills.sh/flutter/agent-plugins/flutter-build-responsive-layout` (BSD-3-Clause), `https://skills.sh/obra/superpowers/verification-before-completion`, `https://skills.sh/obra/superpowers/systematic-debugging`
