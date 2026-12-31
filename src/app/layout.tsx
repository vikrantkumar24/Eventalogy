import { Suspense } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { Outfit, Sora } from "next/font/google";
import "./globals.css";
import AnalyticsProvider from "@/components/AnalyticsProvider";
import SiteChrome from "@/components/SiteChrome";
import { isStudioHostname, normalizeHostname } from "@/lib/studioHost";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://eventalogy.com").replace(/\/+$/, "");

const outfit = Outfit({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800", "900"],
  variable: "--font-outfit",
  display: "swap",
});

const sora = Sora({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sora",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Eventalogy | Event Venues, Vendors & Production Platform",
    template: "%s | Eventalogy",
  },
  description:
    "Plan weddings, corporate galas, concerts and celebrations with listed venues, production vendors, and a digital planning studio.",
  alternates: {
    canonical: "./",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  keywords: [
    "Eventalogy",
    "Eventalogy International",
    "event management India",
    "event planning platform",
    "wedding venues India",
    "corporate event production",
    "event planning web app",
    "event milestone escrow",
    "Raipur event management",
  ],
  authors: [{ name: "Eventalogy International" }],
  icons: {
    icon: "/logo.png",
    apple: "/logo.png",
  },
  openGraph: {
    title: "Eventalogy | Event Venues, Vendors & Production Platform",
    description:
      "Listed venues, production partners, and milestone payments for weddings, corporate summits, and live events across India.",
    url: SITE_URL,
    siteName: "Eventalogy International",
    images: [
      {
        url: "https://images.unsplash.com/photo-1519741497674-611481863552?q=80&w=1200&auto=format&fit=crop",
        width: 1200,
        height: 630,
        alt: "Eventalogy — Event Venues, Vendors & Production Platform",
      },
    ],
    locale: "en_IN",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Eventalogy | Event Venues, Vendors & Production Platform",
    description:
      "Listed venues, production partners, and milestone payments for weddings, corporate summits, and live events across India.",
    images: [
      "https://images.unsplash.com/photo-1519741497674-611481863552?q=80&w=1200&auto=format&fit=crop",
    ],
  },
};

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "Eventalogy",
      legalName: "Eventalogy International Pvt Ltd",
      url: SITE_URL,
      logo: `${SITE_URL}/eventalogy-logo.png`,
      email: "plan@eventalogy.com",
      telephone: "+91-8000093812",
      address: {
        "@type": "PostalAddress",
        streetAddress: "CCC Building, NIT Raipur, GE Road",
        addressLocality: "Raipur",
        addressRegion: "Chhattisgarh",
        addressCountry: "IN",
      },
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: "Eventalogy",
      description:
        "Plan weddings, corporate events, concerts and celebrations with venues, vendors, budgets and milestone payments in one place.",
      publisher: { "@id": `${SITE_URL}/#organization` },
      potentialAction: {
        "@type": "SearchAction",
        target: `${SITE_URL}/browse?q={search_term_string}`,
        "query-input": "required name=search_term_string",
      },
    },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const host = normalizeHostname((await headers()).get("host") || "");
  const isStudioHost = isStudioHostname(host);

  return (
    <html lang="en" className={`light ${outfit.variable} ${sora.variable}`}>
      <head>
        {!isStudioHost && (
          <>
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{
                __html: JSON.stringify(JSON_LD).replace(/</g, "\\u003c"),
              }}
            />
            <script async src="https://www.googletagmanager.com/gtag/js?id=G-1S2VP9J9WY" />
            <script
              dangerouslySetInnerHTML={{
                __html: `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('consent', 'default', { analytics_storage: 'denied' });
gtag('config', 'G-1S2VP9J9WY');`,
              }}
            />
            <script
              dangerouslySetInnerHTML={{
                __html: `var _paq = window._paq = window._paq || [];
_paq.push(['requireConsent']);
_paq.push(['enableLinkTracking']);
(function() {
  var u="https://analytics.eventalogy.com/";
  _paq.push(['setTrackerUrl', u+'matomo.php']);
  _paq.push(['setSiteId', '1']);
  var d=document, g=d.createElement('script'), s=d.getElementsByTagName('script')[0];
  g.async=true; g.src=u+'matomo.js'; s.parentNode.insertBefore(g,s);
})();`,
              }}
            />
          </>
        )}
      </head>
      <body className="bg-[#FAF8F5] text-[#18181B] antialiased min-h-screen font-outfit selection:bg-[#FDE68A] selection:text-[#78350F] flex flex-col">
        {isStudioHost ? (
          <Suspense fallback={null}>{children}</Suspense>
        ) : (
          <>
            <Suspense fallback={null}>
              <AnalyticsProvider />
            </Suspense>
            <SiteChrome>{children}</SiteChrome>
          </>
        )}
      </body>
    </html>
  );
}
