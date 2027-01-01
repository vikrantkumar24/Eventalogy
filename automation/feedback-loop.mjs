#!/usr/bin/env node
/**
 * Eventalogy feedback loop: turn QA, integration QA and benchmark faults into
 * FIX_PROMPT.md and (optionally) invoke the `opencode` CLI in a dedicated git
 * worktree on branch `auto/fix-<timestamp>`.
 *
 * Safety:
 * - Only tracked uncommitted changes block invocation; untracked files (for
 *   example ANTIGRAVITY_TASK_QUEUE.md) and gitignored reports are ignored.
 * - Fixes happen in a temporary worktree, never in the main checkout.
 * - Changes are committed on the auto/fix-* branch and exported as a patch in
 *   automation/reports/. Nothing is merged, pushed or deployed.
 * - Max 1 attempt per run, hard timeout kills the whole process tree.
 *
 * This is continuous evaluation + fix automation, NOT LLM weight training.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  AUTOMATION_DIR,
  REPO_ROOT,
  REPORTS_DIR,
  ensureDir,
  redactSecrets,
  timestampSlug,
} from "./lib/config.mjs";
import { runProcess, quoteCmdArg } from "./lib/process.mjs";

const WEBSITE_REPO = "D:\\Projects\\Eventology-Website\\src";
const WORKTREE_NOTE =
  "separate website repo, NOT in this auto-fix worktree - write a handoff prompt for the website agent instead of editing";

const DEFAULT_FIX_FILES = {
  "website-partner": [
    `${WEBSITE_REPO} (${WORKTREE_NOTE}; /partner page: remove lead-capture form, add CTA to app.eventalogy.com, keep sections + FAQ)`,
    "automation/run-platform-qa.mjs",
  ],
  "website-home": [`${WEBSITE_REPO} (${WORKTREE_NOTE}; public home page)`, "automation/run-platform-qa.mjs"],
  "website-app": [`${WEBSITE_REPO} (${WORKTREE_NOTE}; public /app page)`, "automation/run-platform-qa.mjs"],
  "studio-login": [
    "studio web app source (separate repo/surface - write a handoff prompt for the studio frontend agent; do not edit blindly)",
    "automation/run-platform-qa.mjs",
  ],
  "app-shell-or-login": [
    "partner/vendor app source (separate repo/surface - write a handoff prompt for the app agent; do not edit blindly)",
    "automation/run-platform-qa.mjs",
  ],
};

const DEFAULT_WORKTREE_ROOT = path.join(os.tmpdir(), "opencode");
const SENSITIVE_PATH_RE = [
  /(^|\/)\.env($|\.)/i,
  /service-account/i,
  /\.(pem|key|p12|pfx)$/i,
  /(^|\/)id_rsa/i,
];

function mdEscape(text) {
  return String(text ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function codeFromId(id, fallback = "FAULT") {
  return String(id || fallback)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "") || fallback;
}

function qaFaultsFromReport(report) {
  const faults = [];
  const qa = report?.qa?.checks || [];
  for (const check of qa) {
    if (check.status !== "fail" && check.status !== "warn") continue;
    const severity = check.status === "fail" ? "error" : "warning";
    faults.push({
      code: `QA_${codeFromId(check.id, "CHECK")}`,
      severity,
      category: "platformQa",
      count: 1,
      benchmarks: [check.id],
      sampleMessages: [
        `${check.name}: expected ${check.expected}; actual ${check.actual}${check.detail ? ` - ${check.detail}` : ""}`,
      ],
      recommendation:
        check.id === "website-partner"
          ? "Make /partner a static marketing page: remove form/input/textarea/select, add CTA link to app.eventalogy.com, keep feature sections and FAQ. Move partner onboarding into the app. This is website-repo work: write a handoff prompt."
          : "Fix the failing platform check (or its harness check in automation/run-platform-qa.mjs) and add/re-run the matching regression check.",
      files: DEFAULT_FIX_FILES[check.id] || ["automation/run-platform-qa.mjs"],
      url: check.url,
      screenshot: check.screenshot || null,
    });
  }
  return faults;
}

function normalizeIntegrationFault(raw, index = 0) {
  const code = raw.code
    ? codeFromId(raw.code)
    : `INTEGRATION_${codeFromId(raw.id || raw.name || raw.check || `FAULT_${index + 1}`)}`;
  const severity =
    raw.severity ||
    (raw.status === "fail" ? "error" : raw.status === "warn" ? "warning" : raw.status === "warning" ? "warning" : "error");
  const message =
    raw.message ||
    raw.sampleMessages?.[0] ||
    raw.detail ||
    raw.evidence ||
    raw.name ||
    raw.summary ||
    `${code} failed`;
  const files =
    (Array.isArray(raw.files) && raw.files.length ? raw.files : null) ||
    (Array.isArray(raw.relevantFiles) && raw.relevantFiles.length ? raw.relevantFiles : null) ||
    ["automation/run-integration-qa.mjs"];
  return {
    code,
    severity: severity === "warning" ? "warning" : "error",
    category: raw.category || "integrationQa",
    count: Number(raw.count || 1),
    benchmarks: raw.benchmarks || raw.affected || (raw.id ? [raw.id] : []),
    sampleMessages: Array.isArray(raw.sampleMessages) && raw.sampleMessages.length ? raw.sampleMessages : [String(message)],
    recommendation:
      raw.recommendation ||
      raw.fix ||
      "Fix the failing integration flow and add or update a regression test in automation/run-integration-qa.mjs (or the suite it invokes).",
    files,
    url: raw.url || null,
    screenshot: raw.screenshot || null,
  };
}

function integrationFaultsFromReport(report) {
  const integration = report?.integration;
  if (!integration) return [];
  const faults = [];
  if (Array.isArray(integration.faults)) {
    integration.faults.forEach((f, i) => faults.push(normalizeIntegrationFault(f, i)));
  }
  if (!faults.length && Array.isArray(integration.checks)) {
    for (const check of integration.checks) {
      if (check.status !== "fail" && check.status !== "warn") continue;
      const raw = {
        ...check,
        code: check.code || `INTEGRATION_${codeFromId(check.id || check.name)}`,
        message: `${check.name || check.id}: expected ${check.expected ?? "n/a"}; actual ${check.actual ?? "n/a"}${check.detail ? ` - ${check.detail}` : ""}`,
      };
      faults.push(normalizeIntegrationFault(raw, faults.length));
    }
  }
  if (faults.length) return faults;
  const failed = Number(
    integration.summary?.fail ??
      integration.summary?.failed ??
      integration.summary?.failedCount ??
      integration.failed ??
      0
  );
  if (failed > 0) {
    faults.push({
      code: "INTEGRATION_QA_FAILED",
      severity: "error",
      category: "integrationQa",
      count: failed,
      benchmarks: [],
      sampleMessages: [
        `Integration QA reported ${failed} failure(s)${integration.reportFile ? ` (see ${integration.reportFile})` : ""}.`,
      ],
      recommendation:
        "Fix the failing integration QA flow and keep its regression test in automation/ (run-integration-qa.mjs when present).",
      files: integration.script ? [integration.script, "automation/run-integration-qa.mjs"] : ["automation/run-integration-qa.mjs"],
    });
  }
  return faults;
}

function normalizePlanAuditFault(raw, index = 0) {
  const code = codeFromId(raw.code || `PLAN_AUDIT_FAULT_${index + 1}`, "PLAN_AUDIT_FAULT");
  const message =
    raw.message ||
    raw.sampleMessages?.[0] ||
    raw.title ||
    `${code} failed on saved plan(s)`;
  return {
    code,
    severity: raw.severity === "warning" ? "warning" : "error",
    category: "planAudit",
    count: Number(raw.count || 1),
    benchmarks: raw.plans || raw.benchmarks || raw.affected || [],
    sampleMessages:
      Array.isArray(raw.sampleMessages) && raw.sampleMessages.length ? raw.sampleMessages : [String(message)],
    recommendation:
      raw.recommendation ||
      "Fix the saved-plan audit finding in the design planner or audit rules, then re-run `node automation/run-plan-audit.mjs` (or `--fixtures` offline) and keep a regression fixture.",
    files:
      Array.isArray(raw.files) && raw.files.length
        ? raw.files
        : ["automation/run-plan-audit.mjs", "automation/lib/plan-audit.mjs"],
  };
}

function planAuditFaultsFromReport(report) {
  const pa = report?.planAudit;
  if (!pa || pa.skipped) return [];
  if (Array.isArray(pa.faults) && pa.faults.length) {
    return pa.faults.map((f, i) => normalizePlanAuditFault(f, i));
  }
  const failed = Number(pa.summary?.fail ?? report?.planAuditFailures ?? 0);
  if (failed > 0) {
    const ids = (pa.plans || [])
      .filter((p) => p && p.status === "fail")
      .slice(0, 20)
      .map((p) => p.designId)
      .filter(Boolean);
    return [
      {
        code: "PLAN_AUDIT_FAILED",
        severity: "error",
        category: "planAudit",
        count: failed,
        benchmarks: ids,
        sampleMessages: [
          `Existing-plan audit reported ${failed} failing saved plan(s)${ids.length ? ` (${ids.slice(0, 8).join(", ")})` : ""}${pa.reportFile ? ` — see ${pa.reportFile}` : ""}.`,
        ],
        recommendation:
          "Fix the failing saved-plan findings described in automation/reports/LATEST_PLAN_AUDIT.md, then re-run `node automation/run-plan-audit.mjs` and keep regression fixtures.",
        files: ["automation/run-plan-audit.mjs", "automation/lib/plan-audit.mjs"],
      },
    ];
  }
  return [];
}

function orchestratorFaultsFromReport(report) {
  const errors = report?.orchestratorErrors || [];
  if (!errors.length) return [];
  return [
    {
      code: "ORCHESTRATOR_ERROR",
      severity: "error",
      category: "orchestrator",
      count: errors.length,
      benchmarks: [],
      sampleMessages: errors.slice(0, 5),
      recommendation:
        "Fix the automation orchestrator/runner crash or timeout first (automation/run-automation.mjs, run-platform-qa.mjs, run-architect-benchmark.mjs, automation/lib/*), then re-run the loop.",
      files: ["automation/run-automation.mjs", "automation/feedback-loop.mjs", "automation/lib/process.mjs"],
    },
  ];
}

export function collectFixFaults(report) {
  const qaFaults = qaFaultsFromReport(report);
  const integrationFaults = integrationFaultsFromReport(report);
  const planAuditFaults = planAuditFaultsFromReport(report);
  const benchFaults = (report?.benchmark?.topFaults || []).map((f) => ({
    code: f.code,
    severity: f.severity,
    category: f.category || "benchmark",
    count: f.count,
    benchmarks: f.benchmarks || [],
    sampleMessages: f.sampleMessages || [],
    recommendation: f.recommendation,
    files: f.files || [],
  }));
  const orchestratorFaults = orchestratorFaultsFromReport(report);
  return [...qaFaults, ...integrationFaults, ...planAuditFaults, ...benchFaults, ...orchestratorFaults];
}

export function buildFixPrompt(report, meta = {}) {
  const faults = collectFixFaults(report);
  const inPlace = Boolean(meta.inPlace);
  const branch = meta.branch || "auto/fix-<timestamp>";
  const worktreePath = meta.worktreePath || "";
  const lines = [];
  lines.push("# Eventalogy auto-fix prompt");
  lines.push("");
  lines.push(`Generated: ${new Date().toISOString()}`);
  lines.push(`Run ID: ${report?.generatedAt || "unknown"}`);
  lines.push(
    `Failure count: ${report?.failureCount ?? "unknown"} (QA failures ${report?.qa?.summary?.fail ?? 0}, integration failures ${report?.integration?.summary?.fail ?? report?.integrationFailures ?? 0}, plan audit failed plans ${report?.planAudit && !report.planAudit.skipped ? report.planAudit.summary?.fail ?? 0 : report?.planAuditFailures ?? 0}, benchmark failed plans ${report?.benchmark?.summary?.failedCount ?? 0})`
  );
  lines.push("");
  lines.push("## Workspace and scope");
  lines.push("");
  if (inPlace) {
    lines.push("- Working directory: the Eventology main repo checkout (in-place mode, legacy).");
    lines.push("- Leave changes uncommitted for human review. Do NOT commit, merge, push or deploy.");
  } else {
    lines.push(`- Working directory: a dedicated auto-fix git worktree${worktreePath ? ` at \`${worktreePath}\`` : ""}.`);
    lines.push(`- Branch: \`${branch}\` (created from current HEAD). The main checkout stays untouched and clean.`);
    lines.push("- The worktree contains the Eventology main repo (backend `eventology_backend/`, automation `automation/`, planner code etc.).");
  }
  lines.push("- You MAY fix backend/planner/API/automation faults here (primarily `eventology_backend/` and `automation/`).");
  lines.push(`- The public website lives in a separate git repo: \`D:\\Projects\\Eventology-Website\` (Next.js \`src/\`). It is NOT part of this worktree. Do NOT edit the main checkout or the website repo from here.`);
  lines.push("- The Flutter mobile app lives in `eventology_app/`. Website, Flutter app and other separate app/studio surfaces are out of scope for this auto-fix worktree: do NOT silently edit them; write a ready-to-use handoff prompt for the dedicated website/app agent instead.");
  lines.push("- Put handoff prompts in `automation/reports/HANDOFF_PROMPTS.md` (gitignored, copied to the main reports folder after the run) and summarize them in your final message under `## Handoff prompts`. Include the target repo, exact files, symptoms, acceptance criteria and tests.");
  lines.push("");
  lines.push("## Rules for the fix agent");
  lines.push("");
  lines.push("- Fix ONLY the faults listed below. Do not refactor unrelated code.");
  if (inPlace) {
    lines.push("- Do NOT deploy, do NOT run git push, do NOT commit, do NOT merge; leave changes in the working tree for human review.");
  } else {
    lines.push("- Do NOT deploy, do NOT run git push, do NOT merge/rebase shared branches, and do NOT touch the main checkout `D:\\Projects\\Eventology` or other worktrees.");
    lines.push(`- Commit your changes on branch \`${branch}\` with a message starting \`chore(auto-fix):\`. Commits are allowed ONLY inside this worktree on this branch. The orchestrator commits any remaining changes on the same branch and exports a patch under the main \`automation/reports/\` folder.`);
  }
  lines.push("- Never read, print, or commit secrets (.env files, service-account JSON, API keys).");
  lines.push("- Add or update regression fixtures/tests for each bug before calling it fixed.");
  lines.push("- Re-run the tests listed at the end. If a fix needs product decisions, write the question in your final notes instead of guessing.");
  lines.push("- Keep the passing benchmark fixture (automation/fixtures/plans/wr-200-pass.json) at 100/100 with zero error faults.");
  lines.push("- Keep the plan-audit fixtures honest: automation/fixtures/plans/audit-good-wedding-300-pass.json must PASS with 100/100 and automation/fixtures/plans/audit-grand-wedding-5000-fail.json must FAIL with actionable egress/stage/dance-floor/toilet/budget suggestions.");
  lines.push("");
  lines.push("## Exact faults");
  lines.push("");
  if (!faults.length) {
    lines.push("No faults were present when this prompt was generated.");
  }
  let n = 0;
  for (const f of faults) {
    n += 1;
    lines.push(`### ${n}. [${f.severity}] ${f.code} x ${f.count}`);
    if (f.benchmarks?.length) lines.push(`- Affected: ${f.benchmarks.join(", ")}`);
    for (const msg of (f.sampleMessages || []).slice(0, 3)) lines.push(`- Evidence: ${msg}`);
    lines.push(`- Fix: ${f.recommendation}`);
    if (f.files?.length) lines.push(`- Relevant files: ${f.files.map((x) => `\`${x}\``).join(", ")}`);
    if (f.url) lines.push(`- URL: ${f.url}`);
    if (f.screenshot) lines.push(`- Screenshot: \`${f.screenshot}\``);
    lines.push("");
  }

  // Detailed per-plan faults for failing live/benchmark results (capped).
  const benchResults = report?.benchmark?.results || [];
  const failing = benchResults.filter((r) => !r.skipped && !r.passed);
  if (failing.length) {
    lines.push("## Failing benchmark plans (detail)");
    lines.push("");
    for (const r of failing) {
      const codes = [...new Set((r.faults || []).filter((x) => x.severity === "error").map((x) => x.code))];
      lines.push(`- ${r.benchmarkId} (${r.source}, score ${r.score}/100): ${codes.join(", ")}`);
    }
    lines.push("");
  }

  // Existing saved-plan audit detail (highlighted 5,000-guest wedding plans + failing plans).
  const planAudit = report?.planAudit;
  if (planAudit && !planAudit.skipped) {
    const paLines = [];
    if (planAudit.summary) {
      paLines.push(
        `- Summary: ${planAudit.summary.total} saved plan(s) audited — pass ${planAudit.summary.pass}, warning ${planAudit.summary.warning}, fail ${planAudit.summary.fail}; avg score ${planAudit.summary.averageScore ?? "n/a"}/100`
      );
    }
    for (const h of (planAudit.highlightedPlans || []).slice(0, 8)) {
      paLines.push(
        `- Highlighted 5,000-guest wedding ${h.designId} (${h.title}): ${String(h.status || "").toUpperCase()} ${h.score}/100 — errors: ${(h.keyFindings || []).join(", ") || "none"}`
      );
    }
    const failingAudit = (planAudit.plans || []).filter((p) => p && p.status === "fail").slice(0, 15);
    for (const p of failingAudit) {
      const codes = (p.findings || []).filter((f) => f.severity === "error").map((f) => f.code);
      paLines.push(`- ${p.designId} (${p.title}, ${p.eventType}, ${p.guestCount} guests): ${codes.join(", ")}`);
    }
    const highlightPlan = (planAudit.plans || []).find((p) => p && p.highlighted && p.suggestions?.length);
    if (highlightPlan) {
      const topSugs = highlightPlan.suggestions.slice(0, 5).map((s) => `${s.title}: ${s.message}`);
      for (const s of topSugs) paLines.push(`- Suggested improvement: ${s}`);
    }
    if (paLines.length) {
      lines.push("## Plan audit detail (existing saved plans)");
      lines.push("");
      lines.push(...paLines);
      lines.push("");
    }
  }

  const integration = report?.integration;
  if (integration?.faults?.length || integration?.checks?.length) {
    const failingChecks = (integration.checks || []).filter((c) => c.status === "fail" || c.status === "warn");
    const lines2 = [];
    for (const c of failingChecks.slice(0, 15)) {
      lines2.push(`- ${c.id || c.name}: [${c.status}] ${c.actual || ""}${c.detail ? ` - ${c.detail}` : ""}`);
    }
    for (const f of (integration.faults || []).slice(0, 15)) {
      const msg = f.message || f.sampleMessages?.[0] || "";
      lines2.push(`- ${f.code || f.id || "FAULT"}: ${Array.isArray(msg) ? msg[0] : msg}`);
    }
    if (lines2.length) {
      lines.push("## Integration QA detail");
      lines.push("");
      lines.push(...lines2);
      lines.push("");
    }
  }

  const files = new Set();
  for (const f of faults) for (const file of f.files || []) files.add(file);
  lines.push("## Recommended code areas");
  lines.push("");
  if (files.size === 0) lines.push("- No specific files identified.");
  for (const file of files) lines.push(`- \`${file}\``);
  lines.push("");
  lines.push("## Regression fixtures");
  lines.push("");
  lines.push(
    "- Keep `automation/fixtures/plans/wr-200-pass.json` (must stay 100/100) and `automation/fixtures/plans/wr-200-fail.json` (must stay failing)."
  );
  lines.push("- Add a fixture plan under `automation/fixtures/plans/` for every new layout bug found, and reference it in `automation/tests/scoring.test.mjs`.");
  lines.push("- Live-captured reference plans are in `automation/fixtures/plans/live-<BENCHMARK-ID>.json` (source labelled).");
  lines.push("- Plan-audit regressions: `automation/fixtures/plans/audit-good-wedding-300-pass.json` (must PASS 100/100) and `automation/fixtures/plans/audit-grand-wedding-5000-fail.json` (must FAIL with actionable findings/suggestions). Add new saved-plan bugs there and cover them in `automation/tests/plan-audit.test.mjs`.");
  lines.push("");
  lines.push("## Tests to run after fixing");
  lines.push("");
  lines.push("```powershell");
  lines.push("cd automation; npm test");
  lines.push("node automation/run-platform-qa.mjs --no-browser");
  lines.push("node automation/run-architect-benchmark.mjs --offline");
  lines.push("node automation/run-plan-audit.mjs --fixtures");
  lines.push("node automation/run-plan-audit.mjs --fixtures --only=audit-good-wedding-300,audit-grand-wedding-5000-fail");
  lines.push("# Full network checks when available:");
  lines.push("node automation/run-plan-audit.mjs");
  lines.push("node automation/run-platform-qa.mjs");
  lines.push("node automation/run-architect-benchmark.mjs");
  lines.push("# If backend design planner changed:");
  lines.push("cd eventology_backend; npx jest src/tests/design_routes.test.ts src/tests/design_preview_share.test.ts --runInBand");
  lines.push("# If planning fee / packages changed:");
  lines.push("cd eventology_backend; npx jest src/tests/planning_fee.test.ts --runInBand");
  lines.push("# If partner APIs changed:");
  lines.push("cd eventology_backend; npx jest src/tests/partner_platform.test.ts --runInBand");
  lines.push("```");
  lines.push("");
  lines.push("## Acceptance");
  lines.push("");
  lines.push("- `automation/reports/LATEST_QA.md` has zero failed checks (skips/warnings explained).");
  lines.push("- `automation/reports/LATEST_BENCHMARK.md` shows zero error faults for evaluated plans; fixture `wr-200-pass` still scores 100.");
  lines.push("- `automation/reports/LATEST_PLAN_AUDIT.md` shows zero failing saved plans (pass/warning only); highlighted 5,000-guest wedding plans have concrete egress/stage/dance-floor/toilets/budget improvements.");
  lines.push("- Plan-audit fixtures behave as expected: `audit-good-wedding-300-pass` PASS 100/100, `audit-grand-wedding-5000-fail` FAIL with actionable suggestions.");
  lines.push("- Integration QA (when present) reports zero failures.");
  lines.push("- `npm test` in `automation/` passes all unit tests.");
  if (inPlace) {
    lines.push("- Changes are left uncommitted in the working tree and summarized for human review.");
  } else {
    lines.push(`- Changes are committed on branch \`${branch}\` (subject starts with \`chore(auto-fix):\`) or clearly listed as uncommitted; nothing is pushed/merged/deployed.`);
  }
  lines.push("");
  const text = lines.join("\n");
  // Larger cap so plan-audit detail + acceptance criteria stay readable together.
  return text.length > 48000 ? `${text.slice(0, 47800)}\n\n...(truncated; see reports/latest-report.json for full details)\n` : text;
}

/**
 * Git guard: blocks only on uncommitted changes to TRACKED files.
 * Untracked files (e.g. ANTIGRAVITY_TASK_QUEUE.md) and gitignored reports do
 * not block auto-fix anymore.
 */
