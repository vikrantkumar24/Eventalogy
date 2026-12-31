/**
 * Safe idempotent seed for Eventalogy Platform V2 (31 Dec 2026).
 *
 * - Adds the 4 missing VL-01 active categories (only if absent; existing or
 *   inactive categories are NEVER touched):
 *     cat_legal_licensing   Legal & Licensing
 *     cat_digital_marketing Digital Marketing
 *     cat_props_costumes    Props & Costumes
 *     cat_sfx_fireworks     SFX & Fireworks
 * - Seeds `config/planning_fees` defaults (Tier1 ₹4,999, Tier2 ₹9,999,
 *   Tier3 ₹19,999) without overwriting any admin-configured values.
 *
 * Default mode is a dry run (no Firestore reads or writes). Pass --apply to
 * write. Existing createdAt values are preserved.
 */

import { Timestamp } from "firebase-admin/firestore";
import { db } from "../config/firebase";
import { asRecord } from "../services/platform_v2_common";
import {
  DEFAULT_PLANNING_FEES,
  PLANNING_FEES_CONFIG_COLLECTION,
  PLANNING_FEES_CONFIG_DOC,
  planningFeesConfigToDoc,
  type ThreeDMode,
} from "../services/planning_fee_service";

export interface PlatformV2CategorySeed {
  categoryId: string;
  name: string;
  description: string;
  icon: string;
}

export const PLATFORM_V2_CATEGORIES: PlatformV2CategorySeed[] = [
  {
    categoryId: "cat_legal_licensing",
    name: "Legal & Licensing",
    description: "Legal, permits, licensing and compliance support for events",
    icon: "gavel",
  },
  {
    categoryId: "cat_digital_marketing",
    name: "Digital Marketing",
    description: "Digital marketing, social media and campaign services",
    icon: "campaign",
  },
  {
    categoryId: "cat_props_costumes",
    name: "Props & Costumes",
    description: "Props, costumes and styling for events and productions",
    icon: "theater_comedy",
  },
  {
    categoryId: "cat_sfx_fireworks",
    name: "SFX & Fireworks",
    description: "Special effects and fireworks displays",
    icon: "auto_awesome",
  },
];

export interface PlatformV2SeedReport {
  apply: boolean;
  categories: Array<{
    categoryId: string;
    name: string;
    action: "would_create" | "created" | "exists";
  }>;
  planningFees: {
    action: "would_create" | "created" | "merged" | "exists";
    path: string;
    tiers: Record<string, { planningFee: number; threeDMode: ThreeDMode }>;
  };
  applied: boolean;
}

const VALID_MODES: ThreeDMode[] = ["none", "optional", "included"];

