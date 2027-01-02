import type { Metadata } from "next";
import type { ReactNode } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileCheck2,
  FlaskConical,
  Info,
  LayoutGrid,
  LockKeyhole,
  MapPin,
  Ruler,
  ShieldAlert,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import CompetitionEscrowDemo from "@/components/competition/CompetitionEscrowDemo";
import CompetitionFaq from "@/components/competition/CompetitionFaq";
import {
  LISTING_DISCLAIMER,
  MODEL_PRICING_RANGE,
  PRODUCTION_CATALOG,
  SAFETY_DISCLAIMER,
  SANDBOX_BADGE,
  ZERO_TRACTION_STATEMENT,
} from "@/components/competition/disclosures";

export const metadata: Metadata = {
  title: "Competition Demo Brief & Disclosures",
  description:
    "Eventalogy competition walkthrough: Demo Sandbox (Sample Data) disclosures, verified production catalog counts, test-mode payments, and a public Built vs Planned section.",
  alternates: { canonical: "/competition" },
  robots: {
    index: false,
    follow: true,
    googleBot: { index: false, follow: true },
  },
};

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://eventalogy.com").replace(/\/+$/, "");
const RAW_APP_URL = process.env.NEXT_PUBLIC_APP_URL || `${SITE_URL}/app`;
const LIVE_APP_URL = /^https?:\/\//i.test(RAW_APP_URL)
  ? RAW_APP_URL
  : RAW_APP_URL.startsWith("/")
    ? `${SITE_URL}${RAW_APP_URL}`
    : `https://${RAW_APP_URL}`;
const LIVE_STUDIO_URL = `${SITE_URL}/studio/3d`;

const BUILT_ITEMS: Array<{ title: string; body: ReactNode }> = [
  {
    title: "Production catalog (Firestore user-data)",
    body: (
      <>
        <strong className="text-textPrimary">32,292 active venues</strong>,{" "}
        <strong className="text-textPrimary">9,257 active production partners</strong>,{" "}
        <strong className="text-textPrimary">212 cities</strong> and{" "}
        <strong className="text-textPrimary">238 active locations</strong> (verified 31 Dec 2026).
        The sandbox on this page uses sample data separately.
      </>
    ),
  },
  {
    title: "Planning studio + 3D Event Studio",
    body: (
      <>
        Live planning surfaces in the real product. Use the live product demo links on this page to
        open the real 3D Studio or planning app; this page is the competition sandbox brief.
      </>
    ),
  },
  {
    title: "Production payments",
    body: (
      <>
        Verified Razorpay checkout in production with four payment models:{" "}
        <strong className="text-textPrimary">30-50-20 (default)</strong>, 80-20, 50-50 and 100%.
      </>
    ),
  },
  {
    title: "Human approval hold",
    body: (
      <>
        Planning runs pause at a human approval / safety hold before vendor release or any advance.
        Nothing auto-releases.
      </>
    ),
  },
  {
    title: "Venue & partner listing areas",
    body: (
      <>
        Venue and production partner detail areas carry the listing disclaimer policy. Listing
        details are shared by the venues and partners that supply them.
      </>
    ),
  },
];

const LIMITATIONS: Array<{ title: string; body: ReactNode }> = [
  {
    title: "Demo sandbox uses sample data",
    body: (
      <>
        The <a href="#demo">#demo</a> on this page is a sample walkthrough. It does not read
        production Firestore data and no real money moves; payments in the demo run in{" "}
        <strong className="text-textPrimary">test mode</strong>.
      </>
    ),
  },
  {
    title: "Live QA run latency",
    body: (
      <>
        Full live QA runs can take around <strong className="text-textPrimary">~80–120s</strong>.
      </>
    ),
  },
  {
    title: "Minor duplicate categories",
    body: <>Minor duplicate category labels are queued for deduplication/cleanup.</>,
  },
  {
    title: "UAE PSP & localization",
    body: (
      <>
        UAE payment service provider (PSP) and localization are{" "}
        <strong className="text-textPrimary">planned post-pilot</strong>.
      </>
    ),
  },
  {
    title: "Safety hold / human approval",
    body: (
      <>
        Safety hold / human approval remains required before vendor release or any advance.{" "}
        <strong className="text-textPrimary">{SAFETY_DISCLAIMER}</strong>
      </>
    ),
  },
  {
    title: "Model pricing",
    body: (
      <>
        {MODEL_PRICING_RANGE} is a modeled estimate of AI cost per plan — not revenue and not a live
        customer price. Pricing is pilot/model pricing only.
      </>
    ),
  },
];

