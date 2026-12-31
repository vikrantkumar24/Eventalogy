"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bookmark, Building2, Trash2 } from "lucide-react";
import PageHero from "@/components/PageHero";
import {
  readShortlist,
  removeFromShortlist,
  type ShortlistEntry,
} from "@/lib/shortlist";

export default function ShortlistPage() {
  const [items, setItems] = useState<ShortlistEntry[]>([]);

  const load = () => setItems(readShortlist());

  useEffect(() => {
    load();
    window.addEventListener("eventalogy-shortlist-updated", load);
    return () => window.removeEventListener("eventalogy-shortlist-updated", load);
  }, []);

  return (
    <div className="min-h-screen bg-background text-textPrimary">
      <PageHero
        eyebrow="Saved for later"
        title="Your shortlist"
        subtitle="Shortlisted venue partners, vendor partners and packages are saved in this browser. Adding an item does not send an enquiry. Start a plan in the planning studio, review it, and enquiries are sent only after admin approval."
      >
        <div className="flex flex-wrap gap-3">
          <Link
            href="/#quick-brief"
            className="gradient-cta inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold text-white shadow-glow transition"
          >
            <span>Plan your event</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/browse"
            className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-white/80 px-6 py-3 text-sm font-bold text-textPrimary transition-colors hover:border-ink/35 hover:bg-white"
          >
            <span>Browse Partners</span>
          </Link>
        </div>
      </PageHero>

      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <div className="space-y-3">
          {items.length === 0 ? (
            <div className="rounded-[1.6rem] border border-dashed border-ink/20 bg-surface p-10 text-center">
              <Bookmark className="mx-auto h-6 w-6 text-textMuted" />
              <p className="mt-3 text-sm text-textSecondary">
                Nothing saved yet. Use &ldquo;Add to shortlist&rdquo; on any venue,
                vendor or package.
              </p>
              <Link
                href="/browse"
                className="mt-5 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-accent-dark"
              >
                <span>Browse Partners</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={`${item.type}-${item.itemId}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink/10 bg-white p-5"
              >
                <div className="flex items-center gap-3">
                  <Building2 className="h-5 w-5 text-accent-dark" />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-textPrimary">{item.name}</p>
                        {item.type !== "package" && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              item.type === "venue"
                                ? "border border-[#D4AF37]/60 bg-[#FFFDF6] text-[#7A540E]"
                                : "bg-ink text-[#F5D77A]"
                            }`}
                          >
                            {item.type === "venue" ? "Venue Partner" : "Vendor Partner"}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-textSecondary">
                        {item.city || (item.type === "package" ? "Package" : "India")}
                      </p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                  <Link
                    href={
                      item.type === "package"
                        ? `/packages/${encodeURIComponent(item.itemId)}`
                        : `/browse/${encodeURIComponent(item.itemId)}`
                    }
                    className="rounded-full border border-ink/15 px-4 py-1.5 text-xs font-bold text-textPrimary transition-colors hover:border-accent"
                  >
                    View
                  </Link>
                  <button
                    type="button"
                    aria-label={`Remove ${item.name} from shortlist`}
                    onClick={() => {
                      removeFromShortlist(item.type, item.itemId);
                      load();
                    }}
                    className="rounded-full border border-ink/15 p-2 text-textSecondary transition-colors hover:border-red-300 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
