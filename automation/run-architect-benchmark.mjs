#!/usr/bin/env node
/**
 * Eventalogy architect benchmark runner.
 *
 * Evaluates AI/deterministic event plans against the standards in the
 * 31 Dec 2026 floor-plan research report:
 *   - live API generation when demo credentials exist (selected briefs),
 *   - saved fixtures otherwise (always labelled with their source).
 * Writes automation/reports/benchmark.json and LATEST_BENCHMARK.md.
 */
import fs from "node:fs";
import path from "node:path";
import {
  BENCHMARKS_FILE,
  PLANS_FIXTURES_DIR,
  REPORTS_DIR,
  ensureDir,
  getConfig,
  getDemoCredentials,
  redactSecrets,
} from "./lib/config.mjs";
import { authHeaders, httpRequest, tryDemoSignIn } from "./lib/http.mjs";
import {
  aggregateFaults,
  benchmarkSchemaIssues,
  scorePlan,
  summarizeResults,
} from "./lib/plan-scoring.mjs";

const DEFAULT_LIVE_IDS = ["WR-200-HALL", "CORP-THEATRE-300", "EXPO-1200", "FEST-5000"];

function parseArgs(argv) {
  const args = { offline: false, allLive: false, ids: null, liveIds: null };
  for (const raw of argv) {
    if (raw === "--offline" || raw === "--fixtures") args.offline = true;
    else if (raw === "--all-live") args.allLive = true;
    else if (raw.startsWith("--ids=")) args.ids = raw.slice(6).split(",").map((s) => s.trim()).filter(Boolean);
    else if (raw.startsWith("--live-ids=")) args.liveIds = raw.slice(11).split(",").map((s) => s.trim()).filter(Boolean);
  }
  return args;
}

function loadFixturePlan(id) {
  const candidates = [
    path.join(PLANS_FIXTURES_DIR, `live-${id}.json`),
    path.join(PLANS_FIXTURES_DIR, `${id}.json`),
  ];
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    try {
      const raw = JSON.parse(fs.readFileSync(file, "utf8"));
      const plan = raw.plan || raw;
      const meta = raw.fixture || { source: "fixture", note: "Saved plan fixture" };
      return { plan, meta, file: path.relative(path.resolve(REPORTS_DIR, "..", ".."), file).replace(/\\/g, "/") };
    } catch (err) {
      return { error: `Could not parse fixture ${path.basename(file)}: ${redactSecrets(err.message)}` };
    }
  }
  return null;
}

