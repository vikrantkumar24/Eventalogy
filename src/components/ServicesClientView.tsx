"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import AmbientVideoCard from "@/components/AmbientVideoCard";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Building2,
  Bus,
  Cake,
  Camera,
  ClipboardList,
  Disc3,
  Flower2,
  Gift,
  GraduationCap,
  Heart,
  Lamp,
  Landmark,
  Mic,
  Mic2,
  Music,
  Palette,
  PartyPopper,
  Presentation,
  Shield,
  Sparkles,
  Tent,
  Trophy,
  Users,
  Utensils,
  Wifi,
  Zap,
} from "lucide-react";

interface EventItem {
  id: string;
  label: string;
  title: string;
  desc: string;
  highlights: string[];
  scaleNote: string;
  glow: string;
  image?: string;
  icon: typeof Heart;
  href: string;
}

const EVENT_TYPES: EventItem[] = [
  {
    id: "weddings",
    label: "Weddings",
    title: "Weddings & Receptions",
    desc: "Bring venues, mandap, hospitality, photography, and event-day coordination under one clear plan.",
    highlights: ["Marriage lawns & palaces", "Mandap & floral decor", "Catering & hospitality", "Photo, DJ & coordination"],
    scaleNote: "200–1,500+ guests · Multi-day flow",
    glow: "radial-gradient(circle 240px at 88% 18%, rgba(212,175,55,0.30), transparent 72%)",
    image: "/past-work/wedding-setup.jpg",
    icon: Heart,
    href: "/?type=Wedding&pkg=Classic%20Wedding%20Package#quick-brief",
  },
  {
    id: "sangeet",
    label: "Sangeet & Mehendi",
    title: "Sangeet, Mehendi & Haldi",
    desc: "Pre-wedding celebrations built around colour, choreography, bridal beauty, artists, and effortless flow.",
    highlights: ["Bridal makeup & mehendi", "Choreographers & anchors", "Stage, DJ & truss lights", "Lounge seating & decor"],
    scaleNote: "100–400 guests · High-energy nights",
    glow: "radial-gradient(circle 240px at 85% 20%, rgba(244,114,182,0.26), transparent 72%)",
    icon: Sparkles,
    href: "/?type=Wedding&pkg=Sangeet%2C%20Mehendi%20%26%20Cocktail#quick-brief",
  },
  {
    id: "birthdays",
    label: "Birthdays",
    title: "Birthdays & Kids Parties",
    desc: "From intimate home gatherings to milestone bashes — themes, cakes, music, and hassle-free setup.",
    highlights: ["Home, terrace or hall", "Theme backdrops & balloons", "Designer cakes & food", "Anchors, games & DJ"],
    scaleNote: "20–200 guests · Custom themes",
    glow: "radial-gradient(circle 240px at 85% 18%, rgba(251,191,36,0.28), transparent 72%)",
    icon: Cake,
    href: "/?type=Birthday&pkg=Family%20Celebration%20Package#quick-brief",
  },
  {
    id: "anniversaries",
    label: "Anniversaries",
    title: "Anniversaries & Family Functions",
    desc: "Silver & golden jubilees, roka, baby showers, naming ceremonies, and housewarmings handled warmly.",
    highlights: ["Boutique halls & lawns", "Warm lighting & florals", "Curated family catering", "Photography & music"],
    scaleNote: "30–180 guests · Warm hospitality",
    glow: "radial-gradient(circle 240px at 82% 22%, rgba(212,175,55,0.26), transparent 72%)",
    icon: PartyPopper,
    href: "/?type=Birthday&pkg=Intimate%20Gathering%20%26%20Puja#quick-brief",
  },
  {
    id: "engagements",
    label: "Engagements",
    title: "Engagements & Private Dinners",
    desc: "Intimate rooftops, cocktail evenings, and sit-down celebrations tailored to close family and friends.",
    highlights: ["Rooftop & banquet spaces", "Ambient drapes & lighting", "Mixology & fine dining", "Live acoustic duo"],
    scaleNote: "40–250 guests · Evening setups",
    glow: "radial-gradient(circle 240px at 88% 20%, rgba(192,132,252,0.24), transparent 72%)",
    icon: Lamp,
    href: "/?type=Wedding#quick-brief",
  },
  {
    id: "govt",
    label: "Govt Functions",
    title: "Government & Institutional Functions",
    desc: "Official ceremonies, public programmes, and flagship summits with structured protocol seating and AV.",
    highlights: ["Protocol & VIP seating", "Tent, dais & barricades", "Security & transport", "PA sound, LED & backup"],
    scaleNote: "150–5,000+ attendees · Protocol ready",
    glow: "radial-gradient(circle 240px at 85% 20%, rgba(212,175,55,0.28), transparent 72%)",
    image: "/past-work/ai-impact-summit.jpg",
    icon: Landmark,
    href: "/?type=Campus%20%2F%20Govt#quick-brief",
  },
  {
    id: "corporate",
    label: "Corporate",
    title: "Corporate Summits & Offsites",
    desc: "Conferences, town halls, and dealer meets with clear GST-ready partner quotes on one unified brief.",
    highlights: ["Convention halls & stay", "LED screen & AV crew", "Registration & branding", "Delegate F&B & Wi-Fi"],
    scaleNote: "80–600 delegates · GST-ready quotes",
    glow: "radial-gradient(circle 240px at 85% 20%, rgba(96,165,250,0.24), transparent 72%)",
    icon: Briefcase,
    href: "/?type=Corporate&pkg=Corporate%20Offsite%20%26%20Summit#quick-brief",
  },
  {
    id: "launches",
    label: "Launches & Awards",
    title: "Product Launches & Award Nights",
    desc: "Show-ready production with rehearsed stage cues, intelligent lighting, live streaming, and backup power.",
    highlights: ["Custom stage & backdrop", "Pro sound & cue lighting", "Red carpet & check-in", "Live stream & media"],
    scaleNote: "150–800 guests · Show-cued production",
    glow: "radial-gradient(circle 240px at 88% 20%, rgba(234,179,8,0.26), transparent 72%)",
    icon: Presentation,
    href: "/?type=Corporate&pkg=Product%20Launch%20%26%20Award%20Gala#quick-brief",
  },
  {
    id: "concerts",
    label: "Live Concerts",
    title: "Live Concerts & Public Shows",
    desc: "High-capacity stage, rigging, line-array audio, artist riders, security, and crowd entry management.",
    highlights: ["Ground & arena staging", "Line-array audio & truss", "Barricades & bouncers", "Silent DG power backup"],
    scaleNote: "1,000–10,000+ crowd · Rigging & safety",
    glow: "radial-gradient(circle 240px at 86% 18%, rgba(251,113,133,0.26), transparent 72%)",
    icon: Mic2,
    href: "/?type=Concert%20%2F%20Show&pkg=Live%20Concert%20%26%20Public%20Show#quick-brief",
  },
  {
    id: "campus",
    label: "College Fests",
    title: "College Fests & Campus Events",
    desc: "Cultural nights, e-summits, and annual fests built around campus schedules, budgets, and sound rules.",
    highlights: ["Auditoriums & grounds", "Artists, DJs & bands", "Silent DG & lighting", "Gate passes & staffing"],
    scaleNote: "500–4,000+ students · Multi-stage",
    glow: "radial-gradient(circle 240px at 85% 20%, rgba(52,211,153,0.24), transparent 72%)",
    icon: GraduationCap,
    href: "/?type=Campus%20%2F%20Govt&pkg=College%20Fest%20%26%20Cultural%20Night#quick-brief",
  },
  {
    id: "expos",
    label: "Expos & Sports",
    title: "Exhibitions, Expos & Sports",
    desc: "Trade shows, league matchdays, and outdoor events with stall fabrication, gating, and fleet logistics.",
    highlights: ["German hangars & stalls", "Gating & crowd control", "Transport & fleet ops", "Matchday production"],
    scaleNote: "500–15,000+ footfall · Ground ops",
    glow: "radial-gradient(circle 240px at 85% 20%, rgba(56,189,248,0.25), transparent 72%)",
    image: "/past-work/ccpl-cscs.jpg",
    icon: Trophy,
    href: "/?type=Corporate#quick-brief",
  },
  {
    id: "puja",
    label: "Puja & Community",
    title: "Religious, Puja & Community Events",
    desc: "Respectful, well-organized pandals, clear PA sound, comfortable seating, and seamless prasad/catering.",
    highlights: ["Pandals & tenting", "Furniture & coolers", "Clear PA audio", "Catering & lighting"],
    scaleNote: "50–2,000+ devotees · Smooth logistics",
    glow: "radial-gradient(circle 240px at 85% 20%, rgba(251,146,60,0.26), transparent 72%)",
    icon: Users,
    href: "/?type=Birthday&pkg=Intimate%20Gathering%20%26%20Puja#quick-brief",
  },
];

