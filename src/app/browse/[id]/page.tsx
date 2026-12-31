"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  FileCheck2,
  Info,
  MapPin,
  PhoneCall,
  RotateCcw,
  ShieldCheck,
  Star,
  Users,
} from "lucide-react";
import PlanWithAiModal from "@/components/PlanWithAiModal";
import ShortlistButton from "@/components/ShortlistButton";
import type { VenueItem, VendorItem } from "@/data/catalog";
import { mapApiVenue, mapApiVendor } from "@/lib/catalogApi";

const VENUE_BOOKING_CHECKLIST = [
  "Exact street address, landmark, and load-in access for trucks/tents",
  "Whether quoted price is per day, per event, or per plate (incl. taxes/GST)",
  "Included rooms, bridal suite, parking slots & power backup / DG charges",
  "Music curfew, sound limits & outside catering/decorator policies",
];

const VENDOR_BOOKING_CHECKLIST = [
  "Exact deliverables, equipment list & crew count included in the quote",
  "Whether pricing is per day, per event, per plate, or full package (incl. GST)",
  "Setup/load-in time, overtime charges & travel/outstation costs",
  "Backup gear/artist arrangements & event-day coordinator contact",
];

export default function BrowseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [planOpen, setPlanOpen] = useState(false);
  const [listing, setListing] = useState<
    { type: "venue"; item: VenueItem } | { type: "vendor"; item: VendorItem } | null
  >(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [reloadKey, setReloadKey] = useState(0);
  const heroImgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const img = heroImgRef.current;
    if (!img || !listing) return;
    if (img.complete && img.naturalWidth === 0) {
      img.src =
        listing.type === "venue"
          ? "https://images.unsplash.com/photo-1519167758481-83f550bb49b3?q=80&w=1000&auto=format&fit=crop"
          : "https://images.unsplash.com/photo-1519225421980-715cb0215aed?q=80&w=1000&auto=format&fit=crop";
    }
  }, [listing]);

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
        <div className="mx-auto max-w-6xl animate-pulse space-y-8 px-4 py-8 sm:px-6 lg:px-8">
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
            <div className="space-y-4 rounded-2xl border border-borderLight bg-surface p-6 lg:col-span-5">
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
        <p className="mt-2 text-sm text-textSecondary">Check your connection and try again.</p>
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
  const reviewCount = venue ? venue.reviewCount : vendor!.reviewCount;
  const priceLabel = venue ? venue.tariff : vendor!.pricing;
  const priceUnitLabel = venue ? venue.priceUnitLabel : vendor!.priceUnitLabel;
  const description = venue ? venue.description : vendor!.description;
  const cancellationPolicy = venue ? venue.cancellationPolicy : vendor!.cancellationPolicy;
  const profileComplete = venue ? venue.profileComplete : vendor!.profileComplete;
  const listingBadge = isVenue ? "Venue Partner" : "Vendor Partner";
  const tags = venue ? venue.tags : [];
  const checklist = isVenue ? VENUE_BOOKING_CHECKLIST : VENDOR_BOOKING_CHECKLIST;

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
          href="/browse"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-textSecondary transition-colors hover:text-textPrimary"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Partners</span>
        </Link>

        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          {/* Left column — Rich Partner Profile */}
          <div className="space-y-6 lg:col-span-7">
            <div className="relative h-72 overflow-hidden rounded-2xl border border-borderLight bg-surfaceElevated sm:h-96">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                ref={heroImgRef}
                src={image}
                alt={title}
                referrerPolicy="no-referrer"
                onLoad={(e) => {
                  if (e.currentTarget.naturalWidth === 0) {
                    e.currentTarget.src = isVenue
                      ? "https://images.unsplash.com/photo-1519167758481-83f550bb49b3?q=80&w=1000&auto=format&fit=crop"
                      : "https://images.unsplash.com/photo-1519225421980-715cb0215aed?q=80&w=1000&auto=format&fit=crop";
                  }
                }}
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
                  {isVenue ? <Building2 className="h-3.5 w-3.5" /> : <Users className="h-3.5 w-3.5" />}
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
                  {typeof reviewCount === "number" && reviewCount > 0 ? ` (${reviewCount})` : ""}
                </span>
              )}
            </div>

            {/* Overview, Description & Key Specs */}
            <div className="space-y-6 rounded-2xl border border-borderLight bg-surface p-6 sm:p-8">
              <div>
                <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-textPrimary">
                  {title}
                </h1>
                <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-textSecondary">
                  <MapPin className="h-4 w-4 text-brand-goldDark" />
                  <span>{venue?.address ? `${venue.address}, ${city}` : city}</span>
                </p>
                {!profileComplete && (
                  <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-borderLight bg-background px-3 py-1 text-[11px] font-semibold text-textSecondary">
                    <Info className="h-3.5 w-3.5 text-accent-dark" />
                    Source-listed profile — full address, phone &amp; terms are confirmed in your quote
                  </p>
                )}
              </div>

              {/* About section using REAL API description when available */}
              <div className="space-y-2 border-t border-borderLight pt-5">
                <h2 className="text-sm font-bold text-textPrimary">About this partner</h2>
                <p className="text-sm leading-relaxed text-textSecondary">
                  {description
                    ? description
                    : isVenue
                      ? `${title} is a listed ${venue!.spaceType.toLowerCase()} in ${city}${venue!.capacityPax > 0 ? ` accommodating up to ${venue!.capacityPax.toLocaleString("en-IN")} guests` : ""}. Send a brief to confirm date availability, floor layout, and written pricing.`
                      : `${title} is a listed ${vendor!.category.toLowerCase()} partner serving ${city}. Share your event date and requirements to receive a tailored written quote with exact scope and inclusions.`}
                </p>
              </div>

              {/* Key specs grid */}
              {venue ? (
                <>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <div className="rounded-xl bg-background p-4">
                      <p className="text-[11px] font-semibold text-textSecondary">Capacity</p>
                      <p className="mt-1 text-sm font-bold text-textPrimary">{venue.capacityLabel}</p>
                    </div>
                    <div className="rounded-xl bg-background p-4">
                      <p className="text-[11px] font-semibold text-textSecondary">Indicative price</p>
                      <p className="mt-1 text-sm font-bold text-textPrimary">{venue.tariff}</p>
                      {venue.priceUnitLabel && (
                        <p className="mt-0.5 text-[10px] font-medium text-textMuted">
                          {venue.priceUnitLabel}
                        </p>
                      )}
                    </div>
                    <div className="rounded-xl bg-background p-4">
                      <p className="text-[11px] font-semibold text-textSecondary">Space type</p>
                      <p className="mt-1 text-sm font-bold text-textPrimary">{venue.spaceType}</p>
                    </div>
                    {venue.power && (
                      <div className="rounded-xl bg-background p-4">
                        <p className="text-[11px] font-semibold text-textSecondary">Power backup</p>
                        <p className="mt-1 text-sm font-bold text-textPrimary">{venue.power}</p>
                      </div>
                    )}
                    {venue.curfew && (
                      <div className="rounded-xl bg-background p-4">
                        <p className="text-[11px] font-semibold text-textSecondary">Sound curfew</p>
                        <p className="mt-1 text-sm font-bold text-textPrimary">{venue.curfew}</p>
                      </div>
                    )}
                    {venue.parking && (
                      <div className="rounded-xl bg-background p-4">
                        <p className="text-[11px] font-semibold text-textSecondary">Parking</p>
                        <p className="mt-1 text-sm font-bold text-textPrimary">{venue.parking}</p>
                      </div>
                    )}
                    {venue.outsideCatering && (
                      <div className="rounded-xl bg-background p-4">
                        <p className="text-[11px] font-semibold text-textSecondary">Outside catering</p>
                        <p className="mt-1 text-sm font-bold text-textPrimary">{venue.outsideCatering}</p>
                      </div>
                    )}
                    {venue.timings && (
                      <div className="rounded-xl bg-background p-4">
                        <p className="text-[11px] font-semibold text-textSecondary">Timings</p>
                        <p className="mt-1 text-sm font-bold text-textPrimary">{venue.timings}</p>
                      </div>
                    )}
                  </div>

                  {tags.length > 0 && (
                    <div className="space-y-2">
                      <h2 className="text-sm font-bold text-textPrimary">Amenities &amp; highlights</h2>
                      <div className="flex flex-wrap gap-2">
                        {tags.map((tag) => (
                          <span
                            key={tag}
                            className="inline-flex items-center gap-1.5 rounded-full border border-borderLight bg-background px-3 py-1.5 text-xs font-medium text-textPrimary"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl bg-background p-4">
                    <p className="text-[11px] font-semibold text-textSecondary">Category</p>
                    <p className="mt-1 text-sm font-bold text-textPrimary">{vendor!.category}</p>
                  </div>
                  <div className="rounded-xl bg-background p-4">
                    <p className="text-[11px] font-semibold text-textSecondary">Pricing basis</p>
                    <p className="mt-1 text-sm font-bold text-textPrimary">
                      {vendor!.pricingModel || "Custom quote"}
                    </p>
                  </div>
                  <div className="rounded-xl bg-background p-4">
                    <p className="text-[11px] font-semibold text-textSecondary">Listing type</p>
                    <p className="mt-1 text-sm font-bold text-textPrimary">{vendor!.tier}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Cancellation & Refunds + Before You Book Checklist */}
            <div className="space-y-6 rounded-2xl border border-borderLight bg-surface p-6 sm:p-8">
              <div className="space-y-2">
                <h2 className="flex items-center gap-2 text-base font-bold text-textPrimary">
                  <RotateCcw className="h-4 w-4 text-accent-dark" />
                  <span>Cancellation &amp; Refund Policy</span>
                </h2>
                <p className="text-sm leading-relaxed text-textSecondary">
                  {cancellationPolicy
                    ? cancellationPolicy
                    : "Each partner sets their own cancellation and rescheduling schedule, which is shown clearly in your written quote before you pay any advance. Once a refund is approved, credit back to the original UPI, card, or bank account typically takes 5–7 business days."}
                </p>
                <div className="pt-1">
                  <Link
                    href="/terms#refund-policy"
                    className="text-xs font-bold text-brand-goldDark underline underline-offset-2 hover:text-textPrimary"
                  >
                    Read full Refund Policy →
                  </Link>
                </div>
              </div>

              <div className="space-y-3 border-t border-borderLight pt-5">
                <h2 className="flex items-center gap-2 text-base font-bold text-textPrimary">
                  <FileCheck2 className="h-4 w-4 text-accent-dark" />
                  <span>What to confirm before booking</span>
                </h2>
                <ul className="space-y-2.5 text-xs leading-relaxed text-textSecondary sm:text-[13px]">
                  {checklist.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2 border-t border-borderLight pt-5">
                <h2 className="flex items-center gap-2 text-base font-bold text-textPrimary">
                  <Clock className="h-4 w-4 text-accent-dark" />
                  <span>Flexible Payment Plans at Checkout</span>
                </h2>
                <div className="flex flex-wrap gap-2 pt-1">
                  {["80-20 (Fast lock)", "30-50-20 (3 milestones)", "50-50 (Equal split)", "100% at once"].map(
                    (plan) => (
                      <span
                        key={plan}
                        className="rounded-full border border-borderLight bg-background px-3 py-1 text-[11px] font-semibold text-textPrimary"
                      >
                        {plan}
                      </span>
                    )
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right column — Sticky Action Card */}
          <div className="lg:col-span-5">
            <div className="space-y-5 rounded-2xl border border-borderLight bg-surface p-6 shadow-sm sm:p-8 lg:sticky lg:top-24">
              <div className="space-y-1.5 border-b border-borderLight pb-5">
                <p className="text-xs font-semibold text-textSecondary">Indicative pricing</p>
                <p className="text-2xl font-bold text-textPrimary">{priceLabel}</p>
                {priceUnitLabel && (
                  <p className="text-xs font-semibold text-accent-dark">
                    Unit: {priceUnitLabel}
                  </p>
                )}
                <p className="text-[11px] leading-relaxed text-textMuted">
                  Taxes/GST, extra hours, travel, and add-ons are itemized separately in the final
                  written quote.
                </p>
                <p className="flex items-center gap-1.5 pt-1 text-xs text-textSecondary">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
                  <span>No payment is charged here — review quotes first.</span>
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

              <div className="rounded-xl bg-background p-4 text-[11px] leading-relaxed text-textSecondary">
                <p className="font-bold text-textPrimary">Protected Payments</p>
                <p className="mt-1">
                  Accepted quotes, payment milestones, and completion checks stay linked to one
                  booking record.{" "}
                  <Link href="/pricing#payments" className="font-semibold text-brand-goldDark underline underline-offset-2">
                    Learn how payments work
                  </Link>
                  .
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
