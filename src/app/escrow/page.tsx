import type { Metadata } from "next";
import Link from "next/link";
import PageHero from "@/components/PageHero";

export const metadata: Metadata = {
  title: "Payments & Milestone Settlements",
  description:
    "Understand how Eventalogy records accepted vendor quotes, collects verified Razorpay payments, reviews completion details and tracks booking settlements.",
  alternates: { canonical: "/escrow" },
};
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  CreditCard,
  FileCheck2,
  MessageCircle,
  ShieldCheck,
} from "lucide-react";

const STEPS = [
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

export default function EscrowInfoPage() {
  return (
    <div className="bg-background text-textPrimary">
      <PageHero
        eyebrow="Payments & milestones"
        title="How payments work on Eventalogy"
        subtitle="Every booking has a clear payment record. Quotes, payments, completion checks and settlements stay linked to the same booking so both you and your vendor can see what has been paid and what is still pending."
      >
        <div className="flex flex-wrap gap-3">
          <Link
            href="/#quick-brief"
            className="gradient-cta inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold text-white shadow-glow transition"
          >
            <span>Plan your event</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <a
            href="https://wa.me/918000093812?text=Hi%20Eventalogy!%20I%20have%20a%20question%20about%20payments."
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
          {STEPS.map((step) => (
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
      </section>

      <section className="border-t border-ink/10 bg-surface py-16 lg:py-24">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-4 sm:px-6 md:grid-cols-2 lg:px-8 lg:gap-16">
          <div className="space-y-3">
            <h2 className="font-display text-2xl font-bold tracking-tight text-textPrimary">
              What happens when a booking is cancelled?
            </h2>
            <p className="text-sm leading-relaxed text-textSecondary">
              You can request a cancellation from your booking. The request is reviewed against the
              vendor&apos;s policy and the payments already recorded. If a refund or adjustment is
              due, it is logged on the booking with the reason and status.
            </p>
            <p className="text-sm leading-relaxed text-textSecondary">
              Refund timing depends on the payment method and your bank; the booking record shows
              the latest status once the review is complete.
            </p>
          </div>

          <div className="space-y-3">
            <h2 className="font-display text-2xl font-bold tracking-tight text-textPrimary">
              How vendor settlements are tracked
            </h2>
            <p className="text-sm leading-relaxed text-textSecondary">
              Vendor payouts are tracked against each completed booking, including platform fees and
              tax deductions where they apply. Approval records the settlement on the platform
              ledger; the actual bank transfer depends on the payout details a vendor has provided.
            </p>
            <p className="text-sm leading-relaxed text-textSecondary">
              If something looks wrong on a booking, share the booking reference in your account and
              contact us before paying again.
            </p>
          </div>
        </div>
      </section>

      <section className="border-t border-ink/10 bg-surface py-16 lg:py-24">
        <div className="mx-auto max-w-6xl space-y-5 px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-2xl font-bold tracking-tight text-textPrimary">
            A plain note on safety
          </h2>
          <div className="rounded-[1.6rem] border border-ink/10 bg-background p-6 text-sm leading-relaxed text-textSecondary sm:p-8">
            <ul className="space-y-3">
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
                  booking reference. Read the{" "}
                  <Link href="/terms" className="font-semibold text-brand-goldDark hover:underline">
                    terms of service
                  </Link>{" "}
                  or{" "}
                  <Link href="/privacy" className="font-semibold text-brand-goldDark hover:underline">
                    privacy policy
                  </Link>
                  .
                </span>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