// Services backed by live /browse results link directly to /browse;
// sparse categories route cleanly to a pre-filled brief so users never hit an empty page.
const SERVICE_CHAPTERS = [
  {
    num: "01",
    id: "venue-setup",
    title: "Venue & Setup",
    subtitle: "The physical canvas — spaces, tents, furniture, and visual styling.",
    items: [
      {
        name: "Venues & Spaces",
        desc: "Marriage lawns, banquet halls, palaces, resorts, auditoriums & convention centres",
        icon: Building2,
        href: "/browse?tab=venues",
        actionLabel: "Browse",
      },
      {
        name: "Tent, Furniture & Rentals",
        desc: "German hangars, shamianas, sofas, round tables, chairs, carpets, coolers & linen",
        icon: Tent,
        href: "/browse?tab=vendors&q=tent",
        actionLabel: "Browse",
      },
      {
        name: "Decorators & Mandap Setup",
        desc: "Floral themes, entrance arches, mandaps, stages, photo walls & lighting drapes",
        icon: Palette,
        href: "/browse?tab=vendors&q=decor",
        actionLabel: "Browse",
      },
    ],
  },
  {
    num: "02",
    id: "people-artists",
    title: "People & Artists",
    subtitle: "Performers, hosts, choreographers, and the crew capturing every moment.",
    items: [
      {
        name: "Artists, Live Bands & Singers",
        desc: "Bollywood, Sufi, classical, regional bands, instrumentalists & headline acts",
        icon: Music,
        href: "/?pkg=Artists%2C%20Live%20Bands%20%26%20Singers#quick-brief",
        actionLabel: "Request",
      },
      {
        name: "Anchors & Emcees",
        desc: "Wedding hosts, sangeet emcees, corporate moderators & crowd engagement pros",
        icon: Mic,
        href: "/?pkg=Anchors%20%26%20Emcees#quick-brief",
        actionLabel: "Request",
      },
      {
        name: "Choreographers & Dance Troupes",
        desc: "Sangeet family choreography, rehearsals, flash mobs & stage performers",
        icon: Users,
        href: "/?pkg=Choreographers%20%26%20Dance%20Troupes#quick-brief",
        actionLabel: "Request",
      },
      {
        name: "Photographers & Videographers",
        desc: "Candid photos, cinematic films, drone coverage, pre-weddings & instant reels",
        icon: Camera,
        href: "/browse?tab=vendors&q=photo",
        actionLabel: "Browse",
      },
    ],
  },
  {
    num: "03",
    id: "food-styling",
    title: "Food, Makeup & Styling",
    subtitle: "Hospitality, bridal beauty, mehendi, desserts, and guest gifting.",
    items: [
      {
        name: "Bridal Makeup & Beauty",
        desc: "HD & airbrush bridal makeup, pre-bridal care, hair styling & family grooming",
        icon: Sparkles,
        href: "/browse?tab=vendors&q=makeup",
        actionLabel: "Browse",
      },
      {
        name: "Mehendi Artists",
        desc: "Bridal, portrait, Arabic & traditional mehendi for brides and family groups",
        icon: Flower2,
        href: "/browse?tab=vendors&q=mehendi",
        actionLabel: "Browse",
      },
      {
        name: "Catering & Mixology",
        desc: "Multi-cuisine buffets, regional menus, live counters, mocktail bars & service crew",
        icon: Utensils,
        href: "/browse?tab=vendors&q=cater",
        actionLabel: "Browse",
      },
      {
        name: "Cakes & Desserts",
        desc: "Designer wedding & birthday cakes, dessert tables & artisanal sweet stations",
        icon: Cake,
        href: "/?pkg=Cakes%20%26%20Desserts#quick-brief",
        actionLabel: "Request",
      },
      {
        name: "Invitations & Gifting",
        desc: "Digital & printed invites, welcome hampers, shagun packs & return favours",
        icon: Gift,
        href: "/?pkg=Invitations%20%26%20Gifting#quick-brief",
        actionLabel: "Request",
      },
    ],
  },
  {
    num: "04",
    id: "sound-operations",
    title: "Sound, Safety & Operations",
    subtitle: "The backbone that keeps every cue, gate, vehicle, and spotlight running smoothly.",
    items: [
      {
        name: "DJ, Sound & AV Rentals",
        desc: "DJs, line-array speakers, wireless mics, mixers, LED walls & truss lighting",
        icon: Disc3,
        href: "/?pkg=DJ%2C%20Sound%20%26%20AV%20Rentals#quick-brief",
        actionLabel: "Request",
      },
      {
        name: "Event & Wedding Planners",
        desc: "End-to-end timelines, vendor coordination, run-of-show & on-day hospitality",
        icon: ClipboardList,
        href: "/browse?tab=vendors&q=planner",
        actionLabel: "Browse",
      },
      {
        name: "Security, Bouncers & Staffing",
        desc: "Event security, VIP bouncers, gate teams, ushers, stewards, valets & helpers",
        icon: Shield,
        href: "/?pkg=Security%2C%20Bouncers%20%26%20Staffing#quick-brief",
        actionLabel: "Request",
      },
      {
        name: "Transport, Travel & Fleet",
        desc: "Airport transfers, guest buses, tempo travellers, bridal cars & logistics",
        icon: Bus,
        href: "/?pkg=Transport%2C%20Travel%20%26%20Fleet#quick-brief",
        actionLabel: "Request",
      },
      {
        name: "Power Backup & DG Sets",
        desc: "Silent generators, cabling, distribution boards & on-site electricians",
        icon: Zap,
        href: "/?pkg=Power%20Backup%20%26%20DG%20Sets#quick-brief",
        actionLabel: "Request",
      },
      {
        name: "Event Tech & Registration",
        desc: "QR check-in desks, LED content, live streaming, photo booths & Wi-Fi setups",
        icon: Wifi,
        href: "/browse?tab=vendors&q=tech",
        actionLabel: "Browse",
      },
    ],
  },
];