export async function seedPlatformV2(options: { apply: boolean }): Promise<PlatformV2SeedReport> {
  const apply = options.apply === true;
  const report: PlatformV2SeedReport = {
    apply,
    categories: [],
    planningFees: {
      action: apply ? "exists" : "would_create",
      path: `${PLANNING_FEES_CONFIG_COLLECTION}/${PLANNING_FEES_CONFIG_DOC}`,
      tiers: {
        tier_1: { ...DEFAULT_PLANNING_FEES.tier_1 },
        tier_2: { ...DEFAULT_PLANNING_FEES.tier_2 },
        tier_3: { ...DEFAULT_PLANNING_FEES.tier_3 },
      },
    },
    applied: false,
  };

  if (!apply) {
    // Dry-run: no Firestore reads or writes at all.
    for (const cat of PLATFORM_V2_CATEGORIES) {
      report.categories.push({
        categoryId: cat.categoryId,
        name: cat.name,
        action: "would_create",
      });
      console.log(
        `[dry-run] categories/${cat.categoryId} "${cat.name}" — would create if missing (existing/inactive untouched)`
      );
    }
    console.log(
      `[dry-run] ${PLANNING_FEES_CONFIG_COLLECTION}/${PLANNING_FEES_CONFIG_DOC} — would seed defaults ` +
        `(Tier1 ₹${DEFAULT_PLANNING_FEES.tier_1.planningFee}, Tier2 ₹${DEFAULT_PLANNING_FEES.tier_2.planningFee}, Tier3 ₹${DEFAULT_PLANNING_FEES.tier_3.planningFee}) without overwriting existing values`
    );
    console.log("Dry run only — no Firestore reads/writes. Re-run with --apply to seed Platform V2.");
    return report;
  }

  const now = Timestamp.now();
  const nowIso = now.toDate().toISOString();

  // 1. Categories — add only when the exact doc id is missing.
  for (const cat of PLATFORM_V2_CATEGORIES) {
    const ref = db.collection("categories").doc(cat.categoryId);
    const existing = await ref.get();
    if (existing.exists) {
      report.categories.push({
        categoryId: cat.categoryId,
        name: cat.name,
        action: "exists",
      });
      console.log(`[apply] categories/${cat.categoryId} already exists — untouched`);
      continue;
    }
    await ref.set({
      categoryId: cat.categoryId,
      name: cat.name,
      description: cat.description,
      icon: cat.icon,
      active: true,
      source: "platform_v2_seed",
      createdAt: now,
      updatedAt: now,
    });
    report.categories.push({
      categoryId: cat.categoryId,
      name: cat.name,
      action: "created",
    });
    console.log(`[apply] categories/${cat.categoryId} created ("${cat.name}")`);
  }

  // 2. config/planning_fees — seed defaults, never overwrite admin values.
  const configRef = db
    .collection(PLANNING_FEES_CONFIG_COLLECTION)
    .doc(PLANNING_FEES_CONFIG_DOC);
  const configSnap = await configRef.get();
  if (!configSnap.exists) {
    await configRef.set({
      ...planningFeesConfigToDoc(),
      createdAt: now,
      updatedAt: now,
    });
    report.planningFees.action = "created";
    console.log(`[apply] config/${PLANNING_FEES_CONFIG_DOC} created with default planning fees`);
  } else {
    const existing = asRecord(configSnap.data());
    const existingTiers = asRecord(existing.tiers);
    const mergedTiers: Record<string, any> = { ...existingTiers };
    let changed = false;
    for (const tier of ["tier_1", "tier_2", "tier_3"] as const) {
      const fallback = DEFAULT_PLANNING_FEES[tier];
      const current = asRecord(existingTiers[tier]);
      const fee = Number(current.planningFee);
      const feeValid = Number.isFinite(fee) && fee >= 0;
      const modeValid = VALID_MODES.includes(current.threeDMode as ThreeDMode);
      if (!feeValid || !modeValid) {
        mergedTiers[tier] = {
          ...current,
          planningFee: feeValid ? Math.round(fee) : fallback.planningFee,
          threeDMode: modeValid ? current.threeDMode : fallback.threeDMode,
        };
        changed = true;
      }
    }
    if (changed) {
      await configRef.set({
        ...existing,
        configId: existing.configId || PLANNING_FEES_CONFIG_DOC,
        tiers: mergedTiers,
        currency: existing.currency || "INR",
        createdAt: existing.createdAt || now,
        updatedAt: nowIso,
      });
      report.planningFees.action = "merged";
      console.log(
        `[apply] config/${PLANNING_FEES_CONFIG_DOC} merged missing defaults (existing values preserved)`
      );
    } else {
      report.planningFees.action = "exists";
      console.log(`[apply] config/${PLANNING_FEES_CONFIG_DOC} already configured — untouched`);
    }
  }

  report.applied = true;
  console.log("Platform V2 seed applied.");
  return report;
}

if (require.main === module) {
  const args = new Set(process.argv.slice(2));
  const apply = args.has("--apply") && !args.has("--dry-run");
  seedPlatformV2({ apply })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Platform V2 seed failed:", err);
      process.exit(1);
    });
}
