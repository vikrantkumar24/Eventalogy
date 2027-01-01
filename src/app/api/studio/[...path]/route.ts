import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "https://api.eventalogy.com"
).replace(/\/+$/, "");

/**
 * Same-origin proxy roots used by the Studio web app:
 * - design: saved plans, revisions, equipment, AI helpers
 * - party: family co-planning rooms (shared design + members)
 * - work-orders: owner work orders, quotes and change approvals
 * - partner-leads: client-submitted vendor/venue contacts
 * - payments: planning-fee / tier lookup
 * - admin: admin console endpoints (partner review, leads, work-order send,
 *   notification outbox). Bearer token forwarded; backend enforces admin role.
 * - partner: partner onboarding, documents (including admin document download)
 *   and inventory. Bearer token forwarded; backend checks ownership or admin role.
 * - invoices / purchase-orders: client invoices and vendor POs from accepted work orders
 * - events: post-event closure + hospitality records
 * - legal-items: legal & licensing checklist items
 * - marketing: content plans (public GET) and admin analytics summary
 * - agent-feedback: admin feedback writeback memory (backend enforces admin)
 * - public: public partner suggestions (GET only, no auth)
 * - weather: public weather forecast (GET only, no auth)
 */
const AUTH_ROOTS = new Set([
  "design",
  "party",
  "work-orders",
  "partner-leads",
  "payments",
  "admin",
  "partner",
  "invoices",
  "purchase-orders",
  "events",
  "legal-items",
  "marketing",
  "agent-feedback",
]);
const PUBLIC_ROOTS = new Set(["public", "weather"]);
// Public GET-only endpoints that live under otherwise authenticated roots.
const PUBLIC_GET_PATHS = new Set([
  "design/tier-capabilities",
  "marketing/content-plan",
]);

async function proxy(
  req: NextRequest,
  ctx: { params: Promise<{ path: string[] }> }
) {
  const { path } = await ctx.params;
  const rawPath = (path || []).join("/");
  const segments = (path || []).map((segment) => encodeURIComponent(segment));
  const root = segments[0] || "";
  const isPublicRoot = PUBLIC_ROOTS.has(root);
  const isReadMethod = req.method === "GET" || req.method === "HEAD";
  const isPublicGetPath = isReadMethod && PUBLIC_GET_PATHS.has(rawPath);
  const requiresAuth = !isPublicRoot && !isPublicGetPath;

  if (segments.length === 0 || (requiresAuth && !AUTH_ROOTS.has(root))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (isPublicRoot && !isReadMethod) {
    return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
  }

  const headers = new Headers();
  const authorization = req.headers.get("authorization") || "";
  if (requiresAuth) {
    if (!authorization.startsWith("Bearer ")) {
      return NextResponse.json({ error: "Sign in is required." }, { status: 401 });
    }
    headers.set("Authorization", authorization);
  } else if (authorization.startsWith("Bearer ")) {
    headers.set("Authorization", authorization);
  }
  headers.set("Accept", req.headers.get("accept") || "application/json");

  const init: RequestInit = {
    method: req.method,
    headers,
    cache: "no-store",
  };

  if (!["GET", "HEAD"].includes(req.method)) {
    const contentLength = Number(req.headers.get("content-length") || "0");
    if (Number.isFinite(contentLength) && contentLength > 6_000_000) {
      return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
    }
    const rawBody = await req.arrayBuffer();
    if (rawBody.byteLength > 6_000_000) {
      return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
    }
    headers.set("Content-Type", req.headers.get("content-type") || "application/json");
    init.body = rawBody;
  }

  const target = `${API_BASE}/api/${segments.join("/")}${req.nextUrl.search}`;
  try {
    const upstream = await fetch(target, init);
    const responseHeaders = new Headers();
    for (const name of [
      "content-type",
      "content-disposition",
      "cache-control",
      "x-document-type",
      "x-document-number",
      "x-document-pages",
      "x-document-hash",
    ]) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    if (upstream.status === 204) {
      return new NextResponse(null, { status: 204 });
    }
    const body = await upstream.arrayBuffer();
    return new NextResponse(body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not reach the Eventalogy service. Try again in a moment." },
      { status: 502 }
    );
  }
}

export {
  proxy as GET,
  proxy as POST,
  proxy as PUT,
  proxy as PATCH,
  proxy as DELETE,
};
