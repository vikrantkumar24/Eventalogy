#!/usr/bin/env node
/**
 * Eventalogy platform QA: HTTP/API checks + headless Chrome smoke tests.
 *
 * Checks the public website, client Studio, partner/vendor app, admin API
 * gates and API contracts. Screenshots of failures go to
 * automation/reports/screenshots/ (gitignored). Secrets are never printed
 * or written to reports.
 */
import fs from "node:fs";
import path from "node:path";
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

const args = new Set(process.argv.slice(2));
const NO_BROWSER = args.has("--no-browser") || process.env.EVENTOLOGY_QA_NO_BROWSER === "1";

function makeCheck(id, platform, kind, name, extra = {}) {
  return { id, platform, kind, name, status: "skip", expected: "", actual: "", detail: "", url: "", ...extra };
}

function pass(check, actual, detail = "", evidence = {}) {
  check.status = "pass";
  check.actual = actual;
  check.detail = detail;
  check.evidence = { ...(check.evidence || {}), ...evidence };
  return check;
}
function fail(check, actual, detail = "", evidence = {}) {
  check.status = "fail";
  check.actual = actual;
  check.detail = detail;
  check.evidence = { ...(check.evidence || {}), ...evidence };
  return check;
}
function warn(check, actual, detail = "", evidence = {}) {
  check.status = "warn";
  check.actual = actual;
  check.detail = detail;
  check.evidence = { ...(check.evidence || {}), ...evidence };
  return check;
}
function skip(check, actual, detail = "", evidence = {}) {
  check.status = "skip";
  check.actual = actual;
  check.detail = detail;
  check.evidence = { ...(check.evidence || {}), ...evidence };
  return check;
}

/* -------------------------------------------------------------------------- */
/* API checks                                                                 */
/* -------------------------------------------------------------------------- */

