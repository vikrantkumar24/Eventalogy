#!/usr/bin/env node
/**
 * Eventalogy existing-plans audit runner.
 *
 * Reads saved plans from Firestore collection `event_designs` (database
 * `user-data`, read-only) or from offline fixtures, audits each plan with the
 * pure rules in lib/plan-audit.mjs, and writes:
 *   automation/reports/plan-audit.json
 *   automation/reports/LATEST_PLAN_AUDIT.md
 *
 * CLI:
 *   node automation/run-plan-audit.mjs [--limit=100] [--fixtures] [--json-only]
 *        [--skip-expected-fail] [--only=id1,id2]
 *
 * Exit codes:
 *   0 = no failing plan audited (or run skipped because Firestore/credentials
 *       are unavailable — the report records mode=skipped + reason)
 *   1 = at least one plan has status "fail" (error-severity findings)
 *   2 = harness crash / bad arguments
 *
 * Secrets are only read from env or the backend .env file; they are never
 * printed or written to reports. Reports contain design/owner IDs only — no
 * names, e-mails, phones or preview-share tokens.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  AUTOMATION_DIR,
  PLANS_FIXTURES_DIR,
  REPORTS_DIR,
  ensureDir,
  redactSecrets,
} from "./lib/config.mjs";
import {
  DEFAULT_LIMIT,
  HIGHLIGHT_DESIGN_IDS,
  auditPlans,
  redactPii,
} from "./lib/plan-audit.mjs";

const DEFAULT_BACKEND_ENV = "D:\\Projects\\Eventology\\eventology_backend\\.env";
const DEFAULT_FIRESTORE_DB = "user-data";
const DEFAULT_COLLECTION = "event_designs";

function parseEnvText(text) {
  const out = {};
  for (const line of String(text || "").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const m = trimmed.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    out[m[1]] = v;
  }
  return out;
}

/**
 * Resolve credentials for the read-only Firestore reader.
 * Reads EVENTOLOGY_BACKEND_ENV_FILE or default D:\Projects\Eventology\eventology_backend\.env,
 * plus the worktree backend .env / automation .env as fallbacks. Never logs values.
 */
export function loadAuditEnv() {
  const candidates = [];
  if (process.env.EVENTOLOGY_BACKEND_ENV_FILE) candidates.push(process.env.EVENTOLOGY_BACKEND_ENV_FILE);
  candidates.push(path.join(AUTOMATION_DIR, "..", "eventology_backend", ".env"));
  candidates.push(DEFAULT_BACKEND_ENV);
  candidates.push(path.join(AUTOMATION_DIR, ".env"));
  const loadedFiles = [];
  for (const file of candidates) {
    try {
      if (!file || !fs.existsSync(file)) continue;
      const parsed = parseEnvText(fs.readFileSync(file, "utf8"));
      for (const [k, v] of Object.entries(parsed)) {
        if (process.env[k] === undefined || process.env[k] === "") process.env[k] = v;
      }
      loadedFiles.push(file);
    } catch {
      // ignore unreadable env files
    }
  }
  return { loadedFiles };
}

function resolveCredentialPath(rawPath) {
  if (!rawPath) return null;
  const candidates = [rawPath];
  if (!path.isAbsolute(rawPath)) {
    candidates.push(path.resolve(AUTOMATION_DIR, "..", rawPath));
    candidates.push(path.resolve(AUTOMATION_DIR, "..", "eventology_backend", rawPath));
  }
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return c;
    } catch {
      // ignore
    }
  }
  return null;
}

