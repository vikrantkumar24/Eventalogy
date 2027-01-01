# Eventalogy Agent Academy

Operating manuals for Eventalogy department agents. Last updated: 1 Jan 2027 (feat/agent-skills-training).

## Start here

- [AGENT_ROSTER.md](AGENT_ROSTER.md) - 10 specialised agents, missions, owned files, KPIs, escalation, current status.
- [SELF_TRAINING_PROTOCOL.md](SELF_TRAINING_PROTOCOL.md) - continuous learning loop (not weight training): knowledge base, failure memory, regression fixtures, skill/SOP revisions, eval gates, human boundaries, security.
- [AGENT_EVALUATION.md](AGENT_EVALUATION.md) - scoring rubric, department KPIs/gates, how to update skills after each automation run.
- [LEARNING_LOG.md](LEARNING_LOG.md) - append-only learning log template + bootstrap entry.
- [../../.agents/skills/README.md](../../.agents/skills/README.md) - installed skills, skill-to-department map, sources/licenses/audits, install/update workflow.

## Department playbooks

| Agent | Playbook |
|---|---|
| 1. Architect / Space Planner | [architect-planner.md](architect-planner.md) |
| 2. Event Production & Work Orders | [production-work-orders.md](production-work-orders.md) |
| 3. Vendor & Venue Partnerships | [vendor-partner.md](vendor-partner.md) |
| 4. Client Planner / Studio | [client-planner-studio.md](client-planner-studio.md) |
| 5. Payments & Planning Fee | [payments.md](payments.md) |
| 6. Admin & Operations | [admin-operations.md](admin-operations.md) |
| 7. QA Breakpoint Tester | [qa-tester.md](qa-tester.md) |
| 8. Self-Improvement Loop | [self-improvement-loop.md](self-improvement-loop.md) |
| 9. GitHub PR Steward / Docs & Git Steward | [pr-steward.md](pr-steward.md) |
| 10. Hosting & DevOps | [hosting-devops.md](hosting-devops.md) |

## Shared project references

- [../../AGENTS.md](../../AGENTS.md) - database and company-browser rules.
- [../../DATABASE_GUIDE.md](../../DATABASE_GUIDE.md) and [../../DATABASE_STATE.md](../../DATABASE_STATE.md) - Firestore schema/rules and generated live counts.
- [../PLATFORM_V2_API.md](../PLATFORM_V2_API.md) - Platform V2 API contract.
- [../STUD_20_AGENT_AUDIT_2026-12-31.md](../STUD_20_AGENT_AUDIT_2026-12-31.md) - codebase audit and gaps.
- [../../automation/README.md](../../automation/README.md) - QA, benchmark and self-improvement harness.
- [../../REPO_ORGANIZATION.md](../../REPO_ORGANIZATION.md) - worktrees, deploy gates and infra map.

## Quick commands

```powershell
cd automation
npm test                 # 17 scoring tests
npm run qa               # platform QA -> reports/LATEST_QA.md
npm run benchmark -- --offline
npm run all              # QA + benchmark -> reports/LATEST_REPORT.md
```

```powershell
cd eventology_backend
npx tsc --noEmit
```

```powershell
npx skills list --json                    # installed project skills
npx skills find <query>                   # search skills.sh
npx skills add owner/repo --skill <name>  # install + update skills-lock.json
```

External references not tracked in this worktree: Google Drive SOPs VL-01 (partner onboarding) and DEPT-04 (production/work orders), and `floorplan_research_2026-12-31.md` (cited in `automation/README.md`). Access company Drive via the real Chrome profile `info.eventalogyint@gmail.com` only (`AGENTS.md`).
