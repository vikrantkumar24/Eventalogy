"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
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
  Landmark,
  Mic,
  Mic2,
  Music,
  PartyPopper,
  Shield,
  Sparkles,
  Tent,
  Trophy,
  Users,
  Utensils,
  Wifi,
  Zap,
  Briefcase,
  Presentation,
  Lamp,
} from "lucide-react";

type ServiceGroup =
  | "All"
  | "People & Artists"
  | "Venue & Setup"
  | "Food & Styling"
  | "Tech & Operations";

const EVENT_TYPES = [
  {
    name: "Weddings & Receptions",
    desc: "Mandap, baraat, pheras, reception halls, hospitality, and full event-day coordination.",
    icon: Heart,
    href: "/?type=Wedding&pkg=Classic%20Wedding%20Package#quick-brief",
  },
  {
    name: "Sangeet, Mehendi & Haldi",
    desc: "Pre-wedding decor, mehendi stations, bridal makeup, choreography, and stage DJs.",
    icon: Sparkles,
    href: "/?type=Wedding&pkg=Sangeet%2C%20Mehendi%20%26%20Cocktail#quick-brief",
  },
  {
    name: "Birthdays & Kids Parties",
    desc: "Milestone birthdays, theme backdrops, designer cakes, anchors, games, and sound.",
    icon: Cake,
    href: "/?type=Birthday&pkg=Family%20Celebration%20Package#quick-brief",
  },
  {
    name: "Anniversaries & Family Functions",
    desc: "Silver & golden jubilees, roka, naming ceremonies, baby showers, and housewarmings.",
    icon: PartyPopper,
    href: "/?type=Birthday&pkg=Intimate%20Gathering%20%26%20Puja#quick-brief",
  },
  {
    name: "Engagements & Private Dinners",
    desc: "Intimate rooftops, banquet dinners, ambient lighting, floral setups, and live music.",
    icon: Lamp,
    href: "/?type=Wedding#quick-brief",
  },
  {
    name: "Government & Institutional Functions",
    desc: "Official ceremonies, public programmes, VIP seating, security, protocol, and AV setups.",
    icon: Landmark,
    href: "/?type=Campus%20%2F%20Govt#quick-brief",
  },
  {
    name: "Corporate Summits & Offsites",
    desc: "Conferences, town halls, dealer meets, delegate stay, registration, and GST-ready quotes.",
    icon: Briefcase,
    href: "/?type=Corporate&pkg=Corporate%20Offsite%20%26%20Summit#quick-brief",
  },
  {
    name: "Product Launches & Award Nights",
    desc: "Stage fabrication, LED walls, show cueing, red carpet, photo booths, and live streaming.",
    icon: Presentation,
    href: "/?type=Corporate&pkg=Product%20Launch%20%26%20Award%20Gala#quick-brief",
  },
  {
    name: "Live Concerts & Public Shows",
    desc: "Line-array audio, truss rigging, artist riders, barricading, and crowd operations.",
    icon: Mic2,
    href: "/?type=Concert%20%2F%20Show&pkg=Live%20Concert%20%26%20Public%20Show#quick-brief",
  },
  {
    name: "College Fests & Campus Events",
    desc: "Cultural nights, e-summits, auditoriums, pro audio, silent DG backup, and entry gates.",
    icon: GraduationCap,
    href: "/?type=Campus%20%2F%20Govt&pkg=College%20Fest%20%26%20Cultural%20Night#quick-brief",
  },
  {
    name: "Exhibitions, Expos & Sports",
    desc: "Stall builds, tenting, branding, matchday gating, ushers, and ground logistics.",
    icon: Trophy,
    href: "/?type=Corporate#quick-brief",
  },
  {
    name: "Religious, Puja & Community Events",
    desc: "Pandals, PA sound, seating arrangements, catering/prasad service, and lighting.",
    icon: Users,
    href: "/?type=Birthday&pkg=Intimate%20Gathering%20%26%20Puja#quick-brief",
  },
];

