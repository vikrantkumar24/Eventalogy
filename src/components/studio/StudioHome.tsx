"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  Calendar,
  ClipboardList,
  Gem,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  Ruler,
  Sparkles,
  Users,
  Wrench,
} from "lucide-react";
import { listDesigns } from "@/components/wedding3d/api";
import { getIdTokenSafe } from "@/components/wedding3d/firebaseAuth";
import type { DesignPlan } from "@/components/wedding3d/types";
import { useStudioSession } from "./StudioSession";
import { joinStudioPath, useStudioBase } from "./studioPaths";

function formatUpdated(value?: string): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function planSummary(plan: DesignPlan): string {
  const room = plan.room;
  const dims = `${Math.round(room.widthM * 10) / 10}m × ${Math.round(room.lengthM * 10) / 10}m`;
  if (room.shape === "custom" && room.spaces?.length) {
    return `Custom outline (${room.spaces.length} space${room.spaces.length === 1 ? "" : "s"}) · ${dims}`;
  }
  if (room.shape === "l_shape") return `L-shaped · ${dims}`;
  return `Rectangle · ${dims}`;
}

export default function StudioHome() {
  const { user, signOut } = useStudioSession();
  const base = useStudioBase();
  const [designs, setDesigns] = useState<DesignPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const token = await getIdTokenSafe(user);
        const list = await listDesigns(token);
        if (cancelled) return;
        const sorted = [...list].sort((a, b) => {
          const ta = new Date(a.updatedAt || a.createdAt || 0).getTime();
          const tb = new Date(b.updatedAt || b.createdAt || 0).getTime();
          return tb - ta;
        });
        setDesigns(sorted);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Could not load your plans.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, reloadTick]);

  const signOutClick = useCallback(() => {
    void signOut();
  }, [signOut]);

  return (
    <div className="min-h-screen bg-[#0c0a08] text-[#f4eee2]">
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            "radial-gradient(900px circle at 12% 8%, rgba(214,178,94,0.14), transparent 58%), radial-gradient(700px circle at 88% 90%, rgba(232,160,168,0.09), transparent 58%)",
        }}
      />
      <div className="relative mx-auto flex min-h-screen w-full max-w-6xl flex-col px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2a231a] pb-5">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2a2013] to-[#1a140d] ring-1 ring-[#4b3c23]">
              <Gem className="h-5 w-5 text-[#e4bf72]" />
            </span>
            <div className="leading-tight">
              <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#b7a583]">
                EVENTALOGY
              </p>
              <p className="text-base font-bold text-[#f8f1e4]">Studio</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {user?.email && (
              <span className="hidden rounded-full border border-[#332b20] bg-[#15110d] px-3 py-1.5 text-[11px] text-[#b8aa93] sm:inline-block">
                {user.email}
              </span>
            )}
            <a
              href={joinStudioPath("/party", base)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#3a3024] px-3 py-2 text-xs font-semibold text-[#c9bca6] transition hover:border-[#c9a24f] hover:text-white"
            >
              <Users className="h-3.5 w-3.5" /> Party rooms
            </a>
            <a
              href={joinStudioPath("/work-orders", base)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#3a3024] px-3 py-2 text-xs font-semibold text-[#c9bca6] transition hover:border-[#c9a24f] hover:text-white"
            >
              <ClipboardList className="h-3.5 w-3.5" /> Work orders
            </a>
            <a
              href={joinStudioPath("/event-tools", base)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#4a3c24] bg-[#1c160e] px-3 py-2 text-xs font-bold text-[#f1d189] transition hover:border-[#d6b25e]"
            >
              <Wrench className="h-3.5 w-3.5" /> Event tools
            </a>
            <button
              type="button"
              onClick={signOutClick}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#3a3024] px-3 py-2 text-xs font-semibold text-[#c9bca6] transition hover:border-[#c9a24f] hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign out
            </button>
          </div>
        </header>

        <main className="flex-1 py-8 sm:py-10">
          <section className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr] lg:items-stretch">
            <a
              href={joinStudioPath("/plan", base)}
              className="group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-[#4a3c24] bg-gradient-to-br from-[#221a10] via-[#17120d] to-[#120f0c] p-7 shadow-[0_30px_90px_-40px_rgba(0,0,0,0.9)] transition hover:border-[#d6b25e] sm:p-9"
            >
              <div
                className="pointer-events-none absolute inset-0 opacity-70"
                style={{
                  background:
                    "radial-gradient(520px circle at 85% 15%, rgba(214,178,94,0.20), transparent 62%)",
                }}
              />
              <div className="relative">
                <span className="inline-flex items-center gap-2 rounded-full border border-[#5b492a] bg-[#1c160e] px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#e4bf72]">
                  <Sparkles className="h-3.5 w-3.5" /> Main option
                </span>
                <h1 className="mt-5 font-display text-4xl font-extrabold tracking-[-0.03em] text-[#fbf5e8] sm:text-5xl">
                  Plan with us
                </h1>
                <p className="mt-3 max-w-md text-sm leading-relaxed text-[#b7aa96] sm:text-base">
                  Chat with Stud — tell us the event type, guests, room size, layout
                  and outline — then check your editable brief and open the 2D floor
                  plan, with an optional 3D view and shareable preview.
                </p>
              </div>
              <div className="relative mt-8 inline-flex w-fit items-center gap-2 rounded-2xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-5 py-3 text-sm font-bold text-[#1b1308] transition group-hover:brightness-105">
                <Plus className="h-4 w-4" /> Start with Stud
                <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
              </div>
            </a>

            <div className="flex flex-col justify-between rounded-3xl border border-[#2f281f] bg-[#120f0c] p-6 sm:p-7">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#a4926f]">
                  What you get
                </p>
                <ul className="mt-4 space-y-3 text-sm text-[#cdbfa9]">
                  <li className="flex items-start gap-2.5">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#d6b25e]" />
                    Adaptive chat brief with Stud: grouped questions, must-have chips, verified venue/vendor picks and 2–3 floor plan options to choose from.
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#d6b25e]" />
                    Editable 2D planner with zone clearances, legend &amp; counts, richer event library, AI assistant and owner-only 2D exports.
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#d6b25e]" />
                    Tier-based 3D view and gated 3D exports (2D only under ₹2L · optional ₹2L–₹5L · included above ₹5L). DXF and Blender exports from the saved plan.
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#d6b25e]" />
                    Party rooms for co-planning with family, work-order approvals, read-only preview links and the detailed 5-step form.
                  </li>
                </ul>
              </div>
              <p className="mt-6 text-[11px] leading-relaxed text-[#7d705e]">
                Preliminary planning visual only — verify dimensions, exits and safety on site.
              </p>
            </div>
          </section>

          <section className="mt-6 grid gap-3 sm:grid-cols-2">
            <a
              href={joinStudioPath("/event-tools", base)}
              className="group flex items-start gap-3 rounded-3xl border border-[#3b3123] bg-[#120f0c] p-5 transition hover:border-[#c9a24f] hover:bg-[#17130e]"
            >
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[#44371f] bg-[#1c160e] text-[#e4bf72]">
                <Wrench className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-[#f7f0e2] group-hover:text-white">
                  Event tools
                </span>
                <span className="mt-1 block text-[11.5px] leading-relaxed text-[#a99b86]">
                  Weather forecast, tier &amp; 3D gating, legal permits, post-event closure,
                  marketing content, hospitality, spatial engineering, invoices &amp; POs.
                </span>
                <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-[#e2bf76]">
                  Open event tools <ArrowRight className="h-3 w-3 transition group-hover:translate-x-0.5" />
                </span>
              </span>
            </a>
            <a
              href={joinStudioPath("/work-orders", base)}
              className="group flex items-start gap-3 rounded-3xl border border-[#3b3123] bg-[#120f0c] p-5 transition hover:border-[#c9a24f] hover:bg-[#17130e]"
            >
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[#44371f] bg-[#1c160e] text-[#e4bf72]">
                <ClipboardList className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-[#f7f0e2] group-hover:text-white">
                  Work orders &amp; payments
                </span>
                <span className="mt-1 block text-[11.5px] leading-relaxed text-[#a99b86]">
                  Review vendor quotations, approve change requests, pay client instalments and
                  download invoices / purchase orders from accepted work orders.
                </span>
                <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-[#e2bf76]">
                  Open work orders <ArrowRight className="h-3 w-3 transition group-hover:translate-x-0.5" />
                </span>
              </span>
            </a>
          </section>

          <section className="mt-10">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#a4926f]">
                  Recent plans
                </p>
                <h2 className="mt-1 text-lg font-bold text-[#f7f0e2]">
                  Continue planning
                </h2>
              </div>
              {!loading && (
                <button
                  type="button"
                  onClick={() => setReloadTick((n) => n + 1)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#3a3024] px-3 py-2 text-xs font-semibold text-[#c9bca6] transition hover:border-[#c9a24f] hover:text-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Refresh
                </button>
              )}
            </div>

            {loading && (
              <div className="mt-5 flex items-center gap-3 rounded-2xl border border-[#2f281f] bg-[#120f0c] px-5 py-6 text-sm text-[#c9bca6]">
                <Loader2 className="h-4 w-4 animate-spin text-[#d6b25e]" />
                Loading your plans…
              </div>
            )}

            {error && !loading && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#5c2a30] bg-[#1d1113] px-5 py-4 text-sm text-[#ffb9c0]">
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => setReloadTick((n) => n + 1)}
                  className="rounded-xl border border-[#6b3a40] px-3 py-1.5 text-xs font-semibold text-[#ffd0d5]"
                >
                  Try again
                </button>
              </div>
            )}

            {!loading && !error && designs.length === 0 && (
              <div className="mt-5 rounded-2xl border border-dashed border-[#3a3024] bg-[#110e0b] px-5 py-8 text-center">
                <p className="text-sm font-semibold text-[#d8c9b2]">
                  No plans yet
                </p>
                <p className="mt-1 text-xs text-[#8f8069]">
                  Start with “Plan with us” above to create your first plan.
                </p>
              </div>
            )}

            {!loading && !error && designs.length > 0 && (
              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {designs.map((design) => {
                  const href = joinStudioPath(
                    `/workspace?designId=${encodeURIComponent(design.designId || "")}`,
                    base
                  );
                  return (
                    <a
                      key={design.designId || `${design.eventTitle}-${design.updatedAt}`}
                      href={href}
                      className="group flex flex-col rounded-2xl border border-[#2f281f] bg-[#120f0c] p-4 transition hover:border-[#c9a24f] hover:bg-[#17130e]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="rounded-full border border-[#3a3024] bg-[#1a1510] px-2.5 py-0.5 text-[10px] font-semibold text-[#d6b25e]">
                          {design.eventTypeLabel || design.eventType || "Event"}
                        </span>
                        <span className="text-[10px] text-[#8a7c68]">
                          v{design.version} · r{design.revision}
                        </span>
                      </div>
                      <h3 className="mt-3 line-clamp-2 text-sm font-bold text-[#f7f0e2] group-hover:text-white">
                        {design.eventTitle || "Untitled event plan"}
                      </h3>
                      <div className="mt-3 space-y-1.5 text-[11px] text-[#a99b86]">
                        <p className="flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5 text-[#c9a24f]" />
                          {design.guestCount} guests · {design.layoutMode}
                        </p>
                        <p className="flex items-center gap-1.5">
                          <Ruler className="h-3.5 w-3.5 text-[#c9a24f]" />
                          {planSummary(design)}
                        </p>
                        {design.updatedAt && (
                          <p className="flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-[#c9a24f]" />
                            {formatUpdated(design.updatedAt)}
                          </p>
                        )}
                      </div>
                      <span className="mt-4 inline-flex items-center gap-1 text-[11px] font-bold text-[#e2bf76]">
                        Open plan <ArrowRight className="h-3 w-3 transition group-hover:translate-x-0.5" />
                      </span>
                    </a>
                  );
                })}
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}
