import * as express from "express";
import { SystemMessage, HumanMessage } from "@langchain/core/messages";
import { db } from "../config/firebase";
import { getLLMProvider } from "../llm/provider";
import { createRateLimiter } from "../middleware/rateLimit";
import { DesignPreviewShareService } from "../services/design/design_preview_share_service";
import {
  getPublicPackageById,
  listPublicPackages,
  toPublicPackage,
} from "../services/package_catalog";
import { recommendedOfficialPlanForBudget } from "../services/official_packages";
import { classifyBudgetTier } from "../services/stud_tier_policy";
import {
  computePlanningFee,
  loadPlanningFeesConfig,
  parseEventValue,
} from "../services/planning_fee_service";
import { PartnerService } from "../services/partner_service";
import { sendPlatformError } from "../services/platform_v2_common";
import {
  getCatalogComponent,
  listCatalogComponents,
} from "../services/design/design_component_catalog_service";

export const publicRouter = express.Router();

const publicPreviewLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 300,
  message: "Too many preview requests. Try again later.",
});

/**
 * GET /api/public/preview/:token and GET /api/public/preview/:token/:slug
 * Token-gated read-only design preview. Resolves ONLY by token; the slug is
 * cosmetic and never used for lookup. Returns a whitelisted, sanitized plan.
 */
async function handlePublicPreview(req: express.Request, res: express.Response): Promise<void> {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  try {
    const result = await DesignPreviewShareService.getPublicPreview(
      String(req.params.token || "")
    );
    res.json({ success: true, plan: result.plan });
  } catch (err: any) {
    if (err?.status === 404 || err?.code === "DESIGN_PREVIEW_NOT_FOUND") {
      res.status(404).json({
        error: "Preview link is invalid or has expired.",
        code: "DESIGN_PREVIEW_NOT_FOUND",
      });
      return;
    }
    res.status(500).json({ error: "Could not load the preview." });
  }
}

publicRouter.get("/preview/:token", publicPreviewLimiter, handlePublicPreview);
publicRouter.get("/preview/:token/:slug", publicPreviewLimiter, handlePublicPreview);

const ALLOWED_IMAGE_HOSTS = new Set([
  "cdn.venuelook.com",
  "images.unsplash.com",
  "firebasestorage.googleapis.com",
  "storage.googleapis.com",
  "lh3.googleusercontent.com",
  "res.cloudinary.com",
]);

function isAllowedImageHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (ALLOWED_IMAGE_HOSTS.has(host)) return true;
  return host.endsWith(".cloudinary.com") || host.endsWith(".googleusercontent.com");
}

/**
 * GET /api/public/image?url=...
 * CORS-safe image proxy for listing photos served from hosts that do not send
 * browser CORS headers (Flutter Web loads network images with XHR/fetch).
 * Strict host allowlist prevents SSRF.
 */
publicRouter.get("/image", async (req: express.Request, res: express.Response) => {
  try {
    const raw = String(req.query.url || "").trim();
    if (!raw) {
      res.status(400).json({ error: "url is required" });
      return;
    }
    let target: URL;
    try {
      target = new URL(raw);
    } catch {
      res.status(400).json({ error: "Invalid image URL" });
      return;
    }
    if (target.protocol !== "https:" && target.protocol !== "http:") {
      res.status(400).json({ error: "Unsupported image URL" });
      return;
    }
    if (!isAllowedImageHost(target.hostname)) {
      res.status(400).json({ error: "Image host not allowed" });
      return;
    }
    const upstream = await fetch(target.toString(), {
      redirect: "follow",
      signal: AbortSignal.timeout(15000),
      headers: { Accept: "image/*", "User-Agent": "EventalogyImageProxy/1.0" },
    });
    if (!upstream.ok) {
      res.status(502).json({ error: "Image host returned an error" });
      return;
    }
    const contentType = (upstream.headers.get("content-type") || "").toLowerCase();
    if (!contentType.startsWith("image/")) {
      res.status(415).json({ error: "URL is not an image" });
      return;
    }
    const declaredLength = Number(upstream.headers.get("content-length") || 0);
    if (declaredLength > 8 * 1024 * 1024) {
      res.status(413).json({ error: "Image is too large" });
      return;
    }
    const buffer = Buffer.from(await upstream.arrayBuffer());
    if (buffer.byteLength > 8 * 1024 * 1024) {
      res.status(413).json({ error: "Image is too large" });
      return;
    }
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=604800");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(buffer);
  } catch (err: any) {
    res.status(502).json({ error: "Image unavailable" });
  }
});

// Simple in-memory IP rate limiter for public demo/pre-plan endpoints
const demoRateMap = new Map<string, { count: number; resetAt: number }>();

function checkDemoRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = demoRateMap.get(ip);
  if (!entry || entry.resetAt < now) {
    demoRateMap.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 25) return false;
  entry.count++;
  return true;
}

// Cache lookup maps (locations, venueTypes, categories, total counts) for 2 minutes
interface CachedLocationMeta {
  id: string;
  city: string;
  state: string;
  label: string;
  lat: number | null;
  lng: number | null;
}

