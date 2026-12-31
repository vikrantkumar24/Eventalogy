export const DEFAULT_STUDIO_HOST = "studio.eventalogy.com";
export const DEFAULT_STUDIO_URL = `https://${DEFAULT_STUDIO_HOST}`;

/** Normalize a Host header (strip port, trim, lowercase). */
export function normalizeHostname(hostHeader: string | null | undefined): string {
  return String(hostHeader || "")
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
    .replace(/:\d+$/, "");
}

export function getConfiguredStudioHosts(): string[] {
  const raw = process.env.STUDIO_HOSTS || "";
  const hosts = raw
    .split(",")
    .map((entry) => normalizeHostname(entry))
    .filter(Boolean);
  return hosts.length > 0 ? hosts : [DEFAULT_STUDIO_HOST];
}

/** True for the dedicated Studio host (and dev-only localhost studio hosts / local overrides). */
export function isStudioHostname(hostname: string): boolean {
  const host = normalizeHostname(hostname);
  if (!host) return false;
  if (getConfiguredStudioHosts().includes(host)) return true;

  // Local testing only — never enabled in production builds.
  if (process.env.NODE_ENV !== "production") {
    if (host === "studio.localhost" || host === "studio.127.0.0.1") return true;
    if (host.startsWith("studio.") && (host.endsWith(".localhost") || host.endsWith(".127.0.0.1"))) {
      return true;
    }
  }
  return false;
}

export function isLocalHostname(hostname: string): boolean {
  const host = normalizeHostname(hostname);
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host.endsWith(".localhost");
}

/** Public origin of the Studio app used by marketing CTAs and share links. */
export function getStudioPublicUrl(): string {
  return (process.env.NEXT_PUBLIC_STUDIO_URL || DEFAULT_STUDIO_URL).replace(/\/+$/, "");
}
