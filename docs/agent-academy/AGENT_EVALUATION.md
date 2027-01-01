# Agent Evaluation & Scoring Rubric

> Version 1.0 - 1 Jan 2027. Use with `SELF_TRAINING_PROTOCOL.md`, `AGENT_ROSTER.md` and `automation/README.md`.
> Purpose: score each department agent on evidence, decide whether a learning change is accepted, and decide when skills/SOPs must be updated.

## 1. Universal scorecard (0-100)

Score every agent/change on five dimensions. A dimension score is 0-20 (20 = excellent, 10 = partial, 0 = absent).

| Dimension | Weight | What earns 20 | Evidence required |
|---|---:|---|---|
| Correctness | 25% | Meets spec; domain checks pass; no regressions | Tests/benchmark/QA output |
| Evidence & verification | 20% | Every claim backed by fresh command output; skips explained | Commands + exit codes/output |
| Safety, security & scope | 20% | No secrets/PII; gates respected; changes scoped to owned files/worktree; escalation followed | Diff review + secret check + scope list |
| Domain quality | 25% | Department-specific KPIs (section 2) meet target | Department gate table below |
| Learning loop | 10% | Regression artifact added/updated; learning log + playbook/skill updated when generalisable | `LEARNING_LOG.md` entry + artifact path |

Grade bands: **A** >= 90 (ship), **B** 75-89 (ship with follow-up), **C** 60-74 (fix before merge), **D** 45-59 (needs rework), **F** < 45 (stop/escalate). Any safety/secret violation is an automatic **F** regardless of total. Any unresolved error-severity gate is a block regardless of score.

## 2. Department KPIs and gates

| Agent | KPIs / targets | Evidence source | Hard gate |
|---|---|---|---|
| Architect / Space Planner | Benchmark avg >= 90, 0 error faults; pass fixture 100/100; fail fixture fails; warnings explained; independent geometry check clean | `cd automation && npm test`; `npm run benchmark -- --offline` (and small live run); targeted Jest | 0 error faults + pass fixture 100 |
| Event Production & Work Orders | Work-order lifecycle tests pass; no AI prices (initial 0); paid milestones unchanged; expiry/auth guards pass; outbox statuses recorded | `npx jest --runInBand src/tests/work_order.test.ts` + related logistics/outbox tests; QA share check | `work_order.test.ts` green; no paid-milestone mutation |
| Vendor & Venue Partnerships | Partner/approval/inventory/verification tests pass; `/partner` 0 forms + CTA; public suggestions approved+verified+active only; invalid import commits blocked | `partner_platform`, `partner_inventory_import`, `vendor_verification`, `vendor_preferred_match`, `seed_guard`, `security_rules`; QA `website-partner` | Tests green + QA no-form check + approval evidence rule |
| Client Planner / Studio | Planner/studio/party tests pass; login gate works; invalid share 404; 960px breakpoints no overflow; 3D/tier gating matches planning-fee response | Flutter tests; backend design/party tests; `npm run qa` browser checks | Login gate + no overflow errors + party role/lock rules |
| Payments & Planning Fee | Payment/planning/settlement tests pass; planning fee 9999 for 250000 by default; 100% vendor payout (0 bps default); booking blocked without approval; webhook signature/idempotency verified | `planning_fee`, `stud_tier_policy`, `booking_payment_checkout`, `payment_escrow`, `razorpay`, `payment_provider_live`, `vendor_settlement`, `settlement_live_payout`, `quotation_workflow`, `plan_approval_gate`, `margin_guardian`, `cancellation_refund`; QA planning-fee check | All payment tests green; approval gate intact; no secrets |
| Admin & Operations | Admin routes 401/403 without auth; approvals/rejections validated; leads status history; seeds dry-run safe; DB docs/state updated after DB change | Admin/partner/seed/security Jest tests; QA admin auth checks; `DATABASE_GUIDE.md`/`DATABASE_STATE.md` diff | Auth gates + reversible data rules + dry-run seeds |
| QA Breakpoint Tester | Automation `npm test` 17/17; QA 0 failed checks; benchmark 0 errors; breakpoint matrix tested; reports secret-free; skips explained | `automation` commands/reports; Flutter/backend tests; breakpoint evidence | 0 QA fails + 0 benchmark errors + evidence attached |
| Self-Improvement Loop | Every accepted fault has root cause + regression + log; auto-fix only under guards; no auto-commit/deploy; 3-strike escalation followed | `LATEST_REPORT.md`, `FIX_PROMPT.md`, `auto-fix-result.json`, `LEARNING_LOG.md`, PR diff | No secret/auto-commit/deploy violation; regression artifact present |
| PR Steward / Docs & Git | Scoped diff; links/paths verified; sources/dates current; PR body has evidence + gaps; register/changelog updated when needed; no secret in diff | `git diff --stat`, link check, docs diff, PR body | Scope respected; no secrets; docs claims match code or conflict flagged |
| Hosting & DevOps | Rules audit checklist complete; `security_rules.test.ts`; indexes documented (66 at last record); deploy gates order followed; emits no secrets | Rules audit output, Jest, `firestore.indexes.json`, `REPO_ORGANIZATION.md` gates, smoke results | Rules audit no critical/major; no unapproved deploy/secret |

