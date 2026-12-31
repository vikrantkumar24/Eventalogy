/**
 * Stud Swarm Budget Tier Policy (first implementation — 31 Dec 2026)
 *
 * The "Stud — 20-Agent Swarm" sheet defines 3 budget tiers:
 *   Tier 1: < ₹2,00,000      → 9 active agents
 *   Tier 2: ₹2,00,000–₹5,00,000 (below ₹5L) → 14 active agents
 *   Tier 3: ≥ ₹5,00,000      → 19 active agents
 *
 * This module is pure/deterministic (no Firestore/network) so graph nodes,
 * API helpers and tests can share the exact same classification + rosters.
 */

import { parseInrAmount } from "../utils/agent_helpers";

export type StudTier = "tier_1" | "tier_2" | "tier_3";

export type StudAgentId =
  | "stud_orchestrator"
  | "budget_margin_guardian"
  | "vendor_package_venue_matcher"
  | "showrunner_ros"
  | "host_vendor_coordinator"
  | "contract_escrow"
  | "invoicing_work_orders_po"
  | "legal_permits_compliance"
  | "documentation_archive"
  | "creative_branding_management"
  | "2d_layout_engineer"
  | "3d_visual_stage_preview"
  | "3d_blender_spatial_engineering"
  | "production_rigging_engineer"
  | "audio_engineer"
  | "lighting_engineer"
  | "venue_weather_intelligence"
  | "hospitality_guest_artist_manager"
  | "on_ground_qa_sop"
  | "post_event_analytics_feedback";

export interface StudAgentDefinition {
  id: StudAgentId;
  index: number;
  name: string;
  shortName: string;
  /** Existing LangGraph node(s) or service modules that currently back this agent. */
  runtimeSurfaces: string[];
}

export const STUD_AGENT_CATALOG: StudAgentDefinition[] = [
  { id: "stud_orchestrator", index: 1, name: "Stud Orchestrator / Lead Router", shortName: "Orchestrator", runtimeSurfaces: ["orchestrator_agent", "graph/index.ts"] },
  { id: "budget_margin_guardian", index: 2, name: "Budget & 80/20 Margin Guardian", shortName: "Budget & Margin", runtimeSurfaces: ["budget_agent", "margin_guardian_service"] },
  { id: "vendor_package_venue_matcher", index: 3, name: "Vendor, Package & Venue Matcher", shortName: "Matcher", runtimeSurfaces: ["venue_agent", "vendor_agent", "service_agent"] },
  { id: "showrunner_ros", index: 4, name: "Showrunner / ROS Agent", shortName: "Showrunner", runtimeSurfaces: ["logistics_agent", "logistics/*"] },
  { id: "host_vendor_coordinator", index: 5, name: "Host & Vendor Coordinator", shortName: "Coordinator", runtimeSurfaces: ["communication_agent", "vendor_rfq_service"] },
  { id: "contract_escrow", index: 6, name: "Contract & Escrow Agent (30/50/20)", shortName: "Contract & Escrow", runtimeSurfaces: ["payment_models", "payment_routes", "booking_agent"] },
  { id: "invoicing_work_orders_po", index: 7, name: "Invoicing, Work Orders & PO Agent", shortName: "Invoicing/PO", runtimeSurfaces: ["vendor_rfq_service", "fulfillment_service"] },
  { id: "legal_permits_compliance", index: 8, name: "Legal, Permits & Compliance Agent", shortName: "Legal & Permits", runtimeSurfaces: ["life_safety_service", "engineering_reviewer_service"] },
  { id: "documentation_archive", index: 9, name: "Documentation & Archive Agent", shortName: "Docs & Archive", runtimeSurfaces: ["artifact_routes", "artifact_storage_service"] },
  { id: "creative_branding_management", index: 10, name: "Creative, Branding & Management Agent", shortName: "Creative", runtimeSurfaces: ["event_planning_agent", "visual_generation"] },
  { id: "2d_layout_engineer", index: 11, name: "2D Layout Engineer", shortName: "2D Layout", runtimeSurfaces: ["space_planner_agent", "services/spatial/*"] },
  { id: "3d_visual_stage_preview", index: 12, name: "3D Visual & Stage Preview Agent", shortName: "3D Preview", runtimeSurfaces: ["spatial_3d_generator", "design_renderer"] },
  { id: "3d_blender_spatial_engineering", index: 13, name: "3D Blender & Spatial Engineering Agent", shortName: "3D Blender", runtimeSurfaces: [] },
  { id: "production_rigging_engineer", index: 14, name: "Production & Rigging Engineer", shortName: "Production & Rigging", runtimeSurfaces: ["engineering_verification_agent", "physics/rigging_service"] },
  { id: "audio_engineer", index: 15, name: "Audio Engineer", shortName: "Audio", runtimeSurfaces: ["physics/acoustic_service"] },
  { id: "lighting_engineer", index: 16, name: "Lighting Engineer", shortName: "Lighting", runtimeSurfaces: ["physics/dmx_patch_service"] },
  { id: "venue_weather_intelligence", index: 17, name: "Venue & Weather Intelligence Agent", shortName: "Venue Intelligence", runtimeSurfaces: ["venue_technical_service"] },
  { id: "hospitality_guest_artist_manager", index: 18, name: "Hospitality, Guest & Artist Manager", shortName: "Hospitality", runtimeSurfaces: ["event_curator_oversight_service"] },
  { id: "on_ground_qa_sop", index: 19, name: "On-Ground QA & SOP Compliance Agent", shortName: "On-Ground QA", runtimeSurfaces: ["live_operations_service", "engineering_hold_service"] },
  { id: "post_event_analytics_feedback", index: 20, name: "Post-Event Analytics & Feedback Agent", shortName: "Post-Event Analytics", runtimeSurfaces: ["post_event_analytics_service", "post_event_closeout_service"] },
];

