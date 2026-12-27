import type { Metadata } from "next";
import "./masoom-sharma.css";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://eventalogy.com").replace(/\/+$/, "");

export const metadata: Metadata = {
  title: "Masoom Sharma Live in Raipur — 26 Dec 2026",
  description:
    "Masoom Sharma Live at Hotel Hukam's Lalit Mahal, Raipur. Saturday, 26 December 2026 at 6:00 PM IST. Passes from ₹1,299.",
  alternates: {
    canonical: "/masoom-sharma",
  },
  openGraph: {
    title: "Masoom Sharma Live in Raipur — 26 Dec 2026 | Eventalogy",
    description:
      "JM Events presents FIRST: Masoom Sharma Live at Hotel Hukam's Lalit Mahal, Raipur. Gates open 6:00 PM IST. Passes from ₹1,299.",
    url: `${SITE_URL}/masoom-sharma`,
    images: [
      {
        url: "/masoom-sharma/poster.webp",
        width: 1200,
        height: 1500,
        alt: "Masoom Sharma Live in Raipur",
      },
    ],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Masoom Sharma Live in Raipur — 26 Dec 2026 | Eventalogy",
    description:
      "JM Events presents FIRST: Masoom Sharma Live at Hotel Hukam's Lalit Mahal, Raipur. Gates open 6:00 PM IST. Passes from ₹1,299.",
    images: ["/masoom-sharma/poster.webp"],
  },
};

const EVENT_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "MusicEvent",
  name: "Masoom Sharma Live in Raipur",
  startDate: "2026-12-26T18:00:00+05:30",
  eventStatus: "https://schema.org/EventScheduled",
  eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
  image: [`${SITE_URL}/masoom-sharma/poster.webp`],
  location: {
    "@type": "Place",
    name: "Hotel Hukam's Lalit Mahal",
    address: {
      "@type": "PostalAddress",
      addressLocality: "Raipur",
      addressRegion: "Chhattisgarh",
      addressCountry: "IN",
    },
  },
  performer: {
    "@type": "Person",
    name: "Masoom Sharma",
  },
  organizer: {
    "@type": "Organization",
    name: "JM Events / Eventalogy",
    url: `${SITE_URL}/masoom-sharma`,
  },
  offers: {
    "@type": "Offer",
    price: "1299",
    priceCurrency: "INR",
    availability: "https://schema.org/InStock",
    url: "https://www.eventloops.in/masoom-sharma",
  },
};

export default function MasoomSharmaLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="ms-editorial min-h-screen bg-[#FAF8F5] text-[#141413] antialiased selection:bg-[#141413] selection:text-[#FAF8F5]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(EVENT_JSON_LD) }}
      />
      {children}
    </div>
  );
}
