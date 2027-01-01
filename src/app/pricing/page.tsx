import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  CreditCard,
  FileCheck2,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import PageHero from "@/components/PageHero";
import PricingClientView from "@/components/PricingClientView";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://eventalogy.com").replace(/\/+$/, "");

export const metadata: Metadata = {
  title: "Pricing, Event Cost Guide & Protected Payments",
  description:
    "Explore event packages on Eventalogy, understand how budgets split across venue, production and catering, and choose from 4 flexible Razorpay payment plans.",
  alternates: { canonical: "/pricing" },
  openGraph: {
    title: "Pricing, Cost Guide & Protected Payments — Eventalogy",
    description:
      "Packages, transparent line-by-line budget breakdown, and 4 flexible payment schedules in one place.",
    url: `${SITE_URL}/pricing`,
  },
};

const COST_BREAKDOWN = [
  {
    tag: "Usually the largest line",
    title: "Venue",
    body: "Rental or minimum spend for the space, based on the dates and guest count you need.",
  },
  {
    tag: "Vendor quotes",
    title: "Production & decor",
    body: "Audio, lighting, stage, rigging, power and styling, quoted by vendors against your brief.",
  },
  {
    tag: "Per guest",
    title: "Catering & hospitality",
    body: "Food and service estimates per guest, plus any venue service charges that apply.",
  },
];

const PAYMENT_MODELS = [
  {
    id: "80-20",
    label: "80-20",
    tag: "Fast lock",
    summary:
      "Pay 80% upfront to lock venue & inventory immediately, and 20% after event-day completion sign-off.",
    steps: [
      { pct: "80%", label: "At booking" },
      { pct: "20%", label: "Completion" },
    ],
  },
  {
    id: "30-50-20",
    label: "30-50-20",
    tag: "3 milestones",
    summary:
      "Balanced split for larger productions — 30% to lock booking, 50% before production load-in, and 20% after completion.",
    steps: [
      { pct: "30%", label: "At booking" },
      { pct: "50%", label: "Production" },
      { pct: "20%", label: "Completion" },
    ],
  },
  {
    id: "50-50",
    label: "50-50",
    tag: "Equal split",
    summary:
      "Simple two-part schedule — 50% deposit to confirm your booking and 50% remaining upon completion sign-off.",
    steps: [
      { pct: "50%", label: "At booking" },
      { pct: "50%", label: "Completion" },
    ],
  },
  {
    id: "100",
    label: "100% at once",
    tag: "Single checkout",
    summary:
      "Clear the full agreed booking amount in one verified Razorpay transaction with zero follow-up dues.",
    steps: [{ pct: "100%", label: "Single payment" }],
  },
];

const PAYMENT_STEPS = [
  {
    icon: FileCheck2,
    title: "1. Accept a quote",
    body: "When you accept a vendor quote, Eventalogy records the agreed amount and creates a payment milestone for that booking.",
  },
  {
    icon: CreditCard,
    title: "2. Pay securely",
    body: "You pay through Razorpay checkout. Your booking is marked paid only after the payment is verified on our server.",
  },
  {
    icon: ShieldCheck,
    title: "3. Release after approval",
    body: "The vendor shares completion details, and the event team reviews them before approving settlement. Each approval and payment is recorded on the booking.",
  },
];

const PRICING_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage",
      "@id": `${SITE_URL}/pricing#page`,
      url: `${SITE_URL}/pricing`,
      name: "Pricing, Event Cost Guide & Protected Payments — Eventalogy",
      isPartOf: { "@id": `${SITE_URL}/#website` },
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "Pricing & Payments", item: `${SITE_URL}/pricing` },
      ],
    },
  ],
};

