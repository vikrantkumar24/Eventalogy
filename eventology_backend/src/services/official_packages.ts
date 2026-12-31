/**
 * Curated official Eventalogy plans.
 *
 * Prices and inclusion themes mirror the public website PACKAGES_CATALOG
 * (Essential From ₹49,000, Celebration From ₹1,49,000, Corporate From ₹2,25,000)
 * and map to the three architecture budget tiers:
 *   Tier 1 (Under ₹2L)      -> Essential
 *   Tier 2 (₹2L–₹5L)        -> Celebration
 *   Tier 3 (₹5L+)           -> Corporate
 *
 * These definitions are a server-side fallback so public package endpoints and
 * checkout work before the optional Firestore seed script is applied. When a
 * matching Firestore packages/{packageId} document exists, Firestore wins.
 */

export interface OfficialPackageDefinition {
  packageId: string;
  name: string;
  tier: "essential" | "celebration" | "corporate";
  budgetTier: "tier_1" | "tier_2" | "tier_3";
  budgetRangeLabel: string;
  tierLabel: string;
  summary: string;
  price: number;
  priceLabel: string;
  currency: "INR";
  discount: number;
  serviceIds: string[];
  eventTypeId: string | null;
  inclusions: string[];
  active: boolean;
  official: boolean;
  source: "official_plan";
}

export const OFFICIAL_PACKAGES: OfficialPackageDefinition[] = [
  {
    packageId: "plan-essential",
    name: "Essential",
    tier: "essential",
    budgetTier: "tier_1",
    budgetRangeLabel: "Under ₹2L",
    tierLabel: "Intimate Gatherings • 50–120 Guests",
    summary:
      "Ideal for birthdays, house parties, and intimate family functions with decor and sound partners.",
    price: 49000,
    priceLabel: "From ₹49,000",
    currency: "INR",
    discount: 0,
    serviceIds: [
      "srv_wedding_planning",
      "srv_mandap_stage_decor",
      "srv_dj_sound_lighting",
    ],
    eventTypeId: "et_birthday",
    inclusions: [
      "Banquet or lawn shortlisting in your city",
      "Custom floral backdrop & warm ambient lighting",
      "Clean PA sound system & cordless mics",
      "Dedicated coordinator & flexible payment options (80-20, 30-50-20, 50-50, 100% at once)",
    ],
    active: true,
    official: true,
    source: "official_plan",
  },
  {
    packageId: "plan-celebration",
    name: "Celebration",
    tier: "celebration",
    budgetTier: "tier_2",
    budgetRangeLabel: "₹2L–₹5L",
    tierLabel: "Weddings, Sangeet & Fests • 150–350 Guests",
    summary:
      "Complete stage, decor, sound, and hospitality coordination built for Indian celebrations.",
    price: 149000,
    priceLabel: "From ₹1,49,000",
    currency: "INR",
    discount: 0,
    serviceIds: [
      "srv_wedding_planning",
      "srv_mandap_stage_decor",
      "srv_dj_sound_lighting",
      "srv_buffet_catering",
    ],
    eventTypeId: "et_engagement_sangeet",
    inclusions: [
      "Curated venue matching with power & curfew checks",
      "Stage, mandap or thematic decor architecture",
      "Line-array sound, truss lighting & silent DG backup",
      "On-site production lead & server-verified milestone payments",
    ],
    active: true,
    official: true,
    source: "official_plan",
  },
  {
    packageId: "plan-corporate",
    name: "Corporate",
    tier: "corporate",
    budgetTier: "tier_3",
    budgetRangeLabel: "₹5L+",
    tierLabel: "Summits, Launches & Offsites • 100–400 Guests",
    summary:
      "Structured AV, seating, and venue execution for conferences, college fests, and brand events.",
    price: 225000,
    priceLabel: "From ₹2,25,000",
    currency: "INR",
    discount: 0,
    serviceIds: [
      "srv_mice_conference",
      "srv_dj_sound_lighting",
      "srv_ar_vr_content",
      "srv_event_manpower",
    ],
    eventTypeId: "et_corporate_conference",
    inclusions: [
      "Conference hall or auditorium sourcing & hold",
      "LED backdrop screen, stage audio & wireless mics",
      "NBC 2016 egress & electrical load pre-screening",
      "Itemised billing & flexible milestone payments",
    ],
    active: true,
    official: true,
    source: "official_plan",
  },
];

export const OFFICIAL_PACKAGE_IDS: string[] = OFFICIAL_PACKAGES.map((p) => p.packageId);

export function findOfficialPackage(packageId: string): OfficialPackageDefinition | undefined {
  return OFFICIAL_PACKAGES.find((pkg) => pkg.packageId === packageId);
}

/**
 * Convert a curated plan definition into the Firestore packages document shape.
 */
export function officialPackageToDoc(
  definition: OfficialPackageDefinition
): Record<string, any> {
  return {
    packageId: definition.packageId,
    name: definition.name,
    description: definition.summary,
    summary: definition.summary,
    price: definition.price,
    priceLabel: definition.priceLabel,
    currency: definition.currency,
    discount: definition.discount,
    serviceIds: definition.serviceIds,
    eventTypeId: definition.eventTypeId,
    tier: definition.tier,
    tierLabel: definition.tierLabel,
    budgetTier: definition.budgetTier,
    budgetRangeLabel: definition.budgetRangeLabel,
    inclusions: definition.inclusions,
    benefits: definition.inclusions,
    active: definition.active,
    official: definition.official,
    source: definition.source,
  };
}

/**
 * Map a budget amount (INR) to the matching architecture tier plan.
 */
export function recommendedOfficialPlanForBudget(budgetInr: number): OfficialPackageDefinition {
  if (budgetInr < 200000) return OFFICIAL_PACKAGES[0];
  if (budgetInr < 500000) return OFFICIAL_PACKAGES[1];
  return OFFICIAL_PACKAGES[2];
}
