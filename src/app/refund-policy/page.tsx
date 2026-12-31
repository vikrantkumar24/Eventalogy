import type { Metadata } from "next";
import Link from "next/link";
import PageHero from "@/components/PageHero";
import { ArrowRight, Clock, MessageCircle, ShieldCheck } from "lucide-react";

export const metadata: Metadata = {
  title: "Refund & Cancellation Policy",
  description:
    "How cancellations, refund reviews, and bank settlement timelines work on Eventalogy bookings.",
  alternates: { canonical: "/refund-policy" },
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

export default function RefundPolicyPage() {
  return (
    <div className="bg-background text-textPrimary">
      <PageHero
        eyebrow="Cancellation & refunds"
        title="Refund Policy"
        subtitle="Clear expectations for booking cancellations, eligibility review, and refund settlement timelines."
      >
        <div className="flex flex-wrap gap-3">
          <Link
            href="/escrow"
            className="gradient-cta inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold text-white shadow-glow transition"
          >
            <span>Protected Payments</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <a
            href="https://wa.me/918000093812?text=Hi%20Eventalogy!%20I%20have%20a%20question%20about%20a%20refund."
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-white/80 px-6 py-3 text-sm font-bold text-textPrimary transition-colors hover:border-ink/35 hover:bg-white"
          >
            <MessageCircle className="h-4 w-4 text-emerald-600" />
            <span>Ask on WhatsApp</span>
          </a>
        </div>
      </PageHero>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <div className="grid grid-cols-1 gap-x-10 gap-y-12 md:grid-cols-3">
          {REFUND_STEPS.map((step) => (
            <div key={step.title} className="border-t border-ink/10 pt-6">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-goldLight text-accent-dark">
                <step.icon className="h-5 w-5" />
              </span>
              <h2 className="mt-5 font-display text-xl font-bold tracking-tight text-textPrimary">
                {step.title}
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-textSecondary">{step.body}</p>
            </div>
          ))}
        </div>

        <div className="mt-14 space-y-4 rounded-[1.6rem] border border-ink/10 bg-white p-6 text-sm leading-relaxed text-textSecondary sm:p-8">
          <h2 className="font-display text-xl font-bold text-textPrimary">
            Important notes on refund timelines
          </h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              Refund eligibility depends on the specific venue or vendor partner&apos;s written
              cancellation terms agreed at the time of booking.
            </li>
            <li>
              Payment gateway fees or non-refundable vendor commitments already incurred (such as
              custom fabrication or confirmed date holds) may be deducted where stated in the quote.
            </li>
            <li>
              Once approved, refunds are processed back to the original payment source; bank/UPI
              processing generally takes <strong>5–7 business days</strong>.
            </li>
            <li>
              For escalations, contact our{" "}
              <Link href="/privacy#grievance" className="font-semibold text-brand-goldDark hover:underline">
                Grievance Officer
              </Link>{" "}
              at <a href="mailto:privacy@eventalogy.com" className="font-semibold text-brand-goldDark hover:underline">privacy@eventalogy.com</a>.
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}
