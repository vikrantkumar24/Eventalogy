"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  MapPin,
  PhoneCall,
  ShieldCheck,
  Star,
  Users,
} from "lucide-react";
import PlanWithAiModal from "@/components/PlanWithAiModal";
import ShortlistButton from "@/components/ShortlistButton";
import type { VenueItem, VendorItem } from "@/data/catalog";
import { mapApiVenue, mapApiVendor } from "@/lib/catalogApi";

export default function BrowseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [planOpen, setPlanOpen] = useState(false);
  const [listing, setListing] = useState<
    { type: "venue"; item: VenueItem } | { type: "vendor"; item: VendorItem } | null
  >(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setStatus("loading");
      try {
        const res = await fetch(`/api/catalog/${encodeURIComponent(id)}`);
        if (cancelled) return;
        if (res.status === 404) {
          setListing(null);
          setStatus("ready");
          return;
        }
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success) throw new Error("failed");
        if (data.type === "venue" && data.venue) {
          setListing({ type: "venue", item: mapApiVenue(data.venue) });
        } else if (data.type === "vendor" && data.vendor) {
          setListing({ type: "vendor", item: mapApiVendor(data.vendor) });
        } else {
          setListing(null);
        }
        setStatus("ready");
      } catch {
        if (!cancelled) setStatus("error");
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [id, reloadKey]);

  if (status === "loading") {
    return (
      <div className="min-h-screen bg-background">
        <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:px-8 animate-pulse">
          <div className="h-4 w-32 rounded bg-surfaceElevated" />
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <div className="h-72 rounded-2xl bg-surfaceElevated sm:h-96" />
              <div className="space-y-4 rounded-2xl border border-borderLight bg-surface p-6 sm:p-8">
                <div className="h-8 w-2/3 rounded bg-surfaceElevated" />
                <div className="h-4 w-1/3 rounded bg-surfaceElevated" />
                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div className="h-20 rounded-xl bg-background" />
                  <div className="h-20 rounded-xl bg-background" />
                </div>
              </div>
            </div>
            <div className="rounded-2xl border border-borderLight bg-surface p-6 space-y-4 lg:col-span-5">
              <div className="h-4 w-28 rounded bg-surfaceElevated" />
              <div className="h-8 w-1/2 rounded bg-surfaceElevated" />
              <div className="h-12 w-full rounded-full bg-surfaceElevated" />
              <div className="h-12 w-full rounded-full bg-background" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-4 text-center">
        <h1 className="font-display text-2xl font-bold text-textPrimary">
          Couldn&apos;t load this listing
        </h1>
        <p className="mt-2 text-sm text-textSecondary">
          Check your connection and try again.
        </p>
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          className="mt-5 rounded-xl bg-textPrimary px-5 py-2.5 text-sm font-semibold text-white"
        >
          Try again
        </button>
      </div>
    );
  }

  if (!listing) {
    notFound();
  }

  const isVenue = listing.type === "venue";
  const venue = isVenue ? (listing.item as VenueItem) : null;
  const vendor = !isVenue ? (listing.item as VendorItem) : null;

  const title = venue ? venue.name : vendor!.name;
  const city = venue ? venue.fullCity : vendor!.city;
  const image = venue ? venue.image : vendor!.image;
  const rating = venue ? venue.rating : vendor!.rating;
  const priceLabel = venue ? venue.tariff : vendor!.pricing;
  const listingBadge = isVenue ? "Venue Partner" : "Vendor Partner";
  const tags = venue ? venue.tags : [];
  const backHref = "/browse";

  return (
    <div className="bg-background text-textPrimary">
      <PlanWithAiModal
        isOpen={planOpen}
        onClose={() => setPlanOpen(false)}
        selectedItemName={title}
        selectedItemType={isVenue ? "venue" : "vendor"}
        selectedCity={venue ? venue.city : vendor!.city}
      />

      <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-textSecondary transition-colors hover:text-textPrimary"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Partners</span>
        </Link>

        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="relative h-72 overflow-hidden rounded-2xl border border-borderLight bg-surfaceElevated sm:h-96">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={image}
                alt={title}
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = isVenue
                    ? "https://images.unsplash.com/photo-1519167758481-83f550bb49b3?q=80&w=1000&auto=format&fit=crop"
                    : "https://images.unsplash.com/photo-1519225421980-715cb0215aed?q=80&w=1000&auto=format&fit=crop";
                }}
                className="h-full w-full object-cover"
              />
              <div className="absolute left-4 top-4 flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold shadow-sm ${
                    isVenue
                      ? "border border-[#D4AF37]/60 bg-[#FFFDF6]/95 text-[#7A540E]"
                      : "bg-ink/90 text-[#F5D77A]"
                  }`}
                >
                  {isVenue ? (
                    <Building2 className="h-3.5 w-3.5" />
                  ) : (
                    <Users className="h-3.5 w-3.5" />
                  )}
                  <span>{listingBadge}</span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-surface/95 px-3 py-1 text-xs font-semibold text-textPrimary shadow-sm">
                  <span>{venue ? venue.spaceType : vendor!.category}</span>
                </span>
              </div>
              {rating && (
                <span className="absolute right-4 top-4 inline-flex items-center gap-1 rounded-full bg-surface/95 px-3 py-1 text-xs font-semibold text-amber-700 shadow-sm">
                  <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                  {rating}
                </span>
              )}
            </div>

            <div className="space-y-5 rounded-2xl border border-borderLight bg-surface p-6 sm:p-8">
              <div>
                <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-textPrimary">
                  {title}
                </h1>
                <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-textSecondary">
                  <MapPin className="h-4 w-4 text-brand-goldDark" />
                  <span>{city}</span>
                </p>
              </div>

              {venue ? (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-xl bg-background p-4">
                      <p className="text-xs font-semibold text-textSecondary">Capacity</p>
                      <p className="mt-1 text-base font-bold text-textPrimary">
                        {venue.capacityLabel}
                      </p>
                    </div>
                    {venue.tariff && (
                      <div className="rounded-xl bg-background p-4">
                        <p className="text-xs font-semibold text-textSecondary">Indicative price</p>
                        <p className="mt-1 text-base font-bold text-textPrimary">
                          {venue.tariff}
                        </p>
                      </div>
                    )}
                  </div>

                  {tags.length > 0 && (
                    <div className="space-y-2">
                      <h2 className="text-sm font-semibold text-textPrimary">
                        Amenities &amp; highlights
                      </h2>
                      <div className="flex flex-wrap gap-2">
                        {tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-lg border border-borderLight bg-background px-3 py-1.5 text-xs font-medium text-textSecondary"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-xl bg-background p-4">
                      <p className="text-xs font-semibold text-textSecondary">Category</p>
                      <p className="mt-1 text-base font-bold text-textPrimary">
                        {vendor!.category}
                      </p>
                    </div>
                    <div className="rounded-xl bg-background p-4">
                      <p className="text-xs font-semibold text-textSecondary">Verification</p>
                      <p className="mt-1 text-base font-bold text-textPrimary">{vendor!.tier}</p>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <h2 className="text-sm font-semibold text-textPrimary">Services</h2>
                    <p className="rounded-xl bg-background p-4 text-sm leading-relaxed text-textSecondary">
                      {vendor!.manifest}
                    </p>
                  </div>
                </>
              )}

              <div className="space-y-2 border-t border-borderLight pt-5">
                <h2 className="text-sm font-semibold text-textPrimary">How booking works</h2>
                <ul className="space-y-2 text-xs leading-relaxed text-textSecondary">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>No payment is charged here — click &ldquo;Plan with this {isVenue ? "venue" : "vendor"}&rdquo; to include them in your brief.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>Exact street address, availability, and final pricing are shared directly in a written quote before booking.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>Choose any of the 4 payment plans at checkout: 80-20, 30-50-20, 50-50, or 100% at once.</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="space-y-5 rounded-2xl border border-borderLight bg-surface p-6 shadow-sm sm:p-8 lg:sticky lg:top-24">
              <div className="space-y-1.5 border-b border-borderLight pb-5">
                <p className="text-xs font-semibold text-textSecondary">Indicative pricing</p>
                <p className="text-2xl font-bold text-textPrimary">{priceLabel}</p>
                <p className="flex items-center gap-1.5 pt-1 text-xs text-textSecondary">
                  <ShieldCheck className="h-4 w-4 text-emerald-700" />
                  <span>Payment milestones are recorded on your booking.</span>
                </p>
              </div>

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setPlanOpen(true)}
                  className="gradient-cta flex w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-bold text-white shadow-glow transition"
                >
                  <PhoneCall className="h-4 w-4" />
                  <span>Plan with this {isVenue ? "venue" : "vendor"}</span>
                </button>

                <ShortlistButton
                  type={isVenue ? "venue" : "vendor"}
                  itemId={listing.item.id}
                  name={title}
                  city={city}
                  className="flex w-full items-center justify-center gap-2 rounded-full border border-ink/15 bg-white px-5 py-3 text-sm font-bold text-textPrimary transition-colors hover:border-accent"
                />
              </div>

              <p className="text-center text-xs leading-relaxed text-textSecondary">
                Availability and the final price are confirmed by the {isVenue ? "venue" : "partner"}{" "}
                in a written quote.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