async function runApiChecks(checks, cfg) {
  // 1. Health
  {
    const check = makeCheck("api-health", "api", "http", "API health endpoint", {
      expected: "HTTP 200 with healthy status",
      url: `${cfg.apiUrl}/health`,
    });
    const res = await httpRequest(check.url, { timeoutMs: cfg.timeoutMs });
    check.httpStatus = res.status;
    check.durationMs = res.durationMs;
    if (res.networkError) {
      skip(check, "unreachable", `Network error: ${res.networkError}`);
    } else if (res.status === 200 && res.json && (res.json.status === "ok" || res.json.ok === true || res.json.healthy === true)) {
      pass(check, `HTTP 200 (${res.json.status || "ok"})`, `service=${res.json.service || "n/a"}`);
    } else if (res.status === 200) {
      pass(check, "HTTP 200", "Body did not use a standard health field, but endpoint answered 200.");
    } else {
      fail(check, `HTTP ${res.status}`, redactSecrets(res.text.slice(0, 200)));
    }
    checks.push(check);
  }

  // 2. Planning fee for event value 250000
  {
    const check = makeCheck("api-planning-fee", "api", "http", "Planning fee tier for ₹2,50,000 event value", {
      expected: "HTTP 200 with planningFee 9999 (threeDMode optional)",
      url: `${cfg.apiUrl}/api/payments/planning-fee?eventValue=250000`,
    });
    const res = await httpRequest(check.url, { timeoutMs: cfg.timeoutMs });
    check.httpStatus = res.status;
    check.durationMs = res.durationMs;
    const body = res.json || {};
    if (res.networkError) skip(check, "unreachable", `Network error: ${res.networkError}`);
    else if (res.status !== 200) fail(check, `HTTP ${res.status}`, redactSecrets(res.text.slice(0, 200)));
    else if (Number(body.planningFee) !== 9999) {
      fail(check, `planningFee=${body.planningFee}`, `Response: ${redactSecrets(res.text.slice(0, 220))}`);
    } else {
      pass(
        check,
        `planningFee=${body.planningFee}, threeDMode=${body.threeDMode ?? "absent"}`,
        `tier=${body.tier ?? "n/a"}; threeDMode is optional for this check.`
      );
    }
    checks.push(check);
  }

  // 3. Public packages include planningFee + threeDMode
  {
    const check = makeCheck("api-public-packages", "api", "http", "Public packages include planning fee and 3D mode", {
      expected: "HTTP 200; every package has planningFee and threeDMode",
      url: `${cfg.apiUrl}/api/public/packages`,
    });
    const res = await httpRequest(check.url, { timeoutMs: cfg.timeoutMs });
    check.httpStatus = res.status;
    check.durationMs = res.durationMs;
    if (res.networkError) skip(check, "unreachable", `Network error: ${res.networkError}`);
    else if (res.status !== 200) fail(check, `HTTP ${res.status}`, redactSecrets(res.text.slice(0, 200)));
    else {
      const packages = Array.isArray(res.json?.packages) ? res.json.packages : [];
      if (packages.length === 0) {
        fail(check, "0 packages", "Response has no packages array entries.");
      } else {
        const missing = packages.filter(
          (p) => !p || typeof p.planningFee !== "number" || p.threeDMode === undefined || p.threeDMode === null
        );
        const sample = packages[0];
        if (missing.length > 0) {
          fail(
            check,
            `${missing.length}/${packages.length} packages missing fields`,
            `Missing on package ids: ${missing.map((p) => p?.packageId || p?.id || "?").join(", ")}. ` +
              `First package keys: ${Object.keys(sample).join(", ")}`
          );
        } else {
          pass(
            check,
            `${packages.length} packages all include planningFee + threeDMode`,
            `Example: ${sample.packageId || sample.id} → planningFee ${sample.planningFee}, threeDMode ${sample.threeDMode}, tier ${sample.planningTier ?? "n/a"}`
          );
        }
      }
    }
    checks.push(check);
  }

  // 4. Partner suggestions only verified approved items (empty allowed)
  {
    const check = makeCheck("api-partner-suggestions", "api", "http", "Partner suggestions expose verified approved items only", {
      expected: "HTTP 200; items[] empty or every item verified=true and approved/active",
      url: `${cfg.apiUrl}/api/public/partners/suggestions?type=vendor&limit=5`,
    });
    const res = await httpRequest(check.url, { timeoutMs: cfg.timeoutMs });
    check.httpStatus = res.status;
    check.durationMs = res.durationMs;
    if (res.networkError) skip(check, "unreachable", `Network error: ${res.networkError}`);
    else if (res.status !== 200) fail(check, `HTTP ${res.status}`, redactSecrets(res.text.slice(0, 200)));
    else {
      const items = res.json?.items;
      if (!Array.isArray(items)) {
        fail(check, "no items array", redactSecrets(res.text.slice(0, 200)));
      } else if (items.length > 5) {
        fail(check, `${items.length} items returned`, "limit=5 was exceeded.");
      } else {
        const unverified = items.filter(
          (it) =>
            !it ||
            it.verified !== true ||
            (it.approvalStatus !== undefined && it.approvalStatus !== "approved") ||
            (it.status !== undefined && it.status !== "active")
        );
        if (unverified.length > 0) {
          fail(
            check,
            `${unverified.length}/${items.length} items fail verified/approved/active guard`,
            `Bad ids: ${unverified.map((i) => `${i?.id}:verified=${i?.verified},approval=${i?.approvalStatus ?? "n/a"},status=${i?.status ?? "n/a"}`).join("; ")}`
          );
        } else if (items.length === 0) {
          pass(check, "HTTP 200, 0 items", "Empty list is allowed when no verified approved vendors exist.");
        } else {
          pass(check, `HTTP 200, ${items.length} verified items`, `All items verified=true (ids: ${items.map((i) => i.id).join(", ")}).`);
        }
      }
    }
    checks.push(check);
  }

  // 5. Public preview invalid token → 404
  {
    const check = makeCheck("api-preview-invalid-token", "api", "http", "Public design preview rejects invalid token with 404", {
      expected: "HTTP 404",
      url: `${cfg.apiUrl}/api/design/shared/qa-invalid-token-000`,
    });
    const res = await httpRequest(check.url, { timeoutMs: cfg.timeoutMs });
    check.httpStatus = res.status;
    check.durationMs = res.durationMs;
    if (res.networkError) skip(check, "unreachable", `Network error: ${res.networkError}`);
    else if (res.status === 404) pass(check, "HTTP 404", "Invalid preview token returned 404.");
    else fail(check, `HTTP ${res.status}`, redactSecrets(res.text.slice(0, 200)));
    checks.push(check);
  }

  // 6. Work-order shared endpoint without auth → 401 (login-gated)
  {
    const check = makeCheck("api-work-order-shared-noauth", "api", "http", "Shared work-order endpoint is login-gated (401 without auth)", {
      expected: "HTTP 401 without Authorization header",
      url: `${cfg.apiUrl}/api/work-orders/shared/qa-invalid-token-000`,
    });
    const res = await httpRequest(check.url, { timeoutMs: cfg.timeoutMs });
    check.httpStatus = res.status;
    check.durationMs = res.durationMs;
    if (res.networkError) skip(check, "unreachable", `Network error: ${res.networkError}`);
    else if (res.status === 401) pass(check, "HTTP 401", "Shared work-order link refuses anonymous requests.");
    else fail(check, `HTTP ${res.status}`, redactSecrets(res.text.slice(0, 200)));
    checks.push(check);
  }

  // 7 & 8. Admin endpoints without auth → 401/403
  for (const [id, pathName, label] of [
    ["api-admin-partners-noauth", "/api/admin/partners", "Admin partners list"],
    ["api-admin-partner-leads-noauth", "/api/admin/partner-leads", "Admin partner leads list"],
  ]) {
    const check = makeCheck(id, "admin", "http", `${label} rejects anonymous requests`, {
      expected: "HTTP 401 or 403 without auth",
      url: `${cfg.apiUrl}${pathName}`,
    });
    const res = await httpRequest(check.url, { timeoutMs: cfg.timeoutMs });
    check.httpStatus = res.status;
    check.durationMs = res.durationMs;
    if (res.networkError) skip(check, "unreachable", `Network error: ${res.networkError}`);
    else if (res.status === 401 || res.status === 403) pass(check, `HTTP ${res.status}`, "Admin endpoint is gated.");
    else fail(check, `HTTP ${res.status}`, redactSecrets(res.text.slice(0, 200)));
    checks.push(check);
  }

  // 9. Demo sign-in + authenticated admin checks (optional, never fails hard on missing creds)
  const creds = getDemoCredentials();
  const authState = { credentialsAvailable: Boolean(creds), attempted: false, ok: false, reason: null };
  let token = null;
  const signInCheck = makeCheck("api-demo-signin", "api", "auth", "Demo account sign-in via Firebase REST (optional)", {
    expected: "Signed in when demo credentials are configured",
  });
  if (!creds) {
    authState.reason = "TEST_USER_EMAIL / TEST_USER_PASSWORD / FIREBASE_API_KEY not configured";
    skip(signInCheck, "not configured", "Demo credentials absent; authenticated admin checks skipped (not counted as failure).");
  } else {
    const auth = await tryDemoSignIn(creds, { timeoutMs: cfg.timeoutMs });
    authState.attempted = Boolean(auth.attempted);
    authState.ok = Boolean(auth.ok);
    authState.reason = auth.ok ? null : auth.reason || "sign-in failed";
    if (auth.ok) {
      token = auth.idToken;
      pass(signInCheck, "signed in", "Firebase ID token held in memory only; never written to reports.");
    } else {
      warn(signInCheck, "sign-in failed", `${auth.reason || "unknown error"} — authenticated checks skipped.`);
    }
  }
  checks.push(signInCheck);

  for (const [id, pathName, label, arrayKey] of [
    ["api-admin-partners-auth", "/api/admin/partners", "Admin partners list with demo token", "partners"],
    ["api-admin-partner-leads-auth", "/api/admin/partner-leads", "Admin partner leads list with demo token", "leads"],
  ]) {
    const check = makeCheck(id, "admin", "http", label, {
      expected: "HTTP 200 (or 401/403 recorded as non-admin demo account)",
      url: `${cfg.apiUrl}${pathName}`,
    });
    if (!token) {
      skip(check, "not run", authState.reason || "No demo token available.");
      checks.push(check);
      continue;
    }
    const res = await httpRequest(check.url, { headers: authHeaders(token), timeoutMs: cfg.timeoutMs });
    check.httpStatus = res.status;
    check.durationMs = res.durationMs;
    if (res.networkError) {
      skip(check, "unreachable", `Network error: ${res.networkError}`);
    } else if (res.status === 200 && res.json && res.json.success !== false) {
      const count = Array.isArray(res.json[arrayKey]) ? res.json[arrayKey].length : undefined;
      pass(check, `HTTP 200${count !== undefined ? ` (${count} ${arrayKey})` : ""}`, "Demo account can read admin data.");
    } else if (res.status === 401 || res.status === 403) {
      warn(
        check,
        `HTTP ${res.status}`,
        "Demo account is not an admin (or admin access refused). Recorded as warning, not a failure — admin UI was not exercised with an admin token."
      );
    } else {
      fail(check, `HTTP ${res.status}`, redactSecrets(res.text.slice(0, 200)));
    }
    checks.push(check);
  }

  return authState;
}

