import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { db } from "../config/firebase";

// ─── Vendor Search by Service Category ───────────────────────────────────────

export const searchVendorsByServiceTool = tool(
  async ({ serviceCategory, city }) => {
    try {
      // Resolve matching categories (without .limit(1) so duplicate names don't hide canonical cat_*)
      const catSnap = await db.collection("categories")
        .where("active", "==", true)
        .get();

      const lower = serviceCategory.toLowerCase().trim();
      const SERVICE_STOP_WORDS = new Set([
        "and", "or", "the", "for", "with", "full", "pro", "live", "event",
        "events", "services", "service", "production", "setup", "system",
        "concert", "intelligent", "royal", "elite", "premium", "custom", "pa",
      ]);
      const SERVICE_SYNONYMS: Record<string, string[]> = {
        audio: ["audio", "sound", "dj", "music", "acoustic", "speaker", "pa"],
        sound: ["audio", "sound", "dj", "music", "speaker"],
        dj: ["dj", "audio", "sound", "music"],
        lighting: ["light", "lighting", "truss", "led", "rigging"],
        truss: ["truss", "light", "lighting", "rigging", "stage"],
        stage: ["stage", "decor", "truss", "rigging", "mandap"],
        decor: ["decor", "floral", "flower", "mandap", "theme", "styling", "tent"],
        mandap: ["mandap", "decor", "floral", "wedding", "stage"],
        catering: ["cater", "catering", "food", "buffet", "bartend", "chef"],
        photo: ["photo", "photography", "video", "videography", "film", "cinema", "camera"],
        video: ["video", "videography", "photo", "film", "cinema"],
        power: ["power", "generator", "dg", "electric"],
        mehendi: ["mehendi", "mehndi", "henna"],
        makeup: ["makeup", "bridal", "beauty", "hair", "mua"],
      };
      const rawTokens = lower
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 2 && !SERVICE_STOP_WORDS.has(t));
      const keywords = new Set<string>(rawTokens);
      for (const tok of rawTokens) {
        const syns = SERVICE_SYNONYMS[tok];
        if (syns) syns.forEach((s) => keywords.add(s));
      }

      const matchingCatIds = catSnap.docs
        .filter((d) => {
          const name = String(d.data().name || "").toLowerCase();
          const id = d.id.toLowerCase();
          if (name === lower || name.includes(lower) || id.includes(lower)) return true;
          for (const kw of keywords) {
            if (kw.length >= 3 && (name.includes(kw) || id.includes(kw))) return true;
          }
          return false;
        })
        .map((d) => d.id)
        .slice(0, 10);

      // Never drop the category filter and return unrelated random vendors.
      if (matchingCatIds.length === 0) {
        return JSON.stringify({
          message: `No vendor categories matched "${serviceCategory}".`,
        });
      }

      const wantedCity = typeof city === "string" ? city.trim().toLowerCase() : "";
      const locationCity = new Map<string, string>();
      const exactLocationIds = new Set<string>();
      const partialLocationIds = new Set<string>();
      if (wantedCity) {
        const locSnap = await db.collection("locations").where("active", "==", true).get();
        for (const locDoc of locSnap.docs) {
          const ld = locDoc.data() || {};
          const c = String(ld.city ?? "").trim();
          if (!c) continue;
          locationCity.set(locDoc.id, c);
          const lc = c.toLowerCase();
          if (lc === wantedCity) exactLocationIds.add(locDoc.id);
          else if (lc.includes(wantedCity) || wantedCity.includes(lc)) partialLocationIds.add(locDoc.id);
        }
      }
      const matchedLocationIds = exactLocationIds.size ? exactLocationIds : partialLocationIds;
      if (wantedCity && matchedLocationIds.size === 0) {
        return JSON.stringify({ message: `No vendors found for ${serviceCategory} in ${city}.` });
      }

      // Indexed query: status (+ categoryIds + locationId)
      let query: FirebaseFirestore.Query = db.collection("vendors").where("status", "==", "active");
      if (matchingCatIds.length === 1) {
        query = query.where("categoryIds", "array-contains", matchingCatIds[0]);
      } else if (matchingCatIds.length > 1) {
        query = query.where("categoryIds", "array-contains-any", matchingCatIds);
      }
      const locIds = [...matchedLocationIds].slice(0, 10);
      if (locIds.length === 1) query = query.where("locationId", "==", locIds[0]);
      else if (locIds.length > 1) query = query.where("locationId", "in", locIds);

      const snapshot = await query.limit(100).get();

      const vendors = snapshot.docs
        .map(doc => {
          const d = doc.data();
          const resolvedCity = locationCity.get(String(d.locationId ?? "")) || String(d.city ?? "");
          const profileComplete = d.profileComplete === true;
          return {
            vendorId: doc.id,
            name: d.businessName,
            serviceCategory,
            categoryIds: d.categoryIds,
            locationId: d.locationId,
            city: resolvedCity,
            rating: d.rating,
            pricingModel: d.pricingModel,
            description: d.description,
            portfolioImages: d.portfolioImages ?? [],
            sourceVerified: d.verified === true,
            profileComplete,
            qualityStatus: d.qualityStatus || (profileComplete ? "complete" : "partial"),
            verificationLevel: profileComplete ? "verified_complete" : "source_verified_partial",
            verified: d.verified === true && profileComplete,
            missingFields: d.missingFields || [],
          };
        })
        .sort((a, b) => Number(b.profileComplete) - Number(a.profileComplete))
        .slice(0, 25);

      return JSON.stringify(vendors.length > 0 ? vendors : { message: `No vendors found for ${serviceCategory} in ${city ?? "any city"}.` });
    } catch (err: any) {
      return JSON.stringify({ error: `Vendor search failed: ${err.message}` });
    }
  },
  {
    name: "search_vendors_by_service",
    description: "Search vendors in Eventalogy by service category (e.g., Catering, Photography, Decoration) and optionally filter by city.",
    schema: z.object({
      serviceCategory: z.string().describe("The service category name e.g. Catering, Photography, DJ, Decoration"),
      city: z.string().optional().describe("City to filter vendors by"),
    }),
  }
);

