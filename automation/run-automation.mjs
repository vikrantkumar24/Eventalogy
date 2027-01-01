#!/usr/bin/env node
/**
 * Eventalogy QA + architect benchmark orchestrator.
 *
 * Runs platform QA, optional integration QA (when automation/run-integration-qa.mjs
 * exists), existing-plan audit (run-plan-audit.mjs) and the plan benchmark,
 * merges them into automation/reports/LATEST_REPORT.md,
 * stores history, writes DAILY_SUMMARY.md and (with --auto-fix or
 * EVENTOLOGY_AUTO_FIX=1) writes FIX_PROMPT.md and optionally asks `opencode` to fix
 * faults in a dedicated git worktree/branch (never merged/pushed/deployed).
 *
 * Exit codes: 0 = pass (or skipped because another run is active), 1 = failures
 * reported, 2 = harness/config crash or orchestrator error.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  AUTOMATION_DIR,
  HISTORY_DIR,
  PLANS_FIXTURES_DIR,
  REPORTS_DIR,
  ensureDir,
  redactSecrets,
  timestampSlug,
} from "./lib/config.mjs";
import { runProcess } from "./lib/process.mjs";
import { acquireRunLock } from "./lib/lock.mjs";
import { collectFixFaults, runFeedbackLoop } from "./feedback-loop.mjs";

const INTEGRATION_SCRIPT = path.join(AUTOMATION_DIR, "run-integration-qa.mjs");
const INTEGRATION_JSON_CANDIDATES = [
  "integration-qa.json",
  "LATEST_INTEGRATION_QA.json",
  "latest-integration-qa.json",
];
const INTEGRATION_MD_CANDIDATES = ["LATEST_INTEGRATION_QA.md"];
const PLAN_AUDIT_SCRIPT = path.join(AUTOMATION_DIR, "run-plan-audit.mjs");
const PLAN_AUDIT_JSON_CANDIDATES = ["plan-audit.json"];
const PLAN_AUDIT_MD_CANDIDATES = ["LATEST_PLAN_AUDIT.md"];

function parseArgs(argv) {
  const args = new Set(argv);
  return {
    autoFix: args.has("--auto-fix") || process.env.EVENTOLOGY_AUTO_FIX === "1",
    noAutoFix: args.has("--no-auto-fix"),
    offline: args.has("--offline") || process.env.EVENTOLOGY_BENCHMARK_OFFLINE === "1",
    skipQa: args.has("--skip-qa"),
    skipIntegration:
      args.has("--skip-integration") ||
      args.has("--skip-integration-qa") ||
      process.env.EVENTOLOGY_SKIP_INTEGRATION === "1",
    skipBenchmark: args.has("--skip-benchmark"),
    skipPlanAudit:
      args.has("--skip-plan-audit") ||
      process.env.EVENTOLOGY_SKIP_PLAN_AUDIT === "1",
    noBrowser: args.has("--no-browser") || process.env.EVENTOLOGY_QA_NO_BROWSER === "1",
    noInvoke: args.has("--no-invoke") || process.env.EVENTOLOGY_AUTO_FIX_INVOKE === "0",
    dailySummary: args.has("--daily-summary"),
  };
}

async function runChild(script, args, timeoutMs, envExtra = {}) {
  const started = Date.now();
  const res = await runProcess(process.execPath, [path.join(AUTOMATION_DIR, script), ...args], {
    cwd: AUTOMATION_DIR,
    env: { ...process.env, ...envExtra },
    timeoutMs,
    maxBuffer: 64 * 1024 * 1024,
    onStdout: (chunk) => process.stdout.write(chunk),
    onStderr: (chunk) => process.stderr.write(chunk),
  });
  return {
    script,
    args,
    exitCode: res.exitCode,
    signal: res.signal || null,
    timedOut: Boolean(res.timedOut),
    durationMs: Date.now() - started,
    stdout: redactSecrets(String(res.stdout || "")),
    stderr: redactSecrets(String(res.stderr || "")),
    error: res.error ? redactSecrets(res.error) : null,
  };
}

function safeReadJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function listFixtures() {
  const out = [];
  try {
    for (const name of fs.readdirSync(PLANS_FIXTURES_DIR).sort()) {
      if (!name.endsWith(".json")) continue;
      const raw = safeReadJson(path.join(PLANS_FIXTURES_DIR, name));
      const meta = raw?.fixture || {};
      out.push({
        file: `automation/fixtures/plans/${name}`,
        benchmarkId: meta.benchmarkId || (name.includes("wr-200") ? "WR-200-HALL" : null),
        purpose: meta.purpose || meta.note || "Saved plan fixture",
        source: meta.source || "fixture",
        capturedAt: meta.capturedAt || null,
      });
    }
  } catch {
    // ignore
  }
  return out;
}

function mdEscape(text) {
  return String(text ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function readIntegrationReport() {
  for (const name of INTEGRATION_JSON_CANDIDATES) {
    const file = path.join(REPORTS_DIR, name);
    if (!fs.existsSync(file)) continue;
    const data = safeReadJson(file);
    if (data) return { data, reportFile: `automation/reports/${name}` };
  }
  let markdownFile = null;
  for (const name of INTEGRATION_MD_CANDIDATES) {
    const file = path.join(REPORTS_DIR, name);
    if (fs.existsSync(file)) {
      markdownFile = `automation/reports/${name}`;
      break;
    }
  }
  return { data: null, reportFile: null, markdownFile };
}

export function normalizeIntegrationReport(raw, run, files = {}) {
  if (!raw && !run && !files.markdownFile) return null;
  const rawFaults = Array.isArray(raw?.faults) ? raw.faults : [];
  const checks = Array.isArray(raw?.checks) ? raw.checks : [];
  const faults = rawFaults.map((f, i) => {
    const code = String(f.code || f.id || `INTEGRATION_FAULT_${i + 1}`).toUpperCase().replace(/[^A-Z0-9]+/g, "_");
    const severity = f.severity || (f.status === "warn" || f.status === "warning" ? "warning" : "error");
    const message =
      f.message || f.detail || f.name || (Array.isArray(f.sampleMessages) ? f.sampleMessages[0] : "") || code;
    return {
      code,
      severity,
      category: f.category || "integrationQa",
      count: Number(f.count || 1),
      benchmarks: f.benchmarks || f.affected || (f.id ? [f.id] : []),
      sampleMessages: Array.isArray(f.sampleMessages) && f.sampleMessages.length ? f.sampleMessages : [String(message)],
      recommendation: f.recommendation || f.fix || "Fix the failing integration flow and add a regression test.",
      files: Array.isArray(f.files) && f.files.length ? f.files : ["automation/run-integration-qa.mjs"],
    };
  });
  if (!faults.length) {
    for (const c of checks) {
      if (c.status !== "fail" && c.status !== "warn") continue;
      const code = c.code
        ? String(c.code).toUpperCase().replace(/[^A-Z0-9]+/g, "_")
        : `INTEGRATION_${String(c.id || c.name || "CHECK").toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`;
      faults.push({
        code,
        severity: c.status === "fail" ? "error" : "warning",
        category: "integrationQa",
        count: 1,
        benchmarks: c.id ? [c.id] : [],
        sampleMessages: [
          `${c.name || c.id}: expected ${c.expected ?? "n/a"}; actual ${c.actual ?? "n/a"}${c.detail ? ` - ${c.detail}` : ""}`,
        ],
        recommendation: c.recommendation || "Fix the failing integration check and add a regression test.",
        files: Array.isArray(c.files) && c.files.length ? c.files : ["automation/run-integration-qa.mjs"],
        url: c.url || null,
      });
    }
  }
  const summaryIn = raw?.summary || {};
  const explicitFailed = Number(
    summaryIn.fail ??
      summaryIn.failed ??
      summaryIn.failedCount ??
      raw?.failedCount ??
      raw?.failureCount ??
      raw?.failed ??
      NaN
  );
  const failedFromChecks = checks.filter((c) => c.status === "fail").length;
  const errorFaults = faults.filter((f) => f.severity === "error").length;
  const failed = Number.isFinite(explicitFailed)
    ? explicitFailed
    : checks.length
      ? failedFromChecks
      : errorFaults || (run && run.exitCode && run.exitCode !== 0 ? 1 : 0);
  if (!faults.length && failed > 0 && !checks.length) {
    faults.push({
      code: "INTEGRATION_QA_FAILED",
      severity: "error",
      category: "integrationQa",
      count: failed,
      benchmarks: [],
      sampleMessages: [
        `Integration QA reported ${failed} failure(s)${run ? ` (exit ${run.exitCode})` : ""}${files.reportFile ? ` - see ${files.reportFile}` : ""}.`,
      ],
      recommendation:
        "Fix the failing integration QA flow and keep a regression test in automation/ (run-integration-qa.mjs when present).",
      files: ["automation/run-integration-qa.mjs"],
    });
  }
  const summary = {
    total: Number(summaryIn.total ?? checks.length ?? faults.length),
    pass: Number(summaryIn.pass ?? checks.filter((c) => c.status === "pass").length),
    fail: failed,
    warn: Number(summaryIn.warn ?? checks.filter((c) => c.status === "warn").length),
    skip: Number(summaryIn.skip ?? checks.filter((c) => c.status === "skip").length),
    blocked: Number(summaryIn.blocked ?? checks.filter((c) => c.status === "blocked").length),
  };
  return {
    ...(raw || {}),
    available: true,
    summary,
    checks,
    faults,
    reportFile: files.reportFile || null,
    markdownFile: files.markdownFile || null,
    run: run || null,
  };
}

function readPlanAuditReport() {
  for (const name of PLAN_AUDIT_JSON_CANDIDATES) {
    const file = path.join(REPORTS_DIR, name);
    if (!fs.existsSync(file)) continue;
    const data = safeReadJson(file);
    if (data) return { data, reportFile: `automation/reports/${name}` };
  }
  let markdownFile = null;
  for (const name of PLAN_AUDIT_MD_CANDIDATES) {
    if (fs.existsSync(path.join(REPORTS_DIR, name))) {
      markdownFile = `automation/reports/${name}`;
      break;
    }
  }
  return { data: null, reportFile: null, markdownFile };
}

/**
 * Normalize the plan-audit report for the merged report. Missing reports are
 * marked unavailable; Firestore-unavailable runs carry skipped=true + reason
 * and never count as failures.
 */