export function checkGitClean(repoRoot = REPO_ROOT) {
  const res = spawnSync("git", ["status", "--porcelain", "--untracked-files=no"], {
    cwd: repoRoot,
    encoding: "utf8",
    timeout: 15000,
    windowsHide: true,
  });
  if (res.error) return { clean: false, reason: `git status failed: ${res.error.message}` };
  if (res.status !== 0) {
    return { clean: false, reason: `git status exited ${res.status}: ${String(res.stderr || "").trim().slice(0, 200)}` };
  }
  const dirty = String(res.stdout || "").trim();
  return {
    clean: dirty.length === 0,
    reason: dirty
      ? `Tracked files have uncommitted changes:\n${dirty.split("\n").slice(0, 12).join("\n")}`
      : null,
    option: "--untracked-files=no (untracked files ignored)",
  };
}

export function checkOpencodeCli() {
  const isWin = process.platform === "win32";
  const bin = process.env.EVENTOLOGY_OPENCODE_BIN || "opencode";
  const res = spawnSync(bin, ["--version"], {
    encoding: "utf8",
    timeout: 15000,
    shell: isWin,
    windowsHide: true,
    cwd: REPO_ROOT,
  });
  if (res.error) return { available: false, reason: `opencode CLI not available: ${res.error.message}` };
  if (res.status !== 0) return { available: false, reason: `opencode --version exited ${res.status}` };
  return { available: true, version: String(res.stdout || "").trim().split("\n")[0] || "unknown" };
}