const INDIA_CITY_COORDS: Array<{ city: string; state: string; lat: number; lng: number }> = [
  { city: "raipur", state: "chhattisgarh", lat: 21.2514, lng: 81.6296 },
  { city: "bhilai", state: "chhattisgarh", lat: 21.1938, lng: 81.3509 },
  { city: "durg", state: "chhattisgarh", lat: 21.1904, lng: 81.2849 },
  { city: "bilaspur", state: "chhattisgarh", lat: 22.0797, lng: 82.1409 },
  { city: "korba", state: "chhattisgarh", lat: 22.3595, lng: 82.7501 },
  { city: "rajnandgaon", state: "chhattisgarh", lat: 21.0972, lng: 81.0372 },
  { city: "jagdalpur", state: "chhattisgarh", lat: 19.0785, lng: 82.0216 },
  { city: "nagpur", state: "maharashtra", lat: 21.1458, lng: 79.0882 },
  { city: "balaghat", state: "madhya pradesh", lat: 21.8129, lng: 80.1838 },
  { city: "jabalpur", state: "madhya pradesh", lat: 23.1815, lng: 79.9864 },
  { city: "umaria", state: "madhya pradesh", lat: 23.5245, lng: 80.8365 },
  { city: "indore", state: "madhya pradesh", lat: 22.7196, lng: 75.8577 },
  { city: "bhopal", state: "madhya pradesh", lat: 23.2599, lng: 77.4126 },
  { city: "mumbai", state: "maharashtra", lat: 19.076, lng: 72.8777 },
  { city: "navi mumbai", state: "maharashtra", lat: 19.033, lng: 73.0297 },
  { city: "thane", state: "maharashtra", lat: 19.2183, lng: 72.9781 },
  { city: "pune", state: "maharashtra", lat: 18.5204, lng: 73.8567 },
  { city: "nashik", state: "maharashtra", lat: 19.9975, lng: 73.7898 },
  { city: "goa", state: "goa", lat: 15.2993, lng: 74.124 },
  { city: "ahmedabad", state: "gujarat", lat: 23.0225, lng: 72.5714 },
  { city: "surat", state: "gujarat", lat: 21.1702, lng: 72.8311 },
  { city: "vadodara", state: "gujarat", lat: 22.3072, lng: 73.1812 },
  { city: "delhi", state: "delhi", lat: 28.6139, lng: 77.209 },
  { city: "new delhi", state: "delhi", lat: 28.6139, lng: 77.209 },
  { city: "noida", state: "uttar pradesh", lat: 28.5355, lng: 77.391 },
  { city: "gurugram", state: "haryana", lat: 28.4595, lng: 77.0266 },
  { city: "gurgaon", state: "haryana", lat: 28.4595, lng: 77.0266 },
  { city: "faridabad", state: "haryana", lat: 28.4089, lng: 77.3178 },
  { city: "ghaziabad", state: "uttar pradesh", lat: 28.6692, lng: 77.4538 },
  { city: "jaipur", state: "rajasthan", lat: 26.9124, lng: 75.7873 },
  { city: "udaipur", state: "rajasthan", lat: 24.5854, lng: 73.7125 },
  { city: "jodhpur", state: "rajasthan", lat: 26.2389, lng: 73.0243 },
  { city: "chandigarh", state: "chandigarh", lat: 30.7333, lng: 76.7794 },
  { city: "lucknow", state: "uttar pradesh", lat: 26.8467, lng: 80.9462 },
  { city: "kanpur", state: "uttar pradesh", lat: 26.4499, lng: 80.3319 },
  { city: "bengaluru", state: "karnataka", lat: 12.9716, lng: 77.5946 },
  { city: "bangalore", state: "karnataka", lat: 12.9716, lng: 77.5946 },
  { city: "hyderabad", state: "telangana", lat: 17.385, lng: 78.4867 },
  { city: "chennai", state: "tamil nadu", lat: 13.0827, lng: 80.2707 },
  { city: "kochi", state: "kerala", lat: 9.9312, lng: 76.2673 },
  { city: "kolkata", state: "west bengal", lat: 22.5726, lng: 88.3639 },
  { city: "bhubaneswar", state: "odisha", lat: 20.2961, lng: 85.8245 },
  { city: "ranchi", state: "jharkhand", lat: 23.3441, lng: 85.3096 },
  { city: "patna", state: "bihar", lat: 25.5941, lng: 85.1376 },
  { city: "guwahati", state: "assam", lat: 26.1445, lng: 91.7362 },
];

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function findCityCoord(text: string) {
  const norm = text.trim().toLowerCase();
  if (!norm) return null;
  const exact = INDIA_CITY_COORDS.find(
    (c) => norm === c.city || norm.startsWith(`${c.city},`) || norm.startsWith(`${c.city} `)
  );
  if (exact) return exact;
  return [...INDIA_CITY_COORDS].sort((a, b) => b.city.length - a.city.length).find((c) => norm.includes(c.city)) || null;
}

let metaCache: {
  expiresAt: number;
  locationMap: Map<string, string>;
  locationRecords: CachedLocationMeta[];
  venueTypeMap: Map<string, string>;
  categoryMap: Map<string, string>;
  counts: { venues: number; vendors: number; packages: number; locations: number };
} | null = null;

async function getCatalogMeta() {
  if (metaCache && metaCache.expiresAt > Date.now()) {
    return metaCache;
  }
  const [locationsSnap, venueTypesSnap, categoriesSnap, venuesCount, vendorsCount, packagesCount] =
    await Promise.all([
      db.collection("locations").where("active", "==", true).limit(800).get(),
      db.collection("venueTypes").limit(50).get(),
      db.collection("categories").limit(50).get(),
      db.collection("venues").where("status", "==", "active").count().get(),
      db.collection("vendors").where("status", "==", "active").count().get(),
      db.collection("packages").count().get(),
    ]);

  const locationMap = new Map<string, string>();
  const locationRecords: CachedLocationMeta[] = [];
  locationsSnap.forEach((doc) => {
    const d = doc.data();
    const city = String(d.city || d.name || "").trim();
    const state = String(d.state || "").trim();
    const label = [city, state].filter(Boolean).join(", ");
    if (label) {
      locationMap.set(doc.id, label);
      const fallbackCoord = findCityCoord(label);
      locationRecords.push({
        id: doc.id,
        city: city.toLowerCase(),
        state: state.toLowerCase(),
        label,
        lat: typeof d.lat === "number" ? d.lat : typeof d.latitude === "number" ? d.latitude : fallbackCoord?.lat ?? null,
        lng: typeof d.lng === "number" ? d.lng : typeof d.longitude === "number" ? d.longitude : fallbackCoord?.lng ?? null,
      });
    }
  });

  const venueTypeMap = new Map<string, string>();
  venueTypesSnap.forEach((doc) => {
    const d = doc.data();
    if (d.name) venueTypeMap.set(doc.id, String(d.name));
  });

  const categoryMap = new Map<string, string>();
  categoriesSnap.forEach((doc) => {
    const d = doc.data();
    if (d.name) categoryMap.set(doc.id, String(d.name));
  });

  metaCache = {
    expiresAt: Date.now() + 2 * 60 * 1000,
    locationMap,
    locationRecords,
    venueTypeMap,
    categoryMap,
    counts: {
      venues: venuesCount.data().count,
      vendors: vendorsCount.data().count,
      packages: packagesCount.data().count,
      locations: locationsSnap.size,
    },
  };
  return metaCache;
}

