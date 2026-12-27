import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact Eventalogy",
  description:
    "Talk to the Eventalogy team on WhatsApp or email to plan an event, list your venue or production service, or get help with an existing booking.",
  alternates: { canonical: "/contact" },
};

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return children;
}