/** Keep only plan fields we audit — drops previewShare tokens and contact fields. */
export function sanitizePlanRecord(docId, data) {
  const d = data && typeof data === "object" ? data : {};
  const roomIn = d.room && typeof d.room === "object" ? d.room : {};
  const room = {
    lengthM: roomIn.lengthM,
    widthM: roomIn.widthM,
    ceilingHeightM: roomIn.ceilingHeightM ?? null,
    openSky: roomIn.openSky === true,
    areaM2: roomIn.areaM2,
    source: roomIn.source,
    shape: roomIn.shape,
    notch: roomIn.notch,
    spaces: Array.isArray(roomIn.spaces)
      ? roomIn.spaces.map((s) => ({
          id: s?.id,
          label: s?.label,
          kind: s?.kind,
          points: Array.isArray(s?.points) ? s.points.map((pt) => ({ x: pt?.x, y: pt?.y })) : undefined,
          ceilingHeightM: s?.ceilingHeightM,
        }))
      : undefined,
  };
  const objects = Array.isArray(d.objects)
    ? d.objects.map((o) => ({
        id: o?.id,
        type: o?.type,
        label: o?.label,
        layer: o?.layer,
        shape: o?.shape,
        x: o?.x,
        y: o?.y,
        width: o?.width,
        depth: o?.depth,
        rotation: o?.rotation,
        heightM: o?.heightM,
        locked: o?.locked,
        equipmentId: o?.equipmentId,
        source: o?.source,
        metadata: o?.metadata && typeof o.metadata === "object" ? o.metadata : undefined,
      }))
    : [];
  return {
    designId: docId || d.designId || null,
    ownerId: d.ownerId || null,
    schemaVersion: d.schemaVersion,
    eventTitle: d.eventTitle,
    eventType: d.eventType,
    eventTypeLabel: d.eventTypeLabel,
    layoutMode: d.layoutMode,
    guestCount: d.guestCount,
    seatedCapacity: d.seatedCapacity,
    room,
    units: d.units,
    origin: d.origin,
    objects,
    exits: Array.isArray(d.exits) ? d.exits : [],
    aisles: Array.isArray(d.aisles) ? d.aisles : [],
    validation: d.validation,
    bom: Array.isArray(d.bom) ? d.bom : [],
    assumptions: Array.isArray(d.assumptions) ? d.assumptions : [],
    warnings: Array.isArray(d.warnings) ? d.warnings : [],
    version: d.version,
    revision: d.revision,
    requiresReview: d.requiresReview,
    generatedBy: d.generatedBy,
    eventValue: d.eventValue,
    budget: typeof d.budget === "number" || typeof d.budget === "string" ? d.budget : undefined,
    eventBudget: d.eventBudget,
    budgetInr: d.budgetInr,
    budgetPaise: d.budgetPaise,
    tier: d.tier,
    planningTier: d.planningTier,
    threeDMode: d.threeDMode,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  };
}

/**
 * Read recent saved plans from Firestore (read-only). Never throws: failures
 * are returned as { skipped: true, reason }.
 */
