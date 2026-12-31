import { DEFAULT_STUDIO_URL, getStudioPublicUrl } from "@/lib/studioHost";

/**
 * Build the public read-only preview URL from the backend `path` response.
 * On production the link is always on studio.eventalogy.com (or NEXT_PUBLIC_STUDIO_URL).
 * On local dev the link is mapped to the dev studio paths so it can be opened directly.
 */
export function buildPublicPreviewUrl(
  path?: string | null,
  fallback?: { slug?: string; token?: string }
): string {
  const raw = String(path || "").trim();
  if (/^https?:\/\//i.test(raw)) return raw;

  let cleanPath = raw.startsWith("/") ? raw : `/${raw}`;
  if (!raw) {
    if (fallback?.slug && fallback?.token) {
      cleanPath = `/${fallback.slug}-${fallback.token}_preview`;
    } else if (fallback?.token) {
      cleanPath = `/preview/${fallback.token}`;
    } else {
      return "";
    }
  }

  if (typeof window === "undefined") {
    return `${getStudioPublicUrl()}${cleanPath}`;
  }

  const host = window.location.hostname.toLowerCase();
  const origin = window.location.origin;

  // Already on the studio host (production or studio.localhost dev).
  if (host === "studio.eventalogy.com" || host.startsWith("studio.")) {
    return `${origin}${cleanPath}`;
  }

  // Local dev direct access on localhost -> map to /studio-app internal routes.
  if (host === "localhost" || host === "127.0.0.1") {
    if (cleanPath.startsWith("/preview/")) {
      return `${origin}/studio-app${cleanPath}`;
    }
    if (/^\/[^/]+_preview\/?$/.test(cleanPath)) {
      return `${origin}/studio-app/preview-slug${cleanPath}`;
    }
    return `${origin}/studio-app${cleanPath}`;
  }

  const configured = (process.env.NEXT_PUBLIC_STUDIO_URL || DEFAULT_STUDIO_URL).replace(/\/+$/, "");
  return `${configured}${cleanPath}`;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to legacy copy
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "true");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}
