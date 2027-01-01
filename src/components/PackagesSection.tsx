"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react";

export interface PublicPackageItem {
  id: string;
  name: string;
  description: string;
  price: number | null;
  discount: number;
  servicesCount: number;
}

type BundleCategory = "All" | "Family" | "Weddings" | "Corporate" | "Campus & Shows";

interface BundleTemplate {
  id: string;
  category: Exclude<BundleCategory, "All">;
  name: string;
  guests: string;
  summary: string;
  includes: string[];
}

const BUNDLE_TEMPLATES: BundleTemplate[] = [
  {
    id: "family-celebration",
    category: "Family",
    name: "Family Celebration Package",
    guests: "30–120 guests",
    summary:
      "Built for birthdays, anniversaries, housewarmings, and naming ceremonies — swap any element or partner to match your city.",
    includes: ["Venue or lawn partner", "Theme decor & floral setup", "Catering & desserts", "Photography & PA sound"],
  },
  {
    id: "intimate-gathering",
    category: "Family",
    name: "Intimate Gathering & Puja",
    guests: "20–60 guests",
    summary:
      "Simple end-to-end bundle for roka, milestone dinners, and close-family celebrations at home, rooftops, or boutique halls.",
    includes: ["Compact venue / home setup", "Ambient lighting & backdrop", "Curated meal service", "Event-day helper"],
  },
  {
    id: "classic-wedding",
    category: "Weddings",
    name: "Classic Wedding Package",
    guests: "200–500 guests",
    summary:
      "Full wedding framework bundling venue, mandap/stage, hospitality, and coordination — priced cleanly against partner quotes.",
    includes: ["Banquet or marriage lawn", "Mandap, stage & entrance decor", "Catering, bar & hospitality", "Photography, DJ & coordinator"],
  },
  {
    id: "sangeet-cocktail",
    category: "Weddings",
    name: "Sangeet, Mehendi & Cocktail",
    guests: "100–350 guests",
    summary:
      "Pre-wedding celebration template ready for custom artists, theme lighting, mehendi stations, and guest-flow planning.",
    includes: ["Venue & lounge seating", "Stage, truss lighting & DJ", "Mehendi / anchor / artists", "Beverages & snacks"],
  },
  {
    id: "corporate-summit",
    category: "Corporate",
    name: "Corporate Offsite & Summit",
    guests: "80–300 delegates",
    summary:
      "Structured conference package covering hall sourcing, AV/LED stage, registration desk, and clear GST-ready partner quotes.",
    includes: ["Convention hall & stay", "LED screen, mics & AV crew", "Branding & signage", "Delegate F&B & Wi-Fi"],
  },
  {
    id: "product-launch",
    category: "Corporate",
    name: "Product Launch & Award Gala",
    guests: "150–400 guests",
    summary:
      "Show-ready bundle for launches, dealer meets, and award nights with rehearsed stage cues and backup power.",
    includes: ["Stage fabrication & backdrop", "Pro lighting & sound cueing", "Red carpet & registration", "Live stream & photo crew"],
  },
  {
    id: "campus-fest",
    category: "Campus & Shows",
    name: "College Fest & Cultural Night",
    guests: "500–3,000+ guests",
    summary:
      "High-capacity setup designed around campus schedules, sound limits, entry barricades, and silent DG power backup.",
    includes: ["Open ground / auditorium", "Line-array audio & trussing", "Silent DG power backup", "Barricading & entry gates"],
  },
  {
    id: "live-concert",
    category: "Campus & Shows",
    name: "Live Concert & Public Show",
    guests: "1,000+ attendees",
    summary:
      "Production-first template for ticketed shows and festivals — customize rigging, artist riders, security, and layout checks.",
    includes: ["Arena / ground staging", "Rigging, audio & FOH desk", "Green room & artist ops", "Safety & exit checklist"],
  },
];

const CATEGORIES: BundleCategory[] = ["All", "Family", "Weddings", "Corporate", "Campus & Shows"];

const CATEGORY_TO_EVENT_TYPE: Record<Exclude<BundleCategory, "All">, string> = {
  Family: "Birthday",
  Weddings: "Wedding",
  Corporate: "Corporate",
  "Campus & Shows": "Concert / Show",
};

const TEMPLATE_DEFAULT_GUESTS: Record<string, string> = {
  "family-celebration": "80",
  "intimate-gathering": "40",
  "classic-wedding": "350",
  "sangeet-cocktail": "200",
  "corporate-summit": "180",
  "product-launch": "250",
  "campus-fest": "1500",
  "live-concert": "2000",
};

interface PackagesSectionProps {
  packages: PublicPackageItem[];
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
}