export function normalizePlanAuditReport(raw, run, files = {}) {
  if (!raw && !run && !files.markdownFile) return null;
  if (!raw) {
    const skippedRun = run && run.exitCode === 0;
    return {
      available: true,
      skipped: Boolean(skippedRun),
      skipReason: skippedRun
        ? "Plan audit exited 0 without writing a JSON report (run skipped — see run log)."
        : "Plan audit report was not produced.",
      summary: null,
      faults: [],
      highlightedPlans: [],
      plans: [],
      reportFile: files.reportFile || null,
      markdownFile: files.markdownFile || null,
      run: run || null,
    };
  }
  const rawPlans = Array.isArray(raw.plans) ? raw.plans : [];
  const skipped = Boolean(raw.skipped);
  const summaryIn = raw.summary || {};
  const summary = skipped
    ? null
    : {
        total: Number(summaryIn.total ?? rawPlans.length),
        pass: Number(summaryIn.pass ?? rawPlans.filter((p) => p?.status === "pass").length),
        warning: Number(summaryIn.warning ?? rawPlans.filter((p) => p?.status === "warning").length),
        fail: Number(summaryIn.fail ?? rawPlans.filter((p) => p?.status === "fail").length),
        averageScore: summaryIn.averageScore ?? null,
        findingsBySeverity: summaryIn.findingsBySeverity || { error: 0, warning: 0 },
        faultGroups: Number(summaryIn.faultGroups ?? (Array.isArray(raw.faults) ? raw.faults.length : 0)),
        highlightedPlans: Number(summaryIn.highlightedPlans ?? (Array.isArray(raw.highlightedPlans) ? raw.highlightedPlans.length : 0)),
      };
  return {
    ...raw,
    available: true,
    skipped,
    skipReason: raw.skipReason || null,
    summary,
    plans: rawPlans,
    faults: Array.isArray(raw.faults) ? raw.faults : [],
    warningGroups: Array.isArray(raw.warningGroups) ? raw.warningGroups : [],
    highlightedPlans: Array.isArray(raw.highlightedPlans) ? raw.highlightedPlans : [],
    reportFile: files.reportFile || null,
    markdownFile: files.markdownFile || null,
    run: run || null,
  };
}

/** Compare current merged report with the previous latest-report.json. */
export function computeDelta(prev, curr) {
  if (!prev) return null;
  const prevCodes = new Set((prev.topFaults || []).map((f) => f.code));
  const curCodes = new Set((curr.topFaults || []).map((f) => f.code));
  const prevAvg = prev.benchmark?.summary?.averageScore;
  const curAvg = curr.benchmark?.summary?.averageScore;
  return {
    previousGeneratedAt: prev.generatedAt || null,
    previousFailureCount: prev.failureCount ?? null,
    failureCountDelta: (curr.failureCount ?? 0) - (prev.failureCount ?? 0),
    qaFailDelta: (curr.qa?.summary?.fail ?? 0) - (prev.qa?.summary?.fail ?? 0),
    integrationFailDelta:
      (curr.integration?.summary?.fail ?? curr.integrationFailures ?? 0) -
      (prev.integration?.summary?.fail ?? prev.integrationFailures ?? 0),
    planAuditFailedDelta:
      (curr.planAudit?.skipped ? 0 : curr.planAudit?.summary?.fail ?? curr.planAuditFailures ?? 0) -
      (prev.planAudit?.skipped ? 0 : prev.planAudit?.summary?.fail ?? prev.planAuditFailures ?? 0),
    benchmarkFailedDelta:
      (curr.benchmark?.summary?.failedCount ?? 0) - (prev.benchmark?.summary?.failedCount ?? 0),
    averageScoreDelta:
      typeof prevAvg === "number" && typeof curAvg === "number"
        ? Number((curAvg - prevAvg).toFixed(1))
        : null,
    fixedTopFaultCodes: [...prevCodes].filter((c) => !curCodes.has(c)),
    newTopFaultCodes: [...curCodes].filter((c) => !prevCodes.has(c)),
    previousAutoFix: prev.autoFix
      ? {
          status: prev.autoFix.status || null,
          branch: prev.autoFix.branch || null,
          commit: prev.autoFix.commit || null,
          patchFile: prev.autoFix.patchFile || null,
          reason: prev.autoFix.reason || null,
        }
      : null,
  };
}

