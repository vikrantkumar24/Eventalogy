import type { Metadata } from "next";
import Link from "next/link";
import { Clock, MessageCircle, ShieldCheck } from "lucide-react";
import PageHero from "@/components/PageHero";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://eventalogy.com").replace(/\/+$/, "");

export const metadata: Metadata = {
  title: "Terms of Service & Refund Policy",
  description:
    "Read Eventalogy's Terms of Service, cancellation rules, refund review process, 5–7 business day bank settlement timeline, and Razorpay payment policies.",
  alternates: { canonical: "/terms" },
};

const REFUND_STEPS = [
  {
    icon: Clock,
    title: "1. Submit a cancellation request",
    body: "Request cancellation from your booking page or contact our team with your booking reference. Requests are reviewed against the partner's written policy and payments already recorded.",
  },
  {
    icon: ShieldCheck,
    title: "2. Review & partner confirmation",
    body: "We confirm the eligible refund or adjustment with the booked venue or vendor partner and log the decision, reason, and exact rupee amount on your booking record.",
  },
  {
    icon: MessageCircle,
    title: "3. Bank settlement timeline",
    body: "Once approved, online refunds are initiated back to your original payment method. Actual credit timing depends on your bank or UPI provider (typically 5–7 business days after approval).",
  },
];

const TERMS_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage",
      "@id": `${SITE_URL}/terms#page`,
      url: `${SITE_URL}/terms`,
      name: "Terms of Service & Refund Policy — Eventalogy",
      isPartOf: { "@id": `${SITE_URL}/#website` },
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "Terms & Refund Policy", item: `${SITE_URL}/terms` },
      ],
    },
  ],
};

