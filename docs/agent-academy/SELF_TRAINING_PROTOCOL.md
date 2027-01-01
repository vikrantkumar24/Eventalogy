# Self-Training Protocol (Continuous Improvement, Not Weight Training)

> Version 1.0 - 1 Jan 2027. Applies to every department agent in `AGENT_ROSTER.md`.
> **What this is:** a repeatable loop of evidence -> root cause -> regression test/fixture -> skill/SOP update -> evaluation gate -> versioned learning log.
> **What this is not:** LLM fine-tuning, model weight training, or letting an agent silently rewrite its own rules. The benchmark and QA harness produce evidence; humans approve risky changes.

## 1. Core rules

1. **Evidence before claims.** No "done" or "fixed" without a fresh verification command and its output (`verification-before-completion` skill).
2. **Root cause before fix.** Use `systematic-debugging`: read the error, reproduce, trace, form one hypothesis, test it, then change code.
3. **Small, reversible changes.** One fault class or one SOP/skill change per branch/worktree. No mixed refactors.
4. **Failures are assets.** Every real failure must leave behind a regression artifact: fixture, test, benchmark preset, QA check or checklist line.
5. **Curated knowledge, not random web copying.** External content is recorded with source URL, date, license and audit status before use.
6. **Human approval boundaries stay hard.** Money, production data, security rules, deploys, legal/contract text and credentials are never auto-changed.
7. **No secrets in prompts, logs, fixtures, skills or reports.** Redact tokens/keys; use env vars or gitignored `.env`; never copy production customer/vendor data into fixtures.
8. **Skills are instructions and sometimes scripts.** Treat a new skill like code: read it, check audits/license, run scripts only after review and only inside a worktree.

## 2. System components

| Component | Location | Purpose |
|---|---|---|
| Curated knowledge base | `docs/agent-academy/` playbooks + `DATABASE_GUIDE.md`, `DATABASE_STATE.md`, `docs/PLATFORM_V2_API.md`, `architecture_specifications/`, `automation/README.md`, `docs/STUD_20_AGENT_AUDIT_2026-12-31.md` | Stable, project-specific truth for agents. Each playbook lists sources and known pitfalls. |
| External SOP/research library | Google Drive company docs (e.g. VL-01 onboarding SOP, DEPT-04 production/work-order SOP), 31 Dec 2026 `floorplan_research_2026-12-31.md` research report | Source material. Access via the company Chrome profile (`info.eventalogyint@gmail.com`) only; summarise into tracked docs, never paste confidential raw data. |
| Shared skills | `.agents/skills/` + `skills-lock.json`; map in `.agents/skills/README.md` | Procedural knowledge for agents (official and vetted community skills from skills.sh). |
| Automation harness | `automation/run-automation.mjs`, `run-platform-qa.mjs`, `run-architect-benchmark.mjs`, `feedback-loop.mjs`, `lib/`, `fixtures/`, `benchmarks/`, `tests/` | Produces QA + benchmark reports, fault codes, fix prompts. |
| Failure memory | `automation/fixtures/plans/`, `eventology_backend/src/tests/`, `eventology_app/test/`, `docs/agent-academy/LEARNING_LOG.md` | Keeps every failure reproducible and traceable. |
| Evaluation rubric | `docs/agent-academy/AGENT_EVALUATION.md` | Scores each agent/department and decides whether a learning change is accepted. |
| Version log | `docs/agent-academy/LEARNING_LOG.md` (append-only) | Records trigger, change, evidence, score delta, owner and review status. |

Runtime pieces that support the loop (not a separate learning system):
- `eventology_backend/src/services/training/` (`improvement_analyzer_service.ts`, `evaluation_harness_service.ts`, `knowledge_retrieval_service.ts`, `agent_training_dataset_exporter.ts`) and `api/training_routes.ts`, tested by `training_and_self_improvement.test.ts`.
- `automation/run-scheduled.ps1`, `install-schedule.ps1`, `schedule.cron.example` (every 4 hours ~ 6 runs/day).

## 3. The learning loop (7 steps)

