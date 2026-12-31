import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import PageHero from "@/components/PageHero";
import ServicesClientView from "@/components/ServicesClientView";

export const metadata: Metadata = {
  title: "Event Planning Services | Weddings, Birthdays, Corporate & Govt Functions",
  description:
    "Plan weddings, birthdays, anniversaries, family functions, corporate summits, college fests, concerts, and government programmes with Eventalogy partners across venues, makeup, mehendi, DJ, artists, tents, furniture, catering, decor, photography, security, transport, and power backup.",
  alternates: { canonical: "/services" },
};

export default function ServicesPage() {
  return (
    <div className="bg-background text-textPrimary">
      <PageHero
        eyebrow="What you can plan"
        title="Every event type. Every service under one roof."
        subtitle="From intimate birthdays and anniversaries to grand weddings, concerts, and government functions — book a single service or bundle venues, artists, tents, security, transport, and production together."
      >
        <div className="flex flex-wrap gap-3">
          <Link
            href="/#quick-brief"
            className="gradient-cta inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold text-white shadow-glow transition"
          >
            <Sparkles className="h-4 w-4" />
            <span>Plan your event</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <a
            href="#all-services"
            className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-white/85 px-6 py-3 text-sm font-bold text-textPrimary transition hover:border-accent hover:bg-white"
          >
            <span>Jump to all 18 services ↓</span>
          </a>
        </div>
      </PageHero>

      <ServicesClientView />
    </div>
  );
}
