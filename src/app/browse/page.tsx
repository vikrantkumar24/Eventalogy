"use client";

import { Suspense, useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Building2,
  Users,
  Search,
  MapPin,
  ShieldCheck,
  Star,
  Zap,
  Volume2,
  ArrowRight,
  Compass,
  Award,
} from "lucide-react";
import PlanWithAiModal from "@/components/PlanWithAiModal";
import ShortlistButton from "@/components/ShortlistButton";
import { mapApiVenue, mapApiVendor } from "@/lib/catalogApi";
import type { VenueItem, VendorItem } from "@/data/catalog";

type PartnerFilter = "all" | "venues" | "vendors";
type GeoMatchKind = "exact" | "nearby" | "text" | "none";

interface UnifiedVenuePartner extends VenueItem {
  partnerType: "venue";
  geoMatch?: GeoMatchKind;
  distanceKm?: number | null;
}

interface UnifiedVendorPartner extends VendorItem {
  partnerType: "vendor";
  geoMatch?: GeoMatchKind;
  distanceKm?: number | null;
}

type UnifiedPartner = UnifiedVenuePartner | UnifiedVendorPartner;

const VENUE_TYPES = ["All", "Heritage Palace", "Convention Hall", "Resort", "Outdoor Lawn"] as const;
const VENDOR_CATEGORY_CHIPS = [
  { label: "All", id: "" },
  { label: "Decor", id: "cat_decor" },
  { label: "Photography", id: "cat_photography" },
  { label: "Planners", id: "cat_planners" },
  { label: "Artists", id: "cat_entertainment" },
  { label: "Catering", id: "cat_catering" },
  { label: "Makeup", id: "cat_makeup_beauty" },
  { label: "Mehendi", id: "cat_mehendi" },
  { label: "DJ / AV", id: "cat_av_sound" },
  { label: "Tent", id: "cat_tent_rentals" },
  { label: "Security", id: "cat_staffing" },
  { label: "Transport", id: "cat_transport" },
] as const;

function matchesVenueSpaceType(spaceType: string, selected: string): boolean {
  if (selected === "All") return true;
  const s = spaceType.toLowerCase();
  if (selected === "Heritage Palace") return s.includes("palace") || s.includes("heritage");
  if (selected === "Convention Hall") return s.includes("convention") || s.includes("banquet") || s.includes("hall");
  if (selected === "Resort") return s.includes("resort");
  if (selected === "Outdoor Lawn") return s.includes("lawn") || s.includes("garden") || s.includes("outdoor");
  return s === selected.toLowerCase();
}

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

function GeoPill({ match, distanceKm }: { match?: GeoMatchKind; distanceKm?: number | null }) {
  if (!match || match === "text" || match === "none") return null;
  if (match === "exact") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200">
        <MapPin className="h-2.5 w-2.5" />
        Exact city
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-200">
      <Compass className="h-2.5 w-2.5" />
      {typeof distanceKm === "number" ? `Nearby (~${distanceKm} km)` : "Nearby region"}
    </span>
  );
}

function BrowseContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get("tab");
  const initialFilter: PartnerFilter =
    rawTab === "venues" ? "venues" : rawTab === "vendors" ? "vendors" : "all";
  const initialQ = searchParams.get("q") ?? "";
  const rawRadius = Number(searchParams.get("radiusKm"));
  const initialRadius = [50, 150, 300].includes(rawRadius) ? rawRadius : 150;

  const [partnerFilter, setPartnerFilter] = useState<PartnerFilter>(initialFilter);
  const [searchQuery, setSearchQuery] = useState(initialQ);
  const [radiusKm, setRadiusKm] = useState<number>(initialRadius);
  const initialCatId = searchParams.get("categoryId") ?? "";
  const [selectedSpaceType, setSelectedSpaceType] = useState<string>("All");
  const [minCapacity, setMinCapacity] = useState<number>(0);
  const [selectedVendorCategoryId, setSelectedVendorCategoryId] = useState<string>(initialCatId);
  const [sortBy, setSortBy] = useState<"recommended" | "capacity" | "name" | "rating">("recommended");
  const [planModal, setPlanModal] = useState<{ open: boolean; name: string; type: "venue" | "vendor"; city: string }>({
    open: false,
    name: "",
    type: "venue",
    city: "",
  });

  const [partners, setPartners] = useState<UnifiedPartner[]>([]);
  const [totalCounts, setTotalCounts] = useState({ venues: 0, vendors: 0, partners: 0 });
  const [geoInfo, setGeoInfo] = useState<{ locked: boolean; city: string | null }>({ locked: false, city: null });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const paramTab = searchParams.get("tab");
    const nextFilter: PartnerFilter =
      paramTab === "venues" ? "venues" : paramTab === "vendors" ? "vendors" : "all";
    setPartnerFilter(nextFilter);
    const paramQ = searchParams.get("q");
    if (paramQ !== null) setSearchQuery(paramQ);
    const paramR = Number(searchParams.get("radiusKm"));
    if ([50, 150, 300].includes(paramR)) setRadiusKm(paramR);
  }, [searchParams]);

  useEffect(() => {
    let cancelled = false;
    const apiTab = partnerFilter === "all" ? "partners" : partnerFilter;
    const qParam = searchQuery.trim() ? `&q=${encodeURIComponent(searchQuery.trim())}` : "";
    const catParam =
      partnerFilter === "vendors" && selectedVendorCategoryId
        ? `&categoryId=${encodeURIComponent(selectedVendorCategoryId)}`
        : "";

    const load = async () => {
      if (page === 1) {
        setLoading(true);
        setLoadError(null);
      } else {
        setLoadingMore(true);
      }

      try {
        const res = await fetch(
          `/api/catalog?tab=${apiTab}&page=${page}&limit=12&radiusKm=${radiusKm}${qParam}${catParam}`
        );
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success) {
          throw new Error("Catalog request failed");
        }
        if (!cancelled) {
          if (data.counts) {
            const vCnt = Number(data.counts.venues || 0);
            const dCnt = Number(data.counts.vendors || 0);
            setTotalCounts({
              venues: vCnt,
              vendors: dCnt,
              partners: Number(data.counts.partners || vCnt + dCnt),
            });
          }
          setGeoInfo({
            locked: Boolean(data.geoLocked),
            city: typeof data.queryCity === "string" ? data.queryCity : null,
          });

          const rawList: any[] =
            partnerFilter === "venues"
              ? Array.isArray(data.venues) ? data.venues : []
              : partnerFilter === "vendors"
                ? Array.isArray(data.vendors) ? data.vendors : []
                : Array.isArray(data.partners) ? data.partners : [];

          const mapped: UnifiedPartner[] = rawList.map((raw) => {
            const isVenue =
              partnerFilter === "venues" ||
              raw.partnerType === "venue" ||
              (!raw.partnerType && !raw.businessName && raw.spaceType);
            if (isVenue) {
              return {
                ...mapApiVenue(raw),
                partnerType: "venue",
                geoMatch: raw.geoMatch,
                distanceKm: raw.distanceKm ?? null,
              };
            }
            return {
              ...mapApiVendor(raw),
              partnerType: "vendor",
              geoMatch: raw.geoMatch,
              distanceKm: raw.distanceKm ?? null,
            };
          });

          setPartners((prev) => (page === 1 ? mapped : [...prev, ...mapped]));
        }
      } catch {
        if (!cancelled && page === 1) {
          setPartners([]);
          setLoadError("We couldn't load partners right now. Check your connection and try again.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    };

    const timer = setTimeout(load, searchQuery ? 250 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [partnerFilter, page, searchQuery, radiusKm, selectedVendorCategoryId, reloadKey]);

  const handleFilterChange = (next: PartnerFilter) => {
    setPartnerFilter(next);
    setSelectedSpaceType("All");
    setMinCapacity(0);
    setSelectedVendorCategoryId("");
    setPage(1);
    setSortBy("recommended");
    router.replace(next === "all" ? "/browse" : `/browse?tab=${next}`, { scroll: false });
  };

  const filteredPartners = partners.filter((p) => {
    if (partnerFilter === "venues" && p.partnerType !== "venue") return false;
    if (partnerFilter === "vendors" && p.partnerType !== "vendor") return false;
    if (p.partnerType === "venue") {
      if (!matchesVenueSpaceType(p.spaceType, selectedSpaceType)) return false;
      if (p.capacityPax < minCapacity) return false;
    }
    return true;
  });

  const sortedPartners = [...filteredPartners].sort((a, b) => {
    if (sortBy === "name") return a.name.localeCompare(b.name);
    if (sortBy === "capacity") {
      const ca = a.partnerType === "venue" ? a.capacityPax : -1;
      const cb = b.partnerType === "venue" ? b.capacityPax : -1;
      return cb - ca;
    }
    if (sortBy === "rating") {
      return (Number(b.rating) || 0) - (Number(a.rating) || 0);
    }
    return 0;
  });

  const hasSubFilter =
    selectedSpaceType !== "All" || minCapacity > 0 || Boolean(selectedVendorCategoryId);
  const selectedCategoryLabel =
    VENDOR_CATEGORY_CHIPS.find((c) => c.id === selectedVendorCategoryId)?.label || "";

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#18181B] font-outfit">
      <PlanWithAiModal
        isOpen={planModal.open}
        onClose={() => setPlanModal((p) => ({ ...p, open: false }))}
        selectedItemName={planModal.name}
        selectedItemType={planModal.type}
        selectedCity={planModal.city}
      />

      {/* Unified Partners Header */}
      <section className="relative overflow-hidden border-b border-ink/10 bg-background px-4 pb-10 pt-12 sm:px-6 lg:px-8">
        <div className="pointer-events-none absolute inset-0 tech-grid-light" />
        <div className="pointer-events-none absolute -left-24 top-0 h-64 w-64 rounded-full bg-[#D4AF37]/25 blur-[100px]" />
        <div className="pointer-events-none absolute right-0 top-8 h-72 w-72 rounded-full bg-[#C59B27]/20 blur-[110px]" />
        <div className="relative mx-auto max-w-7xl space-y-7">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div className="space-y-3">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-accent-dark">
                <Award className="h-3.5 w-3.5" />
                Eventalogy Partners
              </p>
              <h1 className="font-display text-4xl font-extrabold tracking-[-0.04em] text-textPrimary sm:text-5xl">
                Browse Partners
              </h1>
              <p className="max-w-2xl text-sm text-textSecondary sm:text-base">
                {totalCounts.partners > 0
                  ? `${totalCounts.partners.toLocaleString("en-IN")} total Partners — ${totalCounts.venues.toLocaleString("en-IN")} venue partners & ${totalCounts.vendors.toLocaleString("en-IN")} vendor partners — searchable by exact city and nearby area.`
                  : "All venue and production vendor partners in one unified directory, with exact city & nearby matching."}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/#quick-brief"
                  className="gradient-cta inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-bold text-white shadow-glow transition"
                >
                  <span>Plan your event</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/shortlist"
                  className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-white px-5 py-2.5 text-xs font-bold text-textPrimary transition-colors hover:border-ink/35"
                >
                  <span>View shortlist</span>
                </Link>
              </div>
            </div>

            {/* Unified Partners Switcher */}
            <div className="inline-flex max-w-full shrink-0 flex-nowrap items-center overflow-x-auto self-start rounded-full border border-ink/10 bg-white p-1 shadow-soft [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button
                type="button"
                onClick={() => handleFilterChange("all")}
                className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-xs font-bold transition-all sm:px-3.5 ${
                  partnerFilter === "all"
                    ? "bg-ink text-white shadow-sm"
                    : "text-textSecondary hover:text-textPrimary"
                }`}
              >
                <Award className="h-3.5 w-3.5" />
                <span>
                  All Partners{totalCounts.partners > 0 ? ` (${totalCounts.partners.toLocaleString("en-IN")})` : ""}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleFilterChange("venues")}
                className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-xs font-bold transition-all sm:px-3.5 ${
                  partnerFilter === "venues"
                    ? "bg-ink text-white shadow-sm"
                    : "text-textSecondary hover:text-textPrimary"
                }`}
              >
                <Building2 className="h-3.5 w-3.5" />
                <span>
                  Venue Partners{totalCounts.venues > 0 ? ` (${totalCounts.venues.toLocaleString("en-IN")})` : ""}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleFilterChange("vendors")}
                className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-xs font-bold transition-all sm:px-3.5 ${
                  partnerFilter === "vendors"
                    ? "bg-ink text-white shadow-sm"
                    : "text-textSecondary hover:text-textPrimary"
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>
                  Vendor Partners{totalCounts.vendors > 0 ? ` (${totalCounts.vendors.toLocaleString("en-IN")})` : ""}
                </span>
              </button>
            </div>
          </div>

          {/* Search, Geo Radius & Sort (Row 1) + Category Chips (Row 2) */}
          <div className="space-y-3 rounded-[1.4rem] border border-ink/10 bg-white p-3 shadow-soft">
            <div className="flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center">
              <div className="relative min-w-0 flex-1">
                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setGeoInfo({ locked: false, city: null });
                    setPage(1);
                  }}
                  placeholder="Search city or partner (e.g. Raipur)"
                  className="w-full rounded-xl border border-transparent bg-background py-2.5 pl-10 pr-4 text-sm text-textPrimary placeholder:text-textMuted focus:border-accent focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-borderLight bg-background px-3 py-2 text-xs font-bold text-textPrimary">
                  <Compass className="h-3.5 w-3.5 text-[#996515]" />
                  <select
                    value={radiusKm}
                    onChange={(e) => {
                      setRadiusKm(Number(e.target.value));
                      setPage(1);
                    }}
                    aria-label="Nearby search radius"
                    className="bg-transparent text-xs font-bold text-textPrimary focus:outline-none"
                  >
                    <option value={50}>Within 50 km</option>
                    <option value={150}>Within 150 km</option>
                    <option value={300}>Within 300 km</option>
                  </select>
                </div>

                {partnerFilter === "venues" && (
                  <select
                    value={minCapacity}
                    onChange={(e) => setMinCapacity(Number(e.target.value))}
                    className="rounded-full border border-borderLight bg-white px-3.5 py-2 text-xs font-bold text-textPrimary focus:outline-none"
                    aria-label="Minimum guest capacity"
                  >
                    <option value={0}>Any Capacity</option>
                    <option value={500}>500+ Guests</option>
                    <option value={1000}>1,000+ Guests</option>
                    <option value={2000}>2,000+ Guests</option>
                  </select>
                )}

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as "recommended" | "capacity" | "name" | "rating")}
                  className="rounded-full border border-borderLight bg-white px-4 py-2 text-xs font-bold text-textPrimary focus:border-accent focus:outline-none"
                  aria-label="Sort partners"
                >
                  <option value="recommended">Sort: Nearest &amp; Recommended</option>
                  <option value="capacity">Capacity: high to low</option>
                  <option value="rating">Rating: high to low</option>
                  <option value="name">Name: A to Z</option>
                </select>
              </div>
            </div>

            {(partnerFilter === "venues" || partnerFilter === "vendors") && (
              <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto border-t border-borderLight pt-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {partnerFilter === "venues" &&
                  VENUE_TYPES.map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setSelectedSpaceType(type)}
                      className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                        selectedSpaceType === type
                          ? "gradient-cta text-white shadow-sm"
                          : "border border-borderLight bg-white text-textSecondary hover:border-ink/25 hover:text-textPrimary"
                      }`}
                    >
                      {type}
                    </button>
                  ))}

                {partnerFilter === "vendors" &&
                  VENDOR_CATEGORY_CHIPS.map((cat) => (
                    <button
                      key={cat.label}
                      type="button"
                      onClick={() => {
                        setSelectedVendorCategoryId(cat.id);
                        setPage(1);
                      }}
                      className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                        selectedVendorCategoryId === cat.id
                          ? "gradient-cta text-white shadow-sm"
                          : "border border-borderLight bg-white text-textSecondary hover:border-ink/25 hover:text-textPrimary"
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
              </div>
            )}
          </div>

          {loading && searchQuery.trim() ? (
            <div className="flex items-center gap-2 rounded-2xl border border-borderLight bg-white px-4 py-2.5 text-xs font-medium text-textSecondary">
              <MapPin className="h-3.5 w-3.5 animate-pulse text-[#996515]" />
              <span>Searching partners in <strong>{searchQuery.trim()}</strong> &amp; within {radiusKm} km…</span>
            </div>
          ) : geoInfo.locked && geoInfo.city && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D4AF37]/40 bg-[#FFFDF6] px-4 py-2.5 text-xs font-medium text-[#5C4514]">
              <span className="inline-flex items-center gap-2">
                <MapPin className="h-3.5 w-3.5 text-[#996515]" />
                <span>
                  Showing partners in <strong className="capitalize">{geoInfo.city}</strong> &amp; nearby (within <strong>{radiusKm} km</strong>) — no unrelated cities.
                </span>
              </span>
              {sortedPartners.length > 0 && !sortedPartners.some((p) => p.partnerType === "venue") && partnerFilter !== "vendors" && (
                <Link
                  href={`/?type=Wedding&city=${encodeURIComponent(geoInfo.city)}#quick-brief`}
                  className="font-bold text-[#996515] underline underline-offset-2 hover:text-textPrimary"
                >
                  Need venues in {geoInfo.city}? Share your brief →
                </Link>
              )}
            </div>
          )}

          {/* Quick city geo-lock chips */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="mr-1 font-semibold text-textMuted">Popular cities:</span>
            {["Raipur", "Balaghat", "Nagpur", "Mumbai", "Delhi", "Shirdi", "Indore"].map((city) => {
              const active = searchQuery.trim().toLowerCase() === city.toLowerCase();
              return (
                <button
                  key={city}
                  type="button"
                  onClick={() => {
                    setSearchQuery(active ? "" : city);
                    setPage(1);
                  }}
                  className={`rounded-full px-3 py-1 font-semibold transition ${
                    active
                      ? "bg-ink text-white"
                      : "border border-borderLight bg-white text-textSecondary hover:border-accent hover:text-textPrimary"
                  }`}
                >
                  {city}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Unified Partners Grid */}
      <section className="mx-auto max-w-7xl py-10 px-4 sm:px-6 lg:px-8">
        {loading && page === 1 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="rounded-3xl border border-[#E8E2D5] bg-white overflow-hidden animate-pulse">
                <div className="h-52 bg-slate-200/70" />
                <div className="p-5 space-y-3">
                  <div className="h-5 w-3/4 rounded bg-slate-200/70" />
                  <div className="h-3.5 w-1/2 rounded bg-slate-200/60" />
                  <div className="h-20 rounded-2xl bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : loadError ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-3">
            <p className="text-base font-bold text-[#18181B]">Couldn&apos;t load partners</p>
            <p className="text-sm text-slate-600">{loadError}</p>
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="rounded-xl bg-[#18181B] px-4 py-2 text-xs font-bold text-white"
            >
              Try again
            </button>
          </div>
        ) : sortedPartners.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-3">
            <p className="text-base font-bold text-[#18181B]">
              {geoInfo.city
                ? `No partners found in ${geoInfo.city} or within ${radiusKm} km`
                : "No partners match those filters"}
            </p>
            <p className="text-xs text-slate-500">
              Try expanding the nearby radius or clearing your search filter.
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              {radiusKm < 300 && geoInfo.city && (
                <button
                  type="button"
                  onClick={() => {
                    setRadiusKm(300);
                    setPage(1);
                  }}
                  className="rounded-xl border border-[#D4AF37] bg-[#FFFDF6] px-4 py-2 text-xs font-bold text-[#996515]"
                >
                  Expand to 300 km
                </button>
              )}
              {geoInfo.city && (
                <Link
                  href={`/?city=${encodeURIComponent(geoInfo.city)}#quick-brief`}
                  className="gradient-cta inline-flex items-center gap-1 rounded-xl px-4 py-2 text-xs font-bold text-white"
                >
                  Share brief for {geoInfo.city}
                </Link>
              )}
              {!geoInfo.city && selectedCategoryLabel && selectedCategoryLabel !== "All" && (
                <Link
                  href={`/?pkg=${encodeURIComponent(selectedCategoryLabel)}#quick-brief`}
                  className="gradient-cta inline-flex items-center gap-1 rounded-xl px-4 py-2 text-xs font-bold text-white"
                >
                  Request {selectedCategoryLabel} quotes
                </Link>
              )}
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setGeoInfo({ locked: false, city: null });
                  setSelectedSpaceType("All");
                  setMinCapacity(0);
                  setSelectedVendorCategoryId("");
                  setPage(1);
                }}
                className="rounded-xl bg-[#18181B] px-4 py-2 text-xs font-bold text-white"
              >
                Reset Filters
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {sortedPartners.map((partner, idx) => {
                const isVenue = partner.partnerType === "venue";
                return (
                  <div
                    key={`${partner.partnerType}-${partner.id}`}
                    className="card-lift group flex flex-col justify-between overflow-hidden rounded-[1.4rem] border border-ink/10 bg-white shadow-sm"
                  >
                    <div>
                      <Link href={`/browse/${partner.id}`} className="block relative h-52 overflow-hidden bg-slate-100">
                        <img
                          src={partner.image}
                          alt={partner.name}
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = isVenue
                              ? FALLBACK_VENUE_IMAGES[idx % FALLBACK_VENUE_IMAGES.length]
                              : FALLBACK_VENDOR_IMAGES[idx % FALLBACK_VENDOR_IMAGES.length];
                          }}
                          className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                        {/* Prominent Partner Badge */}
                        <span
                          className={`absolute top-3 left-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold shadow-sm backdrop-blur ${
                            isVenue
                              ? "border border-[#D4AF37]/60 bg-[#FFFDF6]/95 text-[#7A540E]"
                              : "bg-ink/90 text-[#F5D77A]"
                          }`}
                        >
                          {isVenue ? <Building2 className="h-3 w-3" /> : <Users className="h-3 w-3" />}
                          {isVenue ? "Venue Partner" : "Vendor Partner"}
                        </span>

                        {partner.rating && (
                          <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-amber-700 shadow-sm">
                            <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                            {partner.rating}
                          </span>
                        )}
                      </Link>

                      <div className="p-5 space-y-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#B8860B]">
                            {isVenue ? partner.spaceType : partner.category}
                          </span>
                          {searchQuery.trim() && (
                            <GeoPill match={partner.geoMatch} distanceKm={partner.distanceKm} />
                          )}
                        </div>

                        <div>
                          <Link href={`/browse/${partner.id}`} className="hover:text-[#B8860B] transition-colors">
                            <h2 title={partner.name} className="font-display text-lg font-bold tracking-tight text-textPrimary leading-snug line-clamp-1">
                              {partner.name}
                            </h2>
                          </Link>
                          <p className="mt-1 flex items-center gap-1 text-xs text-slate-500 font-medium line-clamp-1">
                            <MapPin className="h-3.5 w-3.5 text-[#B8860B] shrink-0" />
                            <span className="truncate">{isVenue ? partner.fullCity : partner.city}</span>
                          </p>
                        </div>

                        {isVenue ? (
                          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#FAF8F5] p-3 text-xs">
                            <div>
                              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">Capacity</span>
                              <span className="font-bold text-[#18181B]">{partner.capacityLabel}</span>
                            </div>
                            <div>
                              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">Tariff</span>
                              <span className="font-bold text-[#B8860B]">{partner.tariff}</span>
                            </div>
                            {partner.power && (
                              <div className="flex items-center gap-1 text-slate-600 pt-1">
                                <Zap className="h-3 w-3 text-amber-600" />
                                <span className="truncate">{partner.power}</span>
                              </div>
                            )}
                            {partner.curfew && (
                              <div className="flex items-center gap-1 text-slate-600 pt-1">
                                <Volume2 className="h-3 w-3 text-slate-500" />
                                <span className="truncate">{partner.curfew}</span>
                              </div>
                            )}
                          </div>
                        ) : (
                          <>
                            <p className="text-xs text-slate-600 leading-relaxed rounded-2xl bg-[#FAF8F5] p-3">
                              {partner.manifest}
                            </p>
                            <div className="flex items-center justify-between text-xs pt-1">
                              <span className="font-bold text-[#18181B]">{partner.pricing}</span>
                              <span className="inline-flex items-center gap-1 font-semibold text-textSecondary">
                                <ShieldCheck className="h-3.5 w-3.5" />
                                4 payment models
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="px-5 pb-5 pt-3 border-t border-slate-100 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setPlanModal({
                            open: true,
                            name: partner.name,
                            type: partner.partnerType,
                            city: partner.city,
                          })
                        }
                        className={`flex-1 rounded-full py-2.5 text-xs font-bold text-white transition ${
                          isVenue ? "gradient-cta" : "bg-[#18181B] hover:bg-slate-800"
                        }`}
                      >
                        Plan with This Partner
                      </button>
                      <ShortlistButton
                        type={partner.partnerType}
                        itemId={partner.id}
                        name={partner.name}
                        city={partner.city}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#E8E2D5] bg-[#FAF8F5] px-3.5 py-2.5 text-xs font-bold text-[#18181B] hover:border-[#B8860B] transition-colors"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {!searchQuery.trim() && partners.length >= page * 12 && (
              <div className="mt-10 text-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-xl border border-[#E8E2D5] bg-white px-6 py-3 text-xs font-bold text-[#18181B] hover:border-[#B8860B] transition-colors disabled:opacity-50"
                >
                  {loadingMore
                    ? "Loading more partners..."
                    : hasSubFilter
                      ? `Load more partners (${sortedPartners.length} matching of ${partners.length} loaded)`
                      : `Load more partners (showing ${partners.length})`}
                </button>
              </div>
            )}
          </>
        )}

        {!loading && !loadError && (
          <p className="mt-10 mb-8 rounded-2xl border border-borderLight bg-white px-4 py-3 text-xs leading-relaxed text-textSecondary">
            Listings are added from details shared by venue and vendor partners. Full tariffs are
            shown only where complete pricing is provided — otherwise you&apos;ll see &ldquo;Price
            on request&rdquo; so you always get an accurate quote. Confirm availability, pricing,
            documents and terms directly with the partner before paying any advance.
          </p>
        )}

        {/* Bottom planning CTA */}
        <div className="relative mt-10 flex flex-col items-center justify-between gap-6 overflow-hidden rounded-[2rem] border border-ink/10 bg-gradient-to-br from-[#FFFDF9] via-background to-[#FBF3DE] p-8 shadow-soft md:flex-row">
          <div className="space-y-2">
            <h3 className="font-display text-xl font-extrabold tracking-tight text-textPrimary sm:text-2xl">
              Want to match partners to your event budget?
            </h3>
            <p className="text-sm text-textSecondary">
              Start your brief on the home page or open the full planning studio.
            </p>
          </div>
          <Link
            href="/app"
            className="gradient-cta inline-flex shrink-0 items-center gap-2 rounded-full px-6 py-3 text-sm font-bold text-white shadow-glow transition"
          >
            <span>Open the planning studio</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}

export default function BrowsePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF8F5]">
          <section className="border-b border-ink/10 bg-background px-4 pb-10 pt-12 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-7xl space-y-3">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-accent-dark">
                Eventalogy Partners
              </p>
              <h1 className="font-display text-4xl font-extrabold tracking-[-0.04em] text-textPrimary sm:text-5xl">
                Browse Partners
              </h1>
              <p className="max-w-2xl text-sm text-textSecondary sm:text-base">
                Browse venue and vendor partners by city and nearby area.
              </p>
            </div>
          </section>
        </div>
      }
    >
      <BrowseContent />
    </Suspense>
  );
}
