import type { Metadata } from "next";
import SitemapPageShell from "@/components/SitemapPageShell";

export const metadata: Metadata = {
  title: "FAQs",
  description:
    "Answers to common questions about Eventalogy event planning, vendor quotes, payment verification, floorplan checks, partner listings and support.",
  alternates: { canonical: "/faqs" },
};

const FAQ_ITEMS = [
  {
    tag: "Planning",
    title: "How do I start an event plan?",
    body: "Open the planning studio and share the date, city, guest count, budget and services you need. You can review and change the plan as you go.",
    href: "/app",
    cta: "Open the planning studio",
  },
  {
    tag: "Quotes",
    title: "How do vendor quotes work?",
    body: "Partners send clear, line-by-line quotes. Compare them side by side and accept only the ones that fit — then pick your payment plan.",
    href: "/browse",
    cta: "Browse Partners",
  },
  {
    tag: "Payments",
    title: "When is a booking marked paid?",
    body: "Only after the payment is verified on our server. Until then the booking shows as payment due.",
    href: "/escrow",
    cta: "See how payments work",
  },
  {
    tag: "Listings",
    title: "How do I list my venue or business?",
    body: "Create a partner account and submit your business details for review. Approved listings appear in the public catalog.",
    href: "/partner",
    cta: "Partner with Eventalogy",
  },
  {
    tag: "Safety checks",
    title: "Are floorplans a safety certificate?",
    body: "No. Floorplan checks are planning aids that flag possible issues like narrow exits. Always confirm final layouts with the venue and qualified professionals.",
    href: "/terms",
    cta: "Read the terms",
  },
  {
    tag: "Refunds",
    title: "What is the refund timeline if I cancel?",
    body: "Cancellation eligibility depends on the partner's written policy and payments already recorded. Once a refund is approved, it is initiated back to your original payment method — bank/UPI credit typically takes 5–7 business days.",
    href: "/refund-policy",
    cta: "Read refund policy",
  },
  {
    tag: "Support",
    title: "How do I reach a person?",
    body: "Message us on WhatsApp with your booking or event reference. We reply there.",
    href: "/support",
    cta: "Contact support",
  },
];

const FAQ_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ_ITEMS.map((item) => ({
    "@type": "Question",
    name: item.title,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.body,
    },
  })),
};

export default function FaqsPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(FAQ_JSON_LD).replace(/</g, "\\u003c"),
        }}
      />
      <SitemapPageShell
        eyebrow="FAQs"
        title="Frequently asked questions"
        subtitle="Short answers on planning, quotes, payments and listings. Can't find what you need? Message us on WhatsApp."
        cards={FAQ_ITEMS}
      />
    </>
  );
}