export default function ServicesClientView() {
  const [activeIdx, setActiveIdx] = useState(0);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const railRef = useRef<HTMLDivElement | null>(null);
  const pillRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const active = EVENT_TYPES[activeIdx];
  const ActiveIcon = active.icon;

  // Preload the 3 real photos once so switching slides never flashes black
  useEffect(() => {
    EVENT_TYPES.forEach((ev) => {
      if (ev.image) {
        const img = new window.Image();
        img.src = ev.image;
      }
    });
  }, []);

  const updateScrollFades = useCallback(() => {
    const rail = railRef.current;
    if (!rail) return;
    setCanScrollLeft(rail.scrollLeft > 4);
    setCanScrollRight(rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollFades();
    window.addEventListener("resize", updateScrollFades);
    return () => window.removeEventListener("resize", updateScrollFades);
  }, [updateScrollFades]);

  // Only center the rail when using the Prev/Next stepper (never shift pills under a direct click)
  const centerPill = (idx: number) => {
    const rail = railRef.current;
    const pill = pillRefs.current[idx];
    if (!rail || !pill) return;
    const targetLeft = pill.offsetLeft - rail.clientWidth / 2 + pill.clientWidth / 2;
    rail.scrollTo({ left: Math.max(0, targetLeft), behavior: "smooth" });
  };

  const prev = () => {
    const nextIdx = (activeIdx - 1 + EVENT_TYPES.length) % EVENT_TYPES.length;
    setActiveIdx(nextIdx);
    centerPill(nextIdx);
  };

  const next = () => {
    const nextIdx = (activeIdx + 1) % EVENT_TYPES.length;
    setActiveIdx(nextIdx);
    centerPill(nextIdx);
  };

  return (
    <div className="bg-background">
      {/* ACT 1 — Open-Canvas Interactive Event Spotlight */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent-dark">
              What are you planning?
            </p>
            <h2 className="mt-1.5 font-display text-3xl font-extrabold tracking-tight text-textPrimary sm:text-4xl">
              Pick your event type
            </h2>
          </div>

          {/* Single clean stepper control */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={prev}
              aria-label="Previous event type"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-ink/15 bg-white text-textPrimary transition-colors hover:border-accent"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[46px] text-center font-mono text-xs font-bold text-textMuted">
              {String(activeIdx + 1).padStart(2, "0")}/{EVENT_TYPES.length}
            </span>
            <button
              type="button"
              onClick={next}
              aria-label="Next event type"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-ink/15 bg-white text-textPrimary transition-colors hover:border-accent"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Single-row swipeable pill carousel with scroll-aware edge fades */}
        <div className="relative mt-7">
          <div
            ref={railRef}
            onScroll={updateScrollFades}
            className="flex flex-nowrap items-center gap-2 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {EVENT_TYPES.map((ev, idx) => {
              const isSelected = idx === activeIdx;
              return (
                <button
                  key={ev.id}
                  ref={(el) => {
                    pillRefs.current[idx] = el;
                  }}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  aria-pressed={isSelected}
                  className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-xs font-bold transition-colors duration-150 sm:text-[13px] ${
                    isSelected
                      ? "bg-ink text-white shadow-sm"
                      : "border border-ink/12 bg-white text-textSecondary hover:border-accent hover:text-textPrimary"
                  }`}
                >
                  {ev.label}
                </button>
              );
            })}
          </div>
          {canScrollLeft && (
            <div className="pointer-events-none absolute inset-y-0 left-0 w-7 bg-gradient-to-r from-background to-transparent" />
          )}
          {canScrollRight && (
            <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-background to-transparent" />
          )}
        </div>

        {/* Fixed-height editorial spotlight stage (no layout jump between 1-line & 2-line titles) */}
        <div className="mt-8 grid min-h-[340px] grid-cols-1 items-center gap-8 border-y border-ink/12 py-9 lg:grid-cols-12 lg:gap-12">
          <div className="flex flex-col justify-center space-y-5 lg:col-span-7">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-accent-dark">
              <ActiveIcon className="h-4 w-4" />
              <span>
                {String(activeIdx + 1).padStart(2, "0")} · {active.label}
              </span>
            </div>
            <h3 className="min-h-[2.2em] font-display text-3xl font-extrabold leading-[1.1] tracking-[-0.03em] text-textPrimary sm:text-4xl lg:text-[2.5rem]">
              {active.title}
            </h3>
            <p className="max-w-xl text-base leading-relaxed text-textSecondary">
              {active.desc}
            </p>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-sm font-medium text-textPrimary">
              {active.highlights.map((item) => (
                <span key={item} className="inline-flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                  {item}
                </span>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                href={active.href}
                className="gradient-cta inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold text-white shadow-glow transition"
              >
                <span>Plan this event</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#all-services"
                className="text-sm font-semibold text-textSecondary underline decoration-ink/25 underline-offset-4 transition hover:text-textPrimary"
              >
                See all 18 services ↓
              </a>
            </div>
          </div>

          {/* Right visual panel — zero black flash, zero mismatched posters */}
          <div className="lg:col-span-5">
            {active.image ? (
              <div className="relative h-64 overflow-hidden rounded-[2rem] bg-[#1D1914] sm:h-72">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={active.image}
                  alt={active.title}
                  loading="eager"
                  className="h-full w-full object-cover object-top"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-ink/75 via-transparent to-transparent" />
                <div className="absolute bottom-4 left-5 right-5 flex items-center justify-between gap-2 text-[11px] font-bold">
                  <span className="uppercase tracking-[0.14em] text-[#F5D77A]">
                    Eventalogy on ground
                  </span>
                  <span className="rounded-full bg-black/50 px-2.5 py-0.5 text-white/90 backdrop-blur">
                    {active.scaleNote.split("·")[0].trim()}
                  </span>
                </div>
              </div>
            ) : (
              <div className="relative flex h-64 flex-col justify-between overflow-hidden rounded-[2rem] bg-ink p-7 text-white sm:h-72">
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{ background: active.glow }}
                />
                <span className="pointer-events-none absolute -bottom-6 right-4 select-none font-display text-[8.5rem] font-extrabold leading-none text-white/[0.06]">
                  {String(activeIdx + 1).padStart(2, "0")}
                </span>
                <div className="relative flex items-center justify-between">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-[#F5D77A]">
                    <ActiveIcon className="h-5 w-5" />
                  </span>
                  <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-white/75">
                    Custom brief
                  </span>
                </div>
                <div className="relative">
                  <p className="font-display text-2xl font-extrabold leading-tight tracking-tight text-white sm:text-3xl">
                    {active.label}
                  </p>
                  <p className="mt-1.5 text-xs font-medium text-white/70">{active.scaleNote}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Ambient Real-Footage Strip */}
      <section className="border-b border-ink/10 bg-background px-4 pb-14 pt-2 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-accent-dark">
                See the setups live
              </p>
              <h2 className="mt-0.5 font-display text-xl font-extrabold tracking-tight text-textPrimary sm:text-2xl">
                Real staging &amp; decor in motion
              </h2>
            </div>
            <p className="text-xs text-textMuted">Muted looping snippets · click to pause</p>
          </div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <AmbientVideoCard
              src="/videos/wedding-stage-pyro.mp4"
              poster="/videos/wedding-stage-pyro-poster.jpg"
              badge="Live production"
              title="Stage, LED & cold-pyro setups"
              subtitle="Overhead truss lighting, backdrop screens and stage effects running live."
              aspectClass="aspect-video"
            />
            <AmbientVideoCard
              src="/videos/wedding-decor-stage.mp4"
              poster="/videos/wedding-decor-stage-poster.jpg"
              badge="Decor & styling"
              title="Custom floral & mandap staging"
              subtitle="Clean draping, seating and floral decor built to match your venue layout."
              aspectClass="aspect-video"
            />
          </div>
        </div>
      </section>

      {/* ACT 2 — Open-Canvas Editorial Service Index */}
      <section id="all-services" className="scroll-mt-20 bg-surface px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-col justify-between gap-4 border-b border-ink/15 pb-8 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent-dark">
                All 18 Services
              </p>
              <h2 className="mt-1.5 font-display text-3xl font-extrabold tracking-tight text-textPrimary sm:text-4xl">
                Everything under one roof
              </h2>
              <p className="mt-2 text-sm text-textSecondary">
                Categories with live listings open straight in Partners; custom-sourced services
                open a pre-filled brief so you never hit an empty page.
              </p>
            </div>

            <nav className="flex flex-wrap gap-x-5 gap-y-2 text-xs font-bold text-textSecondary">
              {SERVICE_CHAPTERS.map((ch) => (
                <a
                  key={ch.id}
                  href={`#${ch.id}`}
                  className="transition hover:text-accent-dark"
                >
                  <span className="mr-1 font-mono text-accent-dark">{ch.num}</span>
                  {ch.title}
                </a>
              ))}
            </nav>
          </div>

          <div className="divide-y divide-ink/12">
            {SERVICE_CHAPTERS.map((chapter) => (
              <div
                key={chapter.id}
                id={chapter.id}
                className="scroll-mt-24 grid grid-cols-1 gap-8 py-12 lg:grid-cols-12 lg:gap-12"
              >
                <div className="lg:col-span-4">
                  <span className="font-mono text-sm font-bold text-accent-dark">
                    {chapter.num}
                  </span>
                  <h3 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-textPrimary sm:text-3xl">
                    {chapter.title}
                  </h3>
                  <p className="mt-2 max-w-xs text-sm leading-relaxed text-textSecondary">
                    {chapter.subtitle}
                  </p>
                </div>

                <div className="divide-y divide-ink/10 border-t border-ink/10 lg:col-span-8 lg:border-t-0">
                  {chapter.items.map((svc) => (
                    <Link
                      key={svc.name}
                      href={svc.href}
                      className="group flex items-center justify-between gap-4 py-4 transition-colors hover:bg-background/70 sm:-mx-3 sm:rounded-xl sm:px-3"
                    >
                      <div className="flex min-w-0 items-start gap-3.5 sm:items-center">
                        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-goldLight/80 text-accent-dark transition-colors group-hover:bg-ink group-hover:text-[#F5D77A] sm:mt-0">
                          <svc.icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="font-display text-base font-bold text-textPrimary transition-colors group-hover:text-accent-dark">
                            {svc.name}
                          </p>
                          <p className="mt-0.5 text-xs leading-relaxed text-textSecondary sm:text-[13px]">
                            {svc.desc}
                          </p>
                        </div>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-bold text-textMuted transition-colors group-hover:text-accent-dark">
                        <span className="hidden sm:inline">{svc.actionLabel}</span>
                        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ACT 3 — Calm Dark Closing Strip */}
      <section className="bg-ink px-4 py-16 text-white sm:px-6 lg:px-8 lg:py-20">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
          <div className="max-w-xl space-y-3">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#F5D77A]">
              One brief. Every partner.
            </p>
            <h2 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
              Mix &amp; match any service you need
            </h2>
            <p className="text-sm leading-relaxed text-white/70">
              Start with your event basics once — add or swap venues, artists, makeup, tents,
              security, or transport anytime, then choose from 4 flexible payment plans.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/#quick-brief"
              className="gradient-cta inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold text-white shadow-glow transition"
            >
              <Sparkles className="h-4 w-4" />
              <span>Start a quick brief</span>
            </Link>
            <Link
              href="/pricing"
              className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-6 py-3 text-sm font-bold text-white transition hover:bg-white/15"
            >
              <span>Explore packages</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
