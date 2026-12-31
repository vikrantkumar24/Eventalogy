import { NextRequest, NextResponse } from "next/server";
import { evaluateGeoMatch, findCityCoord, haversineKm, INDIA_CITY_COORDS } from "@/lib/geoLock";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "https://api.eventalogy.com";

const TEST_LISTING_RE = /\bqa\s*test\b|\btest\s+production\b|\bdummy\s+(?:venue|vendor|partner)\b|\bsmoke\s*test\b/i;

function isPublicQualityListing(item: any): boolean {
  return !TEST_LISTING_RE.test(String(item?.name || ""));
}

function annotateGeo(items: any[], q: string, radiusKm: number, partnerType: "venue" | "vendor") {
  const results: any[] = [];
  for (const item of items) {
    if (!isPublicQualityListing(item)) continue;
    if (!q) {
      results.push({ ...item, partnerType, geoMatch: undefined, distanceKm: null });
      continue;
    }
    const cityText = String(item.city || item.fullCity || "");
    const metaText = `${item.name || ""} ${item.spaceType || ""} ${item.category || ""}`;
    const geo = evaluateGeoMatch(q, cityText, metaText, radiusKm);
    if (geo.match === "none") continue;
    results.push({
      ...item,
      partnerType,
      geoMatch: item.geoMatch || geo.match,
      distanceKm: item.distanceKm !== undefined ? item.distanceKm : geo.distanceKm,
    });
  }
  return results;
}

function sortGeo(items: any[]) {
  const rank = (m?: string) => (m === "exact" ? 0 : m === "text" ? 1 : m === "nearby" ? 2 : 3);
  return items.sort((a, b) => {
    const dr = rank(a.geoMatch) - rank(b.geoMatch);
    if (dr !== 0) return dr;
    const da = typeof a.distanceKm === "number" ? a.distanceKm : 9999;
    const db = typeof b.distanceKm === "number" ? b.distanceKm : 9999;
    if (da !== db) return da - db;
    return Number(Boolean(b.profileComplete)) - Number(Boolean(a.profileComplete));
  });
}

