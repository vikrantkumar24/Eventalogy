"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";

interface WallEvent {
  id: string;
  title: string;
  shortTitle: string;
  role: "Organised" | "Partnered" | "Live Concert";
  category: string;
  venue: string;
  detail: string;
  image: string;
  href: string;
}

const WALL_EVENTS: Record<string, WallEvent> = {
  masoom: {
    id: "masoom",
    title: "Masoom Sharma Live in Raipur",
    shortTitle: "Masoom Sharma Live",
    role: "Live Concert",
    category: "Concert / Live Show",
    venue: "Hotel Hukam's Lalit Mahal, Raipur · 26 Dec 2026",
    detail:
      "JM Events presents FIRST: Masoom Sharma Live in Raipur — concert operations, ticketing microsite and live event execution.",
    image: "/masoom-sharma/poster.webp",
    href: "/masoom-sharma",
  },
  comedy: {
    id: "comedy",
    title: "Vivek Samtani — Raipur Comedy Festival",
    shortTitle: "Vivek Samtani · Comedy Fest",
    role: "Partnered",
    category: "Stand-up Comedy",
    venue: "Raipur, Chhattisgarh",
    detail:
      "Central India's biggest comedy festival — on-ground operations, artist movement and production support.",
    image: "/past-work/raipur-comedy-festival.jpg",
    href: "/?brief=Stand-up%20Comedy#quick-brief",
  },
  esummit: {
    id: "esummit",
    title: "E-Summit NIT Raipur & Startup Summit 2025",
    shortTitle: "E-Summit NIT Raipur",
    role: "Organised",
    category: "Campus & Startup Summit",
    venue: "NIT Raipur & Durg",
    detail:
      "End-to-end campus and startup summits handled from stage planning and seating layout to delegate experience.",
    image: "/past-work/e-summit.jpg",
    href: "/?brief=Business%20Conference#quick-brief",
  },
  weddings: {
    id: "weddings",
    title: "Weddings, Sangeets & Private Celebrations",
    shortTitle: "Weddings & Sangeets",
    role: "Organised",
    category: "Weddings",
    venue: "Raipur & Chhattisgarh",
    detail:
      "Entrance decor, stage and mandap setups, hospitality flow and on-day vendor coordination.",
    image: "/past-work/wedding-setup.jpg",
    href: "/?brief=Luxury%20Wedding#quick-brief",
  },
  ccpl: {
    id: "ccpl",
    title: "Chhattisgarh Cricket Premier League (CCPL) & CSCS",
    shortTitle: "CCPL & CSCS Matchdays",
    role: "Partnered",
    category: "Sports League",
    venue: "Raipur Stadium",
    detail:
      "Operations, gating and infrastructure management across large-scale cricket league matchdays.",
    image: "/past-work/ccpl-cscs.jpg",
    href: "/?brief=Outdoor%20Sports#quick-brief",
  },
  formula: {
    id: "formula",
    title: "ISIE Formula Imperial & Indian Karting Race 2025",
    shortTitle: "ISIE Formula Imperial",
    role: "Partnered",
    category: "Motorsport",
    venue: "National Circuit",
    detail:
      "Ground operations for motorsport events, covering gating, team logistics and participant movement.",
    image: "/past-work/formula-imperial.jpg",
    href: "/?brief=Outdoor%20Sports#quick-brief",
  },
  aisummit: {
    id: "aisummit",
    title: "AI Impact Summit 2026 & AIIMS Raipur",
    shortTitle: "AI Impact Summit & AIIMS",
    role: "Partnered",
    category: "Institutional & Govt",
    venue: "Bharat & AIIMS Raipur",
    detail:
      "Institutional programme operations, protocol seating and production execution for flagship summits.",
    image: "/past-work/ai-impact-summit.jpg",
    href: "/?brief=Government%20Festival%20Event#quick-brief",
  },
};

const ALL_EVENTS = Object.values(WALL_EVENTS);

// 3 alternating vertical marquee columns (eventloops.in "Already screened" style)
const COLUMNS: Array<{
  direction: "up" | "down";
  duration: string;
  items: WallEvent[];
  hideOnMobile?: boolean;
}> = [
  {
    direction: "up",
    duration: "32s",
    items: [WALL_EVENTS.masoom, WALL_EVENTS.esummit, WALL_EVENTS.formula],
  },
  {
    direction: "down",
    duration: "38s",
    items: [WALL_EVENTS.comedy, WALL_EVENTS.weddings, WALL_EVENTS.aisummit],
  },
  {
    direction: "up",
    duration: "30s",
    items: [WALL_EVENTS.ccpl, WALL_EVENTS.masoom, WALL_EVENTS.comedy],
    hideOnMobile: true,
  },
];

const ROLE_STYLES: Record<WallEvent["role"], string> = {
  Organised: "border-[#D4AF37]/45 bg-[#D4AF37]/15 text-[#F5D77A]",
  Partnered: "border-white/20 bg-white/10 text-white/85",
  "Live Concert": "border-emerald-400/40 bg-emerald-400/15 text-emerald-300",
};

