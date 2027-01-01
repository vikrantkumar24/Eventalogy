import test from "node:test";
import assert from "node:assert/strict";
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
} from "../lib/integration-qa-helpers.mjs";

test("summarizeChecks counts every status", () => {
  const summary = summarizeChecks([
    { status: "pass" },
    { status: "pass" },
    { status: "fail" },
    { status: "warn" },
    { status: "skip" },
    { status: "blocked" },
  ]);
  assert.deepEqual(summary, { total: 6, pass: 2, fail: 1, warn: 1, skip: 1, blocked: 1 });
});

test("planning fee tiers cover 4999/none, 9999/optional, 19999/included", () => {
  assert.deepEqual(
    PLANNING_FEE_TIERS.map((t) => [t.fee, t.mode]),
    [
      [4999, "none"],
      [9999, "optional"],
      [19999, "included"],
    ]
  );
  assert.equal(PLANNING_FEE_BOUNDARIES[0].eventValue, 199999);
  assert.equal(PLANNING_FEE_BOUNDARIES[1].eventValue, 200000);
});

test("validatePlanningFeeBody accepts matching tier and reports mismatches", () => {
  const tier = PLANNING_FEE_TIERS[1];
  assert.deepEqual(
    validatePlanningFeeBody(tier, { success: true, planningFee: 9999, threeDMode: "optional", tier: "tier_2" }),
    []
  );
  const errors = validatePlanningFeeBody(tier, { success: true, planningFee: 4999, threeDMode: "none", tier: "tier_1" });
  assert.equal(errors.length, 3);
  assert.match(errors.join(" "), /planningFee=4999/);
  assert.match(errors.join(" "), /threeDMode=none/);
  assert.match(errors.join(" "), /tier=tier_1/);
  assert.deepEqual(validatePlanningFeeBody(tier, null), ["response is not a JSON object"]);
});

test("validatePackagesResponse requires planningFee + valid threeDMode on every package", () => {
  const ok = validatePackagesResponse({
    success: true,
    packages: [{ packageId: "a", planningFee: 4999, threeDMode: "none" }],
  });
  assert.deepEqual(ok.errors, []);
  const bad = validatePackagesResponse({
    success: true,
    packages: [
      { packageId: "a", planningFee: "free", threeDMode: "none" },
      { packageId: "b", planningFee: 9999, threeDMode: "sometimes" },
      { packageId: "c", planningFee: 9999 },
    ],
  });
  assert.equal(bad.errors.length, 3);
  assert.match(bad.errors.join(" | "), /a: planningFee missing/);
  assert.match(bad.errors.join(" | "), /b: threeDMode=sometimes/);
  assert.match(bad.errors.join(" | "), /c: threeDMode missing/);
  assert.ok(validatePackagesResponse({ success: true, packages: [] }).errors.length > 0);
});

test("validateCategoriesResponse requires non-empty id/name categories", () => {
  assert.deepEqual(validateCategoriesResponse({ success: true, categories: [{ id: "c1", name: "Catering" }] }).errors, []);
  assert.ok(validateCategoriesResponse({ success: true, categories: [] }).errors.length > 0);
  assert.ok(validateCategoriesResponse({ success: true, categories: [{ id: "c1" }] }).errors.length > 0);
});

test("validateSuggestionsResponse enforces verified + approved + active + limit", () => {
  assert.deepEqual(validateSuggestionsResponse({ success: true, items: [] }, 5).errors, []);
  assert.deepEqual(
    validateSuggestionsResponse(
      { success: true, items: [{ id: "v1", verified: true, approvalStatus: "approved", status: "active" }] },
      5
    ).errors,
    []
  );
  const bad = validateSuggestionsResponse(
    {
      success: true,
      items: [
        { id: "v1", verified: false, approvalStatus: "draft", status: "active" },
        { id: "v2", verified: true, approvalStatus: "approved", status: "inactive" },
      ],
    },
    1
  );
  const joined = bad.errors.join(" | ");
  assert.match(joined, /limit 1 exceeded/);
  assert.match(joined, /v1: verified=false/);
  assert.match(joined, /v1: approvalStatus=draft/);
  assert.match(joined, /v2: status=inactive/);
});