1. **Trigger.** A scheduled automation run, QA failure, benchmark fault/warning, PR review finding, production incident or new SOP arrives.
2. **Capture (sanitised).** Record: date/time, agent, trigger source, fault code/benchmark id, exact command, expected vs actual, affected files, evidence links. Remove tokens, cookies, emails, phone numbers and customer identifiers. Never paste full `.env` or service-account output.
3. **Diagnose.** Apply the four `systematic-debugging` phases. Confirm root cause in code or docs. If docs and code disagree, record both and mark source of truth (code + passing tests unless a human decides otherwise).
4. **Make it reproducible.** Add the smallest regression artifact:
   - Architect/plan bug -> failing plan JSON in `automation/fixtures/plans/` + assertion in `automation/tests/scoring.test.mjs`, or a benchmark preset change with dated rationale.
   - Platform/API/UI bug -> check in `automation/run-platform-qa.mjs` or Playwright/Flutter test.
   - Backend logic bug -> Jest test in `eventology_backend/src/tests/` (mock Firestore like existing helpers; no production writes).
   - Docs/process bug -> playbook checklist line, skill edit, or a link check.
5. **Fix (draft).** In a dedicated branch/worktree, implement the minimal fix. Auto-fix path (`--auto-fix`) may draft changes via `opencode run --agent build` only when the tree is clean, max 1 attempt/run, no commit/push/deploy, timeout 15 min. A human reviews the diff.
6. **Evaluate.** Run the gates in section 6. Compare before/after using `AGENT_EVALUATION.md`. If a gate fails, revert or iterate; do not weaken a gate to pass.
7. **Record and generalise.** Append to `LEARNING_LOG.md`; update the relevant playbook/SOP; if the lesson is reusable, update or create a skill (use `skill-creator` draft -> test -> review -> update `.agents/skills/README.md` + `skills-lock.json`). Commit with a clear message after human approval.

## 4. Curated knowledge and SOP ingestion

When a new research report, Drive SOP, PR or vendor document is used:
- **Source record:** title, URL or Drive file path/ID, owner, date, version, license/confidentiality.
- **Distil:** write 5-15 plain bullets: rules, thresholds, formulas, roles, exceptions, open questions.
- **Cross-check:** compare with repo code/docs/tests. Flag conflicts explicitly (for example, see the planning-fee and tier-threshold drift in `payments.md`).
- **Place:** update the relevant `docs/agent-academy/*.md` playbook (or add a reference file under a skill folder only when needed).
- **Expiry:** set a "last reviewed" date; re-check quarterly or when code changes.
- **Access rule:** Google Drive/company docs are read via the company Chrome profile (`info.eventalogyint@gmail.com`) only, per `AGENTS.md`. Do not copy confidential customer/vendor records into the repo.

## 5. Failure memory format

Every failure record in `LEARNING_LOG.md` uses:
- `id` (`YYYYMMDD-<agent>-<short-slug>`), `date`, `agent`, `trigger` (`qa|benchmark|pr|incident|research|manual`).
- `faultCode` / benchmark id (e.g. `EXIT_WIDTH_WARNING`, `QA_WEBSITE_PARTNER`).
- `rootCause` (one or two sentences; not symptom).
- `regressionArtifact` (path to fixture/test/check) or "checklist only" with reason.
- `change` (files/skills updated), `evalResult` (commands + result + score before/after).
- `status` (`proposed|in-progress|accepted|rejected|superseded`), `reviewedBy`, `reviewedAt`.
- `followUp` (next check date or owner).

A template with an example is in `LEARNING_LOG.md`.

## 6. Evaluation gates before accepting a change

