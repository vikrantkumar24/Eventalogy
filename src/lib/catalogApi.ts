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

function formatPriceUnitLabel(raw: unknown): string {
  const s = String(raw || "").trim().toLowerCase().replaceAll("-", "_").replaceAll(" ", "_");
  if (!s || s === "quote" || s === "custom") return "";
  if (s.includes("per_plate") || s === "plate") return "per plate";
  if (s.includes("per_day") || s === "day" || s === "daily") return "per day";
  if (s.includes("per_event") || s === "event") return "per event";
  if (s.includes("per_hour") || s === "hour" || s === "hourly") return "per hour";
  if (s.includes("per_person") || s.includes("per_guest")) return "per guest";
  if (s.includes("package")) return "per package";
  return s.replaceAll("_", " ");
}

function formatCityLabel(raw: unknown): string {
  const s = String(raw || "India").trim();
  if (!s) return "India";
  return s
    .split(",")
    .map((part) =>
      part
        .trim()
        .split(/\s+/)
        .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
        .join(" ")
    )
    .filter(Boolean)
    .join(", ");
}

function cleanSnippet(raw: unknown): string {
  const text = String(raw || "").trim().replace(/\s+/g, " ");
  if (!text) return "";
  // Avoid displaying a dangling partial word/sentence from upstream 240-char truncation
  if (text.length >= 225 && !/[.!?]$/.test(text)) {
    const lastSentence = text.lastIndexOf(". ");
    if (lastSentence > 100) {
      return text.slice(0, lastSentence + 1).trim();
    }
    const lastSpace = text.lastIndexOf(" ");
    if (lastSpace > 120) {
      const cut = text.slice(0, lastSpace).trim().replace(/[,;:\-]+$/, "");
      return /[.!?]$/.test(cut) ? cut : `${cut}…`;
    }
  }
  return text;
}

function extractFirstNumber(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return raw;
  const s = String(raw || "").replaceAll(",", "");
  const m = s.match(/(\d{3,8})/);
  return m ? Number(m[1]) : null;
}

export function mapApiVenue(v: any, idx = 0): VenueItem {
  const rawCapacity = Number(v.capacityPax ?? v.capacity);
  const cap = Number.isFinite(rawCapacity) && rawCapacity > 0 ? rawCapacity : 0;
  const rawPriceFrom = typeof v.priceFrom === "number" && v.priceFrom > 0 ? v.priceFrom : null;
  const rawPriceTo = typeof v.priceTo === "number" && v.priceTo > 0 ? v.priceTo : null;
  const unitLabel = formatPriceUnitLabel(v.priceUnit || v.pricingUnit || v.tariffUnit || v.pricingModel);
  // If a unit is explicitly stored, we can show any positive price with its real unit.
  // Otherwise mask ambiguous bare sub-₹5,000 values (e.g., ₹450–₹600 per-plate stored without a unit).
  const priceFrom =
    rawPriceFrom !== null && (unitLabel || rawPriceFrom >= 5000) ? rawPriceFrom : null;
  const priceTo =
    priceFrom !== null && rawPriceTo !== null && rawPriceTo > priceFrom ? rawPriceTo : null;
  const tariff = priceFrom
    ? priceTo
      ? `₹${priceFrom.toLocaleString("en-IN")} – ₹${priceTo.toLocaleString("en-IN")}`
      : `From ₹${priceFrom.toLocaleString("en-IN")}`
    : "Price on request";
  const priceUnitLabel = priceFrom
    ? unitLabel || "Confirm unit in quote"
    : "Custom quote";
  return {
    id: String(v.id || `db-v-${idx}`),
    name: String(v.name || "Event Venue"),
    city: formatCityLabel(v.city).split(",")[0].trim(),
    fullCity: formatCityLabel(v.city),
    spaceType: String(v.spaceType || "Event Venue") as VenueItem["spaceType"],
    capacityPax: cap,
    capacityLabel: cap > 0 ? `${cap.toLocaleString("en-IN")} Guests` : "Capacity on request",
    tariff,
    priceFromValue: priceFrom,
    priceToValue: priceTo,
    priceUnitLabel,
    description: cleanSnippet(v.description),
    address: v.address ? String(v.address).trim() : "",
    cancellationPolicy: v.cancellationPolicy ? String(v.cancellationPolicy).trim() : "",
    outsideCatering: v.outsideCatering ? String(v.outsideCatering).trim() : "",
    parking: v.parking ? String(v.parking).trim() : "",
    timings: v.timings ? String(v.timings).trim() : "",
    reviewCount: typeof v.reviewCount === "number" ? v.reviewCount : null,
    profileComplete: v.profileComplete === true,
    missingFields: Array.isArray(v.missingFields) ? v.missingFields.map(String) : [],
    // Verification status is not displayed until listings are actually verified.
    verified: false,
    spacesCount: 0,
    power: v.powerBackup ? String(v.powerBackup) : "",
    curfew: v.curfew ? String(v.curfew) : "",
    rating: v.rating ? String(v.rating) : "",
    image: v.image || FALLBACK_VENUE_IMAGES[idx % FALLBACK_VENUE_IMAGES.length],
    tags:
      Array.isArray(v.amenities) && v.amenities.length > 0
        ? v.amenities.slice(0, 6).map(String)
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
  const unitLabel = formatPriceUnitLabel(v.priceUnit || v.pricingUnit || pricingModel);
  const pricingLabel =
    pricingModel && pricingModel.toLowerCase() !== "quote"
      ? pricingModel.replaceAll("_", " ")
      : "Custom quote";
  const tier = "Listed partner";
  const rawPriceStr = v.priceRange ? String(v.priceRange) : "";
  const priceFromValue = extractFirstNumber(rawPriceStr);

  return {
    id: String(v.id || `db-vnd-${idx}`),
    name: String(v.name || "Production Partner"),
    city: formatCityLabel(v.city || "Pan-India"),
    category: cat,
    categoryKey: key,
    tier,
    rating: v.rating ? String(v.rating) : "",
    pricing: rawPriceStr || "Price on request",
    priceFromValue,
    priceUnitLabel: unitLabel || (rawPriceStr ? "Confirm unit in quote" : "Custom quote"),
    pricingModel: pricingLabel,
    description: cleanSnippet(v.description),
    cancellationPolicy: v.cancellationPolicy ? String(v.cancellationPolicy).trim() : "",
    advanceTerms: v.advanceTerms ? String(v.advanceTerms).trim() : "",
    reviewCount: typeof v.reviewCount === "number" ? v.reviewCount : null,
    profileComplete: v.profileComplete === true,
    missingFields: Array.isArray(v.missingFields) ? v.missingFields.map(String) : [],
    manifest: `${cat} · ${pricingLabel} · ${tier}`,
    crewCount: "",
    image: v.image || VENDOR_CATEGORY_FALLBACK[key] || FALLBACK_VENDOR_IMAGES[idx % FALLBACK_VENDOR_IMAGES.length],
  };
}

export function getPublicApiBase(): string {
  return process.env.NEXT_PUBLIC_API_URL || "https://api.eventalogy.com";
}
