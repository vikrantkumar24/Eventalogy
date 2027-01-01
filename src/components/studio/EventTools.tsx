"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Box,
  ClipboardCheck,
  CloudSun,
  FileCheck2,
  Gem,
  Layers,
  Loader2,
  Megaphone,
  ReceiptText,
  RefreshCw,
  Users,
  Wrench,
} from "lucide-react";
import { listDesigns } from "@/components/wedding3d/api";
import { getIdTokenSafe } from "@/components/wedding3d/firebaseAuth";
import type { DesignPlan } from "@/components/wedding3d/types";
import { useStudioSession } from "./StudioSession";
import { joinStudioPath, useStudioBase } from "./studioPaths";
import { errMessage, listMyEvents, type EventOption } from "./eventToolsApi";
import {
  ET_BTN_GHOST,
  ET_FIELD,
  ET_LABEL,
  EtNotice,
  ToolCard,
} from "./EventToolsUi";
import WeatherTool from "./WeatherTool";
import TierGatingTool from "./TierGatingTool";
import LegalTool from "./LegalTool";
import ClosureTool from "./ClosureTool";
import MarketingTool from "./MarketingTool";
import HospitalityTool from "./HospitalityTool";
import SpatialTool from "./SpatialTool";
import InvoicesTool from "./InvoicesTool";

const TOOLS = [
  { id: "weather", label: "Weather", icon: CloudSun },
  { id: "tier", label: "Tier & 3D", icon: Layers },
  { id: "legal", label: "Legal & licensing", icon: FileCheck2 },
  { id: "closure", label: "Post-event closure", icon: ClipboardCheck },
  { id: "marketing", label: "Marketing", icon: Megaphone },
  { id: "hospitality", label: "Hospitality", icon: Users },
  { id: "spatial", label: "Spatial engineering", icon: Box },
  { id: "invoices", label: "Invoices & POs", icon: ReceiptText },
] as const;

type ToolId = (typeof TOOLS)[number]["id"];

function isToolId(value: string | null): value is ToolId {
  return Boolean(value) && TOOLS.some((tool) => tool.id === value);
}

