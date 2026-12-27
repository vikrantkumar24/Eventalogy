import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Your Shortlist",
  description:
    "View venues, vendors and packages saved in this browser before starting an event plan in the Eventalogy studio.",
  alternates: { canonical: "/shortlist" },
  robots: { index: false, follow: false },
};

export default function ShortlistLayout({ children }: { children: React.ReactNode }) {
  return children;
}
