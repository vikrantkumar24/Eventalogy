/**
 * Tiny HTTP helpers on Node 22 global fetch. No external dependencies.
 */
import { redactSecrets } from "./config.mjs";

export async function httpRequest(url, options = {}) {
  const {
    method = "GET",
    headers = {},
    body,
    timeoutMs = 15000,
    redirect = "follow",
  } = options;
  const started = Date.now();
  const init = { method, headers: { ...headers }, redirect };
  if (body !== undefined) {
    if (typeof body === "string" || body instanceof Uint8Array) {
      init.body = body;
    } else {
      init.body = JSON.stringify(body);
      if (!Object.keys(init.headers).some((k) => k.toLowerCase() === "content-type")) {
        init.headers["content-type"] = "application/json";
      }
    }
  }
  try {
    const res = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    const headers = {};
    for (const [key, value] of res.headers.entries()) headers[key.toLowerCase()] = value;
    return {
      ok: res.ok,
      status: res.status,
      statusText: res.statusText,
      url: res.url || url,
      contentType: res.headers.get("content-type") || "",
      headers,
      text,
      json,
      durationMs: Date.now() - started,
      networkError: null,
    };
  } catch (err) {
    const cause = err?.cause ? ` (${err.cause.code || ""}${err.cause.message ? ` ${err.cause.message}` : ""})` : "";
    return {
      ok: false,
      status: 0,
      statusText: "",
      url,
      contentType: "",
      headers: {},
      text: "",
      json: null,
      durationMs: Date.now() - started,
      networkError: redactSecrets(`${err?.message || String(err)}${cause}`),
    };
  }
}

export async function fetchJson(url, options = {}) {
  return httpRequest(url, options);
}

/**
 * Sign in with Firebase Auth REST API (email/password) and return an ID token.
 * Never returns or logs the password. On failure returns a short reason only.
 */
export async function firebaseSignIn(credentials, options = {}) {
  const { email, password, apiKey } = credentials || {};
  if (!email || !password || !apiKey) {
    return { attempted: false, ok: false, reason: "Demo credentials not configured." };
  }
  const timeoutMs = options.timeoutMs || 15000;
  const url =
    "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" +
    encodeURIComponent(apiKey);
  const res = await httpRequest(url, {
    method: "POST",
    body: { email, password, returnSecureToken: true },
    timeoutMs,
  });
  if (res.networkError) {
    return { attempted: true, ok: false, status: 0, reason: `network error: ${res.networkError}` };
  }
  if (res.status !== 200 || !res.json?.idToken) {
    const code = res.json?.error?.message || `HTTP ${res.status}`;
    return { attempted: true, ok: false, status: res.status, reason: String(code).slice(0, 160) };
  }
  return {
    attempted: true,
    ok: true,
    status: res.status,
    idToken: res.json.idToken,
    uid: res.json.localId || null,
    email: res.json.email || email,
    expiresIn: Number(res.json.expiresIn || 3600),
  };
}

/** Sign in if demo credentials exist; never throws. */
export async function tryDemoSignIn(credentials, options = {}) {
  if (!credentials) {
    return {
      attempted: false,
      ok: false,
      reason: "TEST_USER_EMAIL / TEST_USER_PASSWORD / FIREBASE_API_KEY not set.",
    };
  }
  try {
    return await firebaseSignIn(credentials, options);
  } catch (err) {
    return {
      attempted: true,
      ok: false,
      reason: `sign-in failed: ${redactSecrets(err?.message || String(err)).slice(0, 160)}`,
    };
  }
}

export function authHeaders(token) {
  return token ? { authorization: `Bearer ${token}` } : {};
}