function gitSync(args, cwd, options = {}) {
  const res = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    timeout: options.timeoutMs ?? 30000,
    windowsHide: true,
    maxBuffer: options.maxBuffer ?? 32 * 1024 * 1024,
    env: options.env || process.env,
  });
  return {
    ok: !res.error && res.status === 0,
    status: res.status,
    stdout: String(res.stdout || ""),
    stderr: String(res.stderr || ""),
    error: res.error ? res.error.message : null,
  };
}

function displayPath(file) {
  const rel = path.relative(AUTOMATION_DIR, file);
  if (rel && !rel.startsWith("..") && !path.isAbsolute(rel)) return rel.replace(/\\/g, "/");
  return file;
}

function isSensitivePath(relPath) {
  const norm = relPath.replace(/\\/g, "/");
  if (/\.env\.example$/i.test(norm)) return false;
  return SENSITIVE_PATH_RE.some((re) => re.test(norm));
}

function parsePorcelain(stdout) {
  const entries = [];
  for (const line of String(stdout || "").split(/\r?\n/)) {
    if (!line.trim()) continue;
    let file = line.slice(3).trim();
    if (file.includes(" -> ")) file = file.split(" -> ").pop().trim();
    if (file.startsWith('"') && file.endsWith('"')) file = file.slice(1, -1);
    entries.push({ status: line.slice(0, 2).trim(), file });
  }
  return entries;
}

