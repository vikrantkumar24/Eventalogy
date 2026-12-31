/**
 * Tier classification & agent activation tests (31 Dec 2026).
 * Tier 1 (< ₹2L) = 9 agents, Tier 2 (₹2L–<₹5L) = 14, Tier 3 (≥ ₹5L) = 19.
 */

jest.mock("../services/agent_log_service", () => ({
  logAgentAction: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("../config/firebase", () => ({
  db: {
    collection: () => ({
      doc: () => ({
        get: jest.fn().mockResolvedValue({ exists: false, data: () => ({}) }),
        set: jest.fn().mockResolvedValue(undefined),
        update: jest.fn().mockResolvedValue(undefined),
      }),
      where: () => ({
        where: () => ({ limit: () => ({ get: jest.fn().mockResolvedValue({ docs: [], empty: true }) }) }),
        limit: () => ({ get: jest.fn().mockResolvedValue({ docs: [], empty: true }) }),
        get: jest.fn().mockResolvedValue({ docs: [], empty: true }),
      }),
    }),
  },
}));

import {
  STUD_AGENT_CATALOG,
  STUD_TIER_ACTIVE_COUNTS,
  classifyBudgetTier,
  classifyTierFromRequirements,
  getActiveAgentsForTier,
  getTierPolicySnapshot,
} from "../services/stud_tier_policy";
import { createDefaultGraphState } from "../graph/state";
import { orchestratorAgentNode } from "../agents/orchestrator_agent";
import { extractPublicState, normalizeInitialRequirements, prepareChatExecution } from "../api/agent_routes";

describe("Stud budget tier policy — classification & rosters", () => {
  it("has a 20-agent catalog and exact tier active counts 9 / 14 / 19", () => {
    expect(STUD_AGENT_CATALOG).toHaveLength(20);
    expect(new Set(STUD_AGENT_CATALOG.map((a) => a.id)).size).toBe(20);
    expect(STUD_TIER_ACTIVE_COUNTS).toEqual({ tier_1: 9, tier_2: 14, tier_3: 19 });
    expect(getActiveAgentsForTier("tier_1")).toHaveLength(9);
    expect(getActiveAgentsForTier("tier_2")).toHaveLength(14);
    expect(getActiveAgentsForTier("tier_3")).toHaveLength(19);
    expect(new Set(getActiveAgentsForTier("tier_3")).size).toBe(19);
  });

  it("Tier 1: classifies budgets below ₹2,00,000 with 9 active agents", () => {
    const atZeroish = classifyBudgetTier({ budgetInr: 49_000 });
    expect(atZeroish.tier).toBe("tier_1");
    expect(atZeroish.tierName).toBe("Tier 1");
    expect(atZeroish.activeAgentCount).toBe(9);
    expect(atZeroish.activeAgents).toEqual(getActiveAgentsForTier("tier_1"));
    expect(atZeroish.classified).toBe(true);
    expect(atZeroish.source).toBe("budgetInr");
    expect(atZeroish.inactiveAgents).toHaveLength(11);

    const justBelow = classifyBudgetTier({ budgetInr: 199_999 });
    expect(justBelow.tier).toBe("tier_1");
    expect(justBelow.activeAgentCount).toBe(9);

    const fromText = classifyBudgetTier({ budgetStr: "₹1.5 lakh" });
    expect(fromText.tier).toBe("tier_1");
    expect(fromText.budgetInr).toBe(150_000);
    expect(fromText.source).toBe("budgetStr");
  });

  it("Tier 2: classifies ₹2L–₹5L (incl. ₹2L, excl. ₹5L) with 14 active agents", () => {
    const atBoundary = classifyBudgetTier({ budgetInr: 200_000 });
    expect(atBoundary.tier).toBe("tier_2");
    expect(atBoundary.activeAgentCount).toBe(14);
    expect(atBoundary.inactiveAgents).toHaveLength(6);

    const justBelowTop = classifyBudgetTier({ budgetInr: 499_999 });
    expect(justBelowTop.tier).toBe("tier_2");
    expect(justBelowTop.activeAgentCount).toBe(14);

    const fromText = classifyBudgetTier({ budgetStr: "2.5 lakh" });
    expect(fromText.tier).toBe("tier_2");
    expect(fromText.budgetInr).toBe(250_000);
    expect(fromText.activeAgents).toEqual(getActiveAgentsForTier("tier_2"));
    // Tier 2 is a superset of Tier 1
    for (const agent of getActiveAgentsForTier("tier_1")) {
      expect(getActiveAgentsForTier("tier_2")).toContain(agent);
    }
  });

  it("Tier 3: classifies ₹5L+ (incl. exactly ₹5L) with 19 active agents", () => {
    const atBoundary = classifyBudgetTier({ budgetInr: 500_000 });
    expect(atBoundary.tier).toBe("tier_3");
    expect(atBoundary.activeAgentCount).toBe(19);
    expect(atBoundary.inactiveAgents).toHaveLength(1);

    const fiftyLakh = classifyBudgetTier({ budgetInr: 5_000_000 });
    expect(fiftyLakh.tier).toBe("tier_3");
    expect(fiftyLakh.activeAgents).toEqual(getActiveAgentsForTier("tier_3"));

    const fromText = classifyBudgetTier({ budgetStr: "5 lakh" });
    expect(fromText.tier).toBe("tier_3");
    expect(fromText.budgetInr).toBe(500_000);

    for (const agent of getActiveAgentsForTier("tier_2")) {
      expect(getActiveAgentsForTier("tier_3")).toContain(agent);
    }
  });

  it("classifies from quote context (paise or INR) and falls back safely when unknown", () => {
    const quotePaise = classifyBudgetTier({ quoteTotalPaise: 500_000_000 }); // ₹50L
    expect(quotePaise.tier).toBe("tier_3");
    expect(quotePaise.source).toBe("quoteTotalPaise");
    expect(quotePaise.budgetInr).toBe(5_000_000);

    const quoteInr = classifyBudgetTier({ quoteTotalInr: 250_000 });
    expect(quoteInr.tier).toBe("tier_2");
    expect(quoteInr.source).toBe("quoteTotalInr");

    const fromReq = classifyTierFromRequirements(
      { budgetStr: "1 lakh" },
      { totalEstimatedCost: 900_000 }
    );
    expect(fromReq.tier).toBe("tier_1"); // explicit budget takes precedence over quote estimate

    const quoteOnly = classifyTierFromRequirements({}, { totalEstimatedCost: 600_000 });
    expect(quoteOnly.tier).toBe("tier_3");

    const unknown = classifyBudgetTier({ budgetStr: "Flexible / Request Quote" });
    expect(unknown.tier).toBe("tier_1");
    expect(unknown.classified).toBe(false);
    expect(unknown.source).toBe("default");
    expect(unknown.activeAgentCount).toBe(9);
  });

  it("exposes tier policy snapshot with 3 tiers and catalog rosters", () => {
    const snap = getTierPolicySnapshot();
    expect(snap.thresholds).toEqual({ tier2MinInr: 200_000, tier3MinInr: 500_000 });
    expect(snap.tiers).toHaveLength(3);
    expect(snap.tiers.map((t) => t.activeAgentCount)).toEqual([9, 14, 19]);
    expect(snap.agents).toHaveLength(20);
  });
});

describe("Stud tier policy — graph state, orchestrator & API exposure", () => {
  it("defaults graph state to tier_1 with the 9-agent roster", () => {
    const state = createDefaultGraphState({ workflowId: "wf-tier-default" });
    expect(state.budgetTier).toBe("tier_1");
    expect(state.activeAgents).toHaveLength(9);
    expect(state.activeAgents).toEqual(getActiveAgentsForTier("tier_1"));
  });

  it("orchestrator classifies tier from budgetStr/quote context into state updates", async () => {
    const cases: Array<{ budgetStr?: string; totalEstimatedCost?: number; tier: string; count: number }> = [
      { budgetStr: "₹1,50,000", tier: "tier_1", count: 9 },
      { budgetStr: "3 lakh", tier: "tier_2", count: 14 },
      { budgetStr: "₹7,50,000", tier: "tier_3", count: 19 },
      { totalEstimatedCost: 400_000, tier: "tier_2", count: 14 },
    ];
    for (const c of cases) {
      const state = createDefaultGraphState({
        workflowId: `wf-orch-${c.tier}-${c.count}`,
        workflowStatus: "pending_user", // short-circuits before any LLM call
        eventRequirements: c.budgetStr ? { budgetStr: c.budgetStr } : {},
        budgetBreakdown: c.totalEstimatedCost
          ? {
              totalEstimatedCost: c.totalEstimatedCost,
              lineItems: [],
              withinBudget: true,
              notes: "",
            }
          : null,
      });
      const out = await orchestratorAgentNode(state);
      expect(out.budgetTier).toBe(c.tier);
      expect(out.activeAgents).toHaveLength(c.count);
    }
  });

  it("extractPublicState exposes budgetTier/activeAgents, with fallback for older states", () => {
    const state = createDefaultGraphState({
      eventRequirements: { budgetStr: "5 lakh" },
      budgetTier: "tier_3",
      activeAgents: getActiveAgentsForTier("tier_3"),
    });
    const pub = extractPublicState(state);
    expect(pub.budgetTier).toBe("tier_3");
    expect(pub.activeAgentCount).toBe(19);
    expect(pub.activeAgents).toHaveLength(19);
    expect(pub.tierLabel).toContain("Tier 3");

    const legacy: any = {
      workflowId: "wf-legacy",
      conversationId: "c",
      eventRequirements: { budgetStr: "2.5 lakh" },
      budgetBreakdown: null,
    };
    const legacyPub = extractPublicState(legacy);
    expect(legacyPub.budgetTier).toBe("tier_2");
    expect(legacyPub.activeAgentCount).toBe(14);
  });

  it("prepareChatExecution seeds tier roster and keeps preferred vendor fields", async () => {
    const norm = normalizeInitialRequirements({
      eventType: "Wedding",
      preferredVendorId: "v_pref_1",
      preferredVendorName: "Royal Catering",
      preferredVendorIds: ["v_pref_1", "v_pref_2"],
      budgetInr: 250000,
    });
    expect(norm.preferredVendorId).toBe("v_pref_1");
    expect(norm.preferredVendorName).toBe("Royal Catering");
    expect(norm.preferredVendorIds).toEqual(["v_pref_1", "v_pref_2"]);
    expect(norm.budgetInr).toBe(250_000);

    const prepared = await prepareChatExecution({
      userId: "user-tier-1",
      message: "Plan a 200 guest wedding",
      initialRequirements: {
        eventType: "Wedding",
        location: "Mumbai",
        guestCount: 200,
        dateStr: "2027-02-14",
        budgetStr: "₹4,00,000",
      },
    });
    expect(prepared.ok).toBe(true);
    if (prepared.ok) {
      expect(prepared.data.initialState.budgetTier).toBe("tier_2");
      expect(prepared.data.initialState.activeAgents).toHaveLength(14);
    }
  });
});
