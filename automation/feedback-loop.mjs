#!/usr/bin/env node
/**
 * Eventalogy feedback loop: turn QA + benchmark faults into a safe fix prompt
 * (automation/reports/FIX_PROMPT.md) and optionally invoke the `opencode` CLI
 * in the current repo when the git tree is clean (max 1 attempt, no commit,
 * no deploy).
 *
 * This is continuous evaluation + fix automation, NOT LLM weight training.
 * Failing fixture plans stay in automation/fixtures/plans and become
 * regression tests for future runs.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  AUTOMATION_DIR,
  REPO_ROOT,
  REPORTS_DIR,
  ensureDir,
  redactSecrets,
} from "./lib/config.mjs";

const DEFAULT_FIX_FILES = {
  "website-partner": [
    "eventology_web/src (public marketing site /partner page: remove lead-capture form, add CTA to app.eventalogy.com, keep sections + FAQ; locate the deployed page source)",
    "automation/run-platform-qa.mjs",
  ],
  "website-home": ["eventology_web/src (public marketing site home page)"],
  "website-app": ["eventology_web/src (public marketing site /app page)"],
  "studio-login": ["studio web app (login gate)"],
  "app-shell-or-login": ["partner/vendor web app (login/shell)"],
};

const INTEGRATION_FIX_FILES = {
  "web-partner": ["public website /partner page source", "hosting/deployment build (old Vercel vs new MilesWeb build)"],
  "web-workorder-share": ["public website /work-order/[token] viewer", "hosting/deployment routing (or website API proxy)"],
  "web-studio-3d-redirect": ["public website middleware/next config (/studio/3d redirect)"],
  "web-studio-3d-no-export-links": ["studio web app 3D route gating", "hosting/deployment (studio host)"],
  "studio-http": ["hosting/DNS cutover for studio.eventalogy.com (TLS + app serving)"],
  "studio-login-gate": ["studio web app login gate", "hosting/DNS cutover for studio.eventalogy.com"],
  "studio-login-page": ["studio web app login page"],
  "studio-e2e-login": ["studio web app + Firebase auth"],
  "app-loads": ["partner app Flutter web deployment (app.eventalogy.com)"],
  "app-bundle-labels": ["partner app Flutter build (main.dart.js) and deployment"],
  "admin-console": ["admin console deployment / in-app admin tabs"],
};

function integrationFaultsFromReport(report) {
  const faults = [];
  const checks = report?.integration?.checks || [];
  for (const check of checks) {
    if (check.status !== "fail" && check.status !== "warn") continue;
    const isApi = /^(api-|web-proxy-|web-api-)/.test(String(check.id));
    faults.push({
      code: `INT_${String(check.id).toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`,
      severity: check.status === "fail" ? "error" : "warning",
      category: "integrationQa",
      count: 1,
      benchmarks: [check.id],
      sampleMessages: [
        `${check.name}: expected ${check.expected}; actual ${check.actual}${check.detail ? ` — ${check.detail}` : ""}`,
        check.owner ? `Likely owner/component: ${check.owner}` : null,
      ].filter(Boolean),
      recommendation: `Fix the failing integration check (${check.id}) — ${check.detail || check.actual}. Likely owner: ${check.owner || "see check"}.`,
      files: INTEGRATION_FIX_FILES[check.id] || (isApi ? ["eventology_backend/src"] : ["automation/run-integration-qa.mjs"]),
      url: check.url,
      screenshot: check.screenshot || null,
    });
  }
  return faults;
}

function mdEscape(text) {
  return String(text ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function qaFaultsFromReport(report) {
  const faults = [];
  const qa = report?.qa?.checks || [];
  for (const check of qa) {
    if (check.status !== "fail" && check.status !== "warn") continue;
    const severity = check.status === "fail" ? "error" : "warning";
    faults.push({
      code: `QA_${String(check.id).toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`,
      severity,
      category: "platformQa",
      count: 1,
      benchmarks: [check.id],
      sampleMessages: [`${check.name}: expected ${check.expected}; actual ${check.actual}${check.detail ? ` — ${check.detail}` : ""}`],
      recommendation:
        check.id === "website-partner"
          ? "Make /partner a static marketing page: remove form/input/textarea/select, add CTA link to app.eventalogy.com, keep feature sections and FAQ. Move partner onboarding into the app."
          : "Fix the failing platform check and add/re-run the matching check in automation/run-platform-qa.mjs.",
      files: DEFAULT_FIX_FILES[check.id] || ["automation/run-platform-qa.mjs"],
      url: check.url,
      screenshot: check.screenshot || null,
    });
  }
  return faults;
}

export function collectFixFaults(report) {
  const qaFaults = qaFaultsFromReport(report);
  const integrationFaults = integrationFaultsFromReport(report);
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
  return [...qaFaults, ...integrationFaults, ...benchFaults];
}

export function buildFixPrompt(report) {
  const faults = collectFixFaults(report);
  const lines = [];
  lines.push("# Eventalogy auto-fix prompt");
  lines.push("");
  lines.push(`Generated: ${new Date().toISOString()}`);
  lines.push(`Run ID: ${report?.generatedAt || "unknown"}`);
  lines.push(`Failure count: ${report?.failureCount ?? "unknown"} (QA failures ${report?.qa?.summary?.fail ?? 0}, integration failures ${report?.integration?.summary?.fail ?? 0}, benchmark failed plans ${report?.benchmark?.summary?.failedCount ?? 0})`);
  lines.push("");
  lines.push("## Rules for the fix agent");
  lines.push("");
  lines.push("- Fix ONLY the faults listed below. Do not refactor unrelated code.");
  lines.push("- Do NOT deploy, do NOT run git push, do NOT commit; leave changes in the working tree for human review.");
  lines.push("- Never read, print, or commit secrets (.env files, service-account JSON, API keys).");
  lines.push("- Add or update regression fixtures/tests for each bug before calling it fixed.");
  lines.push("- Re-run the tests listed at the end. If a fix needs product decisions, write the question in your final notes instead of guessing.");
  lines.push("- Keep the passing benchmark fixture (automation/fixtures/plans/wr-200-pass.json) at 100/100 with zero error faults.");
  lines.push("");
  lines.push("## Exact faults");
  lines.push("");
  if (!faults.length) {
    lines.push("No faults were present when this prompt was generated.");
  }
  let n = 0;
  for (const f of faults) {
    n += 1;
    lines.push(`### ${n}. [${f.severity}] ${f.code} × ${f.count}`);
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
      const codes = [...new Set(r.faults.filter((x) => x.severity === "error").map((x) => x.code))];
      lines.push(`- ${r.benchmarkId} (${r.source}, score ${r.score}/100): ${codes.join(", ")}`);
    }
    lines.push("");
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
  lines.push("");
  lines.push("## Tests to run after fixing");
  lines.push("");
  lines.push("```powershell");
  lines.push("cd automation; npm test");
  lines.push("node automation/run-platform-qa.mjs");
  lines.push("node automation/run-integration-qa.mjs");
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
  lines.push("- `automation/reports/LATEST_INTEGRATION_QA.md` has zero failed checks (blocked-by-key and skip entries explained).");
  lines.push("- `automation/reports/LATEST_BENCHMARK.md` shows zero error faults for evaluated plans; fixture `wr-200-pass` still scores 100.");
  lines.push("- `npm test` in `automation/` passes all unit tests.");
  lines.push("");
  const text = lines.join("\n");
  return text.length > 20000 ? `${text.slice(0, 19800)}\n\n...(truncated; see reports/latest-report.json for full details)\n` : text;
}

export function checkGitClean(repoRoot = REPO_ROOT) {
  const res = spawnSync("git", ["status", "--porcelain"], { cwd: repoRoot, encoding: "utf8", timeout: 15000 });
  if (res.error) return { clean: false, reason: `git status failed: ${res.error.message}` };
  if (res.status !== 0) return { clean: false, reason: `git status exited ${res.status}: ${(res.stderr || "").trim().slice(0, 200)}` };
  const dirty = String(res.stdout || "").trim();
  return { clean: dirty.length === 0, reason: dirty ? `Working tree has uncommitted changes:\n${dirty.split("\n").slice(0, 12).join("\n")}` : null };
}

export function checkOpencodeCli() {
  const isWin = process.platform === "win32";
  const res = spawnSync("opencode", ["--version"], {
    encoding: "utf8",
    timeout: 15000,
    shell: isWin,
    cwd: REPO_ROOT,
  });
  if (res.error) return { available: false, reason: `opencode CLI not available: ${res.error.message}` };
  if (res.status !== 0) return { available: false, reason: `opencode --version exited ${res.status}` };
  return { available: true, version: String(res.stdout || "").trim().split("\n")[0] || "unknown" };
}

/**
 * Write FIX_PROMPT.md and optionally invoke `opencode run --agent build ...`.
 * @param {object} report merged automation report
 * @param {object} options { invoke?: boolean, timeoutMs?: number, repoRoot?: string }
 */