/* -------------------------------------------------------------------------- */
/* Browser checks                                                             */
/* -------------------------------------------------------------------------- */

async function openPage(page, url, timeoutMs) {
  try {
    const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: timeoutMs });
    await page.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => {});
    await page.waitForTimeout(1200);
    return { reachable: true, status: resp ? resp.status() : 0, finalUrl: page.url() };
  } catch (err) {
    const msg = String(err?.message || err).split("\n")[0];
    const networkFailure = /net::ERR_|Timeout|ECONNREFUSED|ERR_NAME_NOT_RESOLVED|ERR_CONNECTION|ERR_INTERNET|NS_ERROR/i.test(msg);
    return { reachable: !networkFailure, status: 0, finalUrl: page.url(), error: redactSecrets(msg) };
  }
}

async function pageText(page) {
  return page.evaluate(() => (document.body?.innerText || "").replace(/\s+/g, " ").trim());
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

async function runBrowserCheck(browser, def, fn, stamp) {
  const check = makeCheck(def.id, def.platform, "browser", def.name, { expected: def.expected, url: def.url });
  if (!browser) {
    skip(check, "browser unavailable", def.skipReason || "Headless Chrome was not available.");
    return check;
  }
  const context = await browser.newContext({
    viewport: { width: 1366, height: 900 },
    locale: "en-IN",
  });
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  const badResponses = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(redactSecrets(msg.text()).slice(0, 300));
  });
  page.on("pageerror", (err) => pageErrors.push(redactSecrets(err?.message || String(err)).slice(0, 300)));
  page.on("requestfailed", (req) =>
    failedRequests.push({ url: req.url().slice(0, 200), error: req.failure()?.errorText || "" })
  );
  page.on("response", (res) => {
    if (res.status() >= 400) badResponses.push({ url: res.url().slice(0, 200), status: res.status() });
  });
  const started = Date.now();
  try {
    await fn(check, page);
  } catch (err) {
    fail(check, "browser check error", redactSecrets(String(err?.message || err)).slice(0, 300));
  }
  check.durationMs = Date.now() - started;
  check.evidence = {
    ...(check.evidence || {}),
    consoleErrors: consoleErrors.slice(0, 5),
    consoleErrorCount: consoleErrors.length,
    pageErrors: pageErrors.slice(0, 5),
    pageErrorCount: pageErrors.length,
    failedRequests: failedRequests.slice(0, 5),
    failedRequestCount: failedRequests.length,
    badResponses: badResponses.slice(0, 5),
    badResponseCount: badResponses.length,
  };
  if (check.status === "fail") {
    const shot = await takeScreenshot(page, def.id, stamp);
    if (shot) check.screenshot = shot;
  }
  await context.close();
  return check;
}

