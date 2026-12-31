/**
 * Preferred vendor add → vendor matcher integration test (31 Dec 2026).
 */

jest.mock("../services/agent_log_service", () => ({
  logAgentAction: jest.fn().mockResolvedValue(undefined),
}));

const vendorDocs: Record<string, any> = {
  v_pref_1: {
    vendorId: "v_pref_1",
    businessName: "Royal Preferred Catering",
    status: "active",
    categoryIds: ["cat_catering"],
    city: "Pune",
    rating: 4.7,
  },
};

function emptyQuery() {
  const q: any = {
    where: () => q,
    limit: () => q,
    get: async () => ({ docs: [], empty: true }),
  };
  return q;
}

jest.mock("../config/firebase", () => ({
  db: {
    collection: (name: string) => {
      const base = emptyQuery();
      return Object.assign(base, {
        doc: (id: string) => ({
          get: async () => ({
            exists: Boolean(name === "vendors" && vendorDocs[id]),
            id,
            data: () => (name === "vendors" && vendorDocs[id] ? { ...vendorDocs[id] } : undefined),
          }),
          set: async () => undefined,
          update: async () => undefined,
        }),
      });
    },
  },
}));

const submitArgs = {
  candidates: [],
  coveredServices: [],
  uncoveredServices: [],
  searchSummary: "No catalog results submitted.",
};

jest.mock("../llm/provider", () => ({
  getLLMProvider: () => ({
    bindTools: () => ({
      invoke: async () => ({
        content: "",
        tool_calls: [{ id: "tc-1", name: "submit_vendor_results", args: submitArgs }],
      }),
    }),
  }),
}));

import { createDefaultGraphState } from "../graph/state";
import { vendorAgentNode } from "../agents/vendor_agent";

describe("Vendor matcher — user preferred vendor add", () => {
  it("always includes preferredVendorId in candidates even when catalog search returns nothing", async () => {
    const state = createDefaultGraphState({
      workflowId: "wf-pref-vendor",
      eventRequirements: {
        eventType: "Wedding",
        location: "Pune",
        city: "Pune",
        guestCount: 200,
        preferredVendorId: "v_pref_1",
        preferredVendorName: "Royal Preferred Catering",
      },
      eventPlan: {
        title: "Wedding",
        summary: "Plan",
        requiredServices: ["Catering"],
        venueCharacteristics: [],
        estimatedInitialBudget: 500000,
        dependencies: [],
      },
    });

    const out = await vendorAgentNode(state);
    expect(out.failedTasks).toBeUndefined();
    expect(out.completedTasks).toContain("vendor_agent");
    const candidates = out.candidateVendors ?? [];
    expect(candidates).toHaveLength(1);
    expect(candidates[0]).toMatchObject({
      vendorId: "v_pref_1",
      name: "Royal Preferred Catering",
      score: 10,
    });
  });

  it("supports preferredVendorIds list and skips inactive vendor docs", async () => {
    vendorDocs.v_pref_inactive = {
      vendorId: "v_pref_inactive",
      businessName: "Inactive Vendor",
      status: "inactive",
    };
    const state = createDefaultGraphState({
      workflowId: "wf-pref-vendor-list",
      eventRequirements: {
        location: "Pune",
        preferredVendorIds: ["v_pref_inactive", "v_pref_1"],
      },
    });
    const out = await vendorAgentNode(state);
    const candidates = out.candidateVendors ?? [];
    expect(candidates.map((c) => c.vendorId)).toEqual(["v_pref_1"]);
  });
});
