"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Gem, Loader2 } from "lucide-react";
import type { DesignPlan } from "@/components/wedding3d/types";
import PlanCanvas from "./PlanCanvas";

type PreviewMode = "token_slug" | "slug_preview";

function tokenCandidates(segment: string, mode: PreviewMode): string[] {
  const seg = decodeURIComponent(segment || "").trim();
  const out: string[] = [];
  const add = (value: string) => {
    const token = value.trim();
    if (token && !out.includes(token)) out.push(token);
  };

  if (mode === "token_slug") {
    // /preview/<token>_<slug>
    for (let i = 0; i < seg.length; i += 1) {
      if (seg[i] === "_") add(seg.slice(0, i));
    }
    add(seg);
    return out;
  }

  // /<slug>-<token>_preview
  const base = seg.replace(/_preview$/i, "");
  const dashPositions: number[] = [];
  for (let i = 0; i < base.length; i += 1) {
    if (base[i] === "-") dashPositions.push(i);
  }
  // Most likely token starts after the last dash; then try other suffixes.
  for (let i = dashPositions.length - 1; i >= 0; i -= 1) {
    add(base.slice(dashPositions[i] + 1));
  }
  add(base);
  return out;
}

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

function toPreviewPlan(raw: any): DesignPlan {
  const data = raw?.preview ?? raw?.plan ?? raw?.design ?? raw?.data ?? raw ?? {};
  const roomRaw = data.room || {};
  const widthM = Number(roomRaw.widthM) || 10;
  const lengthM = Number(roomRaw.lengthM) || 10;
  const openSky = Boolean(roomRaw.openSky);
  const room = {
    widthM,
    lengthM,
    ceilingHeightM: openSky ? null : (roomRaw.ceilingHeightM ?? null),
    openSky,
    areaM2: Number(roomRaw.areaM2) || widthM * lengthM,
    ...(roomRaw.source ? { source: roomRaw.source } : {}),
    ...(roomRaw.shape ? { shape: roomRaw.shape } : {}),
    ...(roomRaw.notch ? { notch: roomRaw.notch } : {}),
    ...(roomRaw.spaces ? { spaces: roomRaw.spaces } : {}),
  };
  return {
    schemaVersion: String(data.schemaVersion || "public-preview"),
    designId: data.designId,
    eventTitle: data.title || data.eventTitle || "Shared event plan",
    eventType: String(data.eventType || "wedding"),
    eventTypeLabel: String(data.eventTypeLabel || data.eventType || "Event"),
    layoutMode: String(data.layoutMode || "banquet"),
    style: data.style,
    guestCount: Number(data.guestCount) || 0,
    seatedCapacity: Number(data.seatedCapacity) || 0,
    room,
    units: "m",
    origin: "top_left",
    objects: Array.isArray(data.objects) ? data.objects : [],
    exits: Array.isArray(data.exits) ? data.exits : [],
    aisles: Array.isArray(data.aisles) ? data.aisles : [],
    validation: { passed: true, issues: [], errorCount: 0, warningCount: 0 },
    bom: [],
    assumptions: [],
    warnings: [],
    version: Number(data.version) || 1,
    revision: Number(data.revision) || 0,
    requiresReview: false,
    updatedAt: String(data.updatedAt || ""),
  };
}