const SERVICES: Array<{
  name: string;
  group: Exclude<ServiceGroup, "All">;
  desc: string;
  icon: typeof Building2;
  href: string;
}> = [
  {
    name: "Venues & Spaces",
    group: "Venue & Setup",
    desc: "Marriage lawns, banquet halls, palaces, resorts, auditoriums & convention centres.",
    icon: Building2,
    href: "/browse?tab=venues",
  },
  {
    name: "Tent, Furniture & Rentals",
    group: "Venue & Setup",
    desc: "German hangars, shamianas, sofas, round tables, chairs, carpets, coolers & linen.",
    icon: Tent,
    href: "/browse?tab=vendors&q=tent",
  },
  {
    name: "Decorators & Mandap Setup",
    group: "Venue & Setup",
    desc: "Floral themes, entrance arches, mandaps, stages, photo walls & lighting drapes.",
    icon: Flower2,
    href: "/browse?tab=vendors&q=decor",
  },
  {
    name: "Event & Wedding Planners",
    group: "Tech & Operations",
    desc: "End-to-end timelines, vendor coordination, run-of-show & on-day hospitality desk.",
    icon: ClipboardList,
    href: "/browse?tab=vendors&q=planner",
  },
  {
    name: "Bridal Makeup & Beauty",
    group: "Food & Styling",
    desc: "HD & airbrush bridal makeup, pre-bridal care, hair styling & family grooming.",
    icon: Sparkles,
    href: "/browse?tab=vendors&q=makeup",
  },
  {
    name: "Mehendi Artists",
    group: "Food & Styling",
    desc: "Bridal, portrait, Arabic & traditional mehendi for brides and family groups.",
    icon: Flower2,
    href: "/browse?tab=vendors&q=mehendi",
  },
  {
    name: "Artists, Live Bands & Singers",
    group: "People & Artists",
    desc: "Bollywood, Sufi, classical, regional bands, instrumentalists & headline performers.",
    icon: Music,
    href: "/browse?tab=vendors&q=band",
  },
  {
    name: "DJ, Sound & AV Rentals",
    group: "Tech & Operations",
    desc: "DJs, line-array speakers, wireless mics, mixers, LED walls & intelligent truss lighting.",
    icon: Disc3,
    href: "/browse?tab=vendors&q=dj",
  },
  {
    name: "Anchors & Emcees",
    group: "People & Artists",
    desc: "Wedding hosts, sangeet emcees, corporate moderators & crowd engagement pros.",
    icon: Mic,
    href: "/browse?tab=vendors&q=anchor",
  },
  {
    name: "Choreographers & Dance Troupes",
    group: "People & Artists",
    desc: "Sangeet family choreography, flash mobs, cultural acts & stage dance crews.",
    icon: Users,
    href: "/browse?tab=vendors&q=choreograph",
  },
  {
    name: "Photographers & Videographers",
    group: "People & Artists",
    desc: "Candid photography, cinematic wedding films, drones, pre-weddings & reels.",
    icon: Camera,
    href: "/browse?tab=vendors&q=photo",
  },
  {
    name: "Catering & Mixology",
    group: "Food & Styling",
    desc: "Multi-cuisine buffets, regional menus, live counters, mocktail bars & service staff.",
    icon: Utensils,
    href: "/browse?tab=vendors&q=cater",
  },
  {
    name: "Cakes & Desserts",
    group: "Food & Styling",
    desc: "Custom wedding & birthday cakes, dessert tables, chocolates & artisanal sweets.",
    icon: Cake,
    href: "/browse?tab=vendors&q=cake",
  },
  {
    name: "Security, Bouncers & Staffing",
    group: "Tech & Operations",
    desc: "Event security, VIP bouncers, gate teams, ushers, stewards, valets & helpers.",
    icon: Shield,
    href: "/browse?tab=vendors&q=security",
  },
  {
    name: "Transport, Travel & Fleet",
    group: "Tech & Operations",
    desc: "Airport transfers, guest buses, tempo travellers, vintage bridal cars & logistics.",
    icon: Bus,
    href: "/browse?tab=vendors&q=transport",
  },
  {
    name: "Power Backup & DG Sets",
    group: "Tech & Operations",
    desc: "Silent generators, cabling, power distribution boards & on-site electricians.",
    icon: Zap,
    href: "/browse?tab=vendors&q=power",
  },
  {
    name: "Invitations & Gifting",
    group: "Food & Styling",
    desc: "Digital & printed invites, welcome hampers, shagun packs & return gifts.",
    icon: Gift,
    href: "/browse?tab=vendors&q=invitation",
  },
  {
    name: "Event Tech & Registration",
    group: "Tech & Operations",
    desc: "QR check-in desks, LED content, live streaming, photo booths & Wi-Fi setups.",
    icon: Wifi,
    href: "/browse?tab=vendors&q=tech",
  },
];

