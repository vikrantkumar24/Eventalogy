import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "https://api.eventalogy.com"
).replace(/\/+$/, "");

/**
 * Public proxy for read-only shared plan previews.
 * No Authorization header is forwarded or required; the token in the path is
 * the only credential and the backend returns sanitized plan data.
 */
export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ token: string }> }
) {
  const { token } = await ctx.params;
  const cleanToken = decodeURIComponent(token || "").trim();
  if (!cleanToken || cleanToken.length > 300 || cleanToken.includes("/")) {
    return NextResponse.json({ error: "Preview link is invalid." }, { status: 400 });
  }

  try {
    const upstream = await fetch(
      `${API_BASE}/api/public/preview/${encodeURIComponent(cleanToken)}`,
      {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
      }
    );
    const body = await upstream.arrayBuffer();
    return new NextResponse(body, {
      status: upstream.status,
      headers: {
        "Content-Type": upstream.headers.get("content-type") || "application/json",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Could not reach the preview service. Try again in a moment." },
      { status: 502 }
    );
  }
}
