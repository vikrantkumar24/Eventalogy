/**
 * Shared helpers for the Eventalogy V2 platform backend modules
 * (partner onboarding, work orders, planning parties, planning fees).
 */

export class PlatformApiError extends Error {
  status: number;
  code?: string;
  details?: Record<string, any>;

  constructor(message: string, status = 400, code?: string, details?: Record<string, any>) {
    super(message);
    this.name = "PlatformApiError";
    this.status = status;
    this.code = code;
    if (details) this.details = details;
  }
}

export function platformError(
  message: string,
  status = 400,
  code?: string,
  details?: Record<string, any>
): PlatformApiError {
  return new PlatformApiError(message, status, code, details);
}

export function asRecord(value: unknown): Record<string, any> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, any>)
    : {};
}

export function cleanString(value: unknown, maxLength = 500): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

export function cleanStringArray(value: unknown, maxItems = 100): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (item === null || item === undefined) continue;
    const s = String(item).trim();
    if (!s || seen.has(s)) continue;
    seen.add(s);
    out.push(s.slice(0, 200));
    if (out.length >= maxItems) break;
  }
  return out;
}

export function toFiniteNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value.replace(/,/g, "").trim());
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

export function toNonNegativeNumber(value: unknown, fallback = 0): number {
  const n = toFiniteNumber(value);
  if (n === undefined || n < 0) return fallback;
  return n;
}

export function toIsoDate(value?: Date | string | number | null): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" && value.trim()) {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return new Date(value).toISOString();
  }
  return new Date().toISOString();
}

export function isAdminUser(user: any): boolean {
  return Boolean(user && user.role === "admin");
}

export function normalizeEmail(value: unknown): string {
  const s = cleanString(value, 200).toLowerCase();
  return s;
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/** Digits-only phone normalisation for duplicate/format checks. */
export function normalizePhoneDigits(value: unknown): string {
  return String(value ?? "").replace(/[^\d]/g, "");
}

export function isValidPhone(value: unknown): boolean {
  const digits = normalizePhoneDigits(value);
  return digits.length >= 10 && digits.length <= 13;
}

export function normalizeHeaderKey(key: string): string {
  return String(key || "")
    .replace(/^\uFEFF/, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase();
}

export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((v) => stripUndefined(v)) as unknown as T;
  }
  if (value && typeof value === "object" && !(value instanceof Date)) {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value as Record<string, any>)) {
      if (v === undefined) continue;
      out[k] = stripUndefined(v);
    }
    return out as T;
  }
  return value;
}

/** Sends a PlatformApiError or generic error through an Express response. */
export function sendPlatformError(
  res: any,
  err: any,
  fallbackMessage = "Request failed."
): void {
  const status =
    err instanceof PlatformApiError
      ? err.status
      : typeof err?.status === "number" && err.status >= 400 && err.status < 600
      ? err.status
      : 500;
  const payload: Record<string, any> = {
    success: false,
    error: status >= 500 ? fallbackMessage : err?.message || fallbackMessage,
  };
  if (err?.code) payload.code = err.code;
  if (err instanceof PlatformApiError && err.details) {
    Object.assign(payload, err.details);
  }
  res.status(status).json(payload);
}
