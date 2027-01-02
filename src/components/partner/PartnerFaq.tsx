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
    <div className="rounded-3xl border border-ink/10 bg-white p-6 shadow-soft sm:p-7">
      <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-accent-dark">{eyebrow}</p>
      <h3 className="mt-1.5 font-display text-xl font-extrabold tracking-tight text-textPrimary">
        {title}
      </h3>
      <div className="mt-5 divide-y divide-ink/10">
        {items.map((item, index) => {
          const isOpen = open === index;
          return (
            <div key={item.q} className="py-3.5">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? -1 : index)}
                className="flex w-full items-start justify-between gap-3 text-left text-sm font-bold text-textPrimary transition hover:text-accent-dark"
              >
                <span>{item.q}</span>
                <ChevronDown
                  className={`mt-0.5 h-4 w-4 shrink-0 text-accent-dark transition-transform ${
                    isOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
              {isOpen && (
                <p className="mt-2.5 text-xs leading-relaxed text-textSecondary sm:text-[13px]">
                  {item.a}
                </p>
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
    a: "No. There is no listing fee, no signup fee and no commission deducted from vendors. Eventalogy earns a planning fee from the client only, and you receive 100% of your accepted quote (subject to refunds, chargebacks, adjustments or statutory deductions).",
  },
  {
    q: "How does document verification work?",
    a: "Right now our admin team manually reviews the documents you upload in the Partner app (ID, GST/PAN, business registration and relevant licences). DigiLocker verification is shown as \u201cComing Soon\u201d and is not live yet. A verified badge means our team reviewed the submitted documents; it is not a government certification or a guarantee of bookings.",
  },
  {
    q: "What documents should I upload?",
    a: "Upload clear photos or PDFs of your identity proof, business registration, GST certificate or a not-applicable declaration, and any licence relevant to your services (trade licence, FSSAI, PSRA, DGCA, vehicle RC, fire permission, ownership or lease documents). Keep them current and renew expired licences.",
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
    a: "Upload ownership or lease documents, business registration and relevant licences (such as fire NOC or trade licence) in the Partner app. Our admin team reviews them manually before adding the verified badge. DigiLocker verification is \u201cComing Soon\u201d and is not active yet.",
  },
  {
    q: "How do I add my spaces, capacities and pricing?",
    a: "Upload your venue inventory as a CSV or XLSX file (hall or lawn name, seating capacity, dimensions, starting price, amenities) or add each space in the app. You can list multiple halls, lawns and rooms under one business profile.",
  },
  {
    q: "What does the verified badge mean?",
    a: "Verified means our admin team matched your submitted business details and documents at review time. It is not a government certificate or a guarantee of quality or safety. Admin-approved verified venues and vendors are the partners shown to clients in Studio suggestions and work-order matching.",
  },
  {
    q: "How fast do I need to respond?",
    a: "Onboarded venues are expected to respond to enquiries within 24 hours. For external work orders, respond within 36 hours. The in-app notifications, calendar and enquiries inbox keep every request in one place.",
  },
  {
    q: "Where do I register?",
    a: "All registration, document verification and inventory management happen inside the Eventalogy Partner app at app.eventalogy.com. This page is information only and does not collect any details.",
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
