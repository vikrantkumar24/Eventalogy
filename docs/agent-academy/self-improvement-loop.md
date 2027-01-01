# Self-Improvement Loop Playbook

> Owner: Self-Improvement Loop agent. Last reviewed: 1 Jan 2027.
> Related skills: `systematic-debugging`, `skill-creator`, `verification-before-completion`.
> Read first: `AGENT_ROSTER.md` (agent 8), `SELF_TRAINING_PROTOCOL.md`, `AGENT_EVALUATION.md`, `LEARNING_LOG.md`, `../../automation/README.md`.

## Scope

- Operate the scheduled QA + benchmark + auto-fix loop; convert failures into root causes, regression artifacts, learning-log entries and (when generalisable) skill/SOP revisions.
- Coordinate with QA Breakpoint Tester (evidence), owners (fixes), Hosting/DevOps (deploys) and PR Steward (review/commit).
- **Not** LLM weight training or unsupervised self-modification. No auto-commit, no auto-push, no auto-deploy.
- Backend training services (`eventology_backend/src/services/training/`) handle evaluation/improvement analysis/retrieval/dataset export; they are not a licence to change production models or data automatically.

## Key files and commands

**Harness**
- `automation/run-automation.mjs`: runs QA + benchmark, merges `reports/LATEST_REPORT.md`, `reports/latest-report.json`, saves `reports/history/YYYYMMDD-HHmmss.json` (gitignored), returns failure-based exit code.
- `automation/feedback-loop.mjs`: `collectFixFaults(report)`, builds `reports/FIX_PROMPT.md`, invokes `opencode run --agent build "Read automation/reports/FIX_PROMPT.md..."` only when allowed. Guards: failures exist, `--auto-fix` or `EVENTOLOGY_AUTO_FIX=1`, CLI available, git tree clean, `--no-invoke`/`EVENTOLOGY_AUTO_FIX_INVOKE=0` not set, max 1 attempt per run, timeout default 15 min (`EVENTOLOGY_AUTO_FIX_TIMEOUT_MS`), never commits/pushes/deploys; result in `reports/auto-fix-result.json`.
- Schedule: `automation/install-schedule.ps1` (Windows Task Scheduler; default every 4h ~6x/day; `-AutoFix`, `-RunNow`, `-Uninstall`), `run-scheduled.ps1`, `schedule.cron.example` (Linux/macOS cron every 4h at minute 5; prefix `EVENTOLOGY_AUTO_FIX=1` for auto-fix).
- Reports: `LATEST_QA.md`/`platform-qa.json`, `LATEST_BENCHMARK.md`/`benchmark.json`, `LATEST_REPORT.md`/`latest-report.json`, `FIX_PROMPT.md`, `auto-fix-result.json`, `schedule.log`, `screenshots/` - all under `automation/reports/` (gitignored).

**Backend training surfaces**
- `eventology_backend/src/services/training/` (`improvement_analyzer_service.ts`, `evaluation_harness_service.ts`, `knowledge_retrieval_service.ts`, `agent_training_dataset_exporter.ts`), `eventology_backend/src/api/training_routes.ts`, `eventology_backend/src/tests/training_and_self_improvement.test.ts`.

**Learning records**
- `docs/agent-academy/LEARNING_LOG.md` (append-only), `docs/agent-academy/AGENT_EVALUATION.md` (rubric/scores), `docs/agent-academy/*.md` playbooks, `.agents/skills/` + `.agents/skills/README.md` + `skills-lock.json`.

**Commands**
```powershell
cd automation
npm run all                    # QA + benchmark -> report
npm run auto-fix               # merged report + FIX_PROMPT.md (+ opencode if guards allow)
node run-automation.mjs --auto-fix --no-invoke
npm test
```

Env: `EVENTOLOGY_AUTO_FIX=1`, `EVENTOLOGY_AUTO_FIX_INVOKE=0`, `EVENTOLOGY_AUTO_FIX_TIMEOUT_MS`, `EVENTOLOGY_BENCHMARK_OFFLINE=1`, `EVENTOLOGY_QA_NO_BROWSER=1`; creds from env/`.env` (never in crontab/logs).

## Operating checklist (per cycle)

**1. Detect**
- [ ] Read `LATEST_REPORT.md` / JSON; list new failures and changed warnings vs previous history.
- [ ] Ignore duplicate/noise: group by fault code/check id; mark flaky vs deterministic.
- [ ] Confirm no secrets in reports/screenshots; if found, stop and escalate/redact.

**2. Diagnose**
- [ ] Apply `systematic-debugging`: reproduce with exact command, read full error, trace data flow, one hypothesis, test it.
- [ ] If three fixes have failed for the same fault, stop and escalate to architecture/owner.
- [ ] Check pre-existing baselines (e.g. 6 failing backend suites in the 31 Dec 2026 audit) before attributing failures to new work.