export default function PricingPage() {
  return (
    <div className="bg-background text-textPrimary">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(PRICING_JSON_LD).replace(/</g, "\\u003c"),
        }}
      />

      <PageHero
        eyebrow="Pricing, budgets & payments"
        title="Packages, costs & how payments work"
        subtitle="Everything about what an event costs and how you pay safely — compare partner packages, see how budgets break down, and choose from 4 flexible payment schedules."
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="#live-packages"
            className="rounded-full border border-ink/15 bg-white/85 px-4 py-2 text-xs font-bold text-textPrimary transition-colors hover:border-accent hover:bg-white"
          >
            Packages
          </a>
          <a
            href="#cost-guide"
            className="rounded-full border border-ink/15 bg-white/85 px-4 py-2 text-xs font-bold text-textPrimary transition-colors hover:border-accent hover:bg-white"
          >
            Cost guide
          </a>
          <a
            href="#payments"
            className="rounded-full border border-ink/15 bg-white/85 px-4 py-2 text-xs font-bold text-textPrimary transition-colors hover:border-accent hover:bg-white"
          >
            Protected Payments
          </a>
          <Link
            href="/checkout"
            className="rounded-full border border-ink/15 bg-white/85 px-4 py-2 text-xs font-bold text-textPrimary transition-colors hover:border-accent hover:bg-white"
          >
            Checkout &amp; planning fee
          </Link>
          <Link
            href="/#quick-brief"
            className="gradient-cta inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-bold text-white shadow-glow transition"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Plan your event</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </PageHero>

      {/* Packages */}
      <PricingClientView />

      {/* Cost Guide */}
      <section
        id="cost-guide"
        className="scroll-mt-24 border-t border-ink/10 bg-surface py-16 lg:py-24"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-accent-dark">
            <Wallet className="h-3.5 w-3.5" />
            <span>Cost guide</span>
          </div>
          <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-textPrimary sm:text-3xl">
            How event budgets are built
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-textSecondary">
            An estimate is only useful if you can see what is inside it. In Eventalogy, costs are
            grouped so you can compare options and adjust before booking.
          </p>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {COST_BREAKDOWN.map((item) => (
              <div key={item.title} className="rounded-2xl border border-ink/10 bg-background p-6">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-accent-dark">
                  {item.tag}
                </p>
                <h3 className="mt-2 font-display text-lg font-bold text-textPrimary">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-textSecondary">{item.body}</p>
              </div>
            ))}
          </div>

          <p className="mt-6 text-xs leading-relaxed text-textSecondary">
            These are helpful estimates built from partner quotes, not a fixed price list. Start
            your quick brief to see line-by-line costs for your city.
          </p>
        </div>
      </section>

      {/* Protected Payments (#payments) */}
      <section
        id="payments"
        className="scroll-mt-24 border-t border-ink/10 bg-background py-16 lg:py-24"
      >
        <div className="mx-auto max-w-6xl space-y-14 px-4 sm:px-6 lg:px-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent-dark">
              Protected Payments &amp; milestones
            </p>
            <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-textPrimary sm:text-3xl">
              4 payment models at checkout
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-textSecondary">
              Every booking has a clear payment record. Pick whichever payment plan fits your event
              at checkout — every step is verified on our server and saved on your booking.
            </p>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-textSecondary">
              A flat one-time Eventalogy planning fee is shown as a separate line at checkout based
              on your event value. Vendors receive 100% of their accepted quote.
            </p>
            <Link
              href="/checkout"
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-xs font-bold text-white transition hover:bg-ink-soft"
            >
              <span>Review a package at checkout</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>

            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {PAYMENT_MODELS.map((model) => (
                <div
                  key={model.id}
                  className="flex flex-col justify-between rounded-[1.4rem] border border-ink/10 bg-white p-5 shadow-soft"
                >
                  <div>
                    <span className="inline-block rounded-full bg-brand-goldLight px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent-dark">
                      {model.tag}
                    </span>
                    <h3 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-textPrimary">
                      {model.label}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-textSecondary">
                      {model.summary}
                    </p>
                  </div>
                  <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-ink/10 pt-4">
                    {model.steps.map((s, idx) => (
                      <div key={s.label} className="flex items-center gap-1.5">
                        <span className="rounded-lg bg-background px-2 py-1 text-[11px] font-bold text-textPrimary">
                          {s.pct} <span className="font-medium text-textMuted">{s.label}</span>
                        </span>
                        {idx < model.steps.length - 1 && (
                          <ArrowRight className="h-3 w-3 shrink-0 text-accent" />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-x-10 gap-y-12 md:grid-cols-3">
            {PAYMENT_STEPS.map((step) => (
              <div key={step.title} className="border-t border-ink/10 pt-6">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-goldLight text-accent-dark">
                  <step.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-5 font-display text-xl font-bold tracking-tight text-textPrimary">
                  {step.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-textSecondary">{step.body}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-10 border-t border-ink/10 pt-12 md:grid-cols-2 lg:gap-16">
            <div className="space-y-3">
              <h3 className="font-display text-xl font-bold tracking-tight text-textPrimary">
                What happens when a booking is cancelled?
              </h3>
              <p className="text-sm leading-relaxed text-textSecondary">
                You can request a cancellation from your booking. The request is reviewed against
                the vendor&apos;s policy and payments already recorded. If a refund or adjustment is
                due, it is logged on the booking with the reason and status.
              </p>
              <p className="text-sm leading-relaxed text-textSecondary">
                Once approved, credit back to the original UPI, card, or bank account typically
                takes <strong>5–7 business days</strong>. See our{" "}
                <Link
                  href="/terms#refund-policy"
                  className="font-semibold text-brand-goldDark hover:underline"
                >
                  refund policy
                </Link>{" "}
                for full details.
              </p>
            </div>
            <div className="space-y-3">
              <h3 className="font-display text-xl font-bold tracking-tight text-textPrimary">
                How vendor settlements are tracked
              </h3>
              <p className="text-sm leading-relaxed text-textSecondary">
                Vendor payouts are tracked against each completed booking, including platform fees
                and tax deductions where they apply. Approval records the settlement on the platform
                ledger; the actual bank transfer depends on the payout details a vendor has
                provided.
              </p>
              <p className="text-sm leading-relaxed text-textSecondary">
                If something looks wrong on a booking, share the booking reference and contact us
                before paying again.
              </p>
            </div>
          </div>

          <div className="rounded-[1.6rem] border border-ink/10 bg-surface p-6 text-sm leading-relaxed text-textSecondary sm:p-8">
            <h3 className="font-display text-lg font-bold text-textPrimary">A plain note on safety</h3>
            <ul className="mt-4 space-y-3">
              <li className="flex gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <span>
                  Eventalogy is not a bank. Online payments are collected through Razorpay, and
                  settlement records are kept on the platform to show what has been approved.
                </span>
              </li>
              <li className="flex gap-2.5">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <span>
                  A booking&apos;s payment status changes to paid only after payment verification.
                  Until then it stays as payment due.
                </span>
              </li>
              <li className="flex gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <span>
                  For questions about your booking or payments, message us on WhatsApp with your
                  booking reference. Read our{" "}
                  <Link href="/terms" className="font-semibold text-brand-goldDark hover:underline">
                    terms of service
                  </Link>{" "}
                  or{" "}
                  <Link
                    href="/privacy"
                    className="font-semibold text-brand-goldDark hover:underline"
                  >
                    privacy policy
                  </Link>
                  .
                </span>
              </li>
            </ul>
            <div className="mt-6 flex flex-wrap gap-3">
              <a
                href="https://wa.me/918000093812?text=Hi%20Eventalogy!%20I%20have%20a%20question%20about%20payments."
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-white px-5 py-2.5 text-xs font-bold text-textPrimary transition-colors hover:border-ink/35"
              >
                <MessageCircle className="h-4 w-4 text-emerald-600" />
                <span>Ask on WhatsApp</span>
              </a>
              <Link
                href="/browse"
                className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-white px-5 py-2.5 text-xs font-bold text-textPrimary transition-colors hover:border-ink/35"
              >
                <span>Browse Partners</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
