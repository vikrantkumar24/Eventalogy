import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "https://api.eventalogy.com"
).replace(/\/+$/, "");

/**
 * Same-origin proxy for redeeming a short-lived in-app browser handoff code.
 * The code is single-use and short-lived; no long-lived token is put in a URL.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.text();
    if (body.length > 4096) {
      return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
    }
    const upstream = await fetch(`${API_BASE}/api/auth/studio-handoff/exchange`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body,
      cache: "no-store",
    });
    const text = await upstream.text();
    return new NextResponse(text, {
      status: upstream.status,
      headers: { "Content-Type": upstream.headers.get("content-type") || "application/json" },
    });
  } catch {
    return NextResponse.json(
      { error: "Could not reach the sign-in service. Try again." },
      { status: 502 }
    );
  }
}
