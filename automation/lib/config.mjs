/**
 * Shared configuration for Eventalogy automation.
 *
 * Secrets are only ever read from environment variables or the gitignored
 * backend .env file. Nothing here prints or persists credential values.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const AUTOMATION_DIR = path.resolve(__dirname, "..");
export const REPO_ROOT = path.resolve(AUTOMATION_DIR, "..");
export const REPORTS_DIR = path.join(AUTOMATION_DIR, "reports");
export const SCREENSHOTS_DIR = path.join(REPORTS_DIR, "screenshots");
export const HISTORY_DIR = path.join(REPORTS_DIR, "history");
export const FIXTURES_DIR = path.join(AUTOMATION_DIR, "fixtures");
export const PLANS_FIXTURES_DIR = path.join(FIXTURES_DIR, "plans");
export const BENCHMARKS_FILE = path.join(AUTOMATION_DIR, "benchmarks", "architect-benchmarks.json");

let envLoaded = false;

function parseEnvFile(filePath) {
  const out = {};
  let raw;
  try {
    raw = fs.readFileSync(filePath, "utf8");
  } catch {
    return out;
  }
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const match = trimmed.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[match[1]] = value;
  }
  return out;
}

/**
 * Load local env files without overriding variables that are already set in
 * the real environment. Returns the list of env file paths that existed.
 */
export function bootstrapEnv() {
  if (envLoaded) return;
  envLoaded = true;
  const candidates = [
    path.join(AUTOMATION_DIR, ".env"),
    path.join(REPO_ROOT, ".env"),
    process.env.EVENTOLOGY_BACKEND_ENV_FILE || path.join(REPO_ROOT, "eventology_backend", ".env"),
  ];
  for (const file of candidates) {
    if (!file || !fs.existsSync(file)) continue;
    const parsed = parseEnvFile(file);
    for (const [key, value] of Object.entries(parsed)) {
      if (process.env[key] === undefined || process.env[key] === "") {
        process.env[key] = value;
      }
    }
  }
}

function stripTrailingSlash(url) {
  return String(url || "").trim().replace(/\/+$/, "");
}

export function resolveChromePath() {
  bootstrapEnv();
  const explicit = process.env.CHROME_PATH || process.env.PUPPETEER_EXECUTABLE_PATH;
  const candidates = [
    explicit,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, "Google", "Chrome", "Application", "chrome.exe")
      : null,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      // ignore unreadable paths
    }
  }
  return null;
}

export function getConfig() {
  bootstrapEnv();
  const timeoutMs = Number(process.env.EVENTOLOGY_QA_TIMEOUT_MS || 15000);
  const browserTimeoutMs = Number(process.env.EVENTOLOGY_QA_BROWSER_TIMEOUT_MS || 30000);
  return {
    webUrl: stripTrailingSlash(process.env.EVENTOLOGY_WEB_URL || "https://eventalogy.com"),
    studioUrl: stripTrailingSlash(process.env.EVENTOLOGY_STUDIO_URL || "https://studio.eventalogy.com"),
    appUrl: stripTrailingSlash(process.env.EVENTOLOGY_APP_URL || "https://app.eventalogy.com"),
    apiUrl: stripTrailingSlash(process.env.EVENTOLOGY_API_URL || "https://api.eventalogy.com"),
    localWebUrl: process.env.LOCAL_WEB_URL ? stripTrailingSlash(process.env.LOCAL_WEB_URL) : null,
    adminUrl: process.env.EVENTOLOGY_ADMIN_URL ? stripTrailingSlash(process.env.EVENTOLOGY_ADMIN_URL) : null,
    chromePath: resolveChromePath(),
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 15000,
    browserTimeoutMs: Number.isFinite(browserTimeoutMs) && browserTimeoutMs > 0 ? browserTimeoutMs : 30000,
    headless: process.env.EVENTOLOGY_QA_HEADED !== "1",
  };
}

/**
 * Demo credentials are read from env (or backend/.env loaded above).
 * Returns null unless all three values exist. Never log the returned object.
 */
export function getDemoCredentials() {
  bootstrapEnv();
  const email = process.env.TEST_USER_EMAIL || "";
  const password = process.env.TEST_USER_PASSWORD || "";
  const apiKey = process.env.FIREBASE_API_KEY || "";
  if (!email || !password || !apiKey) return null;
  return { email, password, apiKey };
}

export function hasDemoCredentials() {
  return getDemoCredentials() !== null;
}

export function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

export function timestampSlug(date = new Date()) {
  const pad = (n, len = 2) => String(n).padStart(len, "0");
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-` +
    `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  );
}

/** Remove anything that looks like a bearer token, API key or long secret. */
export function redactSecrets(text) {
  return String(text ?? "")
    .replace(/Bearer\s+[A-Za-z0-9._\-]+/gi, "Bearer <redacted>")
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, "<redacted-firebase-key>")
    .replace(/([?&]key=)[^&\s]+/gi, "$1<redacted>");
}
