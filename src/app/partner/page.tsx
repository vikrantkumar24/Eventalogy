import type { Metadata } from "next";
import SitemapPageShell from "@/components/SitemapPageShell";

export const metadata: Metadata = {
  title: "List Your Venue or Service",
  description:
    "Partner with Eventalogy to list your venue, audio, lighting, staging or catering service and receive structured event briefs and quote requests.",
  alternates: { canonical: "/partner" },
};

export default function PartnerPage() {
  return (
    <SitemapPageShell
      eyebrow="Partner with us"
      title="List your venue or production service on Eventalogy"
      subtitle="Receive structured quote requests from customers and keep your listing details accurate and up to date."
      ctaLabel="Apply as a partner"
      ctaHref="/app"
      cards={[
        {
          tag: "Venues",
          title: "Palaces, resorts, lawns & convention halls",
          body: "Add your capacity, location, amenities and pricing so customers can compare your space with others.",
        },
        {
          tag: "Production partners",
          title: "Audio, lighting, video, power, staging & catering",
          body: "Get quote requests that include the event brief, and reply with an itemised quote.",
        },
        {
          tag: "Listing details",
          title: "What we ask for",
          body: "Share basic business details so your listing can be added to the catalog. We may contact you if details need clarification before it goes live.",
          href: "/contact",
          cta: "Ask a question",
        },
        {
          tag: "Venues, vendors & sponsors",
          title: "partners@eventalogy.com",
          body: "For venue and vendor onboarding, listing questions, partnerships and event sponsorships.",
          href: "mailto:partners@eventalogy.com",
          cta: "Email the partner team",
        },
      ]}
      note="Reach us at partners@eventalogy.com for venue and vendor listings, partnerships and sponsorships. Listings show the details shared by the venue or partner — no placeholder capacity or pricing. Confirm current availability, pricing and documents directly before paying."
    />
  );
}