/** Queries Firestore directly by categoryId (array-contains) so ALL 9k+ vendors are searchable regardless of import order. */
async function fetchVendorsByCategoryId(categoryId: string, maxDocs = 120) {
  if (!categoryId) return [];
  try {
    const snap = await db
      .collection("vendors")
      .where("status", "==", "active")
      .where("categoryIds", "array-contains", categoryId)
      .limit(maxDocs)
      .get();
    return snap.docs;
  } catch (err: any) {
    console.warn(`[PublicCatalog] categoryId+status query fallback for ${categoryId}:`, err?.message || err);
    try {
      const snap = await db
        .collection("vendors")
        .where("categoryIds", "array-contains", categoryId)
        .limit(maxDocs)
        .get();
      return snap.docs;
    } catch {
      return [];
    }
  }
}

/** Fetches a balanced round-robin sample across vendor categories so page 1 isn't 100% one imported category (e.g. Mehendi). */
async function fetchDiversifiedVendors(categoryIds: string[], targetTotal = 48) {
  if (categoryIds.length === 0) {
    return fetchOrderedCollection("vendors", targetTotal).then((s) => s.docs);
  }
  const perCat = Math.max(2, Math.ceil(targetTotal / Math.min(categoryIds.length, 16)));
  const buckets = await Promise.all(
    categoryIds.slice(0, 16).map((catId) => fetchVendorsByCategoryId(catId, perCat))
  );
  const seen = new Set<string>();
  const interleaved: any[] = [];
  const maxLen = Math.max(0, ...buckets.map((b) => b.length));
  for (let i = 0; i < maxLen; i++) {
    for (const bucket of buckets) {
      const doc = bucket[i];
      if (doc && !seen.has(doc.id)) {
        seen.add(doc.id);
        interleaved.push(doc);
      }
    }
  }
  return interleaved;
}

/** Queries Firestore directly by matching locationIds (chunks of 30) so ALL 31k+ venues are searched. */
async function fetchByLocationIds(colName: string, locationIds: string[], maxPerBatch = 40) {
  if (locationIds.length === 0) return [];
  const chunks: string[][] = [];
  for (let i = 0; i < Math.min(locationIds.length, 90); i += 30) {
    chunks.push(locationIds.slice(i, i + 30));
  }
  const snaps = await Promise.all(
    chunks.map((ids) =>
      db
        .collection(colName)
        .where("status", "==", "active")
        .where("locationId", "in", ids)
        .limit(maxPerBatch)
        .get()
        .catch(() => ({ docs: [] as any[] }))
    )
  );
  const seen = new Set<string>();
  const docs: any[] = [];
  for (const snap of snaps) {
    for (const d of snap.docs) {
      if (!seen.has(d.id)) {
        seen.add(d.id);
        docs.push(d);
      }
    }
  }
  return docs;
}

async function fetchOrderedCollection(colName: string, limitCount: number) {
  const isCatalogListing = colName === "venues" || colName === "vendors";
  const base = isCatalogListing
    ? db.collection(colName).where("status", "==", "active")
    : db.collection(colName);
  try {
    return await base.orderBy("createdAt", "desc").limit(limitCount).get();
  } catch (err: any) {
    console.warn(`[PublicCatalog] Indexed orderBy query failed for ${colName}, falling back:`, err?.message || err);
    return await base.limit(limitCount).get();
  }
}

/** Maps a Firestore venue doc to the PII-free public catalog shape. */
function mapPublicVenueDoc(doc: any, meta: any): any | null {
  const d = doc.data() || {};
  const status = String(d.status ?? "active").toLowerCase();
  if (status === "suspended" || status === "inactive") return null;
  const city = meta.locationMap.get(String(d.locationId ?? "")) || String(d.city ?? "India");
  const spaceType = meta.venueTypeMap.get(String(d.venueTypeId ?? "")) || String(d.venueType || "Event Venue");
  return {
    id: doc.id,
    name: String(d.name ?? "Event Venue"),
    description: String(d.description ?? "").slice(0, 240),
    city,
    spaceType,
    capacityPax: typeof d.capacity === "number" ? d.capacity : Number(d.capacity) || null,
    priceFrom: typeof d.priceFrom === "number" ? d.priceFrom : null,
    priceTo: typeof d.priceTo === "number" ? d.priceTo : null,
    priceUnit: d.priceUnit || d.pricingUnit || d.tariffUnit ? String(d.priceUnit || d.pricingUnit || d.tariffUnit) : null,
    rating: typeof d.rating === "number" ? d.rating.toFixed(2) : null,
    reviewCount: typeof d.reviewCount === "number" ? d.reviewCount : null,
    address: d.address ? String(d.address) : null,
    cancellationPolicy: d.cancellationPolicy ? String(d.cancellationPolicy) : null,
    outsideCatering: d.outsideCatering ? String(d.outsideCatering) : null,
    parking: d.parking ? String(d.parking) : null,
    timings: d.timings ? String(d.timings) : null,
    powerBackup: d.powerBackup ? String(d.powerBackup) : null,
    curfew: d.curfew ? String(d.curfew) : null,
    amenities: Array.isArray(d.amenities) ? d.amenities.slice(0, 12).map(String) : [],
    image: Array.isArray(d.images) && d.images[0] ? String(d.images[0]) : null,
    verified: Boolean(d.verified) && d.profileComplete === true,
    sourceVerified: Boolean(d.verified),
    profileComplete: d.profileComplete === true,
    qualityStatus: d.qualityStatus || (d.profileComplete === true ? "complete" : "partial"),
    verificationLevel: d.profileComplete === true ? "verified_complete" : "source_verified_partial",
    missingFields: Array.isArray(d.missingFields) ? d.missingFields : [],
    status,
  };
}