export const STUD_TIER_BUDGET_THRESHOLDS_INR = {
  tier2MinInr: 200_000,
  tier3MinInr: 500_000,
} as const;

export const STUD_TIER_ACTIVE_COUNTS: Record<StudTier, number> = {
  tier_1: 9,
  tier_2: 14,
  tier_3: 19,
};

/**
 * First-pass activation rosters for the 20-agent sheet.
 * Each higher tier is a strict superset of the previous tier (adds 5 agents).
 * The most premium specialist (#13 3D Blender & Spatial Engineering) is kept
 * outside Tier 3 as an enterprise add-on so Tier 3 activates 19 of 20 agents.
 */
const TIER_1_AGENTS: StudAgentId[] = [
  "stud_orchestrator",
  "budget_margin_guardian",
  "vendor_package_venue_matcher",
  "showrunner_ros",
  "host_vendor_coordinator",
  "contract_escrow",
  "documentation_archive",
  "venue_weather_intelligence",
  "on_ground_qa_sop",
];

const TIER_2_ADDITIONS: StudAgentId[] = [
  "creative_branding_management",
  "2d_layout_engineer",
  "production_rigging_engineer",
  "audio_engineer",
  "lighting_engineer",
];

const TIER_3_ADDITIONS: StudAgentId[] = [
  "invoicing_work_orders_po",
  "legal_permits_compliance",
  "3d_visual_stage_preview",
  "hospitality_guest_artist_manager",
  "post_event_analytics_feedback",
];

const TIER_ROSTERS: Record<StudTier, StudAgentId[]> = {
  tier_1: [...TIER_1_AGENTS],
  tier_2: [...TIER_1_AGENTS, ...TIER_2_ADDITIONS],
  tier_3: [...TIER_1_AGENTS, ...TIER_2_ADDITIONS, ...TIER_3_ADDITIONS],
};

export const STUD_TIER_LABELS: Record<StudTier, string> = {
  tier_1: "Tier 1 (< ₹2,00,000)",
  tier_2: "Tier 2 (₹2,00,000 – under ₹5,00,000)",
  tier_3: "Tier 3 (₹5,00,000+)",
};

export function isValidStudTier(value: unknown): value is StudTier {
  return value === "tier_1" || value === "tier_2" || value === "tier_3";
}

export function normalizeStudTier(value: unknown): StudTier | undefined {
  return isValidStudTier(value) ? value : undefined;
}

export function getActiveAgentsForTier(tier: StudTier): StudAgentId[] {
  return [...(TIER_ROSTERS[tier] ?? TIER_ROSTERS.tier_1)];
}

export function getInactiveAgentsForTier(tier: StudTier): StudAgentId[] {
  const active = new Set(TIER_ROSTERS[tier] ?? TIER_ROSTERS.tier_1);
  return STUD_AGENT_CATALOG.map((a) => a.id).filter((id) => !active.has(id));
}

export function isAgentActiveForTier(agentId: StudAgentId, tier: StudTier): boolean {
  return (TIER_ROSTERS[tier] ?? TIER_ROSTERS.tier_1).includes(agentId);
}

export interface TierClassificationInput {
  /** Parsed numeric budget in rupees (takes precedence when provided). */
  budgetInr?: number | null;
  /** Freeform budget text such as "₹2.5 lakh" or "5 lakh". */
  budgetStr?: string | null;
  /** Quoted / estimated total in rupees (used when budget is missing). */
  quoteTotalInr?: number | null;
  /** Quoted / estimated total in paise (used when budget is missing). */
  quoteTotalPaise?: number | null;
  /** Explicit budget in paise (lowest priority fallback). */
  budgetPaise?: number | null;
}

export interface TierClassificationResult {
  tier: StudTier;
  tierName: "Tier 1" | "Tier 2" | "Tier 3";
  tierLabel: string;
  activeAgents: StudAgentId[];
  inactiveAgents: StudAgentId[];
  activeAgentCount: number;
  totalAgentCount: number;
  budgetInr: number | null;
  classified: boolean;
  source: "budgetInr" | "budgetStr" | "quoteTotalInr" | "quoteTotalPaise" | "budgetPaise" | "default";
  thresholds: { tier2MinInr: number; tier3MinInr: number };
}

