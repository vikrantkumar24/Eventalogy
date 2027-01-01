"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy, Loader2 } from "lucide-react";

export const ET_FIELD =
  "w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3 py-2 text-xs text-[#f4eee2] outline-none placeholder:text-[#6c6151] focus:border-[#c9a24f] disabled:opacity-50";
export const ET_LABEL =
  "mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[#9c8e79]";
export const ET_CARD =
  "rounded-3xl border border-[#3b3123] bg-[#15110d]/95 p-4 shadow-[0_24px_80px_-48px_rgba(0,0,0,0.9)] sm:p-5";
export const ET_BTN_PRIMARY =
  "inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-4 py-2.5 text-xs font-bold text-[#1b1308] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50";
export const ET_BTN_GHOST =
  "inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#3a3024] bg-[#17120e] px-3 py-2 text-xs font-semibold text-[#d8cab4] transition hover:border-[#c9a24f] hover:text-white disabled:cursor-not-allowed disabled:opacity-50";
export const ET_BTN_SMALL =
  "inline-flex items-center justify-center gap-1 rounded-lg border border-[#3a3024] bg-[#17120e] px-2.5 py-1.5 text-[10px] font-bold text-[#e6c27a] transition hover:border-[#c9a24f] hover:text-white disabled:cursor-not-allowed disabled:opacity-45";
export const ET_CHIP =
  "inline-flex items-center gap-1 rounded-full border border-[#3a3024] bg-[#17120e] px-2.5 py-1 text-[10.5px] text-[#d0c2aa]";

export function humanize(value: unknown): string {
  const text = value === undefined || value === null ? "" : String(value);
  if (!text) return "—";
  return text.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function fmtDateTime(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function fmtDate(value?: string | null): string {
  if (!value) return "—";
  const text = String(value);
  const date = new Date(text.length <= 10 ? `${text}T00:00:00` : text);
  if (Number.isNaN(date.getTime())) return text;
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function inr(value: unknown): string {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return "—";
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

export function statusTone(status: unknown): string {
  const s = String(status ?? "").toLowerCase();
  if (/(approv|accept|confirm|complete|paid|fulfilled|active|ready|low|issued_final|included)/.test(s)) {
    return "border-[#2b4a36] bg-[#12241a] text-[#8fe3b3]";
  }
  if (/(reject|declin|cancel|expire|critical|high|exceeded|error|failed)/.test(s)) {
    return "border-[#6b2d34] bg-[#2a1317] text-[#ffb4bc]";
  }
  if (/(pending|draft|submitted|in_progress|review|optional|medium|tight|warning|requires)/.test(s)) {
    return "border-[#5d4a27] bg-[#221a10] text-[#e6c27a]";
  }
  return "border-[#3a3024] bg-[#17120e] text-[#c9bca6]";
}

export function EtBadge({
  children,
  tone,
  status,
}: {
  children?: ReactNode;
  tone?: string;
  status?: unknown;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[9.5px] font-semibold ${
        tone ?? statusTone(status)
      }`}
    >
      {children ?? humanize(status)}
    </span>
  );
}

export function EtNotice({
  tone = "info",
  children,
}: {
  tone?: "error" | "success" | "info" | "warning";
  children: ReactNode;
}) {
  const classes =
    tone === "error"
      ? "border-[#6b2d34] bg-[#2a1317] text-[#ffb4bc]"
      : tone === "success"
        ? "border-[#2b4a36] bg-[#12241a] text-[#8fe3b3]"
        : tone === "warning"
          ? "border-[#5d4a27] bg-[#221a10] text-[#e6c27a]"
          : "border-[#3b3123] bg-[#12100d] text-[#b8aa93]";
  return (
    <div className={`rounded-xl border px-3.5 py-2.5 text-[11px] leading-relaxed ${classes}`}>
      {children}
    </div>
  );
}

export function EtLoading({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 py-4 text-xs text-[#b8aa93]">
      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#d6b25e]" /> {label}
    </div>
  );
}

export function EtEmpty({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-[#3a3024] bg-[#110e0b] px-4 py-6 text-center text-xs leading-relaxed text-[#8f8069]">
      {children}
    </div>
  );
}

export function ToolCard({
  icon,
  title,
  subtitle,
  right,
  children,
}: {
  icon?: ReactNode;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={ET_CARD}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          {icon ? (
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#44371f] bg-[#1c160e] text-[#e4bf72]">
              {icon}
            </span>
          ) : null}
          <div className="min-w-0">
            <h2 className="font-display text-lg font-extrabold tracking-tight text-[#fbf5e8]">
              {title}
            </h2>
            {subtitle ? (
              <p className="mt-1 max-w-2xl text-[11px] leading-relaxed text-[#9c8e79]">
                {subtitle}
              </p>
            ) : null}
          </div>
        </div>
        {right ? <div className="flex shrink-0 flex-wrap items-center gap-1.5">{right}</div> : null}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };
  return (
    <button type="button" onClick={() => void onCopy()} className={ET_BTN_SMALL}>
      {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
      {copied ? "Copied" : label}
    </button>
  );
}
