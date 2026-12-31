/**
 * Service planning fee + tier gating (Eventalogy V2 — 31 Dec 2026).
 *
 * Budget tiers follow stud_tier_policy:
 *   Tier 1: < ₹2,00,000
 *   Tier 2: ₹2,00,000 – under ₹5,00,000
 *   Tier 3: ₹5,00,000+
 *
 * Flat one-time planning fee per tier (defaults):
 *   Tier 1: ₹4,999   · 3D mode: none
 *   Tier 2: ₹9,999   · 3D mode: optional
 *   Tier 3: ₹19,999  · 3D mode: included
 *
 * Fees are admin-configurable in Firestore `config/planning_fees`. The planning
 * fee is billed to the client separately — it is never deducted from vendor
 * payouts (vendors receive 100% of the accepted quote).
 */

import { db } from "../config/firebase";
import {
  STUD_TIER_LABELS,
  classifyBudgetTier,
  type StudTier,
} from "./stud_tier_policy";

export type ThreeDMode = "none" | "optional" | "included";

export interface PlanningFeeTierConfig {
  planningFee: number;
  threeDMode: ThreeDMode;
}

export interface PlanningFeesConfig {
  tiers: Record<StudTier, PlanningFeeTierConfig>;
}

export interface PlanningFeeResult {
  tier: StudTier;
  tierName: "Tier 1" | "Tier 2" | "Tier 3";
  tierLabel: string;
  eventValue: number | null;
  planningFee: number;
  currency: "INR";
  threeDMode: ThreeDMode;
  source: "config" | "default";
}

export const PLANNING_FEES_CONFIG_COLLECTION = "config";
export const PLANNING_FEES_CONFIG_DOC = "planning_fees";

export const DEFAULT_PLANNING_FEES: Record<StudTier, PlanningFeeTierConfig> = {
  tier_1: { planningFee: 4999, threeDMode: "none" },
  tier_2: { planningFee: 9999, threeDMode: "optional" },
  tier_3: { planningFee: 19999, threeDMode: "included" },
};

export const DEFAULT_PLANNING_FEES_CONFIG: PlanningFeesConfig = {
  tiers: {
    tier_1: { ...DEFAULT_PLANNING_FEES.tier_1 },
    tier_2: { ...DEFAULT_PLANNING_FEES.tier_2 },
    tier_3: { ...DEFAULT_PLANNING_FEES.tier_3 },
  },
};

const VALID_3D_MODES: ThreeDMode[] = ["none", "optional", "included"];

function validThreeDMode(value: unknown): ThreeDMode | undefined {
  return typeof value === "string" && (VALID_3D_MODES as string[]).includes(value)
    ? (value as ThreeDMode)
    : undefined;
}

/**
 * Normalise a Firestore config doc or partial override into a complete config.
 * Missing or invalid fields fall back to the canonical defaults.
 */
export function normalizePlanningFeesConfig(raw: unknown): PlanningFeesConfig {
  const data = raw && typeof raw === "object" ? (raw as Record<string, any>) : {};
  const tiersRaw =
    data.tiers && typeof data.tiers === "object" ? (data.tiers as Record<string, any>) : data;

  const out: PlanningFeesConfig = {
    tiers: {
      tier_1: { ...DEFAULT_PLANNING_FEES.tier_1 },
      tier_2: { ...DEFAULT_PLANNING_FEES.tier_2 },
      tier_3: { ...DEFAULT_PLANNING_FEES.tier_3 },
    },
  };

  (["tier_1", "tier_2", "tier_3"] as StudTier[]).forEach((tier) => {
    const entry = tiersRaw?.[tier];
    if (entry === undefined || entry === null) return;
    if (typeof entry === "number" || typeof entry === "string") {
      const fee = Number(String(entry).replace(/,/g, ""));
      if (Number.isFinite(fee) && fee >= 0) {
        out.tiers[tier].planningFee = Math.round(fee);
      }
      return;
    }
    if (typeof entry === "object") {
      const fee = Number(entry.planningFee ?? entry.fee);
      if (Number.isFinite(fee) && fee >= 0) {
        out.tiers[tier].planningFee = Math.round(fee);
      }
      const mode = validThreeDMode(entry.threeDMode);
      if (mode) out.tiers[tier].threeDMode = mode;
    }
  });

  return out;
}