export function runFeedbackLoop(report, options = {}) {
  ensureDir(REPORTS_DIR);
  const prompt = buildFixPrompt(report);
  const promptPath = path.join(REPORTS_DIR, "FIX_PROMPT.md");
  fs.writeFileSync(promptPath, prompt);

  const result = {
    generatedAt: new Date().toISOString(),
    promptFile: path.relative(AUTOMATION_DIR, promptPath).replace(/\\/g, "/"),
    promptChars: prompt.length,
    faultGroups: collectFixFaults(report).length,
    invoked: false,
    invokedCommand: null,
    reason: null,
    cli: null,
    git: null,
    exitCode: null,
    durationMs: 0,
    stdoutTail: "",
    stderrTail: "",
  };

  const allowInvoke = options.invoke !== false && process.env.EVENTOLOGY_AUTO_FIX_INVOKE !== "0";
  if (!allowInvoke) {
    result.reason = "Prompt written only (invocation disabled by option or EVENTOLOGY_AUTO_FIX_INVOKE=0).";
    writeResult(result);
    return result;
  }

  const cli = checkOpencodeCli();
  result.cli = cli;
  if (!cli.available) {
    result.reason = `${cli.reason}. Prompt written only.`;
    writeResult(result);
    return result;
  }

  const repoRoot = options.repoRoot || REPO_ROOT;
  const git = checkGitClean(repoRoot);
  result.git = git;
  if (!git.clean) {
    result.reason = `Skipped invocation because the git tree is not clean (${git.reason}). Prompt written only.`;
    writeResult(result);
    return result;
  }

  // Guard: max one attempt per run.
  result.invoked = true;
  result.invokedCommand = "opencode run --agent build <FIX_PROMPT.md instruction>";
  const instruction =
    "Read automation/reports/FIX_PROMPT.md and fix the listed platform QA, integration QA and benchmark faults. " +
    "Follow every rule in that file: no deploy, no commit, no secrets, add regression tests, and run the listed tests.";
  const timeoutMs = Number(options.timeoutMs || process.env.EVENTOLOGY_AUTO_FIX_TIMEOUT_MS || 900000);
  const started = Date.now();
  const command = `opencode run --agent build "${instruction.replace(/"/g, '\\"')}"`;
  const res = spawnSync(command, {
    cwd: repoRoot,
    encoding: "utf8",
    timeout: timeoutMs,
    shell: true,
    maxBuffer: 20 * 1024 * 1024,
    env: { ...process.env },
  });
  result.durationMs = Date.now() - started;
  result.exitCode = res.status;
  result.signal = res.signal || null;
  result.stdoutTail = redactSecrets(String(res.stdout || "")).slice(-4000);
  result.stderrTail = redactSecrets(String(res.stderr || "")).slice(-2000);
  if (res.error) {
    result.reason = `opencode invocation error: ${redactSecrets(res.error.message)}`;
  } else if (res.status !== 0) {
    result.reason = `opencode exited with code ${res.status}${res.signal ? ` (signal ${res.signal})` : ""}`;
  } else {
    result.reason = "opencode finished. Review the diff and run the tests yourself; nothing was committed or deployed.";
  }
  writeResult(result);
  return result;
}