function describeSigned(n, unit = "") {
  if (n === null || n === undefined) return "n/a";
  const sign = n > 0 ? "+" : "";
  return `${sign}${n}${unit}`;
}

function buildNeedsAttention(report) {
  const items = [];
  for (const e of report.orchestratorErrors || []) items.push(`Orchestrator error: ${e}`);
  const qaFailed = (report.qa?.checks || []).filter((c) => c.status === "fail");
  if (qaFailed.length) items.push(`Platform QA: ${qaFailed.length} failed check(s): ${qaFailed.map((c) => c.id).join(", ")}`);
  const integFailed = report.integration?.faults || [];
  if (report.integrationFailures > 0) {
    items.push(
      `Integration QA: ${report.integrationFailures} failure(s)${integFailed.length ? ` (${integFailed.slice(0, 5).map((f) => f.code).join(", ")})` : ""}`
    );
  }
  const pa = report.planAudit;
  if (pa?.skipped) {
    items.push(`Plan audit skipped: ${pa.skipReason || "Firestore unavailable"} (no plan-audit failures counted).`);
  } else if (pa?.summary?.fail > 0) {
    const failedPlans = (pa.plans || []).filter((p) => p && p.status === "fail");
    const ids = failedPlans.slice(0, 8).map((p) => p.designId).filter(Boolean);
    items.push(
      `Plan audit: ${pa.summary.fail} failing saved plan(s)${ids.length ? ` (${ids.join(", ")}${failedPlans.length > ids.length ? ", …" : ""})` : ""}; avg score ${pa.summary.averageScore ?? "n/a"}/100`
    );
    const highlightedFails = failedPlans.filter((p) => p.highlighted);
    if (highlightedFails.length) {
      items.push(
        `Plan audit highlighted 5,000-guest wedding plans need attention: ${highlightedFails
          .map((p) => `${p.designId} → ${(p.findings || []).filter((f) => f.severity === "error").slice(0, 5).map((f) => f.code).join(", ")}`)
          .join("; ")}`
      );
    }
  }
  const bench = report.benchmark?.summary;
  if (bench?.failedCount > 0) {
    const ids = (report.benchmark.results || []).filter((r) => !r.skipped && !r.passed).map((r) => r.benchmarkId);
    items.push(`Benchmark: ${bench.failedCount} failed plan(s)${ids.length ? ` (${ids.join(", ")})` : ""}; error faults ${bench.errorFaults}`);
  }
  const af = report.autoFix;
  if (af) {
    if (report.failureCount > 0 && af.enabled === false) {
      items.push("Auto-fix disabled for this run; re-run with --auto-fix / EVENTOLOGY_AUTO_FIX=1.");
    } else if (af.invoked && af.ok === false) {
      items.push(`Auto-fix ${af.status || "failed"}: ${af.reason}${af.worktreePath ? ` (worktree: ${af.worktreePath})` : ""}`);
    } else if (af.status === "committed" && af.branch) {
      items.push(`Review auto-fix branch ${af.branch} (commit ${String(af.commit || "").slice(0, 12)}), patch ${af.patchFile}. Merge manually if tests pass.`);
    } else if (af.status === "no-changes" && af.invoked) {
      items.push(`Auto-fix ran but produced no changes on ${af.branch || "the branch"}; faults may need manual design decisions.`);
    } else if (af.status === "prompt-only" || af.status === "skipped") {
      items.push(`Auto-fix prompt only: ${af.reason}`);
    }
    if (af.worktreeKept && af.worktreePath && af.ok === false) {
      items.push(`Preserved worktree for debugging: ${af.worktreePath} (cleanup: ${af.cleanupHint || "git worktree remove --force <path>"})`);
    }
    for (const h of af.handoffPromptFiles || []) items.push(`Handoff prompt for website/app agent: ${h}`);
    for (const w of af.securityWarnings || []) items.push(`Security warning: ${w}`);
  } else if (report.failureCount > 0) {
    items.push("Auto-fix was not enabled; no FIX_PROMPT.md was written.");
  }
  if (report.integration?.available === false) {
    // Not a failure; optional suite not added yet.
  }
  return items;
}

