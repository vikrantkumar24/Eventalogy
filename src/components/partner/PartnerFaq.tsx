"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

export interface FaqItem {
  q: string;
  a: string;
}

function FaqAccordion({
  title,
  eyebrow,
  items,
  defaultOpen = -1,
}: {
  title: string;
  eyebrow: string;
  items: FaqItem[];
  defaultOpen?: number;
}) {
  const [open, setOpen] = useState<number>(defaultOpen);
  return (
    <div className="rounded-3xl border border-[#3b3123] bg-[#15110d]/95 p-5 sm:p-6">
      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#d6b25e]">{eyebrow}</p>
      <h3 className="mt-1.5 font-display text-xl font-extrabold text-[#fbf5e8]">{title}</h3>
      <div className="mt-4 divide-y divide-[#2a231a]">
        {items.map((item, index) => {
          const isOpen = open === index;
          return (
            <div key={item.q} className="py-3">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? -1 : index)}
                className="flex w-full items-start justify-between gap-3 text-left text-sm font-semibold text-[#f4eee2] transition hover:text-[#f2d593]"
              >
                <span>{item.q}</span>
                <ChevronDown
                  className={`mt-0.5 h-4 w-4 shrink-0 text-[#d6b25e] transition-transform ${
                    isOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
              {isOpen && (
                <p className="mt-2 text-xs leading-relaxed text-[#b8aa93]">{item.a}</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export const VENDOR_FAQ: FaqItem[] = [
  {
    q: "Do I pay anything to list or get bookings?",
    a: "No. There is no listing fee, no signup fee and no commission deducted from vendors. Eventalogy earns a planning fee from the client only, and you receive 100% of your accepted quote payout.",
  },
  {
    q: "How does DigiLocker KYC work?",
    a: "During onboarding in the Partner app you choose DigiLocker verification. You sign in to DigiLocker and give consent to share your business or identity documents (such as PAN, GST or Aadhaar-linked business proof). Eventalogy receives the verified document details directly and you do not have to upload blurry photos.",
  },
  {
    q: "What if my licence or document is not on DigiLocker?",
    a: "Upload the licence or registration document as a clear photo or PDF instead. Our admin team reviews manual documents and marks the record verified once it matches your business name. You can keep building your inventory while the review is pending.",
  },
  {
    q: "Can I upload my rate card and inventory in bulk?",
    a: "Yes. Download the inventory template in the Partner app and upload a CSV or XLSX file with item names, categories, dimensions and starting prices. You can also add items one by one inside the app if you prefer.",
  },
  {
    q: "How long does approval take?",
    a: "Our working standard is that a full submission is completed within two working weeks (as per VL-01). Incomplete profiles wait in draft until documents and inventory are received. Once submitted, admin review and the verified badge usually follow quickly, and approved partners are expected to respond to enquiries within 24 hours and to external work orders within 36 hours.",
  },
  {
    q: "What happens after I am approved?",
    a: "Your business appears in client suggestions as a verified partner, with your categories, city, starting prices and capacity. You receive in-app enquiries and work orders with scope, schedule and quote requests, and you can track your calendar, quotes and payouts from the dashboard.",
  },
];

export const VENUE_FAQ: FaqItem[] = [
  {
    q: "Is there a listing fee or commission for venues?",
    a: "No. Listing is free, there is no signup fee and Eventalogy does not take a commission from venue payouts. Venues keep 100% of the accepted booking amount. Eventalogy earns a planning fee from the client for planning and production coordination.",
  },
  {
    q: "How do you verify my venue?",
    a: "Complete DigiLocker KYC in the Partner app to share ownership or lease documents and business registration. If a licence (fire NOC, trade licence, etc.) is not available on DigiLocker, upload it manually and our admin team reviews it before adding the verified badge.",
  },
  {
    q: "How do I add my spaces, capacities and pricing?",
    a: "Upload your venue inventory as a CSV or XLSX file (hall or lawn name, seating capacity, dimensions, starting price, amenities) or add each space in the app. You can list multiple halls, lawns and rooms under one business profile.",
  },
  {
    q: "What does the verified badge mean?",
    a: "Verified means our team has matched your live business details and approved documents. Verified venues and vendors are the only partners shown to clients in Studio suggestions and in work-order matching.",
  },
  {
    q: "How fast do I need to respond?",
    a: "Onboarded venues are expected to respond to enquiries within 24 hours. For external work orders, respond within 36 hours. The in-app notifications, calendar and enquiries inbox keep every request in one place.",
  },
  {
    q: "Where do I register?",
    a: "All registration, KYC and inventory management happen inside the Eventalogy Partner app at app.eventalogy.com. This page is information only and does not collect any details.",
  },
];

export function VendorFaq() {
  return (
    <FaqAccordion
      eyebrow="Vendor FAQ"
      title="Questions from event service partners"
      items={VENDOR_FAQ}
      defaultOpen={0}
    />
  );
}

export function VenueFaq() {
  return (
    <FaqAccordion
      eyebrow="Venue FAQ"
      title="Questions from venues and lawns"
      items={VENUE_FAQ}
      defaultOpen={0}
    />
  );
}