export async function loadFirestorePlans(options = {}) {
  const limit = Math.max(1, Math.min(500, Math.floor(Number(options.limit) || DEFAULT_LIMIT)));
  const envInfo = options.skipEnvLoad ? { loadedFiles: [] } : loadAuditEnv();
  const appMod = await import("firebase-admin/app").catch(() => null);
  const fsMod = await import("firebase-admin/firestore").catch(() => null);
  if (!appMod || !fsMod) {
    return {
      skipped: true,
      reason: "firebase-admin is not installed in automation/ (run `npm install` inside automation/).",
      plans: [],
      limit,
    };
  }
  let credential;
  let projectId = process.env.GCLOUD_PROJECT || process.env.FIREBASE_PROJECT_ID || "eventalogy-p1";
  try {
    if (process.env.FIREBASE_SERVICE_ACCOUNT) {
      const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
      credential = appMod.cert(sa);
      if (sa.project_id) projectId = sa.project_id;
    } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      const credPath = resolveCredentialPath(process.env.GOOGLE_APPLICATION_CREDENTIALS);
      if (!credPath) {
        return {
          skipped: true,
          reason: "GOOGLE_APPLICATION_CREDENTIALS file was not found; cannot read saved plans from Firestore.",
          plans: [],
          limit,
        };
      }
      const sa = JSON.parse(fs.readFileSync(credPath, "utf8"));
      credential = appMod.cert(sa);
      if (sa.project_id) projectId = sa.project_id;
    } else {
      return {
        skipped: true,
        reason: "Firestore credentials not configured (set GOOGLE_APPLICATION_CREDENTIALS or EVENTOLOGY_BACKEND_ENV_FILE).",
        plans: [],
        limit,
      };
    }
  } catch (err) {
    return {
      skipped: true,
      reason: `Firestore credentials could not be loaded: ${redactSecrets(err?.message || String(err)).slice(0, 200)}`,
      plans: [],
      limit,
    };
  }

  const timeoutMsRaw = Number(process.env.EVENTOLOGY_PLAN_AUDIT_TIMEOUT_MS || 45000);
  const timeoutMs = Number.isFinite(timeoutMsRaw) && timeoutMsRaw > 0 ? timeoutMsRaw : 45000;
  let app = null;
  try {
    app = appMod.getApps().length ? appMod.getApps()[0] : appMod.initializeApp({ credential, projectId });
    const db = fsMod.getFirestore(app, process.env.EVENTOLOGY_FIRESTORE_DB || DEFAULT_FIRESTORE_DB);
    const collection = process.env.EVENTOLOGY_DESIGNS_COLLECTION || DEFAULT_COLLECTION;
    const queryPromise = (async () => {
      let snap;
      try {
        snap = await db.collection(collection).orderBy("updatedAt", "desc").limit(limit).get();
      } catch {
        snap = await db.collection(collection).limit(limit).get();
      }
      const map = new Map();
      for (const doc of snap.docs) map.set(doc.id, doc.data());
      // Always include the known 5,000-guest wedding plans when they exist.
      for (const id of HIGHLIGHT_DESIGN_IDS) {
        if (map.has(id)) continue;
        try {
          const d = await db.collection(collection).doc(id).get();
          if (d.exists) map.set(d.id, d.data());
        } catch {
          // missing doc or permission issue — ignore, report only covers readable docs
        }
      }
      return map;
    })();
    const timeoutPromise = new Promise((_, reject) => {
      const t = setTimeout(() => reject(new Error(`Firestore read timed out after ${Math.round(timeoutMs / 1000)}s`)), timeoutMs);
      if (typeof t.unref === "function") t.unref();
    });
    const map = await Promise.race([queryPromise, timeoutPromise]);
    const plans = [...map.entries()].map(([id, data]) => ({
      plan: sanitizePlanRecord(id, data),
      source: "firestore",
    }));
    // Sort newest first locally too (guarantees target plans stay recent-first).
    plans.sort((a, b) => String(b.plan.updatedAt || "").localeCompare(String(a.plan.updatedAt || "")));
    return {
      skipped: false,
      reason: null,
      plans,
      limit,
      collection,
      database: process.env.EVENTOLOGY_FIRESTORE_DB || DEFAULT_FIRESTORE_DB,
      projectId,
      envFiles: envInfo.loadedFiles.map((f) => path.basename(f)),
      totalFetched: plans.length,
    };
  } catch (err) {
    return {
      skipped: true,
      reason: `Firestore unavailable: ${redactSecrets(err?.message || String(err)).slice(0, 240)}`,
      plans: [],
      limit,
    };
  } finally {
    try {
      if (app && typeof app.delete === "function") await app.delete();
    } catch {
      // ignore cleanup errors
    }
  }
}