function mdEscape(text) {
  return String(text ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function renderMarkdown(report) {
  const lines = [];
  lines.push("# Architect Benchmark — Latest Run");
  lines.push("");
  lines.push(`Generated: ${report.generatedAt}`);
  lines.push(`API: ${report.apiUrl}`);
  lines.push(`Mode: ${report.mode}`);
  lines.push(
    `Auth: ${report.auth.ok ? "signed in with demo account (token not stored)" : `not signed in — ${report.auth.reason || "no demo credentials"}`}`
  );
  if (report.schemaIssues.length) {
    lines.push("");
    lines.push("**Benchmark schema issues:**");
    for (const issue of report.schemaIssues) lines.push(`- ${issue}`);
  }
  lines.push("");
  lines.push("## Overall");
  lines.push("");
  const s = report.summary;
  lines.push(`- Benchmarks evaluated: **${s.benchmarkCount}** (passed ${s.passedCount}, failed ${s.failedCount})`);
  lines.push(`- Skipped: **${report.skipped.length}**`);
  lines.push(`- Average score: **${s.averageScore} / 100**`);
  lines.push(`- Error faults: **${s.errorFaults}**, warning faults: **${s.warningFaults}**`);
  lines.push(`- Grades: ${Object.entries(s.grades).map(([g, n]) => `${g}:${n}`).join(", ") || "none"}`);
  lines.push(`- Sources: ${Object.entries(s.sources).map(([k, n]) => `${k}:${n}`).join(", ") || "none"}`);
  if (report.feeLookupSummary) lines.push(`- Planning-fee API: ${report.feeLookupSummary}`);
  if (report.liveGeneration && report.liveGeneration.attempted > 0) {
    lines.push(
      `- Live plan generation: ${report.liveGeneration.succeeded}/${report.liveGeneration.attempted} succeeded` +
        (report.liveGeneration.errors.length ? ` (${report.liveGeneration.errors.length} failed — see faults)` : "")
    );
  }
  lines.push("");
  lines.push("| Benchmark | Source | Score | Grade | Result | Errors | Warnings | m²/guest | Exits (total width) | Validation |");
  lines.push("|---|---|---:|---|---|---:|---:|---:|---|---|");
  for (const r of report.results) {
    if (r.skipped) {
      lines.push(`| ${mdEscape(r.benchmarkId)} | skipped | — | — | ${mdEscape(r.reason || "unavailable")} | — | — | — | — | — |`);
      continue;
    }
    const exitText = `${r.metrics.exits.count} (${r.metrics.exits.totalWidthM} m)`;
    const val = `${r.metrics.validation.reportedErrors ?? "?"}E/${r.metrics.validation.reportedWarnings ?? "?"}W + ${r.metrics.validation.independentGeometryErrors} QA`;
    lines.push(
      `| ${mdEscape(r.benchmarkId)} | ${mdEscape(r.source)} | ${r.score} | ${r.grade} | ${r.passed ? "PASS" : "FAIL"} | ${r.errorCount} | ${r.warningCount} | ${r.metrics.areaPerGuestM2 ?? "—"} | ${exitText} | ${val} |`
    );
  }
  lines.push("");
  lines.push("## Top faults (ranked)");
  lines.push("");
  if (!report.topFaults.length) {
    lines.push("No faults found in this run.");
  } else {
    for (const f of report.topFaults) {
      lines.push(`### ${f.rank}. ${f.code} — ${f.severity} × ${f.count} (${f.benchmarks.length} benchmark${f.benchmarks.length === 1 ? "" : "s"})`);
      lines.push(`- Affected: ${f.benchmarks.join(", ")}`);
      for (const msg of f.sampleMessages) lines.push(`- Example: ${mdEscape(msg)}`);
      lines.push(`- Recommended fix: ${mdEscape(f.recommendation)}`);
      if (f.files?.length) lines.push(`- Code areas: ${f.files.map((x) => `\`${x}\``).join(", ")}`);
      lines.push("");
    }
  }
  lines.push("## Per-benchmark detail");
  lines.push("");
  for (const r of report.results) {
    if (r.skipped) continue;
    lines.push(`### ${r.benchmarkId} — ${r.score}/100 (${r.grade}, ${r.passed ? "PASS" : "FAIL"})`);
    lines.push("");
    lines.push(`- Name: ${r.benchmarkName}`);
    lines.push(`- Source: ${r.source}${r.sourceDetail ? ` (${mdEscape(typeof r.sourceDetail === "string" ? r.sourceDetail : JSON.stringify(r.sourceDetail))})` : ""}`);
    lines.push(`- Report section: ${r.reportSection || "—"}`);
    lines.push(`- Guest count: ${r.metrics.guestCount}; area ${r.metrics.areaM2} m² (${r.metrics.areaPerGuestM2} m²/guest); capacity provided ${r.metrics.providedCapacity}`);
    lines.push(
      `- Occupant load: guest ${r.metrics.occupantLoad.guestOccupantLoad}, area ${r.metrics.occupantLoad.areaOccupantLoad ?? "n/a"} (${r.metrics.occupantLoad.basis}, ${r.metrics.occupantLoad.profile}); design ${r.metrics.occupantLoad.designOccupantLoad}; required exit width ${r.metrics.occupantLoad.requiredTotalExitWidthM} m; required exits ${r.metrics.occupantLoad.requiredExitCount}`
    );
    lines.push(
      `- Factors: ${r.factors.map((f) => `${f.id} ${f.skipped ? "skipped" : `${f.earned}/${f.max}`}`).join(" · ")}`
    );
    lines.push(`- Categories found: ${Object.entries(r.metrics.categoryCounts || {}).map(([k, v]) => `${k}:${v}`).join(", ") || "none"}`);
    if (r.faults.length) {
      lines.push("");
      lines.push("| Severity | Code | Message |");
      lines.push("|---|---|---|");
      for (const f of r.faults) {
        lines.push(`| ${f.severity} | ${mdEscape(f.code)} | ${mdEscape(f.message)} |`);
      }
    }
    lines.push("");
  }
  lines.push("## Method & limits");
  lines.push("");
  lines.push("- Standards and preset targets come from the 31 Dec 2026 research report (`floorplan_research_2026-12-31.md`, sections 1.5, 2.1–2.5, 4, 7.2, 8).");
  lines.push("- Both guest-count and area-based occupant loads are computed; benchmark `occupantLoad.basis` decides which drives egress sizing.");
  lines.push("- Scores are planning checks, not legal, fire, structural or electrical certification.");
  lines.push("- Live plans are generated through `POST /api/design/generate` with demo credentials from env/backend .env; no credentials or tokens are stored in this report.");
  lines.push("- Fixture-sourced rows are saved plans and are labelled `fixture` — they never count as live planner passes.");
  lines.push("");
  return lines.join("\n");
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cfg = getConfig();
  ensureDir(REPORTS_DIR);
  const generatedAt = new Date().toISOString();

  if (!fs.existsSync(BENCHMARKS_FILE)) {
    console.error(`Benchmark file not found: ${BENCHMARKS_FILE}`);
    process.exit(2);
  }
  let benchmarks;
  try {
    benchmarks = JSON.parse(fs.readFileSync(BENCHMARKS_FILE, "utf8"));
  } catch (err) {
    console.error(`Benchmark file is not valid JSON: ${err.message}`);
    process.exit(2);
  }
  const schemaIssues = benchmarkSchemaIssues(benchmarks);
  if (schemaIssues.length) {
    console.error("Benchmark schema issues:\n - " + schemaIssues.join("\n - "));
  }

  const filterIds = args.ids || (process.env.EVENTOLOGY_BENCHMARK_IDS ? process.env.EVENTOLOGY_BENCHMARK_IDS.split(",").map((s) => s.trim()).filter(Boolean) : null);
  const selectedBenchmarks = filterIds ? benchmarks.filter((b) => filterIds.includes(b.id)) : benchmarks;

  const offline = args.offline || process.env.EVENTOLOGY_BENCHMARK_OFFLINE === "1";
  const liveIdsEnv = process.env.EVENTOLOGY_BENCHMARK_LIVE_IDS;
  const maxLiveRaw = process.env.EVENTOLOGY_BENCHMARK_MAX_LIVE;
  const maxLiveParsed = Number(maxLiveRaw);
  const maxLive = Number.isFinite(maxLiveParsed) && maxLiveParsed >= 0 ? Math.floor(maxLiveParsed) : 2;
  const explicitAll = args.allLive || liveIdsEnv === "all" || process.env.EVENTOLOGY_BENCHMARK_ALL_LIVE === "1";
  let liveIdList;
  let liveIdsCapExempt = false;
  if (explicitAll) {
    liveIdList = benchmarks.map((b) => b.id);
    liveIdsCapExempt = true;
  } else if (args.liveIds) {
    liveIdList = args.liveIds;
    liveIdsCapExempt = true;
  } else if (liveIdsEnv !== undefined) {
    liveIdList = liveIdsEnv.split(",").map((s) => s.trim()).filter((s) => s && s !== "none");
  } else {
    liveIdList = [...DEFAULT_LIVE_IDS];
  }
  let liveIdsCapped = false;
  if (!liveIdsCapExempt && maxLive > 0 && liveIdList.length > maxLive) {
    liveIdList = liveIdList.slice(0, maxLive);
    liveIdsCapped = true;
  }
  const liveIds = new Set(liveIdList);

  const creds = offline ? null : getDemoCredentials();
  const auth = offline
    ? { attempted: false, ok: false, reason: "offline/fixtures mode" }
    : await tryDemoSignIn(creds, { timeoutMs: cfg.timeoutMs });
  const token = auth.ok ? auth.idToken : null;

  const collectionErrors = [];
  const liveGeneration = { attempted: 0, succeeded: 0, errors: [] };

  // ---- 1. Collect plans ----
  const collected = [];
  for (const bench of selectedBenchmarks) {
    let plan = null;
    let source = "skipped";
    let sourceDetail = null;
    let generationFault = null;

    const wantsLive = !offline && token && liveIds.has(bench.id);
    if (wantsLive) {
      liveGeneration.attempted += 1;
      const timeoutMs = Number(process.env.EVENTOLOGY_BENCHMARK_TIMEOUT_MS || 30000);
      const res = await httpRequest(`${cfg.apiUrl}/api/design/generate`, {
        method: "POST",
        headers: { ...authHeaders(token), "content-type": "application/json" },
        body: bench.request,
        timeoutMs,
      });
      if (res.status === 201 && res.json?.design) {
        plan = res.json.design;
        source = "api";
        sourceDetail = { apiUrl: cfg.apiUrl, generatedAt, httpStatus: res.status };
        liveGeneration.succeeded += 1;
      } else {
        const reason = res.networkError
          ? `network error: ${res.networkError}`
          : `HTTP ${res.status}${res.json?.code ? ` ${res.json.code}` : ""}${res.json?.error ? ` — ${redactSecrets(res.json.error).slice(0, 160)}` : ""}`;
        liveGeneration.errors.push({ benchmarkId: bench.id, reason });
        collectionErrors.push(`Live plan generation failed for ${bench.id}: ${reason}`);
        generationFault = {
          code: "API_GENERATION_FAILED",
          severity: "error",
          category: "requirements",
          message: `${bench.id}: POST /api/design/generate failed (${reason}).`,
          action: "Fix the design generation endpoint or request validation, then re-run the benchmark.",
          files: [
            "eventology_backend/src/api/design_routes.ts",
            "eventology_backend/src/services/design/design_service.ts",
            "eventology_backend/src/services/design/design_planner.ts",
          ],
        };
      }
    }

    if (!plan) {
      const fixture = loadFixturePlan(bench.id);
      if (fixture?.plan) {
        plan = fixture.plan;
        source = "fixture";
        const meta = fixture.meta || {};
        sourceDetail = {
          fixtureFile: fixture.file,
          fixtureSource: meta.source || "fixture",
          capturedAt: meta.capturedAt || null,
          note: meta.note || "",
          ...(generationFault ? { fallbackAfterLiveError: true } : {}),
        };
      } else if (fixture?.error) {
        collectionErrors.push(`${bench.id}: ${fixture.error}`);
      }
    }

    collected.push({ bench, plan, source, sourceDetail, generationFault });
  }

  // ---- 2. Planning-fee tier/3D gating lookup ----
  const feeLookup = {};
  if (offline) {
    for (const bench of selectedBenchmarks) {
      const ev = bench.expected?.tier?.eventValue;
      if (ev !== undefined) feeLookup[String(ev)] = { requestStatus: "skipped", error: "offline mode" };
    }
  } else {
    const eventValues = [...new Set(selectedBenchmarks.map((b) => b.expected?.tier?.eventValue).filter((v) => v !== undefined))];
    let networkDown = null;
    for (const ev of eventValues) {
      if (networkDown) {
        feeLookup[String(ev)] = { requestStatus: "unavailable", status: 0, error: networkDown, body: null };
        continue;
      }
      const res = await httpRequest(`${cfg.apiUrl}/api/payments/planning-fee?eventValue=${encodeURIComponent(ev)}`, {
        timeoutMs: cfg.timeoutMs,
      });
      if (res.networkError) {
        networkDown = res.networkError;
        feeLookup[String(ev)] = { requestStatus: "unavailable", status: 0, error: res.networkError, body: null };
      } else if (res.status !== 200 || !res.json) {
        feeLookup[String(ev)] = { requestStatus: "http_error", status: res.status, error: `HTTP ${res.status}`, body: res.json };
      } else {
        feeLookup[String(ev)] = { requestStatus: "ok", status: res.status, body: res.json };
      }
    }
  }

  // ---- 3. Score ----
  const results = [];
  for (const item of collected) {
    const { bench, plan, source, sourceDetail, generationFault } = item;
    if (!plan) {
      results.push({
        benchmarkId: bench.id,
        benchmarkName: bench.name || bench.id,
        skipped: true,
        source: "skipped",
        reason: generationFault ? "Live generation failed and no fixture available" : "No live plan and no fixture available",
      });
      continue;
    }
    const ev = bench.expected?.tier?.eventValue;
    const feeResult = ev !== undefined ? feeLookup[String(ev)] : null;
    const result = scorePlan(plan, bench, { feeResult, source, sourceDetail, now: generatedAt });
    if (generationFault) {
      result.faults.unshift({ ...generationFault, benchmarkId: bench.id });
      result.errorCount += 1;
      result.passed = false;
    }
    results.push(result);
  }

  const evaluated = results.filter((r) => !r.skipped);
  const skipped = results.filter((r) => r.skipped);
  const summary = summarizeResults(evaluated);
  const topFaults = aggregateFaults(evaluated, { limit: 15 });

  const feeStatuses = Object.values(feeLookup);
  let feeLookupSummary = "not queried";
  if (feeStatuses.length) {
    const ok = feeStatuses.filter((f) => f.requestStatus === "ok").length;
    const httpErr = feeStatuses.filter((f) => f.requestStatus === "http_error");
    const unavailable = feeStatuses.filter((f) => f.requestStatus === "unavailable").length;
    const skippedFees = feeStatuses.filter((f) => f.requestStatus === "skipped").length;
    const parts = [`${ok} ok`, `${httpErr.length} HTTP errors`, `${unavailable} unreachable`, `${skippedFees} skipped (offline)`];
    if (httpErr.length) {
      const statuses = [...new Set(httpErr.map((f) => f.status))].join(", ");
      parts.push(`failure HTTP ${statuses}`);
    }
    feeLookupSummary = parts.join(", ");
  }

  const mode = offline
    ? "fixtures-only (offline flag/env)"
    : !auth.ok
      ? `fixtures-only (no demo sign-in: ${auth.reason || "credentials missing"})`
      : `live API for [${[...liveIds].filter((id) => selectedBenchmarks.some((b) => b.id === id)).join(", ") || "none"}] + saved fixtures for other briefs`;

  const report = {
    generatedAt,
    apiUrl: cfg.apiUrl,
    mode,
    offline,
    auth: { attempted: auth.attempted, ok: Boolean(auth.ok), reason: auth.ok ? null : auth.reason || null },
    liveIds: [...liveIds],
    maxLiveIds: liveIdsCapExempt ? null : maxLive,
    liveIdsCapped,
    liveGeneration,
    feeLookupSummary,
    feeLookup,
    schemaIssues,
    collectionErrors,
    summary,
    topFaults,
    results,
    skipped,
    benchmarks: selectedBenchmarks.map((b) => ({ id: b.id, name: b.name, preset: b.preset, reportSection: b.reportSection })),
  };

  const jsonPath = path.join(REPORTS_DIR, "benchmark.json");
  const mdPath = path.join(REPORTS_DIR, "LATEST_BENCHMARK.md");
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2));
  fs.writeFileSync(mdPath, renderMarkdown(report));

  console.log(`Benchmark complete: ${summary.benchmarkCount} evaluated, ${summary.passedCount} passed, ${summary.failedCount} failed, average ${summary.averageScore}/100`);
  console.log(`Mode: ${mode}`);
  console.log(`Reports: ${path.relative(process.cwd(), mdPath)} , ${path.relative(process.cwd(), jsonPath)}`);
  if (topFaults.length) {
    console.log("Top faults:");
    for (const f of topFaults.slice(0, 6)) console.log(` ${f.rank}. [${f.severity}] ${f.code} ×${f.count} — ${f.recommendation}`);
  }

  if (schemaIssues.length > 0) process.exit(2);
  if (summary.benchmarkCount === 0) process.exit(2);
  process.exit(summary.failedCount > 0 || collectionErrors.length > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("Benchmark runner crashed:", redactSecrets(err?.stack || err?.message || String(err)));
  process.exit(2);
});
