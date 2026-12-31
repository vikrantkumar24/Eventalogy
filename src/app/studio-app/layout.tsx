import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Eventalogy Studio",
  description:
    "Plan events in 2D with an AI assistant, view in 3D, and share read-only preview links.",
  robots: { index: false, follow: false },
};

export default function StudioAppRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="min-h-screen bg-[#0c0a08] font-outfit text-[#f4eee2]">{children}</div>;
}
