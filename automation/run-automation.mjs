#!/usr/bin/env node
/**
 * Eventalogy QA + architect benchmark orchestrator.
 *
 * Runs platform QA and the plan benchmark, merges both into
 * automation/reports/LATEST_REPORT.md, stores history under
 * automation/reports/history/, and (with --auto-fix or EVENTOLOGY_AUTO_FIX=1)
 * writes FIX_PROMPT.md and optionally asks `opencode` to fix faults.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  AUTOMATION_DIR,
  BENCHMARKS_FILE,
  HISTORY_DIR,
  PLANS_FIXTURES_DIR,
  REPORTS_DIR,
  ensureDir,
  redactSecrets,
  timestampSlug,
} from "./lib/config.mjs";
import { collectFixFaults, runFeedbackLoop } from "./feedback-loop.mjs";

function parseArgs(argv) {
  const args = new Set(argv);
  return {
    autoFix: args.has("--auto-fix") || process.env.EVENTOLOGY_AUTO_FIX === "1",
    noAutoFix: args.has("--no-auto-fix"),
    offline: args.has("--offline") || process.env.EVENTOLOGY_BENCHMARK_OFFLINE === "1",
    skipQa: args.has("--skip-qa"),
    skipIntegration: args.has("--skip-integration") || args.has("--skip-integration-qa"),
    skipBenchmark: args.has("--skip-benchmark"),
    noBrowser: args.has("--no-browser") || process.env.EVENTOLOGY_QA_NO_BROWSER === "1",
    noInvoke: args.has("--no-invoke") || process.env.EVENTOLOGY_AUTO_FIX_INVOKE === "0",
  };
}

function runChild(script, args, timeoutMs) {
  const started = Date.now();
  const res = spawnSync(process.execPath, [path.join(AUTOMATION_DIR, script), ...args], {
    cwd: AUTOMATION_DIR,
    encoding: "utf8",
    timeout: timeoutMs,
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env },
  });
  return {
    script,
    args,
    exitCode: res.status,
    signal: res.signal || null,
    durationMs: Date.now() - started,
    stdout: redactSecrets(String(res.stdout || "")),
    stderr: redactSecrets(String(res.stderr || "")),
    error: res.error ? redactSecrets(res.error.message) : null,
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

function renderMergedMarkdown(report) {
  const lines = [];
  lines.push("# Eventalogy Automation — Latest Report");
  lines.push("");
  lines.push(`Generated: ${report.generatedAt}`);
  lines.push(`Duration: ${(report.durationMs / 1000).toFixed(1)}s`);
  lines.push(`**Failure count: ${report.failureCount}** (QA failed checks: ${report.qa?.summary?.fail ?? "n/a"}, integration failed checks: ${report.integration?.summary?.fail ?? "n/a"}, benchmark failed plans: ${report.benchmark?.summary?.failedCount ?? "n/a"}, benchmark error faults: ${report.benchmark?.summary?.errorFaults ?? "n/a"})`);
  lines.push(`Exit codes: platform QA ${report.runs.qa ? report.runs.qa.exitCode : "skipped"}, integration QA ${report.runs.integration ? report.runs.integration.exitCode : "skipped"}, benchmark ${report.runs.benchmark ? report.runs.benchmark.exitCode : "skipped"}`);
  lines.push(`Reports: [LATEST_QA.md](LATEST_QA.md) · [LATEST_INTEGRATION_QA.md](LATEST_INTEGRATION_QA.md) · [LATEST_BENCHMARK.md](LATEST_BENCHMARK.md) · history \`${report.historyFile || "n/a"}\``);
  lines.push(`Options: auto-fix ${report.options.autoFix ? "ON" : "off"}, offline ${report.options.offline ? "yes" : "no"}, browser ${report.options.noBrowser ? "disabled" : "enabled"}`);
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
    lines.push("Platform QA report was not produced.");
  } else {
    lines.push(`- Checks: ${qa.summary.total} — pass ${qa.summary.pass}, fail **${qa.summary.fail}**, warn ${qa.summary.warn}, skip ${qa.summary.skip}`);
    lines.push(`- Demo sign-in: ${qa.auth?.credentialsAvailable ? (qa.auth.ok ? "ok (token not stored)" : `failed/skipped — ${qa.auth.reason || "unknown"}`) : "not configured"}`);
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

  lines.push("## Integration QA");
  lines.push("");
  const integ = report.integration;
  if (!integ || !integ.summary) {
    lines.push("Integration QA report was not produced.");
  } else {
    const si = integ.summary;
    lines.push(`- Checks: ${si.total} — pass ${si.pass}, fail **${si.fail}**, warn ${si.warn}, skip ${si.skip}, blocked ${si.blocked} (blocked-by-key does not fail the run)`);
    lines.push(`- Deployment: website ${integ.deployment?.websiteBuild || "n/a"} · studio ${integ.deployment?.studio?.status || "n/a"} · app ${integ.deployment?.app?.classification || "n/a"}`);
    lines.push(`- Demo sign-in: ${integ.auth?.credentialsAvailable ? (integ.auth.ok ? "ok (token not stored)" : `failed/skipped — ${integ.auth.reason || "unknown"}`) : "not configured"}`);
    if (integ.integrations?.length) {
      lines.push(`- Integrations: ${integ.integrations.map((i) => `${i.id}=${i.status === "blocked" ? "BLOCKED" : "configured"}`).join(", ")}`);
    }
    const badI = (integ.checks || []).filter((c) => c.status === "fail" || c.status === "warn");
    if (badI.length) {
      lines.push("");
      lines.push("| Check | Status | Expected | Actual | Owner | Detail |");
      lines.push("|---|---|---|---|---|---|");
      for (const c of badI) {
        lines.push(`| ${mdEscape(c.id)} | ${c.status} | ${mdEscape(c.expected)} | ${mdEscape(c.actual)} | ${mdEscape(c.owner || "")} | ${mdEscape(c.detail)} |`);
      }
    }
    const blocked = (integ.checks || []).filter((c) => c.status === "blocked");
    if (blocked.length) {
      lines.push("");
      lines.push(`Blocked by missing keys: ${blocked.map((c) => `${c.id} (${c.actual})`).join("; ")}`);
    }
  }
  lines.push("");

  lines.push("## Architect benchmark");
  lines.push("");
  const bench = report.benchmark;
  if (!bench || !bench.summary) {
    lines.push("Benchmark report was not produced.");
  } else {
    const s = bench.summary;
    lines.push(`- Evaluated: ${s.benchmarkCount} (passed ${s.passedCount}, failed **${s.failedCount}**); skipped ${bench.skipped?.length || 0}`);
    lines.push(`- Average score: **${s.averageScore}/100**; error faults ${s.errorFaults}, warning faults ${s.warningFaults}`);
    lines.push(`- Sources: ${Object.entries(s.sources || {}).map(([k, v]) => `${k}:${v}`).join(", ") || "none"}; mode: ${bench.mode || "n/a"}`);
    lines.push(`- Planning-fee API: ${bench.feeLookupSummary || "n/a"}`);
    if (bench.liveGeneration?.attempted) {
      lines.push(`- Live generation: ${bench.liveGeneration.succeeded}/${bench.liveGeneration.attempted} succeeded`);
    }
    lines.push("");
    lines.push("| Benchmark | Source | Score | Grade | Result | Errors | Warnings |");
    lines.push("|---|---|---:|---|---|---:|---:|");
    for (const r of bench.results || []) {
      if (r.skipped) {
        lines.push(`| ${mdEscape(r.benchmarkId)} | skipped | — | — | ${mdEscape(r.reason || "")} | — | — |`);
      } else {
        lines.push(`| ${mdEscape(r.benchmarkId)} | ${r.source} | ${r.score} | ${r.grade} | ${r.passed ? "PASS" : "FAIL"} | ${r.errorCount} | ${r.warningCount} |`);
      }
    }
    if (bench.topFaults?.length) {
      lines.push("");
      lines.push("### Top benchmark faults");
      lines.push("");
      for (const f of bench.topFaults.slice(0, 12)) {
        lines.push(`${f.rank}. **${f.code}** [${f.severity}] × ${f.count} (${f.benchmarks.length} benchmark${f.benchmarks.length === 1 ? "" : "s"}) — ${mdEscape(f.recommendation)}`);
        if (f.sampleMessages?.[0]) lines.push(`   - e.g. ${mdEscape(f.sampleMessages[0])}`);
      }
    }
  }
  lines.push("");

  lines.push("## Merged priority faults");
  lines.push("");
  if (!report.topFaults.length) {
    lines.push("No faults across QA and benchmark.");
  } else {
    for (const f of report.topFaults.slice(0, 15)) {
      lines.push(`${f.rank}. **${f.code}** [${f.severity}] × ${f.count} — ${mdEscape(f.recommendation)}`);
      if (f.sampleMessages?.[0]) lines.push(`   - Evidence: ${mdEscape(f.sampleMessages[0]).slice(0, 260)}`);
      if (f.files?.length) lines.push(`   - Code areas: ${f.files.map((x) => `\`${x}\``).join(", ")}`);
    }
  }
  lines.push("");

  lines.push("## Recommended code areas");
  lines.push("");
  if (!report.recommendedCodeAreas.length) lines.push("- None identified.");
  for (const area of report.recommendedCodeAreas) {
    lines.push(`- \`${area.file}\` — hit by ${area.faultGroups} fault group(s)`);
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
  if (report.autoFix) {
    lines.push(`- Auto-fix: ${report.autoFix.invoked ? `**invoked opencode** (exit ${report.autoFix.exitCode})` : "prompt written only"}`);
    lines.push(`- Prompt: \`${report.autoFix.promptFile}\` (${report.autoFix.promptChars} chars, ${report.autoFix.faultGroups} fault groups)`);
    lines.push(`- Note: ${report.autoFix.reason || "—"}`);
    if (report.autoFix.git && !report.autoFix.git.clean) lines.push(`- Git guard: ${mdEscape(report.autoFix.git.reason)}`);
  } else if (report.failureCount > 0) {
    lines.push("- Auto-fix was NOT enabled for this run. Re-run with `node automation/run-automation.mjs --auto-fix` or set `EVENTOLOGY_AUTO_FIX=1` to write `FIX_PROMPT.md` and optionally invoke the `opencode` CLI (clean git tree required, max 1 attempt, no commit/deploy).");
  } else {
    lines.push("- No failures; no fix prompt needed.");
  }
  lines.push("- This loop is continuous evaluation + fix automation, not LLM weight training. Over time, failing plans saved as fixtures become regression tests.");
  lines.push("- Schedule: Windows `automation/install-schedule.ps1` (every 4 hours = 6 runs/day) or `automation/schedule.cron.example` on Linux.");
  lines.push("");
  return lines.join("\n");
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  ensureDir(REPORTS_DIR);
  ensureDir(HISTORY_DIR);
  ensureDir(PLANS_FIXTURES_DIR);
  const startedAt = Date.now();
  const generatedAt = new Date().toISOString();
  const runs = { qa: null, integration: null, benchmark: null };
  const orchestratorErrors = [];

  console.log("== Eventalogy automation ==");
  if (!opts.skipQa) {
    const qaArgs = opts.noBrowser ? ["--no-browser"] : [];
    const run = runChild("run-platform-qa.mjs", qaArgs, 10 * 60 * 1000);
    runs.qa = run;
    if (run.stdout) console.log(run.stdout.trim());
    if (run.stderr) console.error(run.stderr.trim());
    if (run.error) orchestratorErrors.push(`Platform QA failed to start: ${run.error}`);
    else if (run.exitCode === 2 || run.exitCode === null) orchestratorErrors.push(`Platform QA crashed (exit ${run.exitCode}, signal ${run.signal}).`);
  } else {
    console.log("Platform QA skipped (--skip-qa).");
  }

  if (!opts.skipIntegration) {
    const integArgs = opts.noBrowser ? ["--no-browser"] : [];
    const run = runChild("run-integration-qa.mjs", integArgs, 15 * 60 * 1000);
    runs.integration = run;
    if (run.stdout) console.log(run.stdout.trim());
    if (run.stderr) console.error(run.stderr.trim());
    if (run.error) orchestratorErrors.push(`Integration QA failed to start: ${run.error}`);
    else if (run.exitCode === 2 || run.exitCode === null) orchestratorErrors.push(`Integration QA crashed (exit ${run.exitCode}, signal ${run.signal}).`);
  } else {
    console.log("Integration QA skipped (--skip-integration).");
  }

  if (!opts.skipBenchmark) {
    const benchArgs = opts.offline ? ["--offline"] : [];
    const run = runChild("run-architect-benchmark.mjs", benchArgs, 20 * 60 * 1000);
    runs.benchmark = run;
    if (run.stdout) console.log(run.stdout.trim());
    if (run.stderr) console.error(run.stderr.trim());
    if (run.error) orchestratorErrors.push(`Benchmark failed to start: ${run.error}`);
    else if (run.exitCode === 2 || run.exitCode === null) orchestratorErrors.push(`Benchmark runner crashed or schema invalid (exit ${run.exitCode}, signal ${run.signal}).`);
  } else {
    console.log("Architect benchmark skipped (--skip-benchmark).");
  }

  const qaReport = opts.skipQa ? null : safeReadJson(path.join(REPORTS_DIR, "platform-qa.json"));
  const integrationReport = opts.skipIntegration ? null : safeReadJson(path.join(REPORTS_DIR, "integration-qa.json"));
  const benchReport = opts.skipBenchmark ? null : safeReadJson(path.join(REPORTS_DIR, "benchmark.json"));
  if (!opts.skipQa && !qaReport) orchestratorErrors.push("platform-qa.json missing or unreadable.");
  if (!opts.skipIntegration && !integrationReport) orchestratorErrors.push("integration-qa.json missing or unreadable.");
  if (!opts.skipBenchmark && !benchReport) orchestratorErrors.push("benchmark.json missing or unreadable.");

  const qaFailures = qaReport?.summary?.fail ?? 0;
  const integrationFailures = integrationReport?.summary?.fail ?? 0;
  const benchFailures = benchReport?.summary?.failedCount ?? 0;
  const benchmarkErrors = benchReport?.summary?.errorFaults ?? 0;
  const failureCount = qaFailures + integrationFailures + benchFailures + orchestratorErrors.length;

  const merged = {
    generatedAt,
    durationMs: 0,
    options: opts,
    runs,
    orchestratorErrors,
    failureCount,
    qaFailures,
    integrationFailures,
    benchmarkFailures: benchFailures,
    benchmarkErrorFaults: benchmarkErrors,
    qa: qaReport,
    integration: integrationReport,
    benchmark: benchReport,
    topFaults: [],
    recommendedCodeAreas: [],
    regressionFixtures: listFixtures(),
    autoFix: null,
    historyFile: null,
  };

  // Merge faults (QA fails/warns + benchmark top faults)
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

  // Auto-fix / feedback loop (safe prompt + optional opencode invocation)
  const autoFixEnabled = opts.autoFix && !opts.noAutoFix;
  if (failureCount > 0 && autoFixEnabled) {
    console.log("Failures found and auto-fix enabled: writing FIX_PROMPT.md...");
    const result = runFeedbackLoop(merged, { invoke: !opts.noInvoke });
    merged.autoFix = result;
    console.log(`FIX_PROMPT: ${result.promptFile} (${result.promptChars} chars)`);
    console.log(`Auto-fix: ${result.invoked ? `invoked opencode (exit ${result.exitCode})` : "prompt only"} — ${result.reason}`);
  } else if (failureCount > 0) {
    merged.autoFix = {
      enabled: false,
      invoked: false,
      reason: "Auto-fix not enabled. Re-run with --auto-fix or set EVENTOLOGY_AUTO_FIX=1.",
    };
  }

  merged.durationMs = Date.now() - startedAt;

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

  console.log(`== Automation summary ==`);
  console.log(`Failure count: ${failureCount} (QA failures ${qaFailures}, integration failures ${integrationFailures}, benchmark failed plans ${benchFailures}, benchmark error faults ${benchmarkErrors}, orchestrator errors ${orchestratorErrors.length})`);
  console.log(`Report: ${path.relative(process.cwd(), path.join(REPORTS_DIR, "LATEST_REPORT.md"))}`);
  console.log(`History: ${merged.historyFile}`);
  if (orchestratorErrors.length) {
    for (const e of orchestratorErrors) console.error(`Orchestrator error: ${e}`);
    process.exit(2);
  }
  process.exit(failureCount > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("Automation orchestrator crashed:", redactSecrets(err?.stack || err?.message || String(err)));
  process.exit(2);
});