/** Load offline fixture plans from automation/fixtures/plans/*.json. */
export function loadFixturePlans(options = {}) {
  const dir = options.dir || PLANS_FIXTURES_DIR;
  const skipExpectedFail = Boolean(options.skipExpectedFail);
  const only = Array.isArray(options.only) && options.only.length ? new Set(options.only) : null;
  const entries = [];
  let files = [];
  try {
    files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  } catch (err) {
    return { entries, files: [], error: `Fixtures directory unreadable: ${err.message}` };
  }
  for (const file of files) {
    const base = file.replace(/\.json$/i, "");
    let raw;
    try {
      raw = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
    } catch (err) {
      entries.push({ error: `Could not parse fixture ${file}: ${redactSecrets(err.message)}` });
      continue;
    }
    const fixture = raw?.fixture && typeof raw.fixture === "object" ? raw.fixture : {};
    const planRaw = raw?.plan && typeof raw.plan === "object" ? raw.plan : raw;
    const designId = String(fixture.designId || planRaw.designId || base);
    const fixtureId = String(fixture.id || base);
    if (only && !only.has(designId) && !only.has(fixtureId) && !only.has(base)) continue;
    const expectedFail =
      fixture.expectedAuditStatus === "fail" || /-fail$/i.test(base) || /-fail$/i.test(fixtureId);
    if (skipExpectedFail && expectedFail) continue;
    const plan = {
      ...planRaw,
      designId,
      ownerId: planRaw.ownerId ?? fixture.ownerId ?? null,
      eventTitle: planRaw.eventTitle || fixture.title || base,
      highlighted: Boolean(planRaw.highlighted || fixture.highlight || HIGHLIGHT_DESIGN_IDS.includes(designId)),
    };
    entries.push({
      plan,
      source: fixture.source || "fixture",
      fixture: {
        id: fixtureId,
        file: `automation/fixtures/plans/${file}`,
        benchmarkId: fixture.benchmarkId || null,
        expectedAuditStatus: fixture.expectedAuditStatus || (expectedFail ? "fail" : null),
        purpose: fixture.purpose || fixture.note || null,
      },
      fileName: file,
    });
  }
  return { entries, files };
}

