#!/usr/bin/env node
/**
 * Eventalogy integration QA suite.
 *
 * Tests every live integration surface end-to-end with HTTP + headless Chrome:
 *  - Backend live API contracts, planning-fee tiers, auth gates, demo admin access
 *  - Public website pages, /partner lead-capture-free guard, /work-order login gate,
 *    legacy /studio/3d redirect and 3D export gating, website->API studio proxy
 *  - Studio login gate + optional demo login flow
 *  - Vendor app (app.eventalogy.com) new Partner login + Flutter bundle labels
 *  - Admin console / API gates
 *  - Optional config-gated integrations (DigiLocker, WhatsApp outbox, Resend email):
 *    missing keys are reported as BLOCKED (not failures)
 *
 * Outputs JSON + Markdown under automation/reports/ (gitignored). No secrets are
 * printed or written to reports. Exit 1 only for real code/integration failures.
 */
import fs from "node:fs";
import path from "node:path";
import dns from "node:dns/promises";
import https from "node:https";
import { spawnSync } from "node:child_process";
import { chromium } from "playwright-core";
import {
  AUTOMATION_DIR,
  REPORTS_DIR,
  SCREENSHOTS_DIR,
  ensureDir,
  getConfig,
  getDemoCredentials,
  redactSecrets,
  timestampSlug,
} from "./lib/config.mjs";
import { authHeaders, httpRequest, tryDemoSignIn } from "./lib/http.mjs";
import {
  PLANNING_FEE_TIERS,
  PLANNING_FEE_BOUNDARIES,
  analyzeBundleApiBase,
  buildBreakpoints,
  buildIntegrationFaults,
  bundleFeatureCounts,
  classifyServerFlavor,
  classifyWebsiteBuild,
  evaluateIntegrations,
  isTlsError,
  parseGcloudEnvNames,
  scan3DExportLinks,
  summarizeChecks,
  validateCategoriesResponse,
  validatePackagesResponse,
  validatePartnerPage,
  validatePlanningFeeBody,
  validateSuggestionsResponse,
} from "./lib/integration-qa-helpers.mjs";

const args = new Set(process.argv.slice(2));
const NO_BROWSER = args.has("--no-browser") || process.env.EVENTOLOGY_QA_NO_BROWSER === "1";
const INCLUDE_AI = args.has("--include-ai") || process.env.EVENTOLOGY_INTEGRATION_INCLUDE_AI === "1";
const FORCE_OFFLINE = args.has("--offline") || process.env.EVENTOLOGY_QA_OFFLINE === "1";

const AREA_ORDER = ["api", "website", "studio", "vendor-app", "admin", "integrations", "harness"];

function makeCheck(def) {
  return {
    id: def.id,
    area: def.area,
    name: def.name,
    expected: def.expected || "",
    url: def.url || "",
    owner: def.owner || "",
    tags: def.tags || [],
    status: "skip",
    actual: "",
    detail: "",
    httpStatus: null,
    durationMs: null,
    evidence: {},
  };
}

function setResult(check, status, actual, detail = "", evidence = {}) {
  check.status = status;
  check.actual = actual;
  check.detail = detail;
  check.evidence = { ...(check.evidence || {}), ...evidence };
  return check;
}
const pass = (c, a, d = "", e = {}) => setResult(c, "pass", a, d, e);
const fail = (c, a, d = "", e = {}) => setResult(c, "fail", a, d, e);
const warn = (c, a, d = "", e = {}) => setResult(c, "warn", a, d, e);
const skip = (c, a, d = "", e = {}) => setResult(c, "skip", a, d, e);
const blocked = (c, a, d = "", e = {}) => setResult(c, "blocked", a, d, e);

function extractTitle(html) {
  const m = String(html || "").match(/<title[^>]*>([^<]*)<\/title>/i);
  return m ? m[1].trim().slice(0, 160) : "";
}

function snippet(res, length = 200) {
  return redactSecrets(String(res?.text || "")).replace(/\s+/g, " ").slice(0, length);
}

function shortError(msg) {
  return redactSecrets(String(msg || "")).slice(0, 240);
}

/* -------------------------------------------------------------------------- */
/* Offline detection                                                          */
/* -------------------------------------------------------------------------- */

async function detectOffline(cfg) {
  if (FORCE_OFFLINE) return { offline: true, reason: "forced by --offline / EVENTOLOGY_QA_OFFLINE=1" };
  let reachable = 0;
  const errors = [];
  for (const url of [`${cfg.apiUrl}/health`, cfg.webUrl]) {
    const res = await httpRequest(url, { timeoutMs: Math.min(cfg.timeoutMs, 8000) });
    if (!res.networkError || isTlsError(res.networkError)) reachable += 1;
    else errors.push(res.networkError);
  }
  if (reachable === 0) {
    return { offline: true, reason: `all targets unreachable (${errors[0] || "network error"})` };
  }
  return { offline: false, reason: null };
}

/* -------------------------------------------------------------------------- */
/* Deployment snapshot (old Vercel vs new MilesWeb build)                     */
/* -------------------------------------------------------------------------- */

async function collectDeployment(cfg) {
  const targets = [
    ["web", cfg.webUrl],
    ["studio", cfg.studioUrl],
    ["app", cfg.appUrl],
    ["api", `${cfg.apiUrl}/health`],
  ];
  const domains = {};
  for (const [key, url] of targets) {
    let hostname = "";
    let dnsIps = [];
    let dnsError = null;
    try {
      hostname = new URL(url).hostname;
      dnsIps = await dns.resolve4(hostname);
    } catch (err) {
      dnsError = err?.code || shortError(err?.message || err);
    }
    const res = await httpRequest(url, {
      timeoutMs: cfg.timeoutMs,
      redirect: "manual",
    });
    const headers = res.headers || {};
    domains[key] = {
      url,
      hostname,
      dnsIps,
      dnsError,
      httpStatus: res.status || null,
      networkError: res.networkError || null,
      server: headers.server || null,
      serverFlavor: classifyServerFlavor(headers),
      location: headers.location || null,
      contentType: res.contentType || "",
      title: extractTitle(res.text),
      bodyBytes: Buffer.byteLength(res.text || ""),
    };
  }
  return {
    capturedAt: new Date().toISOString(),
    capturedAtLocal: new Date().toString(),
    domains,
    signals: {},
    websiteBuild: null,
    website: null,
    studio: null,
    app: null,
    api: null,
  };
}

async function refreshDeployment(cfg, deployment) {
  // DNS/deploy cutovers can change hosts while checks run; re-probe at the end
  // so the classification reflects the state at report time (and note changes).
  deployment.initialSnapshot = {};
  for (const [key, domain] of Object.entries(deployment.domains || {})) {
    deployment.initialSnapshot[key] = {
      server: domain.server,
      serverFlavor: domain.serverFlavor,
      httpStatus: domain.httpStatus,
      dnsIps: domain.dnsIps,
      title: domain.title,
    };
  }
  const targets = [
    ["web", cfg.webUrl],
    ["studio", cfg.studioUrl],
    ["app", cfg.appUrl],
    ["api", `${cfg.apiUrl}/health`],
  ];
  let cutoverObserved = false;
  for (const [key, url] of targets) {
    const domain = deployment.domains[key] || { url };
    const res = await httpRequest(url, { timeoutMs: cfg.timeoutMs, redirect: "manual" });
    const headers = res.headers || {};
    const newFlavor = classifyServerFlavor(headers);
    let newIps = domain.dnsIps || [];
    try {
      newIps = await dns.resolve4(new URL(url).hostname);
    } catch {
      // keep previous IPs
    }
    const before = deployment.initialSnapshot[key] || {};
    if (
      (before.serverFlavor && before.serverFlavor !== newFlavor) ||
      (before.httpStatus && res.status && before.httpStatus !== res.status)
    ) {
      cutoverObserved = true;
    }
    deployment.domains[key] = {
      ...domain,
      url,
      server: headers.server || null,
      serverFlavor: newFlavor,
      httpStatus: res.status || null,
      networkError: res.networkError || null,
      location: headers.location || null,
      contentType: res.contentType || "",
      title: extractTitle(res.text),
      bodyBytes: Buffer.byteLength(res.text || ""),
      dnsIps: newIps,
      refreshedAt: new Date().toISOString(),
    };
  }
  deployment.finalProbeAt = new Date().toISOString();
  deployment.cutoverObserved = cutoverObserved;
  if (cutoverObserved) {
    deployment.cutoverNote = "Host/server or HTTP status changed between the start snapshot and the final probe during this run (DNS/deploy cutover in progress).";
  }
  return deployment;
}

/* -------------------------------------------------------------------------- */
/* HTTP check helpers                                                         */
/* -------------------------------------------------------------------------- */

async function req(cfg, url, opts = {}) {
  return httpRequest(url, { timeoutMs: cfg.timeoutMs, ...opts });
}

function handleReqNetworkError(check, res) {
  if (!res.networkError) return false;
  const evidence = { networkError: res.networkError, url: check.url };
  if (isTlsError(res.networkError)) {
    fail(check, "TLS certificate error", res.networkError, evidence);
  } else {
    fail(check, "request failed", res.networkError, evidence);
  }
  return true;
}

async function insecureHttpsGet(url) {
  return new Promise((resolve) => {
    try {
      const request = https.get(url, { rejectUnauthorized: false, timeout: 15000 }, (res) => {
        let data = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          if (data.length < 40000) data += chunk;
        });
        res.on("end", () =>
          resolve({
            status: res.statusCode || null,
            server: res.headers.server || null,
            location: res.headers.location || null,
            title: extractTitle(data),
            bodyBytes: Buffer.byteLength(data),
          })
        );
      });
      request.on("timeout", () => {
        request.destroy();
        resolve({ error: "timeout" });
      });
      request.on("error", (err) => resolve({ error: err?.code || err?.message || "error" }));
    } catch (err) {
      resolve({ error: err?.code || err?.message || "error" });
    }
  });
}

/* -------------------------------------------------------------------------- */
/* Backend API checks                                                         */
/* -------------------------------------------------------------------------- */

