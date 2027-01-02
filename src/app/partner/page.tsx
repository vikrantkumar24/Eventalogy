import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Zap } from "lucide-react";
import PartnerInteractiveShell from "@/components/partner/PartnerInteractiveShell";
import { VenueFaq, VendorFaq } from "@/components/partner/PartnerFaq";

const PARTNER_APP_URL = "https://app.eventalogy.com";

export const metadata: Metadata = {
  title: "Partner with Eventalogy | Grow Your Venue or Event Business",
  description:
    "Eventalogy partners get zero listing fee, zero signup fee and keep 100% of their accepted quote. Onboard in the Partner app with manual admin document verification (DigiLocker coming soon) and CSV/XLSX inventory upload.",
  keywords: [
    "Eventalogy partner",
    "event vendor onboarding",
    "venue listing India",
    "wedding venue partner",
    "event planner vendor network",
    "partner document verification",
  ],
  alternates: { canonical: "/partner" },
  openGraph: {
    title: "Partner with Eventalogy | Venues & Event Vendors",
    description:
      "Get verified, receive AI-scoped work orders and keep 100% of your accepted quote. No listing fee, no signup fee, no vendor commission. Register in the Eventalogy Partner app.",
    url: "https://eventalogy.com/partner",
    siteName: "Eventalogy",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Partner with Eventalogy | Venues & Event Vendors",
    description:
      "Zero listing fee, zero signup fee, 100% of accepted quote to vendors. Onboard in the Eventalogy Partner app.",
  },
};

export default function PartnerPage() {
  return (
    <div className="bg-background font-outfit text-textPrimary antialiased">
      <PartnerInteractiveShell />

      {/* ── Light FAQs ──────────────────────────────────────────────────────── */}
      <section className="border-b border-ink/10 bg-background py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 max-w-2xl">
            <p className="font-outfit text-xs font-bold uppercase tracking-[0.2em] text-accent-dark">
              FAQs
            </p>
            <h2 className="mt-2 font-display text-3xl font-extrabold tracking-[-0.035em] text-textPrimary sm:text-4xl">
              Straight answers for vendors &amp; venues
            </h2>
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <VendorFaq />
            <VenueFaq />
          </div>
        </div>
      </section>

      {/* ── Closing CTA ─────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-ink py-16 text-white sm:py-20">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle 420px at 50% 0%, rgba(212,175,55,0.20) 0%, transparent 70%)",
          }}
        />
        <div className="relative mx-auto max-w-3xl px-4 text-center sm:px-6">
          <p className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-3.5 py-1.5 font-outfit text-[10px] font-bold uppercase tracking-[0.18em] text-[#F5D77A]">
            <Zap className="h-3.5 w-3.5" /> Start in the Partner app
          </p>
          <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Ready to get verified and receive work orders?
          </h2>
          <p className="mx-auto mt-3 max-w-xl font-outfit text-sm leading-relaxed text-white/70">
            Create your account, upload your business documents for manual admin verification
            (DigiLocker is coming soon), add your inventory and submit for review at
            app.eventalogy.com.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <a
              href={PARTNER_APP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="gradient-cta inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 font-outfit text-sm font-bold text-white shadow-glow transition"
            >
              <span>Open Partner app</span>
              <ArrowRight className="h-4 w-4" />
            </a>
            <Link
              href="/support"
              className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-6 py-3 font-outfit text-sm font-bold text-white transition hover:border-[#D4AF37]"
            >
              Contact support
            </Link>
          </div>
          <p className="mt-6 font-outfit text-xs text-white/55">
            Read the{" "}
            <Link
              href="/partner-terms"
              className="font-semibold text-[#F5D77A] underline underline-offset-4 hover:text-white"
            >
              Partner Terms
            </Link>{" "}
            and{" "}
            <Link
              href="/privacy"
              className="font-semibold text-[#F5D77A] underline underline-offset-4 hover:text-white"
            >
              Privacy Policy
            </Link>
            . Partnership enquiries:{" "}
            <a
              href="mailto:partners@eventalogy.com?subject=Partnership%20enquiry"
              className="font-semibold text-[#F5D77A] underline underline-offset-4 hover:text-white"
            >
              partners@eventalogy.com
            </a>
          </p>
        </div>
      </section>
    </div>
  );
}
