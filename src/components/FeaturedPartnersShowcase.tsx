"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Building2, ChevronDown, ChevronUp, MapPin, Pause, Play, Users } from "lucide-react";
import type { VenueItem, VendorItem } from "@/data/catalog";

type MixedPartner =
  | { kind: "venue"; item: VenueItem }
  | { kind: "vendor"; item: VendorItem };

interface FeaturedPartnersShowcaseProps {
  venues: VenueItem[];
  vendors: VendorItem[];
}

const VENUE_IMG_FALLBACKS = [
  "https://images.unsplash.com/photo-1519167758481-83f550bb49b3?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1566073771259-6a8506099945?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1511578314322-379afb476865?q=80&w=800&auto=format&fit=crop",
];

const VENDOR_IMG_FALLBACKS = [
  "https://images.unsplash.com/photo-1519225421980-715cb0215aed?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1555244162-803834f70033?q=80&w=800&auto=format&fit=crop",
];

export default function FeaturedPartnersShowcase({
  venues,
  vendors,
}: FeaturedPartnersShowcaseProps) {
  const [expanded, setExpanded] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const railRef = useRef<HTMLDivElement | null>(null);
  const pauseUntilRef = useRef(0);

  // Interleave venues & vendors so the initial 3 cards showcase both partner types
  const allPartners = useMemo<MixedPartner[]>(() => {
    const out: MixedPartner[] = [];
    const maxLen = Math.max(venues.length, vendors.length);
    for (let i = 0; i < maxLen; i++) {
      if (venues[i]) out.push({ kind: "venue", item: venues[i] });
      if (vendors[i]) out.push({ kind: "vendor", item: vendors[i] });
    }
    return out;
  }, [venues, vendors]);

  const visibleDesktop = expanded ? allPartners : allPartners.slice(0, 3);
  const hiddenCount = Math.max(0, allPartners.length - 3);

  // Auto-advance carousel on mobile & tablet view (< lg / 1024px)
  useEffect(() => {
    if (!autoPlay || allPartners.length <= 1) return;
    const id = setInterval(() => {
      if (document.hidden || Date.now() < pauseUntilRef.current) return;
      if (typeof window !== "undefined" && window.innerWidth >= 1024) return;
      const rail = railRef.current;
      if (!rail) return;
      const next = (activeSlide + 1) % allPartners.length;
      const cardEl = rail.children[next] as HTMLElement | undefined;
      if (cardEl) {
        rail.scrollTo({ left: cardEl.offsetLeft - rail.offsetLeft, behavior: "smooth" });
      }
      setActiveSlide(next);
    }, 3200);
    return () => clearInterval(id);
  }, [activeSlide, autoPlay, allPartners.length]);

  const goToSlide = (idx: number) => {
    pauseUntilRef.current = Date.now() + 6000;
    setActiveSlide(idx);
    const rail = railRef.current;
    const cardEl = rail?.children[idx] as HTMLElement | undefined;
    if (rail && cardEl) {
      rail.scrollTo({ left: cardEl.offsetLeft - rail.offsetLeft, behavior: "smooth" });
    }
  };

  const renderCard = (entry: MixedPartner, idx = 0, extraClass = "") => {
    if (entry.kind === "venue") {
      const venue = entry.item;
      return (
        <Link
          key={`venue-${venue.id}`}
          href={`/browse/${venue.id}`}
          className={`card-lift group flex flex-col overflow-hidden rounded-[1.4rem] border border-ink/10 bg-white ${extraClass}`}
        >
          <div className="relative h-44 w-full overflow-hidden bg-surfaceElevated">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={venue.image}
              alt={venue.name}
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = VENUE_IMG_FALLBACKS[idx % VENUE_IMG_FALLBACKS.length];
              }}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
            <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full border border-[#D4AF37]/60 bg-[#FFFDF6]/95 px-2.5 py-1 text-[10px] font-bold text-[#7A540E] shadow-sm">
              <Building2 className="h-3 w-3" />
              Venue Partner
            </span>
            <span className="absolute right-3 top-3 rounded-full bg-ink/85 px-2.5 py-1 text-[10px] font-bold text-white">
              {venue.spaceType}
            </span>
          </div>
          <div className="flex flex-1 flex-col p-5">
            <h3 className="line-clamp-1 font-display text-lg font-bold tracking-tight text-textPrimary">
              {venue.name}
            </h3>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-textSecondary">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-accent" />
              <span className="truncate">{venue.fullCity}</span>
            </p>
            <div className="mt-auto flex items-center justify-between border-t border-borderLight pt-3.5 text-sm">
              <span className="font-semibold text-textPrimary">{venue.capacityLabel}</span>
              <span className="font-bold text-accent-dark">{venue.tariff}</span>
            </div>
          </div>
        </Link>
      );
    }

    const vendor = entry.item;
    return (
      <Link
        key={`vendor-${vendor.id}`}
        href={`/browse/${vendor.id}`}
        className={`card-lift group flex flex-col overflow-hidden rounded-[1.4rem] border border-ink/10 bg-white ${extraClass}`}
      >
        <div className="relative h-44 w-full overflow-hidden bg-surfaceElevated">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={vendor.image}
            alt={vendor.name}
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = VENDOR_IMG_FALLBACKS[idx % VENDOR_IMG_FALLBACKS.length];
            }}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-ink/90 px-2.5 py-1 text-[10px] font-bold text-[#F5D77A] shadow-sm">
            <Users className="h-3 w-3" />
            Vendor Partner
          </span>
          <span className="absolute right-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-bold text-ink">
            {vendor.category}
          </span>
        </div>
        <div className="flex flex-1 flex-col p-5">
          <h3 className="line-clamp-1 font-display text-lg font-bold tracking-tight text-textPrimary">
            {vendor.name}
          </h3>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-textSecondary">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-accent" />
            <span className="truncate">{vendor.city}</span>
          </p>
          <div className="mt-auto flex items-center justify-between border-t border-borderLight pt-3.5 text-sm">
            <span className="text-xs font-semibold text-textMuted">{vendor.tier}</span>
            <span className="font-bold text-accent-dark">{vendor.pricing}</span>
          </div>
        </div>
      </Link>
    );
  };

  return (
    <div className="mt-8">
      {/* Desktop (PC): Strictly 3 cards initially + Show more / Show less */}
      <div className="hidden lg:block">
        <div className="grid grid-cols-3 gap-5">
          {visibleDesktop.map((entry, idx) => renderCard(entry, idx))}
        </div>
        {hiddenCount > 0 && (
          <div className="mt-7 flex justify-center">
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-white px-6 py-2.5 text-sm font-bold text-textPrimary shadow-soft transition hover:border-accent hover:text-accent-dark"
            >
              <span>{expanded ? "Show less" : `Show more partners (${hiddenCount} more)`}</span>
              {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
          </div>
        )}
      </div>

      {/* Mobile & Tablet (< lg): Smooth auto-moving carousel */}
      <div className="lg:hidden">
        <div
          ref={railRef}
          onTouchStart={() => {
            pauseUntilRef.current = Date.now() + 7000;
          }}
          onPointerDown={() => {
            pauseUntilRef.current = Date.now() + 7000;
          }}
          className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {allPartners.map((entry, idx) => renderCard(entry, idx, "w-[84%] shrink-0 snap-start sm:w-[46%]"))}
        </div>

        {/* Dots + Auto/Pause toggle */}
        <div className="mt-4 flex items-center justify-between px-1">
          <div className="flex items-center gap-1.5">
            {allPartners.map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Show partner ${idx + 1}`}
                onClick={() => goToSlide(idx)}
                className={`h-1.5 rounded-full transition-all ${
                  idx === activeSlide ? "w-7 bg-[#996515]" : "w-2 bg-ink/20"
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => setAutoPlay((p) => !p)}
            aria-label={autoPlay ? "Pause carousel" : "Play carousel"}
            className="inline-flex items-center gap-1 rounded-full border border-ink/15 bg-white px-2.5 py-1 text-[11px] font-semibold text-textSecondary"
          >
            {autoPlay ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            <span>{autoPlay ? "Auto" : "Paused"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
