import { NextRequest, NextResponse } from "next/server";
import {
  getStudioPublicUrl,
  isLocalHostname,
  isStudioHostname,
  normalizeHostname,
} from "./lib/studioHost";

/**
 * Host-based routing for the Studio subdomain.
 *
 * Production:
 *   studio.eventalogy.com/*  -> rewritten to /studio-app/* (internal app)
 *   eventalogy.com/studio-app/* -> blocked (404)
 *   eventalogy.com/studio/3d -> redirect to studio.eventalogy.com entry/login
 *
 * Local testing (development only):
 *   http://studio.localhost:3000/*  -> treated as the studio host
 *   http://localhost:3000/studio-app/* -> allowed directly
 *   Host header override: curl -H "Host: studio.eventalogy.com" http://localhost:3000/
 */
export function middleware(req: NextRequest) {
  const host = normalizeHostname(req.headers.get("host") || "");
  const { pathname, search } = req.nextUrl;

  // API routes are shared by both hosts.
  if (pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  const studioHost = isStudioHostname(host);

  if (studioHost) {
    // Clean up direct /studio-app links on the studio host.
    if (pathname === "/studio-app" || pathname.startsWith("/studio-app/")) {
      const rest = pathname.slice("/studio-app".length) || "/";
      return NextResponse.redirect(new URL(`${rest}${search}`, req.url));
    }

    // Normalize trailing slashes so /plan/, /workspace/ and /login/ hit the
    // same auth-gated app routes instead of falling through to the unknown page.
    const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
    if (normalizedPath !== pathname) {
      return NextResponse.redirect(new URL(`${normalizedPath}${search}`, req.url));
    }

    if (pathname === "/") {
      return NextResponse.rewrite(new URL(`/studio-app${search}`, req.url));
    }

    // All Studio app routes render inside the client-side StudioAuthGate,
    // which sends signed-out visitors to /login first.
    if (
      pathname === "/login" ||
      pathname === "/plan" ||
      pathname === "/workspace" ||
      pathname === "/3d" ||
      pathname === "/party" ||
      pathname === "/work-orders" ||
      pathname === "/event-tools"
    ) {
      return NextResponse.rewrite(new URL(`/studio-app${pathname}${search}`, req.url));
    }

    // Public read-only preview: /preview/<token>_<slug>
    const previewMatch = /^\/preview\/([^/]+)\/?$/.exec(pathname);
    if (previewMatch) {
      return NextResponse.rewrite(
        new URL(`/studio-app/preview/${previewMatch[1]}${search}`, req.url)
      );
    }

    // Public read-only preview: /<slug>-<token>_preview
    const legacyPreviewMatch = /^\/([^/]+_preview)\/?$/.exec(pathname);
    if (legacyPreviewMatch) {
      return NextResponse.rewrite(
        new URL(`/studio-app/preview-slug/${legacyPreviewMatch[1]}${search}`, req.url)
      );
    }

    // Anything else on the Studio host is not part of the marketing site.
    return NextResponse.rewrite(new URL(`/studio-app/unknown${search}`, req.url));
  }

  // Main host / preview deployments.
  if (pathname === "/studio-app" || pathname.startsWith("/studio-app/")) {
    // Dev-only direct access for local testing (http://localhost:3000/studio-app).
    if (process.env.NODE_ENV !== "production" && isLocalHostname(host)) {
      return NextResponse.next();
    }
    return new NextResponse("Not Found", { status: 404 });
  }

  // Admin web console lives on the main host. Studio host routing above is untouched.
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return NextResponse.next();
  }

  // Old main-domain Event tools route: redirect to the Studio host.
  if (pathname === "/studio/event-tools" || pathname.startsWith("/studio/event-tools/")) {
    let target: URL;
    if (process.env.NODE_ENV !== "production" && isLocalHostname(host)) {
      target = new URL(`/studio-app/event-tools${search}`, req.url);
    } else {
      const base = getStudioPublicUrl();
      target = new URL(`${base}/event-tools${search}`);
    }
    return NextResponse.redirect(target, 307);
  }

  // Old main-domain 3D editor route: never render the editor here.
  if (pathname === "/studio/3d" || pathname.startsWith("/studio/3d/")) {
    const designId = req.nextUrl.searchParams.get("designId");
    let target: URL;
    if (process.env.NODE_ENV !== "production" && isLocalHostname(host)) {
      const devPath = designId
        ? `/studio-app/workspace${search}`
        : `/studio-app${search}`;
      target = new URL(devPath, req.url);
    } else {
      const base = getStudioPublicUrl();
      const targetPath = designId ? "/workspace" : "/";
      target = new URL(`${base}${targetPath}${search}`);
    }
    return NextResponse.redirect(target, 307);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|woff2?|ttf|txt|xml|json|wasm|apk|aab)$).*)",
  ],
};