function mdEscape(text) {
  return String(text ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function fmtNum(n, digits = 1) {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return "—";
  return String(Math.round(Number(n) * 10 ** digits) / 10 ** digits);
}

/** Render LATEST_PLAN_AUDIT.md from an audit report. */
export function renderPlanAuditMarkdown(report) {
  const lines = [];
  lines.push("# Existing Plans Audit — Latest Run");
  lines.push("");
  lines.push(`Generated: ${report.generatedAt}`);
  lines.push(`Mode: ${report.mode} · Source: ${report.source}${report.limit ? ` · Limit: ${report.limit}` : ""}`);
  if (report.database) lines.push(`Firestore: project ${report.projectId || "n/a"}, database ${report.database}, collection ${report.collection || "event_designs"} (read-only)`);
  lines.push("");
  if (report.skipped) {
    lines.push("## Skipped");
    lines.push("");
    lines.push(`- Saved-plan audit skipped: ${mdEscape(report.skipReason || "unavailable")}`);
    lines.push("- No plans were modified and no audit failures were counted.");
    lines.push("");
    return lines.join("\n");
  }
  const s = report.summary;
  lines.push("## Summary");
  lines.push("");
  lines.push(`- Plans audited: **${s.total}** — pass **${s.pass}**, warning **${s.warning}**, fail **${s.fail}**`);
  lines.push(`- Average score: **${s.averageScore ?? "n/a"} / 100**`);
  lines.push(`- Findings: ${s.findingsBySeverity.error} error(s), ${s.findingsBySeverity.warning} warning(s) across ${s.faultGroups} error code group(s)`);
  lines.push(`- Highlighted 5,000-guest wedding plans in this run: **${report.highlightedPlans.length}**`);
  lines.push(`- Read-only audit: nothing was written to Firestore. Owner IDs only — no names, e-mails, phones or tokens.`);
  lines.push("");

  lines.push("## Highlighted 5,000-guest wedding plans");
  lines.push("");
  if (!report.highlightedPlans.length) {
    lines.push("- None of the highlighted 5,000-guest wedding plans were present in this run.");
    lines.push("");
  } else {
    for (const h of report.highlightedPlans) {
      const full = report.plans.find((p) => p.designId === h.designId);
      lines.push(`### ${mdEscape(h.title)} — ${h.status.toUpperCase()} (${h.score}/100)`);
      lines.push("");
      lines.push(`- Design ID: \`${h.designId}\`${h.ownerId ? ` · owner ID \`${h.ownerId}\`` : ""}`);
      if (full) {
        lines.push(`- Event: ${full.eventType}, ${full.guestCount} guests, layout ${full.layoutMode}, room ${fmtNum(full.areaM2, 0)} m² (${fmtNum(full.dims.widthM, 1)}×${fmtNum(full.dims.lengthM, 1)} m${full.dims.openSky ? ", open sky" : ""}), ${full.objectCount} objects`);
        lines.push(`- Egress: ${full.metrics.exits.count} exits, total ${fmtNum(full.metrics.exits.totalWidthM)} m vs required ${fmtNum(full.metrics.exits.requiredWidthM)} m (${full.metrics.exits.requiredExitCount} exits min); leave-one-out ${fmtNum(full.metrics.exits.leaveOneOutWidthM)} m vs ${fmtNum(full.metrics.exits.leaveOneOutRequiredM)} m`);
        lines.push(`- Stage: ${fmtNum(full.metrics.stage.widthM)}×${fmtNum(full.metrics.stage.depthM)} m = ${fmtNum(full.metrics.stage.areaM2)} m² (target ≥${fmtNum(full.metrics.stage.expectedMinAreaM2, 0)} m², recommended ${fmtNum(full.metrics.stage.expectedRecommendedAreaM2, 0)} m²)`);
        lines.push(`- Dance floor: ${fmtNum(full.metrics.danceFloor.areaM2)} m² (target ≥${fmtNum(full.metrics.danceFloor.expectedMinAreaM2, 0)} m², recommended ${fmtNum(full.metrics.danceFloor.expectedRecommendedAreaM2, 0)} m²)`);
        lines.push(`- Services: ${full.metrics.services.foodCounters}/${full.metrics.services.expectedFoodCounters} food counters, ${full.metrics.services.bars}/${full.metrics.services.expectedBars} bars, ${full.metrics.services.toilets}/${full.metrics.services.expectedToilets} toilets, ${full.metrics.services.generators} generators, ${full.metrics.services.crossAisles}/${full.metrics.services.expectedCrossAisles} cross aisles`);
        if (full.budget) lines.push(`- Budget: event value ₹${Number(full.budget.eventValue).toLocaleString("en-IN")} (₹${Number(full.budget.perGuest || 0).toLocaleString("en-IN")}/guest), tier ${full.budget.tier}, 3D mode ${full.budget.threeDMode}, budget status ${full.budget.status}`);
        lines.push(`- 3D readiness: ${full.threeD.ready ? "ready" : "not ready"} (score ${full.threeD.score}/100, missing heights ${full.threeD.missingHeightCount}, unsupported types ${full.threeD.unsupportedTypeCount}, performance risk ${full.threeD.performanceRisk ? "yes" : "no"})`);
      }
      if (full) {
        const errs = full.findings.filter((f) => f.severity === "error");
        const warns = full.findings.filter((f) => f.severity === "warning");
        lines.push("");
        lines.push("**Errors**");
        lines.push("");
        if (!errs.length) lines.push("- None");
        for (const f of errs) lines.push(`- \`${f.code}\` — **${mdEscape(f.title)}**: ${mdEscape(f.message)}`);
        lines.push("");
        lines.push("**Warnings**");
        lines.push("");
        if (!warns.length) lines.push("- None");
        for (const f of warns) lines.push(`- \`${f.code}\` — ${mdEscape(f.title)}: ${mdEscape(f.message)}`);
        lines.push("");
        lines.push("**Actionable improvements**");
        lines.push("");
        for (const sg of full.suggestions) {
          lines.push(`- **${mdEscape(sg.title)}** (${sg.type}): ${mdEscape(sg.message)}${sg.action ? ` → ${mdEscape(sg.action)}` : ""}`);
        }
      }
      lines.push("");
    }
  }

  lines.push("## Findings grouped by severity");
  lines.push("");
  lines.push(`### Errors (${report.faults.length} code group${report.faults.length === 1 ? "" : "s"})`);
  lines.push("");
  if (!report.faults.length) lines.push("- None");
  else {
    lines.push("| Code | Plans | Affected design IDs | Example | Recommended fix |");
    lines.push("|---|---:|---|---|---|");
    for (const f of report.faults.slice(0, 25)) {
      lines.push(`| \`${f.code}\` | ${f.count} | ${mdEscape(f.plans.slice(0, 6).join(", "))}${f.plans.length > 6 ? " …" : ""} | ${mdEscape((f.sampleMessages[0] || "").slice(0, 220))} | ${mdEscape(f.recommendation.slice(0, 180))} |`);
    }
  }
  lines.push("");
  lines.push(`### Warnings (${report.warningGroups.length} code group${report.warningGroups.length === 1 ? "" : "s"})`);
  lines.push("");
  if (!report.warningGroups.length) lines.push("- None");
  else {
    lines.push("| Code | Plans | Example |");
    lines.push("|---|---:|---|");
    for (const f of report.warningGroups.slice(0, 20)) {
      lines.push(`| \`${f.code}\` | ${f.count} | ${mdEscape((f.sampleMessages[0] || "").slice(0, 200))} |`);
    }
  }
  lines.push("");

  lines.push("## 3D readiness (separate report)");
  lines.push("");
  const td = report.threeD;
  lines.push(`- Plans with 3D issues: **${td.plansWithIssues}** of ${s.total}; average 3D readiness score **${td.averageScore}/100**`);
  lines.push(`- Missing object heights: ${td.missingHeightObjects}; unsupported types: ${td.unsupportedTypeObjects}; invalid geometry: ${td.invalidGeometryObjects}; performance-risk plans (>500 objects): ${td.performanceRiskPlans}; max objects in a plan: ${td.maxObjectCount}`);
  const tdPlans = report.plans.filter((p) => p.threeD.findings.length > 0);
  if (tdPlans.length) {
    lines.push("");
    lines.push("| Design ID | Title | Objects | Missing heights | Unsupported types | Perf risk | 3D score | 3D issues |");
    lines.push("|---|---|---:|---:|---:|---|---:|---|");
    for (const p of tdPlans.slice(0, 30)) {
      lines.push(`| \`${p.designId}\` | ${mdEscape(p.title)} | ${p.threeD.objectCount} | ${p.threeD.missingHeightCount} | ${p.threeD.unsupportedTypeCount} | ${p.threeD.performanceRisk ? "yes" : "no"} | ${p.threeD.score} | ${mdEscape(p.threeD.findings.map((f) => f.code).join(", "))} |`);
    }
  }
  lines.push("");

  lines.push("## All plans");
  lines.push("");
  lines.push("| Design ID | Title | Event | Guests | Layout | Room m² (W×L) | Objects | Status | Score | E | W | 3D |");
  lines.push("|---|---|---|---:|---|---|---:|---|---:|---:|---:|---:|");
  for (const p of report.plans) {
    const e = p.findings.filter((f) => f.severity === "error").length;
    const w = p.findings.filter((f) => f.severity === "warning").length;
    lines.push(`| ${p.highlighted ? "**" : ""}${mdEscape(p.designId)}${p.highlighted ? "**" : ""} | ${mdEscape(p.title)} | ${p.eventType} | ${p.guestCount} | ${p.layoutMode} | ${fmtNum(p.areaM2, 0)} (${fmtNum(p.dims.widthM, 0)}×${fmtNum(p.dims.lengthM, 0)}) | ${p.objectCount} | ${p.status.toUpperCase()} | ${p.score} | ${e} | ${w} | ${p.threeD.score} |`);
  }
  lines.push("");

  lines.push("## Per-plan detail (fail / warning plans)");
  lines.push("");
  const detailed = report.plans.filter((p) => p.status !== "pass");
  if (!detailed.length) lines.push("- No failing or warning plans in this run.");
  for (const p of detailed) {
    lines.push(`### ${mdEscape(p.title)} — ${p.status.toUpperCase()} ${p.score}/100 — \`${p.designId}\``);
    lines.push("");
    lines.push(`- ${p.eventType}, ${p.guestCount} guests, ${p.layoutMode}; room ${fmtNum(p.areaM2, 0)} m² (${fmtNum(p.dims.widthM, 1)}×${fmtNum(p.dims.lengthM, 1)} m${p.dims.openSky ? ", open sky" : ""}); ${p.objectCount} objects; owner \`${p.ownerId || "n/a"}\``);
    if (p.budget) lines.push(`- Budget: ₹${Number(p.budget.eventValue).toLocaleString("en-IN")} (₹${Number(p.budget.perGuest || 0).toLocaleString("en-IN")}/guest), status ${p.budget.status}, tier ${p.budget.tier}, 3D mode ${p.budget.threeDMode}`);
    lines.push(`- Findings: ${p.findings.map((f) => `[${f.severity}] ${f.code}`).join(", ")}`);
    for (const f of p.findings.slice(0, 12)) lines.push(`   - [${f.severity}] \`${f.code}\` ${mdEscape(f.title)}: ${mdEscape(f.message)}`);
    lines.push(`- Top suggestions: ${p.suggestions.slice(0, 5).map((sg) => `**${mdEscape(sg.title)}** (${mdEscape(sg.message)})`).join(" · ") || "none"}`);
    lines.push("");
  }

  lines.push("## Method & limits");
  lines.push("");
  lines.push("- Reads saved plans from Firestore `event_designs` (named database `user-data`) read-only; offline fixtures mode reads `automation/fixtures/plans/*.json`.");
  lines.push("- Rules: area-per-guest by layout, seated/standing capacity, IBC 2021 egress (5.08 mm clear width per person; exit-count thresholds; leave-one-out 50%), stage/dance-floor scale, food/bar/toilet ratios, event-type essentials, interior cross aisles, planner validation/BOM/geometry consistency, 3D readiness (heights/types/count), budget/tier mismatch.");
  lines.push("- These are preliminary planning checks, not legal, fire, structural or electrical certification. Verify exits, occupancy and structures with local authorities and licensed professionals.");
  lines.push("- Exit code 1 means at least one saved plan has error-severity findings; 0 means pass/warning only or a skipped run (Firestore/credentials unavailable).");
  lines.push("");
  return lines.join("\n");
}