/** Maps a Firestore vendor doc to the PII-free public catalog shape. */
function mapPublicVendorDoc(doc: any, meta: any): any | null {
  const d = doc.data() || {};
  const status = String(d.status ?? "active").toLowerCase();
  if (status === "suspended" || status === "inactive") return null;
  const catIds: string[] = Array.isArray(d.categoryIds) ? d.categoryIds.map(String) : [];
  const category =
    catIds.map((id) => meta.categoryMap.get(id)).find(Boolean) ||
    String(d.category || "Event Production");
  const city = meta.locationMap.get(String(d.locationId ?? "")) || String(d.city ?? "Pan-India");
  return {
    id: doc.id,
    name: String(d.businessName ?? d.name ?? "Event Partner"),
    description: d.description ? String(d.description).slice(0, 420) : "",
    category,
    categoryIds: catIds.slice(0, 10),
    city,
    pricingModel: String(d.pricingModel ?? "package"),
    priceUnit: d.priceUnit || d.pricingUnit ? String(d.priceUnit || d.pricingUnit) : null,
    priceRange: d.priceRange ? String(d.priceRange) : null,
    rating: typeof d.rating === "number" ? d.rating.toFixed(2) : null,
    reviewCount: typeof d.reviewCount === "number" ? d.reviewCount : null,
    cancellationPolicy: d.cancellationPolicy ? String(d.cancellationPolicy) : null,
    advanceTerms: d.advanceTerms ? String(d.advanceTerms) : null,
    verified: Boolean(d.verified) && d.profileComplete === true,
    sourceVerified: Boolean(d.verified),
    profileComplete: d.profileComplete === true,
    qualityStatus: d.qualityStatus || (d.profileComplete === true ? "complete" : "partial"),
    verificationLevel: d.profileComplete === true ? "verified_complete" : "source_verified_partial",
    missingFields: Array.isArray(d.missingFields) ? d.missingFields : [],
    status,
    image: Array.isArray(d.portfolioImages) && d.portfolioImages[0] ? String(d.portfolioImages[0]) : (Array.isArray(d.images) && d.images[0] ? String(d.images[0]) : null),
  };
}

/**
 * GET /api/public/catalog
 * Read-only, PII-free public showcase of venues, vendors, and packages
 * sorted newest-first so newly registered listings appear immediately.
 */
