import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { db } from "../config/firebase";

// ─── Venue Search ─────────────────────────────────────────────────────────────

export const searchVenuesTool = tool(
  async ({ city, minCapacity, maxCapacity, venueType }) => {
    try {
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
        return JSON.stringify({ message: `No venues found matching criteria in ${city}.` });
      }

      // Indexed query: status + verified (+ venueType + locationId + capacity range)
      let query: FirebaseFirestore.Query = db
        .collection("venues")
        .where("status", "==", "active")
        .where("verified", "==", true);
      if (venueType) query = query.where("venueTypeId", "==", venueType);
      const locIds = [...matchedLocationIds].slice(0, 10);
      if (locIds.length === 1) query = query.where("locationId", "==", locIds[0]);
      else if (locIds.length > 1) query = query.where("locationId", "in", locIds);
      // Enforce positive capacity when a minimum guest count is requested so
      // 0-capacity placeholder records do not crowd out real venues.
      const effectiveMinCap =
        minCapacity != null && Number.isFinite(minCapacity) && minCapacity > 0
          ? Math.max(1, Math.floor(minCapacity))
          : 1;
      query = query.where("capacity", ">=", effectiveMinCap);
      if (maxCapacity != null) query = query.where("capacity", "<=", maxCapacity);

      const snapshot = await query.orderBy("capacity", "asc").limit(50).get();

      const venues = snapshot.docs
        .map(doc => {
          const d = doc.data();
          const resolvedCity = locationCity.get(String(d.locationId ?? "")) || String(d.city ?? "");
          const profileComplete = d.profileComplete === true;
          return {
            venueId: doc.id,
            name: d.name,
            locationId: d.locationId,
            city: resolvedCity,
            capacity: Number(d.capacity ?? 0) || 0,
            venueType: d.venueTypeId,
            basePrice: d.priceFrom,
            amenities: d.amenities || [],
            description: d.description,
            sourceVerified: d.verified === true,
            profileComplete,
            qualityStatus: d.qualityStatus || (profileComplete ? "complete" : "partial"),
            verificationLevel: profileComplete ? "verified_complete" : "source_verified_partial",
            verified: d.verified === true && profileComplete,
            missingFields: d.missingFields || [],
          };
        })
        .filter(v => v.capacity >= effectiveMinCap)
        .sort((a, b) => Number(b.profileComplete) - Number(a.profileComplete))
        .slice(0, 20);

      return JSON.stringify(
        venues.length > 0
          ? venues
          : { message: `No venues found matching criteria${wantedCity ? ` in ${city}` : ""}.` }
      );
    } catch (err: any) {
      return JSON.stringify({ error: `Venue search failed: ${err.message}` });
    }
  },
  {
    name: "search_venues",
    description: "Search for venues in Eventalogy by city, capacity range, and venue type. Returns a list of matching venues with capacity and pricing.",
    schema: z.object({
      city: z.string().optional().describe("City name to filter by"),
      minCapacity: z.number().optional().describe("Minimum guest capacity required"),
      maxCapacity: z.number().optional().describe("Maximum guest capacity needed"),
      venueType: z.string().optional().describe("Type of venue e.g. banquet hall, outdoor, hotel"),
    }),
  }
);

// ─── Venue Detail ─────────────────────────────────────────────────────────────

export const getVenueDetailsTool = tool(
  async ({ venueId }) => {
    try {
      const doc = await db.collection("venues").doc(venueId).get();
      if (!doc.exists) return JSON.stringify({ error: `Venue ${venueId} not found.` });
      return JSON.stringify({ venueId: doc.id, ...doc.data() });
    } catch (err: any) {
      return JSON.stringify({ error: `Failed to get venue: ${err.message}` });
    }
  },
  {
    name: "get_venue_details",
    description: "Retrieve full details for a specific venue by its Firestore ID.",
    schema: z.object({ venueId: z.string().describe("The Firestore document ID of the venue") }),
  }
);

// ─── Venue Pricing ────────────────────────────────────────────────────────────

export const getVenuePricingTool = tool(
  async ({ venueId }) => {
    try {
      const doc = await db.collection("venues").doc(venueId).get();
      if (!doc.exists) return JSON.stringify({ error: `Venue ${venueId} not found.` });
      const d = doc.data()!;
      return JSON.stringify({
        venueId,
        name: d.name,
        basePrice: d.basePrice ?? d.priceFrom ?? null,
        priceFrom: d.priceFrom ?? null,
        priceTo: d.priceTo ?? null,
        pricingModel: d.pricingModel ?? "per_event",
        notes: d.pricingNotes ?? null,
      });
    } catch (err: any) {
      return JSON.stringify({ error: `Failed to get venue pricing: ${err.message}` });
    }
  },
  {
    name: "get_venue_pricing",
    description: "Get pricing information for a specific venue.",
    schema: z.object({ venueId: z.string().describe("The Firestore venue ID") }),
  }
);