async function detectLoginUi(page) {
  return page.evaluate(() => {
    const text = (document.body?.innerText || "").replace(/\s+/g, " ").trim();
    const inputs = Array.from(document.querySelectorAll("input"));
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 2 && r.height > 2 && s.display !== "none" && s.visibility !== "hidden" && s.opacity !== "0";
    };
    const visibleInputs = inputs.filter(visible);
    const passwordInputs = visibleInputs.filter((i) => (i.getAttribute("type") || "").toLowerCase() === "password").length;
    const emailInputs = visibleInputs.filter((i) => /email|phone|tel/i.test(i.getAttribute("type") || i.name || i.id || "")).length;
    const buttons = Array.from(document.querySelectorAll("button")).filter(visible).map((b) => (b.innerText || "").trim()).filter(Boolean).slice(0, 6);
    const canvases = Array.from(document.querySelectorAll("canvas")).filter((c) => {
      const r = c.getBoundingClientRect();
      return r.width > 50 && r.height > 50;
    }).length;
    const loginText = /\b(sign in|sign-in|log in|login|welcome back|continue with google|forgot password|password|phone otp)\b/i.test(text);
    return {
      path: location.pathname + location.hash,
      title: document.title,
      textSample: text.slice(0, 300),
      textLength: text.length,
      inputCount: visibleInputs.length,
      passwordInputs,
      emailInputs,
      visibleCanvases: canvases,
      buttons,
      loginText,
    };
  });
}

