import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "https://api.eventalogy.com"
).replace(/\/+$/, "");

const ALLOWED_ROOTS = new Set(["design"]);

/**
 * Same-origin proxy for authenticated Web Studio calls.
 *
 * The browser sends its Firebase ID token in the Authorization header; this
 * route only forwards it to the Eventalogy backend and never stores or logs it.
 * Keeping the call same-origin avoids CORS problems on preview deployments.
 */
async function proxy(
  req: NextRequest,
  ctx: { params: Promise<{ path: string[] }> }
) {
  const { path } = await ctx.params;
  const segments = (path || []).map((segment) => encodeURIComponent(segment));
  if (segments.length === 0 || !ALLOWED_ROOTS.has(segments[0])) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const authorization = req.headers.get("authorization") || "";
  if (!authorization.startsWith("Bearer ")) {
    return NextResponse.json({ error: "Sign in is required." }, { status: 401 });
  }

  const target = `${API_BASE}/api/${segments.join("/")}${req.nextUrl.search}`;
  const headers = new Headers();
  headers.set("Authorization", authorization);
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

  try {
    const upstream = await fetch(target, init);
    const responseHeaders = new Headers();
    for (const name of ["content-type", "content-disposition", "cache-control"]) {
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
      { error: "Could not reach the Eventalogy design service. Try again in a moment." },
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