publicRouter.get("/categories", async (_req: express.Request, res: express.Response) => {
  try {
    const meta = await getCatalogMeta();
    const categories = Array.from(meta.categoryMap.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
    res.setHeader("Cache-Control", "public, max-age=120");
    return res.json({ success: true, categories });
  } catch (err: any) {
    console.error("[PublicAPI] /categories error:", err?.message || err);
    return res.status(500).json({ error: "Unable to load categories right now." });
  }
});

publicRouter.get("/catalog", async (req: express.Request, res: express.Response) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(48, Math.max(6, Number(req.query.limit) || 24));
    const q = String(req.query.q || req.query.city || "").trim().toLowerCase();
    const tab = String(req.query.tab || "all");
    const categoryId = String(req.query.categoryId || "").trim();
    const radiusKm = Math.min(350, Math.max(20, Number(req.query.radiusKm) || 150));

    const meta = await getCatalogMeta();
    const queryCoord = q ? findCityCoord(q) : null;

    // Resolve exact + nearby locationIds directly against cached Firestore locations
    const exactLocIds: string[] = [];
    const nearbyLocIds: string[] = [];
    const locDistMap = new Map<string, { match: "exact" | "nearby"; distanceKm: number | null }>();
    if (queryCoord) {
      for (const loc of meta.locationRecords) {
        if (loc.city.includes(queryCoord.city) || loc.label.toLowerCase().includes(queryCoord.city)) {
          exactLocIds.push(loc.id);
          locDistMap.set(loc.id, { match: "exact", distanceKm: 0 });
        } else if (loc.lat !== null && loc.lng !== null) {
          const dist = Math.round(haversineKm(queryCoord.lat, queryCoord.lng, loc.lat, loc.lng));
          if (dist <= radiusKm) {
            nearbyLocIds.push(loc.id);
            locDistMap.set(loc.id, { match: "nearby", distanceKm: dist });
          }
        } else if (loc.state && loc.state === queryCoord.state) {
          nearbyLocIds.push(loc.id);
          locDistMap.set(loc.id, { match: "nearby", distanceKm: null });
        }
      }
    }

    const wantVenues = (tab === "all" || tab === "venues" || tab === "partners") && !(categoryId && tab !== "all");
    const wantVendors = tab === "all" || tab === "vendors" || tab === "partners";
    const fetchLimit = q ? 300 : page * limit;

    const preferredCategoryIds = Array.from(meta.categoryMap.keys());
    const useCategoryQuery = Boolean(categoryId);
    const useDiversifiedVendors = !q && !categoryId && page === 1 && wantVendors;

    const [venuesDocs, vendorsDocs, publicPackages] = await Promise.all([
      !wantVenues
        ? Promise.resolve(null)
        : queryCoord && (exactLocIds.length > 0 || nearbyLocIds.length > 0)
        ? fetchByLocationIds("venues", [...exactLocIds, ...nearbyLocIds], 50)
        : fetchOrderedCollection("venues", fetchLimit).then((s) => s.docs),
      !wantVendors
        ? Promise.resolve(null)
        : useCategoryQuery
        ? fetchVendorsByCategoryId(categoryId, q ? 250 : Math.max(60, page * limit))
        : useDiversifiedVendors
        ? fetchDiversifiedVendors(preferredCategoryIds, Math.max(limit * 2, 48))
        : queryCoord && (exactLocIds.length > 0 || nearbyLocIds.length > 0)
        ? fetchByLocationIds("vendors", [...exactLocIds, ...nearbyLocIds], 50)
        : fetchOrderedCollection("vendors", fetchLimit).then((s) => s.docs),
      tab === "all" ? listPublicPackages() : Promise.resolve(null),
    ]);

    const TEST_LISTING_RE = /\bqa\s*test\b|\btest\s+production\b|\bdummy\s+(?:venue|vendor|partner)\b|\bsmoke\s*test\b/i;
    const annotateAndSort = (items: any[], partnerType: "venue" | "vendor") => {
      let out = items
        .filter((item) => !TEST_LISTING_RE.test(String(item?.name || "")))
        .map((item) => {
        const locId = String(item._locationId || "");
        const mappedGeo = locDistMap.get(locId);
        let geoMatch: "exact" | "nearby" | "text" | "none" = mappedGeo?.match || "exact";
        let distanceKm: number | null = mappedGeo?.distanceKm ?? null;
        if (q && !mappedGeo) {
          const cityNorm = String(item.city || "").toLowerCase();
          if (queryCoord) {
            if (cityNorm.includes(queryCoord.city)) {
              geoMatch = "exact";
              distanceKm = 0;
            } else {
              const itemCoord = findCityCoord(cityNorm);
              if (itemCoord) {
                const dist = Math.round(haversineKm(queryCoord.lat, queryCoord.lng, itemCoord.lat, itemCoord.lng));
                geoMatch = dist <= radiusKm ? "nearby" : "none";
                distanceKm = dist;
              } else if (cityNorm.includes(queryCoord.state)) {
                geoMatch = "nearby";
                distanceKm = null;
              } else {
                geoMatch = "none";
              }
            }
          } else {
            const hay = `${item.name || ""} ${item.city || ""} ${item.spaceType || ""} ${item.category || ""}`.toLowerCase();
            geoMatch = cityNorm.includes(q) ? "exact" : hay.includes(q) ? "text" : "none";
          }
        }
        const { _locationId, ...clean } = item;
        return { ...clean, partnerType, geoMatch, distanceKm };
      });
      if (q) out = out.filter((i) => i.geoMatch !== "none");
      const rank = (m: string) => (m === "exact" ? 0 : m === "text" ? 1 : m === "nearby" ? 2 : 3);
      // Preserve round-robin category diversity when browsing unfiltered page 1
      if (!q && partnerType === "vendor" && useDiversifiedVendors) {
        return out;
      }
      return out.sort((a, b) => {
        const dr = rank(a.geoMatch) - rank(b.geoMatch);
        if (dr !== 0) return dr;
        const da = typeof a.distanceKm === "number" ? a.distanceKm : 9999;
        const db = typeof b.distanceKm === "number" ? b.distanceKm : 9999;
        if (da !== db) return da - db;
        return Number(Boolean(b.profileComplete)) - Number(Boolean(a.profileComplete));
      });
    };

    const start = (page - 1) * limit;
    const allVenues = venuesDocs
      ? annotateAndSort(
          venuesDocs
            .map((doc) => {
              const m = mapPublicVenueDoc(doc, meta);
              return m ? { ...m, _locationId: String(doc.data()?.locationId || "") } : null;
            })
            .filter(Boolean),
          "venue"
        )
      : [];

    let rawVendors = vendorsDocs
      ? annotateAndSort(
          vendorsDocs
            .map((doc) => {
              const m = mapPublicVendorDoc(doc, meta);
              return m ? { ...m, _locationId: String(doc.data()?.locationId || "") } : null;
            })
            .filter(Boolean),
          "vendor"
        )
      : [];
    if (categoryId) {
      rawVendors = rawVendors.filter(
        (v) => Array.isArray(v.categoryIds) && v.categoryIds.includes(categoryId)
      );
    }

    const venues = allVenues.slice(start, start + limit);
    const vendors = rawVendors.slice(start, start + limit);
    const sortByGeo = (a: any, b: any) => {
      const rank = (m: string) => (m === "exact" ? 0 : m === "text" ? 1 : m === "nearby" ? 2 : 3);
      const dr = rank(a.geoMatch) - rank(b.geoMatch);
      if (dr !== 0) return dr;
      const da = typeof a.distanceKm === "number" ? a.distanceKm : 9999;
      const db = typeof b.distanceKm === "number" ? b.distanceKm : 9999;
      if (da !== db) return da - db;
      return Number(Boolean(b.profileComplete)) - Number(Boolean(a.profileComplete));
    };
    const partners =
      tab === "partners"
        ? !q && !categoryId && page === 1
          ? (() => {
              // Interleave venues & diversified vendors so All Partners shows real variety on page 1
              const mixed: any[] = [];
              const maxLen = Math.max(allVenues.length, rawVendors.length);
              for (let i = 0; i < maxLen; i++) {
                if (allVenues[i]) mixed.push(allVenues[i]);
                if (rawVendors[i]) mixed.push(rawVendors[i]);
              }
              return mixed.slice(0, limit);
            })()
          : [...allVenues, ...rawVendors].sort(sortByGeo).slice(start, start + limit)
        : undefined;

    let packages: any[] = [];
    if (publicPackages) {
      const feeConfig = await loadPlanningFeesConfig();
      packages = publicPackages.slice(0, 12).map((summary) => {
        const fee = computePlanningFee(summary.effectivePrice || summary.price, feeConfig);
        return {
          ...toPublicPackage(summary),
          description: summary.description.slice(0, 220),
          price: summary.price > 0 ? summary.price : null,
          planningFee: fee.planningFee,
          threeDMode: fee.threeDMode,
          planningTier: fee.tier,
        };
      });
    }

    res.setHeader("Cache-Control", "public, max-age=60, s-maxage=60");
    res.json({
      success: true,
      page,
      limit,
      geoLocked: Boolean(queryCoord),
      queryCity: queryCoord ? queryCoord.city : null,
      radiusKm,
      counts: {
        ...meta.counts,
        partners: meta.counts.venues + meta.counts.vendors,
      },
      venues,
      vendors,
      ...(partners ? { partners } : {}),
      packages,
    });
  } catch (err: any) {
    console.error("[PublicCatalog] Error fetching public catalog:", err?.message);
    res.status(500).json({ success: false, error: "Catalog temporarily unavailable" });
  }
});