test("validatePartnerPage flags form controls, missing CTA, missing FAQ", () => {
  const clean = validatePartnerPage({
    forms: 0,
    inputs: 0,
    textareas: 0,
    selects: 0,
    appLinks: 2,
    sections: 3,
    headings: 5,
    faq: true,
  });
  assert.deepEqual(clean, []);
  const failures = validatePartnerPage({
    forms: 1,
    inputs: 6,
    textareas: 0,
    selects: 0,
    appLinks: 0,
    sections: 0,
    headings: 1,
    faq: false,
  });
  assert.equal(failures.length, 4);
  assert.match(failures.join(" | "), /form control/);
  assert.match(failures.join(" | "), /app\.eventalogy\.com/);
  assert.match(failures.join(" | "), /sections\/headings/);
  assert.match(failures.join(" | "), /FAQ/);
});

test("classifyServerFlavor distinguishes Vercel, LiteSpeed/MilesWeb and Google Frontend", () => {
  assert.equal(classifyServerFlavor({ server: "Vercel", "x-vercel-id": "abc" }), "vercel");
  assert.equal(classifyServerFlavor({ server: "LiteSpeed" }), "milesweb-litespeed");
  assert.equal(classifyServerFlavor({ Server: "Google Frontend" }), "google-cloud-run");
  assert.equal(classifyServerFlavor({}), "unknown");
});

test("classifyWebsiteBuild detects old Vercel vs new Vercel/MilesWeb builds", () => {
  assert.equal(
    classifyWebsiteBuild({
      serverFlavor: "vercel",
      partnerHasForm: true,
      hasAppCta: false,
      workOrderStatus: 404,
      studio3dRedirect: false,
    }),
    "old-build-on-vercel"
  );
  assert.equal(
    classifyWebsiteBuild({
      serverFlavor: "vercel",
      partnerHasForm: false,
      hasAppCta: true,
      workOrderStatus: 200,
      studio3dRedirect: true,
    }),
    "new-build-on-vercel"
  );
  assert.equal(
    classifyWebsiteBuild({
      serverFlavor: "milesweb-litespeed",
      partnerHasForm: false,
      hasAppCta: true,
      workOrderStatus: 200,
      studio3dRedirect: true,
    }),
    "new-build-on-milesweb"
  );
  assert.equal(
    classifyWebsiteBuild({
      serverFlavor: "vercel",
      partnerHasForm: false,
      hasAppCta: true,
      workOrderStatus: 404,
      studio3dRedirect: false,
    }),
    "mixed-build-on-vercel"
  );
});

test("parseGcloudEnvNames reads names only from yaml env list", () => {
  const yaml = `spec:
  template:
    spec:
      containers:
      - env:
        - name: NODE_ENV
        - name: RESEND_API_KEY
        - name: EMAIL_FROM
`;
  assert.deepEqual(parseGcloudEnvNames(yaml), ["NODE_ENV", "RESEND_API_KEY", "EMAIL_FROM"]);
  assert.deepEqual(parseGcloudEnvNames(""), []);
});

test("evaluateIntegrations marks missing optional keys as blocked with exact env names", () => {
  const envNames = ["NODE_ENV", "FIREBASE_API_KEY", "OPENROUTER_API_KEY"];
  const results = evaluateIntegrations({
    envNames,
    runtime: { digilocker: false, whatsapp: false, email: false },
  });
  const byId = Object.fromEntries(results.map((r) => [r.id, r]));
  assert.equal(byId.digilocker.status, "blocked");
  assert.deepEqual(byId.digilocker.missingEnv, [
    "DIGILOCKER_CLIENT_ID",
    "DIGILOCKER_CLIENT_SECRET",
    "DIGILOCKER_REDIRECT_URI",
  ]);
  assert.equal(byId.whatsapp.status, "blocked");
  assert.deepEqual(byId.whatsapp.missingEnv, ["WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"]);
  assert.equal(byId.email.status, "blocked");
  assert.deepEqual(byId.email.missingEnv, ["RESEND_API_KEY", "EMAIL_FROM (or NOTIFICATION_EMAIL_FROM)"]);
  assert.match(byId.digilocker.productNote, /Coming soon/i);
});

test("evaluateIntegrations accepts NOTIFICATION_EMAIL_FROM fallback and configured status", () => {
  const results = evaluateIntegrations({
    envNames: [
      "DIGILOCKER_CLIENT_ID",
      "DIGILOCKER_CLIENT_SECRET",
      "DIGILOCKER_REDIRECT_URI",
      "WHATSAPP_ACCESS_TOKEN",
      "WHATSAPP_PHONE_NUMBER_ID",
      "RESEND_API_KEY",
      "NOTIFICATION_EMAIL_FROM",
    ],
    runtime: { digilocker: true, whatsapp: true, email: true },
  });
  for (const item of results) assert.equal(item.status, "configured", `${item.id}: ${item.detail}`);
  const partial = evaluateIntegrations({
    envNames: ["RESEND_API_KEY"],
    runtime: { email: false },
  }).find((r) => r.id === "email");
  assert.equal(partial.status, "blocked");
  assert.match(partial.missingEnv.join(","), /EMAIL_FROM/);
  assert.equal(partial.envSource, "gcloud-cloud-run");
});