function positiveFiniteNumber(value: unknown): number | undefined {
  if (typeof value !== "number" && typeof value !== "string") return undefined;
  const n = typeof value === "string" ? Number(value.replace(/,/g, "").trim()) : value;
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return n;
}

export function normalizeBudgetInr(value: unknown): number | undefined {
  const numeric = positiveFiniteNumber(value);
  if (numeric !== undefined) return numeric;
  if (typeof value === "string") {
    const parsed = parseInrAmount(value);
    if (parsed !== undefined && Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return undefined;
}

export function classifyBudgetTier(input: TierClassificationInput): TierClassificationResult {
  let budgetInr: number | null = null;
  let source: TierClassificationResult["source"] = "default";

  const numericBudget = positiveFiniteNumber(input.budgetInr);
  const parsedBudgetStr =
    typeof input.budgetStr === "string" ? parseInrAmount(input.budgetStr) : undefined;
  const quotePaise = positiveFiniteNumber(input.quoteTotalPaise);
  const quoteInr = positiveFiniteNumber(input.quoteTotalInr);
  const budgetPaise = positiveFiniteNumber(input.budgetPaise);

  if (numericBudget !== undefined) {
    budgetInr = numericBudget;
    source = "budgetInr";
  } else if (parsedBudgetStr !== undefined && parsedBudgetStr > 0) {
    budgetInr = parsedBudgetStr;
    source = "budgetStr";
  } else if (quoteInr !== undefined) {
    budgetInr = quoteInr;
    source = "quoteTotalInr";
  } else if (quotePaise !== undefined) {
    budgetInr = quotePaise / 100;
    source = "quoteTotalPaise";
  } else if (budgetPaise !== undefined) {
    budgetInr = budgetPaise / 100;
    source = "budgetPaise";
  }

  let tier: StudTier = "tier_1";
  if (budgetInr !== null) {
    if (budgetInr >= STUD_TIER_BUDGET_THRESHOLDS_INR.tier3MinInr) {
      tier = "tier_3";
    } else if (budgetInr >= STUD_TIER_BUDGET_THRESHOLDS_INR.tier2MinInr) {
      tier = "tier_2";
    }
  }

  const tierName = (tier === "tier_1" ? "Tier 1" : tier === "tier_2" ? "Tier 2" : "Tier 3") as
    | "Tier 1"
    | "Tier 2"
    | "Tier 3";
  const activeAgents = getActiveAgentsForTier(tier);

  return {
    tier,
    tierName,
    tierLabel: STUD_TIER_LABELS[tier],
    activeAgents,
    inactiveAgents: getInactiveAgentsForTier(tier),
    activeAgentCount: activeAgents.length,
    totalAgentCount: STUD_AGENT_CATALOG.length,
    budgetInr,
    classified: budgetInr !== null,
    source,
    thresholds: { ...STUD_TIER_BUDGET_THRESHOLDS_INR },
  };
}

export function classifyTierFromRequirements(
  requirements:
    | {
        budgetInr?: unknown;
        budgetStr?: unknown;
        preferredBudgetInr?: unknown;
      }
    | undefined
    | null,
  quoteContext?: { totalEstimatedCost?: number | null; quoteTotalInr?: number | null } | null
): TierClassificationResult {
  const req = requirements ?? {};
  const quoteTotalInr =
    positiveFiniteNumber(quoteContext?.quoteTotalInr) ??
    positiveFiniteNumber(quoteContext?.totalEstimatedCost);
  return classifyBudgetTier({
    budgetInr: positiveFiniteNumber(req.budgetInr) ?? positiveFiniteNumber(req.preferredBudgetInr),
    budgetStr: typeof req.budgetStr === "string" ? req.budgetStr : undefined,
    quoteTotalInr: quoteTotalInr ?? null,
  });
}

export function getTierPolicySnapshot() {
  return {
    thresholds: { ...STUD_TIER_BUDGET_THRESHOLDS_INR },
    activeCounts: { ...STUD_TIER_ACTIVE_COUNTS },
    tiers: (["tier_1", "tier_2", "tier_3"] as StudTier[]).map((tier) => ({
      tier,
      tierName: tier === "tier_1" ? "Tier 1" : tier === "tier_2" ? "Tier 2" : "Tier 3",
      label: STUD_TIER_LABELS[tier],
      budgetRule:
        tier === "tier_1"
          ? "budgetInr < 200000"
          : tier === "tier_2"
          ? "200000 <= budgetInr < 500000"
          : "budgetInr >= 500000",
      activeAgentCount: TIER_ROSTERS[tier].length,
      activeAgents: getActiveAgentsForTier(tier),
    })),
    agents: STUD_AGENT_CATALOG.map((a) => ({
      ...a,
      activeInTiers: (["tier_1", "tier_2", "tier_3"] as StudTier[]).filter((tier) =>
        isAgentActiveForTier(a.id, tier)
      ),
    })),
  };
}