function removeNodeModuleLinks(wtPath) {
  for (const rel of ["automation/node_modules", "eventology_backend/node_modules", "node_modules"]) {
    const target = path.join(wtPath, rel);
    try {
      if (!fs.existsSync(target) && !isLink(target)) continue;
      if (!isLink(target)) continue;
      try {
        fs.unlinkSync(target);
      } catch {
        fs.rmdirSync(target);
      }
    } catch {
      // best effort
    }
  }
}

function isLink(p) {
  try {
    return fs.lstatSync(p).isSymbolicLink();
  } catch {
    return false;
  }
}

function linkNodeModules(repoRoot, wtPath) {
  const linked = [];
  for (const rel of ["node_modules", "automation/node_modules", "eventology_backend/node_modules"]) {
    const src = path.join(repoRoot, rel);
    const dst = path.join(wtPath, rel);
    try {
      if (!fs.existsSync(src) || fs.existsSync(dst)) continue;
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.symlinkSync(src, dst, process.platform === "win32" ? "junction" : "dir");
      linked.push(rel);
    } catch {
      // optional convenience only
    }
  }
  return linked;
}

function pickWorktreeNames(repoRoot, baseStamp, worktreeRoot) {
  for (let i = 0; i < 50; i += 1) {
    const stamp = i === 0 ? baseStamp : `${baseStamp}-${i + 1}`;
    const branch = `auto/fix-${stamp}`;
    const wtPath = path.join(worktreeRoot, `automation-fix-${stamp}`);
    const branchExists = gitSync(["show-ref", "--verify", "--quiet", `refs/heads/${branch}`], repoRoot).status === 0;
    if (!branchExists && !fs.existsSync(wtPath)) return { stamp, branch, wtPath };
  }
  throw new Error(`Could not allocate a unique auto-fix branch/worktree for ${baseStamp}`);
}