export function parsePlanAuditArgs(argv = process.argv.slice(2)) {
  const args = {
    fixtures: process.env.EVENTOLOGY_PLAN_AUDIT_FIXTURES === "1",
    fixturesDir: null,
    jsonOnly: process.env.EVENTOLOGY_PLAN_AUDIT_JSON_ONLY === "1",
    skipExpectedFail: process.env.EVENTOLOGY_PLAN_AUDIT_SKIP_EXPECTED_FAIL === "1",
    limit: Number(process.env.EVENTOLOGY_PLAN_AUDIT_LIMIT) > 0 ? Math.floor(Number(process.env.EVENTOLOGY_PLAN_AUDIT_LIMIT)) : DEFAULT_LIMIT,
    only: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const raw = argv[i];
    if (raw === "--fixtures") args.fixtures = true;
    else if (raw.startsWith("--fixtures=")) {
      args.fixtures = true;
      args.fixturesDir = raw.slice("--fixtures=".length);
    } else if (raw === "--json-only") args.jsonOnly = true;
    else if (raw === "--skip-expected-fail") args.skipExpectedFail = true;
    else if (raw.startsWith("--limit=")) {
      const n = Number(raw.slice("--limit=".length));
      if (Number.isFinite(n) && n > 0) args.limit = Math.floor(n);
    } else if (raw === "--limit" && argv[i + 1]) {
      const n = Number(argv[++i]);
      if (Number.isFinite(n) && n > 0) args.limit = Math.floor(n);
    } else if (raw.startsWith("--only=")) {
      args.only = raw.slice("--only=".length).split(",").map((s) => s.trim()).filter(Boolean);
    }
  }
  return args;
}

