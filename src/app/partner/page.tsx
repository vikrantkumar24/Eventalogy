import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2, FileCheck2, ShieldCheck } from "lucide-react";
import PageHero from "@/components/PageHero";
import PartnerApplicationForm from "@/components/PartnerApplicationForm";

export const metadata: Metadata = {
  title: "Join as a Partner | List Your Venue or Service",
  description:
    "Partner with Eventalogy to list your venue, audio, lighting, staging, decor, or catering service and receive structured event briefs and quote requests.",
  alternates: { canonical: "/partner" },
};

export default function PartnerPage() {
  return (
    <div className="bg-background text-textPrimary">
      <PageHero
        eyebrow="Partner with us"
        title="List your venue or event service on Eventalogy"
        subtitle="Receive structured event briefs from real hosts in your city and share written quotes with clear payment milestones."
      >
        <div className="flex flex-wrap gap-3">
          <a
            href="#apply"
            className="gradient-cta inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold text-white shadow-glow transition"
          >
            <span>Fill listing form</span>
            <ArrowRight className="h-4 w-4" />
          </a>
          <Link
            href="/browse"
            className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-white/85 px-6 py-3 text-sm font-bold text-textPrimary transition-colors hover:border-ink/35 hover:bg-white"
          >
            <span>Browse live partners</span>
          </Link>
        </div>
      </PageHero>

      <section id="apply" className="scroll-mt-20 mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <PartnerApplicationForm />
          </div>

          <div className="space-y-4 lg:col-span-5">
            {[
              {
                icon: FileCheck2,
                title: "Structured briefs, not vague calls",
                body: "Every request includes event type, city, target month, guest count, and budget range before you spend time quoting.",
              },
              {
                icon: ShieldCheck,
                title: "Transparent payment milestones",
                body: "Hosts choose from 80-20, 30-50-20, 50-50, or 100% at once. Settlements are tracked clearly against each booking.",
              },
              {
                icon: CheckCircle2,
                title: "Honest listing details",
                body: "We publish only the photos, capacity, and starting pricing you confirm — never invented tariffs or fake reviews.",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-ink/10 bg-white p-5 shadow-soft"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-goldLight text-accent-dark">
                  <item.icon className="h-4 w-4" />
                </span>
                <h3 className="mt-3 font-display text-base font-bold text-textPrimary">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-textSecondary">{item.body}</p>
              </div>
            ))}

            <div className="rounded-2xl border border-borderLight bg-surface p-5 text-xs leading-relaxed text-textSecondary">
              <p className="font-bold text-textPrimary">Already listed or have questions?</p>
              <p className="mt-1">
                Email{" "}
                <a
                  href="mailto:contact@eventalogy.com?subject=Partnership%20enquiry"
                  className="font-semibold text-brand-goldDark hover:underline"
                >
                  contact@eventalogy.com
                </a>{" "}
                or visit{" "}
                <Link href="/support" className="font-semibold text-brand-goldDark hover:underline">
                  Support
                </Link>
                . Existing partners can also access workspace tools on the{" "}
                <Link href="/app" className="font-semibold text-brand-goldDark hover:underline">
                  App &amp; Downloads page
                </Link>
                .
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