function createWorktree(repoRoot, baseStamp, worktreeRoot) {
  const head = gitSync(["rev-parse", "HEAD"], repoRoot);
  if (!head.ok) {
    return { error: `Cannot read git HEAD in ${repoRoot}: ${(head.stderr || head.error || "").trim().slice(0, 200)}` };
  }
  const baseSha = head.stdout.trim();
  fs.mkdirSync(worktreeRoot, { recursive: true });
  const names = pickWorktreeNames(repoRoot, baseStamp, worktreeRoot);
  const add = gitSync(["worktree", "add", "-b", names.branch, names.wtPath, "HEAD"], repoRoot, { timeoutMs: 120000 });
  if (!add.ok) {
    return {
      error: `git worktree add failed: ${(add.stderr || add.stdout || add.error || "").trim().slice(0, 400)}`,
      branch: names.branch,
      worktreePath: names.wtPath,
    };
  }
  const linked = linkNodeModules(repoRoot, names.wtPath);
  return { ...names, baseSha, linked };
}

function cleanupWorktree(repoRoot, worktreePath, branch) {
  const out = { removed: false, branchDeleted: false, errors: [] };
  if (!worktreePath) return out;
  try {
    removeNodeModuleLinks(worktreePath);
    const remove = gitSync(["worktree", "remove", "--force", worktreePath], repoRoot, { timeoutMs: 60000 });
    if (remove.ok) out.removed = true;
    else {
      out.errors.push((remove.stderr || remove.error || "worktree remove failed").trim().slice(0, 200));
      try {
        fs.rmSync(worktreePath, { recursive: true, force: true });
        out.removed = true;
      } catch {
        // ignore
      }
    }
    gitSync(["worktree", "prune"], repoRoot);
    if (branch) {
      const del = gitSync(["branch", "-D", branch], repoRoot);
      out.branchDeleted = del.ok;
      if (!del.ok) out.errors.push((del.stderr || "branch delete failed").trim().slice(0, 200));
    }
  } catch (err) {
    out.errors.push(err?.message || String(err));
  }
  return out;
}

function copyHandoffPrompts(wtPath, reportsDir, stamp) {
  const out = [];
  if (!wtPath) return out;
  const candidates = [
    path.join(wtPath, "automation", "reports", "HANDOFF_PROMPTS.md"),
    path.join(wtPath, "automation", "reports", "HANDOFF_PROMPTS.txt"),
  ];
  for (const file of candidates) {
    try {
      if (!fs.existsSync(file)) continue;
      const dest = path.join(reportsDir, `auto-fix-${stamp}-handoff.md`);
      ensureDir(reportsDir);
      fs.copyFileSync(file, dest);
      out.push(displayPath(dest));
    } catch {
      // best effort
    }
  }
  return out;
}