/** Run the audit (no report writing). Exported for tests/orchestrator reuse. */
export async function buildPlanAuditReport(options = {}) {
  const args = { ...parsePlanAuditArgs([]), ...options };
  if (args.fixtures) {
    const loaded = loadFixturePlans({
      dir: args.fixturesDir || undefined,
      skipExpectedFail: args.skipExpectedFail,
      only: args.only,
    });
    const parseErrors = loaded.entries.filter((e) => e.error);
    const entries = loaded.entries.filter((e) => !e.error);
    const plans = entries.map((e) => ({
      plan: e.plan,
      source: "fixture",
      fixture: e.fixture,
    }));
    const report = auditPlans(plans, {
      mode: "fixtures",
      source: "fixtures",
      limit: args.limit,
    });
    if (loaded.error) {
      report.skipped = true;
      report.skipReason = loaded.error;
    }
    if (parseErrors.length) {
      report.fixtureParseErrors = parseErrors.map((e) => redactSecrets(e.error));
    }
    return report;
  }
  const loaded = await loadFirestorePlans({ limit: args.limit, skipEnvLoad: options.skipEnvLoad });
  if (loaded.skipped) {
    const report = auditPlans([], {
      mode: "live",
      source: "firestore",
      skipped: true,
      skipReason: loaded.reason,
      limit: loaded.limit,
    });
    report.skipped = true;
    report.skipReason = loaded.reason;
    report.collection = DEFAULT_COLLECTION;
    report.database = DEFAULT_FIRESTORE_DB;
    report.projectId = loaded.projectId || null;
    return report;
  }
  const report = auditPlans(loaded.plans, {
    mode: "live",
    source: "firestore",
    limit: loaded.limit,
    sourceInfo: {
      collection: loaded.collection,
      database: loaded.database,
      projectId: loaded.projectId,
      totalFetched: loaded.totalFetched,
      envFiles: loaded.envFiles,
    },
  });
  report.collection = loaded.collection;
  report.database = loaded.database;
  report.projectId = loaded.projectId;
  return report;
}