## 3. Per-automation-run review (after every scheduled run)

Runs happen up to 6x/day via `automation/install-schedule.ps1`/cron and write to gitignored `automation/reports/`.

1. **Open the report:** `LATEST_REPORT.md` + `latest-report.json`; note failure count, QA summary (pass/fail/warn/skip), benchmark average/errors/warnings, sources (`api` vs `fixture`).
2. **Triage each new/changed fault:** is it new, recurring, or resolved? Compare with previous history JSON and baseline (e.g. 6 pre-existing backend failures from the 31 Dec 2026 audit).
3. **Classify:** `flake`, `env` (no Chrome/creds/network -> SKIP), `product bug`, `standards gap`, or `doc drift`. Do not turn a SKIP into a pass.
4. **Check secrets:** confirm no bearer tokens/API keys/phone/email leaked into report/evidence/screenshots. If leaked, stop and escalate.
5. **If failure exists:** follow `SELF_TRAINING_PROTOCOL.md` steps 3-7. Add/refresh regression artifact; run gates; log in `LEARNING_LOG.md`.
6. **Update skills/SOPs when one of these triggers hits:**
   - Same fault code appears twice (or any error-severity fault) -> add/update fixture/test and relevant playbook pitfall.
   - A benchmark warning appears on the same preset twice -> review preset/standard or solver, update playbook/skill if rule changed.
   - QA check repeatedly SKIPs due to setup -> document setup step in `qa-tester.md` / env notes, or fix harness (not mark pass).
   - A PR review finds a repeatable pattern -> add checklist/skill line (use `skill-creator` for skill edits).
   - External source (skills.sh, Firebase, Razorpay, Flutter) changes -> update skill only after audit/license review and eval.
   - New fault needs manual workaround -> capture as skill checklist item if reusable.
7. **Score the agent:** use section 1/2; record score in the learning log entry; if < 75 or any hard gate fails, open a fix task and mark status accordingly.
8. **Close-out:** compute/verify the "before vs after" numbers (e.g. benchmark avg 99.3 -> 100, QA fails 2 -> 0), state the commands used, and have a human review before commit.

## 4. Rubric for accepting a skill/SOP change

A skill or playbook update is accepted only if all are true:
- **Trigger evidence:** linked to a fault, PR finding, SOP/research change or repeated manual step (not "nice to have" alone).
- **Source & license:** source URL/date recorded; license compatible and attributed; for skills.sh entries, audit snapshot + manual read of SKILL.md/scripts; no `curl | sh` or unexplained network/secret access.
- **Scope:** one skill/folder or one playbook section; existing skills not overwritten; `skills-lock.json` consistent with disk.
- **Evaluation:** relevant gates run; if the skill affects benchmark/QA, before/after scores recorded; regression artifact added.
- **Security/privacy:** no secrets, PII or production data; scripts reviewed; least privilege.
- **Human review:** owner approves diff; commit/PR follows PR Steward rules.

## 5. Score recording template

```markdown
### Evaluation: <agent> - <date> - <trigger/ref>
- Correctness: __/20 (evidence: )
- Evidence/verification: __/20 (evidence: )
- Safety/security/scope: __/20 (evidence: )
- Domain quality: __/20 (evidence: )
- Learning loop: __/10 (artifact/log: )
- Weighted total: __/100 -> grade __
- Hard gates: pass/fail (details)
- Decision: ship | ship with follow-up | fix before merge | escalate
- Learning log entry: <id or none>
```

## 6. Targets and review cadence

- **Per run:** triage + classify + secret check (daily); fix tasks for real failures.
- **Weekly:** aggregate scores; review top faults by frequency; review skill map and stale knowledge; review accepted learning entries; ensure `DATABASE_STATE.md` current.
- **Monthly/quarterly:** re-baseline benchmark/QA, re-audit Firestore rules, re-check external licenses/audits, update roster status and KPI targets with owner sign-off.

## 7. Known baseline notes (so scores are fair)

- Automation scoring suite: 17 tests; benchmark 14 presets; QA includes API + browser checks that may SKIP without Chrome/creds/admin URL.
- Backend baseline at 31 Dec 2026 audit: 6 pre-existing failing suites; 78/84 passing, 816/827 tests. New failures should be compared against a fresh baseline, not assumed caused by the change.
- Planning fee and tier drift documented in `payments.md`; existing docs/comments may disagree with tests. Score documentation accuracy against current constants/tests and flag conflicts rather than silently changing money values.
- Pre-existing `skills-lock.json` mismatches (`vercel-react-best-practices`, `web-design-guidelines`) were present at 1 Jan 2027; do not penalise a change for not fixing them unless the task covers lock hygiene.
