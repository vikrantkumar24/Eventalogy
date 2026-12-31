import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Browse Partners",
  description:
    "Find venues, catering, decor, DJs, and event crews right in your city and nearby — in minutes.",
  alternates: { canonical: "/browse" },
};

export default function BrowseLayout({ children }: { children: React.ReactNode }) {
  return children;
}
