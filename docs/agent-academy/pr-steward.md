# GitHub PR Steward / Docs & Git Steward Playbook

> Owner: GitHub PR Steward / Docs & Git Steward agent. Last reviewed: 1 Jan 2027.
> Related skills: `code-review`, `verification-before-completion`.
> Read first: `AGENT_ROSTER.md` (agent 9), `../../REPO_ORGANIZATION.md`, `../../AGENTS.md`, `../../README.md`.

## Scope

- Branch/worktree hygiene, PR scope and description, review dispatch, docs accuracy, changelog/register updates, link checks.
- Own docs and repo-register files: `README.md`, `REPO_ORGANIZATION.md`, `DATABASE_GUIDE.md`, `DATABASE_STATE.md`, `docs/`, `.agents/skills/README.md`, `skills-lock.json`, `architecture_specifications/`.
- Do not edit product code owned by another agent unless the task explicitly includes it; never touch another agent's worktree.

## Repo rules (from `REPO_ORGANIZATION.md` section 5 and `AGENTS.md`)

- One task = one branch = one worktree; naming `<type>/<scope>-<task>` (e.g. `feat/agent-skills-training`, `docs/repo-steward`).
- Worktree locations live under `C:\Users\Admin\.local\share\opencode\worktree\8ba6fa\`; main checkout `D:\Projects\Eventology` holds core app/backend. Website worktree/checkout (`D:\Projects\Eventology-Website`) is separate; do not edit it from this repo.
- Keep one canonical doc per topic; update `REPO_ORGANIZATION.md` section 1/6 after merges, branch changes or gate completion; update `DATABASE_GUIDE.md` changelog + regenerate `DATABASE_STATE.md` after DB/taxonomy changes.
- No deploys, no pushes/merges by automation; no hard deletes; no secrets in public docs (private email guide `INTERNAL_EMAILS.md` is private repo only).

## PR / review workflow

1. **Pin the scope.** State base commit/branch, task, owned files, out-of-scope paths. Verify with `git status` and `git diff --stat origin/main...HEAD` (or merge-base).
2. **Standards axis (code-review skill):** check repo standards sources (`AGENTS.md`, `README.md`, `REPO_ORGANIZATION.md`, `DATABASE_GUIDE.md`, `architecture_specifications/`, language conventions) plus Fowler smell baseline (judgement calls, repo standards override). Skip findings already enforced by tooling.
3. **Spec axis:** find the originating task/spec (`docs/PLATFORM_V2_API.md`, audit, task prompt, Drive SOP summary). Report missing/partial requirements and scope creep separately. If no spec exists, say so; do not invent one.
4. **Parallel review:** run both axes as separate subagent reviews when available; aggregate under `## Standards` and `## Spec`; do not rerank findings across axes. End with counts per axis and worst issue per axis.
5. **Verify evidence:** run the actual tests/checks; quote fresh output (`verification-before-completion`). Skips need reasons. Docs-only changes still need link/path checks.
6. **Fix and re-review:** fix Critical immediately, Important before proceeding; note Minor with owner. Push back with technical evidence if review is wrong.
7. **Commit/PR:** one logical change per commit; clear message (`docs: ...`, `feat(scope): ...`, `fix(scope): ...`); PR body lists what changed, files, commands run + results, known gaps/risks, and confirmation no secrets/deploys. Verify `git diff --check` and no unintended files (reports, `data_audit/`, screenshots are gitignored).
8. **Close:** update `REPO_ORGANIZATION.md` log/register if branch/merge/gate changed; update `LEARNING_LOG.md` for learning changes; leave branch clean.

## Docs / link check checklist

- [ ] Every repo-relative Markdown link/path exists (case-sensitive on Linux/GitHub; watch spaces/encoding).
- [ ] External URLs are real and current; skills sources include skills.sh URL + repo/license/audit note.
- [ ] Dates and version claims are current; stale statements are corrected or explicitly marked as snapshot with source.
- [ ] Code references match actual paths/symbols (grep before adding file paths).
- [ ] Commands are copy-paste safe for Windows PowerShell and note bash equivalents where needed.
- [ ] No secrets, tokens, service-account paths with credentials, or customer/vendor PII.
- [ ] Skills map matches `.agents/skills/` and `skills-lock.json`; existing skills not overwritten.

## Commands

```powershell
git status
git log --oneline -5
git diff --stat origin/main...HEAD
git diff --check
# docs link/path check (example)
Get-ChildItem docs/agent-academy/*.md, .agents/skills/README.md | Select-String -Pattern '\]\(([^)]+)\)'
```

```powershell
cd automation; npm test
cd eventology_backend; npx tsc --noEmit
```

## Known pitfalls from our history

- **Docs drift from code is common.** Examples found during the academy pass: tier boundary comments/labels say INR 12L/15L while code/tests use 200000/500000; planning fee docs mention 14999/19999/119999 while code defaults/tests are 4999/9999/19999; `margin_guardian_service.ts` comment says 20% canonical while V2 constant is 0 bps (100% vendor); hosting docs mention Render while current runtime is Cloud Run and MilesWeb. Record conflicts and source of truth; do not silently pick a side.
- **Pre-existing skill lock mismatches.** At the 1 Jan 2027 audit, `vercel-react-best-practices` and `web-design-guidelines` hashes in `skills-lock.json` did not match the local CLI v1 folder-hash algorithm (other 5 originals matched). Left untouched in this pass; mention if running `npx skills check` rather than rewriting silently.
- **Research/SOP files may not be tracked here.** `floorplan_research_2026-12-31.md` is cited by `automation/README.md` but not committed in this worktree; VL-01/DEPT-04 are Drive SOPs. Reference them as external sources and do not invent local paths.
- **Website checkout is separate.** Do not link relative paths into `D:\Projects\Eventology-Website` as if they are in this repo; note them as external.
- **Reports are gitignored.** `automation/reports/` (history, screenshots, FIX_PROMPT) must not be committed; attach sanitised excerpts to learning log/PR instead.
- **One task = one worktree.** Frozen/other worktrees (`platform-backend`, `vendor-app-update`, `party-chat-web`, etc.) belong to other agents; never edit/merge/delete them.
- **No auto-fix commits.** The self-improvement loop leaves diffs uncommitted for human review; PR steward commits only after review and tests.
- **UTF-8/encoding:** PowerShell console may show mojibake for old docs; verify file bytes/links in UTF-8 before "fixing" encoding wholesale.

## Escalation

- Merge conflicts, cross-worktree ownership questions, deleting/moving branches/worktrees, force-push/history rewrite -> human maintainer.
- Suspected leaked secret in diff/history -> stop, notify maintainer, do not echo the secret.
- Conflicting specs or product decisions -> product owner; document both options.
- Any deploy/merge to main -> human approval only.

## Reference sources

- `../../REPO_ORGANIZATION.md` (worktrees, gates, rules, log)
- `../../AGENTS.md` (DB and browser rules)
- `../../README.md` (repo structure)
- `../../automation/README.md` (reports/ignore behaviour)
- `docs/agent-academy/SELF_TRAINING_PROTOCOL.md`, `AGENT_EVALUATION.md`
- skills.sh sources: `https://skills.sh/mattpocock/skills/code-review` (MIT), `https://skills.sh/obra/superpowers/verification-before-completion`