export default function CompetitionPage() {
  return (
    <div className="bg-background text-textPrimary">
      {/* Top amber sandbox badge strip */}
      <div className="border-b border-amber-300/80 bg-amber-50">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-100 px-3.5 py-1.5 text-xs font-bold tracking-[0.02em] text-amber-950">
            <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
            {SANDBOX_BADGE}
          </span>
          <p className="text-xs font-semibold text-amber-900/85">
            Competition walkthrough · sample data only · no real money moves
          </p>
          <nav
            aria-label="Competition page sections"
            className="flex items-center gap-4 text-xs font-bold text-amber-950"
          >
            <a
              href="#demo"
              className="underline decoration-amber-400 underline-offset-4 transition hover:text-black"
            >
              Demo
            </a>
            <a
              href="#built-vs-planned"
              className="underline decoration-amber-400 underline-offset-4 transition hover:text-black"
            >
              Built vs Planned
            </a>
            <a
              href="#faq"
              className="underline decoration-amber-400 underline-offset-4 transition hover:text-black"
            >
              FAQ
            </a>
          </nav>
        </div>
      </div>

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-ink/10 bg-background">
        <div className="pointer-events-none absolute inset-0 tech-grid-light opacity-70" />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle 380px at 8% 10%, rgba(212,175,55,0.16) 0%, transparent 72%), radial-gradient(circle 400px at 94% 22%, rgba(197,155,39,0.12) 0%, transparent 72%)",
          }}
        />
        <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-start gap-10 px-4 pb-14 pt-12 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:pb-20 lg:pt-16">
          <div className="lg:col-span-7">
            <span className="inline-flex items-center gap-2 rounded-full border border-ink/10 bg-white/90 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.15em] text-textSecondary shadow-sm">
              <span className="h-2 w-2 rounded-full bg-accent" />
              Competition brief · Eventalogy
            </span>
            <h1 className="mt-5 max-w-3xl font-display text-4xl font-extrabold leading-[1.05] tracking-[-0.04em] text-textPrimary sm:text-5xl lg:text-[3.4rem]">
              Built for real events.{" "}
              <span className="gradient-text">Shown with full honesty.</span>
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-textSecondary sm:text-lg">
              This is Eventalogy&apos;s competition walkthrough: a clearly labelled demo sandbox
              with sample data, the real production catalog numbers, and a public Built vs Planned
              view of what is live and what is still pending.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <a
                href="#demo"
                className="gradient-cta inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold text-white shadow-glow transition"
              >
                <Sparkles className="h-4 w-4" />
                <span>Explore the demo sandbox</span>
                <ArrowRight className="h-4 w-4" />
              </a>
              <a
                href={LIVE_STUDIO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-white/85 px-5 py-3 text-sm font-bold text-textPrimary transition-colors hover:border-ink/35 hover:bg-white"
              >
                <span className="flex flex-col items-start leading-tight">
                  <span className="inline-flex items-center gap-1.5">
                    Open live 3D Studio
                    <ExternalLink className="h-3.5 w-3.5 text-accent-dark" />
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-accent-dark">
                    Live product demo
                  </span>
                </span>
              </a>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-textSecondary">
              <a
                href="#built-vs-planned"
                className="inline-flex items-center gap-1.5 text-accent-dark underline decoration-accent/50 underline-offset-4 transition hover:text-textPrimary"
              >
                See Built vs Planned <ArrowRight className="h-3.5 w-3.5" />
              </a>
              <a
                href="#faq"
                className="inline-flex items-center gap-1.5 text-accent-dark underline decoration-accent/50 underline-offset-4 transition hover:text-textPrimary"
              >
                Read the FAQ <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          <aside className="lg:col-span-5" aria-label="Competition walkthrough summary">
            <div className="rounded-[1.8rem] border border-ink/10 bg-white p-5 shadow-card sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[11px] font-bold tracking-[0.02em] text-amber-900">
                  <FlaskConical className="h-3.5 w-3.5" />
                  {SANDBOX_BADGE}
                </span>
                <span className="rounded-full bg-brand-emeraldLight px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-emerald-700">
                  Read first
                </span>
              </div>
              <h2 className="mt-4 font-display text-xl font-bold tracking-tight text-textPrimary">
                Walkthrough at a glance
              </h2>
              <ul className="mt-4 space-y-3 text-sm leading-relaxed text-textSecondary">
                <li className="flex gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>
                    This page&apos;s <strong className="text-textPrimary">#demo</strong> uses{" "}
                    <strong className="text-textPrimary">sample data only</strong> — no live
                    checkout and no real money moves.
                  </span>
                </li>
                <li className="flex gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>
                    Production Firestore <code className="rounded bg-background px-1.5 py-0.5 font-mono text-[0.85em]">user-data</code>{" "}
                    holds <strong className="text-textPrimary">32,292</strong> active venues,{" "}
                    <strong className="text-textPrimary">9,257</strong> active production partners,{" "}
                    <strong className="text-textPrimary">212</strong> cities and{" "}
                    <strong className="text-textPrimary">238</strong> active locations.
                  </span>
                </li>
                <li className="flex gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>
                    Payments in the demo are <strong className="text-textPrimary">test mode</strong>{" "}
                    with a 25/50/25 sample flow. Production supports 4 payment models, default
                    30-50-20.
                  </span>
                </li>
                <li className="flex gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{ZERO_TRACTION_STATEMENT}</span>
                </li>
              </ul>
              <div className="mt-5 rounded-xl border border-borderLight bg-background px-4 py-3 text-xs leading-relaxed text-textSecondary">
                <span className="font-bold text-textPrimary">Live product demo:</span> buttons
                labelled live product demo open the real Eventalogy product in a new tab, not the
                sample sandbox.
              </div>
            </div>
          </aside>
        </div>
      </section>

      {/* Demo sandbox */}
      <section
        id="demo"
        aria-labelledby="demo-heading"
        className="scroll-mt-24 border-b border-ink/10 bg-surface py-16 lg:py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent-dark">
              Demo Sandbox · #demo
            </p>
            <h2
              id="demo-heading"
              className="mt-2 font-display text-3xl font-extrabold tracking-[-0.035em] text-textPrimary sm:text-4xl"
            >
              Sample walkthrough — every label in plain sight
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-textSecondary sm:text-base">
              Inspect sample venue and partner detail areas, a planning-aid layout check, and the
              test-mode 25/50/25 milestone curve. Nothing here touches production data or moves real
              money.
            </p>
          </div>

          {/* Disclosure box inside #demo */}
          <div className="mt-8 rounded-[1.6rem] border border-amber-300 bg-amber-50 p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-100 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-amber-950">
                <AlertTriangle className="h-3.5 w-3.5" />
                Sandbox disclosure
              </span>
              <span className="rounded-full bg-white/70 px-2.5 py-1 text-[11px] font-bold text-amber-900">
                Inside #demo
              </span>
            </div>
            <h3 className="mt-3 font-display text-xl font-bold text-amber-950">{SANDBOX_BADGE}</h3>
            <p className="mt-2 max-w-4xl text-sm leading-relaxed text-amber-950/85">
              Everything in this demo uses curated sample data for venues, production partners,
              layouts and milestone examples. It does not read the live production catalog, does
              not process real payments, and does not claim live revenue, active users or
              testimonials. No real money moves.
            </p>
            <div className="mt-4 flex flex-wrap gap-2 text-[11px] font-bold text-amber-950">
              <span className="rounded-full bg-white/80 px-3 py-1">Sample data only</span>
              <span className="rounded-full bg-white/80 px-3 py-1">Test-mode payments</span>
              <span className="rounded-full bg-white/80 px-3 py-1">No login required</span>
              <span className="rounded-full bg-white/80 px-3 py-1">No real money moves</span>
            </div>
          </div>

          {/* Sandbox vs live production catalog */}
          <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="rounded-[1.6rem] border border-ink/10 bg-background p-6 lg:col-span-5">
              <span className="inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-amber-900">
                <FlaskConical className="h-3.5 w-3.5" />
                This sandbox
              </span>
              <h3 className="mt-3 font-display text-xl font-bold tracking-tight text-textPrimary">
                {SANDBOX_BADGE}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-textSecondary">
                A judge-friendly walkthrough with a small sample set — built so nothing is hidden
                behind a login wall.
              </p>
              <ul className="mt-4 space-y-2.5 text-sm text-textSecondary">
                {[
                  "Uses curated sample venue, partner, layout and booking content.",
                  "Does not query or write production Firestore data.",
                  "Runs the milestone payment demo in test mode only - no real money moves.",
                ].map((line) => (
                  <li key={line} className="flex gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="relative overflow-hidden rounded-[1.6rem] bg-ink p-6 text-white shadow-card lg:col-span-7">
              <div className="pointer-events-none absolute inset-0 tech-grid-dark opacity-40" />
              <div className="relative">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 rounded-full border border-emerald-300/30 bg-emerald-400/15 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Live production catalog
                  </span>
                  <span className="text-[11px] font-semibold text-white/50">
                    Firestore{" "}
                    <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-white/80">
                      user-data
                    </code>{" "}
                    · verified {PRODUCTION_CATALOG.verified}
                  </span>
                </div>
                <h3 className="mt-4 font-display text-xl font-bold tracking-tight text-white">
                  What live Eventalogy holds in production
                </h3>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/65">
                  The live production catalog in Firestore{" "}
                  <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs text-white/80">
                    user-data
                  </code>{" "}
                  is separate from this sandbox. These are live catalog record counts, not revenue,
                  active-user or traction claims.
                </p>
                <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    { value: PRODUCTION_CATALOG.venues, label: "Active venues" },
                    { value: PRODUCTION_CATALOG.partners, label: "Active production partners" },
                    { value: PRODUCTION_CATALOG.cities, label: "Cities" },
                    { value: PRODUCTION_CATALOG.locations, label: "Active locations" },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="flex flex-col-reverse rounded-2xl border border-white/10 bg-white/[0.05] p-4"
                    >
                      <dt className="mt-1 text-[11px] font-semibold leading-snug text-white/60">
                        {stat.label}
                      </dt>
                      <dd className="font-display text-2xl font-extrabold tracking-tight text-accent sm:text-3xl">
                        {stat.value}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-4 text-xs leading-relaxed text-white/55">
                  Verified {PRODUCTION_CATALOG.verified} from live Firestore{" "}
                  <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-white/75">
                    user-data
                  </code>
                  : 32,292 active venues, 9,257 active production partners, 212 cities (238 active
                  locations). The sandbox on this page uses sample data, not these production
                  records.
                </p>
              </div>
            </div>
          </div>

          {/* Sample venue & partner detail previews */}
          <div className="mt-12">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent-dark">
                  Sample detail areas
                </p>
                <h3 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-textPrimary">
                  Venue &amp; partner detail previews
                </h3>
                <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-textSecondary">
                  Both sample cards below show the listing disclaimer policy you should see on
                  venue and partner detail areas before any advance.
                </p>
              </div>
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-900">
                <Info className="h-3.5 w-3.5" /> Sample data only
              </span>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
              {/* Sample venue card */}
              <article className="flex flex-col overflow-hidden rounded-[1.6rem] border border-ink/10 bg-white shadow-sm">
                <div className="relative overflow-hidden bg-ink p-5 text-white sm:p-6">
                  <div className="pointer-events-none absolute inset-0 tech-grid-dark opacity-40" />
                  <div className="relative flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-accent">
                        <Building2 className="h-5 w-5" />
                      </span>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-accent">
                          Sample venue detail
                        </p>
                        <h4 className="mt-0.5 font-display text-xl font-bold">
                          The Gold Leaf Lawn
                        </h4>
                      </div>
                    </div>
                    <span className="rounded-full border border-amber-300/40 bg-amber-300/15 px-2.5 py-1 text-[10px] font-bold text-amber-200">
                      Sample data
                    </span>
                  </div>
                  <div className="relative mt-4 flex flex-wrap gap-2 text-[11px] font-semibold text-white/70">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1">
                      <MapPin className="h-3.5 w-3.5 text-accent" /> Raipur (sample)
                    </span>
                    <span className="rounded-full bg-white/10 px-2.5 py-1">
                      Lawn + banquet hall (sample)
                    </span>
                    <span className="rounded-full bg-white/10 px-2.5 py-1">
                      Up to 450 guests (sample)
                    </span>
                  </div>
                </div>
                <div className="flex flex-1 flex-col p-5 sm:p-6">
                  <p className="text-sm leading-relaxed text-textSecondary">
                    Illustrative venue card for the competition demo only. It is not a production
                    listing, live availability or a real quote.{" "}
                    <strong className="text-textPrimary">Sample estimate: not a real price.</strong>
                  </p>
                  <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                    <div className="rounded-xl border border-borderLight bg-background p-3.5">
                      <p className="font-bold uppercase tracking-wide text-textMuted">
                        Availability
                      </p>
                      <p className="mt-1 font-semibold text-textPrimary">
                        Sample only — confirm with venue
                      </p>
                    </div>
                    <div className="rounded-xl border border-borderLight bg-background p-3.5">
                      <p className="font-bold uppercase tracking-wide text-textMuted">
                        Documents &amp; terms
                      </p>
                      <p className="mt-1 font-semibold text-textPrimary">
                        Confirm before any advance
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex-1" />
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                    <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-amber-900">
                      <FileCheck2 className="h-3.5 w-3.5" /> Listing disclaimer
                    </p>
                    <p className="mt-1.5 text-xs font-medium leading-relaxed text-amber-950">
                      {LISTING_DISCLAIMER}
                    </p>
                  </div>
                </div>
              </article>

              {/* Sample production partner card */}
              <article className="flex flex-col overflow-hidden rounded-[1.6rem] border border-ink/10 bg-white shadow-sm">
                <div className="relative overflow-hidden bg-ink p-5 text-white sm:p-6">
                  <div className="pointer-events-none absolute inset-0 tech-grid-dark opacity-40" />
                  <div className="relative flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-accent">
                        <Users className="h-5 w-5" />
                      </span>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-accent">
                          Sample production partner detail
                        </p>
                        <h4 className="mt-0.5 font-display text-xl font-bold">
                          Sound &amp; Light Crew
                        </h4>
                      </div>
                    </div>
                    <span className="rounded-full border border-amber-300/40 bg-amber-300/15 px-2.5 py-1 text-[10px] font-bold text-amber-200">
                      Sample data
                    </span>
                  </div>
                  <div className="relative mt-4 flex flex-wrap gap-2 text-[11px] font-semibold text-white/70">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1">
                      <MapPin className="h-3.5 w-3.5 text-accent" /> Raipur (sample)
                    </span>
                    <span className="rounded-full bg-white/10 px-2.5 py-1">
                      Stage, sound &amp; lighting (sample)
                    </span>
                    <span className="rounded-full bg-white/10 px-2.5 py-1">
                      Crew &amp; equipment (sample)
                    </span>
                  </div>
                </div>
                <div className="flex flex-1 flex-col p-5 sm:p-6">
                  <p className="text-sm leading-relaxed text-textSecondary">
                    Illustrative production partner card for the competition demo only. It is not
                    a production listing, live availability or a real quote.{" "}
                    <strong className="text-textPrimary">Sample estimate: not a real price.</strong>
                  </p>
                  <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                    <div className="rounded-xl border border-borderLight bg-background p-3.5">
                      <p className="font-bold uppercase tracking-wide text-textMuted">
                        Availability
                      </p>
                      <p className="mt-1 font-semibold text-textPrimary">
                        Sample only — confirm with partner
                      </p>
                    </div>
                    <div className="rounded-xl border border-borderLight bg-background p-3.5">
                      <p className="font-bold uppercase tracking-wide text-textMuted">
                        Documents &amp; terms
                      </p>
                      <p className="mt-1 font-semibold text-textPrimary">
                        Confirm before any advance
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex-1" />
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                    <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-amber-900">
                      <FileCheck2 className="h-3.5 w-3.5" /> Listing disclaimer
                    </p>
                    <p className="mt-1.5 text-xs font-medium leading-relaxed text-amber-950">
                      {LISTING_DISCLAIMER}
                    </p>
                  </div>
                </div>
              </article>
            </div>
          </div>

          {/* Layout check preview */}
          <div className="mt-12 grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="rounded-[1.6rem] border border-ink/10 bg-background p-6 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent-dark">
                    Layout check preview
                  </p>
                  <h3 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-textPrimary">
                    Sample planning-aid flags
                  </h3>
                </div>
                <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-900">
                  Sample data only
                </span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-textSecondary">
                Example flags a planning aid can surface for a human to review. These are not
                safety approvals and not a certificate.
              </p>
              <ul className="mt-4 divide-y divide-borderLight overflow-hidden rounded-2xl border border-borderLight bg-white">
                {[
                  {
                    icon: Ruler,
                    label: "Exit width flag",
                    detail: "Sample aisle check — review with venue",
                    tag: "Review",
                  },
                  {
                    icon: LayoutGrid,
                    label: "Stage clearance",
                    detail: "Sample footprint — confirm on site",
                    tag: "Confirm",
                  },
                  {
                    icon: ShieldAlert,
                    label: "Power load note",
                    detail: "Sample estimate — confirm with partner",
                    tag: "Check",
                  },
                  {
                    icon: Clock,
                    label: "Human approval hold",
                    detail: "Sample plan pauses for human sign-off before any advance",
                    tag: "Approval gate",
                  },
                ].map((row) => (
                  <li key={row.label} className="flex items-start gap-3 px-4 py-3.5">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-goldLight text-accent-dark">
                      <row.icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-textPrimary">{row.label}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-textSecondary">
                        {row.detail}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-background px-2.5 py-1 text-[10px] font-bold text-textSecondary">
                      {row.tag}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="relative overflow-hidden rounded-[1.6rem] bg-ink p-6 text-white shadow-card lg:col-span-5">
              <div className="pointer-events-none absolute inset-0 tech-grid-dark opacity-40" />
              <div className="relative">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-accent">
                  <ShieldAlert className="h-5 w-5" />
                </span>
                <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.16em] text-accent">
                  Safety &amp; layout disclaimer
                </p>
                <h3 className="mt-2 font-display text-2xl font-extrabold leading-snug tracking-tight text-white">
                  {SAFETY_DISCLAIMER}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-white/70">
                  Layout flags are planning prompts only. Confirm final layouts and structural,
                  fire, electrical and safety requirements with the venue and licensed engineers. A
                  human approval hold stays in place before vendor release or any advance.
                </p>
                <div className="mt-5 flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.05] p-3.5 text-xs leading-relaxed text-white/65">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                  <span>
                    Shown here in the demo area and again in{" "}
                    <a
                      href="#built-vs-planned"
                      className="font-bold text-white underline decoration-accent/60 underline-offset-4"
                    >
                      Built vs Planned
                    </a>
                    .
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Payments / test-mode milestone block */}
          <div className="mt-12 rounded-[1.8rem] border border-ink/10 bg-background p-5 sm:p-7">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
              <div className="max-w-3xl">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent-dark">
                  Payments &amp; milestones · #demo
                </p>
                <h3 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-textPrimary sm:text-3xl">
                  25/50/25 milestone flow — test mode only
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-textSecondary sm:text-base">
                  The curve and milestone cards below illustrate a{" "}
                  <strong className="text-textPrimary">25/50/25</strong> flow in{" "}
                  <strong className="text-textPrimary">test mode</strong>; no real money moves.{" "}
                  <strong className="text-textPrimary">
                    Production now supports four payment models — 30-50-20 (default), 80-20, 50-50
                    and 100% — through verified Razorpay checkout.
                  </strong>{" "}
                  This demo does not open a checkout or collect a payment.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-amber-900">
                  <LockKeyhole className="h-3.5 w-3.5" /> Test mode
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-ink/10 bg-white px-3 py-1.5 text-[11px] font-bold text-textSecondary">
                  25 / 50 / 25 sample flow
                </span>
              </div>
            </div>

            <div className="mt-6">
              <CompetitionEscrowDemo />
            </div>

            <div className="mt-5 rounded-2xl border border-l-4 border-ink/10 border-l-accent bg-white p-5 shadow-sm">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-accent-dark">
                <FileCheck2 className="h-3.5 w-3.5" /> Before any advance
              </p>
              <p className="mt-1.5 text-sm font-semibold leading-relaxed text-textPrimary">
                {LISTING_DISCLAIMER}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-textMuted">
                The 25/50/25 milestone examples on this page are test-mode illustrations only.
                Nothing is charged or released.
              </p>
            </div>
          </div>

          {/* Live product CTA */}
          <div className="relative mt-10 overflow-hidden rounded-[1.8rem] bg-ink p-6 text-white shadow-card sm:p-8">
            <div className="pointer-events-none absolute inset-0 tech-grid-dark opacity-40" />
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(circle 280px at 8% 18%, rgba(212,175,55,0.22) 0%, transparent 72%), radial-gradient(circle 280px at 92% 92%, rgba(197,155,39,0.16) 0%, transparent 72%)",
              }}
            />
            <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
              <div className="max-w-2xl">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/30 bg-emerald-400/15 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-300">
                  <ExternalLink className="h-3.5 w-3.5" /> Live product demo — not the sandbox
                </span>
                <h3 className="mt-3 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
                  Try the real Eventalogy product
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-white/65">
                  These buttons open the actual live Eventalogy product in a new tab. Production
                  data, accounts and payments apply there — not the sample sandbox on this page.
                </p>
              </div>
              <div className="flex shrink-0 flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
                <a
                  href={LIVE_STUDIO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="gradient-cta inline-flex flex-col items-start rounded-2xl px-5 py-3 text-sm font-bold text-white shadow-glow transition"
                >
                  <span className="inline-flex items-center gap-1.5">
                    Open live 3D Studio <ArrowUpRight className="h-4 w-4" />
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-white/80">
                    Live product demo
                  </span>
                </a>
                <a
                  href={LIVE_APP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex flex-col items-start rounded-2xl border border-white/20 bg-white/5 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/10"
                >
                  <span className="inline-flex items-center gap-1.5">
                    Open live planning app <ArrowUpRight className="h-4 w-4 text-accent" />
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-white/60">
                    Live product demo
                  </span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Zero Fake Traction */}
      <section
        id="zero-fake-traction"
        aria-labelledby="traction-heading"
        className="scroll-mt-24 border-b border-ink/10 bg-background py-16 lg:py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent-dark">
              Zero fake traction
            </p>
            <h2
              id="traction-heading"
              className="mt-2 font-display text-3xl font-extrabold tracking-[-0.035em] text-textPrimary sm:text-4xl"
            >
              Pilot/model pricing only — no invented traction
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-textSecondary sm:text-base">
              <strong className="text-textPrimary">{ZERO_TRACTION_STATEMENT}</strong> We would
              rather be judged on what is actually built.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Wallet,
                label: "Revenue claimed",
                value: "$0",
                detail: "Zero revenue claimed to date.",
              },
              {
                icon: Users,
                label: "Active users claimed",
                value: "0",
                detail:
                  "Zero active users claimed. Production catalog records are not active users.",
              },
              {
                icon: BadgeCheck,
                label: "Testimonials claimed",
                value: "None",
                detail: "No customer testimonials or invented quotes claimed.",
              },
              {
                icon: Clock,
                label: "Pricing basis",
                value: "Pilot / model",
                detail: "Any cost figure is pilot/model pricing, not a live customer price.",
              },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-2xl border border-ink/10 bg-white p-5 shadow-sm"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-goldLight text-accent-dark">
                  <item.icon className="h-5 w-5" />
                </span>
                <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.14em] text-textMuted">
                  {item.label}
                </p>
                <p className="mt-1 font-display text-2xl font-extrabold tracking-tight text-textPrimary">
                  {item.value}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-textSecondary">{item.detail}</p>
              </div>
            ))}
          </div>

          <div className="mt-5 flex items-start gap-3 rounded-2xl border border-ink/10 bg-surfaceWarm p-5 text-sm leading-relaxed text-textSecondary">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent-dark" />
            <p>
              Any <strong className="text-textPrimary">{MODEL_PRICING_RANGE}</strong> figure is a
              modeled estimate of AI cost per plan —{" "}
              <strong className="text-textPrimary">not revenue</strong> and not a live customer
              price. Production catalog counts (32,292 active venues, 9,257 active production
              partners, 212 cities, 238 active locations) are listing records, not revenue or
              active-user metrics.
            </p>
          </div>
        </div>
      </section>

      {/* Built vs Planned */}
      <section
        id="built-vs-planned"
        aria-labelledby="built-heading"
        className="scroll-mt-24 border-b border-ink/10 bg-surface py-16 lg:py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent-dark">
              Built vs Planned · #built-vs-planned
            </p>
            <h2
              id="built-heading"
              className="mt-2 font-display text-3xl font-extrabold tracking-[-0.035em] text-textPrimary sm:text-4xl"
            >
              What is live today — and what we are still fixing
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-textSecondary sm:text-base">
              Publicly listing the gaps keeps the competition entry honest. Here is the plain split
              between production reality and planned work.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="rounded-[1.6rem] border border-ink/10 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-emeraldLight text-emerald-700">
                  <CheckCircle2 className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-emerald-700">
                    Built &amp; live today
                  </p>
                  <h3 className="font-display text-xl font-bold tracking-tight text-textPrimary">
                    Production &amp; working surfaces
                  </h3>
                </div>
              </div>
              <ul className="mt-5 space-y-4">
                {BUILT_ITEMS.map((item) => (
                  <li key={item.title} className="flex gap-3">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <div>
                      <p className="text-sm font-bold text-textPrimary">{item.title}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-textSecondary">
                        {item.body}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-[1.6rem] border border-amber-300 bg-amber-50/55 p-6 shadow-sm">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-900">
                  <Clock className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-amber-900">
                    Known Limitations &amp; Planned
                  </p>
                  <h3 className="font-display text-xl font-bold tracking-tight text-textPrimary">
                    What is not finished yet
                  </h3>
                </div>
              </div>
              <ul className="mt-5 space-y-4">
                {LIMITATIONS.map((item) => (
                  <li key={item.title} className="flex gap-3">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-600" />
                    <div>
                      <p className="text-sm font-bold text-textPrimary">{item.title}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-textSecondary">
                        {item.body}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs leading-relaxed text-amber-950">
              <p className="flex items-center gap-1.5 font-bold uppercase tracking-[0.1em]">
                <LockKeyhole className="h-3.5 w-3.5" /> Test mode in this demo
              </p>
              <p className="mt-1.5">
                The 25/50/25 milestone curve on this page runs in{" "}
                <strong>test mode</strong> only. No real money moves. Production supports four
                payment models — 30-50-20 (default), 80-20, 50-50 and 100%.
              </p>
            </div>
            <div className="rounded-2xl border border-ink/10 bg-white p-4 text-xs leading-relaxed text-textSecondary">
              <p className="font-bold uppercase tracking-[0.1em] text-textPrimary">
                Safety &amp; listing notes
              </p>
              <p className="mt-1.5">
                <strong className="text-textPrimary">{SAFETY_DISCLAIMER}</strong>{" "}
                {LISTING_DISCLAIMER}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section
        id="faq"
        aria-labelledby="faq-heading"
        className="scroll-mt-24 bg-background py-16 lg:py-24"
      >
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-14 lg:px-8">
          <div className="lg:col-span-4">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent-dark">
              Competition FAQ · #faq
            </p>
            <h2
              id="faq-heading"
              className="mt-2 font-display text-3xl font-extrabold tracking-[-0.035em] text-textPrimary sm:text-4xl"
            >
              Straight answers for judges and customers
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-textSecondary">
              Short answers on the sandbox badge, production catalog, test-mode milestone flow, listing and
              safety disclaimers, traction and known limits.
            </p>

            <div className="mt-6 rounded-2xl border border-ink/10 bg-white p-5 shadow-sm">
              <p className="font-display text-base font-bold text-textPrimary">
                Still want the live product?
              </p>
              <p className="mt-1 text-xs leading-relaxed text-textSecondary">
                These buttons open the real Eventalogy product in a new tab, not the sample
                sandbox.
              </p>
              <div className="mt-4 flex flex-col gap-2">
                <a
                  href={LIVE_STUDIO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-between gap-2 rounded-xl border border-ink/10 bg-background px-3.5 py-2.5 text-xs font-bold text-textPrimary transition hover:border-accent"
                >
                  <span>
                    Open live 3D Studio
                    <span className="block text-[10px] font-semibold uppercase tracking-[0.1em] text-accent-dark">
                      Live product demo
                    </span>
                  </span>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-accent-dark" />
                </a>
                <a
                  href={LIVE_APP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-between gap-2 rounded-xl border border-ink/10 bg-background px-3.5 py-2.5 text-xs font-bold text-textPrimary transition hover:border-accent"
                >
                  <span>
                    Open live planning app
                    <span className="block text-[10px] font-semibold uppercase tracking-[0.1em] text-accent-dark">
                      Live product demo
                    </span>
                  </span>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-accent-dark" />
                </a>
              </div>
            </div>
          </div>

          <div className="lg:col-span-8">
            <CompetitionFaq liveStudioUrl={LIVE_STUDIO_URL} liveAppUrl={LIVE_APP_URL} />
          </div>
        </div>
      </section>
    </div>
  );
}
