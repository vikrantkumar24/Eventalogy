import type { Metadata } from "next";
import PublicPreview from "@/components/studio/PublicPreview";

export const metadata: Metadata = {
  title: "Shared plan preview",
  robots: { index: false, follow: false },
};

export default async function PreviewPage({
  params,
}: {
  params: Promise<{ tokenSegment: string }>;
}) {
  const { tokenSegment } = await params;
  return <PublicPreview segment={tokenSegment} mode="token_slug" />;
}
