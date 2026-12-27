import type { Metadata } from "next";
import { getPublicApiBase } from "@/lib/catalogApi";

type Props = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const canonical = `/packages/${encodeURIComponent(id)}`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`${getPublicApiBase()}/api/public/catalog?tab=all&limit=12`, {
      signal: controller.signal,
      next: { revalidate: 3600 },
    });
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json().catch(() => null);
      const found = Array.isArray(data?.packages)
        ? data.packages.find((p: { id?: string | number }) => String(p?.id) === id)
        : null;
      if (found) {
        const name = String(found.name || "Event Package");
        const descRaw = String(found.description || "").trim();
        const description = descRaw
          ? `${descRaw.slice(0, 155)}`
          : `View inclusions and request a quote for ${name} on Eventalogy.`;
        return {
          title: name,
          description,
          alternates: { canonical },
          openGraph: {
            title: `${name} | Eventalogy`,
            description,
          },
        };
      }
    }
  } catch {
    // Graceful fallback metadata when backend is unreachable
  }

  return {
    title: "Event Package",
    description:
      "View event package inclusions and confirm availability and pricing in a quote on Eventalogy.",
    alternates: { canonical },
  };
}

export default function PackageDetailLayout({ children }: { children: React.ReactNode }) {
  return children;
}
