import type { Metadata } from "next";
import SitemapPageShell from "@/components/SitemapPageShell";

export const metadata: Metadata = {
  title: "Our Team",
  description:
    "Meet how Eventalogy is built by a small product engineering and event operations team at NIT Raipur working with venues and partners across India.",
  alternates: { canonical: "/team" },
};

export default function TeamPage() {
  return (
    <SitemapPageShell
      eyebrow="About the team"
      title="How Eventalogy is built"
      subtitle="Eventalogy is built by a small team at NIT Raipur, combining product engineering with event operations."
      cards={[
        {
          tag: "Product & engineering",
          title: "Planning tools and apps",
          body: "We design and build the planning studio, vendor dashboards, payment tracking and venue layout tools.",
        },
        {
          tag: "Partnerships",
          title: "Venues and production partners",
          body: "We work with venues and production teams across India to keep listings accurate and useful.",
        },
        {
          tag: "Support",
          title: "Customer help desk",
          body: "We help customers and partners over WhatsApp and email when something needs a person.",
        },
        {
          tag: "Plan with our AI",
          title: "plan@eventalogy.com",
          body: "Want to plan your event with our AI? Email us and our team will get back to you within one working day.",
          href: "mailto:plan@eventalogy.com?subject=Event%20planning%20enquiry",
          cta: "Email us",
        },
      ]}
      note="Want to work or partner with us? Email plan@eventalogy.com or message us on WhatsApp and tell us what you do."
    />
  );
}
