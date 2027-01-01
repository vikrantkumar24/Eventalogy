# Agent Academy Learning Log

> Append-only register of learning changes. Last updated: 1 Jan 2027.
> Rules: never include secrets, tokens, `.env` values or real customer/vendor PII. One entry per accepted learning change (or rejected proposal worth remembering). Use `SELF_TRAINING_PROTOCOL.md` for the workflow and `AGENT_EVALUATION.md` for scoring.

## How to use

- Add new entries at the bottom under `## Entries` (do not rewrite old entries; mark status changes in a new row/line).
- Prefix IDs with date: `YYYYMMDD-<agent-short>-<slug>`.
- Keep `evidence` to commands + key results (no secret values). Link repo paths in backticks; external links where applicable.
- Update `status` from `proposed` -> `in-progress` -> `accepted` or `rejected`/`superseded`; include reviewer and date when accepted.
- A code fix without a regression artifact is not accepted (unless the entry explains why a checklist-only change is the only possible evidence).

## Entry template (copy this)

```markdown
### YYYYMMDD-<agent>-<short-slug>
- **Date:** YYYY-MM-DD
- **Agent / department:** <agent name> (`AGENT_ROSTER.md` #N)
- **Trigger:** qa | benchmark | pr | incident | research | manual
- **Fault code / check / benchmark:** <e.g. QA_WEBSITE_PARTNER | EXIT_WIDTH_WARNING | WR-200-HALL | PR review | none>
- **Severity:** error | warning | informational
- **Root cause:** <1-2 sentences, verified in code/docs>
- **Evidence:** <command + key output; report path if sanitised; no secrets>
- **Regression artifact:** <path(s) to fixture/test/check, or "checklist only: reason">
- **Change:** <files/skills/playbooks changed; commit/PR ref>
- **Evaluation:** <gate commands + before/after score or status>
- **Status:** proposed | in-progress | accepted | rejected | superseded
- **Reviewed by / date:** <name/role> YYYY-MM-DD
- **Follow-up:** <owner + next check date, or none>
```

## Entries

### 20270101-academy-skills-bootstrap
- **Date:** 2026-12-31 to 2027-01-01 (worktree/commit date 2027-01-01)
- **Agent / department:** Self-Improvement Loop + PR Steward / Docs & Git Steward (cross-department)
- **Trigger:** manual (research + repo integration task on `feat/agent-skills-training`, base `origin/main` 37e8cf1)
- **Fault code / check / benchmark:** none (knowledge/skill gap: agents had only 5 design/frontend skills and no academy playbooks)
- **Severity:** informational
- **Root cause:** No shared operating manuals or department skill map; existing `.agents/skills/` covered UI/frontend only; skills.sh ecosystem not wired to Eventalogy departments.
- **Evidence:** Researched skills.sh catalog/topics via `skills.sh` (docs, topics: design, testing, databases, mobile, agent workflows; CLI `npx skills find` queries); reviewed existing `.agents/skills/` + `skills-lock.json` (v1); inspected project docs (`docs/PLATFORM_V2_API.md`, `docs/STUD_20_AGENT_AUDIT_2026-12-31.md`, `automation/README.md`, `DATABASE_GUIDE.md`, `REPO_ORGANIZATION.md`).
- **Regression artifact:** n/a for docs/skills; links/paths and lock hashes verified (see Change/Evaluation).
- **Change:** Added 10 reviewed skills under `.agents/skills/` (`archlang`, `code-review`, `firebase-security-rules-auditor`, `flutter-build-responsive-layout`, `playwright-best-practices`, `razorpay-webhooks`, `skill-creator`, `systematic-debugging`, `verification-before-completion`, `xlsx`), updated `skills-lock.json`; added `.agents/skills/README.md`; added `docs/agent-academy/` (`AGENT_ROSTER.md`, `SELF_TRAINING_PROTOCOL.md`, 10 playbooks, `AGENT_EVALUATION.md`, `LEARNING_LOG.md`). No backend/website/Flutter code changed; no deploy.
- **Evaluation:** `npx skills list --json` shows tracked project skills; new lock hashes recomputed and matched to disk (v1 folder-hash); Markdown repo links checked; all 10 new skills sourced from skills.sh with license/source recorded in `.agents/skills/README.md`. Pre-existing lock-hash mismatch for `vercel-react-best-practices` and `web-design-guidelines` recorded, not modified.
- **Status:** accepted (pending human merge review)
- **Reviewed by / date:** human review pending at time of writing (worktree committed, not merged/deployed)
- **Follow-up:** PR Steward review; next quarterly skill audit; candidate next skills: `firebase-firestore-enterprise-native-mode`, `flutter-add-widget-test`, `documentation-and-adrs`, `requesting-code-review` (see `.agents/skills/README.md` gaps).
