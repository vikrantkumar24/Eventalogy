import type { Metadata } from "next";
import Wedding3DStudio from "@/components/wedding3d/Wedding3DStudio";

export const metadata: Metadata = {
  title: "3D Event Studio",
  description:
    "Plan weddings, corporate events and birthdays in realistic 3D: walkthrough, drag-and-drop pieces, speaker coverage, guest flow, 2D drawings and an AI assistant that edits the plan as you chat.",
  alternates: { canonical: "/studio/3d" },
  robots: { index: false, follow: false },
};

export default function Studio3DPage() {
  return <Wedding3DStudio />;
}