function renderMergedMarkdown(report) {
  const lines = [];
  lines.push("# Eventalogy Automation - Latest Report");
  lines.push("");
  lines.push(`Generated: ${report.generatedAt}`);
  lines.push(`Duration: ${(report.durationMs / 1000).toFixed(1)}s`);
  lines.push(
    `**Failure count: ${report.failureCount}** (QA failed checks: ${report.qa?.summary?.fail ?? "n/a"}, integration failed: ${report.integrationFailures ?? 0}, plan audit failed plans: ${report.planAudit?.skipped ? "skipped" : report.planAuditFailures ?? "n/a"}, benchmark failed plans: ${report.benchmark?.summary?.failedCount ?? "n/a"}, benchmark error faults: ${report.benchmark?.summary?.errorFaults ?? "n/a"})`
  );
  lines.push(
    `Exit codes: platform QA ${report.runs.qa ? report.runs.qa.exitCode : "skipped"}, integration QA ${report.runs.integration ? report.runs.integration.exitCode : report.integration?.available === false ? "not present" : "skipped"}, plan audit ${report.runs.planAudit ? report.runs.planAudit.exitCode : report.planAudit?.skipped ? "skipped" : "not run"}, benchmark ${report.runs.benchmark ? report.runs.benchmark.exitCode : "skipped"}`
  );
  lines.push(
    `Reports: [LATEST_QA.md](LATEST_QA.md)${report.planAudit?.markdownFile ? " - [LATEST_PLAN_AUDIT.md](LATEST_PLAN_AUDIT.md)" : ""} - [LATEST_BENCHMARK.md](LATEST_BENCHMARK.md)${report.integration?.markdownFile ? " - [LATEST_INTEGRATION_QA.md](LATEST_INTEGRATION_QA.md)" : ""} - [DAILY_SUMMARY.md](DAILY_SUMMARY.md) - history \`${report.historyFile || "n/a"}\``
  );
  lines.push(
    `Options: auto-fix ${report.options.autoFix && !report.options.noAutoFix ? "ON" : "off"}, offline ${report.options.offline ? "yes" : "no"}, browser ${report.options.noBrowser ? "disabled" : "enabled"}, invoke ${report.options.noInvoke ? "disabled" : "allowed"}`
  );
  lines.push("");

  // What changed since last run
  lines.push("## What changed since last run");
  lines.push("");
  if (!report.delta) {
    lines.push("- No previous run report found (first run).");
  } else {
    const d = report.delta;
    lines.push(`- Previous run: ${d.previousGeneratedAt || "unknown"} - failure count ${d.previousFailureCount} -> ${report.failureCount} (${describeSigned(d.failureCountDelta)})`);
    lines.push(`- QA failed ${describeSigned(d.qaFailDelta)}, integration failed ${describeSigned(d.integrationFailDelta)}, plan audit failed ${describeSigned(d.planAuditFailedDelta)}, benchmark failed plans ${describeSigned(d.benchmarkFailedDelta)}, average score ${describeSigned(d.averageScoreDelta)}`);
    lines.push(`- Fixed fault codes since last run: ${d.fixedTopFaultCodes.length ? d.fixedTopFaultCodes.join(", ") : "none"}`);
    lines.push(`- New fault codes since last run: ${d.newTopFaultCodes.length ? d.newTopFaultCodes.join(", ") : "none"}`);
    if (d.previousAutoFix) {
      lines.push(
        `- Previous auto-fix: ${d.previousAutoFix.status || (d.previousAutoFix.branch ? "branch" : "n/a")}${d.previousAutoFix.branch ? ` branch \`${d.previousAutoFix.branch}\`` : ""}${d.previousAutoFix.commit ? ` commit \`${String(d.previousAutoFix.commit).slice(0, 12)}\`` : ""}${d.previousAutoFix.patchFile ? ` patch \`${d.previousAutoFix.patchFile}\`` : ""}`
      );
    }
  }
  lines.push("");

  // Needs attention
  lines.push("## Needs attention");
  lines.push("");
  const attention = buildNeedsAttention(report);
  if (!attention.length) lines.push("- Nothing needs attention in this run.");
  else for (const item of attention) lines.push(`- ${item}`);
  lines.push("");

  if (report.orchestratorErrors?.length) {
    lines.push("## Orchestrator errors");
    lines.push("");
    for (const e of report.orchestratorErrors) lines.push(`- ${e}`);
    lines.push("");
  }

  lines.push("## Platform QA");
  lines.push("");
  const qa = report.qa;
  if (!qa || !qa.summary) {
    lines.push(report.options.skipQa ? "Platform QA skipped (--skip-qa)." : "Platform QA report was not produced.");
  } else {
    lines.push(`- Checks: ${qa.summary.total} - pass ${qa.summary.pass}, fail **${qa.summary.fail}**, warn ${qa.summary.warn}, skip ${qa.summary.skip}`);
    lines.push(`- Demo sign-in: ${qa.auth?.credentialsAvailable ? (qa.auth.ok ? "ok (token not stored)" : `failed/skipped - ${qa.auth.reason || "unknown"}`) : "not configured"}`);
    lines.push(`- Browser: ${qa.browser?.browserLaunched ? "headless Chrome launched" : `not launched (${qa.browser?.launchError || "unavailable"})`}`);
    const bad = (qa.checks || []).filter((c) => c.status === "fail" || c.status === "warn");
    if (bad.length) {
      lines.push("");
      lines.push("| Check | Status | Expected | Actual | Detail |");
      lines.push("|---|---|---|---|---|");
      for (const c of bad) {
        lines.push(`| ${mdEscape(c.id)} | ${c.status} | ${mdEscape(c.expected)} | ${mdEscape(c.actual)} | ${mdEscape(c.detail)} |`);
      }
    }
    const skips = (qa.checks || []).filter((c) => c.status === "skip");
    if (skips.length) {
      lines.push("");
      lines.push(`Skipped checks: ${skips.map((c) => `${c.id} (${c.actual})`).join("; ")}`);
    }
  }
  lines.push("");

  lines.push("## Integration QA (optional)");
  lines.push("");
  const integ = report.integration;
  if (!integ) {
    lines.push("- Integration QA script not present and no integration report found. This is optional; no penalty applied.");
  } else {
    lines.push(`- Available: ${integ.available === false ? "no" : "yes"}${integ.reportFile ? ` - report \`${integ.reportFile}\`` : ""}${integ.markdownFile ? ` - summary \`${integ.markdownFile}\`` : ""}`);
    if (integ.summary) {
      lines.push(
        `- Checks/faults: fail **${integ.summary.fail ?? 0}**, warn ${integ.summary.warn ?? 0}, blocked ${integ.summary.blocked ?? 0}, skip ${integ.summary.skip ?? 0}, pass ${integ.summary.pass ?? "n/a"}, total ${integ.summary.total ?? "n/a"}`
      );
    }
    if (integ.deployment?.websiteBuild) {
      lines.push(
        `- Deployment: website ${integ.deployment.websiteBuild}, studio ${integ.deployment.studio?.status || "n/a"}, app ${integ.deployment.app?.classification || "n/a"}`
      );
    }
    if (Array.isArray(integ.integrations) && integ.integrations.length) {
      lines.push(`- Config-gated integrations: ${integ.integrations.map((i) => `${i.id}=${i.status === "blocked" ? "BLOCKED" : "configured"}`).join(", ")}`);
    }
    if (integ.faults?.length) {
      lines.push("");
      lines.push("| Fault | Severity | Detail |");
      lines.push("|---|---|---|");
      for (const f of integ.faults.slice(0, 20)) {
        lines.push(`| ${mdEscape(f.code)} | ${mdEscape(f.severity)} | ${mdEscape(f.sampleMessages?.[0] || "")} |`);
      }
    }
    if (integ.missingReport && report.runs.integration) {
      lines.push(`- Integration runner exited ${report.runs.integration.exitCode} but no JSON report was found (generic fallback applied).`);
    }
  }
  lines.push("");

  lines.push("## Plan audit (existing saved plans)");
  lines.push("");
  const pa = report.planAudit;
  if (!pa) {
    lines.push(
      report.options.skipPlanAudit
        ? "Plan audit skipped (--skip-plan-audit)."
        : "Plan audit report was not produced (script missing or run skipped)."
    );
  } else {
    lines.push(`- Available: ${pa.available === false ? "no" : "yes"}${pa.reportFile ? ` - report \`${pa.reportFile}\`` : ""}${pa.markdownFile ? ` - summary \`${pa.markdownFile}\`` : ""}`);
    if (pa.skipped) {
      lines.push(`- **Skipped**: ${mdEscape(pa.skipReason || "Firestore/credentials unavailable")} — no saved-plan failures counted.`);
    } else if (pa.summary) {
      const ps = pa.summary;
      lines.push(`- Plans audited: **${ps.total}** — pass ${ps.pass}, warning ${ps.warning}, fail **${ps.fail}**; average score **${ps.averageScore ?? "n/a"}/100**`);
      lines.push(`- Findings: ${ps.findingsBySeverity?.error ?? 0} error(s), ${ps.findingsBySeverity?.warning ?? 0} warning(s); highlighted 5,000-guest wedding plans: ${ps.highlightedPlans ?? 0}`);
    }
    if (Array.isArray(pa.highlightedPlans) && pa.highlightedPlans.length) {
      lines.push("");
      lines.push("### Highlighted 5,000-guest wedding plans");
      lines.push("");
      lines.push("| Design ID | Title | Status | Score | Key issues | Top suggestions |");
      lines.push("|---|---|---|---:|---|---|");
      for (const h of pa.highlightedPlans.slice(0, 10)) {
        const sugs = (h.suggestions || []).slice(0, 3).map((s) => s.title).join("; ");
        lines.push(`| \`${mdEscape(h.designId)}\` | ${mdEscape(h.title)} | ${String(h.status || "").toUpperCase()} | ${h.score} | ${mdEscape((h.keyFindings || []).slice(0, 6).join(", ") || "—")} | ${mdEscape(sugs || "—")} |`);
      }
      lines.push("");
    }
    if (pa.faults?.length) {
      lines.push("| Plan-audit error group | Plans | Example |");
      lines.push("|---|---:|---|");
      for (const f of pa.faults.slice(0, 15)) {
        lines.push(`| \`${mdEscape(f.code)}\` | ${f.count} | ${mdEscape((f.sampleMessages?.[0] || "").slice(0, 200))} |`);
      }
    }
  }
  lines.push("");

  lines.push("## Architect benchmark");
  lines.push("");
  const bench = report.benchmark;
  if (!bench || !bench.summary) {
    lines.push(report.options.skipBenchmark ? "Architect benchmark skipped (--skip-benchmark)." : "Benchmark report was not produced.");
  } else {
    const s = bench.summary;
    lines.push(`- Evaluated: ${s.benchmarkCount} (passed ${s.passedCount}, failed **${s.failedCount}**); skipped ${bench.skipped?.length || 0}`);
    lines.push(`- Average score: **${s.averageScore}/100**; error faults ${s.errorFaults}, warning faults ${s.warningFaults}`);
    lines.push(`- Sources: ${Object.entries(s.sources || {}).map(([k, v]) => `${k}:${v}`).join(", ") || "none"}; mode: ${bench.mode || "n/a"}`);
    if (bench.liveIds?.length) lines.push(`- Live briefs: ${bench.liveIds.join(", ")}`);
    lines.push(`- Planning-fee API: ${bench.feeLookupSummary || "n/a"}`);
    if (bench.liveGeneration?.attempted) {
      lines.push(`- Live generation: ${bench.liveGeneration.succeeded}/${bench.liveGeneration.attempted} succeeded`);
    }
    lines.push("");
    lines.push("| Benchmark | Source | Score | Grade | Result | Errors | Warnings |");
    lines.push("|---|---|---:|---|---|---:|---:|");
    for (const r of bench.results || []) {
      if (r.skipped) {
        lines.push(`| ${mdEscape(r.benchmarkId)} | skipped | - | - | ${mdEscape(r.reason || "")} | - | - |`);
      } else {
        lines.push(`| ${mdEscape(r.benchmarkId)} | ${r.source} | ${r.score} | ${r.grade} | ${r.passed ? "PASS" : "FAIL"} | ${r.errorCount} | ${r.warningCount} |`);
      }
    }
    if (bench.topFaults?.length) {
      lines.push("");
      lines.push("### Top benchmark faults");
      lines.push("");
      for (const f of bench.topFaults.slice(0, 12)) {
        lines.push(`${f.rank}. **${f.code}** [${f.severity}] x ${f.count} (${f.benchmarks.length} benchmark${f.benchmarks.length === 1 ? "" : "s"}) - ${mdEscape(f.recommendation)}`);
        if (f.sampleMessages?.[0]) lines.push(`   - e.g. ${mdEscape(f.sampleMessages[0])}`);
      }
    }
  }
  lines.push("");

  lines.push("## Merged priority faults");
  lines.push("");
  if (!report.topFaults.length) {
    lines.push("No faults across QA, integration QA, plan audit and benchmark.");
  } else {
    for (const f of report.topFaults.slice(0, 15)) {
      lines.push(`${f.rank}. **${f.code}** [${f.severity}] x ${f.count} - ${mdEscape(f.recommendation)}`);
      if (f.sampleMessages?.[0]) lines.push(`   - Evidence: ${mdEscape(f.sampleMessages[0]).slice(0, 260)}`);
      if (f.files?.length) lines.push(`   - Code areas: ${f.files.map((x) => `\`${x}\``).join(", ")}`);
    }
  }
  lines.push("");

  lines.push("## Recommended code areas");
  lines.push("");
  if (!report.recommendedCodeAreas.length) lines.push("- None identified.");
  for (const area of report.recommendedCodeAreas) {
    lines.push(`- \`${area.file}\` - hit by ${area.faultGroups} fault group(s)`);
  }
  lines.push("");

  lines.push("## Regression fixtures");
  lines.push("");
  lines.push(`- Saved plan fixtures: ${report.regressionFixtures.length} under \`automation/fixtures/plans/\` (labelled by source; never edited to fake results).`);
  const passFixture = report.regressionFixtures.find((f) => f.file.endsWith("wr-200-pass.json"));
  const failFixture = report.regressionFixtures.find((f) => f.file.endsWith("wr-200-fail.json"));
  if (passFixture) lines.push(`- Passing unit fixture: \`${passFixture.file}\` (must score 100/100).`);
  if (failFixture) lines.push(`- Failing unit fixture: \`${failFixture.file}\` (must keep failing with actionable faults).`);
  lines.push(`- Benchmark-linked fixtures: ${report.regressionFixtures.filter((f) => f.benchmarkId && !f.file.includes("wr-200-pass") && !f.file.includes("wr-200-fail")).length}`);
  lines.push("- When a new bug is found, add its failing plan JSON here and reference it in `automation/tests/scoring.test.mjs` so it becomes a permanent regression test.");
  lines.push("");

  lines.push("## Self-improvement / auto-fix");
  lines.push("");
  const af = report.autoFix;
  if (af) {
    lines.push(`- Auto-fix: ${af.invoked ? `**invoked opencode** (exit ${af.exitCode ?? "n/a"}${af.timedOut ? ", timed out" : ""})` : af.enabled === false ? "disabled" : "prompt written only"}`);
    if (af.promptFile) lines.push(`- Prompt: \`${af.promptFile}\` (${af.promptChars} chars, ${af.faultGroups} fault groups)`);
    if (af.mode) lines.push(`- Mode: ${af.mode}${af.branch ? `, branch \`${af.branch}\`` : ""}`);
    if (af.worktreePath) lines.push(`- Worktree: \`${af.worktreePath}\` (${af.worktreeKept ? "preserved for review/debugging" : "cleaned up"})`);
    if (af.commit) lines.push(`- Commit on branch: \`${af.commit}\` - ${mdEscape(af.commitSubject || "")}`);
    if (af.patchFile) lines.push(`- Patch: \`${af.patchFile}\``);
    if (af.changedFiles?.length) {
      lines.push(`- Changed files (${af.changedFiles.length}): ${af.changedFiles.slice(0, 12).map((f) => `\`${f.status || ""} ${f.file || f}\``).join(", ")}`);
    }
    if (af.diffstat) {
      lines.push("");
      lines.push("```text");
      lines.push(af.diffstat);
      lines.push("```");
    }
    if (af.cleanupHint && af.worktreeKept) lines.push(`- Cleanup after review: \`${af.cleanupHint}\``);
    if (af.handoffPromptFiles?.length) lines.push(`- Handoff prompts: ${af.handoffPromptFiles.map((f) => `\`${f}\``).join(", ")}`);
    for (const w of af.securityWarnings || []) lines.push(`- Security warning: ${w}`);
    lines.push(`- Status: ${af.status || (af.invoked ? "invoked" : "prompt-only")}`);
    lines.push(`- Note: ${af.reason || "-"}`);
    if (af.git && !af.git.clean) lines.push(`- Git guard: ${mdEscape(af.git.reason)}`);
  } else if (report.failureCount > 0) {
    lines.push("- Auto-fix was NOT enabled for this run. Re-run with `node automation/run-automation.mjs --auto-fix` or set `EVENTOLOGY_AUTO_FIX=1` to write `FIX_PROMPT.md` and optionally invoke the `opencode` CLI in a dedicated worktree/branch.");
  } else {
    lines.push("- No failures; no fix prompt needed.");
  }
  lines.push("- Fixes are committed only on `auto/fix-*` branches in a temporary worktree; the main checkout is never modified, nothing is merged/pushed/deployed automatically. Review the branch, run tests, then merge manually.");
  lines.push("- This loop is continuous evaluation + fix automation, not LLM weight training. Over time, failing plans saved as fixtures become regression tests.");
  lines.push("- Schedule: Windows `automation/install-schedule.ps1` (every 4 hours = 6 runs/day) or `automation/schedule.cron.example` on Linux.");
  lines.push("");
  return lines.join("\n");
}

function writeDailySummary({ reportsDir = REPORTS_DIR, historyDir = HISTORY_DIR, now = new Date() } = {}) {
  ensureDir(reportsDir);
  ensureDir(historyDir);
  let files = [];
  try {
    files = fs.readdirSync(historyDir).filter((f) => f.endsWith(".json")).sort();
  } catch {
    files = [];
  }
  const runs = [];
  for (const file of files) {
    const data = safeReadJson(path.join(historyDir, file));
    if (!data) continue;
    runs.push({ ...data, _file: file });
  }
  const nowMs = now.getTime();
  const cutoff = nowMs - 24 * 60 * 60 * 1000;
  let windowRuns = runs.filter((r) => {
    const t = Date.parse(r.generatedAt || "");
    return Number.isFinite(t) && t >= cutoff;
  });
  let windowLabel = "last 24 hours";
  if (!windowRuns.length) {
    windowRuns = runs.slice(-8);
    windowLabel = "latest 8 runs (none in last 24h)";
  }
  const latest = safeReadJson(path.join(reportsDir, "latest-report.json")) || runs[runs.length - 1] || null;
  const lines = [];
  lines.push("# Eventalogy Automation - Daily Summary");
  lines.push("");
  lines.push(`Generated: ${now.toISOString()}`);
  lines.push(`Window: ${windowLabel} - ${windowRuns.length} run(s)`);
  lines.push(`Latest run: ${latest?.generatedAt || "none"} - failure count ${latest?.failureCount ?? "n/a"}`);
  lines.push("");
  lines.push("## Runs");
  lines.push("");
  if (!windowRuns.length) {
    lines.push("No automation runs in history yet.");
  } else {
    lines.push("| Run (UTC) | Failures | QA fail | Integration fail | Plan audit fail | Benchmark fail | Avg score | Auto-fix |");
    lines.push("|---|---:|---:|---:|---:|---:|---:|---|");
    for (const r of windowRuns) {
      const af = r.autoFix;
      let afText = "off";
      if (af) {
        if (af.branch) afText = `${af.branch}${af.commit ? ` @ ${String(af.commit).slice(0, 8)}` : ""}`;
        else afText = af.status || (af.invoked ? `invoked (${af.exitCode ?? "n/a"})` : "prompt only");
      }
      const paText = r.planAudit?.skipped ? "skipped" : r.planAudit?.summary?.fail ?? r.planAuditFailures ?? "n/a";
      lines.push(
        `| ${r.generatedAt || r._file} | ${r.failureCount ?? "n/a"} | ${r.qa?.summary?.fail ?? "n/a"} | ${r.integration?.summary?.fail ?? r.integrationFailures ?? 0} | ${paText} | ${r.benchmark?.summary?.failedCount ?? "n/a"} | ${r.benchmark?.summary?.averageScore ?? "n/a"} | ${mdEscape(afText)} |`
      );
    }
  }
  lines.push("");
  lines.push("## Auto-fix branches and patches awaiting review");
  lines.push("");
  const branches = new Map();
  for (const r of runs) {
    const af = r.autoFix;
    if ('branch' in (af || {}) && af.branch) branches.set(af.branch, af);
  }
  if (!branches.size) {
    lines.push("- None yet. Auto-fix runs create `auto/fix-<timestamp>` branches and `auto-fix-<timestamp>.patch` files when faults exist.");
  } else {
    for (const [branch, af] of [...branches.entries()].slice(-12)) {
      lines.push(
        `- \`${branch}\`${af.commit ? ` - commit \`${af.commit}\`` : ""}${af.patchFile ? ` - patch \`${af.patchFile}\`` : ""}${af.status && af.status !== "committed" ? ` - ${af.status}` : ""}${af.commitSubject ? ` - ${af.commitSubject}` : ""}`
      );
    }
  }
  try {
    const patches = fs.readdirSync(reportsDir).filter((f) => /^auto-fix-.*\.patch$/i.test(f)).sort();
    if (patches.length) lines.push(`- Patch files present: ${patches.map((p) => `\`automation/reports/${p}\``).join(", ")}`);
  } catch {
    // ignore
  }
  lines.push("");
  lines.push("## Needs attention (latest run)");
  lines.push("");
  if (latest) {
    const attention = buildNeedsAttention(latest);
    if (!attention.length) lines.push("- Nothing needs attention in the latest run.");
    else for (const item of attention) lines.push(`- ${item}`);
  } else {
    lines.push("- No latest report available.");
  }
  lines.push("");
  lines.push("## Recent scheduler wrapper runs");
  lines.push("");
  try {
    const dir = path.join(reportsDir, "runs");
    const endFiles = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".end.json")).sort().slice(-8) : [];
    if (!endFiles.length) lines.push("- No wrapper run records found (reports/runs/*.end.json).");
    for (const f of endFiles) {
      const info = safeReadJson(path.join(dir, f));
      if (!info) continue;
      lines.push(
        `- ${info.startedAt || f}: exit ${info.exitCode ?? "n/a"}${info.timedOut ? " (TIMED OUT, killed)" : ""}, ${info.durationSec ?? "?"}s${info.args ? ` - ${mdEscape(info.args)}` : ""}`
      );
    }
  } catch {
    lines.push("- Could not read wrapper run records.");
  }
  lines.push("");
  lines.push("## How to review an auto-fix branch");
  lines.push("");
  lines.push("- Read `automation/reports/auto-fix-<timestamp>.patch` and the report above.");
  lines.push("- Apply or merge manually only after review: `git -C <repo> merge --no-ff auto/fix-<timestamp>` or `git apply automation/reports/auto-fix-<timestamp>.patch`.");
  lines.push("- Run `cd automation; npm test` and the backend tests listed in `FIX_PROMPT.md` before merging.");
  lines.push("- Delete the temporary worktree/branch after review with the cleanup hint in the latest report.");
  lines.push("");
  const text = lines.join("\n");
  const outFile = path.join(reportsDir, "DAILY_SUMMARY.md");
  fs.writeFileSync(outFile, text);
  return { file: outFile, text };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  ensureDir(REPORTS_DIR);
  ensureDir(HISTORY_DIR);
  ensureDir(PLANS_FIXTURES_DIR);

  if (opts.dailySummary) {
    const summary = writeDailySummary();
    process.stdout.write(`${summary.text}\n`);
    console.log(`Daily summary written: ${path.relative(process.cwd(), summary.file)}`);
    return 0;
  }

  // Single-run lock: never overlap scheduled/manual runs.
  const budgetMinutes = Number(process.env.EVENTOLOGY_RUN_TIMEOUT_MINUTES || 24);
  const safeBudgetMinutes = Number.isFinite(budgetMinutes) && budgetMinutes > 0 ? budgetMinutes : 24;
  const lock = acquireRunLock(path.join(REPORTS_DIR, ".automation.lock"), {
    staleMs: Math.max(safeBudgetMinutes * 2, 120) * 60 * 1000,
  });
  if (!lock.acquired) {
    console.log(
      `Another automation run is already active (pid ${lock.holder?.pid ?? "?"}, started ${lock.holder?.startedAt ?? "?"}); skipping this run.`
    );
    return 0;
  }

  try {
    const startedAt = Date.now();
    const deadline = startedAt + safeBudgetMinutes * 60 * 1000;
    const remainingMs = () => deadline - Date.now();
    const childBudget = (baseMs, reserveMs = 15000) => Math.max(0, Math.min(baseMs, remainingMs() - reserveMs));
    const generatedAt = new Date().toISOString();
    const prevReport = safeReadJson(path.join(REPORTS_DIR, "latest-report.json"));
    const runs = { qa: null, integration: null, planAudit: null, benchmark: null };
    const orchestratorErrors = [];

    console.log("== Eventalogy automation ==");
    console.log(`Run budget: ${safeBudgetMinutes} min (started ${generatedAt})`);

    if (!opts.skipQa) {
      const timeout = childBudget(6 * 60 * 1000);
      if (timeout < 5000) {
        orchestratorErrors.push("Skipped platform QA: run time budget exhausted.");
        console.log("Platform QA skipped: time budget exhausted.");
      } else {
        const qaArgs = opts.noBrowser ? ["--no-browser"] : [];
        const run = await runChild("run-platform-qa.mjs", qaArgs, timeout);
        runs.qa = run;
        if (run.error) orchestratorErrors.push(`Platform QA failed to start: ${run.error}`);
        else if (run.timedOut) orchestratorErrors.push(`Platform QA timed out after ${Math.round(run.durationMs / 1000)}s and was killed.`);
        else if (run.exitCode === 2 || run.exitCode === null) orchestratorErrors.push(`Platform QA crashed (exit ${run.exitCode}, signal ${run.signal}).`);
      }
    } else {
      console.log("Platform QA skipped (--skip-qa).");
    }

    const integrationScriptExists = fs.existsSync(INTEGRATION_SCRIPT);
    const integrationFiles = readIntegrationReport();
    if (opts.skipIntegration) {
      console.log("Integration QA skipped (--skip-integration).");
    } else if (!integrationScriptExists) {
      console.log("Integration QA script not present (automation/run-integration-qa.mjs) - optional, skipped.");
    } else {
      const timeout = childBudget(4 * 60 * 1000);
      if (timeout < 5000) {
        orchestratorErrors.push("Skipped integration QA: run time budget exhausted.");
      } else {
        const integArgs = opts.noBrowser ? ["--no-browser"] : [];
        const run = await runChild("run-integration-qa.mjs", integArgs, timeout);
        runs.integration = run;
        if (run.error) orchestratorErrors.push(`Integration QA failed to start: ${run.error}`);
        else if (run.timedOut) orchestratorErrors.push(`Integration QA timed out after ${Math.round(run.durationMs / 1000)}s and was killed.`);
        else if (run.exitCode === 2 || run.exitCode === null) orchestratorErrors.push(`Integration QA crashed (exit ${run.exitCode}, signal ${run.signal}).`);
      }
    }

    // Existing-plan audit runs after integration QA and before the benchmark.
    const planAuditScriptExists = fs.existsSync(PLAN_AUDIT_SCRIPT);
    if (opts.skipPlanAudit) {
      console.log("Plan audit skipped (--skip-plan-audit).");
    } else if (!planAuditScriptExists) {
      console.log("Plan audit script not present (automation/run-plan-audit.mjs) - optional, skipped.");
    } else {
      const timeout = childBudget(3 * 60 * 1000);
      if (timeout < 5000) {
        orchestratorErrors.push("Skipped plan audit: run time budget exhausted.");
        console.log("Plan audit skipped: time budget exhausted.");
      } else {
        // Offline runs audit saved fixtures (excluding deliberately failing regression fixtures);
        // live runs read Firestore read-only and self-skip with a reason if unavailable.
        const planAuditArgs = opts.offline ? ["--fixtures", "--skip-expected-fail"] : [];
        const run = await runChild("run-plan-audit.mjs", planAuditArgs, timeout);
        runs.planAudit = run;
        if (run.error) orchestratorErrors.push(`Plan audit failed to start: ${run.error}`);
        else if (run.timedOut) orchestratorErrors.push(`Plan audit timed out after ${Math.round(run.durationMs / 1000)}s and was killed.`);
        else if (run.exitCode === 2 || run.exitCode === null) orchestratorErrors.push(`Plan audit runner crashed (exit ${run.exitCode}, signal ${run.signal}).`);
      }
    }

    if (!opts.skipBenchmark) {
      const timeout = childBudget(8 * 60 * 1000);
      if (timeout < 5000) {
        orchestratorErrors.push("Skipped architect benchmark: run time budget exhausted.");
        console.log("Architect benchmark skipped: time budget exhausted.");
      } else {
        const benchArgs = opts.offline ? ["--offline"] : [];
        const run = await runChild("run-architect-benchmark.mjs", benchArgs, timeout);
        runs.benchmark = run;
        if (run.error) orchestratorErrors.push(`Benchmark failed to start: ${run.error}`);
        else if (run.timedOut) orchestratorErrors.push(`Benchmark timed out after ${Math.round(run.durationMs / 1000)}s and was killed.`);
        else if (run.exitCode === 2 || run.exitCode === null) orchestratorErrors.push(`Benchmark runner crashed or schema invalid (exit ${run.exitCode}, signal ${run.signal}).`);
      }
    } else {
      console.log("Architect benchmark skipped (--skip-benchmark).");
    }

    const qaReport = opts.skipQa ? null : safeReadJson(path.join(REPORTS_DIR, "platform-qa.json"));
    const benchReport = opts.skipBenchmark ? null : safeReadJson(path.join(REPORTS_DIR, "benchmark.json"));
    if (!opts.skipQa && !qaReport) orchestratorErrors.push("platform-qa.json missing or unreadable.");
    if (!opts.skipBenchmark && !benchReport) orchestratorErrors.push("benchmark.json missing or unreadable.");

    // Re-read integration report after the runner ran.
    let integrationFilesFinal = integrationFiles;
    if (runs.integration) integrationFilesFinal = readIntegrationReport();
    const integration = normalizeIntegrationReport(integrationFilesFinal.data, runs.integration, integrationFilesFinal);
    const integrationFailures = integration
      ? Number(integration.summary?.fail ?? 0)
      : runs.integration && runs.integration.exitCode && runs.integration.exitCode !== 0
        ? 1
        : 0;

    // Read plan-audit report produced by this run (never reuse a stale file when skipped/crashed).
    const planAuditFiles = !opts.skipPlanAudit && planAuditScriptExists ? readPlanAuditReport() : { data: null, reportFile: null, markdownFile: null };
    const planAuditRunFailed = Boolean(runs.planAudit && (runs.planAudit.error || runs.planAudit.timedOut || runs.planAudit.exitCode === 2 || runs.planAudit.exitCode === null));
    const planAuditRaw = !opts.skipPlanAudit && planAuditScriptExists && !planAuditRunFailed ? planAuditFiles.data : null;
    const planAudit = normalizePlanAuditReport(planAuditRaw, runs.planAudit, planAuditFiles);
    if (!opts.skipPlanAudit && planAuditScriptExists && runs.planAudit && !planAuditRunFailed && !planAuditRaw && (runs.planAudit.exitCode === 0 || runs.planAudit.exitCode === 1)) {
      orchestratorErrors.push("plan-audit.json missing or unreadable.");
    }
    const planAuditFailures = planAudit && !planAudit.skipped ? Number(planAudit.summary?.fail ?? 0) : 0;

    const qaFailures = qaReport?.summary?.fail ?? 0;
    const benchFailures = benchReport?.summary?.failedCount ?? 0;
    const benchmarkErrors = benchReport?.summary?.errorFaults ?? 0;
    const failureCount = qaFailures + integrationFailures + planAuditFailures + benchFailures + orchestratorErrors.length;

    const merged = {
      generatedAt,
      durationMs: 0,
      options: opts,
      budgetMinutes: safeBudgetMinutes,
      runs,
      orchestratorErrors,
      failureCount,
      qaFailures,
      integrationFailures,
      planAuditFailures,
      benchmarkFailures: benchFailures,
      benchmarkErrorFaults: benchmarkErrors,
      qa: qaReport,
      integration,
      planAudit,
      benchmark: benchReport,
      topFaults: [],
      recommendedCodeAreas: [],
      regressionFixtures: listFixtures(),
      delta: null,
      autoFix: null,
      historyFile: null,
      dailySummaryFile: "reports/DAILY_SUMMARY.md",
    };

    // Merge faults (QA fails/warns + integration + benchmark top faults + orchestrator errors)
    const mergedFaults = collectFixFaults(merged);
    merged.topFaults = mergedFaults.map((f, i) => ({
      rank: i + 1,
      code: f.code,
      severity: f.severity,
      category: f.category,
      count: f.count,
      benchmarks: f.benchmarks,
      sampleMessages: f.sampleMessages,
      recommendation: f.recommendation,
      files: f.files,
    }));

    const fileCounts = new Map();
    for (const f of merged.topFaults) {
      for (const file of f.files || []) fileCounts.set(file, (fileCounts.get(file) || 0) + 1);
    }
    merged.recommendedCodeAreas = [...fileCounts.entries()]
      .map(([file, faultGroups]) => ({ file, faultGroups }))
      .sort((a, b) => b.faultGroups - a.faultGroups || a.file.localeCompare(b.file));

    // Auto-fix / feedback loop (dedicated worktree branch + patch; never auto-merge)
    const autoFixEnabled = opts.autoFix && !opts.noAutoFix;
    if (failureCount > 0 && autoFixEnabled) {
      console.log("Failures found and auto-fix enabled: writing FIX_PROMPT.md...");
      try {
        const afTimeoutCap = Number(process.env.EVENTOLOGY_AUTO_FIX_TIMEOUT_MS || 900000);
        const availableForFix = remainingMs() - 20000;
        if (!opts.noInvoke && availableForFix < 30000) {
          const result = await runFeedbackLoop(merged, { invoke: false, reportsDir: REPORTS_DIR });
          result.enabled = true;
          result.invoked = false;
          result.ok = true;
          result.status = "prompt-only";
          result.reason = `Prompt written, invocation skipped: run time budget exhausted (${Math.max(0, Math.round(availableForFix / 1000))}s left).`;
          try {
            fs.writeFileSync(path.join(REPORTS_DIR, "auto-fix-result.json"), JSON.stringify(result, null, 2));
          } catch {
            // ignore
          }
          merged.autoFix = result;
        } else {
          const timeoutMs = Math.max(30000, Math.min(afTimeoutCap, availableForFix));
          const result = await runFeedbackLoop(merged, {
            invoke: !opts.noInvoke,
            timeoutMs,
            reportsDir: REPORTS_DIR,
          });
          result.enabled = true;
          merged.autoFix = result;
        }
      } catch (err) {
        merged.autoFix = {
          enabled: true,
          invoked: false,
          ok: false,
          status: "error",
          reason: `Feedback loop crashed: ${redactSecrets(err?.message || String(err))}`,
        };
      }
      const af = merged.autoFix;
      console.log(`FIX_PROMPT: ${af.promptFile || "n/a"} (${af.promptChars ?? 0} chars, ${af.faultGroups ?? 0} fault groups)`);
      if (af.branch) console.log(`Auto-fix branch: ${af.branch}${af.commit ? ` (commit ${af.commit.slice(0, 12)})` : ""}`);
      if (af.patchFile) console.log(`Auto-fix patch: ${af.patchFile}`);
      console.log(`Auto-fix: ${af.invoked ? `invoked opencode (exit ${af.exitCode})` : "prompt only / not invoked"} - ${af.reason}`);
    } else if (failureCount > 0) {
      merged.autoFix = {
        enabled: false,
        invoked: false,
        ok: true,
        status: "disabled",
        reason: "Auto-fix not enabled. Re-run with --auto-fix or set EVENTOLOGY_AUTO_FIX=1.",
      };
    }

    merged.durationMs = Date.now() - startedAt;
    merged.delta = computeDelta(prevReport, merged);

    // History (timestamped) and latest JSON
    const stamp = timestampSlug(new Date());
    const historyFile = path.join(HISTORY_DIR, `${stamp}.json`);
    merged.historyFile = path.relative(AUTOMATION_DIR, historyFile).replace(/\\/g, "/");
    try {
      fs.writeFileSync(historyFile, JSON.stringify(merged, null, 2));
    } catch (err) {
      orchestratorErrors.push(`Could not write history file: ${redactSecrets(err.message)}`);
    }
    fs.writeFileSync(path.join(REPORTS_DIR, "latest-report.json"), JSON.stringify(merged, null, 2));
    fs.writeFileSync(path.join(REPORTS_DIR, "LATEST_REPORT.md"), renderMergedMarkdown(merged));
    try {
      writeDailySummary();
    } catch (err) {
      orchestratorErrors.push(`Could not write daily summary: ${redactSecrets(err.message)}`);
    }

    console.log("== Automation summary ==");
    console.log(
      `Failure count: ${merged.failureCount} (QA failures ${qaFailures}, integration failures ${integrationFailures}, plan audit failed plans ${planAudit?.skipped ? "skipped" : planAuditFailures}, benchmark failed plans ${benchFailures}, benchmark error faults ${benchmarkErrors}, orchestrator errors ${orchestratorErrors.length})`
    );
    if (merged.autoFix?.branch) {
      console.log(`Auto-fix branch: ${merged.autoFix.branch}${merged.autoFix.commit ? ` commit ${merged.autoFix.commit}` : ""}${merged.autoFix.patchFile ? ` patch ${merged.autoFix.patchFile}` : ""}`);
    }
    const attention = buildNeedsAttention(merged);
    if (attention.length) {
      console.log("Needs attention:");
      for (const item of attention) console.log(` - ${item}`);
    }
    console.log(`Report: ${path.relative(process.cwd(), path.join(REPORTS_DIR, "LATEST_REPORT.md"))}`);
    console.log(`Daily summary: ${path.relative(process.cwd(), path.join(REPORTS_DIR, "DAILY_SUMMARY.md"))}`);
    console.log(`History: ${merged.historyFile}`);
    if (orchestratorErrors.length) {
      for (const e of orchestratorErrors) console.error(`Orchestrator error: ${e}`);
      return 2;
    }
    return merged.failureCount > 0 ? 1 : 0;
  } finally {
    lock.release();
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main()
    .then((code) => process.exit(code))
    .catch((err) => {
      console.error("Automation orchestrator crashed:", redactSecrets(err?.stack || err?.message || String(err)));
      process.exit(2);
    });
}
