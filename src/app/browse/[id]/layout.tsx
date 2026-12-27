import type { Metadata } from "next";
import { getPublicApiBase } from "@/lib/catalogApi";

type Props = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const canonical = `/browse/${encodeURIComponent(id)}`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(
      `${getPublicApiBase()}/api/public/catalog/${encodeURIComponent(id)}`,
      {
        signal: controller.signal,
        next: { revalidate: 3600 },
      }
    );
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data?.success && data.type === "venue" && data.venue) {
        const name = String(data.venue.name || "Event Venue");
        const city = String(data.venue.city || "India");
        const spaceType = String(data.venue.spaceType || "Event Venue");
        const description = `${name} — ${spaceType} in ${city}. View capacity, amenities and request quotes through Eventalogy.`;
        return {
          title: `${name} (${city})`,
          description,
          alternates: { canonical },
          openGraph: {
            title: `${name} | Eventalogy`,
            description,
            ...(data.venue.image ? { images: [{ url: String(data.venue.image) }] } : {}),
          },
        };
      }
      if (data?.success && data.type === "vendor" && data.vendor) {
        const name = String(data.vendor.name || "Production Partner");
        const city = String(data.vendor.city || "India");
        const category = String(data.vendor.category || "Event Production");
        const description = `${name} — ${category} partner in ${city}. Compare quotes and plan your event brief on Eventalogy.`;
        return {
          title: `${name} — ${category}`,
          description,
          alternates: { canonical },
          openGraph: {
            title: `${name} | Eventalogy`,
            description,
            ...(data.vendor.image ? { images: [{ url: String(data.vendor.image) }] } : {}),
          },
        };
      }
    }
  } catch {
    // Graceful fallback metadata when backend is unreachable
  }

  return {
    title: "Venue & Vendor Listing",
    description:
      "View venue or production vendor details, pricing info and request quotes through Eventalogy.",
    alternates: { canonical },
  };
}

export default function BrowseDetailLayout({ children }: { children: React.ReactNode }) {
  return children;
}