| Gate | When | Command / check | Accept rule |
|---|---|---|---|
| Focused unit/regression | Every code/test change | Matching Jest/Flutter/`node --test` file | New regression fails before fix and passes after; existing tests pass |
| Type/analyzer | Backend/Flutter changes | `cd eventology_backend && npx tsc --noEmit`; `flutter analyze` in `eventology_app` | 0 new errors |
| Automation tests | Benchmark/scoring changes | `cd automation && npm test` | 17/17 pass; `wr-200-pass` 100/100; `wr-200-fail` fails |
| Architect benchmark | Planner/spatial/schema changes | `cd automation && npm run benchmark -- --offline` (then small live check if creds available) | 0 error faults; no regression in average score; new warnings explained |
| Platform QA | UI/API/route changes | `cd automation && npm run qa` (or `--no-browser` offline) | 0 failed checks; skips have documented reason |
| Security rules | Rules/index changes | `firebase-security-rules-auditor` checklist + `security_rules.test.ts` + review | No critical/major findings; create/update/ownership/type/size checks covered |
| Docs links/paths | Docs/skills changes | Verify every repo-relative link exists; check source URLs and dates | 0 broken links; sources attributed |
| Skill change | Any `.agents/skills` change | Source review, license, skills.sh audit snapshot, `skills-lock.json` hash matches, trigger tests | No unreviewed scripts; rollback path recorded; lock consistent |
| Human review | Before commit/merge for risky changes | Diff review by owner | Approved and evidence attached |

No gate is relaxed to make a change pass. If a gate is impossible in the environment (no Chrome, no credentials, no emulators), record `skipped` with the reason and do not count it as pass.

## 7. Cadence

### Daily (automated + triage)
- Scheduled run every 4 hours (6x/day) via `automation/install-schedule.ps1` or cron (`schedule.cron.example`) produces `automation/reports/LATEST_REPORT.md`, `LATEST_QA.md`, `LATEST_BENCHMARK.md` and history JSON (all gitignored).
- Owner/agent triages new failures within the day: classify (flake, env, product bug, standard change), capture in `LEARNING_LOG.md` if accepted, create branch/worktree for real defects.
- Check that no report contains secrets; rotate/redact if it does.

### Weekly (review)
- Review top faults by frequency and agent scorecard (`AGENT_EVALUATION.md`).
- Merge accepted learning entries; update playbooks and skill map.
- Re-run the full gate set for any changed skill or playbook.
- Review stale knowledge (last-reviewed dates), open questions and escalations.
- Confirm `DATABASE_STATE.md` is current after any DB change.
- Review skills for updates (`npx skills check`), but do not bulk-update; update one skill at a time with audit + eval.

### Quarterly (deep refresh)
- Re-audit Firestore rules with `firebase-security-rules-auditor`.
- Re-check external sources (VL-01/DEPT-04 SOPs, research report, Razorpay/Firebase docs) and license/audit status of skills.
- Re-baseline the architect benchmark presets and platform QA checks.
- Review whether any agent should gain/lose a skill; record decisions.

## 8. Turning reports into new tests, skills and checklists

| Report / signal | First artifact to add | Then update | Gate |
|---|---|---|---|
| Benchmark fault (error/warning) | Plan fixture + scoring test or benchmark standard rationale | `architect-planner.md`, `AGENT_EVALUATION.md` | `npm test` + benchmark |
| Platform QA failure | Check in `run-platform-qa.mjs` or Playwright/Flutter test | `qa-tester.md` / relevant playbook | `npm run qa` |
| Backend test failure | Failing Jest case (reproduce first) | Playbook pitfall + `LEARNING_LOG.md` | targeted Jest + `tsc` |
| PR review finding (critical/important) | Test or lint/type guard if possible | `pr-steward.md` / owner playbook | PR checks + review |
| Repeated manual workaround | Skill draft (`skill-creator`) or checklist item | `.agents/skills/<name>/SKILL.md` + README map + lock | Skill eval + human review |
| New SOP/research | Summary + pitfalls in playbook | Roster status if scope changed | Docs link/source check |
| Security rules finding | Rule test case + auditor checklist note | `hosting-devops.md` | Rules test + human review |

## 9. Human approval boundaries

**Agent may do without extra approval (inside its worktree):**
- Read repo docs/code, run tests/QA/benchmark in read-only or fixture mode, inspect reports.
- Draft docs, fixtures, tests, checklists, skill drafts and branches.
- Run local typechecks/tests and produce diffs for review.