async function runBackendChecks(cfg, ctx) {
  const checks = [];
  const api = cfg.apiUrl;

  // 1. Health
  {
    const check = makeCheck({
      id: "api-health",
      area: "api",
      name: "Backend health endpoint",
      expected: "HTTP 200 with status ok",
      url: `${api}/health`,
      owner: "backend/runtime",
      tags: ["contract"],
    });
    const res = await req(cfg, check.url);
    check.httpStatus = res.status || null;
    check.durationMs = res.durationMs;
    if (handleReqNetworkError(check, res)) checks.push(check);
    else if (res.status !== 200) fail(check, `HTTP ${res.status}`, snippet(res));
    else if (res.json && (res.json.status === "ok" || res.json.ok === true || res.json.healthy === true)) {
      pass(check, `HTTP 200 (${res.json.status || "ok"})`, `service=${res.json.service || "n/a"}; uptime=${res.json.uptimeSeconds ?? "n/a"}s`);
    } else {
      fail(check, "HTTP 200 without healthy status field", snippet(res));
    }
    checks.push(check);
  }

  // 2. Planning fee: all 3 tiers (4999/none, 9999/optional, 19999/included)
  for (const tier of PLANNING_FEE_TIERS) {
    const check = makeCheck({
      id: `api-planning-fee-${tier.id}`,
      area: "api",
      name: `Planning fee ${tier.id}: eventValue ${tier.eventValue} → ${tier.fee} / ${tier.mode}`,
      expected: `HTTP 200; planningFee=${tier.fee}; threeDMode=${tier.mode}; tier=${tier.tier}`,
      url: `${api}/api/payments/planning-fee?eventValue=${tier.eventValue}`,
      owner: "backend/payments (planning_fee_service)",
      tags: ["contract"],
    });
    const res = await req(cfg, check.url);
    check.httpStatus = res.status || null;
    check.durationMs = res.durationMs;
    if (handleReqNetworkError(check, res)) {
      checks.push(check);
      continue;
    }
    if (res.status !== 200) {
      fail(check, `HTTP ${res.status}`, snippet(res));
    } else {
      const errors = validatePlanningFeeBody(tier, res.json);
      if (errors.length) fail(check, errors.join("; "), `Body: ${snippet(res)}`);
      else {
        pass(
          check,
          `planningFee=${res.json.planningFee}, threeDMode=${res.json.threeDMode}, tier=${res.json.tier}`,
          `${tier.label}; source=${res.json.source || "n/a"}; currency=${res.json.currency || "n/a"}`
        );
      }
    }
    checks.push(check);
  }

  // 3. Tier boundaries
  {
    const check = makeCheck({
      id: "api-planning-fee-boundaries",
      area: "api",
      name: "Planning fee tier boundaries (₹2,00,000 / ₹5,00,000)",
      expected: "199999→4999/none, 200000→9999/optional, 499999→9999/optional, 500000→19999/included",
      url: `${api}/api/payments/planning-fee?eventValue=200000`,
      owner: "backend/payments (planning_fee_service)",
      tags: ["contract"],
    });
    const results = [];
    const problems = [];
    for (const b of PLANNING_FEE_BOUNDARIES) {
      const url = `${api}/api/payments/planning-fee?eventValue=${b.eventValue}`;
      const res = await req(cfg, url);
      if (res.networkError) {
        problems.push(`${b.eventValue}: ${res.networkError}`);
        results.push({ eventValue: b.eventValue, networkError: res.networkError });
        continue;
      }
      const errors = res.status === 200 ? validatePlanningFeeBody(b, res.json) : [`HTTP ${res.status}`];
      results.push({
        eventValue: b.eventValue,
        status: res.status,
        planningFee: res.json?.planningFee,
        threeDMode: res.json?.threeDMode,
        tier: res.json?.tier,
        errors,
      });
      if (errors.length) problems.push(`${b.eventValue}: ${errors.join(", ")}`);
    }
    check.evidence = { boundaries: results };
    if (problems.length) fail(check, `${problems.length} boundary mismatch(es)`, problems.join(" | "));
    else pass(check, "all 4 boundaries match tiers", "Boundary responses consistent with 2L/5L thresholds.");
    checks.push(check);
  }

  // 4. Public packages include planningFee + threeDMode
  {
    const check = makeCheck({
      id: "api-public-packages",
      area: "api",
      name: "Public packages include planningFee and threeDMode",
      expected: "HTTP 200; every package has numeric planningFee + allowed threeDMode",
      url: `${api}/api/public/packages`,
      owner: "backend/public_routes (packages)",
      tags: ["contract"],
    });
    const res = await req(cfg, check.url);
    check.httpStatus = res.status || null;
    check.durationMs = res.durationMs;
    if (handleReqNetworkError(check, res)) checks.push(check);
    else if (res.status !== 200) {
      fail(check, `HTTP ${res.status}`, snippet(res));
      checks.push(check);
    } else {
      const { errors, packages } = validatePackagesResponse(res.json);
      const sample = packages[0] || {};
      if (errors.length) fail(check, `${errors.length} package contract issue(s)`, errors.join("; "));
      else {
        pass(
          check,
          `${packages.length} packages include planningFee + threeDMode`,
          `Example ${sample.packageId || sample.id}: planningFee=${sample.planningFee}, threeDMode=${sample.threeDMode}, planningTier=${sample.planningTier ?? "n/a"}`
        );
      }
      checks.push(check);
    }
  }

  // 5. Public categories
  {
    const check = makeCheck({
      id: "api-public-categories",
      area: "api",
      name: "Public categories endpoint",
      expected: "HTTP 200; success=true; non-empty categories[] with id + name",
      url: `${api}/api/public/categories`,
      owner: "backend/public_routes (categories)",
      tags: ["contract"],
    });
    const res = await req(cfg, check.url);
    check.httpStatus = res.status || null;
    check.durationMs = res.durationMs;
    if (handleReqNetworkError(check, res)) checks.push(check);
    else if (res.status !== 200) {
      fail(check, `HTTP ${res.status}`, snippet(res));
      checks.push(check);
    } else {
      const { errors, categories } = validateCategoriesResponse(res.json);
      if (errors.length) fail(check, errors.join("; "), snippet(res));
      else {
        pass(
          check,
          `${categories.length} categories`,
          `Sample: ${categories.slice(0, 3).map((c) => `${c.id}=${c.name}`).join("; ")}`
        );
      }
      checks.push(check);
    }
  }

  // 6. Partner suggestions verified-only
  {
    const check = makeCheck({
      id: "api-public-partner-suggestions",
      area: "api",
      name: "Public partner suggestions expose verified approved active items only",
      expected: "HTTP 200; items[] empty or every item verified=true + approved + active; limit respected",
      url: `${api}/api/public/partners/suggestions?type=vendor&limit=5`,
      owner: "backend/public_routes (suggestions)",
      tags: ["contract"],
    });
    const res = await req(cfg, check.url);
    check.httpStatus = res.status || null;
    check.durationMs = res.durationMs;
    if (handleReqNetworkError(check, res)) checks.push(check);
    else if (res.status !== 200) {
      fail(check, `HTTP ${res.status}`, snippet(res));
      checks.push(check);
    } else {
      const { errors, items } = validateSuggestionsResponse(res.json, 5);
      if (errors.length) fail(check, `${errors.length} suggestion guard issue(s)`, errors.join("; "));
      else pass(check, `HTTP 200, ${items.length} verified item(s)`, items.length ? `ids: ${items.map((i) => i.id).join(", ")}` : "Empty list allowed when no verified approved vendors exist.");
      checks.push(check);
    }
  }

  // 7. Invalid preview token → 404
  {
    const check = makeCheck({
      id: "api-preview-invalid-token",
      area: "api",
      name: "Public design preview rejects invalid token with 404",
      expected: "HTTP 404",
      url: `${api}/api/design/shared/qa-invalid-token-000`,
      owner: "backend/design (shared preview)",
      tags: ["contract"],
    });
    const res = await req(cfg, check.url);
    check.httpStatus = res.status || null;
    check.durationMs = res.durationMs;
    if (handleReqNetworkError(check, res)) checks.push(check);
    else if (res.status === 404) pass(check, "HTTP 404", `content-type=${res.contentType || "n/a"}`);
    else fail(check, `HTTP ${res.status}`, snippet(res));
    checks.push(check);
  }

  // 8. Work-order shared token without auth → 401
  {
    const check = makeCheck({
      id: "api-work-order-shared-noauth",
      area: "api",
      name: "Shared work-order token is login-gated (401 without auth)",
      expected: "HTTP 401 without Authorization header",
      url: `${api}/api/work-orders/shared/qa-invalid-token-000`,
      owner: "backend/work-orders (auth middleware)",
      tags: ["contract"],
    });
    const res = await req(cfg, check.url);
    check.httpStatus = res.status || null;
    check.durationMs = res.durationMs;
    if (handleReqNetworkError(check, res)) checks.push(check);
    else if (res.status === 401) pass(check, "HTTP 401", "Anonymous request refused.");
    else fail(check, `HTTP ${res.status}`, snippet(res));
    checks.push(check);
  }

  // 9. Auth gates (401/403 without token)
  const gates = [
    ["api-gate-party-mine", "/api/party/mine", "Party list rejects anonymous requests", "party"],
    ["api-gate-work-orders-mine", "/api/work-orders/mine", "Work orders mine rejects anonymous requests", "work-orders"],
    ["api-gate-work-orders-list", "/api/work-orders", "Work orders list rejects anonymous requests", "work-orders"],
    ["api-gate-partner-me", "/api/partner/me", "Partner profile rejects anonymous requests", "partner"],
    ["api-gate-partner-inventory", "/api/partner/inventory", "Partner inventory rejects anonymous requests", "partner"],
    ["api-gate-partner-digilocker", "/api/partner/digilocker/status", "Partner DigiLocker status rejects anonymous requests", "partner"],
    ["api-gate-partner-leads-mine", "/api/partner-leads/mine", "Partner leads mine rejects anonymous requests", "partner-leads"],
    ["api-gate-admin-partners", "/api/admin/partners", "Admin partners list rejects anonymous requests", "admin"],
    ["api-gate-admin-partner-leads", "/api/admin/partner-leads", "Admin partner leads list rejects anonymous requests", "admin"],
    ["api-gate-admin-outbox", "/api/admin/notifications/outbox", "Admin notifications outbox rejects anonymous requests", "admin"],
    ["api-gate-design-list", "/api/design", "Design list rejects anonymous requests", "design"],
    ["api-gate-notifications-status", "/api/notifications/delivery-status", "Notifications delivery status rejects anonymous requests", "notifications"],
  ];
  for (const [id, pathName, name, group] of gates) {
    const check = makeCheck({
      id,
      area: "api",
      name,
      expected: "HTTP 401 or 403 without Authorization header",
      url: `${api}${pathName}`,
      owner: `backend/${group} (auth middleware)`,
      tags: ["contract", "auth-gate"],
    });
    const res = await req(cfg, check.url);
    check.httpStatus = res.status || null;
    check.durationMs = res.durationMs;
    if (handleReqNetworkError(check, res)) {
      checks.push(check);
      continue;
    }
    if (res.status === 401 || res.status === 403) {
      const code = res.json?.code || res.json?.error?.code || null;
      pass(check, `HTTP ${res.status}`, `JSON error shape: success=${res.json?.success ?? "n/a"}${code ? `, code=${code}` : ""}; content-type=${res.contentType || "n/a"}`);
    } else if (res.status === 200) {
      fail(check, "HTTP 200 (anonymous access allowed)", `Auth gate missing. Snippet: ${snippet(res, 160)}`);
    } else if (res.status === 404) {
      fail(check, "HTTP 404 (route not found)", snippet(res));
    } else {
      fail(check, `HTTP ${res.status}`, snippet(res));
    }
    checks.push(check);
  }

  // 10. Demo sign-in
  const creds = getDemoCredentials();
  ctx.auth = { credentialsAvailable: Boolean(creds), attempted: false, ok: false, reason: null };
  const signInCheck = makeCheck({
    id: "api-demo-signin",
    area: "api",
    name: "Demo account sign-in via Firebase REST",
    expected: "Signed in when demo credentials are configured; token kept in memory only",
    owner: "backend/auth (Firebase)",
  });
  let token = null;
  if (!creds) {
    ctx.auth.reason = "TEST_USER_EMAIL / TEST_USER_PASSWORD / FIREBASE_API_KEY not configured";
    skip(signInCheck, "not configured", "Demo credentials absent; authenticated checks skipped.");
  } else {
    const auth = await tryDemoSignIn(creds, { timeoutMs: cfg.timeoutMs });
    ctx.auth.attempted = Boolean(auth.attempted);
    ctx.auth.ok = Boolean(auth.ok);
    ctx.auth.reason = auth.ok ? null : auth.reason || "sign-in failed";
    if (auth.ok) {
      token = auth.idToken;
      ctx.token = token;
      pass(signInCheck, "signed in", "Firebase ID token held in memory only; never written to reports.");
    } else {
      warn(signInCheck, "sign-in failed", `${auth.reason || "unknown error"} — authenticated checks skipped.`);
    }
  }
  checks.push(signInCheck);

  const authSkipReason = token ? null : ctx.auth.reason || "No demo token available.";

  // 11. Authenticated checks
  const authChecks = [
    {
      id: "api-auth-planning-fee",
      name: "Planning fee lookup with demo Bearer token",
      path: "/api/payments/planning-fee?eventValue=250000",
      owner: "backend/payments + auth middleware",
      validate: (res) => {
        const errs = validatePlanningFeeBody(PLANNING_FEE_TIERS[1], res.json);
        return errs.length ? errs.join("; ") : null;
      },
      actual: (res) => `planningFee=${res.json?.planningFee}, threeDMode=${res.json?.threeDMode}, tier=${res.json?.tier}`,
      tags: ["contract"],
    },
    {
      id: "web-proxy-planning-fee",
      name: "Website studio proxy planning-fee with demo Bearer token",
      url: (cfg) => `${cfg.webUrl}/api/studio/payments/planning-fee?eventValue=250000`,
      owner: "website/api/studio proxy + backend payments",
      validate: (res) => {
        const errs = validatePlanningFeeBody(PLANNING_FEE_TIERS[1], res.json);
        return errs.length ? errs.join("; ") : null;
      },
      actual: (res) => `planningFee=${res.json?.planningFee}, threeDMode=${res.json?.threeDMode}`,
      tags: ["contract"],
    },
    {
      id: "api-auth-party-mine",
      name: "Party list (/api/party/mine) with demo token",
      path: "/api/party/mine",
      owner: "backend/party",
      validate: (res) => (res.json?.success === true && Array.isArray(res.json?.parties) ? null : `expected success=true + parties[]; body=${snippet(res, 140)}`),
      actual: (res) => `parties=${res.json?.parties?.length}`,
      tags: ["contract"],
    },
    {
      id: "api-auth-work-orders-mine",
      name: "Work orders mine (/api/work-orders/mine) with demo token",
      path: "/api/work-orders/mine",
      owner: "backend/work-orders",
      validate: (res) => (res.json?.success === true && Array.isArray(res.json?.workOrders) ? null : `expected success=true + workOrders[]; body=${snippet(res, 140)}`),
      actual: (res) => `workOrders=${res.json?.workOrders?.length}`,
      tags: ["contract"],
    },
    {
      id: "api-auth-partner-leads-mine",
      name: "Partner leads mine (/api/partner-leads/mine) with demo token",
      path: "/api/partner-leads/mine",
      owner: "backend/partner-leads",
      validate: (res) => (res.json?.success === true && Array.isArray(res.json?.leads) ? null : `expected success=true + leads[]; body=${snippet(res, 140)}`),
      actual: (res) => `leads=${res.json?.leads?.length}`,
      tags: ["contract"],
    },
    {
      id: "api-auth-design-list",
      name: "Saved designs list (/api/design) with demo token",
      path: "/api/design",
      owner: "backend/design",
      validate: (res) => (Array.isArray(res.json?.designs) ? null : `expected designs[]; body=${snippet(res, 140)}`),
      actual: (res) => `designs=${res.json?.designs?.length}`,
      tags: ["contract"],
    },
    {
      id: "api-auth-partner-inventory",
      name: "Partner inventory list with demo token",
      path: "/api/partner/inventory",
      owner: "backend/partner",
      validate: (res) => (res.json?.success === true && Array.isArray(res.json?.items) ? null : `expected success=true + items[]; body=${snippet(res, 140)}`),
      actual: (res) => `items=${res.json?.items?.length}`,
      tags: ["contract"],
    },
    {
      id: "api-auth-partner-me",
      name: "Partner profile contract for non-partner demo account",
      path: "/api/partner/me",
      owner: "backend/partner",
      allowPartnerNotFound: true,
      validate: (res) => {
        if (res.status === 200 && res.json?.success === true && res.json?.partner) return null;
        if (res.status === 404 && res.json?.success === false && res.json?.code === "PARTNER_NOT_FOUND") return null;
        return `expected 200 partner or 404 PARTNER_NOT_FOUND JSON; body=${snippet(res, 140)}`;
      },
      actual: (res) => (res.status === 404 ? `HTTP 404 (${res.json?.code || "no code"})` : `partner=${res.json?.partner?.businessName ? "present" : "?"}`),
      tags: ["contract"],
    },
    {
      id: "api-auth-notifications-status",
      name: "Notification delivery status contract",
      path: "/api/notifications/delivery-status",
      owner: "backend/notifications",
      validate: (res) => (res.json?.success === true && res.json?.email && res.json?.push ? null : `expected success + email + push; body=${snippet(res, 140)}`),
      actual: (res) => `email.configured=${res.json?.email?.configured}, push.configured=${res.json?.push?.configured}`,
      tags: ["contract"],
    },
    {
      id: "api-auth-digilocker-status",
      name: "DigiLocker status endpoint contract",
      path: "/api/partner/digilocker/status",
      owner: "backend/partner (DigiLocker)",
      validate: (res) => (res.json?.success === true && typeof res.json?.configured === "boolean" ? null : `expected success + configured boolean; body=${snippet(res, 140)}`),
      actual: (res) => `configured=${res.json?.configured}, linked=${res.json?.linked}, verified=${res.json?.verified}`,
      tags: ["contract"],
    },
    {
      id: "api-auth-admin-partners",
      name: "Admin partners list with demo token",
      path: "/api/admin/partners",
      owner: "backend/admin + demo admin account",
      admin: true,
      validate: (res) => (res.json?.success === true && Array.isArray(res.json?.partners) ? null : `expected success=true + partners[]; body=${snippet(res, 140)}`),
      actual: (res) => `partners=${res.json?.partners?.length}`,
      tags: ["contract"],
    },
    {
      id: "api-auth-admin-partner-leads",
      name: "Admin partner leads list with demo token",
      path: "/api/admin/partner-leads",
      owner: "backend/admin + demo admin account",
      admin: true,
      validate: (res) => (res.json?.success === true && Array.isArray(res.json?.leads) ? null : `expected success=true + leads[]; body=${snippet(res, 140)}`),
      actual: (res) => `leads=${res.json?.leads?.length}`,
      tags: ["contract"],
    },
    {
      id: "api-auth-admin-outbox",
      name: "Admin notifications outbox + channel status with demo token",
      path: "/api/admin/notifications/outbox",
      owner: "backend/admin + notifications outbox",
      admin: true,
      validate: (res) => (res.json?.success === true && Array.isArray(res.json?.outbox) && res.json?.channels ? null : `expected success=true + outbox[] + channels; body=${snippet(res, 140)}`),
      actual: (res) => `outbox=${res.json?.outbox?.length}, whatsapp.configured=${res.json?.channels?.whatsapp?.configured}, email.configured=${res.json?.channels?.email?.configured}`,
      tags: ["contract"],
    },
  ];

  for (const def of authChecks) {
    const url = def.url ? def.url(cfg) : `${api}${def.path}`;
    const check = makeCheck({
      id: def.id,
      area: "api",
      name: def.name,
      expected: def.admin
        ? "HTTP 200 with expected JSON (401/403 recorded as non-admin demo account warning)"
        : "HTTP 200 with expected JSON shape",
      url,
      owner: def.owner,
      tags: def.tags || [],
    });
    if (!token) {
      skip(check, "not run", authSkipReason);
      checks.push(check);
      continue;
    }
    const res = await req(cfg, url, { headers: authHeaders(token) });
    check.httpStatus = res.status || null;
    check.durationMs = res.durationMs;
    if (handleReqNetworkError(check, res)) {
      checks.push(check);
      continue;
    }
    if (def.admin && (res.status === 401 || res.status === 403)) {
      warn(check, `HTTP ${res.status}`, "Demo account is not an admin (or admin access refused). Recorded as warning, not failure.");
      checks.push(check);
      continue;
    }
    if (def.allowPartnerNotFound && res.status === 404 && res.json?.code === "PARTNER_NOT_FOUND") {
      pass(
        check,
        "HTTP 404 PARTNER_NOT_FOUND",
        "Demo account has no partner onboarding record; documented JSON contract for non-partners (not a failure)."
      );
      checks.push(check);
      continue;
    }
    if (res.status !== 200) {
      fail(check, `HTTP ${res.status}`, snippet(res));
      checks.push(check);
      continue;
    }
    const problem = def.validate(res);
    if (problem) fail(check, "contract mismatch", problem);
    else pass(check, def.actual(res));
    checks.push(check);
  }

  // 12. planner-help gate (no AI cost) and optional live LLM call
  {
    const check = makeCheck({
      id: "api-planner-help-noauth",
      area: "api",
      name: "Planner help AI endpoint rejects anonymous requests",
      expected: "HTTP 401 or 403 without Authorization header (no AI call made)",
      url: `${api}/api/design/planner-help`,
      owner: "backend/design (AI endpoints)",
      tags: ["contract", "auth-gate"],
    });
    const res = await req(cfg, check.url, {
      method: "POST",
      body: { question: "auth gate check", message: "auth gate check" },
    });
    check.httpStatus = res.status || null;
    check.durationMs = res.durationMs;
    if (handleReqNetworkError(check, res)) checks.push(check);
    else if (res.status === 401 || res.status === 403) pass(check, `HTTP ${res.status}`, "Anonymous AI call refused before any LLM invocation.");
    else if (res.status === 200) fail(check, "HTTP 200 (anonymous AI call allowed)", snippet(res));
    else fail(check, `HTTP ${res.status}`, snippet(res));
    checks.push(check);
  }
  {
    const check = makeCheck({
      id: "api-planner-help-live",
      area: "api",
      name: "Planner help AI endpoint live reply (optional, --include-ai)",
      expected: "HTTP 200 with JSON reply + mode",
      url: `${api}/api/design/planner-help`,
      owner: "backend/design + OpenRouter",
    });
    if (!INCLUDE_AI) {
      skip(check, "AI call not requested", "Run with --include-ai to exercise the live LLM call; default scheduled runs skip it to preserve the demo account daily AI quota.");
    } else if (!token) {
      skip(check, "not run", authSkipReason);
    } else {
      const res = await req(cfg, check.url, {
        method: "POST",
        headers: authHeaders(token),
        body: {
          question: "What is a basic stage size for 100 guests?",
          message: "What is a basic stage size for 100 guests?",
        },
        timeoutMs: Math.max(cfg.timeoutMs, 30000),
      });
      check.httpStatus = res.status || null;
      check.durationMs = res.durationMs;
      if (handleReqNetworkError(check, res)) checks.push(check);
      else if (res.status !== 200) {
        fail(check, `HTTP ${res.status}`, snippet(res));
        checks.push(check);
      } else {
        const reply = res.json?.reply || res.json?.message || res.json?.text || "";
        if (res.json?.success === true && reply) {
          pass(check, `HTTP 200 (${res.json.mode || "n/a"})`, `replyChars=${String(reply).length}; sample="${redactSecrets(String(reply)).replace(/\s+/g, " ").slice(0, 120)}"`);
        } else {
          fail(check, "contract mismatch", `Expected success + reply; body=${snippet(res)}`);
        }
        checks.push(check);
      }
    }
    if (check.status === "skip") checks.push(check);
  }

  // Capture runtime integration signals from responses (no secrets).
  for (const c of checks) {
    if (c.id === "api-auth-digilocker-status" && c.status === "pass") {
      ctx.runtime.digilocker = c.actual.includes("configured=true");
    }
    if (c.id === "api-auth-admin-outbox" && c.status === "pass") {
      const m = c.actual.match(/whatsapp\.configured=(true|false).*email\.configured=(true|false)/);
      if (m) {
        ctx.runtime.whatsapp = m[1] === "true";
        ctx.runtime.email = m[2] === "true";
      }
    }
    if (c.id === "api-auth-notifications-status" && c.status === "pass") {
      const m = c.actual.match(/email\.configured=(true|false)/);
      if (m && ctx.runtime.email === undefined) ctx.runtime.email = m[1] === "true";
    }
  }

  return checks;
}

