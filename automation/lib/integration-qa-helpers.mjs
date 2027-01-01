/**
 * Pure helpers for the integration QA suite (automation/run-integration-qa.mjs).
 * No network access here so everything is unit-testable with `node --test`.
 */

export const THREE_D_MODES = ["none", "optional", "included"];

/** Live planning-fee tiers (config/planning_fees defaults; confirmed against API). */
export const PLANNING_FEE_TIERS = [
  { id: "tier1", eventValue: 100000, fee: 4999, mode: "none", tier: "tier_1", label: "Tier 1 (< ₹2,00,000)" },
  { id: "tier2", eventValue: 250000, fee: 9999, mode: "optional", tier: "tier_2", label: "Tier 2 (₹2,00,000 – under ₹5,00,000)" },
  { id: "tier3", eventValue: 600000, fee: 19999, mode: "included", tier: "tier_3", label: "Tier 3 (₹5,00,000+)" },
];

export const PLANNING_FEE_BOUNDARIES = [
  { eventValue: 199999, fee: 4999, mode: "none", tier: "tier_1" },
  { eventValue: 200000, fee: 9999, mode: "optional", tier: "tier_2" },
  { eventValue: 499999, fee: 9999, mode: "optional", tier: "tier_2" },
  { eventValue: 500000, fee: 19999, mode: "included", tier: "tier_3" },
];

/** Expected integration env names / runtime signals (names only, never values). */
export const INTEGRATION_DEFS = [
  {
    id: "digilocker",
    name: "DigiLocker partner KYC",
    requiredEnv: ["DIGILOCKER_CLIENT_ID", "DIGILOCKER_CLIENT_SECRET", "DIGILOCKER_REDIRECT_URI"],
    optionalEnv: [
      "DIGILOCKER_AUTH_URL",
      "DIGILOCKER_TOKEN_URL",
      "DIGILOCKER_USER_URL",
      "DIGILOCKER_DOCS_URL",
    ],
    runtimeKey: "digilocker",
    productNote: "Coming soon by product decision (DigiLocker UI/keys pending; not a code bug).",
    owner: "product + ops (DigiLocker keys pending)",
  },
  {
    id: "whatsapp",
    name: "WhatsApp outbox messaging",
    requiredEnv: ["WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"],
    optionalEnv: [],
    runtimeKey: "whatsapp",
    productNote: "Outbox channel is disabled until WhatsApp Cloud API keys are configured (records are skipped, not failed).",
    owner: "ops/deployment (WhatsApp keys pending)",
  },
  {
    id: "email",
    name: "Email notifications (Resend)",
    requiredEnv: ["RESEND_API_KEY", "EMAIL_FROM"],
    optionalEnv: ["NOTIFICATION_EMAIL_FROM"],
    altFromEnv: ["NOTIFICATION_EMAIL_FROM"],
    runtimeKey: "email",
    productNote: "Email channel uses the Resend onboarding sender fallback when keys are absent (records are skipped, not failed).",
    owner: "ops/deployment (Resend keys pending)",
  },
];

export function summarizeChecks(checks) {
  const summary = { total: checks.length, pass: 0, fail: 0, warn: 0, skip: 0, blocked: 0 };
  for (const c of checks) {
    summary[c.status] = (summary[c.status] || 0) + 1;
  }
  return summary;
}

/** Validate a planning-fee JSON response against expected tier fields. Returns error list. */
export function validatePlanningFeeBody(expected, body) {
  const errors = [];
  if (!body || typeof body !== "object") return ["response is not a JSON object"];
  if (body.success !== true) errors.push(`success=${body.success}`);
  if (Number(body.planningFee) !== expected.fee) {
    errors.push(`planningFee=${body.planningFee} (expected ${expected.fee})`);
  }
  if (body.threeDMode !== expected.mode) {
    errors.push(`threeDMode=${body.threeDMode} (expected ${expected.mode})`);
  }
  if (expected.tier && body.tier !== expected.tier) {
    errors.push(`tier=${body.tier} (expected ${expected.tier})`);
  }
  return errors;
}

