import Link from "next/link";
import AmbientVideoCard from "@/components/AmbientVideoCard";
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
  Mic,
  Music,
  Palette,
  Shield,
  Sparkles,
  Tent,
  Users,
  Utensils,
  Wifi,
  Zap,
} from "lucide-react";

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
  return (
    <div className="bg-background">
      {/* Execution Services Index — partners you can add to any event */}
      <section id="all-services" className="scroll-mt-20 bg-surface px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-col justify-between gap-4 border-b border-ink/15 pb-8 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent-dark">
                Execution partners · 18 services
              </p>
              <h2 className="mt-1.5 font-display text-3xl font-extrabold tracking-tight text-textPrimary sm:text-4xl">
                Add any service to your event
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
                className="scroll-mt-24 grid grid-cols-1 gap-8 py-10 lg:grid-cols-12 lg:gap-12 lg:py-12"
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

      {/* Ambient Real-Footage Strip */}
      <section className="border-t border-ink/10 bg-background px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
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

      {/* Calm Dark Closing Strip */}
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