/* -------------------------------------------------------------------------- */
/* Integrations / config status (missing keys => BLOCKED, never fail)         */
/* -------------------------------------------------------------------------- */

function readCloudRunEnvNames() {
  const service = process.env.EVENTOLOGY_CLOUD_RUN_SERVICE || "eventology-backend";
  const project = process.env.EVENTOLOGY_GCP_PROJECT || "eventalogy-p1";
  const region = process.env.EVENTOLOGY_CLOUD_RUN_REGION || "asia-southeast1";
  const candidates = [
    process.env.GCLOUD_BIN,
    process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, "Google", "Cloud SDK", "google-cloud-sdk", "bin", "gcloud.cmd")
      : null,
    "gcloud",
  ].filter(Boolean);
  let lastError = null;
  const args = [
    "run",
    "services",
    "describe",
    service,
    "--project",
    project,
    "--region",
    region,
    "--format=json",
  ];
  for (const bin of candidates) {
    try {
      if (bin !== "gcloud" && !fs.existsSync(bin)) continue;
      let command = bin;
      let argv = args;
      let extra = {};
      if (process.platform === "win32" && /\.(cmd|bat)$/i.test(bin)) {
        command = process.env.ComSpec || "cmd.exe";
        argv = ["/d", "/s", "/c", `""${bin}" ${args.join(" ")}"`];
        extra = { windowsVerbatimArguments: true, windowsHide: true };
      }
      const res = spawnSync(command, argv, { encoding: "utf8", timeout: 45000, ...extra });
      if (res.error || res.status !== 0) {
        lastError = res.error?.message || String(res.stderr || "").trim().slice(0, 220) || `exit ${res.status}`;
        continue;
      }
      let names = [];
      try {
        const parsed = JSON.parse(res.stdout);
        names = (parsed?.spec?.template?.spec?.containers?.[0]?.env || [])
          .map((entry) => entry?.name)
          .filter((name) => typeof name === "string" && name.length > 0);
      } catch {
        names = parseGcloudEnvNames(res.stdout);
      }
      if (names.length) return { names, service, project, region, error: null };
      lastError = "no env names parsed from gcloud output";
    } catch (err) {
      lastError = shortError(err?.message || err);
    }
  }
  return { names: null, service, project, region, error: lastError || "gcloud unavailable" };
}