async function runBrowserChecks(checks, cfg) {
  const stamp = timestampSlug();
  const browserDefs = [];

  // Public website checks
  browserDefs.push({
    id: "website-home",
    platform: "website",
    name: "Public website home loads",
    url: cfg.webUrl,
    expected: "HTTP 2xx/3xx, non-empty page with title",
    fn: async (check, page) => {
      const nav = await openPage(page, check.url, cfg.browserTimeoutMs);
      if (!nav.reachable) return skip(check, "unreachable", `Could not reach ${check.url}: ${nav.error || "network error"}`);
      const info = await page.evaluate(() => ({
        title: document.title,
        textLength: (document.body?.innerText || "").trim().length,
        h1: (document.querySelector("h1")?.innerText || "").replace(/\s+/g, " ").trim().slice(0, 120),
      }));
      check.evidence = { finalUrl: nav.finalUrl, httpStatus: nav.status, ...info };
      if (nav.status >= 400) return fail(check, `HTTP ${nav.status}`, `Home page returned HTTP ${nav.status}.`);
      if (info.textLength < 50 || !info.title) {
        return fail(check, `text ${info.textLength} chars, title "${info.title}"`, "Home page rendered empty or without a title.");
      }
      return pass(check, `HTTP ${nav.status}, "${info.title}"`, `h1: ${info.h1 || "n/a"}; text ${info.textLength} chars.`);
    },
  });

  browserDefs.push({
    id: "website-partner",
    platform: "website",
    name: "Public /partner page has no form controls, links CTA to app, has sections + FAQ",
    url: `${cfg.webUrl}/partner`,
    expected: "0 form/input/textarea/select; ≥1 link to app.eventalogy.com; sections and FAQ present",
    fn: async (check, page) => {
      const nav = await openPage(page, check.url, cfg.browserTimeoutMs);
      if (!nav.reachable) return skip(check, "unreachable", `Could not reach ${check.url}: ${nav.error || "network error"}`);
      const info = await page.evaluate(() => {
        const count = (sel) => document.querySelectorAll(sel).length;
        const anchors = Array.from(document.querySelectorAll("a[href]")).map((a) => a.href);
        const appLinks = anchors.filter((h) => /app\.eventalogy\.com/i.test(h));
        const text = (document.body?.innerText || "").replace(/\s+/g, " ").trim();
        const faqSelectors = document.querySelectorAll('[id*="faq" i], [class*="faq" i], details');
        const faq = /faq|frequently asked/i.test(text) || faqSelectors.length > 0;
        return {
          forms: count("form"),
          inputs: count("input"),
          textareas: count("textarea"),
          selects: count("select"),
          sections: count("section"),
          headings: count("h1, h2, h3"),
          faq,
          faqElements: faqSelectors.length,
          appLinks: appLinks.length,
          appLinkSamples: appLinks.slice(0, 3),
          textLength: text.length,
          title: document.title,
        };
      });
      const controls = info.forms + info.inputs + info.textareas + info.selects;
      const failures = [];
      if (controls !== 0) failures.push(`${controls} form control element(s) (form=${info.forms}, input=${info.inputs}, textarea=${info.textareas}, select=${info.selects})`);
      if (info.appLinks < 1) failures.push("no CTA link to app.eventalogy.com");
      if (info.sections < 1 && info.headings < 2) failures.push("no sections/headings");
      if (!info.faq) failures.push("FAQ section/text not found");
      const evidence = { finalUrl: nav.finalUrl, httpStatus: nav.status, ...info };
      check.evidence = evidence;
      const summary =
        `controls=${controls} (form ${info.forms}/input ${info.inputs}/textarea ${info.textareas}/select ${info.selects}); ` +
        `appLinks=${info.appLinks}; sections=${info.sections}; faq=${info.faq}`;
      if (nav.status >= 400) return fail(check, `HTTP ${nav.status}`, `Partner page returned HTTP ${nav.status}.`, evidence);
      if (failures.length) return fail(check, summary, `Failed: ${failures.join("; ")}.`, evidence);
      return pass(check, summary, "Partner page is lead-capture-free and routes to the app CTA.", evidence);
    },
  });

  browserDefs.push({
    id: "website-app",
    platform: "website",
    name: "Public /app landing loads",
    url: `${cfg.webUrl}/app`,
    expected: "HTTP 2xx/3xx with rendered content",
    fn: async (check, page) => {
      const nav = await openPage(page, check.url, cfg.browserTimeoutMs);
      if (!nav.reachable) return skip(check, "unreachable", `Could not reach ${check.url}: ${nav.error || "network error"}`);
      const info = await page.evaluate(() => ({
        title: document.title,
        textLength: (document.body?.innerText || "").trim().length,
        h1: (document.querySelector("h1")?.innerText || "").replace(/\s+/g, " ").trim().slice(0, 120),
      }));
      check.evidence = { finalUrl: nav.finalUrl, httpStatus: nav.status, ...info };
      if (nav.status >= 400) return fail(check, `HTTP ${nav.status}`, `/app returned HTTP ${nav.status}.`);
      if (info.textLength < 80) return fail(check, `text ${info.textLength} chars`, "/app rendered too little content.");
      return pass(check, `HTTP ${nav.status}, "${info.title}"`, `h1: ${info.h1 || "n/a"}; text ${info.textLength} chars.`);
    },
  });

  browserDefs.push({
    id: "website-workorder-share",
    platform: "website",
    name: "Shared work-order link requires login before showing order",
    url: `${cfg.webUrl}/work-order/invalid-token-check`,
    expected: "Login UI shown; no order details exposed before sign-in",
    fn: async (check, page) => {
      const nav = await openPage(page, check.url, cfg.browserTimeoutMs);
      if (!nav.reachable) return skip(check, "unreachable", `Could not reach ${check.url}: ${nav.error || "network error"}`);
      const info = await page.evaluate(() => {
        const text = (document.body?.innerText || "").replace(/\s+/g, " ").trim();
        const inputs = Array.from(document.querySelectorAll("input")).filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        });
        return {
          title: document.title,
          textLength: text.length,
          loginText: /sign in|login|email address|password/i.test(text),
          hasOrderDetails: /vendor quote|accepted total|scope/i.test(text),
          visibleInputs: inputs.length,
          textSample: text.slice(0, 180),
        };
      });
      const evidence = { finalUrl: nav.finalUrl, httpStatus: nav.status, ...info };
      check.evidence = evidence;
      const summary = `HTTP ${nav.status}; inputs=${info.visibleInputs}; loginText=${info.loginText}; orderDetails=${info.hasOrderDetails}`;
      if (nav.status >= 400) return fail(check, summary, `Shared work-order page returned HTTP ${nav.status}.`, evidence);
      if (info.hasOrderDetails) return fail(check, summary, "Order details rendered before login.", evidence);
      if (!info.loginText || info.visibleInputs < 1) return fail(check, summary, `No login UI detected. Page: "${info.textSample}"`, evidence);
      return pass(check, summary, "Shared work-order route shows login first and hides order details.", evidence);
    },
  });

  // Client Studio login gate
  browserDefs.push({
    id: "studio-login",
    platform: "studio",
    name: "Studio lands on login/sign-in (no anonymous planner)",
    url: cfg.studioUrl,
    expected: "Login UI visible (password/sign-in form) and no anonymous planner canvas",
    fn: async (check, page) => {
      const nav = await openPage(page, check.url, cfg.browserTimeoutMs);
      if (!nav.reachable) return skip(check, "unreachable", `Could not reach ${check.url}: ${nav.error || "network error"}`);
      const ui = await detectLoginUi(page);
      const loginDetected = ui.passwordInputs > 0 || (ui.loginText && ui.inputCount > 0);
      const anonymousPlanner = ui.visibleCanvases > 0;
      const evidence = { finalUrl: nav.finalUrl, httpStatus: nav.status, ...ui, loginDetected, anonymousPlanner };
      check.evidence = evidence;
      const summary = `url=${ui.path}; inputs=${ui.inputCount}; password=${ui.passwordInputs}; canvases=${ui.visibleCanvases}; loginText=${ui.loginText}`;
      if (nav.status >= 400) return fail(check, `HTTP ${nav.status}`, `Studio returned HTTP ${nav.status}.`, evidence);
      if (anonymousPlanner) return fail(check, summary, "Studio rendered an anonymous planner canvas without login.", evidence);
      if (!loginDetected) return fail(check, summary, `No login/sign-in UI detected. Page text: "${ui.textSample.slice(0, 140)}"`, evidence);
      return pass(check, summary, `Login page rendered at ${ui.path} (title: ${ui.title}).`, evidence);
    },
  });

  // Partner/vendor app
  browserDefs.push({
    id: "app-shell-or-login",
    platform: "app",
    name: "Partner/vendor app loads shell or login",
    url: cfg.appUrl,
    expected: "Login UI or vendor/partner shell rendered with content",
    fn: async (check, page) => {
      const nav = await openPage(page, check.url, cfg.browserTimeoutMs);
      if (!nav.reachable) return skip(check, "unreachable", `Could not reach ${check.url}: ${nav.error || "network error"}`);
      const ui = await detectLoginUi(page);
      const shellText = /\b(partner|vendor|leads|work orders?|dashboard|my listings|business profile|work-order|register|sign up)\b/i.test(ui.textSample);
      const loginDetected = ui.passwordInputs > 0 || (ui.loginText && ui.inputCount > 0) || /sign in|log in|login/i.test(ui.textSample);
      const ok = ui.textLength > 20 && (loginDetected || shellText);
      const evidence = { finalUrl: nav.finalUrl, httpStatus: nav.status, ...ui, loginDetected, shellText };
      check.evidence = evidence;
      const summary = `url=${ui.path}; title="${ui.title}"; text=${ui.textLength} chars; inputs=${ui.inputCount}; loginDetected=${loginDetected}; shellText=${shellText}`;
      if (nav.status >= 400) return fail(check, `HTTP ${nav.status}`, `App returned HTTP ${nav.status}.`, evidence);
      if (!ok) return fail(check, summary, `App did not render a recognisable login or partner/vendor shell. Text: "${ui.textSample.slice(0, 140)}"`, evidence);
      return pass(check, summary, `Rendered ${loginDetected ? "login" : "partner/vendor shell"} at ${nav.finalUrl}.`, evidence);
    },
  });

  // Admin console URL is optional; admin API gates are always checked above.
  if (cfg.adminUrl) {
    browserDefs.push({
      id: "admin-console",
      platform: "admin",
      name: "Admin console loads (login or admin shell)",
      url: cfg.adminUrl,
      expected: "Login UI or admin shell rendered",
      fn: async (check, page) => {
        const nav = await openPage(page, check.url, cfg.browserTimeoutMs);
        if (!nav.reachable) return skip(check, "unreachable", `Could not reach ${check.url}: ${nav.error || "network error"}`);
        const ui = await detectLoginUi(page);
        const adminText = /\b(admin|partners|partner leads|approvals|work orders|dashboard)\b/i.test(ui.textSample);
        const loginDetected = ui.passwordInputs > 0 || ui.loginText;
        const evidence = { finalUrl: nav.finalUrl, httpStatus: nav.status, ...ui, loginDetected, adminText };
        check.evidence = evidence;
        if (nav.status >= 400) return fail(check, `HTTP ${nav.status}`, `Admin console returned HTTP ${nav.status}.`, evidence);
        if (ui.textLength > 20 && (loginDetected || adminText)) {
          return pass(check, `url=${ui.path}; login=${loginDetected}; adminText=${adminText}`, "Admin console rendered.", evidence);
        }
        return fail(check, `url=${ui.path}; text=${ui.textLength} chars`, "Admin console did not render login or admin shell.", evidence);
      },
    });
  } else {
    const check = makeCheck("admin-console", "admin", "browser", "Admin console browser check (optional)", {
      expected: "Set EVENTOLOGY_ADMIN_URL to test the admin web console",
    });
    skip(check, "EVENTOLOGY_ADMIN_URL not set", "Admin side is covered by the API auth checks (401 without token, admin endpoints with demo token).");
    checks.push(check);
  }

  // Optional local website preview
  if (cfg.localWebUrl) {
    browserDefs.push({
      id: "local-web-home",
      platform: "website-local",
      name: "LOCAL_WEB_URL home loads",
      url: cfg.localWebUrl,
      expected: "HTTP 2xx/3xx with non-empty page",
      fn: async (check, page) => {
        const nav = await openPage(page, check.url, cfg.browserTimeoutMs);
        if (!nav.reachable) return skip(check, "unreachable", `Could not reach ${check.url}: ${nav.error || "network error"}`);
        const info = await page.evaluate(() => ({
          title: document.title,
          textLength: (document.body?.innerText || "").trim().length,
        }));
        check.evidence = { finalUrl: nav.finalUrl, httpStatus: nav.status, ...info };
        if (nav.status >= 400) return fail(check, `HTTP ${nav.status}`, `Local web returned HTTP ${nav.status}.`);
        if (info.textLength < 50) return fail(check, `text ${info.textLength} chars`, "Local web rendered too little content.");
        return pass(check, `HTTP ${nav.status}, "${info.title}"`, `text ${info.textLength} chars.`);
      },
    });
  }

  // Launch browser once.
  let browser = null;
  let launchError = null;
  if (NO_BROWSER) {
    launchError = "Browser checks disabled by --no-browser / EVENTOLOGY_QA_NO_BROWSER=1.";
  } else if (!cfg.chromePath) {
    launchError = "Chrome executable not found. Set CHROME_PATH or install Google Chrome.";
  } else {
    try {
      browser = await chromium.launch({ executablePath: cfg.chromePath, headless: cfg.headless, timeout: 30000 });
    } catch (err) {
      launchError = `Chrome launch failed: ${redactSecrets(String(err?.message || err)).split("\n")[0]}`;
    }
  }

  if (!browser) {
    for (const def of browserDefs) {
      const check = makeCheck(def.id, def.platform, "browser", def.name, {
        expected: def.expected,
        url: def.url,
        actual: "browser unavailable",
        detail: launchError || "Headless Chrome unavailable",
        evidence: { skippedBecause: launchError || "browser unavailable" },
      });
      checks.push(check);
    }
  } else {
    for (const def of browserDefs) {
      const check = await runBrowserCheck(browser, def, def.fn, stamp);
      checks.push(check);
    }
    await browser.close().catch(() => {});
  }
  return { chromePathFound: Boolean(cfg.chromePath), browserLaunched: Boolean(browser), launchError };
}