function buildCommitSubject(faults, stamp) {
  const codes = [...new Set(faults.map((f) => f.code))].slice(0, 4);
  const base = codes.length
    ? `chore(auto-fix): ${faults.length} fault group${faults.length === 1 ? "" : "s"} (${codes.join(", ")})`
    : `chore(auto-fix): automated fixes from ${stamp}`;
  return base.length > 110 ? `${base.slice(0, 107)}...` : base;
}

async function defaultAgentRunner(ctx) {
  const isWin = process.platform === "win32";
  const bin = process.env.EVENTOLOGY_OPENCODE_BIN || "opencode";
  if (isWin) {
    const cmd = [quoteCmdArg(bin), "run", "--agent", "build", quoteCmdArg(ctx.instruction)].join(" ");
    return runProcess(cmd, [], {
      cwd: ctx.cwd,
      env: ctx.env,
      timeoutMs: ctx.timeoutMs,
      shell: true,
      windowsHide: true,
    });
  }
  return runProcess(bin, ["run", "--agent", "build", ctx.instruction], {
    cwd: ctx.cwd,
    env: ctx.env,
    timeoutMs: ctx.timeoutMs,
    windowsHide: true,
  });
}

function writeResult(result, reportsDir = REPORTS_DIR) {
  try {
    ensureDir(reportsDir);
    fs.writeFileSync(path.join(reportsDir, "auto-fix-result.json"), JSON.stringify(result, null, 2));
  } catch {
    // best effort
  }
}

function normalizeRunnerResult(res) {
  const r = res || {};
  return {
    exitCode: typeof r.exitCode === "number" ? r.exitCode : typeof r.status === "number" ? r.status : null,
    signal: r.signal || null,
    timedOut: Boolean(r.timedOut),
    error: r.error ? redactSecrets(String(r.error)) : null,
    stdout: String(r.stdout || ""),
    stderr: String(r.stderr || ""),
    durationMs: Number(r.durationMs || 0),
  };
}

/**
 * Write FIX_PROMPT.md and optionally invoke `opencode run --agent build ...`
 * inside a dedicated git worktree/branch (default), then commit remaining
 * changes on that branch and export a patch. Never merges/pushes/deploys.
 *
 * @param {object} report merged automation report
 * @param {object} options { invoke?, timeoutMs?, repoRoot?, reportsDir?, worktree?, worktreeRoot?,
 *   agentRunner?, skipCliCheck?, stamp? }
 */
