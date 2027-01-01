import type { Metadata } from "next";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://eventalogy.com").replace(/\/+$/, "");
const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://api.eventalogy.com";

async function fetchPartnerMeta(id: string): Promise<{ type: "venue" | "vendor"; data: any } | null> {
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(id)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(`${API_BASE}/api/public/catalog/${encodeURIComponent(id)}`, {
      signal: controller.signal,
      next: { revalidate: 300 },
    });
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    if (!json?.success) return null;
    if (json.type === "venue" && json.venue) return { type: "venue", data: json.venue };
    if (json.type === "vendor" && json.vendor) return { type: "vendor", data: json.vendor };
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const partner = await fetchPartnerMeta(id);
  if (!partner) {
    return {
      title: "Partner Profile",
      description: "Explore venue and vendor partner details, pricing guidance, and booking checklists on Eventalogy.",
      alternates: { canonical: `/browse/${encodeURIComponent(id)}` },
    };
  }

  const d = partner.data;
  const name = String(d.name || "Event Partner");
  const city = String(d.city || "India");
  const kind = partner.type === "venue" ? String(d.spaceType || "Event Venue") : String(d.category || "Event Vendor");
  const desc = d.description
    ? String(d.description).slice(0, 155).trim()
    : `${name} — ${kind} in ${city}. View specs, transparent pricing notes, cancellation guidance and plan your event on Eventalogy.`;

  return {
    title: `${name} — ${kind} in ${city}`,
    description: desc,
    alternates: { canonical: `/browse/${encodeURIComponent(id)}` },
    openGraph: {
      title: `${name} | ${kind} in ${city}`,
      description: desc,
      url: `${SITE_URL}/browse/${encodeURIComponent(id)}`,
      images: d.image ? [{ url: String(d.image), alt: name }] : undefined,
    },
  };
}

export default async function BrowseDetailLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const partner = await fetchPartnerMeta(id);

  let jsonLd: Record<string, any> | null = null;
  if (partner) {
    const d = partner.data;
    const name = String(d.name || "Event Partner");
    const cityParts = String(d.city || "India").split(",").map((p) => p.trim());
    const url = `${SITE_URL}/browse/${encodeURIComponent(id)}`;
    const entity: Record<string, any> = {
      "@type": partner.type === "venue" ? "EventVenue" : "LocalBusiness",
      name,
      url,
      image: d.image ? String(d.image) : undefined,
      description: d.description ? String(d.description).slice(0, 260) : undefined,
      address: {
        "@type": "PostalAddress",
        addressLocality: cityParts[0] || undefined,
        addressRegion: cityParts[1] || undefined,
        addressCountry: "IN",
      },
    };
    if (partner.type === "venue" && typeof d.capacityPax === "number" && d.capacityPax > 0) {
      entity.maximumAttendeeCapacity = d.capacityPax;
    }

    jsonLd = {
      "@context": "https://schema.org",
      "@graph": [
        entity,
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
            { "@type": "ListItem", position: 2, name: "Partners", item: `${SITE_URL}/browse` },
            { "@type": "ListItem", position: 3, name, item: url },
          ],
        },
      ],
    };
  }

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
          }}
        />
      )}
      {children}
    </>
  );
}