/** Firestore-shaped seed document for config/planning_fees. */
export function planningFeesConfigToDoc(): Record<string, any> {
  return {
    configId: PLANNING_FEES_CONFIG_DOC,
    tiers: {
      tier_1: { ...DEFAULT_PLANNING_FEES.tier_1 },
      tier_2: { ...DEFAULT_PLANNING_FEES.tier_2 },
      tier_3: { ...DEFAULT_PLANNING_FEES.tier_3 },
    },
    currency: "INR",
    notes:
      "Flat one-time client planning fee per budget tier. Billed to the client separately; vendors always receive 100% of their accepted quote.",
  };
}

export function parseEventValue(value: unknown): number | undefined {
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 ? value : undefined;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    const numeric = Number(trimmed.replace(/,/g, ""));
    if (Number.isFinite(numeric) && numeric > 0) return numeric;
    const classified = classifyBudgetTier({ budgetStr: trimmed });
    if (classified.classified && classified.budgetInr && classified.budgetInr > 0) {
      return classified.budgetInr;
    }
  }
  return undefined;
}

/**
 * Pure planning fee computation against a supplied config (no I/O).
 */
export function computePlanningFee(
  eventValue: unknown,
  config?: unknown
): PlanningFeeResult {
  const parsed = parseEventValue(eventValue);
  const classification = classifyBudgetTier({
    budgetInr: parsed ?? null,
    ...(typeof eventValue === "string" && parsed === undefined ? { budgetStr: eventValue } : {}),
  });
  const normalized = normalizePlanningFeesConfig(config);
  const tier = classification.tier;
  const tierConfig = normalized.tiers[tier];

  return {
    tier,
    tierName: classification.tierName,
    tierLabel: STUD_TIER_LABELS[tier],
    eventValue: parsed ?? null,
    planningFee: tierConfig.planningFee,
    currency: "INR",
    threeDMode: tierConfig.threeDMode,
    source: config ? "config" : "default",
  };
}

/**
 * Read admin-configured planning fees from Firestore `config/planning_fees`
 * (falls back to defaults when missing or when Firestore is unavailable).
 */
export async function loadPlanningFeesConfig(): Promise<PlanningFeesConfig> {
  try {
    const snap = await db
      .collection(PLANNING_FEES_CONFIG_COLLECTION)
      .doc(PLANNING_FEES_CONFIG_DOC)
      .get();
    if (snap.exists && snap.data()) {
      return normalizePlanningFeesConfig(snap.data());
    }
  } catch {
    // Fall back to defaults on any read failure.
  }
  return normalizePlanningFeesConfig(undefined);
}

/**
 * Resolve the planning fee + 3D mode for a given event value (in rupees).
 * Accepts numbers or strings like "₹2,50,000" / "250000".
 */
export async function getPlanningFee(eventValue: unknown): Promise<PlanningFeeResult> {
  let rawConfig: unknown;
  let hasConfig = false;
  try {
    const snap = await db
      .collection(PLANNING_FEES_CONFIG_COLLECTION)
      .doc(PLANNING_FEES_CONFIG_DOC)
      .get();
    if (snap.exists && snap.data()) {
      rawConfig = snap.data();
      hasConfig = true;
    }
  } catch {
    hasConfig = false;
  }
  return computePlanningFee(eventValue, hasConfig ? rawConfig : undefined);
}

export function planningFeeServiceMetadata() {
  return {
    tiers: DEFAULT_PLANNING_FEES_CONFIG.tiers,
    currency: "INR",
    billing: "Flat one-time planning fee billed to client separately; vendors receive 100% of accepted quote.",
    thresholds: { tier2MinInr: 200000, tier3MinInr: 500000 },
    configPath: `${PLANNING_FEES_CONFIG_COLLECTION}/${PLANNING_FEES_CONFIG_DOC}`,
  };
}
