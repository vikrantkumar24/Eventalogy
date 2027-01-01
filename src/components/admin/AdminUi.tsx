"use client";

import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";

export const ADMIN_FIELD =
  "w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3.5 py-2.5 text-sm text-[#f4eee2] outline-none placeholder:text-[#6c6151] focus:border-[#c9a24f] disabled:opacity-50";
export const ADMIN_LABEL =
  "mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[#9c8e79]";
export const ADMIN_CARD =
  "rounded-2xl border border-[#3b3123] bg-[#15110d]/95 shadow-[0_24px_80px_-48px_rgba(0,0,0,0.9)]";
export const ADMIN_BTN_PRIMARY =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-4 py-2.5 text-sm font-bold text-[#1b1308] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50";
export const ADMIN_BTN_SECONDARY =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-[#3a3024] bg-[#17120e] px-4 py-2.5 text-sm font-semibold text-[#e6c37c] transition hover:border-[#c9a24f] hover:text-white disabled:cursor-not-allowed disabled:opacity-50";
export const ADMIN_BTN_DANGER =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-[#6b2d34] bg-[#2a1317] px-4 py-2.5 text-sm font-semibold text-[#ffb4bc] transition hover:border-[#ff8a96] disabled:cursor-not-allowed disabled:opacity-50";
export const ADMIN_BTN_GHOST =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-[#3a3024] px-3 py-2 text-xs font-semibold text-[#c9bca6] transition hover:border-[#c9a24f] hover:text-white disabled:opacity-50";

export const ADMIN_H2 = "font-display text-3xl font-extrabold tracking-tight text-[#fbf5e8]";
export const ADMIN_SUBTITLE = "mt-2 max-w-3xl text-sm leading-relaxed text-[#a99c88]";

export function adminStr(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (typeof value === "object") {
    const obj = value as Record<string, any>;
    if (typeof obj.toDate === "function") {
      try {
        return obj.toDate().toISOString();
      } catch {
        // fall through
      }
    }
    if (typeof obj._seconds === "number") {
      return new Date(obj._seconds * 1000).toISOString();
    }
    if (typeof obj.seconds === "number") {
      return new Date(obj.seconds * 1000).toISOString();
    }
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

export function adminText(value: unknown, fallback = "—"): string {
  const text = adminStr(value).trim();
  return text || fallback;
}

export function formatDateTime(value: unknown): string {
  if (value === undefined || value === null || value === "") return "—";
  let iso = "";
  if (typeof value === "string") iso = value;
  else if (typeof value === "number") iso = new Date(value).toISOString();
  else if (typeof value === "object" && value) {
    const obj = value as Record<string, any>;
    if (typeof obj.toDate === "function") {
      try {
        iso = obj.toDate().toISOString();
      } catch {
        // ignore
      }
    } else if (typeof obj._seconds === "number") {
      iso = new Date(obj._seconds * 1000).toISOString();
    } else if (typeof obj.seconds === "number") {
      iso = new Date(obj.seconds * 1000).toISOString();
    }
  }
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatInr(value: unknown): string {
  if (value === undefined || value === null || value === "") return "—";
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return "—";
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

export function formatBytes(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return "—";
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${Math.round(n)} B`;
}

export function humanize(value: unknown): string {
  const text = adminStr(value);
  if (!text) return "—";
  return text.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function statusTone(status: unknown): string {
  const s = adminStr(status).toLowerCase();
  if (/(approv|accept|confirm|complete|final|paid|active|onboarded|interested)/.test(s)) {
    return "border-[#2b4a36] bg-[#12241a] text-[#8fe3b3]";
  }
  if (/(reject|declin|cancel|expire|failed|not_interested)/.test(s)) {
    return "border-[#6b2d34] bg-[#2a1317] text-[#ffb4bc]";
  }
  if (/(submitted|under_review|review|pending|new|contacted|onboarding|draft|sent|queued|skipped)/.test(s)) {
    return "border-[#5d4a27] bg-[#221a10] text-[#e6c27a]";
  }
  return "border-[#3a3024] bg-[#17120e] text-[#c9bca6]";
}

export function outboxTone(status: unknown): string {
  const s = adminStr(status).toLowerCase();
  if (s === "sent") return "border-[#2b4a36] bg-[#12241a] text-[#8fe3b3]";
  if (s === "failed") return "border-[#6b2d34] bg-[#2a1317] text-[#ffb4bc]";
  if (s === "skipped") return "border-[#5d4a27] bg-[#221a10] text-[#e6c27a]";
  return "border-[#3a3024] bg-[#17120e] text-[#c9bca6]";
}

export function StatusPill({
  status,
  tone,
  className = "",
}: {
  status: unknown;
  tone?: string;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 text-[10.5px] font-semibold ${tone ?? statusTone(status)} ${className}`}
    >
      {humanize(status)}
    </span>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-2 rounded-2xl border border-[#6b2d34] bg-[#2a1317] px-4 py-3 text-sm text-[#ffb4bc]">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="min-w-0 break-words">{message}</span>
    </div>
  );
}

export function NoticeBanner({
  message,
  tone = "success",
}: {
  message: string;
  tone?: "success" | "info";
}) {
  const styles =
    tone === "success"
      ? "border-[#2b4a36] bg-[#12241a] text-[#a7e9c3]"
      : "border-[#4b3c23] bg-[#1c160e] text-[#e6cf9c]";
  const Icon = tone === "success" ? CheckCircle2 : AlertTriangle;
  return (
    <div className={`flex items-start gap-2 rounded-2xl border px-4 py-3 text-sm ${styles}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="min-w-0 break-words">{message}</span>
    </div>
  );
}

export function LoadingRow({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 py-6 text-sm text-[#b8aa93]">
      <Loader2 className="h-4 w-4 animate-spin text-[#d6b25e]" />
      {label}
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-[#3a3024] bg-[#120f0c] px-4 py-8 text-center text-sm text-[#8f8069]">
      {children}
    </div>
  );
}

export function InfoField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border border-[#2c251c] bg-[#120f0c] px-3 py-2">
      <p className="text-[9.5px] font-semibold uppercase tracking-wide text-[#8f8069]">{label}</p>
      <div className="mt-0.5 break-words text-xs font-medium text-[#e8dcc8]">{children}</div>
    </div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#d6b25e]">{children}</h2>
  );
}

export function valueOrDash(value: unknown): string {
  return adminText(value, "—");
}