export async function runFeedbackLoop(report, options = {}) {
  const reportsDir = options.reportsDir || REPORTS_DIR;
  ensureDir(reportsDir);
  const faults = collectFixFaults(report);
  const baseStamp = options.stamp || timestampSlug(new Date());
  const allowInvoke =
    options.invoke !== false && process.env.EVENTOLOGY_AUTO_FIX_INVOKE !== "0" && !options.noInvoke;
  const inPlace =
    options.worktree === false ||
    options.inPlace === true ||
    process.env.EVENTOLOGY_AUTO_FIX_WORKTREE === "0";
  const repoRoot = options.repoRoot || REPO_ROOT;
  const worktreeRoot = options.worktreeRoot || process.env.EVENTOLOGY_AUTO_FIX_WORKTREE_ROOT || DEFAULT_WORKTREE_ROOT;

  const result = {
    generatedAt: new Date().toISOString(),
    ok: true,
    status: "prompt-only",
    promptFile: null,
    promptChars: 0,
    faultGroups: faults.length,
    faultCodes: [...new Set(faults.map((f) => f.code))],
    invoked: false,
    invokedCommand: null,
    reason: null,
    cli: null,
    git: null,
    mode: inPlace ? "in-place" : "worktree",
    branch: null,
    worktreePath: null,
    worktreeKept: false,
    cleanedUp: false,
    baseSha: null,
    commit: null,
    commitSubject: null,
    commitsSinceBase: 0,
    patchFile: null,
    diffstat: "",
    changedFiles: [],
    handoffPromptFiles: [],
    securityWarnings: [],
    timedOut: false,
    exitCode: null,
    signal: null,
    durationMs: 0,
    stdoutTail: "",
    stderrTail: "",
    cleanupHint: null,
    partialChanges: [],
  };

  const writePromptFiles = (meta = {}) => {
    const prompt = buildFixPrompt(report, { inPlace, ...meta });
    const mainPromptPath = path.join(reportsDir, "FIX_PROMPT.md");
    fs.writeFileSync(mainPromptPath, prompt);
    result.promptFile = displayPath(mainPromptPath);
    result.promptChars = prompt.length;
    if (meta.worktreePath) {
      try {
        const wtPromptDir = path.join(meta.worktreePath, "automation", "reports");
        fs.mkdirSync(wtPromptDir, { recursive: true });
        fs.writeFileSync(path.join(wtPromptDir, "FIX_PROMPT.md"), prompt);
      } catch {
        // non-fatal; prompt also lives in main reports
      }
    }
    return prompt;
  };

  // Always write the prompt (dry-run / prompt-only / blocked cases).
  if (!allowInvoke) {
    writePromptFiles();
    result.reason = "Prompt written only (invocation disabled by option or EVENTOLOGY_AUTO_FIX_INVOKE=0).";
    result.status = "prompt-only";
    writeResult(result, reportsDir);
    return result;
  }

  // CLI check (skipped when a test injects agentRunner).
  if (!options.agentRunner && !options.skipCliCheck) {
    const cli = checkOpencodeCli();
    result.cli = cli;
    if (!cli.available) {
      writePromptFiles();
      result.reason = `${cli.reason}. Prompt written only.`;
      result.status = "skipped";
      writeResult(result, reportsDir);
      return result;
    }
  }

  // Git guard: tracked changes only.
  const git = checkGitClean(repoRoot);
  result.git = git;
  if (!git.clean) {
    writePromptFiles();
    result.reason = `Skipped invocation because tracked files have uncommitted changes (${git.reason}). Untracked files do not block auto-fix. Prompt written only.`;
    result.status = "skipped";
    writeResult(result, reportsDir);
    return result;
  }

  let wt = null;
  let stamp = baseStamp;
  if (!inPlace) {
    try {
      wt = createWorktree(repoRoot, baseStamp, worktreeRoot);
    } catch (err) {
      wt = { error: redactSecrets(err?.message || String(err)) };
    }
    if (wt.error) {
      writePromptFiles();
      result.reason = `Could not create dedicated auto-fix worktree (${wt.error}). Prompt written only; nothing was invoked.`;
      result.status = "skipped";
      result.worktreePath = wt.worktreePath || null;
      result.branch = wt.branch || null;
      writeResult(result, reportsDir);
      return result;
    }
    stamp = wt.stamp;
    result.mode = "worktree";
    result.branch = wt.branch;
    result.worktreePath = wt.wtPath;
    result.baseSha = wt.baseSha;
    result.linkedNodeModules = wt.linked;
    result.worktreeKept = true;
    result.cleanupHint = `git -C "${repoRoot}" worktree remove --force "${wt.wtPath}"; git -C "${repoRoot}" branch -D ${wt.branch}`;
  } else {
    result.baseSha = gitSync(["rev-parse", "HEAD"], repoRoot).stdout.trim() || null;
  }

  const workingDir = inPlace ? repoRoot : wt.wtPath;
  const branchLabel = inPlace ? "(in-place)" : wt.branch;
  writePromptFiles(inPlace ? {} : { branch: wt.branch, worktreePath: wt.wtPath });

  const instruction = inPlace
    ? "Read automation/reports/FIX_PROMPT.md and fix the listed platform QA, integration QA and benchmark faults. Follow every rule in that file: fix only the listed faults, never touch secrets, no deploy, no commit, no push, add regression tests and run the listed tests. Leave changes uncommitted for human review."
    : `Read automation/reports/FIX_PROMPT.md and fix the listed platform QA, integration QA and benchmark faults. You are in a dedicated auto-fix worktree on branch ${wt.branch}. Fix backend and automation faults here, write handoff prompts for website or Flutter faults instead of editing those, run the listed tests, commit on this branch with a message starting chore(auto-fix): and never deploy, merge or push.`;

  const timeoutMs = Number(
    options.timeoutMs ?? process.env.EVENTOLOGY_AUTO_FIX_TIMEOUT_MS ?? 900000
  );
  const runner = options.agentRunner || defaultAgentRunner;
  result.invoked = true;
  result.invokedCommand = `opencode run --agent build (cwd ${workingDir})`;
  const env = { ...process.env };
  if (!inPlace && repoRoot) {
    env.EVENTOLOGY_MAIN_REPO = repoRoot;
    const backendEnv = path.join(repoRoot, "eventology_backend", ".env");
    if (!env.EVENTOLOGY_BACKEND_ENV_FILE && fs.existsSync(backendEnv)) {
      env.EVENTOLOGY_BACKEND_ENV_FILE = backendEnv;
    }
  }
  const started = Date.now();
  let raw;
  try {
    raw = await runner({ instruction, cwd: workingDir, env, timeoutMs, branch: branchLabel, timeoutMinutes: timeoutMs / 60000 });
  } catch (err) {
    raw = {
      exitCode: null,
      signal: null,
      timedOut: false,
      error: err?.message || String(err),
      stdout: "",
      stderr: "",
      durationMs: Date.now() - started,
    };
  }
  const res = normalizeRunnerResult(raw);
  result.durationMs = Date.now() - started;
  result.exitCode = res.exitCode;
  result.signal = res.signal;
  result.timedOut = res.timedOut;
  result.stdoutTail = redactSecrets(res.stdout).slice(-4000);
  result.stderrTail = redactSecrets(res.stderr).slice(-2000);

  if (wt) result.handoffPromptFiles.push(...copyHandoffPrompts(wt.wtPath, reportsDir, stamp));

  const finishPreserved = (status, reason) => {
    result.status = status;
    result.ok = false;
    result.reason = reason;
    if (wt) {
      try {
        const st = gitSync(["status", "--porcelain"], wt.wtPath);
        result.partialChanges = parsePorcelain(st.stdout).map((x) => `${x.status} ${x.file}`);
      } catch {
        // ignore
      }
      const headNow = gitSync(["rev-parse", "HEAD"], wt.wtPath).stdout.trim();
      if (headNow && headNow !== wt.baseSha) result.commit = headNow;
      result.worktreeKept = true;
    }
    writeResult(result, reportsDir);
    return result;
  };

  if (res.error) {
    return finishPreserved(
      "invocation-error",
      `opencode invocation error: ${redactSecrets(res.error)}${wt ? " - worktree preserved for debugging." : ""}`
    );
  }
  if (res.timedOut) {
    return finishPreserved(
      "timeout",
      `opencode timed out after ${(timeoutMs / 60000).toFixed(1)} min and its process tree was killed.${wt ? " Worktree preserved for debugging." : ""}`
    );
  }
  if (res.exitCode !== 0) {
    return finishPreserved(
      "invocation-failed",
      `opencode exited with code ${res.exitCode}${res.signal ? ` (signal ${res.signal})` : ""}.${wt ? " Worktree preserved for debugging." : ""}`
    );
  }

  // Success path.
  if (inPlace) {
    const st = gitSync(["status", "--porcelain"], repoRoot);
    const entries = parsePorcelain(st.stdout);
    result.changedFiles = entries.map((x) => ({ status: x.status, file: x.file }));
    for (const e of entries) {
      if (isSensitivePath(e.file)) result.securityWarnings.push(`Sensitive-looking file left uncommitted: ${e.file}`);
    }
    result.ok = true;
    result.status = entries.length ? "in-place-changes" : "no-changes";
    result.reason = entries.length
      ? "opencode finished in-place. Changes were left uncommitted in the main repo for human review; nothing was committed or deployed."
      : "opencode finished with no file changes. Nothing was committed or deployed.";
    writeResult(result, reportsDir);
    return result;
  }

  // Worktree mode: commit any remaining changes on the auto/fix branch.
  const statusRes = gitSync(["status", "--porcelain"], wt.wtPath);
  const entries = parsePorcelain(statusRes.stdout);
  const allowed = [];
  for (const e of entries) {
    if (isSensitivePath(e.file)) result.securityWarnings.push(`Sensitive-looking file NOT committed: ${e.file}`);
    else allowed.push(e.file);
  }
  if (allowed.length) {
    const addArgs =
      result.securityWarnings.length === 0 ? ["add", "-A"] : ["add", "-A", "--", ...allowed];
    const add = gitSync(addArgs, wt.wtPath, { timeoutMs: 120000 });
    if (!add.ok) {
      return finishPreserved("commit-failed", `git add failed: ${(add.stderr || add.error || "").trim().slice(0, 300)}`);
    }
    const staged = gitSync(["diff", "--cached", "--quiet"], wt.wtPath);
    if (staged.status !== 0) {
      const subject = buildCommitSubject(faults, stamp);
      const body = `Automated fixes generated by automation/feedback-loop.mjs.\nFault codes: ${result.faultCodes.join(", ") || "none"}\nBranch: ${wt.branch}`;
      const commit = gitSync(
        [
          "-c",
          "user.name=Eventalogy Auto-Fix",
          "-c",
          "user.email=automation@eventalogy.local",
          "-c",
          "commit.gpgsign=false",
          "commit",
          "-m",
          subject,
          "-m",
          body,
        ],
        wt.wtPath,
        { timeoutMs: 120000 }
      );
      if (!commit.ok) {
        return finishPreserved(
          "commit-failed",
          `Auto-fix changes exist but git commit failed: ${(commit.stderr || commit.stdout || commit.error || "").trim().slice(0, 300)}`
        );
      }
    }
  }

  const headSha = gitSync(["rev-parse", "HEAD"], wt.wtPath).stdout.trim();
  if (!headSha || headSha === wt.baseSha) {
    const cleaned = cleanupWorktree(repoRoot, wt.wtPath, wt.branch);
    result.ok = true;
    result.status = "no-changes";
    result.cleanedUp = cleaned.removed;
    result.worktreeKept = !cleaned.removed;
    result.reason = cleaned.removed
      ? "opencode finished with no changes; worktree and branch were removed. Nothing committed or deployed."
      : `opencode finished with no changes; worktree cleanup had issues: ${cleaned.errors.join("; ")}`;
    writeResult(result, reportsDir);
    return result;
  }

  // Gather commit info, diffstat and patch from baseSha..HEAD.
  result.commit = headSha;
  result.commitSubject = gitSync(["log", "-1", "--format=%s", "HEAD"], wt.wtPath).stdout.trim();
  result.commitsSinceBase = Number(gitSync(["rev-list", "--count", `${wt.baseSha}..HEAD`], wt.wtPath).stdout.trim() || 0);
  result.diffstat = gitSync(["diff", "--stat", `${wt.baseSha}..HEAD`], wt.wtPath).stdout.trim();
  const nameStatus = gitSync(["diff", "--name-status", `${wt.baseSha}..HEAD`], wt.wtPath).stdout;
  result.changedFiles = nameStatus
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((line) => {
      const [status, ...rest] = line.split("\t");
      return { status, file: rest.join("\t") };
    });
  const fmt = gitSync(["format-patch", `${wt.baseSha}..HEAD`, "--stdout"], wt.wtPath, { maxBuffer: 64 * 1024 * 1024 });
  const patchContent = fmt.ok && fmt.stdout.trim()
    ? fmt.stdout
    : gitSync(["diff", `${wt.baseSha}..HEAD`], wt.wtPath, { maxBuffer: 64 * 1024 * 1024 }).stdout;
  const patchPath = path.join(reportsDir, `auto-fix-${stamp}.patch`);
  fs.writeFileSync(patchPath, patchContent);
  result.patchFile = displayPath(patchPath);
  result.worktreeKept = true;
  result.ok = true;
  result.status = "committed";
  result.reason =
    `opencode finished and changes were committed on branch ${wt.branch} (${result.commit.slice(0, 12)}). ` +
    `Patch written to ${result.patchFile}. Review and merge manually; nothing was merged, pushed or deployed.`;
  writeResult(result, reportsDir);
  return result;
}

