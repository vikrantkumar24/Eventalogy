import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Browse Venues & Vendors",
  description:
    "Search event venues, palaces, convention halls, resorts and audio, lighting, catering, decor, power and photography vendors across India.",
  alternates: { canonical: "/browse" },
};

export default function BrowseLayout({ children }: { children: React.ReactNode }) {
  return children;
}