function runIntegrationConfigChecks(cfg, ctx) {
  const checks = [];
  const cloudRun = readCloudRunEnvNames();
  ctx.cloudRun = cloudRun;
  const evalList = evaluateIntegrations({ envNames: cloudRun.names, runtime: ctx.runtime });
  ctx.integrationStatuses = evalList;

  for (const item of evalList) {
    const check = makeCheck({
      id: `integration-${item.id}`,
      area: "integrations",
      name: `${item.name} configuration`,
      expected: `configured when required env keys exist (${item.requiredEnv.join(", ")})`,
      owner: item.owner,
    });
    check.requiredEnv = item.requiredEnv;
    check.missingEnv = item.missingEnv;
    check.runtimeConfigured = item.runtimeConfigured;
    if (item.status === "blocked") {
      blocked(
        check,
        `BLOCKED — missing ${item.missingEnv.join(", ") || "runtime keys"}`,
        `${item.productNote} ${item.detail}; runtimeConfigured=${item.runtimeConfigured === null ? "unknown" : item.runtimeConfigured}; env source=${item.envSource}.`,
        { integration: item }
      );
    } else {
      pass(check, `configured (${item.requiredEnv.join(", ")} present)`, item.detail, { integration: item });
    }
    checks.push(check);
  }

  {
    const check = makeCheck({
      id: "integration-cloud-run-env",
      area: "integrations",
      name: "Cloud Run env var names readable (no values read or stored)",
      expected: "gcloud run services describe returns env var names",
      owner: "ops/hosting (Cloud Run)",
    });
    if (cloudRun.names) {
      const integrationRelevant = cloudRun.names.filter((n) => /DIGILOCKER|WHATSAPP|RESEND|EMAIL|OPENROUTER|RAZORPAY|FIREBASE|PARTNER_UPLOAD/.test(n));
      pass(
        check,
        `${cloudRun.names.length} env names read from ${cloudRun.service}`,
        `Names only: ${cloudRun.names.join(", ")}`,
        { envNames: cloudRun.names, integrationRelevant }
      );
    } else {
      skip(check, "gcloud unavailable/failed", `Could not read Cloud Run env names (${cloudRun.error}); integration status falls back to runtime configured flags.`);
    }
    checks.push(check);
  }
  return checks;
}

/* -------------------------------------------------------------------------- */
/* Browser helpers                                                            */
/* -------------------------------------------------------------------------- */

async function launchBrowser(cfg) {
  if (NO_BROWSER) return { browser: null, error: "disabled by --no-browser / EVENTOLOGY_QA_NO_BROWSER=1" };
  if (!cfg.chromePath) return { browser: null, error: "Chrome executable not found" };
  try {
    const browser = await chromium.launch({
      executablePath: cfg.chromePath,
      headless: cfg.headless,
      timeout: 30000,
    });
    return { browser, error: null };
  } catch (err) {
    return { browser: null, error: `Chrome launch failed: ${shortError(err?.message || err).split("\n")[0]}` };
  }
}

async function openPage(page, url, cfg, waitMs = 1200) {
  try {
    const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: cfg.browserTimeoutMs });
    await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(waitMs);
    const headers = resp ? resp.headers() : {};
    return {
      reachable: true,
      status: resp ? resp.status() : 0,
      finalUrl: page.url(),
      server: headers.server || null,
      error: null,
      tls: false,
    };
  } catch (err) {
    const msg = String(err?.message || err).split("\n")[0];
    return {
      reachable: false,
      status: 0,
      finalUrl: page.url(),
      server: null,
      error: redactSecrets(msg),
      tls: isTlsError(msg),
    };
  }
}

async function takeScreenshot(page, checkId, stamp) {
  try {
    ensureDir(SCREENSHOTS_DIR);
    const safeId = String(checkId).replace(/[^a-z0-9_-]/gi, "-");
    const file = path.join(SCREENSHOTS_DIR, `${stamp}-${safeId}.png`);
    await page.screenshot({ path: file, fullPage: false });
    return path.relative(AUTOMATION_DIR, file).replace(/\\/g, "/");
  } catch {
    return null;
  }
}

async function runBrowserCheck(browserState, cfg, def, fn, stamp) {
  const check = makeCheck(def);
  if (!browserState.browser) {
    skip(check, "browser unavailable", browserState.error || "Headless Chrome unavailable", {
      skippedBecause: browserState.error,
    });
    return check;
  }
  const context = await browserState.browser.newContext({
    viewport: { width: 1366, height: 900 },
    locale: "en-IN",
  });
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  const badResponses = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(redactSecrets(msg.text()).slice(0, 240));
  });
  page.on("pageerror", (err) => pageErrors.push(redactSecrets(err?.message || String(err)).slice(0, 240)));
  page.on("requestfailed", (request) => {
    failedRequests.push({ url: request.url().slice(0, 220), error: request.failure()?.errorText || "" });
  });
  page.on("response", (response) => {
    if (response.status() >= 400) badResponses.push({ url: response.url().slice(0, 220), status: response.status() });
  });
  const started = Date.now();
  try {
    await fn(check, page);
  } catch (err) {
    fail(check, "browser check error", shortError(err?.message || err));
  }
  check.durationMs = Date.now() - started;
  check.evidence = {
    ...(check.evidence || {}),
    consoleErrorCount: consoleErrors.length,
    consoleErrors: consoleErrors.slice(0, 5),
    pageErrorCount: pageErrors.length,
    pageErrors: pageErrors.slice(0, 3),
    failedRequestCount: failedRequests.length,
    failedRequests: failedRequests.slice(0, 6),
    badResponseCount: badResponses.length,
    badResponses: badResponses.slice(0, 5),
  };
  if (check.status === "fail") {
    const shot = await takeScreenshot(page, def.id, stamp);
    if (shot) check.screenshot = shot;
  }
  await context.close().catch(() => {});
  return check;
}

function browserNavFailure(check, nav, extra = {}) {
  const evidence = { ...extra, finalUrl: nav.finalUrl, error: nav.error || null };
  if (nav.tls) {
    fail(check, "TLS certificate error", nav.error || "Certificate is not trusted", evidence);
  } else {
    fail(check, "navigation failed", nav.error || "Page could not be loaded", evidence);
  }
}

async function detectLoginUi(page) {
  return page.evaluate(() => {
    const text = (document.body?.innerText || "").replace(/\s+/g, " ").trim();
    const visible = (el) => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return (
        rect.width > 2 &&
        rect.height > 2 &&
        style.display !== "none" &&
        style.visibility !== "hidden" &&
        style.opacity !== "0"
      );
    };
    const inputs = Array.from(document.querySelectorAll("input")).filter(visible);
    const passwordInputs = inputs.filter((i) => (i.getAttribute("type") || "").toLowerCase() === "password").length;
    const emailInputs = inputs.filter((i) =>
      /email|phone|tel/i.test(`${i.getAttribute("type") || ""} ${i.name || ""} ${i.id || ""}`)
    ).length;
    const buttons = Array.from(document.querySelectorAll("button"))
      .filter(visible)
      .map((b) => (b.innerText || "").trim())
      .filter(Boolean)
      .slice(0, 8);
    const canvases = Array.from(document.querySelectorAll("canvas")).filter((c) => {
      const r = c.getBoundingClientRect();
      return r.width > 50 && r.height > 50;
    }).length;
    const loginText = /\b(sign in|sign-in|log in|login|welcome back|continue with google|forgot password|password|email address|phone otp)\b/i.test(text);
    return {
      path: location.pathname + location.hash,
      title: document.title,
      textSample: text.slice(0, 300),
      textLength: text.length,
      inputCount: inputs.length,
      passwordInputs,
      emailInputs,
      visibleCanvases: canvases,
      buttons,
      loginText,
    };
  });
}

/* -------------------------------------------------------------------------- */
/* Website checks                                                             */
/* -------------------------------------------------------------------------- */

async function runWebsiteHttpChecks(cfg, ctx) {
  const checks = [];

  // /studio/3d must redirect to studio host (never render old editor route inline)
  {
    const check = makeCheck({
      id: "web-studio-3d-redirect",
      area: "website",
      name: "Legacy /studio/3d redirects to Studio host",
      expected: "HTTP 301/302/303/307/308 with Location pointing to studio host",
      url: `${cfg.webUrl}/studio/3d`,
      owner: "website routing (middleware / next config)",
      tags: ["contract"],
    });
    const res = await req(cfg, check.url, { redirect: "manual" });
    check.httpStatus = res.status || null;
    check.durationMs = res.durationMs;
    if (handleReqNetworkError(check, res)) checks.push(check);
    else {
      const location = res.headers?.location || res.headers?.Location || null;
      ctx.deployment.signals.studio3dLocation = location;
      let redirectsToStudio = false;
      if (location) {
        try {
          redirectsToStudio = new URL(location, cfg.webUrl).hostname === new URL(cfg.studioUrl).hostname;
        } catch {
          redirectsToStudio = /studio\.eventalogy\.com/i.test(location);
        }
      }
      ctx.deployment.signals.studio3dRedirect = [301, 302, 303, 307, 308].includes(res.status) && redirectsToStudio;
      if (ctx.deployment.signals.studio3dRedirect) {
        pass(check, `HTTP ${res.status} → ${location}`, `Server: ${res.headers?.server || "n/a"}; legacy editor route is not rendered inline.`);
      } else if (res.status === 200) {
        fail(
          check,
          "HTTP 200 (no redirect)",
          `Old build rendered /studio/3d inline (title "${extractTitle(res.text)}"); expected redirect to ${cfg.studioUrl}. Server: ${res.headers?.server || "n/a"}.`
        );
      } else if (location) {
        fail(check, `HTTP ${res.status} → ${location}`, `Redirect does not point to studio host (${new URL(cfg.studioUrl).hostname}).`);
      } else {
        fail(check, `HTTP ${res.status}`, snippet(res));
      }
      checks.push(check);
    }
  }

  // Website studio API proxy auth gate (401 without Bearer token)
  {
    const check = makeCheck({
      id: "web-api-studio-proxy-noauth",
      area: "website",
      name: "Website studio API proxy rejects anonymous calls (401)",
      expected: "HTTP 401/403 without Authorization header",
      url: `${cfg.webUrl}/api/studio/payments/planning-fee?eventValue=250000`,
      owner: "website/api/studio proxy",
      tags: ["contract", "auth-gate"],
    });
    const res = await req(cfg, check.url);
    check.httpStatus = res.status || null;
    check.durationMs = res.durationMs;
    if (handleReqNetworkError(check, res)) checks.push(check);
    else if (res.status === 401 || res.status === 403) pass(check, `HTTP ${res.status}`, `Proxy requires sign-in; content-type=${res.contentType || "n/a"}`);
    else if (res.status === 404) fail(check, "HTTP 404 (proxy route missing)", "Website /api/studio/* proxy route is not available on the live build.");
    else if (res.status === 200) fail(check, "HTTP 200 (proxy allows anonymous access)", snippet(res));
    else fail(check, `HTTP ${res.status}`, snippet(res));
    checks.push(check);
  }

  return checks;
}

