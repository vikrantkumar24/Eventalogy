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
    <div className="min-h-screen bg-background text-textPrimary antialiased flex flex-col">
      <ReleasesClientView />
    </div>
  );
}
