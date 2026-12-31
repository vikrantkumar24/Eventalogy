/**
 * Stud 20-Agent Architecture Audit — verification tests (31 Dec 2026).
 *
 * These tests lock the verified behaviour of the shipped architecture against the
 * updated "Stud — 20-Agent Swarm" sheet:
 * - current LangGraph is 15 nodes (not 20) and has no budget-tier classifier;
 * - specialist search fans out in parallel via LangGraph Send[];
 * - 30/50/20 is the default payment model and splits ₹50L as ₹15L / ₹25L / ₹10L;
 * - booking creation is blocked without explicit human approval.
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
    }),
  },
}));

import { eventologyAgentApp } from "../graph";
import { createDefaultGraphState } from "../graph/state";
import { bookingAgentNode } from "../agents/booking_agent";
import {
  DEFAULT_PAYMENT_MODEL,
  computeTrancheAmountInPaise,
  getTranchesForModel,
  resolveBookingPaymentSelection,
} from "../services/payment_models";

const EXPECTED_GRAPH_NODES = [
  "orchestrator_agent",
  "event_intake_agent",
  "event_planning_agent",
  "venue_agent",
  "vendor_agent",
  "service_agent",
  "availability_agent",
  "budget_agent",
  "engineering_verification_agent",
  "technical_review_agent",
  "logistics_agent",
  "approval_agent",
  "booking_agent",
  "communication_agent",
  "space_planner_agent",
];

describe("Stud 20-Agent audit: current graph topology", () => {
  it("registers the 15-node LangGraph (not a 20-agent swarm)", async () => {
    const drawable: any = await (eventologyAgentApp as any).getGraphAsync();
    const nodes = Object.keys(drawable.nodes ?? {}).filter((n) => !n.startsWith("__"));
    expect(nodes.sort()).toEqual([...EXPECTED_GRAPH_NODES].sort());
    expect(nodes).toHaveLength(15);
    const edges = drawable.edges ?? [];
    const orchestratorTargets = edges
      .filter((e: any) => e.source === "orchestrator_agent")
      .map((e: any) => e.target);
    for (const specialist of ["venue_agent", "vendor_agent", "service_agent"]) {
      expect(orchestratorTargets).toContain(specialist);
      expect(
        edges.some(
          (e: any) => e.source === specialist && e.target === "orchestrator_agent"
        )
      ).toBe(true);
    }
  });

  it("fans out specialist_search in parallel with Send[] to the three specialists", async () => {
    const fs = require("fs");
    const path = require("path");
    const src = fs.readFileSync(
      path.resolve(__dirname, "../graph/index.ts"),
      "utf8"
    );
    expect(src).toMatch(/new Send\(agent,\s*state\)/);
    expect(src).toMatch(/\["venue_agent",\s*"vendor_agent",\s*"service_agent"\]/);
  });
});

describe("Stud 20-Agent audit: 30/50/20 worked example on ₹50L", () => {
  const FIFTY_LAKH_PAISE = 5_000_000 * 100; // ₹50,00,000 in paise

  it("defaults to 30_50_20 and splits ₹50L as ₹15L / ₹25L / ₹10L", () => {
    expect(DEFAULT_PAYMENT_MODEL).toBe("30_50_20");
    const tranches = getTranchesForModel("30_50_20");
    expect(tranches.map((t) => t.key)).toEqual(["booking_30", "production_50", "final_20"]);
    expect(tranches.map((t) => t.ratio)).toEqual([0.3, 0.5, 0.2]);

    const amountsPaise = tranches.map((t) =>
      computeTrancheAmountInPaise(FIFTY_LAKH_PAISE, t.ratio)
    );
    // ₹15,00,000 | ₹25,00,000 | ₹10,00,000
    expect(amountsPaise).toEqual([150_000_000, 250_000_000, 100_000_000]);
    expect(amountsPaise.reduce((a, b) => a + b, 0)).toBe(FIFTY_LAKH_PAISE);
  });

  it("walks 30/50/20 tranches in order as milestones get paid", () => {
    const first = resolveBookingPaymentSelection({
      paymentModel: "30_50_20",
      bookingPaymentModel: "30_50_20",
      paidMilestones: [],
    });
    expect(first.ok).toBe(true);
    expect(first.tranche?.key).toBe("booking_30");

    const second = resolveBookingPaymentSelection({
      bookingPaymentModel: "30_50_20",
      paidMilestones: ["booking_30"],
    });
    expect(second.ok).toBe(true);
    expect(second.tranche?.key).toBe("production_50");

    const third = resolveBookingPaymentSelection({
      bookingPaymentModel: "30_50_20",
      paidMilestones: ["booking_30", "production_50"],
    });
    expect(third.ok).toBe(true);
    expect(third.tranche?.key).toBe("final_20");
  });
});

describe("Stud 20-Agent audit: human approval gate", () => {
  it("blocks booking_agent until approvalStatus is approved", async () => {
    const state = createDefaultGraphState({
      workflowId: "wf-audit-approval",
      userId: "user-audit",
      approvalStatus: "none",
    });
    const result = await bookingAgentNode(state);
    expect(result.workflowStatus).toBe("error");
    expect(result.lastError).toMatch(/approvalStatus is not 'approved'/i);
    expect(result.createdBookingIds).toBeUndefined();
  });
});
