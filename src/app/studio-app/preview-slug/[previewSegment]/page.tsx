import type { Metadata } from "next";
import PublicPreview from "@/components/studio/PublicPreview";

export const metadata: Metadata = {
  title: "Shared plan preview",
  robots: { index: false, follow: false },
};

export default async function PreviewSlugPage({
  params,
}: {
  params: Promise<{ previewSegment: string }>;
}) {
  const { previewSegment } = await params;
  return <PublicPreview segment={previewSegment} mode="slug_preview" />;
}
