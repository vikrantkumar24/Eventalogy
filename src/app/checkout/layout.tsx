import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Checkout, Planning Fee & Printable Invoice",
  description:
    "Review your Eventalogy package estimate, one-time planning fee, client payment plan and printable invoice before paying securely.",
  alternates: { canonical: "/checkout" },
  robots: { index: false, follow: true },
};

export default function CheckoutLayout({ children }: { children: React.ReactNode }) {
  return children;
}
