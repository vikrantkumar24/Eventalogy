"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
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
    image: "/past-work/wedding-setup.jpg",
    icon: Sparkles,
    href: "/?type=Wedding&pkg=Sangeet%2C%20Mehendi%20%26%20Cocktail#quick-brief",
  },
  {
    id: "birthdays",
    label: "Birthdays",
    title: "Birthdays & Kids Parties",
    desc: "From intimate home gatherings to milestone bashes — themes, cakes, music, and hassle-free setup.",
    highlights: ["Home, terrace or hall", "Theme backdrops & balloons", "Designer cakes & food", "Anchors, games & DJ"],
    icon: Cake,
    href: "/?type=Birthday&pkg=Family%20Celebration%20Package#quick-brief",
  },
  {
    id: "anniversaries",
    label: "Anniversaries",
    title: "Anniversaries & Family Functions",
    desc: "Silver & golden jubilees, roka, baby showers, naming ceremonies, and housewarmings handled warmly.",
    highlights: ["Boutique halls & lawns", "Warm lighting & florals", "Curated family catering", "Photography & music"],
    icon: PartyPopper,
    href: "/?type=Birthday&pkg=Intimate%20Gathering%20%26%20Puja#quick-brief",
  },
  {
    id: "engagements",
    label: "Engagements",
    title: "Engagements & Private Dinners",
    desc: "Intimate rooftops, cocktail evenings, and sit-down celebrations tailored to close family and friends.",
    highlights: ["Rooftop & banquet spaces", "Ambient drapes & lighting", "Mixology & fine dining", "Live acoustic duo"],
    icon: Lamp,
    href: "/?type=Wedding#quick-brief",
  },
  {
    id: "govt",
    label: "Govt Functions",
    title: "Government & Institutional Functions",
    desc: "Official ceremonies, public programmes, and flagship summits with structured protocol seating and AV.",
    highlights: ["Protocol & VIP seating", "Tent, dais & barricades", "Security & transport", "PA sound, LED & backup"],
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
    image: "/past-work/ai-impact-summit.jpg",
    icon: Briefcase,
    href: "/?type=Corporate&pkg=Corporate%20Offsite%20%26%20Summit#quick-brief",
  },
  {
    id: "launches",
    label: "Launches & Awards",
    title: "Product Launches & Award Nights",
    desc: "Show-ready production with rehearsed stage cues, intelligent lighting, live streaming, and backup power.",
    highlights: ["Custom stage & backdrop", "Pro sound & cue lighting", "Red carpet & check-in", "Live stream & media"],
    icon: Presentation,
    href: "/?type=Corporate&pkg=Product%20Launch%20%26%20Award%20Gala#quick-brief",
  },
  {
    id: "concerts",
    label: "Live Concerts",
    title: "Live Concerts & Public Shows",
    desc: "High-capacity stage, rigging, line-array audio, artist riders, security, and crowd entry management.",
    highlights: ["Ground & arena staging", "Line-array audio & truss", "Barricades & bouncers", "Silent DG power backup"],
    image: "/past-work/raipur-comedy-festival.jpg",
    icon: Mic2,
    href: "/?type=Concert%20%2F%20Show&pkg=Live%20Concert%20%26%20Public%20Show#quick-brief",
  },
  {
    id: "campus",
    label: "College Fests",
    title: "College Fests & Campus Events",
    desc: "Cultural nights, e-summits, and annual fests built around campus schedules, budgets, and sound rules.",
    highlights: ["Auditoriums & grounds", "Artists, DJs & bands", "Silent DG & lighting", "Gate passes & staffing"],
    image: "/past-work/e-summit.jpg",
    icon: GraduationCap,
    href: "/?type=Campus%20%2F%20Govt&pkg=College%20Fest%20%26%20Cultural%20Night#quick-brief",
  },
  {
    id: "expos",
    label: "Expos & Sports",
    title: "Exhibitions, Expos & Sports",
    desc: "Trade shows, league matchdays, and outdoor events with stall fabrication, gating, and fleet logistics.",
    highlights: ["German hangars & stalls", "Gating & crowd control", "Transport & fleet ops", "Matchday production"],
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
    icon: Users,
    href: "/?type=Birthday&pkg=Intimate%20Gathering%20%26%20Puja#quick-brief",
  },
];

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
      },
      {
        name: "Tent, Furniture & Rentals",
        desc: "German hangars, shamianas, sofas, round tables, chairs, carpets, coolers & linen",
        icon: Tent,
        href: "/browse?tab=vendors&q=tent",
      },
      {
        name: "Decorators & Mandap Setup",
        desc: "Floral themes, entrance arches, mandaps, stages, photo walls & lighting drapes",
        icon: Flower2,
        href: "/browse?tab=vendors&q=decor",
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
        href: "/browse?tab=vendors&q=band",
      },
      {
        name: "Anchors & Emcees",
        desc: "Wedding hosts, sangeet emcees, corporate moderators & crowd engagement pros",
        icon: Mic,
        href: "/browse?tab=vendors&q=anchor",
      },
      {
        name: "Choreographers & Dance Troupes",
        desc: "Sangeet family choreography, rehearsals, flash mobs & stage performers",
        icon: Users,
        href: "/browse?tab=vendors&q=choreograph",
      },
      {
        name: "Photographers & Videographers",
        desc: "Candid photos, cinematic films, drone coverage, pre-weddings & instant reels",
        icon: Camera,
        href: "/browse?tab=vendors&q=photo",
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
      },
      {
        name: "Mehendi Artists",
        desc: "Bridal, portrait, Arabic & traditional mehendi for brides and family groups",
        icon: Flower2,
        href: "/browse?tab=vendors&q=mehendi",
      },
      {
        name: "Catering & Mixology",
        desc: "Multi-cuisine buffets, regional menus, live counters, mocktail bars & service crew",
        icon: Utensils,
        href: "/browse?tab=vendors&q=cater",
      },
      {
        name: "Cakes & Desserts",
        desc: "Designer wedding & birthday cakes, dessert tables & artisanal sweet stations",
        icon: Cake,
        href: "/browse?tab=vendors&q=cake",
      },
      {
        name: "Invitations & Gifting",
        desc: "Digital & printed invites, welcome hampers, shagun packs & return favours",
        icon: Gift,
        href: "/browse?tab=vendors&q=invitation",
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
        href: "/browse?tab=vendors&q=dj",
      },
      {
        name: "Event & Wedding Planners",
        desc: "End-to-end timelines, vendor coordination, run-of-show & on-day hospitality",
        icon: ClipboardList,
        href: "/browse?tab=vendors&q=planner",
      },
      {
        name: "Security, Bouncers & Staffing",
        desc: "Event security, VIP bouncers, gate teams, ushers, stewards, valets & helpers",
        icon: Shield,
        href: "/browse?tab=vendors&q=security",
      },
      {
        name: "Transport, Travel & Fleet",
        desc: "Airport transfers, guest buses, tempo travellers, bridal cars & logistics",
        icon: Bus,
        href: "/browse?tab=vendors&q=transport",
      },
      {
        name: "Power Backup & DG Sets",
        desc: "Silent generators, cabling, distribution boards & on-site electricians",
        icon: Zap,
        href: "/browse?tab=vendors&q=power",
      },
      {
        name: "Event Tech & Registration",
        desc: "QR check-in desks, LED content, live streaming, photo booths & Wi-Fi setups",
        icon: Wifi,
        href: "/browse?tab=vendors&q=tech",
      },
    ],
  },
];