export function validatePackagesResponse(json) {
  const errors = [];
  if (!json || typeof json !== "object") return { errors: ["response is not JSON"], packages: [] };
  const packages = Array.isArray(json.packages) ? json.packages : [];
  if (json.success !== true) errors.push(`success=${json.success}`);
  if (packages.length === 0) {
    errors.push("packages array is missing or empty");
    return { errors, packages };
  }
  for (const p of packages) {
    const id = p?.packageId || p?.id || "?";
    if (!p || typeof p.planningFee !== "number") errors.push(`${id}: planningFee missing/not number`);
    if (!p || typeof p.threeDMode !== "string") errors.push(`${id}: threeDMode missing/not string`);
    else if (!THREE_D_MODES.includes(p.threeDMode)) errors.push(`${id}: threeDMode=${p.threeDMode} not in ${THREE_D_MODES.join("/")}`);
  }
  return { errors, packages };
}

export function validateCategoriesResponse(json) {
  const errors = [];
  const categories = Array.isArray(json?.categories) ? json.categories : [];
  if (!json || json.success !== true) errors.push(`success=${json?.success}`);
  if (categories.length === 0) errors.push("categories array is missing or empty");
  for (const c of categories) {
    if (!c || !c.id || !c.name) {
      errors.push(`category missing id/name: ${JSON.stringify(c).slice(0, 80)}`);
      break;
    }
  }
  return { errors, categories };
}

export function validateSuggestionsResponse(json, limit = 5) {
  const errors = [];
  const items = json?.items;
  if (!json || json.success !== true) errors.push(`success=${json?.success}`);
  if (!Array.isArray(items)) {
    errors.push("items array is missing");
    return { errors, items: [] };
  }
  if (items.length > limit) errors.push(`${items.length} items returned (limit ${limit} exceeded)`);
  for (const it of items) {
    if (!it || it.verified !== true) errors.push(`id=${it?.id}: verified=${it?.verified}`);
    if (it?.approvalStatus !== undefined && it.approvalStatus !== "approved") {
      errors.push(`id=${it?.id}: approvalStatus=${it.approvalStatus}`);
    }
    if (it?.status !== undefined && it.status !== "active") {
      errors.push(`id=${it?.id}: status=${it.status}`);
    }
  }
  return { errors, items };
}

export function validatePartnerPage(info) {
  const failures = [];
  const controls =
    (info.forms || 0) + (info.inputs || 0) + (info.textareas || 0) + (info.selects || 0);
  if (controls !== 0) {
    failures.push(
      `${controls} form control element(s) (form=${info.forms || 0}, input=${info.inputs || 0}, textarea=${info.textareas || 0}, select=${info.selects || 0})`
    );
  }
  if ((info.appLinks || 0) < 1) failures.push("no CTA link to app.eventalogy.com");
  if ((info.sections || 0) < 1 && (info.headings || 0) < 2) failures.push("no sections/headings");
  if (!info.faq) failures.push("FAQ section/text not found");
  return failures;
}

export function classifyServerFlavor(headers = {}) {
  const get = (name) => {
    for (const [k, v] of Object.entries(headers || {})) {
      if (k.toLowerCase() === name) return String(v || "");
    }
    return "";
  };
  const server = get("server").toLowerCase();
  if (get("x-vercel-id") || get("x-vercel-cache") || server.includes("vercel")) return "vercel";
  if (server.includes("litespeed")) return "milesweb-litespeed";
  if (server.includes("google frontend")) return "google-cloud-run";
  if (server.includes("cloudflare")) return "cloudflare";
  return server ? `other:${server}` : "unknown";
}

export function classifyWebsiteBuild({ serverFlavor, partnerHasForm, hasAppCta, workOrderStatus, studio3dRedirect }) {
  const newSignals = [
    partnerHasForm === false,
    hasAppCta === true,
    workOrderStatus === 200,
    studio3dRedirect === true,
  ].filter(Boolean).length;
  const host = serverFlavor === "vercel" ? "vercel" : serverFlavor === "milesweb-litespeed" ? "milesweb" : serverFlavor || "unknown";
  if (newSignals >= 3) return `new-build-on-${host}`;
  if (newSignals <= 1) return `old-build-on-${host}`;
  return `mixed-build-on-${host}`;
}