async function runWebsiteBrowserChecks(browserState, cfg, ctx, stamp) {
  const checks = [];
  const defs = [];

  defs.push({
    id: "web-home",
    area: "website",
    name: "Public website home loads",
    expected: "HTTP 2xx with title and rendered content",
    url: cfg.webUrl,
    owner: "website/home page",
    fn: async (check, page) => {
      const nav = await openPage(page, check.url, cfg);
      check.evidence = { ...check.evidence, finalUrl: nav.finalUrl, httpStatus: nav.status, server: nav.server };
      if (!nav.reachable) return browserNavFailure(check, nav);
      const info = await page.evaluate(() => ({
        title: document.title,
        textLength: (document.body?.innerText || "").trim().length,
        h1: (document.querySelector("h1")?.innerText || "").replace(/\s+/g, " ").trim().slice(0, 120),
      }));
      check.evidence = { ...check.evidence, ...info };
      if (nav.status >= 400) return fail(check, `HTTP ${nav.status}`, `Home page returned HTTP ${nav.status}.`);
      if (info.textLength < 50 || !info.title) {
        return fail(check, `text ${info.textLength} chars, title "${info.title}"`, "Home page rendered empty or without a title.");
      }
      return pass(check, `HTTP ${nav.status}, "${info.title}"`, `h1: ${info.h1 || "n/a"}; text ${info.textLength} chars; server=${nav.server || "n/a"}`);
    },
  });

  defs.push({
    id: "web-partner",
    area: "website",
    name: "Public /partner has no form controls, links CTA to app, has sections + FAQ",
    expected: "0 form/input/textarea/select; ≥1 link to app.eventalogy.com; sections and FAQ present",
    url: `${cfg.webUrl}/partner`,
    owner: "website/partner page + deployment build",
    fn: async (check, page) => {
      const nav = await openPage(page, check.url, cfg);
      check.evidence = { ...check.evidence, finalUrl: nav.finalUrl, httpStatus: nav.status, server: nav.server };
      if (!nav.reachable) return browserNavFailure(check, nav);
      const info = await page.evaluate(() => {
        const count = (sel) => document.querySelectorAll(sel).length;
        const anchors = Array.from(document.querySelectorAll("a[href]")).map((a) => a.href);
        const appLinks = anchors.filter((h) => /app\.eventalogy\.com/i.test(h));
        const text = (document.body?.innerText || "").replace(/\s+/g, " ").trim();
        const faqSelectors = document.querySelectorAll('[id*="faq" i], [class*="faq" i], details');
        return {
          forms: count("form"),
          inputs: count("input"),
          textareas: count("textarea"),
          selects: count("select"),
          sections: count("section"),
          headings: count("h1, h2, h3"),
          faq: /faq|frequently asked/i.test(text) || faqSelectors.length > 0,
          faqElements: faqSelectors.length,
          appLinks: appLinks.length,
          appLinkSamples: appLinks.slice(0, 3),
          textLength: text.length,
          textSample: text.slice(0, 180),
          title: document.title,
        };
      });
      const failures = validatePartnerPage(info);
      const controls = info.forms + info.inputs + info.textareas + info.selects;
      const evidence = { ...check.evidence, ...info };
      check.evidence = evidence;
      ctx.deployment.signals.partnerHasForm = controls > 0;
      ctx.deployment.signals.hasAppCta = info.appLinks > 0;
      ctx.deployment.signals.partnerStatus = nav.status;
      ctx.deployment.signals.partnerTitle = info.title;
      const summary = `controls=${controls} (form ${info.forms}/input ${info.inputs}/textarea ${info.textareas}/select ${info.selects}); appLinks=${info.appLinks}; sections=${info.sections}; faq=${info.faq}`;
      if (nav.status >= 400) return fail(check, `HTTP ${nav.status}`, `Partner page returned HTTP ${nav.status}.`, evidence);
      if (failures.length) {
        const oldBuildHint =
          controls > 0 && info.appLinks === 0
            ? " Page looks like the old lead-capture form build (e.g. 'Prepare Partner Application'). Check public deployment / DNS cutover."
            : "";
        check.owner = controls > 0 && info.appLinks === 0 ? "hosting/deployment (old website build) + website/partner" : "website/partner page";
        return fail(check, summary, `Failed: ${failures.join("; ")}. Server: ${nav.server || "n/a"}; title: "${info.title}".${oldBuildHint}`, evidence);
      }
      return pass(check, summary, `No form controls; CTA links to app.eventalogy.com; title "${info.title}"; server=${nav.server || "n/a"}.`, evidence);
    },
  });

  defs.push({
    id: "web-app",
    area: "website",
    name: "Public /app landing loads",
    expected: "HTTP 2xx with rendered content",
    url: `${cfg.webUrl}/app`,
    owner: "website/app page",
    fn: async (check, page) => {
      const nav = await openPage(page, check.url, cfg);
      check.evidence = { ...check.evidence, finalUrl: nav.finalUrl, httpStatus: nav.status, server: nav.server };
      if (!nav.reachable) return browserNavFailure(check, nav);
      const info = await page.evaluate(() => {
        const text = (document.body?.innerText || "").replace(/\s+/g, " ").trim();
        const links = Array.from(document.querySelectorAll("a[href]")).map((a) => a.href);
        return {
          title: document.title,
          textLength: text.length,
          h1: (document.querySelector("h1")?.innerText || "").replace(/\s+/g, " ").trim().slice(0, 120),
          hasAppLink: links.some((h) => /app\.eventalogy\.com/i.test(h)),
          hasStudioLink: links.some((h) => /studio\.eventalogy\.com/i.test(h)),
        };
      });
      check.evidence = { ...check.evidence, ...info };
      ctx.deployment.signals.appPage = { status: nav.status, title: info.title, hasAppLink: info.hasAppLink, hasStudioLink: info.hasStudioLink };
      if (nav.status >= 400) return fail(check, `HTTP ${nav.status}`, `/app returned HTTP ${nav.status}.`, info);
      if (info.textLength < 80) return fail(check, `text ${info.textLength} chars`, "/app rendered too little content.", info);
      return pass(check, `HTTP ${nav.status}, "${info.title}"`, `h1: ${info.h1 || "n/a"}; text ${info.textLength} chars; appLink=${info.hasAppLink}; studioLink=${info.hasStudioLink}.`, info);
    },
  });

  defs.push({
    id: "web-workorder-share",
    area: "website",
    name: "Shared work-order route /work-order/test-token shows login before order details",
    expected: "HTTP 200 with login UI; no order details exposed before sign-in",
    url: `${cfg.webUrl}/work-order/test-token`,
    owner: "website/work-order viewer + hosting/deployment",
    fn: async (check, page) => {
      const nav = await openPage(page, check.url, cfg);
      check.evidence = { ...check.evidence, finalUrl: nav.finalUrl, httpStatus: nav.status, server: nav.server };
      if (!nav.reachable) return browserNavFailure(check, nav);
      ctx.deployment.signals.workOrderStatus = nav.status;
      if (nav.status >= 400) {
        return fail(
          check,
          `HTTP ${nav.status}`,
          `Shared work-order viewer returned HTTP ${nav.status} on live public domain (server ${nav.server || "n/a"}). Expected /work-order/<token> login-gated viewer; old build or missing route.`
        );
      }
      const info = await page.evaluate(() => {
        const text = (document.body?.innerText || "").replace(/\s+/g, " ").trim();
        const visible = (el) => {
          const r = el.getBoundingClientRect();
          const s = getComputedStyle(el);
          return r.width > 0 && r.height > 0 && s.display !== "none" && s.visibility !== "hidden";
        };
        return {
          title: document.title,
          textLength: text.length,
          loginText: /sign in|login|email address|password/i.test(text),
          hasOrderDetails: /vendor quote|accepted total|scope of work|work order #|quotation/i.test(text),
          visibleInputs: Array.from(document.querySelectorAll("input")).filter(visible).length,
          textSample: text.slice(0, 180),
        };
      });
      const evidence = { ...check.evidence, ...info };
      check.evidence = evidence;
      const summary = `HTTP ${nav.status}; inputs=${info.visibleInputs}; loginText=${info.loginText}; orderDetails=${info.hasOrderDetails}`;
      if (info.hasOrderDetails) return fail(check, summary, "Order details rendered before login.", evidence);
      if (!info.loginText || info.visibleInputs < 1) {
        return fail(check, summary, `No login UI detected. Page: "${info.textSample}"`, evidence);
      }
      return pass(check, summary, "Shared work-order route shows login first and hides order details.", evidence);
    },
  });

  defs.push({
    id: "web-studio-3d-no-export-links",
    area: "website",
    name: "Studio 3D route exposes no public 3D export/download links",
    expected: "Route loads and has no .glb/.gltf/export links or 3D download controls publicly",
    url: `${cfg.studioUrl}/3d`,
    owner: "studio web (3D route gating)",
    fn: async (check, page) => {
      const nav = await openPage(page, check.url, cfg, 2500);
      check.evidence = { ...check.evidence, finalUrl: nav.finalUrl, httpStatus: nav.status, server: nav.server };
      if (!nav.reachable) return browserNavFailure(check, nav);
      if (nav.status >= 400) {
        return fail(
          check,
          `HTTP ${nav.status}`,
          `Studio 3D route unavailable at ${nav.finalUrl} (server ${nav.server || "n/a"}); cannot verify absence of public 3D export links.`
        );
      }
      const info = await page.evaluate(() => {
        const links = Array.from(document.querySelectorAll("a[href]"))
          .map((a) => a.getAttribute("href") || a.href || "")
          .filter(Boolean);
        return {
          title: document.title,
          text: (document.body?.innerText || "").replace(/\s+/g, " ").trim().slice(0, 60000),
          links,
          textLength: (document.body?.innerText || "").trim().length,
          loginUi: /sign in|login|password/i.test(document.body?.innerText || ""),
        };
      });
      const hits = scan3DExportLinks(info.links, info.text);
      check.evidence = {
        ...check.evidence,
        title: info.title,
        textLength: info.textLength,
        loginUi: info.loginUi,
        linkCount: info.links.length,
        exportHits: hits.slice(0, 10),
      };
      if (hits.length) return fail(check, `${hits.length} public 3D export link(s) found`, hits.slice(0, 5).join("; "), { exportHits: hits });
      return pass(check, "no public 3D export links", `Route HTTP ${nav.status} (${info.title || "no title"}); links=${info.links.length}; loginUi=${info.loginUi}.`);
    },
  });

  for (const def of defs) {
    checks.push(...[await runBrowserCheck(browserState, cfg, def, def.fn, stamp)]);
  }
  return checks;
}

/* -------------------------------------------------------------------------- */
/* Studio checks                                                              */
/* -------------------------------------------------------------------------- */

async function runStudioHttpCheck(cfg, ctx) {
  const check = makeCheck({
    id: "studio-http",
    area: "studio",
    name: "Studio host serves the app over HTTPS",
    expected: "HTTP 200 at https://studio.eventalogy.com (TLS valid)",
    url: cfg.studioUrl,
    owner: "hosting/DNS cutover + studio deployment",
  });
  const res = await req(cfg, check.url);
  check.httpStatus = res.status || null;
  check.durationMs = res.durationMs;
  const domain = ctx.deployment.domains.studio || {};
  const dnsInfo = (domain.dnsIps || []).join(", ") || domain.dnsError || "n/a";
  if (res.networkError) {
    if (isTlsError(res.networkError)) {
      const diag = await insecureHttpsGet(check.url);
      fail(check, "TLS certificate error", res.networkError, { dnsIps: domain.dnsIps || [], insecureDiagnostic: diag });
    } else {
      fail(check, "request failed", res.networkError, { dnsIps: domain.dnsIps || [] });
    }
    ctx.studioReachable = false;
    return check;
  }
  const flavor = classifyServerFlavor(res.headers || {});
  const title = extractTitle(res.text);
  check.evidence = {
    ...check.evidence,
    server: res.headers?.server || null,
    serverFlavor: flavor,
    dnsIps: domain.dnsIps || [],
    finalUrl: res.url || check.url,
    title,
  };
  if (res.status === 200) {
    ctx.studioReachable = true;
    pass(check, "HTTP 200", `Server: ${res.headers?.server || "n/a"}; DNS: ${dnsInfo}; title: ${title || "n/a"}`);
  } else if (res.status === 404) {
    ctx.studioReachable = false;
    fail(
      check,
      "HTTP 404",
      `Studio host returned HTTP 404 from ${res.headers?.server || flavor} (DNS: ${dnsInfo}, title "${title}"). After DNS cutover to MilesWeb the Studio app/rewrite is not served on this host (compare app.eventalogy.com on the same host).`
    );
  } else {
    ctx.studioReachable = false;
    fail(check, `HTTP ${res.status}`, `Server: ${res.headers?.server || "n/a"}; DNS: ${dnsInfo}; page: "${snippet(res, 120)}"`);
  }
  return check;
}

