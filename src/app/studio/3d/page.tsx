import type { Metadata } from "next";
import Wedding3DStudio from "@/components/wedding3d/Wedding3DStudio";

export const metadata: Metadata = {
  title: "3D Wedding Studio",
  description:
    "Plan a wedding venue in realistic 3D with drag-and-drop pieces, live collision and safe-spacing checks, and a planning assistant that edits the plan as you chat.",
  alternates: { canonical: "/studio/3d" },
  robots: { index: false, follow: false },
};

export default function Studio3DPage() {
  return <Wedding3DStudio />;
}