/** Parse env var names from `gcloud run services describe --format=yaml(...env[].name)`. */
export function parseGcloudEnvNames(yamlText) {
  const names = [];
  for (const line of String(yamlText || "").split(/\r?\n/)) {
    const m = line.match(/^\s*-\s*name:\s*([A-Za-z0-9_]+)\s*$/);
    if (m && !names.includes(m[1])) names.push(m[1]);
  }
  return names;
}

/**
 * Evaluate optional integrations from (a) Cloud Run env var names (names only) and
 * (b) runtime configured flags from API responses. Missing keys => status "blocked",
 * never a code failure.
 */
export function evaluateIntegrations({ envNames = null, runtime = {} } = {}) {
  const envSet = Array.isArray(envNames) ? new Set(envNames) : null;
  return INTEGRATION_DEFS.map((def) => {
    const presentEnv = envSet ? def.requiredEnv.filter((n) => envSet.has(n)) : [];
    let missingEnv = [];
    if (envSet) {
      if (def.id === "email") {
        if (!envSet.has("RESEND_API_KEY")) missingEnv.push("RESEND_API_KEY");
        const hasFrom = envSet.has("EMAIL_FROM") || envSet.has("NOTIFICATION_EMAIL_FROM");
        if (!hasFrom) missingEnv.push("EMAIL_FROM (or NOTIFICATION_EMAIL_FROM)");
      } else {
        missingEnv = def.requiredEnv.filter((n) => !envSet.has(n));
      }
    }
    const runtimeVal = runtime?.[def.runtimeKey];
    const runtimeConfigured = typeof runtimeVal === "boolean" ? runtimeVal : null;
    let status = "blocked";
    if (runtimeConfigured === true && missingEnv.length === 0) status = "configured";
    const reasons = [];
    if (missingEnv.length) reasons.push(`missing env names: ${missingEnv.join(", ")}`);
    if (runtimeConfigured === false) reasons.push(`runtime reports configured:false`);
    if (runtimeConfigured === true && missingEnv.length) {
      reasons.push("runtime reports configured:true but Cloud Run env names do not show the required keys");
    }
    if (!reasons.length) reasons.push("runtime flags not observed");
    return {
      id: def.id,
      name: def.name,
      status,
      requiredEnv: def.requiredEnv,
      optionalEnv: def.optionalEnv || [],
      presentEnv: envSet ? presentEnv : [],
      missingEnv: envSet ? missingEnv : def.requiredEnv.slice(),
      runtimeConfigured,
      envSource: envSet ? "gcloud-cloud-run" : "runtime-flags-only",
      productNote: def.productNote,
      owner: def.owner,
      detail: reasons.join("; "),
    };
  });
}

export function isTlsError(message) {
  return /DEPTH_ZERO_SELF_SIGNED_CERT|SELF_SIGNED_CERT|CERT_|UNABLE_TO_VERIFY_LEAF_SIGNATURE|ERR_TLS_CERT|ERR_CERT|SEC_E_UNTRUSTED_ROOT|self-signed certificate|certificate/i.test(
    String(message || "")
  );
}

export function scan3DExportLinks(links = [], text = "") {
  const hits = [];
  for (const link of links) {
    if (/(\.glb|\.gltf)(\?|$)/i.test(link) || /\/export\b/i.test(link)) hits.push(`link:${link}`);
  }
  if (/(export\s+glb|export\s+3d|download\s+3d|download\s+glb|\.glb\b|\.gltf\b)/i.test(text)) {
    hits.push("text mentions 3D export/download");
  }
  return hits;
}

export function bundleFeatureCounts(jsText, features = []) {
  const out = {};
  for (const feature of features) {
    const escaped = feature.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out[feature] = (String(jsText || "").match(new RegExp(escaped, "g")) || []).length;
  }
  return out;
}