**3. Create evidence**
- [ ] Add the smallest regression artifact (fixture in `automation/fixtures/plans/`, assertion in `automation/tests/scoring.test.mjs`, QA check in `run-platform-qa.mjs`, Jest/Flutter test).
- [ ] Sanitise data; no customer identifiers/secrets.
- [ ] For docs/SOP gaps, add a checklist line or pitfall in the owning playbook.

**4. Fix draft**
- [ ] Work in a dedicated branch/worktree. For auto-fix runs: ensure `git status` is clean before running so invocation is allowed; review `FIX_PROMPT.md` and `auto-fix-result.json`; never let it commit/push/deploy.
- [ ] Keep fix scoped to listed faults; no drive-by refactors.

**5. Gate & accept**
- [ ] Run gates from `SELF_TRAINING_PROTOCOL.md` section 6 and score with `AGENT_EVALUATION.md`.
- [ ] Add `LEARNING_LOG.md` entry (fault code, root cause, artifact, fix, evidence, status).
- [ ] Update playbook; if reusable, use `skill-creator` to draft/test a skill edit, check source/license/audit, update README map + lock hash; human review.
- [ ] Human reviews diff, approves commit; PR Steward commits/PRs; deploy only via Hosting/DevOps with explicit approval.

**6. Schedule**
- [ ] Daily: triage automated 6x/day runs; create fix worktrees for real faults.
- [ ] Weekly: review top faults, scorecard, stale knowledge, open escalations, skill updates (`npx skills check` read-only; update one at a time with gates).
- [ ] Quarterly: re-audit rules, re-baseline benchmark/QA, re-check external SOPs/license/audits.

## Known pitfalls from our history

- **Auto-fix won't run on a dirty tree.** It still writes `FIX_PROMPT.md`; to enable invocation, clean/commit or stash unrelated work first. Never disable the guard.
- **Auto-fix is capped at 1 attempt per run, default 15 min.** If it times out, result is saved; re-run intentionally after review.
- **Never auto-commit/deploy.** Prompt explicitly forbids it; PR steward commits only after human review/tests. No push to main.
- **Live benchmark writes demo Firestore docs.** Use small live ID lists or `EVENTOLOGY_BENCHMARK_OFFLINE=1` for frequent runs.
- **SKIP is not evidence of pass.** QA browser/creds absent => SKIP; benchmark offline normalises to 90. Do not log "improvement" from skipped tests.
- **Fault aggregation by code.** `collectFixFaults` merges QA failed/warn checks + benchmark top faults; check `recommendation` and `files` fields before editing.
- **Skills can contain executable content.** Some newly added skills include scripts (`skill-creator`, `xlsx`, `systematic-debugging` example shell file, `razorpay-webhooks` examples). Run scripts only after review, inside worktree, with no secrets. `xlsx` has `!`command`` directives; do not allow unreviewed shell execution.
- **Don't rewrite lock hashes blindly.** Use CLI add or the documented v1 folder hash (`relativePath + bytes`, sorted by localeCompare) and verify all new entries. Pre-existing mismatches for `vercel-react-best-practices` and `web-design-guidelines` were left untouched.
- **Learning logs are append-only.** Supersede old entries with a new row/status, don't erase history. Keep PII/secrets out.
- **No weight training.** Do not claim model fine-tuning; evidence is tests/fixtures/skills/docs.
- **Scheduled task runs on this Windows machine**; if `opencode` path or Node path differs, pass `-NodePath` and set `CHROME_PATH`; use absolute paths in cron.

## Escalation

- Product decisions, pricing/fee/tax/legal/security policy, schema or API contract changes -> human owner.
- Repeated failures (3 attempts), flaky automation, missing credentials/Chrome, harness bug -> QA/owner.
- Production incident/secret leak -> stop loop, notify maintainer, rotate credentials outside repo.
- New skill/automation capability that needs network/secrets -> human review before enabling.

## Reference sources

- `../SELF_TRAINING_PROTOCOL.md`, `../AGENT_EVALUATION.md`, `../LEARNING_LOG.md`
- `../../automation/README.md` (loop, guards, schedule, reports, env)
- `../../automation/feedback-loop.mjs`, `../../automation/run-automation.mjs`
- `../../docs/STUD_20_AGENT_AUDIT_2026-12-31.md`
- skills.sh sources: `https://skills.sh/obra/superpowers/systematic-debugging`, `https://skills.sh/obra/superpowers/verification-before-completion`, `https://skills.sh/anthropics/skills/skill-creator` (Apache-2.0)