export default function ServicesClientView() {
  const [activeIdx, setActiveIdx] = useState(0);
  const railRef = useRef<HTMLDivElement | null>(null);
  const pillRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const active = EVENT_TYPES[activeIdx];
  const ActiveIcon = active.icon;

  const prev = () => setActiveIdx((i) => (i - 1 + EVENT_TYPES.length) % EVENT_TYPES.length);
  const next = () => setActiveIdx((i) => (i + 1) % EVENT_TYPES.length);

  // Smoothly scroll the carousel rail so the active pill stays centered in view
  useEffect(() => {
    const rail = railRef.current;
    const pill = pillRefs.current[activeIdx];
    if (!rail || !pill) return;
    const targetLeft = pill.offsetLeft - rail.clientWidth / 2 + pill.clientWidth / 2;
    rail.scrollTo({ left: Math.max(0, targetLeft), behavior: "smooth" });
  }, [activeIdx]);

  const scrollRail = (dir: -1 | 1) => {
    const rail = railRef.current;
    if (!rail) return;
    rail.scrollBy({ left: dir * 240, behavior: "smooth" });
  };

  return (
    <div className="bg-background">
      {/* ACT 1 — Open-Canvas Interactive Event Spotlight (NO 12-box grid) */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent-dark">
              What are you planning?
            </p>
            <h2 className="mt-1.5 font-display text-3xl font-extrabold tracking-tight text-textPrimary sm:text-4xl">
              Pick your event type
            </h2>
          </div>
          <div className="hidden items-center gap-2 sm:flex">
            <button
              type="button"
              onClick={prev}
              aria-label="Previous event type"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-ink/15 bg-white text-textPrimary transition hover:border-accent"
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
              className="flex h-9 w-9 items-center justify-center rounded-full border border-ink/15 bg-white text-textPrimary transition hover:border-accent"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Single-row horizontal pill carousel with edge fades & arrow controls */}
        <div className="relative mt-7 flex items-center gap-2">
          <button
            type="button"
            onClick={() => scrollRail(-1)}
            aria-label="Scroll event pills left"
            className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full border border-ink/12 bg-white text-textSecondary transition hover:border-accent hover:text-textPrimary sm:inline-flex"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>

          <div className="relative min-w-0 flex-1">
            <div
              ref={railRef}
              className="flex flex-nowrap items-center gap-2 overflow-x-auto scroll-smooth py-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {EVENT_TYPES.map((ev, idx) => (
                <button
                  key={ev.id}
                  ref={(el) => {
                    pillRefs.current[idx] = el;
                  }}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-xs font-bold transition-all sm:text-[13px] ${
                    idx === activeIdx
                      ? "bg-ink text-white shadow-sm"
                      : "border border-ink/12 bg-white/85 text-textSecondary hover:border-accent hover:text-textPrimary"
                  }`}
                >
                  {ev.label}
                </button>
              ))}
            </div>
            {/* Soft right/left fade cues */}
            <div className="pointer-events-none absolute inset-y-0 left-0 w-5 bg-gradient-to-r from-background to-transparent" />
            <div className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-background to-transparent" />
          </div>

          <button
            type="button"
            onClick={() => scrollRail(1)}
            aria-label="Scroll event pills right"
            className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full border border-ink/12 bg-white text-textSecondary transition hover:border-accent hover:text-textPrimary sm:inline-flex"
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Single Spacious Editorial Spotlight Stage */}
        <div
          key={active.id}
          className="mt-8 grid grid-cols-1 items-center gap-8 border-y border-ink/12 py-10 lg:grid-cols-12 lg:gap-12"
        >
          <div className="space-y-5 lg:col-span-7">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-accent-dark">
              <ActiveIcon className="h-4 w-4" />
              <span>
                {String(activeIdx + 1).padStart(2, "0")} · {active.label}
              </span>
            </div>
            <h3 className="font-display text-3xl font-extrabold leading-tight tracking-[-0.03em] text-textPrimary sm:text-4xl lg:text-[2.6rem]">
              {active.title}
            </h3>
            <p className="max-w-xl text-base leading-relaxed text-textSecondary">
              {active.desc}
            </p>

            {/* Clean inline highlights (no nested mini-boxes) */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-sm font-medium text-textPrimary">
              {active.highlights.map((item) => (
                <span key={item} className="inline-flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                  {item}
                </span>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-3">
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

          {/* Right visual panel (real past-work photo when available, warm typographic poster otherwise) */}
          <div className="lg:col-span-5">
            {active.image ? (
              <div className="relative h-64 overflow-hidden rounded-[2rem] bg-ink sm:h-72">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={active.image}
                  alt={active.title}
                  className="h-full w-full object-cover object-top"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-ink/65 via-transparent to-transparent" />
                <span className="absolute bottom-4 left-5 text-xs font-bold uppercase tracking-[0.16em] text-[#F5D77A]">
                  Eventalogy on ground
                </span>
              </div>
            ) : (
              <div className="relative flex h-64 flex-col justify-between overflow-hidden rounded-[2rem] bg-ink p-7 text-white sm:h-72">
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      "radial-gradient(circle 220px at 88% 18%, rgba(212,175,55,0.28), transparent 70%), radial-gradient(circle 180px at 14% 92%, rgba(197,155,39,0.2), transparent 72%)",
                  }}
                />
                <div className="relative flex items-center justify-between">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-[#F5D77A]">
                    <ActiveIcon className="h-5 w-5" />
                  </span>
                  <span className="font-mono text-xs font-bold text-white/45">
                    {String(activeIdx + 1).padStart(2, "0")}
                  </span>
                </div>
                <div className="relative">
                  <p className="font-display text-3xl font-extrabold leading-tight tracking-tight text-white">
                    {active.label}
                  </p>
                  <p className="mt-1.5 text-xs text-white/65">
                    Custom brief · Local partners · 4 payment plans
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ACT 2 — Open-Canvas Editorial Service Index (4 Chapters, Hairline Rows — NO 18-box grid) */}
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
            </div>

            {/* Quick chapter jump links */}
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
                {/* Chapter Heading */}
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

                {/* Clean Borderless Service Rows */}
                <div className="divide-y divide-ink/10 border-t border-ink/10 lg:col-span-8 lg:border-t-0">
                  {chapter.items.map((svc) => (
                    <Link
                      key={svc.name}
                      href={svc.href}
                      className="group flex items-center justify-between gap-4 py-4 transition-colors hover:bg-background/70 sm:px-3 sm:-mx-3 sm:rounded-xl"
                    >
                      <div className="flex min-w-0 items-start gap-3.5 sm:items-center">
                        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-goldLight/80 text-accent-dark transition group-hover:bg-ink group-hover:text-[#F5D77A] sm:mt-0">
                          <svc.icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="font-display text-base font-bold text-textPrimary transition group-hover:text-accent-dark">
                            {svc.name}
                          </p>
                          <p className="mt-0.5 text-xs leading-relaxed text-textSecondary sm:text-[13px]">
                            {svc.desc}
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-textMuted transition-all group-hover:translate-x-1 group-hover:text-accent-dark" />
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
