import type { VenueItem, VendorItem } from "@/data/catalog";

const FALLBACK_VENUE_IMAGES = [
  "https://images.unsplash.com/photo-1519167758481-83f550bb49b3?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1566073771259-6a8506099945?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1511578314322-379afb476865?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1540575467063-178a50c2df87?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1519741497674-611481863552?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1505373877841-8d25f7d46678?q=80&w=800&auto=format&fit=crop",
];

const FALLBACK_VENDOR_IMAGES = [
  "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1555244162-803834f70033?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1581092160607-ee22621dd758?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1519225421980-715cb0215aed?q=80&w=800&auto=format&fit=crop",
  "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?q=80&w=800&auto=format&fit=crop",
];

export function mapApiVenue(v: any, idx = 0): VenueItem {
  const rawCapacity = Number(v.capacityPax ?? v.capacity);
  const cap = Number.isFinite(rawCapacity) && rawCapacity > 0 ? rawCapacity : 0;
  const rawPriceFrom = typeof v.priceFrom === "number" ? v.priceFrom : null;
  // Never guess unit labels on ambiguous low scraped values (e.g., ₹450–₹600 per-plate rates
  // stored without a unit). Show "Price on request" until the partner supplies a full verified tariff.
  const priceFrom = rawPriceFrom !== null && rawPriceFrom >= 5000 ? rawPriceFrom : null;
  return {
    id: String(v.id || `db-v-${idx}`),
    name: String(v.name || "Event Venue"),
    city: String(v.city || "India").split(",")[0].trim(),
    fullCity: String(v.city || "India"),
    spaceType: String(v.spaceType || "Event Venue") as VenueItem["spaceType"],
    capacityPax: cap,
    capacityLabel: cap > 0 ? `${cap.toLocaleString("en-IN")} Guests` : "Capacity on request",
    tariff: priceFrom ? `From ₹${priceFrom.toLocaleString("en-IN")}` : "Price on request",
    // Verification status is not displayed until listings are actually verified.
    verified: false,
    spacesCount: 0,
    power: "",
    curfew: "",
    rating: v.rating ? String(v.rating) : "",
    image: v.image || FALLBACK_VENUE_IMAGES[idx % FALLBACK_VENUE_IMAGES.length],
    tags:
      Array.isArray(v.amenities) && v.amenities.length > 0
        ? v.amenities.slice(0, 3).map(String)
        : [],
  };
}

const VENDOR_CATEGORY_FALLBACK: Record<VendorItem["categoryKey"], string> = {
  Audio: "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?q=80&w=800&auto=format&fit=crop",
  Lighting: "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?q=80&w=800&auto=format&fit=crop",
  Catering: "https://images.unsplash.com/photo-1555244162-803834f70033?q=80&w=800&auto=format&fit=crop",
  Power: "https://images.unsplash.com/photo-1581092160607-ee22621dd758?q=80&w=800&auto=format&fit=crop",
  Decor: "https://images.unsplash.com/photo-1519225421980-715cb0215aed?q=80&w=800&auto=format&fit=crop",
  Photography: "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?q=80&w=800&auto=format&fit=crop",
  Mehendi: "https://images.unsplash.com/photo-1595476108010-b4d1f102b1b1?q=80&w=800&auto=format&fit=crop",
  Other: "https://images.unsplash.com/photo-1519225421980-715cb0215aed?q=80&w=800&auto=format&fit=crop",
};

export function mapApiVendor(v: any, idx = 0): VendorItem {
  const cat = String(v.category || "Event Production");
  const lower = cat.toLowerCase();
  let key: VendorItem["categoryKey"] = "Other";
  if (lower.includes("audio") || lower.includes("sound") || lower.includes("dj") || lower.includes("music")) key = "Audio";
  else if (lower.includes("light") || lower.includes("truss") || lower.includes("led")) key = "Lighting";
  else if (lower.includes("cater") || lower.includes("food") || lower.includes("bartend") || lower.includes("cake")) key = "Catering";
  else if (lower.includes("power") || lower.includes("dg") || lower.includes("generator")) key = "Power";
  else if (lower.includes("photo") || lower.includes("video") || lower.includes("film") || lower.includes("cinema")) key = "Photography";
  else if (lower.includes("mehendi") || lower.includes("mehndi") || lower.includes("henna")) key = "Mehendi";
  else if (lower.includes("decor") || lower.includes("floral") || lower.includes("mandap") || lower.includes("stage") || lower.includes("tent")) key = "Decor";

  const pricingModel = v.pricingModel ? String(v.pricingModel) : "";
  const pricingLabel =
    pricingModel && pricingModel.toLowerCase() !== "quote"
      ? pricingModel.replaceAll("_", " ")
      : "Custom quote";
  const tier = "Listed partner";

  return {
    id: String(v.id || `db-vnd-${idx}`),
    name: String(v.name || "Production Partner"),
    city: String(v.city || "Pan-India"),
    category: cat,
    categoryKey: key,
    tier,
    rating: v.rating ? String(v.rating) : "",
    pricing: v.priceRange ? String(v.priceRange) : "Price on request",
    manifest: `${cat} · ${pricingLabel} · ${tier}`,
    crewCount: "",
    image: v.image || VENDOR_CATEGORY_FALLBACK[key] || FALLBACK_VENDOR_IMAGES[idx % FALLBACK_VENDOR_IMAGES.length],
  };
}

export function getPublicApiBase(): string {
  return process.env.NEXT_PUBLIC_API_URL || "https://api.eventalogy.com";
}