function writeResult(result) {
  try {
    ensureDir(REPORTS_DIR);
    fs.writeFileSync(path.join(REPORTS_DIR, "auto-fix-result.json"), JSON.stringify(result, null, 2));
  } catch {
    // best effort
  }
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const reportPath = path.join(REPORTS_DIR, "latest-report.json");
  if (!fs.existsSync(reportPath)) {
    console.error("No automation/reports/latest-report.json found. Run node automation/run-automation.mjs first.");
    process.exit(2);
  }
  const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
  if (!report.failureCount) {
    console.log("No failures in latest report; nothing to fix.");
    process.exit(0);
  }
  const result = runFeedbackLoop(report, {
    invoke: !args.has("--no-invoke"),
    timeoutMs: Number(process.env.EVENTOLOGY_AUTO_FIX_TIMEOUT_MS || 900000),
  });
  console.log(`FIX_PROMPT written: ${result.promptFile} (${result.promptChars} chars)`);
  console.log(`Auto-fix: ${result.invoked ? `invoked opencode (exit ${result.exitCode})` : "prompt only"} — ${result.reason}`);
  process.exit(result.invoked && result.exitCode !== 0 ? 1 : 0);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err) => {
    console.error("Feedback loop crashed:", redactSecrets(err?.stack || err?.message || String(err)));
    process.exit(2);
  });
}