/** Write plan-audit.json + LATEST_PLAN_AUDIT.md; returns exit code. */
export async function runPlanAuditCli(argv = process.argv.slice(2), options = {}) {
  const args = parsePlanAuditArgs(argv);
  const report = await buildPlanAuditReport({
    fixtures: args.fixtures,
    fixturesDir: args.fixturesDir,
    skipExpectedFail: args.skipExpectedFail,
    limit: args.limit,
    only: args.only,
    skipEnvLoad: options.skipEnvLoad,
  });
  const reportsDir = options.reportsDir || REPORTS_DIR;
  ensureDir(reportsDir);
  const jsonFile = path.join(reportsDir, "plan-audit.json");
  const mdFile = path.join(reportsDir, "LATEST_PLAN_AUDIT.md");
  fs.writeFileSync(jsonFile, JSON.stringify(report, null, 2));
  fs.writeFileSync(mdFile, renderPlanAuditMarkdown(report));
  if (!options.silent) {
    if (args.jsonOnly) {
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    } else if (report.skipped) {
      console.log(`Plan audit skipped (${report.mode}): ${report.skipReason || "unavailable"}`);
      console.log(`Report: automation/reports/LATEST_PLAN_AUDIT.md`);
    } else {
      const s = report.summary;
      console.log(
        `Plan audit (${report.mode}): ${s.total} plan(s) — pass ${s.pass}, warning ${s.warning}, fail ${s.fail} | avg score ${s.averageScore ?? "n/a"}/100 | errors ${s.findingsBySeverity.error}, warnings ${s.findingsBySeverity.warning}`
      );
      if (report.highlightedPlans.length) {
        console.log("Highlighted 5,000-guest wedding plans:");
        for (const h of report.highlightedPlans) {
          console.log(` - ${h.designId}: ${h.status.toUpperCase()} ${h.score}/100 (${h.keyFindings.slice(0, 6).join(", ") || "no error codes"})`);
        }
      }
      if (report.faults.length) {
        console.log(`Top error groups: ${report.faults.slice(0, 8).map((f) => `${f.code}×${f.count}`).join(", ")}`);
      }
      console.log("Report: automation/reports/LATEST_PLAN_AUDIT.md + automation/reports/plan-audit.json");
    }
  }
  if (report.skipped) return 0;
  return report.summary.fail > 0 ? 1 : 0;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  runPlanAuditCli(process.argv.slice(2))
    .then((code) => process.exit(code))
    .catch((err) => {
      console.error("Plan audit runner crashed:", redactSecrets(err?.stack || err?.message || String(err)));
      process.exit(2);
    });
}