/**
 * GET /api/public/partners/suggestions
 * Public suggestions of partner-vetted vendors/venues. ONLY records with
 * approvalStatus="approved" AND verified=true AND status="active" are returned
 * — scraped/unapproved/partial vendor records never appear.
 */
publicRouter.get("/partners/suggestions", async (req: express.Request, res: express.Response) => {
  try {
    const result = await PartnerService.listPublicSuggestions({
      type: typeof req.query.type === "string" ? req.query.type : undefined,
      city: typeof req.query.city === "string" ? req.query.city : undefined,
      categoryId: typeof req.query.categoryId === "string" ? req.query.categoryId : undefined,
      q: typeof req.query.q === "string" ? req.query.q : undefined,
      minCapacity:
        req.query.minCapacity !== undefined && req.query.minCapacity !== ""
          ? Number(req.query.minCapacity)
          : undefined,
      maxBudget:
        req.query.maxBudget !== undefined && req.query.maxBudget !== ""
          ? Number(req.query.maxBudget)
          : undefined,
      limit: req.query.limit !== undefined ? Number(req.query.limit) : undefined,
    });
    res.setHeader("Cache-Control", "public, max-age=30, s-maxage=60");
    return res.json({ success: true, items: result.items });
  } catch (err: any) {
    return sendPlatformError(res, err, "Could not load partner suggestions.");
  }
});

/**
 * GET /api/public/packages
 * Public list of active event packages available for package checkout.
 * Includes planningFee + threeDMode computed from the package price or an
 * optional ?eventValue= override.
 */
publicRouter.get("/packages", async (req: express.Request, res: express.Response) => {
  try {
    const eventValueParam =
      typeof req.query.eventValue === "string" ? req.query.eventValue.trim() : "";
    const eventValueOverride = eventValueParam ? parseEventValue(eventValueParam) : undefined;
    if (eventValueParam && eventValueOverride === undefined) {
      return res.status(400).json({ success: false, error: "eventValue must be a positive number (INR)." });
    }
    const feeConfig = await loadPlanningFeesConfig();
    const packages = (await listPublicPackages()).map((pkg) => {
      const basis = eventValueOverride ?? (pkg.effectivePrice || pkg.price);
      const fee = computePlanningFee(basis, feeConfig);
      return {
        ...toPublicPackage(pkg),
        planningFee: fee.planningFee,
        threeDMode: fee.threeDMode,
        planningTier: fee.tier,
      };
    });
    res.setHeader("Cache-Control", "public, max-age=60, s-maxage=60");
    return res.json({ success: true, packages });
  } catch (err: any) {
    console.error("[PublicPackages] list error:", err?.message || err);
    return res.status(500).json({ success: false, error: "Packages temporarily unavailable" });
  }
});

/**
 * GET /api/public/packages/:packageId
 * Public detail lookup for a single active package.
 */
publicRouter.get("/packages/:packageId", async (req: express.Request, res: express.Response) => {
  try {
    const packageId = String(req.params.packageId || "").trim();
    if (!packageId) {
      return res.status(400).json({ success: false, error: "Package id is required." });
    }
    const summary = await getPublicPackageById(packageId);
    if (!summary) {
      return res.status(404).json({ success: false, error: "Package not found." });
    }
    const eventValueParam =
      typeof req.query.eventValue === "string" ? req.query.eventValue.trim() : "";
    const eventValueOverride = eventValueParam ? parseEventValue(eventValueParam) : undefined;
    if (eventValueParam && eventValueOverride === undefined) {
      return res.status(400).json({ success: false, error: "eventValue must be a positive number (INR)." });
    }
    const feeConfig = await loadPlanningFeesConfig();
    const fee = computePlanningFee(
      eventValueOverride ?? (summary.effectivePrice || summary.price),
      feeConfig
    );
    res.setHeader("Cache-Control", "public, max-age=60, s-maxage=60");
    return res.json({
      success: true,
      package: {
        ...toPublicPackage(summary),
        planningFee: fee.planningFee,
        threeDMode: fee.threeDMode,
        planningTier: fee.tier,
      },
    });
  } catch (err: any) {
    console.error("[PublicPackages] detail error:", err?.message || err);
    return res.status(500).json({ success: false, error: "Package temporarily unavailable" });
  }
});

/**
 * GET /api/public/components/catalog
 * Public 3D design component catalog. Active components only.
 * Query: category, q, limit (default 200, max 500); includeInactive is ignored
 * because public responses never expose inactive components.
 * Response: { success:true, components:[...], total, categories:[...] }.
 */