// ─── Vendor Detail ────────────────────────────────────────────────────────────

export const getVendorDetailsTool = tool(
  async ({ vendorId }) => {
    try {
      const doc = await db.collection("vendors").doc(vendorId).get();
      if (!doc.exists) return JSON.stringify({ error: `Vendor ${vendorId} not found.` });
      return JSON.stringify({ vendorId: doc.id, ...doc.data() });
    } catch (err: any) {
      return JSON.stringify({ error: `Failed to get vendor: ${err.message}` });
    }
  },
  {
    name: "get_vendor_details",
    description: "Retrieve full details for a specific vendor by their Firestore ID.",
    schema: z.object({ vendorId: z.string().describe("The Firestore document ID of the vendor") }),
  }
);

// ─── Vendor Pricing ───────────────────────────────────────────────────────────

export const getVendorPricingTool = tool(
  async ({ vendorId }) => {
    try {
      const doc = await db.collection("vendors").doc(vendorId).get();
      if (!doc.exists) return JSON.stringify({ error: `Vendor ${vendorId} not found.` });
      const d = doc.data()!;
      return JSON.stringify({
        vendorId,
        name: d.businessName || d.name,
        priceRange: d.priceRange ?? null,
        basePrice: d.basePrice ?? (typeof d.baseDayRatePaise === "number" ? d.baseDayRatePaise / 100 : null),
        pricingModel: d.pricingModel ?? "quote",
        notes: d.pricingNotes ?? null,
      });
    } catch (err: any) {
      return JSON.stringify({ error: `Failed to get vendor pricing: ${err.message}` });
    }
  },
  {
    name: "get_vendor_pricing",
    description: "Get pricing information for a specific vendor.",
    schema: z.object({ vendorId: z.string().describe("The Firestore vendor ID") }),
  }
);