const GROUPS: ServiceGroup[] = [
  "All",
  "Venue & Setup",
  "People & Artists",
  "Food & Styling",
  "Tech & Operations",
];

export default function ServicesClientView() {
  const [activeGroup, setActiveGroup] = useState<ServiceGroup>("All");

  const visibleServices =
    activeGroup === "All"
      ? SERVICES
      : SERVICES.filter((s) => s.group === activeGroup);

  return (
    <div className="bg-background">
      {/* 1. Event Types Grid */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent-dark">
            Events We Cover
          </p>
          <h2 className="font-display text-3xl font-extrabold tracking-tight text-textPrimary sm:text-4xl">
            Every kind of celebration &amp; official function
          </h2>
          <p className="text-sm leading-relaxed text-textSecondary">
            Pick an event type below to start a pre-filled brief in seconds — from family
            birthdays and anniversaries to weddings, college fests, and government programmes.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {EVENT_TYPES.map((ev) => (
            <Link
              key={ev.name}
              href={ev.href}
              className="group flex flex-col justify-between rounded-[1.4rem] border border-ink/10 bg-white p-5 shadow-soft transition hover:border-accent"
            >
              <div>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-goldLight text-accent-dark">
                  <ev.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-3.5 font-display text-lg font-bold tracking-tight text-textPrimary">
                  {ev.name}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-textSecondary">{ev.desc}</p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-brand-goldDark">
                <span>Plan this event</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* 2. Complete Services & Partner Categories */}
      <section
        id="all-services"
        className="scroll-mt-20 border-t border-ink/10 bg-surface px-4 py-14 sm:px-6 lg:px-8 lg:py-20"
      >
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent-dark">
                All Services ({SERVICES.length} Categories)
              </p>
              <h2 className="font-display text-3xl font-extrabold tracking-tight text-textPrimary sm:text-4xl">
                Book one service or bundle them all
              </h2>
              <p className="text-sm leading-relaxed text-textSecondary">
                Makeup &amp; mehendi, DJs &amp; artists, tents &amp; furniture, security,
                transport, power backup, catering, decor, photography, and more — all under one
                brief.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {GROUPS.map((group) => (
                <button
                  key={group}
                  type="button"
                  onClick={() => setActiveGroup(group)}
                  className={`rounded-full px-3.5 py-2 text-xs font-bold transition ${
                    activeGroup === group
                      ? "bg-ink text-white shadow-sm"
                      : "border border-ink/15 bg-white text-textSecondary hover:border-accent hover:text-textPrimary"
                  }`}
                >
                  {group}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleServices.map((svc) => (
              <Link
                key={svc.name}
                href={svc.href}
                className="group flex flex-col justify-between rounded-[1.4rem] border border-ink/10 bg-background p-5 transition hover:border-accent hover:bg-white"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-accent-dark shadow-sm group-hover:bg-brand-goldLight">
                      <svc.icon className="h-4 w-4" />
                    </span>
                    <span className="rounded-full border border-ink/10 bg-white px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-textMuted">
                      {svc.group}
                    </span>
                  </div>
                  <h3 className="mt-3.5 font-display text-base font-bold text-textPrimary">
                    {svc.name}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-textSecondary">{svc.desc}</p>
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-brand-goldDark">
                  <span>Browse partners</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            ))}
          </div>

          {/* Bottom multi-service CTA */}
          <div className="mt-12 flex flex-col items-start justify-between gap-5 rounded-[1.8rem] border border-ink/10 bg-gradient-to-br from-[#FFFDF9] via-background to-[#FBF3DE] p-7 shadow-soft md:flex-row md:items-center">
            <div className="space-y-1">
              <h3 className="font-display text-xl font-extrabold tracking-tight text-textPrimary sm:text-2xl">
                Need several services in one place?
              </h3>
              <p className="text-sm text-textSecondary">
                Share your event basics once — add or swap venues, artists, tents, security, or
                transport as your plan takes shape.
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
                className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-white px-5 py-3 text-sm font-bold text-textPrimary transition hover:border-accent"
              >
                <span>View packages</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
