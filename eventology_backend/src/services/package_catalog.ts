import { db } from "../config/firebase";

export interface PackageSummary {
  packageId: string;
  name: string;
  description: string;
  price: number;
  discount: number;
  effectivePrice: number;
  serviceIds: string[];
  servicesCount: number;
  eventTypeId: string | null;
  inclusions: string[];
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
  const inclusions = toStringArray(data.inclusions ?? data.features);

  return {
    packageId: String(data.packageId ?? docId),
    name: String(data.name ?? "Event Package"),
    description: String(data.description ?? ""),
    price,
    discount,
    effectivePrice,
    serviceIds,
    servicesCount: serviceIds.length,
    eventTypeId: data.eventTypeId ? String(data.eventTypeId) : null,
    inclusions,
    active: data.active !== false,
  };
}

export function toPublicPackage(summary: PackageSummary) {
  return {
    id: summary.packageId,
    packageId: summary.packageId,
    name: summary.name,
    description: summary.description,
    price: summary.price,
    discount: summary.discount,
    effectivePrice: summary.effectivePrice,
    serviceIds: summary.serviceIds,
    servicesCount: summary.servicesCount,
    eventTypeId: summary.eventTypeId,
    inclusions: summary.inclusions,
    active: summary.active,
  };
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