export async function GET(req: NextRequest) {
  const rawTab = req.nextUrl.searchParams.get("tab") || "partners";
  const page = Math.max(1, Number(req.nextUrl.searchParams.get("page")) || 1);
  const limit = Math.min(48, Math.max(6, Number(req.nextUrl.searchParams.get("limit")) || 12));
  const q = (req.nextUrl.searchParams.get("q") || req.nextUrl.searchParams.get("city") || "").trim();
  const radiusKm = Math.min(350, Math.max(20, Number(req.nextUrl.searchParams.get("radiusKm")) || 150));

  const queryCity = findCityCoord(q);

  try {
    // If unified partners tab is requested, fetch both venues & vendors cleanly
    // so it works even before the backend PR #17 is deployed to Cloud Run.
    const wantVenues = rawTab === "partners" || rawTab === "venues" || rawTab === "all";
    const wantVendors = rawTab === "partners" || rawTab === "vendors" || rawTab === "all";
    const upstreamLimit = q ? 48 : limit;

    const makeUrl = (tab: string) => {
      const p = new URLSearchParams();
      p.set("tab", tab);
      p.set("page", String(q ? 1 : page));
      p.set("limit", String(upstreamLimit));
      if (q) p.set("q", q);
      if (req.nextUrl.searchParams.get("city")) p.set("city", req.nextUrl.searchParams.get("city")!);
      p.set("radiusKm", String(radiusKm));
      return `${API_BASE}/api/public/catalog?${p.toString()}`;
    };

    const [vRes, dRes, pkgRes] = await Promise.all([
      wantVenues ? fetch(makeUrl("venues"), { next: { revalidate: 60 } }) : Promise.resolve(null),
      wantVendors ? fetch(makeUrl("vendors"), { next: { revalidate: 60 } }) : Promise.resolve(null),
      rawTab === "all"
        ? fetch(`${API_BASE}/api/public/catalog?tab=all&limit=12`, { next: { revalidate: 60 } })
        : Promise.resolve(null),
    ]);

    const vData = vRes ? await vRes.json().catch(() => null) : null;
    const dData = dRes ? await dRes.json().catch(() => null) : null;
    const pkgData = pkgRes ? await pkgRes.json().catch(() => null) : null;

    if ((vRes && (!vRes.ok || !vData)) && (dRes && (!dRes.ok || !dData))) {
      return NextResponse.json(
        { success: false, error: "Catalog upstream unavailable" },
        { status: 502 }
      );
    }

    const counts = vData?.counts || dData?.counts || { venues: 0, vendors: 0, packages: 0, locations: 0 };
    const rawVenues: any[] = Array.isArray(vData?.venues) ? [...vData.venues] : [];
    const rawVendors: any[] = Array.isArray(dData?.vendors) ? [...dData.vendors] : [];

    // Fallback nearby-city fanout when searching a city before backend PR #17 is deployed
    if (queryCity && rawVenues.length + rawVendors.length < 6) {
      const nearbyCities = INDIA_CITY_COORDS
        .filter((c) => c.city !== queryCity.city)
        .map((c) => ({ ...c, dist: Math.round(haversineKm(queryCity.lat, queryCity.lng, c.lat, c.lng)) }))
        .filter((c) => c.dist <= radiusKm)
        .sort((a, b) => a.dist - b.dist)
        .slice(0, 8);

      const seenV = new Set(rawVenues.map((i) => i.id));
      const seenD = new Set(rawVendors.map((i) => i.id));
      const extraFetches = nearbyCities.flatMap((nc) => {
        const jobs: Promise<void>[] = [];
        if (wantVenues) {
          jobs.push(
            fetch(`${API_BASE}/api/public/catalog?tab=venues&page=1&limit=12&q=${encodeURIComponent(nc.city)}`, { next: { revalidate: 60 } })
              .then((r) => r.json())
              .then((j) => {
                if (Array.isArray(j?.venues)) {
                  for (const item of j.venues) {
                    if (!seenV.has(item.id)) {
                      seenV.add(item.id);
                      rawVenues.push(item);
                    }
                  }
                }
              })
              .catch(() => {})
          );
        }
        if (wantVendors) {
          jobs.push(
            fetch(`${API_BASE}/api/public/catalog?tab=vendors&page=1&limit=12&q=${encodeURIComponent(nc.city)}`, { next: { revalidate: 60 } })
              .then((r) => r.json())
              .then((j) => {
                if (Array.isArray(j?.vendors)) {
                  for (const item of j.vendors) {
                    if (!seenD.has(item.id)) {
                      seenD.add(item.id);
                      rawVendors.push(item);
                    }
                  }
                }
              })
              .catch(() => {})
          );
        }
        return jobs;
      });
      await Promise.all(extraFetches);
    }

    // Apply strict city-first + nearby geo-lock filtering (never leaks faraway cities)
    const geoVenues = sortGeo(annotateGeo(rawVenues, q, radiusKm, "venue"));
    const geoVendors = sortGeo(annotateGeo(rawVendors, q, radiusKm, "vendor"));

    const start = q ? (page - 1) * limit : 0;
    const mergedPartners = sortGeo([...geoVenues, ...geoVendors]);

    const venues = q ? geoVenues.slice(start, start + limit) : geoVenues;
    const vendors = q ? geoVendors.slice(start, start + limit) : geoVendors;
    const partners = q
      ? mergedPartners.slice(start, start + limit)
      : mergedPartners.slice(0, limit * 2);

    return NextResponse.json(
      {
        success: true,
        geoLocked: Boolean(queryCity),
        queryCity: queryCity ? queryCity.city : null,
        radiusKm,
        counts: {
          ...counts,
          partners: Number(counts.venues || 0) + Number(counts.vendors || 0),
        },
        venues,
        vendors,
        partners,
        packages: Array.isArray(pkgData?.packages) ? pkgData.packages : [],
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: "Could not reach catalog API" },
      { status: 502 }
    );
  }
}