export default function PublicPreview({
  segment,
  mode,
}: {
  segment: string;
  mode: PreviewMode;
}) {
  const [plan, setPlan] = useState<DesignPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const candidates = useMemo(() => tokenCandidates(segment, mode), [segment, mode]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      let lastMessage = "";
      for (const token of candidates) {
        try {
          const response = await fetch(`/api/public/preview/${encodeURIComponent(token)}`, {
            method: "GET",
            headers: { Accept: "application/json" },
            cache: "no-store",
          });
          if (response.ok) {
            const data = await response.json();
            if (!cancelled) {
              setPlan(toPreviewPlan(data));
              setLoading(false);
            }
            return;
          }
          if (response.status === 404 || response.status === 400 || response.status === 410) {
            continue;
          }
          let message = "";
          try {
            const body = await response.json();
            message = body?.error || "";
          } catch {
            message = "";
          }
          lastMessage = message || "This preview link could not be loaded.";
          // For non-404 errors try other candidates, then show the message.
        } catch {
          lastMessage = "Could not reach the preview service. Check your connection and try again.";
        }
      }
      if (!cancelled) {
        setError(
          lastMessage ||
            "This preview link is invalid or the owner has turned it off."
        );
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [candidates]);

  if (loading && !plan) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0c0a08] text-[#e9dcc4]">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[#4c3e27] bg-[#1a150f]">
          <Gem className="h-6 w-6 animate-pulse text-[#d6b25e]" />
        </div>
        <Loader2 className="h-4 w-4 animate-spin text-[#d6b25e]" />
        <p className="text-sm font-semibold text-[#d6c7ad]">Opening shared plan preview…</p>
      </div>
    );
  }

  if (error && !plan) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0c0a08] px-4 text-[#f4eee2]">
        <div className="w-full max-w-md rounded-3xl border border-[#3b3123] bg-[#14100c] p-8 text-center">
          <AlertTriangle className="mx-auto mb-3 h-7 w-7 text-[#ffb48a]" />
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#d6b25e]">
            EVENTALOGY STUDIO
          </p>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-[#fbf5e8]">
            Preview unavailable
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#a99c88]">{error}</p>
        </div>
      </div>
    );
  }

  if (!plan) return null;

  const room = plan.room;
  const roomMeta = room.openSky
    ? "Open sky"
    : `Ceiling ${room.ceilingHeightM ?? "—"}m`;
  const outlineLabel =
    room.shape === "custom" && room.spaces?.length
      ? `Custom outline (${room.spaces.length} space${room.spaces.length === 1 ? "" : "s"})`
      : room.shape === "l_shape"
        ? "L-shaped room"
        : "Rectangle";

  return (
    <div className="min-h-screen bg-[#0c0a08] text-[#f4eee2]">
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            "radial-gradient(900px circle at 12% 8%, rgba(214,178,94,0.10), transparent 58%), radial-gradient(700px circle at 88% 90%, rgba(232,160,168,0.06), transparent 58%)",
        }}
      />
      <div className="relative mx-auto flex min-h-screen w-full max-w-6xl flex-col px-4 py-5 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2a231a] pb-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#2a2013] to-[#1a140d] ring-1 ring-[#4b3c23]">
              <Gem className="h-4 w-4 text-[#e4bf72]" />
            </span>
            <div className="leading-tight">
              <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#b7a583]">EVENTALOGY</p>
              <p className="text-sm font-bold text-[#f8f1e4]">Shared plan preview</p>
            </div>
          </div>
          <span className="rounded-full border border-[#3a3024] bg-[#15110d] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
            Read-only
          </span>
        </header>

        <main className="flex-1 py-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#a4926f]">
                {plan.eventTypeLabel} · {plan.layoutMode}
              </p>
              <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#fbf5e8] sm:text-3xl">
                {plan.eventTitle}
              </h1>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px] text-[#b8aa93]">
              <span className="rounded-full border border-[#332b20] bg-[#15110d] px-3 py-1.5">
                {plan.guestCount} guests · {plan.seatedCapacity} seated
              </span>
              <span className="rounded-full border border-[#332b20] bg-[#15110d] px-3 py-1.5">
                {roomMeta}
              </span>
              <span className="rounded-full border border-[#332b20] bg-[#15110d] px-3 py-1.5">
                v{plan.version} · r{plan.revision}
              </span>
            </div>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_270px]">
            <div className="overflow-hidden rounded-3xl border border-[#332b20] bg-[#0d0b09] p-2 shadow-2xl">
              <div className="h-[58vh] min-h-[380px] w-full sm:h-[64vh]">
                <PlanCanvas plan={plan} interactive={false} />
              </div>
            </div>
            <aside className="space-y-3">
              <div className="rounded-2xl border border-[#2f281f] bg-[#120f0c] p-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#a4926f]">
                  Plan details
                </p>
                <dl className="mt-3 space-y-2.5 text-xs">
                  <div>
                    <dt className="text-[10px] uppercase tracking-wide text-[#7f7260]">Room</dt>
                    <dd className="mt-0.5 font-semibold text-[#e8dcc8]">
                      {Math.round(room.widthM * 10) / 10}m × {Math.round(room.lengthM * 10) / 10}m ·{" "}
                      {outlineLabel}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] uppercase tracking-wide text-[#7f7260]">Area</dt>
                    <dd className="mt-0.5 font-semibold text-[#e8dcc8]">
                      {Math.round((room.areaM2 || room.widthM * room.lengthM) * 10) / 10} m²
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] uppercase tracking-wide text-[#7f7260]">Layout</dt>
                    <dd className="mt-0.5 font-semibold text-[#e8dcc8]">{plan.layoutMode}</dd>
                  </div>
                  <div>
                    <dt className="text-[10px] uppercase tracking-wide text-[#7f7260]">Contents</dt>
                    <dd className="mt-0.5 font-semibold text-[#e8dcc8]">
                      {plan.objects.length} pieces · {plan.exits.length} exits · {plan.aisles.length} aisles
                    </dd>
                  </div>
                  {plan.updatedAt && (
                    <div>
                      <dt className="text-[10px] uppercase tracking-wide text-[#7f7260]">Last updated</dt>
                      <dd className="mt-0.5 font-semibold text-[#e8dcc8]">
                        {formatUpdated(plan.updatedAt)}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>
              <div className="rounded-2xl border border-[#2f281f] bg-[#120f0c] p-4 text-[10.5px] leading-relaxed text-[#8f8069]">
                This is a read-only shared preview. Editing, exports and downloads are
                available only to the plan owner in Eventalogy Studio.
                <br />
                <br />
                Preliminary planning visual only — verify dimensions, exits, clearances
                and safety on site.
              </div>
            </aside>
          </div>
        </main>
      </div>
    </div>
  );
}