async function runStudioBrowserChecks(browserState, cfg, ctx, stamp) {
  const checks = [];

  // Login gate lands on login first, no anonymous planner canvas
  {
    const def = {
      id: "studio-login-gate",
      area: "studio",
      name: "Studio lands on login/sign-in with login UI (no anonymous planner)",
      expected: "Login UI visible (password/email sign-in) and no anonymous planner canvas",
      url: cfg.studioUrl,
      owner: "hosting/DNS cutover + studio web (login gate)",
    };
    const check = await runBrowserCheck(
      browserState,
      cfg,
      def,
      async (check, page) => {
        const nav = await openPage(page, check.url, cfg, 3000);
        check.evidence = { ...check.evidence, finalUrl: nav.finalUrl, httpStatus: nav.status, server: nav.server };
        if (!nav.reachable) {
          if (nav.tls) {
            const diag = await insecureHttpsGet(check.url);
            check.evidence.insecureDiagnostic = diag;
          }
          return browserNavFailure(check, nav);
        }
        if (nav.status >= 400) {
          const flavor = classifyServerFlavor({ server: nav.server || "" });
          return fail(
            check,
            `HTTP ${nav.status}`,
            `Studio host returned HTTP ${nav.status} (server ${nav.server || flavor}); login page could not render. DNS now points to ${(ctx.deployment.domains.studio?.dnsIps || []).join(", ") || "n/a"}.`
          );
        }
        const ui = await detectLoginUi(page);
        const loginDetected = ui.passwordInputs > 0 || (ui.loginText && ui.inputCount > 0);
        const anonymousPlanner = ui.visibleCanvases > 0;
        const evidence = { ...ui, loginDetected, anonymousPlanner };
        check.evidence = { ...check.evidence, ...evidence };
        const summary = `url=${ui.path}; inputs=${ui.inputCount}; password=${ui.passwordInputs}; email=${ui.emailInputs}; canvases=${ui.visibleCanvases}; loginText=${ui.loginText}`;
        if (anonymousPlanner) return fail(check, summary, "Studio rendered an anonymous planner canvas without login.", evidence);
        if (!loginDetected) {
          return fail(check, summary, `No login/sign-in UI detected. Page text: "${ui.textSample.slice(0, 140)}"`, evidence);
        }
        return pass(check, summary, `Login page rendered at ${ui.path} (title: ${ui.title}).`, evidence);
      },
      stamp
    );
    checks.push(check);
  }

  // Direct /login route (skipped when host already unavailable to avoid duplicate breakpoint noise)
  {
    const def = {
      id: "studio-login-page",
      area: "studio",
      name: "Studio /login page renders email/password sign-in form",
      expected: "HTTP 200 with login UI (email + password inputs)",
      url: `${cfg.studioUrl}/login`,
      owner: "studio web (login page)",
    };
    const check = makeCheck(def);
    if (!ctx.studioReachable) {
      skip(
        check,
        "not run",
        `Studio host unavailable (HTTP ${ctx.deployment.domains.studio?.httpStatus ?? "n/a"}${ctx.deployment.domains.studio?.networkError ? `, ${ctx.deployment.domains.studio.networkError}` : ""}); see studio-http / studio-login-gate.`
      );
      checks.push(check);
    } else {
      checks.push(
        await runBrowserCheck(
          browserState,
          cfg,
          def,
          async (check, page) => {
            const nav = await openPage(page, check.url, cfg, 2500);
            check.evidence = { ...check.evidence, finalUrl: nav.finalUrl, httpStatus: nav.status, server: nav.server };
            if (!nav.reachable) return browserNavFailure(check, nav);
            if (nav.status >= 400) return fail(check, `HTTP ${nav.status}`, `Login page returned HTTP ${nav.status}.`);
            const ui = await detectLoginUi(page);
            check.evidence = { ...check.evidence, ...ui };
            if (ui.passwordInputs > 0 && (ui.emailInputs > 0 || ui.inputCount > 1)) {
              return pass(check, `HTTP ${nav.status}, login form rendered`, `title="${ui.title}"; inputs=${ui.inputCount}; password=${ui.passwordInputs}; buttons=${ui.buttons.join("/")}`);
            }
            return fail(check, `inputs=${ui.inputCount}; password=${ui.passwordInputs}; text=${ui.textSample.slice(0, 120)}`, "Login form (email + password) not rendered.");
          },
          stamp
        )
      );
    }
  }

  // Optional full browser login with demo credentials (never logs credentials)
  {
    const def = {
      id: "studio-e2e-login",
      area: "studio",
      name: "Studio demo login flow (Firebase email/password) reaches planner",
      expected: "After sign-in, URL leaves /login and planner/workspace UI renders",
      url: cfg.studioUrl,
      owner: "studio web + Firebase auth",
    };
    const creds = ctx.creds;
    const check = makeCheck(def);
    if (!creds) {
      skip(check, "not configured", "TEST_USER_EMAIL / TEST_USER_PASSWORD / FIREBASE_API_KEY not configured.");
      checks.push(check);
    } else if (!ctx.studioReachable) {
      skip(check, "not run", "Studio host unavailable; see studio-http / studio-login-gate.");
      checks.push(check);
    } else if (!browserState.browser) {
      skip(check, "browser unavailable", browserState.error || "Headless Chrome unavailable");
      checks.push(check);
    } else {
      checks.push(
        await runBrowserCheck(
          browserState,
          cfg,
          def,
          async (check, page) => {
            const nav = await openPage(page, cfg.studioUrl, cfg, 2500);
            check.evidence = { ...check.evidence, finalUrl: nav.finalUrl, httpStatus: nav.status };
            if (!nav.reachable) return browserNavFailure(check, nav);
            const emailSel = "input[type=email], input[name=email], input[placeholder*=email i]";
            const emailInput = page.locator(emailSel).first();
            if (!(await emailInput.isVisible().catch(() => false))) {
              return skip(check, "login form not found", "Studio login form not found; see studio-login-gate.");
            }
            await emailInput.fill(creds.email);
            await page.locator("input[type=password]").first().fill(creds.password);
            await page
              .locator("button[type=submit], button:has-text('Sign in'), button:has-text('Log in')")
              .first()
              .click();
            await page.waitForTimeout(6500);
            const after = await page.evaluate(() => ({
              url: location.pathname + location.hash,
              title: document.title,
              textLength: (document.body?.innerText || "").trim().length,
              canvas: Array.from(document.querySelectorAll("canvas")).filter((c) => {
                const r = c.getBoundingClientRect();
                return r.width > 50 && r.height > 50;
              }).length,
              loginStillVisible: !!document.querySelector("input[type=password]"),
              textSample: (document.body?.innerText || "").replace(/\s+/g, " ").trim().slice(0, 160).replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "<email>"),
            }));
            check.evidence = { ...check.evidence, after };
            if (!/\/login/i.test(after.url) || after.canvas > 0 || (!after.loginStillVisible && after.textLength > 40)) {
              return pass(check, `signed in → ${after.url}`, `title="${after.title}"; canvas=${after.canvas}; text=${after.textLength} chars. Credentials not stored.`);
            }
            return fail(check, `still at ${after.url}`, `Demo sign-in did not reach planner. Page: "${after.textSample}"`, { after });
          },
          stamp
        )
      );
    }
  }

  return checks;
}

/* -------------------------------------------------------------------------- */
/* Vendor app checks                                                          */
/* -------------------------------------------------------------------------- */

