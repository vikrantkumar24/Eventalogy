"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import {
  LISTING_DISCLAIMER,
  MODEL_PRICING_RANGE,
  SAFETY_DISCLAIMER,
  SANDBOX_BADGE,
  ZERO_TRACTION_STATEMENT,
} from "@/components/competition/disclosures";

export default function CompetitionFaq({
  liveStudioUrl,
  liveAppUrl,
}: {
  liveStudioUrl: string;
  liveAppUrl: string;
}) {
  const [open, setOpen] = useState<number | null>(0);

  const items: Array<{ q: string; a: ReactNode }> = [
    {
      q: `What does the "${SANDBOX_BADGE}" badge mean?`,
      a: (
        <>
          It marks this page as a competition demo. Every venue, partner, layout and booking detail
          shown in the <a href="#demo">#demo</a> section is curated sample data, not live production
          data. The real Eventalogy product is linked separately and always labelled as a live
          product demo.
        </>
      ),
    },
    {
      q: "Does the sandbox use the live production catalog?",
      a: (
        <>
          No. This sandbox uses sample data only. Live production uses Firestore{" "}
          <code className="rounded bg-background px-1.5 py-0.5 font-mono text-[0.85em]">
            user-data
          </code>
          , which holds <strong>32,292 active venues</strong>,{" "}
          <strong>9,257 active production partners</strong>, <strong>212 cities</strong> and{" "}
          <strong>238 active locations</strong> (verified 31 Dec 2026).
        </>
      ),
    },
    {
      q: "Are payments and the 25/50/25 milestone flow live on this page?",
      a: (
        <>
          No. The 25/50/25 milestone flow and milestone curve on this page run in{" "}
          <strong>test mode</strong> only and no real money moves. Production supports four payment
          models — <strong>30-50-20 (default)</strong>, 80-20, 50-50 and 100% — through verified
          Razorpay checkout. Confirm listing details directly with the venue or partner before
          paying any advance.
        </>
      ),
    },
    {
      q: "Are venue and partner listing details verified?",
      a: (
        <>
          <strong>{LISTING_DISCLAIMER}</strong> This applies on venue and partner detail areas and
          before any advance.
        </>
      ),
    },
    {
      q: "Are layout and safety checks a safety certificate?",
      a: (
        <>
          No. <strong>{SAFETY_DISCLAIMER}</strong> Layout checks flag possible issues for human
          review only. Confirm final layouts and safety, structural, fire and electrical
          requirements with the venue and licensed engineers.
        </>
      ),
    },
    {
      q: "What traction, revenue or testimonials does Eventalogy claim?",
      a: (
        <>
          <strong>{ZERO_TRACTION_STATEMENT}</strong> Any {MODEL_PRICING_RANGE} figure is a modeled
          estimate of AI cost per plan, not revenue and not a live customer price. Production
          catalog counts are listing records, not active paying users.
        </>
      ),
    },
    {
      q: "What are the known limitations?",
      a: (
        <>
          Live QA run latency is around <strong>~80–120s</strong> for full runs. Minor duplicate
          categories are queued for deduplication. UAE payment service provider (PSP) and
          localization are planned post-pilot. Safety holds and human approval remain required
          before release, and model pricing is an estimate. See{" "}
          <a href="#built-vs-planned">Built vs Planned</a>.
        </>
      ),
    },
    {
      q: "Where can I open the live Eventalogy product?",
      a: (
        <>
          These links open the live product, not this sample sandbox:{" "}
          <a
            href={liveStudioUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-accent-dark underline decoration-accent/50 underline-offset-4 hover:text-textPrimary"
          >
            Open live 3D Studio (live product demo)
          </a>{" "}
          or{" "}
          <a
            href={liveAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-accent-dark underline decoration-accent/50 underline-offset-4 hover:text-textPrimary"
          >
            Open live planning app (live product demo)
          </a>
          .
        </>
      ),
    },
  ];

  return (
    <div className="divide-y divide-borderLight overflow-hidden rounded-[1.6rem] border border-ink/10 bg-white shadow-card">
      {items.map((item, idx) => {
        const isOpen = open === idx;
        return (
          <div key={item.q}>
            <h3>
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : idx)}
                aria-expanded={isOpen}
                className="flex w-full items-start justify-between gap-4 px-5 py-5 text-left transition hover:bg-background/70 sm:px-6"
              >
                <span className="font-display text-sm font-bold leading-snug tracking-tight text-textPrimary sm:text-base">
                  {item.q}
                </span>
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition ${
                    isOpen
                      ? "border-ink bg-ink text-accent"
                      : "border-borderLight bg-background text-textSecondary"
                  }`}
                >
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${isOpen ? "rotate-180" : ""}`}
                  />
                </span>
              </button>
            </h3>
            {isOpen && (
              <div className="px-5 pb-5 text-sm leading-relaxed text-textSecondary [&_a:not([class])]:font-bold [&_a:not([class])]:text-accent-dark [&_a:not([class])]:underline [&_a:not([class])]:underline-offset-4 sm:px-6">
                {item.a}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
