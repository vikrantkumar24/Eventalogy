import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Event Packages & Pricing",
  description:
    "Browse event packages published by venues and production partners on Eventalogy. Prices, inclusions and availability are confirmed in a quote before booking.",
  alternates: { canonical: "/pricing" },
};

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
