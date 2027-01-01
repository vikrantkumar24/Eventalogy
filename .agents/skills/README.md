# Eventalogy Shared Skills

Last reviewed: 1 Jan 2027 (`feat/agent-skills-training`). Skills are shared agent instructions in `.agents/skills/<name>/SKILL.md` with supporting files; `skills-lock.json` tracks source, path and content hash. See `docs/agent-academy/SELF_TRAINING_PROTOCOL.md` for how skills are evaluated and updated.

Agents load skills from `.agents/skills/` (OpenCode, Claude Code, Cursor, Copilot, Gemini CLI, Codex, Windsurf, etc. via the skills CLI / universal `.agents` directory). Do not put secrets or company data in any skill file.

## Skill-to-department map

| Skill | Used by (agents / departments) | Use when | Source (skills.sh / repo) | License | skills.sh audits (1 Jan 2027 snapshot) |
|---|---|---|---|---|---|
| `apple-design` *(existing)* | Client Planner / Studio; UI/frontend | Fluid motion, gesture-driven UI, spring animations, typography, Apple-style feel | https://skills.sh/emilkowalski/skills/apple-design | See upstream `emilkowalski/skills` (existing copy) | not re-checked this pass |
| `frontend-design` *(existing)* | Client Planner / Studio; website UI | Distinctive visual direction for new UI or redesigns | https://skills.sh/anthropics/skills/frontend-design | LICENSE.txt in folder (Anthropic) | not re-checked this pass |
| `ui-ux-pro-max` *(existing)* | Client Planner / Studio; website UI | Design systems, searchable UI/UX data, stack rules (incl. Flutter) | https://skills.sh/nextlevelbuilder/ui-ux-pro-max-skill/ui-ux-pro-max | see upstream (existing copy) | not re-checked this pass |
| `vercel-react-best-practices` *(existing)* | Client Planner / Studio; website UI | React/Next performance rules | https://skills.sh/vercel-labs/agent-skills/vercel-react-best-practices | see upstream (existing copy) | not re-checked this pass |
| `web-design-guidelines` *(existing)* | Client Planner / Studio; website UI | Web interface accessibility/UX review rules | https://skills.sh/vercel-labs/agent-skills/web-design-guidelines | see upstream (existing copy) | not re-checked this pass |
| `archlang` *(new)* | Architect / Space Planner; Client Studio | Author/validate floor plans as `.arch` text, export SVG/PNG/PDF/DXF, check rooms/doors/clearances deterministically (needs `archlang` CLI or MCP; never run bare `arch`) | https://skills.sh/chanmeng666/archlang/archlang - repo `chanmeng666/archlang` | MIT | Pass / Pass / Warn |
| `code-review` *(new)* | GitHub PR Steward; all agents before merge | Two-axis review of diff since a fixed point: Standards vs Spec, run as parallel subagents | https://skills.sh/mattpocock/skills/code-review - repo `mattpocock/skills` | MIT | Pass / Pass / Warn |
| `firebase-security-rules-auditor` *(new)* | Hosting & DevOps; Admin & Operations; Vendor & Venue | Red-team audit of Firestore/Storage rules: update bypass, authority source, ownership+`hasOnly`, size/type limits, business logic | https://skills.sh/firebase/agent-skills/firebase-security-rules-auditor - repo `firebase/agent-skills` | Apache-2.0 | Pass / Pass / Pass |
| `flutter-build-responsive-layout` *(new)* | QA Breakpoint Tester; Client Planner / Studio | Adaptive Flutter layouts with `MediaQuery.sizeOf`, `LayoutBuilder`, constraints; avoids device-type/orientation checks | https://skills.sh/flutter/agent-plugins/flutter-build-responsive-layout - repo `flutter/agent-plugins` | BSD-3-Clause | Pass / Pass / Pass |
| `playwright-best-practices` *(new)* | QA Breakpoint Tester; Self-Improvement Loop | Writing/debugging Playwright tests, selectors, fixtures, CI, flaky tests, mobile/responsive, API/visual/a11y/security testing (59 reference files) | https://skills.sh/currents-dev/playwright-best-practices-skill/playwright-best-practices - repo `currents-dev/playwright-best-practices-skill` | MIT | Pass / Pass / Fail |
| `razorpay-webhooks` *(new)* | Payments & Planning Fee | Razorpay webhook signature verification (HMAC-SHA256 over raw body), event types, setup, handler/idempotency references and Express/FastAPI/Next.js examples | https://skills.sh/hookdeck/webhook-skills/razorpay-webhooks - repo `hookdeck/webhook-skills` | MIT (LICENSE copied) | Pass / Pass / Warn |
| `skill-creator` *(new)* | Self-Improvement Loop; any agent authoring skills | Draft, test, evaluate and improve skills; description triggering tests, eval viewer scripts | https://skills.sh/anthropics/skills/skill-creator - repo `anthropics/skills` | Apache-2.0 (LICENSE.txt in folder) | Pass / Warn / Warn |
| `systematic-debugging` *(new)* | All agents, especially Self-Improvement Loop and QA | Root-cause-first debugging: reproduce, trace, hypothesis, verify; 3-strike stop rule | https://skills.sh/obra/superpowers/systematic-debugging - repo `obra/superpowers` | MIT | Pass / Pass / Pass |
| `verification-before-completion` *(new)* | All agents (completion gate) | No "done/fixed/passing" without a fresh verification command and output evidence | https://skills.sh/obra/superpowers/verification-before-completion - repo `obra/superpowers` | MIT | Pass / Pass / Pass |
| `xlsx` *(new)* | Vendor & Venue Partnerships; Admin & Operations; Production & Work Orders; data analysis | Create/edit/analyze `.xlsx/.xlsm/.csv/.tsv` with openpyxl/pandas; formulas, recalc and error checks; financial-model conventions | https://skills.sh/anthropics/skills/xlsx - repo `anthropics/skills` | Apache-2.0 (LICENSE.txt in folder) | Pass / Pass / Pass |