export default function TermsOfServicePage() {
  return (
    <div className="bg-background text-textPrimary">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(TERMS_JSON_LD).replace(/</g, "\\u003c"),
        }}
      />

      <PageHero
        eyebrow="Legal"
        title="Terms of Service & Refund Policy"
        subtitle="Last updated: 31 December 2026 · Jurisdiction: Raipur, Chhattisgarh, India"
        backHref="/"
        backLabel="Back to home"
      >
        <div className="flex flex-wrap gap-2">
          <a
            href="#terms"
            className="rounded-full border border-ink/15 bg-white/85 px-4 py-2 text-xs font-bold text-textPrimary hover:border-accent"
          >
            Terms of Service
          </a>
          <a
            href="#refund-policy"
            className="rounded-full border border-ink/15 bg-white/85 px-4 py-2 text-xs font-bold text-textPrimary hover:border-accent"
          >
            Refund Policy
          </a>
        </div>
      </PageHero>

      <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <div id="terms" className="scroll-mt-24 space-y-9 text-sm leading-relaxed text-textSecondary">
          <section className="space-y-3">
            <h2 className="text-xl font-bold text-textPrimary">1. Using Eventalogy</h2>
            <p>
              By using the Eventalogy website, planning studio or mobile app, you agree to these
              terms. The platform connects event organizers (&ldquo;customers&rdquo;), venues and
              production partners (&ldquo;vendors&rdquo;). Venue and vendor services are provided by
              those businesses, not by Eventalogy.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-textPrimary">2. Planning output and safety checks</h2>
            <p>
              Floorplans, budgets, schedules and other planning files generated in the studio are
              planning aids. They are not a guarantee of compliance with building, fire or electrical
              rules. Customers and vendors must confirm layout, load-in, power, rigging and safety
              requirements with the venue and qualified professionals before the event.
            </p>
            <p>
              Floorplans that flag an issue, such as a narrow exit or an overlapping layout, should
              be reviewed and corrected before booking or production starts.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-textPrimary">3. Quotes and payments</h2>
            <p>
              Vendor quotes are set by the vendor. When you accept a quote, a payment milestone is
              recorded for that booking. Payments are collected through our payment partner
              (Razorpay) and a booking is marked paid only after verification.
            </p>
            <p>
              Vendor settlements are recorded on the platform after the event team reviews the
              completion details for a booking. Actual bank transfers depend on the payout details
              the vendor has provided and on bank processing times.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-textPrimary">4. Cancellations and disputes</h2>
            <p>
              Cancellation and refund requests are reviewed against the vendor&apos;s policy and the
              payments already recorded for the booking (see the{" "}
              <a href="#refund-policy" className="font-semibold text-brand-goldDark hover:underline">
                Refund Policy below
              </a>
              ). Disputes should first be raised with the other party through the booking. If they
              are not resolved, contact Eventalogy with the booking reference and supporting details
              so the event team can review the record.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-textPrimary">5. Accounts and acceptable use</h2>
            <p>
              Keep your login details private and give accurate information when creating an event
              brief or a vendor profile. Do not misuse the platform, upload unlawful content, or
              attempt to access accounts or records that are not yours.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-textPrimary">6. Governing law</h2>
            <p>
              These terms are governed by the laws of India. Disputes are subject to the exclusive
              jurisdiction of the courts of Raipur, Chhattisgarh, India.
            </p>
          </section>

          {/* Merged Refund & Cancellation Policy */}
          <section id="refund-policy" className="scroll-mt-24 space-y-6 border-t border-ink/10 pt-12">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-accent-dark">
                Cancellation &amp; refunds
              </p>
              <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-textPrimary">
                7. Refund &amp; Cancellation Policy
              </h2>
              <p className="mt-2 text-sm text-textSecondary">
                Clear expectations for booking cancellations, eligibility review, and bank settlement
                timelines.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              {REFUND_STEPS.map((step) => (
                <div key={step.title} className="rounded-2xl border border-ink/10 bg-surface p-5">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-goldLight text-accent-dark">
                    <step.icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 font-display text-base font-bold text-textPrimary">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-textSecondary">{step.body}</p>
                </div>
              ))}
            </div>

            <div className="space-y-3 rounded-2xl border border-ink/10 bg-white p-6">
              <h3 className="font-display text-base font-bold text-textPrimary">
                Important notes on refund timelines
              </h3>
              <ul className="list-disc space-y-2 pl-5 text-sm">
                <li>
                  Refund eligibility depends on the specific venue or vendor partner&apos;s written
                  cancellation terms agreed at the time of booking.
                </li>
                <li>
                  Payment gateway fees or non-refundable vendor commitments already incurred (such as
                  custom fabrication or confirmed date holds) may be deducted where stated in the
                  quote.
                </li>
                <li>
                  Once approved, refunds are processed back to the original payment source; bank/UPI
                  processing generally takes <strong>5–7 business days</strong>.
                </li>
                <li>
                  For escalations, contact our{" "}
                  <Link
                    href="/privacy#grievance"
                    className="font-semibold text-brand-goldDark hover:underline"
                  >
                    Grievance Officer
                  </Link>{" "}
                  at{" "}
                  <a
                    href="mailto:privacy@eventalogy.com"
                    className="font-semibold text-brand-goldDark hover:underline"
                  >
                    privacy@eventalogy.com
                  </a>
                  .
                </li>
              </ul>
            </div>
          </section>

          <section className="space-y-3 border-t border-ink/10 pt-8">
            <h2 className="text-xl font-bold text-textPrimary">8. Contact</h2>
            <p>
              Questions about these terms can be sent on WhatsApp at{" "}
              <a
                href="https://wa.me/918000093812"
                className="font-semibold text-brand-goldDark hover:underline"
              >
                +91 80000 93812
              </a>{" "}
              or by email to{" "}
              <a
                href="mailto:privacy@eventalogy.com"
                className="font-semibold text-brand-goldDark hover:underline"
              >
                privacy@eventalogy.com
              </a>
              . See also our{" "}
              <Link href="/privacy" className="font-semibold text-brand-goldDark hover:underline">
                privacy policy
              </Link>{" "}
              and{" "}
              <Link href="/pricing#payments" className="font-semibold text-brand-goldDark hover:underline">
                how payments work
              </Link>
              .
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