test("isTlsError detects certificate errors but not plain DNS failures", () => {
  assert.equal(isTlsError("fetch failed (DEPTH_ZERO_SELF_SIGNED_CERT self-signed certificate)"), true);
  assert.equal(isTlsError("schannel: SEC_E_UNTRUSTED_ROOT certificate chain"), true);
  assert.equal(isTlsError("fetch failed (ENOTFOUND getaddrinfo ENOTFOUND)"), false);
});

test("scan3DExportLinks finds glb/gltf/export links and text mentions", () => {
  assert.deepEqual(scan3DExportLinks(["/login", "/planner"], "Sign in to continue"), []);
  const hits = scan3DExportLinks(["https://cdn.example.com/stage.glb", "/api/export/plan.gltf"], "Export GLB");
  assert.equal(hits.length, 3);
});

test("bundleFeatureCounts counts expected labels", () => {
  const counts = bundleFeatureCounts("xx DigiLocker yy DigiLocker zz Work Orders Inventory Onboarding", [
    "DigiLocker",
    "Work Orders",
    "Inventory",
    "Onboarding",
    "COMING SOON",
  ]);
  assert.deepEqual(counts, {
    DigiLocker: 2,
    "Work Orders": 1,
    Inventory: 1,
    Onboarding: 1,
    "COMING SOON": 0,
  });
});

test("analyzeBundleApiBase detects localhost API bases baked into production bundle", () => {
  const bad = analyzeBundleApiBase(
    'x="http://127.0.0.1:3000/api/public/image?url="; y="http://127.0.0.1:3000/api/agent"; z="http://127.0.0.1:3000/api/agent"'
  );
  assert.equal(bad.localhostCount, 3);
  assert.equal(bad.apiProdCount, 0);
  assert.deepEqual(bad.uniqueLocalhostEndpoints.slice().sort(), ["/api/agent", "/api/public/image?url="]);
  const good = analyzeBundleApiBase('const api="https://api.eventalogy.com"; fetch(api+"/api/health")');
  assert.equal(good.localhostCount, 0);
  assert.equal(good.apiProdCount, 1);
});

test("buildIntegrationFaults emits actionable faults for fail/warn checks only", () => {
  const faults = buildIntegrationFaults([
    { id: "api-health", status: "pass" },
    {
      id: "app-api-base",
      name: "Partner app bundle API base",
      status: "fail",
      expected: "prod API",
      actual: "44 localhost refs",
      detail: "build missing --dart-define",
      owner: "partner app build",
      url: "https://app.eventalogy.com/main.dart.js",
    },
    {
      id: "api-auth-admin-partners",
      name: "Admin list",
      status: "warn",
      expected: "200",
      actual: "403",
      detail: "not admin",
      owner: "demo account",
    },
  ]);
  assert.equal(faults.length, 2);
  assert.equal(faults[0].code, "INTEGRATION_APP_API_BASE");
  assert.equal(faults[0].severity, "error");
  assert.ok(faults[0].files.some((f) => /api_config\.dart/.test(f)));
  assert.match(faults[0].recommendation, /partner app build/);
  assert.equal(faults[1].severity, "warning");
  assert.equal(faults[1].code, "INTEGRATION_API_AUTH_ADMIN_PARTNERS");
});

test("buildBreakpoints includes only failed checks with owner and repro", () => {
  const breakpoints = buildBreakpoints([
    { id: "a", area: "api", name: "A", status: "pass", owner: "x" },
    {
      id: "studio-http",
      area: "studio",
      name: "Studio",
      status: "fail",
      expected: "HTTP 200",
      actual: "HTTP 404",
      detail: "not served",
      url: "https://studio.eventalogy.com",
      httpStatus: 404,
      owner: "hosting",
      repro: 'curl -i "https://studio.eventalogy.com"',
    },
  ]);
  assert.equal(breakpoints.length, 1);
  assert.equal(breakpoints[0].id, "studio-http");
  assert.equal(breakpoints[0].rank, 1);
  assert.equal(breakpoints[0].owner, "hosting");
  assert.match(breakpoints[0].repro, /curl/);
});