export default function EventTools() {
  const searchParams = useSearchParams();
  const { user, role } = useStudioSession();
  const base = useStudioBase();

  const [token, setToken] = useState<string | null>(null);
  const [tokenError, setTokenError] = useState<string | null>(null);

  const [designId, setDesignId] = useState(searchParams.get("designId") || "");
  const [eventId, setEventId] = useState(searchParams.get("eventId") || "");
  const [tool, setTool] = useState<ToolId>(() => {
    const raw = searchParams.get("tool");
    return isToolId(raw) ? raw : "weather";
  });
  const initialEventValue = searchParams.get("eventValue") || "";

  const [designs, setDesigns] = useState<DesignPlan[]>([]);
  const [events, setEvents] = useState<EventOption[]>([]);
  const [contextLoading, setContextLoading] = useState(false);
  const [contextError, setContextError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    getIdTokenSafe(user)
      .then((next) => {
        if (!cancelled) setToken(next);
      })
      .catch(() => {
        if (!cancelled) {
          setToken(null);
          setTokenError("Your session expired. Sign in again to use event tools.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    setContextLoading(true);
    setContextError(null);
    (async () => {
      const [designsResult, eventsResult] = await Promise.allSettled([
        listDesigns(token),
        listMyEvents(token),
      ]);
      if (cancelled) return;
      if (designsResult.status === "fulfilled") {
        setDesigns(Array.isArray(designsResult.value) ? designsResult.value : []);
      }
      if (eventsResult.status === "fulfilled") {
        setEvents(eventsResult.value);
      }
      if (designsResult.status === "rejected" && eventsResult.status === "rejected") {
        setContextError(
          "Could not load your saved plans or events. You can still type IDs manually."
        );
      }
      setContextLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  // If a design is set (e.g. from query) and it has an eventId, prefill the event once.
  useEffect(() => {
    if (eventId.trim() || !designId.trim() || designs.length === 0) return;
    const match = designs.find((d) => d.designId === designId.trim());
    if (match?.eventId) setEventId(match.eventId);
  }, [designs, designId, eventId]);

  // Keep the URL shareable with the current context/tool.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams();
    if (designId.trim()) params.set("designId", designId.trim());
    if (eventId.trim()) params.set("eventId", eventId.trim());
    if (tool !== "weather") params.set("tool", tool);
    const query = params.toString();
    const next = `${window.location.pathname}${query ? `?${query}` : ""}`;
    window.history.replaceState(null, "", next);
  }, [designId, eventId, tool]);

  const selectedEvent = useMemo<EventOption | null>(() => {
    const id = eventId.trim();
    if (!id) return null;
    return events.find((event) => event.eventId === id) || null;
  }, [events, eventId]);

  const eventOptions = useMemo(() => {
    const byId = new Map<string, EventOption>();
    for (const event of events) byId.set(event.eventId, event);
    for (const design of designs) {
      if (design.eventId && !byId.has(design.eventId)) {
        byId.set(design.eventId, {
          eventId: design.eventId,
          title: design.eventTitle || "Event plan",
          eventType: design.eventType,
          guestCount: design.guestCount,
        });
      }
    }
    return Array.from(byId.values());
  }, [events, designs]);

  const onSelectDesign = (value: string) => {
    setDesignId(value);
    const match = designs.find((d) => d.designId === value);
    if (match?.eventId && !eventId.trim()) setEventId(match.eventId);
  };

  return (
    <div className="min-h-screen bg-[#0c0a08] text-[#f4eee2]">
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            "radial-gradient(900px circle at 10% 6%, rgba(214,178,94,0.14), transparent 58%), radial-gradient(760px circle at 90% 30%, rgba(201,154,65,0.09), transparent 60%), radial-gradient(700px circle at 50% 100%, rgba(232,160,168,0.06), transparent 62%)",
        }}
      />
      <div className="relative mx-auto flex min-h-screen w-full max-w-6xl flex-col px-4 py-5 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2a231a] pb-4">
          <div className="flex items-center gap-3">
            <a
              href={joinStudioPath("/", base)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#3a3024] text-[#d6b25e] transition hover:border-[#c9a24f]"
              title="Studio home"
              aria-label="Back to Studio home"
            >
              <ArrowLeft className="h-4 w-4" />
            </a>
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#2a2013] to-[#1a140d] ring-1 ring-[#4b3c23]">
              <Wrench className="h-4 w-4 text-[#e4bf72]" />
            </span>
            <div className="leading-tight">
              <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#b7a583]">
                EVENTALOGY STUDIO
              </p>
              <p className="text-sm font-bold text-[#f8f1e4]">Event tools</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {user?.email && (
              <span className="hidden rounded-full border border-[#332b20] bg-[#15110d] px-3 py-1.5 text-[11px] text-[#b8aa93] sm:inline-block">
                {user.email}
                {role === "admin" ? " · admin" : ""}
              </span>
            )}
            <a
              href={joinStudioPath("/work-orders", base)}
              className={ET_BTN_GHOST}
            >
              Work orders
            </a>
          </div>
        </header>

        <main className="flex-1 space-y-4 py-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-[#4b3c23] bg-[#17120d] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#e4bf72]">
                <Gem className="h-3.5 w-3.5" /> Agent toolkit
              </p>
              <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-[#fbf5e8]">
                Event tools
              </h1>
              <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-[#a99c88]">
                Weather, tier gating, legal permits, post-event closure, marketing content,
                hospitality, spatial engineering and invoices/POs in one place. Every tool calls the
                live Eventalogy API; nothing is faked and all outputs are planning aids.
              </p>
            </div>
          </div>

          {tokenError && <EtNotice tone="error">{tokenError}</EtNotice>}

          <section className="rounded-3xl border border-[#3b3123] bg-[#15110d]/95 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#d6b25e]">
                  Working context
                </p>
                <p className="mt-0.5 text-[11px] text-[#8f8069]">
                  Design ID powers spatial engineering; Event ID powers legal, closure, hospitality
                  and marketing hints. You can also pass them in the URL (
                  <code className="text-[#b8aa93]">?designId=…&amp;eventId=…</code>).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {contextLoading && (
                  <span className="inline-flex items-center gap-1.5 text-[10.5px] text-[#8f8069]">
                    <Loader2 className="h-3 w-3 animate-spin text-[#d6b25e]" /> Loading your plans…
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setDesignId("");
                    setEventId("");
                  }}
                  className={ET_BTN_GHOST}
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Clear IDs
                </button>
              </div>
            </div>
            {contextError && (
              <div className="mt-2">
                <EtNotice tone="warning">{contextError}</EtNotice>
              </div>
            )}
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className={ET_LABEL}>Design ID</span>
                <input
                  list="et-design-options"
                  value={designId}
                  onChange={(e) => setDesignId(e.target.value)}
                  placeholder="Paste a saved design ID or pick below"
                  className={ET_FIELD}
                />
                <datalist id="et-design-options">
                  {designs.map((design) => (
                    <option key={design.designId} value={design.designId || ""}>
                      {design.eventTitle || "Untitled plan"} · {design.eventTypeLabel || design.eventType}
                    </option>
                  ))}
                </datalist>
                {designs.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {designs.slice(0, 4).map((design) => (
                      <button
                        key={design.designId}
                        type="button"
                        onClick={() => onSelectDesign(design.designId || "")}
                        className={`rounded-full border px-2.5 py-1 text-[10px] transition ${
                          designId.trim() === design.designId
                            ? "border-[#c9a24f] bg-[#221b12] text-[#f2d593]"
                            : "border-[#332b20] bg-[#120f0c] text-[#b8aa93] hover:border-[#c9a24f]"
                        }`}
                      >
                        {design.eventTitle || "Untitled plan"}
                      </button>
                    ))}
                  </div>
                )}
              </label>
              <label className="block">
                <span className={ET_LABEL}>Event ID</span>
                <input
                  list="et-event-options"
                  value={eventId}
                  onChange={(e) => setEventId(e.target.value)}
                  placeholder="Paste an event ID or pick below"
                  className={ET_FIELD}
                />
                <datalist id="et-event-options">
                  {eventOptions.map((event) => (
                    <option key={event.eventId} value={event.eventId}>
                      {event.title}
                      {event.eventDate ? ` · ${event.eventDate.slice(0, 10)}` : ""}
                    </option>
                  ))}
                </datalist>
                {eventOptions.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {eventOptions.slice(0, 4).map((event) => (
                      <button
                        key={event.eventId}
                        type="button"
                        onClick={() => setEventId(event.eventId)}
                        className={`rounded-full border px-2.5 py-1 text-[10px] transition ${
                          eventId.trim() === event.eventId
                            ? "border-[#c9a24f] bg-[#221b12] text-[#f2d593]"
                            : "border-[#332b20] bg-[#120f0c] text-[#b8aa93] hover:border-[#c9a24f]"
                        }`}
                      >
                        {event.title}
                      </button>
                    ))}
                  </div>
                )}
              </label>
            </div>
          </section>

          <div className="flex flex-wrap gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Event tools">
            {TOOLS.map((item) => {
              const Icon = item.icon;
              const active = tool === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTool(item.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition ${
                    active
                      ? "bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] text-[#1b1308] shadow-[0_14px_36px_-18px_rgba(214,178,94,0.75)]"
                      : "border border-[#3a3024] bg-[#15110d] text-[#d0c2aa] hover:border-[#c9a24f] hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          {token ? (
            <div>
              {tool === "weather" && <WeatherTool />}
              {tool === "tier" && <TierGatingTool initialEventValue={initialEventValue} />}
              {tool === "legal" && (
                <LegalTool token={token} designId={designId} eventId={eventId} />
              )}
              {tool === "closure" && (
                <ClosureTool token={token} eventId={eventId} designId={designId} />
              )}
              {tool === "marketing" && (
                <MarketingTool
                  token={token}
                  role={role}
                  eventId={eventId}
                  eventOption={selectedEvent}
                />
              )}
              {tool === "hospitality" && (
                <HospitalityTool token={token} eventId={eventId} designId={designId} />
              )}
              {tool === "spatial" && <SpatialTool token={token} designId={designId} />}
              {tool === "invoices" && <InvoicesTool token={token} ownerId={user?.uid} />}
            </div>
          ) : !tokenError ? (
            <ToolCard title="Preparing your session">
              <div className="flex items-center gap-2 text-xs text-[#b8aa93]">
                <Loader2 className="h-4 w-4 animate-spin text-[#d6b25e]" /> Checking sign-in…
              </div>
            </ToolCard>
          ) : (
            <EtNotice tone="error">
              {errMessage(new Error(tokenError), "Sign in again to use event tools.")}
            </EtNotice>
          )}
        </main>
      </div>
    </div>
  );
}