**Requires explicit human approval before acting:**
- Any commit/push/merge or deploying anything (Cloud Run, Firebase rules/indexes/hosting, MilesWeb, app).
- Production Firestore writes/deletes/migrations, seed `--apply`, or customer/vendor communications.
- Payments/Razorpay keys/refunds/settlements/payouts, fee or threshold changes, tax/legal/contract wording.
- Security rules loosening, auth/role changes, IAM/service accounts, credential rotation.
- Installing/updating a skill that contains scripts, shell directives or network calls; removing existing skills.
- Auto-fix results: always human-reviewed and tested before commit.

**Never (no approval makes it okay for an automated loop):**
- Commit, push or deploy from `run-automation.mjs`/`feedback-loop.mjs`.
- Put secrets, tokens, `.env` contents, service-account JSON or real customer/vendor PII into prompts, reports, fixtures, skills or git.
- Bypass the approval/booking/payment gate or weaken tests/rules to get green.
- Hard-delete catalog records or edit another agent's worktree.
- Use the built-in browser for Eventalogy company accounts; company tasks use the real Chrome profile.

## 10. Auto-fix and branch hygiene

- Enable with `npm run auto-fix` or `EVENTOLOGY_AUTO_FIX=1`; prompt is always written to `automation/reports/FIX_PROMPT.md` when failures exist.
- Invocation only if: `opencode` exists, git tree is clean, `EVENTOLOGY_AUTO_FIX_INVOKE` is not `0`, and max one attempt per run. Default timeout 15 min; result saved to `reports/auto-fix-result.json` (gitignored).
- The fix prompt forbids deploy/commit/push/secrets, requires regression fixtures/tests, and keeps `wr-200-pass.json` at 100/100.
- After a run: review diff, run the listed tests, add/update `LEARNING_LOG.md`, then commit manually on the agent's branch.
- If a scheduled run happens on a dirty tree, auto-fix is skipped (prompt still written) - keep worktrees clean and uncommitted work scoped.

## 11. Security and privacy rules

- **Secrets:** use env vars or gitignored `.env`; credentials for automation come from env or `eventology_backend/.env` (or `EVENTOLOGY_BACKEND_ENV_FILE`). Reports must redact bearer tokens/API keys (harness does this; verify logs).
- **Least privilege:** automation runs read-only or fixture-mode by default; live plan generation writes design docs for the demo account, so keep live ID lists small or use offline mode.
- **Sanitised fixtures:** `live-<ID>.json` fixtures must be captured without identifiers; never add real user/vendor data.
- **Skill supply chain:** skills.sh is a community registry; the site itself warns about malicious skills. Before adding/updating: prefer official sources (`firebase`, `flutter`, `anthropics`, `vercel-labs`), check skills.sh audit results, read `SKILL.md` and any scripts, reject `curl | sh` installers or unexplained network calls, note license/attribution, and commit lock + files together. Do not enable unknown skills in global config.
- **Company browser:** for Eventalogy company accounts use only the real Chrome profile logged in as `info.eventalogyint@gmail.com` and verify the account before acting (`AGENTS.md`).
- **Privacy:** partner documents, DigiLocker data, phone numbers, emails and payment records stay in Firestore/backend; agents work with redacted samples or counts, not raw exports.

## 12. Start-of-run and end-of-run checklist

**Before work:**
- [ ] Read the relevant playbook and `AGENT_ROSTER.md` entry.
- [ ] Read `DATABASE_GUIDE.md` + `DATABASE_STATE.md` if touching data.
- [ ] Confirm worktree/branch and that the tree is clean enough for the task.
- [ ] Check `.agents/skills/README.md` for the matching skill; read `SKILL.md` before use.

**Before saying "done":**
- [ ] Regression artifact added (or reason recorded).
- [ ] Gates run fresh; evidence/output quoted; skips explained.
- [ ] `LEARNING_LOG.md` updated for a learning change; playbook/skill updated if generalisable.
- [ ] No secrets, no unapproved production side effects, no deploy/commit from automation.
- [ ] Escalations/open questions written down for the human owner.