async function main() {
  const argv = process.argv.slice(2);
  const args = new Set(argv);
  const reportPath = path.join(REPORTS_DIR, "latest-report.json");
  if (!fs.existsSync(reportPath)) {
    console.error("No automation/reports/latest-report.json found. Run node automation/run-automation.mjs first.");
    process.exit(2);
  }
  const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
  if (!report.failureCount && !collectFixFaults(report).length) {
    console.log("No failures in latest report; nothing to fix.");
    process.exit(0);
  }
  const timeoutArg = argv.find((a) => a.startsWith("--timeout-ms="));
  const result = await runFeedbackLoop(report, {
    invoke: !args.has("--no-invoke"),
    worktree: !(args.has("--in-place") || args.has("--no-worktree")),
    timeoutMs: timeoutArg ? Number(timeoutArg.split("=")[1]) : Number(process.env.EVENTOLOGY_AUTO_FIX_TIMEOUT_MS || 900000),
  });
  console.log(`FIX_PROMPT written: ${result.promptFile} (${result.promptChars} chars, ${result.faultGroups} fault groups)`);
  if (result.branch) console.log(`Branch: ${result.branch}`);
  if (result.worktreePath) console.log(`Worktree: ${result.worktreePath}${result.worktreeKept ? " (kept for review)" : ""}`);
  if (result.commit) console.log(`Commit: ${result.commit} - ${result.commitSubject}`);
  if (result.patchFile) console.log(`Patch: ${result.patchFile}`);
  if (result.handoffPromptFiles?.length) console.log(`Handoff prompts: ${result.handoffPromptFiles.join(", ")}`);
  console.log(`Auto-fix: ${result.invoked ? `invoked opencode (exit ${result.exitCode})` : "prompt only"} - ${result.reason}`);
  process.exit(result.invoked && result.ok === false ? 1 : 0);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err) => {
    console.error("Feedback loop crashed:", redactSecrets(err?.stack || err?.message || String(err)));
    process.exit(2);
  });
}