function PosterCard({
  ev,
  clone = false,
  onFocusEvent,
}: {
  ev: WallEvent;
  clone?: boolean;
  onFocusEvent: (id: string) => void;
}) {
  return (
    <Link
      href={ev.href}
      tabIndex={clone ? -1 : undefined}
      aria-hidden={clone || undefined}
      onMouseEnter={() => onFocusEvent(ev.id)}
      onFocus={() => onFocusEvent(ev.id)}
      className="group relative block aspect-[4/5] w-full overflow-hidden rounded-2xl border border-white/12 bg-neutral-900 transition hover:border-[#D4AF37]/70"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={ev.image}
        alt={clone ? "" : ev.title}
        loading="lazy"
        decoding="async"
        className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-3">
        <p className="line-clamp-2 font-display text-xs font-extrabold leading-tight text-white sm:text-sm">
          {ev.shortTitle}
        </p>
        <p className="mt-0.5 truncate text-[10px] font-medium text-white/70 sm:text-[11px]">
          {ev.venue.split("·")[0].trim()}
        </p>
      </div>
    </Link>
  );
}

export default function ServicesPastEvents() {
  const [selectedId, setSelectedId] = useState<string>("masoom");
  const active = WALL_EVENTS[selectedId] || WALL_EVENTS.masoom;

  return (
    <section
      id="events-we-have-run"
      className="scroll-mt-20 relative overflow-hidden border-y border-white/10 bg-[#141518] py-14 text-white sm:py-20"
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle 340px at 8% 18%, rgba(212,175,55,0.16) 0%, transparent 72%), radial-gradient(circle 320px at 92% 82%, rgba(197,155,39,0.12) 0%, transparent 72%)",
        }}
      />

      <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
        {/* Left: Calm editorial intro + interactive spotlight details */}
        <div className="space-y-6 lg:col-span-5">
          <div className="space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-[0.26em] text-[#D4AF37]">
              The story so far
            </p>
            <h2 className="font-display text-3xl font-extrabold tracking-[-0.035em] text-white sm:text-4xl lg:text-[2.75rem] lg:leading-[1.05]">
              Events we&apos;ve organised &amp; powered
            </h2>
            <p className="text-xs font-medium text-white/55 sm:text-sm">
              Concerts · Comedy fests · Summits · Sports leagues · Weddings
            </p>
          </div>

          {/* Interactive event spotlight synced with poster wall hover (fixed min-height prevents pill shifting) */}
          <div className="flex min-h-[244px] flex-col rounded-2xl border border-white/12 bg-white/[0.04] p-4 sm:min-h-[224px] sm:p-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#D4AF37]">
                {active.category}
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${ROLE_STYLES[active.role]}`}
              >
                {active.role}
              </span>
            </div>
            <h3 className="mt-2 line-clamp-2 font-display text-lg font-extrabold leading-snug text-white">
              {active.title}
            </h3>
            <p className="mt-1 truncate text-[11px] font-medium text-white/55">{active.venue}</p>
            <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-white/75">{active.detail}</p>
            <div className="mt-auto flex flex-wrap items-center gap-4 pt-4">
              <Link
                href={active.href}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F5D77A] transition hover:text-white"
              >
                <span>{active.id === "masoom" ? "View event page" : "Plan a similar event"}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {/* Quick clickable row to inspect any of the 7 events */}
          <div className="flex flex-wrap gap-1.5">
            {ALL_EVENTS.map((ev) => {
              const isSelected = ev.id === selectedId;
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => setSelectedId(ev.id)}
                  aria-pressed={isSelected}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    isSelected
                      ? "border-[#D4AF37] bg-[#D4AF37]/15 text-[#F5D77A]"
                      : "border-white/12 bg-white/[0.03] text-white/65 hover:border-white/30 hover:text-white"
                  }`}
                >
                  {ev.shortTitle}
                </button>
              );
            })}
          </div>

          <div className="pt-1">
            <Link
              href="/#quick-brief"
              className="gradient-cta inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold text-white shadow-glow transition sm:text-sm"
            >
              <span>Plan your event</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* Right: Alternating vertical marquee poster wall (eventloops.in style) */}
        <div className="relative lg:col-span-7">
          <div className="relative h-[430px] overflow-hidden rounded-3xl sm:h-[540px]">
            {/* Lightweight CSS gradient edge fades (zero alpha mask-image lag) */}
            <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-16 bg-gradient-to-b from-[#141518] to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-16 bg-gradient-to-t from-[#141518] to-transparent" />

            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-4">
              {COLUMNS.map((col, ci) => (
                <div
                  key={ci}
                  className={`overflow-hidden ${col.hideOnMobile ? "hidden sm:block" : ""}`}
                >
                  <div
                    style={{ animationDuration: col.duration }}
                    className={`flex flex-col gap-3.5 pb-3.5 sm:gap-4 sm:pb-4 hover:[animation-play-state:paused] ${
                      col.direction === "up" ? "animate-ev-wall-up" : "animate-ev-wall-down"
                    }`}
                  >
                    {col.items.map((ev, idx) => (
                      <PosterCard
                        key={`p-${ci}-${idx}-${ev.id}`}
                        ev={ev}
                        onFocusEvent={setSelectedId}
                      />
                    ))}
                    {col.items.map((ev, idx) => (
                      <PosterCard
                        key={`c-${ci}-${idx}-${ev.id}`}
                        ev={ev}
                        clone
                        onFocusEvent={setSelectedId}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <p className="mt-2.5 text-center text-[11px] text-white/45 lg:text-right">
            Hover any column to pause · click any poster to explore or plan similar
          </p>
        </div>
      </div>
    </section>
  );
}