publicRouter.get("/components/catalog", async (req: express.Request, res: express.Response) => {
  try {
    const result = await listCatalogComponents({
      category: typeof req.query.category === "string" ? req.query.category : undefined,
      q: typeof req.query.q === "string" ? req.query.q : undefined,
      limit: typeof req.query.limit === "string" ? req.query.limit : undefined,
    });
    res.setHeader("Cache-Control", "public, max-age=120, s-maxage=300, stale-while-revalidate=600");
    res.json({ success: true, ...result });
  } catch (err: any) {
    console.error("[PublicComponents] Catalog error:", err?.message);
    res.status(500).json({ success: false, error: "Component catalog temporarily unavailable." });
  }
});

/**
 * GET /api/public/components/catalog/:componentId
 * Single active component. Inactive/missing components return 404.
 */
publicRouter.get("/components/catalog/:componentId", async (req: express.Request, res: express.Response) => {
  try {
    const component = await getCatalogComponent(String(req.params.componentId || ""));
    if (!component) {
      res.status(404).json({ success: false, error: "Component not found.", code: "COMPONENT_NOT_FOUND" });
      return;
    }
    res.setHeader("Cache-Control", "public, max-age=120, s-maxage=300, stale-while-revalidate=600");
    res.json({ success: true, component });
  } catch (err: any) {
    console.error("[PublicComponents] Detail error:", err?.message);
    res.status(500).json({ success: false, error: "Component temporarily unavailable." });
  }
});

/**
 * GET /api/public/catalog/:id
 * Public, PII-free detail lookup for a single venue or vendor listing.
 */
publicRouter.get("/catalog/:id", async (req: express.Request, res: express.Response) => {
  try {
    const id = String(req.params.id || "").trim();
    if (!id) {
      res.status(400).json({ success: false, error: "Listing id is required." });
      return;
    }
    const meta = await getCatalogMeta();
    const [venueSnap, vendorSnap] = await Promise.all([
      db.collection("venues").doc(id).get(),
      db.collection("vendors").doc(id).get(),
    ]);
    // mapPublicVenueDoc / mapPublicVendorDoc hide suspended + inactive listings automatically.
    if (venueSnap.exists) {
      const venue = mapPublicVenueDoc(venueSnap, meta);
      if (!venue) {
        res.status(404).json({ success: false, error: "Listing not found." });
        return;
      }
      res.setHeader("Cache-Control", "public, max-age=60, s-maxage=60");
      res.json({ success: true, type: "venue", venue });
      return;
    }
    if (vendorSnap.exists) {
      const vendor = mapPublicVendorDoc(vendorSnap, meta);
      if (!vendor) {
        res.status(404).json({ success: false, error: "Listing not found." });
        return;
      }
      res.setHeader("Cache-Control", "public, max-age=60, s-maxage=60");
      res.json({ success: true, type: "vendor", vendor });
      return;
    }
    res.status(404).json({ success: false, error: "Listing not found." });
  } catch (err: any) {
    console.error("[PublicCatalog] Error fetching listing detail:", err?.message);
    res.status(500).json({ success: false, error: "Listing temporarily unavailable" });
  }
});

/**
 * POST /api/public/demo-chat
 * Lightweight, rate-limited live concierge endpoint for the website preview.
 */
publicRouter.post("/demo-chat", async (req: express.Request, res: express.Response) => {
  const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "unknown").split(",")[0].trim();
  if (!checkDemoRateLimit(ip)) {
    res.status(429).json({ success: false, error: "Demo rate limit reached. Please sign in to the Web App to continue." });
    return;
  }

  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!message || message.length > 600) {
    res.status(400).json({ success: false, error: "Please enter a brief event description (max 600 characters)." });
    return;
  }

  try {
    const meta = await getCatalogMeta();
    const llm = getLLMProvider({ role: "chat", temperature: 0.35 });

    const systemPrompt = `You are the Eventalogy Event Concierge on the Eventalogy website.
We have ${meta.counts.venues.toLocaleString("en-IN")} verified venues and ${meta.counts.vendors.toLocaleString("en-IN")} verified production vendors across ${meta.counts.locations} Indian cities.
Respond concisely in 2-3 sentences with a helpful, human, luxury-hospitality tone, summarizing the recommended venue tier, core production needs, and flexible payment options (80-20, 30-50-20, 50-50, or 100% at once). Then ask 1 clarifying follow-up question (like target date or city/vibe).`;

    const aiMsg = await llm.invoke([
      new SystemMessage(systemPrompt),
      new HumanMessage(message),
    ]);

    const replyText =
      typeof aiMsg.content === "string"
        ? aiMsg.content
        : Array.isArray(aiMsg.content)
        ? aiMsg.content.map((c: any) => c?.text || "").join(" ").trim()
        : "I've noted your event requirements and prepared an initial shortlist from our verified venues and production partners. Could you share your target date and preferred city?";

    res.json({
      success: true,
      reply: replyText,
      counts: meta.counts,
    });
  } catch (err: any) {
    console.error("[PublicDemoChat] Error:", err?.message);
    res.status(500).json({
      success: false,
      error: "Concierge is temporarily busy. Please try again or open the Web App.",
    });
  }
});

/**
 * POST /api/public/pre-plan
 * OpenAPI / ChatGPT / Gemini / Claude / Grok action endpoint.
 * Accepts structured event parameters and returns a pre-plan, shortlisted
 * venues/vendors, indicative budget split, and a deep-link into Eventalogy Web App.
 */