async function runVendorAppChecks(browserState, cfg, ctx, stamp) {
  const checks = [];

  // Page loads new Partner login (Flutter web)
  {
    const def = {
      id: "app-loads",
      area: "vendor-app",
      name: "app.eventalogy.com loads new Partner login (Flutter web)",
      expected: "HTTP 200; Flutter app boots; title/route indicates Partner login",
      url: cfg.appUrl,
      owner: "partner app deployment (Flutter web on host)",
    };
    const check = await runBrowserCheck(
      browserState,
      cfg,
      def,
      async (check, page) => {
        const nav = await openPage(page, check.url, cfg, 6000);
        if (!nav.reachable) {
          check.evidence = { ...check.evidence, finalUrl: nav.finalUrl, error: nav.error };
          return browserNavFailure(check, nav);
        }
        const info = await page.evaluate(() => {
          const scripts = Array.from(document.scripts)
            .map((s) => s.src || "")
            .filter(Boolean);
          const flutter =
            Boolean(window.flutterConfiguration) ||
            !!document.querySelector("flutter-view, flt-glass-pane, flt-scene-host, flt-glass-pane") ||
            scripts.some((s) => /flutter_bootstrap\.js|main\.dart\.js/.test(s)) ||
            performance.getEntriesByType("resource").some((r) => /main\.dart\.js/.test(r.name));
          const text = (document.body?.innerText || "").replace(/\s+/g, " ").trim();
          return {
            title: document.title,
            href: location.href,
            path: location.pathname + location.hash,
            textLength: text.length,
            textSample: text.slice(0, 200),
            flutter,
            scripts: scripts.map((s) => s.split("/").pop()).slice(0, 8),
            hasPasswordInput: document.querySelectorAll("input[type=password]").length,
          };
        });
        const evidence = { ...check.evidence, finalUrl: nav.finalUrl, httpStatus: nav.status, server: nav.server, ...info };
        check.evidence = evidence;
        const loginRoute = /(?:^|[#/])login/i.test(info.path) || /login/i.test(info.href);
        const partnerTitle = /partner/i.test(info.title);
        const summary = `HTTP ${nav.status}; url=${info.path || nav.finalUrl}; title="${info.title}"; flutter=${info.flutter}; loginRoute=${loginRoute}`;
        ctx.deployment.signals.appPage = { status: nav.status, title: info.title, path: info.path, flutter: info.flutter, server: nav.server };
        if (nav.status >= 400) return fail(check, `HTTP ${nav.status}`, `App returned HTTP ${nav.status}.`, evidence);
        if (!(info.flutter || partnerTitle || loginRoute)) {
          return fail(check, summary, `App did not look like the Flutter Partner app. Text: "${info.textSample.slice(0, 140)}"`, evidence);
        }
        if (!(loginRoute || partnerTitle)) {
          return fail(check, summary, "App loaded but did not land on Partner login.", evidence);
        }
        return pass(check, summary, `New Partner app shell rendered (title "${info.title}"; scripts: ${info.scripts.join(", ") || "n/a"}); flutter layout console warnings are non-fatal.`, evidence);
      },
      stamp
    );
    checks.push(check);
  }

  // Flutter bundle labels + timestamp/size
  {
    const check = makeCheck({
      id: "app-bundle-labels",
      area: "vendor-app",
      name: "Partner app Flutter bundle contains new onboarding labels + build timestamp/size",
      expected: "main.dart.js HTTP 200 with DigiLocker, Work Orders, Inventory, Onboarding labels",
      url: `${cfg.appUrl}/main.dart.js`,
      owner: "partner app build/deploy (Flutter web)",
    });
    const res = await req(cfg, `${cfg.appUrl}/main.dart.js`, { timeoutMs: 45000 });
    const headers = res.headers || {};
    check.httpStatus = res.status || null;
    check.durationMs = res.durationMs;
    if (handleReqNetworkError(check, res)) {
      checks.push(check);
    } else if (res.status !== 200) {
      fail(check, `HTTP ${res.status}`, snippet(res, 140));
      checks.push(check);
    } else {
      const features = ["DigiLocker", "Work Orders", "Inventory", "Onboarding", "Submit for review", "Sign in", "COMING SOON"];
      const counts = bundleFeatureCounts(res.text, features);
      const apiBase = analyzeBundleApiBase(res.text);
      const bytes = Buffer.byteLength(res.text, "utf8");
      const lastModified = headers["last-modified"] || null;
      const etag = headers.etag || null;
      const versionRes = await req(cfg, `${cfg.appUrl}/version.json`);
      const appDartRes = await req(cfg, `${cfg.appUrl}/app.dart.js`);
      const appDartContentType = appDartRes.headers?.["content-type"] || null;
      const appDartIsHtmlFallback = /text\/html/i.test(appDartContentType || "");
      const bundleInfo = {
        bytes,
        lastModified,
        etag,
        server: headers.server || null,
        contentType: headers["content-type"] || null,
        featureCounts: counts,
        apiBase,
        versionJson: versionRes.status === 200 ? versionRes.text.trim().slice(0, 200) : null,
        appDartJs: {
          status: appDartRes.status || null,
          contentType: appDartContentType,
          bytes: Buffer.byteLength(appDartRes.text || ""),
          htmlFallback: appDartIsHtmlFallback,
        },
      };
      ctx.deployment.appBundle = bundleInfo;
      const missing = [];
      if (counts.DigiLocker < 1) missing.push("DigiLocker");
      if (counts["Work Orders"] < 1) missing.push("Work Orders");
      if (counts.Inventory < 1) missing.push("Inventory");
      if (counts.Onboarding < 1) missing.push("Onboarding");
      const summary = `main.dart.js ${bytes} bytes; Last-Modified ${lastModified || "n/a"}; features=${features.map((f) => `${f}:${counts[f]}`).join(", ")}`;
      const appDartLabel = appDartIsHtmlFallback
        ? `HTTP ${bundleInfo.appDartJs.status} text/html SPA fallback ${bundleInfo.appDartJs.bytes} bytes (not a JS bundle; Flutter entry is main.dart.js)`
        : `HTTP ${bundleInfo.appDartJs.status} ${appDartContentType || "?"} ${bundleInfo.appDartJs.bytes} bytes`;
      const detail = `server=${headers.server || "n/a"}; app.dart.js=${appDartLabel}; version.json=${bundleInfo.versionJson || "n/a"}${counts["COMING SOON"] === 0 ? "; literal 'COMING SOON'=0 (DigiLocker arrives as UI labels, not that literal)" : ""}`;
      if (missing.length) fail(check, `missing labels: ${missing.join(", ")}`, summary, bundleInfo);
      else pass(check, summary, detail, bundleInfo);
      checks.push(check);

      // Second check: production API base must not point at localhost
      const apiCheck = makeCheck({
        id: "app-api-base",
        area: "vendor-app",
        name: "Partner app production bundle uses production API base (not localhost)",
        expected: "No http://127.0.0.1:3000 / localhost:3000 in production main.dart.js; API base should be https://api.eventalogy.com or relative",
        url: `${cfg.appUrl}/main.dart.js`,
        owner: "partner app build (Flutter web --dart-define API base URL missing; eventology_app/lib/core/config/api_config.dart fallback)",
        tags: ["contract"],
      });
      apiCheck.httpStatus = res.status;
      const localhostSample = apiBase.uniqueLocalhostEndpoints.slice(0, 8);
      apiCheck.evidence = {
        localhostCount: apiBase.localhostCount,
        uniqueLocalhostEndpoints: localhostSample,
        apiProdCount: apiBase.apiProdCount,
      };
      if (apiBase.localhostCount > 0) {
        fail(
          apiCheck,
          `${apiBase.localhostCount} hardcoded http://127.0.0.1:3000 reference(s); api.eventalogy.com=${apiBase.apiProdCount}`,
          `Production bundle calls localhost:3000 at runtime (sample endpoints: ${localhostSample.slice(0, 5).join(", ")}). Browser load already failed requests to http://127.0.0.1:3000/api/public/image?... with net::ERR_CONNECTION_REFUSED. Build the Flutter web app with the production API base (--dart-define API_BASE_URL=https://api.eventalogy.com); api_config.dart falls back to 127.0.0.1:3000.`
        );
      } else {
        pass(apiCheck, `no localhost API base (api.eventalogy.com refs=${apiBase.apiProdCount})`, "Production API base has no hardcoded 127.0.0.1/localhost:3000 references.");
      }
      checks.push(apiCheck);
    }
  }

  return checks;
}

/* -------------------------------------------------------------------------- */
/* Admin console checks                                                       */
/* -------------------------------------------------------------------------- */

async function runAdminConsoleCheck(browserState, cfg, ctx, stamp) {
  const check = makeCheck({
    id: "admin-console",
    area: "admin",
    name: "Admin console access (EVENTOLOGY_ADMIN_URL or in-app admin tabs)",
    expected: "EVENTOLOGY_ADMIN_URL console loads when configured; otherwise document in-app admin path",
    url: cfg.adminUrl || "",
    owner: "admin console / partner app admin tabs",
  });
  if (!cfg.adminUrl) {
    skip(
      check,
      "EVENTOLOGY_ADMIN_URL not set",
      "No separate admin console host is configured. Admin tabs live inside the Partner app (app.eventalogy.com) for admin accounts; backend admin APIs are /api/admin/partners, /api/admin/partner-leads, /api/admin/notifications/outbox (demo admin Bearer token results in api-auth-admin-* checks)."
    );
    return check;
  }
  const def = {
    id: check.id,
    area: "admin",
    name: check.name,
    expected: "Login UI or admin shell rendered",
    url: cfg.adminUrl,
    owner: "admin console",
  };
  return runBrowserCheck(
    browserState,
    cfg,
    def,
    async (check, page) => {
      const nav = await openPage(page, check.url, cfg, 3000);
      check.evidence = { ...check.evidence, finalUrl: nav.finalUrl, httpStatus: nav.status, server: nav.server };
      if (!nav.reachable) return browserNavFailure(check, nav);
      if (nav.status >= 400) return fail(check, `HTTP ${nav.status}`, `Admin console returned HTTP ${nav.status}.`);
      const ui = await detectLoginUi(page);
      const adminText = /\b(admin|partners|partner leads|approvals|work orders|dashboard)\b/i.test(ui.textSample);
      const loginDetected = ui.passwordInputs > 0 || ui.loginText;
      check.evidence = { ...check.evidence, ...ui, adminText, loginDetected };
      if (ui.textLength > 20 && (loginDetected || adminText)) {
        return pass(check, `url=${ui.path}; login=${loginDetected}; adminText=${adminText}`, "Admin console rendered.");
      }
      return fail(check, `url=${ui.path}; text=${ui.textLength} chars`, "Admin console did not render login or admin shell.");
    },
    stamp
  );
}

/* -------------------------------------------------------------------------- */
/* Deployment finalisation                                                    */
/* -------------------------------------------------------------------------- */

function finalizeDeployment(deployment, cfg, ctx) {
  const sig = deployment.signals || {};
  const web = deployment.domains.web;
  const studio = deployment.domains.studio;
  const app = deployment.domains.app;
  const api = deployment.domains.api;
  const websiteBuild = classifyWebsiteBuild({
    serverFlavor: web.serverFlavor,
    partnerHasForm: sig.partnerHasForm,
    hasAppCta: sig.hasAppCta,
    workOrderStatus: sig.workOrderStatus,
    studio3dRedirect: sig.studio3dRedirect,
  });
  deployment.websiteBuild = websiteBuild;
  deployment.website = {
    classification: websiteBuild,
    server: web.server,
    serverFlavor: web.serverFlavor,
    dnsIps: web.dnsIps,
    httpStatus: web.httpStatus,
    signals: {
      partnerHasForm: sig.partnerHasForm ?? null,
      hasAppCta: sig.hasAppCta ?? null,
      workOrderStatus: sig.workOrderStatus ?? null,
      studio3dRedirect: sig.studio3dRedirect ?? null,
      studio3dLocation: sig.studio3dLocation || null,
      partnerTitle: sig.partnerTitle || null,
    },
    initialServerFlavor: deployment.initialSnapshot?.web?.serverFlavor || null,
    cutoverObserved: Boolean(deployment.cutoverObserved),
    note:
      websiteBuild === "new-build-on-vercel"
        ? "New website build is live, answered by Vercel at final probe (DNS not cut over to MilesWeb yet)."
        : websiteBuild === "new-build-on-milesweb"
        ? "New website build served by MilesWeb (LiteSpeed)."
        : websiteBuild === "old-build-on-vercel"
        ? "Old Vercel build still live (old /partner form, no /work-order route, /studio/3d not redirecting)."
        : "Mixed/unknown deployment signals; see signals.",
  };
  const studioStatus = ctx.studioReachable
    ? "studio-reachable"
    : studio.networkError
    ? `studio-network-error:${shortError(studio.networkError).slice(0, 80)}`
    : `studio-http-${studio.httpStatus || "error"}`;
  deployment.studio = {
    status: studioStatus,
    reachable: Boolean(ctx.studioReachable),
    httpStatus: studio.httpStatus,
    networkError: studio.networkError || null,
    server: studio.server,
    serverFlavor: studio.serverFlavor,
    dnsIps: studio.dnsIps,
    dnsError: studio.dnsError,
    note: ctx.studioReachable
      ? "Studio host answered HTTP 200."
      : `Studio host is NOT serving the app (${studio.networkError || `HTTP ${studio.httpStatus}`} from ${studio.server || studio.serverFlavor}; DNS ${(studio.dnsIps || []).join(", ") || "n/a"}).`,
  };
  const appBuild = ctx.deployment.appBundle || null;
  deployment.app = {
    classification: app.serverFlavor === "milesweb-litespeed" ? "new-partner-app-on-milesweb-litespeed" : `partner-app-on-${app.serverFlavor}`,
    server: app.server,
    serverFlavor: app.serverFlavor,
    dnsIps: app.dnsIps,
    httpStatus: app.httpStatus,
    page: deployment.signals.appPage || null,
    bundle: appBuild,
    note: appBuild
      ? `Flutter bundle main.dart.js ${appBuild.bytes} bytes, Last-Modified ${appBuild.lastModified || "n/a"}, labels ${JSON.stringify(appBuild.featureCounts)}; app.dart.js ${appBuild.appDartJs?.htmlFallback ? "is an HTML SPA fallback (not JS)" : `HTTP ${appBuild.appDartJs?.status ?? "n/a"}`}.`
      : "Bundle metadata unavailable.",
  };
  deployment.api = {
    server: api.server,
    serverFlavor: api.serverFlavor,
    dnsIps: api.dnsIps,
    httpStatus: api.httpStatus,
    dnsError: api.dnsError,
  };
  return deployment;
}

/* -------------------------------------------------------------------------- */
/* Report rendering                                                           */
/* -------------------------------------------------------------------------- */

function mdEscape(text) {
  return String(text ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function renderMarkdown(report) {
  const lines = [];
  lines.push("# Integration QA — Latest Run");
  lines.push("");
  lines.push(`Generated (UTC): ${report.generatedAt}`);
  lines.push(`Generated (local): ${report.generatedAtLocal}`);
  lines.push(`Duration: ${(report.durationMs / 1000).toFixed(1)}s`);
  lines.push(
    `Targets: web ${report.config.webUrl} · studio ${report.config.studioUrl} · app ${report.config.appUrl} · api ${report.config.apiUrl}`
  );
  lines.push(
    `Browser: ${report.browser.launched ? "headless Chrome launched" : `not launched (${report.browser.error || "unavailable"})`}; options: noBrowser=${report.options.noBrowser}, includeAi=${report.options.includeAi}, offline=${report.options.offline}`
  );
  lines.push(
    `Demo sign-in: ${report.auth.credentialsAvailable ? (report.auth.ok ? "ok (token used in memory only)" : `failed/skipped — ${report.auth.reason || "unknown"}`) : "not configured"}`
  );
  lines.push("");

  lines.push("## Deployment snapshot — old Vercel vs new MilesWeb build");
  lines.push("");
  lines.push(`Captured: ${report.deployment.capturedAt}${report.deployment.finalProbeAt ? ` · Final probe: ${report.deployment.finalProbeAt}` : ""}`);
  if (report.deployment.cutoverObserved) {
    lines.push("");
    lines.push(`> **Cutover observed during run:** server/HTTP changed mid-run. Initial website host: ${report.deployment.initialSnapshot?.web?.server || "n/a"} (${report.deployment.initialSnapshot?.web?.serverFlavor || "n/a"}) → final: ${report.deployment.domains?.web?.server || "n/a"} (${report.deployment.domains?.web?.serverFlavor || "n/a"}).`);
  }
  if (report.deployment.offline) {
    lines.push("");
    lines.push("Offline run: no network requests were made; deployment checks skipped.");
    lines.push("");
  }
  lines.push("");
  lines.push("| Domain | URL | Server | DNS IPs | HTTP | Build / state |");
  lines.push("|---|---|---|---|---:|---|");
  const dep = report.deployment;
  lines.push(
    `| Website | ${mdEscape(dep.website?.url || report.config.webUrl)} | ${mdEscape(dep.website?.server || "n/a")} (${mdEscape(dep.website?.serverFlavor || "n/a")}) | ${mdEscape((dep.website?.dnsIps || []).join(", ") || "n/a")} | ${dep.website?.httpStatus ?? "—"} | **${mdEscape(dep.websiteBuild)}** — ${mdEscape(dep.website?.note || "")} |`
  );
  lines.push(
    `| Studio | ${mdEscape(report.config.studioUrl)} | ${mdEscape(dep.studio?.server || "n/a")} (${mdEscape(dep.studio?.serverFlavor || "n/a")}) | ${mdEscape((dep.studio?.dnsIps || []).join(", ") || "n/a")} | ${dep.studio?.httpStatus ?? "—"} | **${mdEscape(dep.studio?.status)}** — ${mdEscape(dep.studio?.note || "")} |`
  );
  lines.push(
    `| Partner app | ${mdEscape(report.config.appUrl)} | ${mdEscape(dep.app?.server || "n/a")} (${mdEscape(dep.app?.serverFlavor || "n/a")}) | ${mdEscape((dep.app?.dnsIps || []).join(", ") || "n/a")} | ${dep.app?.httpStatus ?? "—"} | **${mdEscape(dep.app?.classification)}** — ${mdEscape(dep.app?.note || "")} |`
  );
  lines.push(
    `| API | ${mdEscape(report.config.apiUrl)} | ${mdEscape(dep.api?.server || "n/a")} (${mdEscape(dep.api?.serverFlavor || "n/a")}) | ${mdEscape((dep.api?.dnsIps || []).join(", ") || "n/a")} | ${dep.api?.httpStatus ?? "—"} | Backend live API |`
  );
  lines.push("");
  if (dep.website?.signals) {
    const s = dep.website.signals;
    lines.push(
      `Website signals: partnerHasForm=${s.partnerHasForm}, hasAppCta=${s.hasAppCta}, workOrderStatus=${s.workOrderStatus}, studio3dRedirect=${s.studio3dRedirect}${s.studio3dLocation ? ` (${s.studio3dLocation})` : ""}`
    );
    lines.push("");
  }
  if (dep.app?.bundle) {
    const aj = dep.app.bundle.appDartJs || {};
    const ajText = aj.htmlFallback
      ? `HTTP ${aj.status} text/html SPA fallback ${aj.bytes} bytes (not a JS bundle; entry is main.dart.js)`
      : `HTTP ${aj.status} ${aj.contentType || "?"} ${aj.bytes || 0} bytes`;
    lines.push(
      `Partner app bundle: main.dart.js ${dep.app.bundle.bytes} bytes · Last-Modified ${dep.app.bundle.lastModified || "n/a"} · labels ${JSON.stringify(dep.app.bundle.featureCounts)} · app.dart.js ${ajText}`
    );
    lines.push("");
  }

  lines.push("## Summary");
  lines.push("");
  const s = report.summary;
  lines.push(
    `- Checks: **${s.total}** — pass ${s.pass}, fail **${s.fail}**, warn ${s.warn}, skip ${s.skip}, blocked ${s.blocked}`
  );
  lines.push(
    `- Result: **${s.fail === 0 ? "PASS (no code/integration failures)" : "FAIL"}** (blocked-by-key and offline checks do not fail the run)`
  );
  lines.push("");

  lines.push("## Integrations & config status");
  lines.push("");
  lines.push("| Integration | Status | Runtime configured | Required env names | Missing env names | Note |");
  lines.push("|---|---|---|---|---|---|");
  for (const item of report.integrations || []) {
    lines.push(
      `| ${mdEscape(item.name)} | **${item.status === "blocked" ? "BLOCKED" : "CONFIGURED"}** | ${item.runtimeConfigured === null ? "unknown" : item.runtimeConfigured} | ${mdEscape(item.requiredEnv.join(", "))} | ${mdEscape(item.missingEnv.join(", ") || "none")} | ${mdEscape(item.productNote)} ${mdEscape(item.detail)} |`
    );
  }
  if (!(report.integrations || []).length) lines.push("| — | — | — | — | — | No integration config data |");
  lines.push("");
  if (report.cloudRun?.names) {
    lines.push(`Cloud Run env var names (${report.cloudRun.service}, values never read): ${report.cloudRun.names.map((n) => `\`${n}\``).join(", ")}`);
    lines.push("");
  } else if (report.cloudRun?.error) {
    lines.push(`Cloud Run env names not read: ${mdEscape(report.cloudRun.error)} (integration status uses runtime configured flags).`);
    lines.push("");
  }

  lines.push("## Breakpoints (failed checks)");
  lines.push("");
  if (!report.breakpoints.length) {
    lines.push("No failed checks in this run.");
    lines.push("");
  } else {
    for (const b of report.breakpoints) {
      lines.push(`### ${b.rank}. \`${b.id}\` — ${b.name}`);
      lines.push(`- Area: ${b.area}`);
      lines.push(`- Expected: ${b.expected}`);
      lines.push(`- Actual: ${b.actual}`);
      lines.push(`- Detail: ${b.detail || "—"}`);
      lines.push(`- URL: ${b.url || "—"}`);
      lines.push(`- HTTP status: ${b.httpStatus ?? "—"}`);
      lines.push(`- Likely owner/component: ${b.owner}`);
      lines.push(`- Repro: \`${b.repro}\``);
      lines.push("");
    }
  }

  lines.push("## API contract mismatches");
  lines.push("");
  if (!report.contractMismatches.length) {
    lines.push("No API contract mismatches detected in the responses checked (status codes, JSON success flags and response array field names matched the documented contract).");
  } else {
    for (const m of report.contractMismatches) {
      lines.push(`- **${m.id}** — expected ${mdEscape(m.expected)}; actual ${mdEscape(m.actual)}; detail ${mdEscape(m.detail)} (${m.url || "no url"})`);
    }
  }
  lines.push("");

  lines.push("## All checks");
  lines.push("");
  const areas = [...AREA_ORDER, ...new Set(report.checks.map((c) => c.area).filter((a) => !AREA_ORDER.includes(a)))];
  for (const area of areas) {
    const areaChecks = report.checks.filter((c) => c.area === area);
    if (!areaChecks.length) continue;
    lines.push(`### ${area}`);
    lines.push("");
    lines.push("| Check | Status | HTTP | Actual | Detail | Owner |");
    lines.push("|---|---|---:|---|---|---|");
    for (const c of areaChecks) {
      lines.push(
        `| ${mdEscape(c.name)} (\`${mdEscape(c.id)}\`) | **${String(c.status).toUpperCase()}** | ${c.httpStatus ?? "—"} | ${mdEscape(c.actual)} | ${mdEscape(c.detail)} | ${mdEscape(c.owner || "—")} |`
      );
    }
    lines.push("");
  }

  lines.push("## Warnings, skips and blocked checks");
  lines.push("");
  const nonPass = report.checks.filter((c) => ["warn", "skip", "blocked"].includes(c.status));
  if (!nonPass.length) lines.push("None.");
  for (const c of nonPass) {
    lines.push(`- **${String(c.status).toUpperCase()}** \`${c.id}\`: ${mdEscape(c.actual)} — ${mdEscape(c.detail || "")}`);
  }
  lines.push("");
  if (report.screenshotCount) lines.push(`Screenshots of failed browser checks: ${report.screenshotCount} under \`automation/reports/screenshots/\` (gitignored).`);
  lines.push("");
  lines.push("## Notes");
  lines.push("");
  lines.push("- Statuses: PASS = verified; FAIL = real code/integration breakpoint (drives exit code 1); WARN = advisory (e.g. demo account not admin); SKIP = optional/browser/offline not run; BLOCKED = optional integration missing keys (DigiLocker/WhatsApp/Resend) — never a code failure.");
  lines.push("- No credentials, Firebase ID tokens or API keys are written to this report; sign-in uses env/backend `.env` values in memory only.");
  lines.push("- Deployment is checked at the timestamp above; DNS/deploy cutovers run in parallel, so old-Vercel vs new-MilesWeb state can change between runs.");
  lines.push("");
  return lines.join("\n");
}

/* -------------------------------------------------------------------------- */
/* Main                                                                       */
/* -------------------------------------------------------------------------- */

async function main() {
  const cfg = getConfig();
  ensureDir(REPORTS_DIR);
  const startedAt = Date.now();
  const generatedAt = new Date();
  const options = { noBrowser: NO_BROWSER, includeAi: INCLUDE_AI, offline: FORCE_OFFLINE };

  const offline = await detectOffline(cfg);
  let report;

  if (offline.offline) {
    const check = makeCheck({
      id: "integration-suite-offline",
      area: "harness",
      name: "Integration QA skipped (offline)",
      expected: "Network reachable",
      owner: "harness/network",
    });
    skip(check, "offline", offline.reason || "network offline");
    const checks = [check];
    const deployment = {
      capturedAt: new Date().toISOString(),
      capturedAtLocal: new Date().toString(),
      offline: true,
      domains: {},
      signals: {},
      websiteBuild: "offline-not-checked",
      website: null,
      studio: null,
      app: null,
      api: null,
    };
    report = {
      generatedAt: generatedAt.toISOString(),
      generatedAtLocal: generatedAt.toString(),
      durationMs: Date.now() - startedAt,
      options,
      offline,
      config: { webUrl: cfg.webUrl, studioUrl: cfg.studioUrl, appUrl: cfg.appUrl, apiUrl: cfg.apiUrl, adminUrl: cfg.adminUrl },
      browser: { launched: false, error: "offline run" },
      auth: { credentialsAvailable: Boolean(getDemoCredentials()), attempted: false, ok: false, reason: "offline" },
      deployment,
      summary: summarizeChecks(checks),
      integrations: [],
      cloudRun: { names: null, error: "offline" },
      runtime: {},
      breakpoints: [],
      contractMismatches: [],
      faults: [],
      checks,
    };
  } else {
    const ctx = {
      cfg,
      creds: getDemoCredentials(),
      token: null,
      auth: null,
      runtime: {},
      offline,
      deployment: await collectDeployment(cfg),
      studioReachable: false,
    };
    const checks = [];
    checks.push(...(await runBackendChecks(cfg, ctx)));
    checks.push(...(await runWebsiteHttpChecks(cfg, ctx)));

    const browserState = await launchBrowser(cfg);
    try {
      const stamp = timestampSlug();
      checks.push(...(await runWebsiteBrowserChecks(browserState, cfg, ctx, stamp)));
      checks.push(await runStudioHttpCheck(cfg, ctx));
      checks.push(...(await runStudioBrowserChecks(browserState, cfg, ctx, stamp)));
      checks.push(...(await runVendorAppChecks(browserState, cfg, ctx, stamp)));
      checks.push(await runAdminConsoleCheck(browserState, cfg, ctx, stamp));
    } finally {
      if (browserState.browser) await browserState.browser.close().catch(() => {});
    }

    checks.push(...runIntegrationConfigChecks(cfg, ctx));
    await refreshDeployment(cfg, ctx.deployment);
    finalizeDeployment(ctx.deployment, cfg, ctx);

    const summary = summarizeChecks(checks);
    const contractMismatches = checks
      .filter((c) => c.status === "fail" && (c.tags || []).includes("contract"))
      .map((c) => ({ id: c.id, name: c.name, expected: c.expected, actual: c.actual, detail: c.detail, url: c.url, httpStatus: c.httpStatus }));
    report = {
      generatedAt: generatedAt.toISOString(),
      generatedAtLocal: generatedAt.toString(),
      durationMs: Date.now() - startedAt,
      options,
      offline,
      config: {
        webUrl: cfg.webUrl,
        studioUrl: cfg.studioUrl,
        appUrl: cfg.appUrl,
        apiUrl: cfg.apiUrl,
        adminUrl: cfg.adminUrl,
        headless: cfg.headless,
      },
      browser: { launched: Boolean(browserState.browser), error: browserState.error },
      auth: ctx.auth,
      deployment: ctx.deployment,
      summary,
      integrations: ctx.integrationStatuses || [],
      cloudRun: ctx.cloudRun || { names: null, error: "not read" },
      runtime: ctx.runtime,
      breakpoints: [],
      contractMismatches,
      checks,
    };
    report.breakpoints = buildBreakpoints(checks);
    report.breakpoints = report.breakpoints.map((b, i) => ({ ...b, rank: i + 1 }));
    report.faults = buildIntegrationFaults(checks);
  }

  const screenshotCount = report.checks.filter((c) => c.screenshot).length;
  report.durationMs = report.durationMs || Date.now() - startedAt;
  report.screenshotCount = screenshotCount;

  const jsonPath = path.join(REPORTS_DIR, "integration-qa.json");
  const mdPath = path.join(REPORTS_DIR, "LATEST_INTEGRATION_QA.md");
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2));
  fs.writeFileSync(mdPath, renderMarkdown(report));

  const s = report.summary;
  console.log(
    `Integration QA complete: ${s.total} checks — pass ${s.pass}, fail ${s.fail}, warn ${s.warn}, skip ${s.skip}, blocked ${s.blocked}`
  );
  console.log(
    `Deployment: website=${report.deployment.websiteBuild || "n/a"}; studio=${report.deployment.studio?.status || "n/a"}; app=${report.deployment.app?.classification || "n/a"}`
  );
  for (const c of report.checks.filter((x) => x.status === "fail")) {
    console.log(` FAIL ${c.id}: ${c.actual}${c.detail ? ` — ${c.detail}` : ""}`);
  }
  for (const c of report.checks.filter((x) => x.status === "blocked")) {
    console.log(` BLOCKED ${c.id}: ${c.actual} — ${c.detail}`);
  }
  console.log(`Reports: ${path.relative(process.cwd(), mdPath)} , ${path.relative(process.cwd(), jsonPath)}`);
  process.exit(s.fail > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("Integration QA runner crashed:", redactSecrets(err?.stack || err?.message || String(err)));
  process.exit(2);
});
