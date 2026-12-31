import type { Metadata } from "next";
import SitemapPageShell from "@/components/SitemapPageShell";

export const metadata: Metadata = {
  title: "Event Planning Notes & Guides",
  description:
    "Simple event planning tips on comparing quotes, checking venue power and exits, and keeping your show day stress-free.",
  alternates: { canonical: "/resources/blog" },
};

export default function BlogPage() {
  return (
    <SitemapPageShell
      eyebrow="Planning notes"
      title="Event planning notes"
      subtitle="Practical things worth checking before you book a venue, accept a vendor quote or finalise a schedule."
      cards={[
        {
          tag: "Budget",
          title: "Three questions before you accept a quote",
          body: "What's included, what's extra, and when is each payment due? Always compare the full line-by-line total — never just the starting price.",
        },
        {
          tag: "Venues",
          title: "Check power and access for large setups",
          body: "Ask the venue about available power load, load-in times and lift or ramp access for your audio, lighting and staging plan.",
        },
        {
          tag: "Schedule",
          title: "Build a run of show you can actually follow",
          body: "List load-in, soundcheck, doors, main programme and pack-down with times and owners, then share it with every vendor.",
        },
      ]}
      note="These notes are general guidance, not a substitute for advice from your venue or a qualified professional."
    />
  );
}
