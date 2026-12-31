"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import ToolWalkthroughStrip from "@/components/ToolWalkthroughStrip";
import {
  Laptop,
  Smartphone,
  ShieldCheck,
  Building2,
  ArrowRight,
  ExternalLink,
  CheckCircle2,
  Users,
  Download,
  Terminal,
} from "lucide-react";

const ANDROID_RELEASES_URL =
  "https://github.com/DeepannkarGupta0/Eventalogy/releases/tag/v1.1.0";
const STUDIO_APP_URL = (
  process.env.NEXT_PUBLIC_STUDIO_URL || "https://studio.eventalogy.com"
).replace(/\/+$/, "");

export default function WebAppGatewayPage() {
  const [context, setContext] = useState({ brief: "", item: "" });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setContext({
      brief: params.get("brief") || "",
      item: params.get("item") || "",
    });
  }, []);

  const studioParams = new URLSearchParams();
  if (context.brief) studioParams.set("brief", context.brief);
  if (context.item) studioParams.set("item", context.item);
  const studioEntryUrl = studioParams.toString()
    ? `${STUDIO_APP_URL}?${studioParams.toString()}`
    : STUDIO_APP_URL;

  return (
    <div className="min-h-screen bg-background text-textPrimary antialiased flex flex-col">

      <div className="flex-1">
        {/* ── 1. Clean Editorial Hero ───────────────────────────────────────── */}
        <section className="relative overflow-hidden border-b border-ink/10 bg-background py-16 md:py-24 px-4 sm:px-6 lg:px-8">
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(circle 340px at 10% 12%, rgba(212,175,55,0.14) 0%, transparent 72%), radial-gradient(circle 360px at 92% 20%, rgba(197,155,39,0.10) 0%, transparent 72%)",
            }}
          />
          <div className="relative mx-auto max-w-5xl space-y-6">
            <p className="inline-flex items-center gap-2 rounded-full border border-ink/10 bg-white/90 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.15em] text-textSecondary shadow-sm">
              <span className="h-2 w-2 rounded-full bg-accent" />
              Eventalogy Web Studio · 3D Event Studio · Partner App
            </p>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-[-0.04em] text-textPrimary leading-[1.06]">
              Plan and design events{" "}
              <span className="gradient-text">in one workspace.</span>
            </h1>

            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
              Clients and admins sign in to the Eventalogy Studio to answer five quick planner steps,
              arrange the plan on the 2D canvas with the AI assistant, open the view-only 3D venue, and
              share a read-only preview link. Vendors and venues onboard and manage their work in the
              Eventalogy Partner Android app.
            </p>

            {(context.item || context.brief) && (
              <div className="rounded-2xl border border-[#E8E2D5] bg-white p-4 text-sm text-slate-700 shadow-sm">
                {context.item && (
                  <p><span className="font-bold text-[#18181B]">Selected:</span> {context.item}</p>
                )}
                {context.brief && (
                  <p className="mt-1"><span className="font-bold text-[#18181B]">Your brief:</span> {context.brief}</p>
                )}
                <p className="mt-1 text-xs text-slate-500">
                  This selection is carried into the Studio link below.
                </p>
              </div>
            )}

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <a
                href={studioEntryUrl}
                className="gradient-cta inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold text-white shadow-glow transition"
              >
                <span>Open Eventalogy Studio</span>
                <ArrowRight className="h-4 w-4" />
              </a>

              <a
                href={studioEntryUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-[#D4AF37] bg-[#FFF8E7] px-5 py-3 text-sm font-semibold text-[#78350F] hover:bg-[#FEF0C7] transition-colors"
              >
                <span>Studio login · Plan with us</span>
                <ExternalLink className="h-4 w-4" />
              </a>

              <a
                href={ANDROID_RELEASES_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-[#E8E2D5] bg-white px-5 py-3 text-sm font-semibold text-[#18181B] hover:border-[#D4AF37] transition-colors"
              >
                <Download className="h-4 w-4 text-[#B8860B]" />
                <span>Partner app beta (GitHub)</span>
              </a>

              <Link
                href="/releases"
                className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-white px-5 py-3 text-sm font-bold text-textPrimary hover:border-accent transition-colors"
              >
                <Terminal className="h-4 w-4 text-accent-dark" />
                <span>MCP server &amp; connectors</span>
              </Link>
            </div>
          </div>
        </section>

        <ToolWalkthroughStrip dark />

        {/* ── 3. Who It's Built For (3 Role Workspaces) ─────────────────────── */}
        <section className="py-16 md:py-20 px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-6xl space-y-10">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-bold uppercase tracking-widest text-[#B8860B]">
                Web Studio for clients &amp; admins · Partner app for vendors &amp; venues
              </p>
              <h2 className="font-outfit text-3xl sm:text-4xl font-black text-[#18181B] tracking-tight">
                The right workspace for each role
              </h2>
              <p className="text-sm sm:text-base text-slate-600">
                Clients, hosts and admins work in the browser so they always get the latest planning and
                3D features. Vendors and venues use the dedicated Android onboarding app.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Client */}
              <div className="rounded-3xl border border-[#E8E2D5] bg-white p-7 flex flex-col justify-between shadow-sm hover:border-[#D4AF37] transition-colors">
                <div className="space-y-4">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FFF8E7] border border-[#FDE68A] text-[#B8860B]">
                    <Users className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      For Hosts &amp; Organizers
                    </p>
                    <h3 className="font-outfit text-xl font-bold text-[#18181B] mt-1">
                      Client Planner
                    </h3>
                  </div>
                  <ul className="space-y-2 text-xs sm:text-sm text-slate-600">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>Browse listed venues and production partners across India</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>Review quotes from vendors after your plan is approved</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>Track payments across 4 flexible payment plans</span>
                    </li>
                  </ul>
                </div>

                <div className="pt-6 mt-6 border-t border-slate-100">
                  <a
                    href={studioEntryUrl}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#B8860B] hover:underline"
                  >
                    <span>Open Studio (sign in)</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>

              {/* Vendor */}
              <div className="rounded-3xl border border-[#E8E2D5] bg-white p-7 flex flex-col justify-between shadow-sm hover:border-[#D4AF37] transition-colors">
                <div className="space-y-4">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      For Venues &amp; Crews
                    </p>
                    <h3 className="font-outfit text-xl font-bold text-[#18181B] mt-1">
                      Vendor Partner Hub
                    </h3>
                  </div>
                  <ul className="space-y-2 text-xs sm:text-sm text-slate-600">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>Receive matching quote requests and client enquiries directly</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>Manage portfolio, base tariffs &amp; booking calendar</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>Track payment stages &amp; completion sign-off</span>
                    </li>
                  </ul>
                </div>

                <div className="pt-6 mt-6 border-t border-slate-100">
                  <Link
                    href="/partner"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:underline"
                  >
                    <span>Partner with Eventalogy</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>

              {/* Operations & Escrow */}
              <div className="rounded-3xl border border-[#E8E2D5] bg-white p-7 flex flex-col justify-between shadow-sm hover:border-[#D4AF37] transition-colors">
                <div className="space-y-4">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 border border-slate-200 text-[#18181B]">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      For Directors &amp; Ops
                    </p>
                    <h3 className="font-outfit text-xl font-bold text-[#18181B] mt-1">
                      Production &amp; Protected Payments
                    </h3>
                  </div>
                  <ul className="space-y-2 text-xs sm:text-sm text-slate-600">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>Review partner listings and manage catalog details</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>Review event completion evidence &amp; disputes</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>Approve payment stages with a clear record</span>
                    </li>
                  </ul>
                </div>

                <div className="pt-6 mt-6 border-t border-slate-100">
                  <Link
                    href="/pricing#payments"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#18181B] hover:text-[#B8860B] transition-colors"
                  >
                    <span>Read how payments work</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── 4. Mobile App & MCP Releases Strips ─────────────────────────── */}
        <section className="pb-16 px-4 sm:px-6 lg:px-8 space-y-4">
          <div className="mx-auto max-w-6xl rounded-2xl border border-[#E8E2D5] bg-white px-6 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div className="space-y-1">
              <p className="text-sm font-bold text-[#18181B]">
                Vendor or venue partner? Use the Eventalogy Partner app.
              </p>
              <p className="text-xs text-slate-600">
                Onboard your business, publish availability and manage enquiries and bookings from the
                Android partner app. Clients and admins plan on the web Studio.
              </p>
            </div>
            <a
              href={ANDROID_RELEASES_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#D4AF37] bg-[#FFF8E7] px-5 py-2.5 text-xs font-bold text-[#78350F] hover:bg-[#FEF0C7] transition-colors shrink-0"
            >
              <Smartphone className="h-4 w-4 text-[#B8860B]" />
              <span>View Partner app (GitHub)</span>
            </a>
          </div>

          <div className="mx-auto max-w-6xl rounded-2xl border border-[#E8E2D5] bg-white px-6 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div className="space-y-1">
              <p className="text-sm font-bold text-[#18181B]">
                Connect Eventalogy to Antigravity, Claude, Gemini CLI, Cursor &amp; more
              </p>
              <p className="text-xs text-slate-600">
                Download the @eventology/mcp package, manage connector keys in Studio Connectors, and copy the 7 MCP client config presets.
              </p>
            </div>
            <Link
              href="/releases"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#18181B] px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800 transition-colors shrink-0"
            >
              <Terminal className="h-4 w-4 text-[#D4AF37]" />
              <span>MCP server &amp; connectors</span>
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
