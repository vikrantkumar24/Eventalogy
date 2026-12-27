import type { Metadata } from "next";
import ReleasesClientView from "@/components/ReleasesClientView";

export const metadata: Metadata = {
  title: "Releases, MCP Server & Connectors",
  description:
    "Download verified Eventalogy MCP releases: @eventology/mcp stdio package, 7 MCP client config presets, remote MCP endpoint, Studio Connectors, and Web Studio.",
  alternates: {
    canonical: "/releases",
  },
};

export default function ReleasesPage() {
  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#18181B] font-outfit antialiased flex flex-col selection:bg-[#FDE68A] selection:text-[#78350F]">
      <ReleasesClientView />
    </div>
  );
}
