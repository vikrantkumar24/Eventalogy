import { db } from "../config/firebase";
import { OFFICIAL_PACKAGES, findOfficialPackage, officialPackageToDoc } from "./official_packages";

export interface PackageSummary {
  packageId: string;
  name: string;
  description: string;
  summary: string;
  price: number;
  priceLabel: string | null;
  currency: string;
  discount: number;
  effectivePrice: number;
  serviceIds: string[];
  servicesCount: number;
  eventTypeId: string | null;
  inclusions: string[];
  benefits: string[];
  tier: string | null;
  tierLabel: string;
  budgetTier: string | null;
  budgetRangeLabel: string | null;
  official: boolean;
  source: string | null;
  active: boolean;
}

function toNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => item !== null && item !== undefined).map((item) => String(item));
}

export function mapPackageData(docId: string, data: Record<string, any>): PackageSummary {
  const price = toNumber(data.price) ?? 0;
  const discountRaw = toNumber(data.discount) ?? 0;
  const discount = discountRaw > 0 ? discountRaw : 0;
  const effectivePrice = Math.max(0, Math.round((price - discount) * 100) / 100);
  const serviceIds = toStringArray(data.serviceIds);
  const inclusionsRaw = toStringArray(data.inclusions ?? data.features);
  const benefitsRaw = toStringArray(data.benefits);
  const inclusions = inclusionsRaw.length > 0 ? inclusionsRaw : benefitsRaw;
  const benefits = benefitsRaw.length > 0 ? benefitsRaw : inclusionsRaw;
  const description = String(data.description ?? data.summary ?? "");

  return {
    packageId: String(data.packageId ?? docId),
    name: String(data.name ?? "Event Package"),
    description,
    summary: String(data.summary ?? description),
    price,
    priceLabel: data.priceLabel ? String(data.priceLabel) : null,
    currency: String(data.currency ?? "INR"),
    discount,
    effectivePrice,
    serviceIds,
    servicesCount: serviceIds.length,
    eventTypeId: data.eventTypeId ? String(data.eventTypeId) : null,
    inclusions,
    benefits,
    tier: data.tier ? String(data.tier) : null,
    tierLabel: data.tierLabel ? String(data.tierLabel) : "",
    budgetTier: data.budgetTier ? String(data.budgetTier) : null,
    budgetRangeLabel: data.budgetRangeLabel ? String(data.budgetRangeLabel) : null,
    official: data.official === true,
    source: data.source ? String(data.source) : null,
    active: data.active !== false,
  };
}

export function toPublicPackage(summary: PackageSummary) {
  return {
    id: summary.packageId,
    packageId: summary.packageId,
    name: summary.name,
    description: summary.description,
    summary: summary.summary,
    price: summary.price,
    priceLabel: summary.priceLabel,
    currency: summary.currency,
    discount: summary.discount,
    effectivePrice: summary.effectivePrice,
    serviceIds: summary.serviceIds,
    servicesCount: summary.servicesCount,
    eventTypeId: summary.eventTypeId,
    inclusions: summary.inclusions,
    benefits: summary.benefits,
    tier: summary.tier,
    tierLabel: summary.tierLabel,
    budgetTier: summary.budgetTier,
    budgetRangeLabel: summary.budgetRangeLabel,
    official: summary.official,
    source: summary.source,
    active: summary.active,
  };
}

function officialSummary(packageId: string): PackageSummary | null {
  const definition = findOfficialPackage(packageId);
  if (!definition) return null;
  return mapPackageData(definition.packageId, officialPackageToDoc(definition));
}

/**
 * List all active packages for the public catalog/checkout selector.
 * Firestore documents take precedence; curated official plans fill any missing
 * IDs so the 3 official plans are always available. Official plans are ordered
 * Essential -> Celebration -> Corporate first, followed by catalog packages.
 */
export async function listPublicPackages(): Promise<PackageSummary[]> {
  const snap = await db.collection("packages").limit(100).get();
  const byId = new Map<string, PackageSummary>();
  for (const doc of snap.docs) {
    byId.set(doc.id, mapPackageData(doc.id, doc.data() as Record<string, any>));
  }
  for (const definition of OFFICIAL_PACKAGES) {
    if (!byId.has(definition.packageId)) {
      byId.set(definition.packageId, officialSummary(definition.packageId)!);
    }
  }

  const officialOrder = new Map(OFFICIAL_PACKAGES.map((pkg, index) => [pkg.packageId, index]));
  return Array.from(byId.values())
    .filter((pkg) => pkg.active)
    .sort((a, b) => {
      const aOrder = officialOrder.has(a.packageId) ? officialOrder.get(a.packageId)! : 1000;
      const bOrder = officialOrder.has(b.packageId) ? officialOrder.get(b.packageId)! : 1000;
      if (aOrder !== bOrder) return aOrder - bOrder;
      return 0;
    });
}

export async function getPublicPackageById(packageId: string): Promise<PackageSummary | null> {
  const doc = await db.collection("packages").doc(packageId).get();
  if (doc.exists) {
    const summary = mapPackageData(doc.id, doc.data() as Record<string, any>);
    return summary.active ? summary : null;
  }
  return officialSummary(packageId);
}

export interface PackageLookupResult {
  package?: PackageSummary;
  error?: string;
  status?: number;
}

export async function lookupPackageForCheckout(
  packageId: string,
  bookingSnapshot?: Record<string, any> | null
): Promise<PackageLookupResult> {
  const doc = await db.collection("packages").doc(packageId).get();
  if (doc.exists) {
    const summary = mapPackageData(doc.id, doc.data() as Record<string, any>);
    if (!summary.active) {
      return { status: 400, error: "Selected package is not active." };
    }
    if (summary.price <= 0 || summary.effectivePrice <= 0) {
      return { status: 400, error: "Selected package does not have a valid price." };
    }
    return { package: summary };
  }

  // Curated official plans remain bookable before the optional seed is applied.
  const official = officialSummary(packageId);
  if (official) {
    if (!official.active) {
      return { status: 400, error: "Selected package is not active." };
    }
    if (official.price > 0 && official.effectivePrice > 0) {
      return { package: official };
    }
  }

  // Fallback to a server-stored snapshot already written on the booking.
  const snapshot = bookingSnapshot?.packageSnapshot;
  if (
    snapshot &&
    typeof snapshot === "object" &&
    (snapshot.packageId === undefined ||
      snapshot.packageId === null ||
      String(snapshot.packageId) === packageId) &&
    snapshot.active !== false
  ) {
    const summary = mapPackageData(packageId, snapshot as Record<string, any>);
    if (summary.price > 0 && summary.effectivePrice > 0) {
      return { package: summary };
    }
  }

  return { status: 404, error: "Package not found." };
}