Audit columns are Gen Agent Trust Hub / Socket / Snyk as shown on skills.sh on 1 Jan 2027. These are snapshots, not guarantees; re-check before any update (see https://vercel.com/kb/bulletin/security-bulletin-malicious-agent-skills-listed-on-skills-sh). The low-install community skills (`archlang`, `razorpay-webhooks`) were manually inspected for this pass; they are docs + examples, reviewed for network/shell/secret patterns.

Department detail and caveats live in `docs/agent-academy/`:
- `architect-planner.md`, `production-work-orders.md`, `vendor-partner.md`, `client-planner-studio.md`, `payments.md`
- `admin-operations.md`, `qa-tester.md`, `self-improvement-loop.md`, `pr-steward.md`, `hosting-devops.md`
- `AGENT_ROSTER.md`, `SELF_TRAINING_PROTOCOL.md`, `AGENT_EVALUATION.md`, `LEARNING_LOG.md`

## Install and update workflow (skills.sh)

The `skills` CLI is the official installer for skills.sh (`https://github.com/vercel-labs/skills`). Docs: https://www.skills.sh/docs and https://www.skills.sh/docs/cli.

**Search and preview**
```powershell
$env:DISABLE_TELEMETRY = "1"          # optional; opt out of anonymous telemetry
npx skills find "firebase firestore"
npx skills add owner/repo --list      # preview skills in a repo without installing
```
You can also browse https://www.skills.sh/topic (design, testing, databases, mobile, agent-workflows) and skill pages for audits/install counts.

**Install one skill into this repo**
```powershell
npx skills add <owner/repo> --skill <skill-name> -y
npx skills list --json
```
- Run from the repo root/worktree; project scope installs into `.agents/skills/<name>` and updates `skills-lock.json` (v1 format in the CLI used here: `source`, `sourceType`, `skillPath`, `computedHash`).
- Always target explicit `--skill` names; never `--all` or multiple unrelated skills.
- Review the installed `SKILL.md` (and any scripts/references) before use. If a repo is huge/slow or `npx skills add` hangs (e.g. `hookdeck/webhook-skills` scans hundreds of provider skills), fetch only the skill folder from GitHub raw/codeload, copy it in with its repo `LICENSE`, and add the lock entry using the CLI or the v1 hash algorithm (section below).
- Do not overwrite existing skills; use `--rename <new-name>` if a collision is intended.

**Check for updates (read-only)**
```powershell
npx skills check
npx skills update <skill-name> -y    # only after review/approval
npx skills install                   # restore from skills-lock.json in a fresh clone
```
- `skills-lock.json` v1 entries do not pin a commit; newer CLI versions (v2 lock) add `commit` and a different folder-hash format. Before upgrading the CLI or lock format, test in a scratch directory, review the lock diff, and verify hashes.
- Update one skill at a time; re-check source license + skills.sh audits; re-run relevant eval gates; keep skill files + README + lock in the same commit. Never auto-update skills from the automation loop.
- Observed environment: local Node v22.13.0 ran CLI 1.5.18 (v1 lock). Upstream README asks Node >= 22.20 for newest CLI; check `npx skills --version` before using newer lock features.

**What `skills-lock.json` hashes (v1, CLI 1.5.18)**
- For each skill folder, list all files (skip `.git`, `node_modules`), relative paths with `/`, sort with `localeCompare`, feed `relativePath` then file bytes into SHA-256, output hex. v2 lock (newer CLI) uses a different path/length/content format; do not mix formats.
- In this pass all 10 new entries were verified hash-consistent with disk. `vercel-react-best-practices` and `web-design-guidelines` (existing) did not match the v1 folder hash at the start of this pass and were left untouched; run `npx skills check` read-only and resolve upstream before editing them.

## Security and quality rules for skills

1. **Registry risk is real.** skills.sh is a community directory; Vercel publishes a security bulletin about malicious agent skills. Prefer official/first-party sources (`firebase`, `flutter`, `anthropics`, `vercel-labs`) and high-install skills with clean audits.
2. **Read before you run.** Skills are instructions and may include scripts or shell directives. `xlsx`, `skill-creator`, `systematic-debugging` and `razorpay-webhooks` include scripts/examples in this repo; run them only after review, inside the worktree, without secrets in env/output.
3. **No secrets/PII.** Never put tokens, `.env` values, service-account JSON, partner documents or customer data in skills, tests, fixtures or prompts.
4. **License/attribution.** Record skills.sh URL, source repo, license and audit snapshot in the table above. Keep upstream `LICENSE`/`LICENSE.txt` where included (e.g. `razorpay-webhooks`, `skill-creator`, `xlsx`). Do not copy unlicensed content verbatim.
5. **Eval gate.** Any skill change must pass the gates in `docs/agent-academy/SELF_TRAINING_PROTOCOL.md` section 6 and be accepted under `AGENT_EVALUATION.md` section 4; human review before commit.
6. **Minimal capability.** Do not install skills that add network credentials, telemetry, global config or installers (`curl | sh`); do not disable audit checks (`--bypass-audit`).

## Known gaps / next candidates

- `firebase-firestore-enterprise-native-mode` (firebase/agent-skills) - Firestore data model/index/security reference; skipped to keep this pass at 10 skills (rules auditor already added).
- `flutter-add-widget-test` (flutter/agent-plugins) - widget test patterns; skipped to keep this pass at 10.
- `documentation-and-adrs` (addyosmani/agent-skills) - ADR/documentation structure for PR Steward.
- `requesting-code-review` / `finishing-a-development-branch` (obra/superpowers) - subagent review template and branch-close checklist; `code-review` covers the two-axis review.
- `razorpay/slashdocs` official Razorpay docs skill - small install base; `razorpay-webhooks` covers webhook security.
- CAD/floor-plan skills on skills.sh are thin: `svd-ai-lab/sim-skills@floorplan-digitization` looked relevant but the GitHub repo was unreachable, and `eachlabs/skills@floor-plan-generation` depends on an external API. `archlang` is the reviewed open-source (MIT) alternative; deeper Eventalogy spatial standards live in `docs/agent-academy/architect-planner.md`.
- `skills-lock.json` pre-existing hash mismatches noted above.