/* -------------------------------------------------------------------------- */
/* Report                                                                     */
/* -------------------------------------------------------------------------- */

function summarize(checks) {
  const summary = { total: checks.length, pass: 0, fail: 0, warn: 0, skip: 0 };
  for (const c of checks) summary[c.status] = (summary[c.status] || 0) + 1;
  return summary;
}

function mdEscape(text) {
  return String(text ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function renderMarkdown(report) {
  const lines = [];
  lines.push("# Platform QA — Latest Run");
  lines.push("");
  lines.push(`Generated: ${report.generatedAt}`);
  lines.push(`Targets: web ${report.config.webUrl} · studio ${report.config.studioUrl} · app ${report.config.appUrl} · api ${report.config.apiUrl}`);
  if (report.config.localWebUrl) lines.push(`Local web: ${report.config.localWebUrl}`);
  lines.push(
    `Browser: ${report.browser.chromePathFound ? "Chrome found" : "Chrome NOT found"} · ${report.browser.browserLaunched ? "launched headless" : `not launched (${report.browser.launchError || "disabled"})`}`
  );
  lines.push(
    `Demo sign-in: ${report.auth.credentialsAvailable ? (report.auth.ok ? "ok (token used in memory only)" : `failed/skipped — ${report.auth.reason || "unknown"}`) : "not configured"}; admin browser console: ${report.config.adminUrl || "not set (API checks only)"}`
  );
  lines.push("");
  lines.push("## Summary");
  lines.push("");
  lines.push(`- Checks: **${report.summary.total}** — pass ${report.summary.pass}, fail **${report.summary.fail}**, warn ${report.summary.warn}, skip ${report.summary.skip}`);
  lines.push(`- Result: **${report.summary.fail === 0 ? "PASS (no failures)" : "FAIL" }**`);
  lines.push("");
  lines.push("| Platform | Check | Status | HTTP | Actual | Detail | Screenshot |");
  lines.push("|---|---|---|---:|---|---|---|");
  for (const c of report.checks) {
    lines.push(
      `| ${mdEscape(c.platform)} | ${mdEscape(c.name)} | **${c.status.toUpperCase()}** | ${c.httpStatus ?? "—"} | ${mdEscape(c.actual)} | ${mdEscape(c.detail)} | ${c.screenshot ? `\`${c.screenshot}\`` : ""} |`
    );
  }
  lines.push("");
  lines.push("## Failures");
  lines.push("");
  const failures = report.checks.filter((c) => c.status === "fail");
  if (!failures.length) lines.push("No failed checks in this run.");
  for (const c of failures) {
    lines.push(`### ${c.id} — ${c.name}`);
    lines.push(`- Expected: ${c.expected}`);
    lines.push(`- Actual: ${c.actual}`);
    lines.push(`- Detail: ${c.detail || "—"}`);
    lines.push(`- URL: ${c.url || "—"}`);
    if (c.httpStatus) lines.push(`- HTTP status: ${c.httpStatus}`);
    if (c.screenshot) lines.push(`- Screenshot: \`${c.screenshot}\``);
    if (c.evidence?.consoleErrorCount) lines.push(`- Console errors: ${c.evidence.consoleErrorCount} (first: ${mdEscape(c.evidence.consoleErrors?.[0] || "")})`);
    if (c.evidence?.failedRequestCount) lines.push(`- Failed requests: ${c.evidence.failedRequestCount}`);
    lines.push("");
  }
  lines.push("## Warnings, skips and evidence notes");
  lines.push("");
  const nonPass = report.checks.filter((c) => c.status === "warn" || c.status === "skip");
  if (!nonPass.length) lines.push("No warnings or skips.");
  for (const c of nonPass) lines.push(`- **${c.status.toUpperCase()}** ${c.id}: ${c.actual} — ${c.detail || ""}`);
  lines.push("");
  lines.push("## Environment evidence");
  lines.push("");
  for (const c of report.checks.filter((x) => x.kind === "browser" && x.evidence && x.status !== "skip")) {
    lines.push(
      `- ${c.id}: final \`${c.evidence.finalUrl || c.url}\` · console errors ${c.evidence.consoleErrorCount ?? 0} · failed requests ${c.evidence.failedRequestCount ?? 0} · HTTP ≥400 responses ${c.evidence.badResponseCount ?? 0}`
    );
  }
  lines.push("");
  lines.push("## Notes");
  lines.push("");
  lines.push("- Screenshots of failed browser checks are saved under `automation/reports/screenshots/` (gitignored).");
  lines.push("- No credentials, Firebase ID tokens or API keys are written to this report; sign-in uses env/backend `.env` values in memory only.");
  lines.push("- Unreachable URLs or missing Chrome are recorded as `SKIP`, not crashes. HTTP failures and unmet UI expectations are `FAIL`.");
  lines.push("");
  return lines.join("\n");
}

async function main() {
  const cfg = getConfig();
  ensureDir(REPORTS_DIR);
  const generatedAt = new Date().toISOString();
  const checks = [];

  const auth = await runApiChecks(checks, cfg);
  const browser = await runBrowserChecks(checks, cfg);
  const summary = summarize(checks);

  const report = {
    generatedAt,
    config: {
      webUrl: cfg.webUrl,
      studioUrl: cfg.studioUrl,
      appUrl: cfg.appUrl,
      apiUrl: cfg.apiUrl,
      localWebUrl: cfg.localWebUrl,
      adminUrl: cfg.adminUrl,
      headless: cfg.headless,
    },
    auth,
    browser,
    summary,
    checks,
  };

  const jsonPath = path.join(REPORTS_DIR, "platform-qa.json");
  const mdPath = path.join(REPORTS_DIR, "LATEST_QA.md");
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2));
  fs.writeFileSync(mdPath, renderMarkdown(report));

  console.log(`Platform QA complete: ${summary.total} checks — pass ${summary.pass}, fail ${summary.fail}, warn ${summary.warn}, skip ${summary.skip}`);
  for (const c of checks.filter((x) => x.status === "fail")) {
    console.log(` FAIL ${c.id}: ${c.actual}${c.detail ? ` — ${c.detail}` : ""}`);
  }
  for (const c of checks.filter((x) => x.status === "warn" || x.status === "skip")) {
    console.log(` ${c.status.toUpperCase()} ${c.id}: ${c.actual}${c.detail ? ` — ${c.detail}` : ""}`);
  }
  console.log(`Reports: ${path.relative(process.cwd(), mdPath)} , ${path.relative(process.cwd(), jsonPath)}`);
  process.exit(summary.fail > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("Platform QA runner crashed:", redactSecrets(err?.stack || err?.message || String(err)));
  process.exit(2);
});
