import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Eventalogy Planning Studio & App",
  description:
    "Open the Eventalogy Web Studio in your browser or download the Android app to browse venues, build event plans, request vendor quotes and track payment milestones.",
  alternates: { canonical: "/app" },
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return children;
}