publicRouter.post("/pre-plan", async (req: express.Request, res: express.Response) => {
  const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "unknown").split(",")[0].trim();
  if (!checkDemoRateLimit(ip)) {
    res.status(429).json({ success: false, error: "Rate limit reached." });
    return;
  }

  const eventType = String(req.body?.eventType || "Celebration").trim();
  const city = String(req.body?.city || "India").trim();
  const guestCount = Math.max(10, Number(req.body?.guestCount) || 150);
  const budgetInr = Number(req.body?.budgetInr) || 350000;
  const selectedVenueOrVendor = req.body?.selectedItem ? String(req.body.selectedItem).trim() : null;

  try {
    const meta = await getCatalogMeta();
    const cityLower = city.toLowerCase();
    const venuesSnap = await fetchOrderedCollection("venues", 120);
    const matchingVenues = venuesSnap.docs
      .map((doc) => {
        const d = doc.data();
        const status = String(d.status ?? "active").toLowerCase();
        if (status === "suspended" || status === "inactive") return null;
        const vCity = meta.locationMap.get(String(d.locationId ?? "")) || String(d.city ?? "India");
        return {
          id: doc.id,
          name: String(d.name ?? "Verified Venue"),
          city: vCity,
          capacity: typeof d.capacity === "number" ? d.capacity : Number(d.capacity) || 300,
          priceFrom: typeof d.priceFrom === "number" ? d.priceFrom : null,
        };
      })
      .filter((v): v is NonNullable<typeof v> => Boolean(v))
      .filter((v) => !city || cityLower === "india" || v.city.toLowerCase().includes(cityLower))
      .slice(0, 5);

    const tierClassification = classifyBudgetTier({ budgetInr });

    const briefParam = encodeURIComponent(
      `Plan a ${guestCount}-guest ${eventType} in ${city} with budget INR ${budgetInr.toLocaleString("en-IN")}${
        selectedVenueOrVendor ? ` featuring ${selectedVenueOrVendor}` : ""
      }`
    );
    const recommendedPlan = recommendedOfficialPlanForBudget(budgetInr);

    res.json({
      success: true,
      platform: "Eventalogy",
      summary: {
        eventType,
        city,
        guestCount,
        budgetInr,
        selectedItem: selectedVenueOrVendor,
      },
      recommendedPlanId: recommendedPlan.packageId,
      recommendedPlanName: recommendedPlan.name,
      recommendedTier: `${recommendedPlan.name} (${recommendedPlan.priceLabel})`,
      recommendedBudgetTier: recommendedPlan.budgetTier,
      recommendedBudgetRange: recommendedPlan.budgetRangeLabel,
      budgetTier: tierClassification.tier,
      tierName: tierClassification.tierName,
      tierLabel: tierClassification.tierLabel,
      activeAgentCount: tierClassification.activeAgentCount,
      activeAgents: tierClassification.activeAgents,
      officialPlans: [
        { packageId: "plan-essential", name: "Essential", budgetRange: "Under ?2L", priceLabel: "From ?49,000" },
        { packageId: "plan-celebration", name: "Celebration", budgetRange: "?2L??5L", priceLabel: "From ?1,49,000" },
        { packageId: "plan-corporate", name: "Corporate", budgetRange: "?5L+", priceLabel: "From ?2,25,000" },
      ],
      indicativeSplitInr: {
        venueAndHospitality: Math.round(budgetInr * 0.45),
        productionAvAndDecor: Math.round(budgetInr * 0.35),
        powerLogisticsAndContingency: Math.round(budgetInr * 0.2),
      },
      paymentModels: ["80-20", "30-50-20", "50-50", "100% at once"],
      escrowSchedule: "Flexible checkout schedules: 80-20, 30-50-20, 50-50, or 100% at once",
      shortlistedVenues: matchingVenues,
      totalInventory: meta.counts,
      continueInEventalogyUrl: `https://eventology-website.vercel.app/app?brief=${briefParam}`,
    });
  } catch (err: any) {
    console.error("[PublicPrePlan] Error:", err?.message);
    res.status(500).json({ success: false, error: "Could not generate pre-plan" });
  }
});

/**
 * GET /api/public/openapi.json
 * OpenAPI 3.1 schema for ChatGPT Custom GPTs, Gemini Extensions, and AI Agents.
 */
publicRouter.get("/openapi.json", (_req: express.Request, res: express.Response) => {
  res.json({
    openapi: "3.1.0",
    info: {
      title: "Eventalogy Public Event Planning & Venue Discovery API",
      version: "1.0.0",
      description:
        "Search verified Indian event venues, production vendors, and packages, and generate pre-plans with flexible payment options (80-20, 30-50-20, 50-50, or 100% at once).",
    },
    servers: [{ url: "https://eventology-backend-kffn.onrender.com" }],
    paths: {
      "/api/public/catalog": {
        get: {
          operationId: "searchEventalogyCatalog",
          summary: "Search verified venues, vendors, and packages across India",
          parameters: [
            { name: "tab", in: "query", schema: { type: "string", enum: ["venues", "vendors", "all"] } },
            { name: "q", in: "query", schema: { type: "string" }, description: "City, venue name, or service keyword" },
            { name: "page", in: "query", schema: { type: "integer", default: 1 } },
            { name: "limit", in: "query", schema: { type: "integer", default: 12 } },
          ],
          responses: {
            "200": { description: "List of matching venues, vendors, and total counts" },
          },
        },
      },
      "/api/public/pre-plan": {
        post: {
          operationId: "createEventPrePlan",
          summary: "Generate an Indian event pre-plan, budget split, venue shortlist, and Eventalogy booking link",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    eventType: { type: "string", example: "Corporate Summit" },
                    city: { type: "string", example: "Bengaluru" },
                    guestCount: { type: "integer", example: 200 },
                    budgetInr: { type: "number", example: 350000 },
                    selectedItem: { type: "string" },
                  },
                  required: ["eventType", "city", "guestCount"],
                },
              },
            },
          },
          responses: {
            "200": { description: "Structured pre-plan and Eventalogy Studio handoff URL" },
          },
        },
      },
    },
  });
});