export default function PackagesSection({
  packages,
  loading = false,
  error = false,
  onRetry,
}: PackagesSectionProps) {
  const [selectedCat, setSelectedCat] = useState<BundleCategory>("All");

  const visibleTemplates =
    selectedCat === "All"
      ? BUNDLE_TEMPLATES
      : BUNDLE_TEMPLATES.filter((t) => t.category === selectedCat);

  return (
    <div className="bg-background">
      {/* 1. Customizable Starter Package Templates (no invented prices) */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div className="max-w-2xl space-y-2">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-accent-dark">
              <Sparkles className="h-3.5 w-3.5" />
              Customizable Templates
            </p>
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-textPrimary sm:text-4xl">
              Packages by event category
            </h2>
            <p className="text-sm leading-relaxed text-textSecondary">
              Pick a starting bundle — Family, Weddings, Corporate, or Campus &amp; Shows — then
              customize partners, add or remove items, and receive real quotes in your city.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCat(cat)}
                className={`rounded-full px-4 py-2 text-xs font-bold transition ${
                  selectedCat === cat
                    ? "bg-ink text-white shadow-sm"
                    : "border border-ink/15 bg-white text-textSecondary hover:border-accent hover:text-textPrimary"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          {visibleTemplates.map((tpl) => (
            <div
              key={tpl.id}
              className="flex flex-col justify-between rounded-[1.5rem] border border-ink/10 bg-white p-5 shadow-soft transition hover:border-accent"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-brand-goldLight px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent-dark">
                    {tpl.category}
                  </span>
                  <span className="text-[11px] font-semibold text-textMuted">{tpl.guests}</span>
                </div>
                <h3 className="mt-3 font-display text-lg font-bold leading-snug text-textPrimary">
                  {tpl.name}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-textSecondary">{tpl.summary}</p>
                <ul className="mt-4 space-y-1.5 border-t border-borderLight pt-3.5 text-xs text-textPrimary">
                  {tpl.includes.map((inc) => (
                    <li key={inc} className="flex items-start gap-1.5">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span>{inc}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-5 space-y-2 border-t border-borderLight pt-4">
                <p className="text-[11px] font-semibold text-textMuted">
                  Starting template · Custom quote
                </p>
                <Link
                  href={`/?type=${encodeURIComponent(CATEGORY_TO_EVENT_TYPE[tpl.category])}&pkg=${encodeURIComponent(tpl.name)}&guests=${encodeURIComponent(TEMPLATE_DEFAULT_GUESTS[tpl.id] || "")}#quick-brief`}
                  className="gradient-cta inline-flex w-full items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-bold text-white transition"
                >
                  <span>Customize &amp; plan</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>

        <p className="mt-6 rounded-2xl border border-borderLight bg-white px-4 py-3 text-xs leading-relaxed text-textSecondary">
          Templates show typical elements you can add, remove, or swap — no invented fixed prices
          are shown. Exact pricing comes from written quotes by listed partners in your city, with
          all 4 flexible payment plans.
        </p>
      </section>

      {/* 2. Live Partner-Published Packages */}
      <section id="live-packages" className="scroll-mt-20 border-t border-ink/10 bg-surface px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <div className="mx-auto max-w-6xl">
          <div className="mb-8 space-y-1">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent-dark">
              Live Catalog
            </p>
            <h2 className="font-display text-2xl font-bold tracking-tight text-textPrimary sm:text-3xl">
              Partner-published packages
            </h2>
            <p className="text-sm text-textSecondary">
              Individual service packages published directly by Eventalogy partners.
            </p>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="animate-pulse rounded-2xl border border-borderLight bg-background p-6"
                >
                  <div className="h-5 w-1/2 rounded bg-surfaceElevated" />
                  <div className="mt-4 h-16 rounded bg-surfaceElevated" />
                  <div className="mt-6 h-4 w-1/3 rounded bg-surfaceElevated" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-dashed border-borderLight bg-background p-10 text-center">
              <p className="text-base font-semibold text-textPrimary">
                Couldn&apos;t load partner packages right now
              </p>
              <p className="mt-1 text-sm text-textSecondary">
                Check your connection and try again.
              </p>
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="mt-4 rounded-xl bg-textPrimary px-5 py-2.5 text-sm font-semibold text-white"
                >
                  Try again
                </button>
              )}
            </div>
          ) : packages.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-borderLight bg-background p-10 text-center">
              <p className="text-base font-semibold text-textPrimary">No partner packages listed yet</p>
              <p className="mt-1 text-sm text-textSecondary">
                Packages appear here once partners publish them. Start with any customizable
                template above.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {packages.map((pkg) => (
                <article
                  key={pkg.id}
                  className="group flex flex-col rounded-[1.6rem] border border-ink/10 bg-white p-6 shadow-sm transition-colors hover:border-accent"
                >
                  <Link href={`/packages/${pkg.id}`} className="flex flex-1 flex-col">
                    <p className="text-xs font-semibold text-brand-goldDark">
                      {pkg.servicesCount > 0
                        ? `${pkg.servicesCount} ${pkg.servicesCount === 1 ? "service" : "services"} included`
                        : "Partner package"}
                    </p>
                    <h3 className="mt-2 text-xl font-bold text-textPrimary">{pkg.name}</h3>
                    <p className="mt-2 flex-1 text-sm leading-relaxed text-textSecondary">
                      {pkg.description || "Details are listed on the package page."}
                    </p>
                  </Link>
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-borderLight pt-4">
                    <span className="text-sm font-bold text-textPrimary">
                      {pkg.price ? `From ₹${pkg.price.toLocaleString("en-IN")}` : "Price on request"}
                    </span>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Link
                        href={`/packages/${pkg.id}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-brand-goldDark hover:underline"
                      >
                        <span>View package</span>
                        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                      </Link>
                      <Link
                        href={`/checkout?packageId=${encodeURIComponent(pkg.id)}`}
                        className="inline-flex items-center gap-1 rounded-full bg-ink px-3.5 py-2 text-xs font-bold text-white transition hover:bg-ink-soft"
                      >
                        <span>Checkout</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