/** Detect dev-only API base URLs baked into a production Flutter web bundle. */
export function analyzeBundleApiBase(jsText) {
  const text = String(jsText || "");
  const matches = [...text.matchAll(/http:\/\/(?:127\.0\.0\.1|localhost):3000([^"'`\s\\]{0,80})/g)].map((m) => m[1] || "");
  const uniqueEndpoints = [...new Set(matches.filter(Boolean))].slice(0, 25);
  const apiProdCount = (text.match(/https?:\/\/api\.eventalogy\.com/g) || []).length;
  return {
    localhostCount: matches.length,
    uniqueLocalhostEndpoints: uniqueEndpoints,
    apiProdCount,
  };
}

const CHECK_FIX_FILES = {
  "web-partner": ["public website /partner page source", "hosting/deployment build (old Vercel vs new MilesWeb build)"],
  "web-workorder-share": ["public website /work-order/[token] viewer", "hosting/deployment routing or website API proxy"],
  "web-studio-3d-redirect": ["public website middleware/next config (/studio/3d redirect)"],
  "web-studio-3d-no-export-links": ["studio web app 3D route gating", "hosting/deployment (studio host)"],
  "web-api-studio-proxy-noauth": ["website/api/studio proxy route"],
  "studio-http": ["hosting/DNS cutover for studio.eventalogy.com (TLS + app serving)", "automation/run-integration-qa.mjs"],
  "studio-login-gate": ["studio web app login gate", "hosting/DNS cutover for studio.eventalogy.com"],
  "studio-login-page": ["studio web app login page"],
  "studio-e2e-login": ["studio web app + Firebase auth"],
  "app-loads": ["partner app Flutter web deployment (app.eventalogy.com)"],
  "app-bundle-labels": ["partner app Flutter build (main.dart.js) and deployment"],
  "app-api-base": [
    "eventology_app/lib/core/config/api_config.dart",
    "partner app Flutter web build/deploy (--dart-define API base URL) - out of auto-fix worktree scope, use handoff prompt",
  ],
  "admin-console": ["admin console deployment / in-app admin tabs"],
};

/** Convert failing/warning checks into actionable fault records (used by run-automation/feedback-loop). */
export function buildIntegrationFaults(checks) {
  const faults = [];
  for (const c of checks || []) {
    if (c.status !== "fail" && c.status !== "warn") continue;
    const code = `INTEGRATION_${String(c.id || c.name || "CHECK")
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")}`;
    const files = CHECK_FIX_FILES[c.id] || (/(^|-)api-|^web-proxy-/.test(String(c.id)) ? ["eventology_backend/src"] : ["automation/run-integration-qa.mjs"]);
    const recommendation = `${c.detail || c.actual}. Likely owner: ${c.owner || "see check"}. ${files.some((f) => /website|studio|partner app|hosting|eventology_app/i.test(f)) ? "If the fix belongs to the website/Studio/Flutter repo or hosting, write a handoff prompt instead of editing out-of-scope files." : "Fix and add/update the regression check in automation/run-integration-qa.mjs."}`;
    faults.push({
      code,
      severity: c.status === "fail" ? "error" : "warning",
      category: "integrationQa",
      count: 1,
      id: c.id,
      name: c.name,
      owner: c.owner || null,
      benchmarks: [c.id],
      sampleMessages: [`${c.name}: expected ${c.expected}; actual ${c.actual}${c.detail ? ` - ${c.detail}` : ""}`],
      recommendation,
      files,
      url: c.url || null,
    });
  }
  return faults;
}

/** Turn failed checks into a prioritised breakpoint list for the report. */
export function buildBreakpoints(checks) {
  return checks
    .filter((c) => c.status === "fail")
    .map((c, i) => ({
      rank: i + 1,
      id: c.id,
      area: c.area,
      name: c.name,
      expected: c.expected,
      actual: c.actual,
      detail: c.detail || "",
      url: c.url || "",
      httpStatus: c.httpStatus ?? null,
      owner: c.owner || "unassigned",
      repro: c.repro || (c.url ? `curl -i "${c.url}"` : ""),
    }));
}
