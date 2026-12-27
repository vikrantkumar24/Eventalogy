import type { Metadata } from "next";
import SitemapPageShell from "@/components/SitemapPageShell";

export const metadata: Metadata = {
  title: "Reviews & Customer Stories",
  description:
    "Eventalogy publishes moderated reviews only from verified completed bookings. Learn how listing reviews are checked and share feedback on your event.",
  alternates: { canonical: "/testimonials" },
};

export default function TestimonialsPage() {
  return (
    <SitemapPageShell
      eyebrow="Reviews"
      title="Reviews and customer stories"
      subtitle="We only publish reviews from customers with a completed booking. New reviews will appear here as they are approved."
      cards={[
        {
          tag: "Real bookings only",
          title: "No invented quotes",
          body: "We will not publish a story, customer name or budget we cannot verify with the customer.",
        },
        {
          tag: "Share feedback",
          title: "Completed an event with us?",
          body: "Message us on WhatsApp with your booking reference and tell us how it went.",
          href: "/support",
          cta: "Contact us",
        },
        {
          tag: "Reviews on listings",
          title: "How reviews are shown",
          body: "Reviews left for a venue or vendor are checked before they appear on the listing, so ratings reflect real bookings.",
        },
      ]}
      note="Reviews are moderated before they appear on a listing. We never edit a customer's rating."
    />
  );
}
