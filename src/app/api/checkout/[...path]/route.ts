import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "https://api.eventalogy.com"
).replace(/\/+$/, "");

/**
 * Public read-only checkout metadata proxy.
 * Only whitelisted public backend endpoints are exposed here; order creation
 * and payment verification stay on the authenticated /api/studio/payments/*
 * proxy (Bearer token forwarded, backend enforces ownership).
 */
const PUBLIC_CHECKOUT_PATHS: Record<string, string> = {
  packages: "public/packages",
  models: "payments/models",
  "planning-fee": "payments/planning-fee",
  "checkout-quote": "payments/checkout-quote",
};

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ path: string[] }> }
) {
  const { path } = await ctx.params;
  const key = (path || []).join("/");
  const upstreamPath = PUBLIC_CHECKOUT_PATHS[key];
  if (!upstreamPath) {
    return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
  }

  const target = `${API_BASE}/api/${upstreamPath}${req.nextUrl.search}`;
  try {
    const upstream = await fetch(target, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    const body = await upstream.arrayBuffer();
    const headers = new Headers();
    headers.set("content-type", upstream.headers.get("content-type") || "application/json");
    headers.set("cache-control", "no-store");
    return new NextResponse(body, { status: upstream.status, headers });
  } catch {
    return NextResponse.json(
      { success: false, error: "Could not reach the Eventalogy service. Try again in a moment." },
      { status: 502 }
    );
  }
}
