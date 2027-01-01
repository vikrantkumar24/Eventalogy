/**
 * Plan Quality Advisor tests (1 Jan 2027).
 *
 * Pure rule-engine tests cover 5,000-guest grand weddings, tiny birthdays in
 * over-sized rooms, low-budget scaling, corporate layouts, tier/3D advice and
 * determinism/performance. Route tests use mocked auth + an in-memory
 * Firestore-shaped store (no network, no LLM).
 */

import { createFirestoreMock } from "./helpers/firestore_mock";

const mockFs = createFirestoreMock();

jest.mock("../config/firebase", () => ({
  get db() {
    return mockFs.db;
  },
}));

let mockUser: any = { uid: "owner-1", role: "user" };

jest.mock("../middleware/auth", () => ({
  verifyFirebaseToken: (req: any, res: any, next: any) => {
    if (!mockUser) {
      res.status(401).json({ error: "Missing token" });
      return;
    }
    req.user = mockUser;
    next();
  },
}));

jest.mock("../llm/provider", () => ({
  getLLMProvider: jest.fn(() => ({
    invoke: jest.fn(async () => {
      throw new Error("provider offline in tests");
    }),
  })),
}));

import express from "express";
import axios from "axios";
import { Server } from "http";
import { DESIGN_PLAN_DISCLAIMER, DesignInputError, DesignPlan, DesignObject } from "../services/design/design_types";
import { generateDesignPlan } from "../services/design/design_planner";
import {
  PLAN_QUALITY_ADVISOR_THRESHOLDS,
  buildPlanQualityAdvice,
  PlanQualityAdvisorService,
} from "../services/design/plan_quality_advisor_service";
import { designRouter } from "../api/design_routes";

/* -------------------------------------------------------------------------- */
/* Pure test helpers                                                          */
/* -------------------------------------------------------------------------- */

function obj(
  type: string,
  label: string,
  opts: { width?: number; depth?: number; seats?: number; layer?: string } = {}
): DesignObject {
  return {
    id: `${type}-${Math.random().toString(36).slice(2, 8)}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    label,
    layer: (opts.layer as any) ?? "equipment",
    shape: "rect",
    x: 1,
    y: 1,
    width: opts.width ?? 1,
    depth: opts.depth ?? 1,
    source: "solver",
    ...(opts.seats !== undefined ? { metadata: { seats: opts.seats } } : {}),
  };
}

function repeat(count: number, make: (i: number) => DesignObject): DesignObject[] {
  return Array.from({ length: count }, (_, i) => make(i));
}

function makePlan(overrides: Record<string, any> = {}): DesignPlan {
  const roomDefaults = {
    lengthM: 10,
    widthM: 8,
    ceilingHeightM: 3.2,
    openSky: false,
    areaM2: 80,
    source: "test",
  };
  const base: any = {
    schemaVersion: "EVENT-DESIGN-2026-V1",
    eventType: "birthday",
    eventTypeLabel: "Birthday / Private Party",
    layoutMode: "banquet",
    guestCount: 30,
    seatedCapacity: 30,
    room: { ...roomDefaults, ...(overrides.room ?? {}) },
    units: "m",
    origin: "top_left",
    objects: [],
    exits: [
      { id: "exit-1", label: "South exit", wall: "south", positionM: 4, widthM: 2, clearanceZone: { x: 3, y: 9, width: 2, depth: 1 }, source: "venue" },
      { id: "exit-2", label: "East exit", wall: "east", positionM: 5, widthM: 2, clearanceZone: { x: 7, y: 4, width: 1, depth: 2 }, source: "venue" },
    ],
    aisles: [
      { id: "aisle-1", label: "Cross aisle", type: "cross_aisle", x: 1, y: 5, width: 6, depth: 1.2, widthM: 1.2 },
    ],
    validation: { passed: true, issues: [], errorCount: 0, warningCount: 0 },
    bom: [],
    assumptions: ["Test plan"],
    warnings: [],
    version: 1,
    revision: 1,
    requiresReview: true,
    downstreamStale: false,
    staleArtifacts: [],
    createdAt: "2027-01-01T00:00:00.000Z",
    updatedAt: "2027-01-01T00:00:00.000Z",
    generatedBy: "test-advisor",
    disclaimer: DESIGN_PLAN_DISCLAIMER,
    ...overrides,
  };
  return base as DesignPlan;
}

/** Grand wedding with deliberately wrong ratios: cramped room, 8-seat tables,
 * too few bars/toilets/buffets, small stage, missing grand zones, weak egress. */
function makeCrampedGrandWeddingPlan(): DesignPlan {
  const tables = repeat(100, () => obj("round_table", "Round table", { width: 1.8, depth: 1.8, seats: 8, layer: "seating" }));
  const objects: DesignObject[] = [
    ...tables,
    obj("stage", "Stage", { width: 6, depth: 3, layer: "stage" }),
    ...repeat(2, () => obj("buffet_counter", "Buffet counter", { width: 3, depth: 0.9, layer: "catering" })),
    obj("bar_counter", "Bar counter", { width: 3, depth: 0.9, layer: "catering" }),
    ...repeat(2, () => obj("toilet_unit", "Toilet unit", { width: 2, depth: 2 })),
    obj("generator", "Generator", { width: 2, depth: 1.2, layer: "power" }),
  ];
  return makePlan({
    eventType: "wedding",
    eventTypeLabel: "Wedding",
    layoutMode: "banquet",
    guestCount: 5000,
    seatedCapacity: 800,
    room: { lengthM: 50, widthM: 40, areaM2: 2000, ceilingHeightM: 4 },
    objects,
    exits: [
      { id: "exit-1", label: "South exit", wall: "south", positionM: 10, widthM: 2, clearanceZone: { x: 9, y: 49, width: 2, depth: 1 }, source: "venue" },
      { id: "exit-2", label: "East exit", wall: "east", positionM: 20, widthM: 2, clearanceZone: { x: 39, y: 19, width: 1, depth: 2 }, source: "venue" },
    ],
    aisles: [],
    validation: {
      passed: false,
      errorCount: 1,
      warningCount: 0,
      issues: [
        {
          code: "CAPACITY_SHORTFALL",
          severity: "error",
          message: "Placed layout accommodates 800 of 5000 guests (seated / standing capacity; 4200 short).",
        },
      ],
    },
  });
}

/** Fully equipped 5,000-guest grand wedding that satisfies the advisor rules. */
function makeCompleteGrandWeddingPlan(): DesignPlan {
  const objects: DesignObject[] = [
    obj("stage", "Grand stage", { width: 12, depth: 5.5, layer: "stage" }),
    obj("mandap", "Wedding mandap", { width: 4, depth: 3, layer: "stage" }),
    ...repeat(500, () => obj("round_table", "Round table (10 seats)", { width: 1.8, depth: 1.8, seats: 10, layer: "seating" })),
    ...repeat(17, () => obj("buffet_counter", "Buffet counter", { width: 3, depth: 0.9, layer: "catering" })),
    ...repeat(7, () => obj("bar_counter", "Bar counter", { width: 3, depth: 0.9, layer: "catering" })),
    ...repeat(34, () => obj("toilet_unit", "Toilet unit", { width: 2, depth: 2 })),
    ...repeat(2, () => obj("generator", "Generator", { width: 2, depth: 1.2, layer: "power" })),
    ...repeat(2, () => obj("decor_backdrop", "Floral decor backdrop", { width: 4, depth: 1, layer: "decor" })),
    obj("entry_arch", "Welcome entry gate", { width: 4, depth: 1.5, layer: "decor" }),
    obj("registration_desk", "Guest registration desk", { width: 2.4, depth: 0.8 }),
    obj("green_room", "Bridal green room", { width: 4, depth: 3 }),
    ...repeat(5, () => obj("security_checkpoint", "Security checkpoint", { width: 2, depth: 1 })),
    obj("first_aid", "First aid station", { width: 2, depth: 1.5 }),
    obj("foh_desk", "FOH control desk", { width: 2, depth: 1, layer: "foh" }),
    obj("dance_floor", "Dance floor", { width: 6, depth: 5, layer: "seating" }),
  ];
  return makePlan({
    eventType: "wedding",
    eventTypeLabel: "Wedding",
    layoutMode: "banquet",
    guestCount: 5000,
    seatedCapacity: 5000,
    room: { lengthM: 110, widthM: 100, areaM2: 11000, ceilingHeightM: 6 },
    objects,
    exits: [
      { id: "exit-1", label: "South gate A", wall: "south", positionM: 15, widthM: 6, clearanceZone: { x: 12, y: 109, width: 6, depth: 1 }, source: "venue" },
      { id: "exit-2", label: "South gate B", wall: "south", positionM: 50, widthM: 6, clearanceZone: { x: 47, y: 109, width: 6, depth: 1 }, source: "venue" },
      { id: "exit-3", label: "South gate C", wall: "south", positionM: 85, widthM: 6, clearanceZone: { x: 82, y: 109, width: 6, depth: 1 }, source: "venue" },
      { id: "exit-4", label: "North gate A", wall: "north", positionM: 20, widthM: 6, clearanceZone: { x: 17, y: 0, width: 6, depth: 1 }, source: "venue" },
      { id: "exit-5", label: "North gate B", wall: "north", positionM: 50, widthM: 6, clearanceZone: { x: 47, y: 0, width: 6, depth: 1 }, source: "venue" },
      { id: "exit-6", label: "North gate C", wall: "north", positionM: 80, widthM: 6, clearanceZone: { x: 77, y: 0, width: 6, depth: 1 }, source: "venue" },
    ],
    aisles: [
      { id: "aisle-cross", label: "Cross aisle", type: "cross_aisle", x: 5, y: 55, width: 90, depth: 1.5, widthM: 1.5 },
      { id: "aisle-side", label: "Side aisle", type: "side_aisle", x: 4, y: 5, width: 1.5, depth: 100, widthM: 1.5 },
    ],
  });
}

/* -------------------------------------------------------------------------- */
/* Pure service tests                                                         */
/* -------------------------------------------------------------------------- */

describe("Plan Quality Advisor — deterministic rule engine", () => {
  it("flags a cramped 5,000-guest grand wedding with wrong ratios and returns exact resize + egress + budget advice", () => {
    const plan = makeCrampedGrandWeddingPlan();
    const advisor = buildPlanQualityAdvice(plan, { eventValue: 500000, designId: "design-grand-1" });

    expect(advisor.designId).toBe("design-grand-1");
    expect(advisor.feasible).toBe(false);
    expect(advisor.score).toBeLessThan(60);
    expect(["D", "F"]).toContain(advisor.grade);
    expect(advisor.summary).toMatch(/not feasible/i);

    // Room/capacity: 5000 guests in 40x50 = 2000 m² -> 0.4 m²/guest vs 1.8 min / 2.1 rec.
    expect(advisor.room).toMatchObject({
      areaM2: 2000,
      requiredAreaM2: 9000,
      areaPerGuestM2: 0.4,
      capacityStatus: "cramped",
    });
    expect(advisor.room!.recommendedWidthM).toBeGreaterThan(40);
    expect(advisor.room!.recommendedLengthM).toBeGreaterThan(50);
    expect(advisor.room!.recommendedWidthM * advisor.room!.recommendedLengthM).toBeGreaterThanOrEqual(10500);

    const checksById = Object.fromEntries(advisor.checks.map((c) => [c.id, c]));
    expect(checksById.ROOM_TOO_SMALL?.severity).toBe("error");
    expect(checksById.EGRESS_EXIT_COUNT_LOW?.severity).toBe("error");
    expect(checksById.EGRESS_WIDTH_LOW?.severity).toBe("error");
    expect(checksById.EGRESS_WIDTH_LOW?.message).toMatch(/25\.4m/);
    expect(checksById.EGRESS_LEAVE_ONE_OUT_LOW?.severity).toBe("error");
    expect(checksById.BUDGET_LOW?.severity).toBe("warning");
    expect(checksById.VALIDATION_ERRORS?.severity).toBe("error");
    // Grand-wedding rules
    expect(checksById.GRAND_WEDDING_TABLES?.severity).toBe("warning");
    expect(checksById.GRAND_WEDDING_TABLES?.message).toMatch(/10-seat|10 seats/i);
    expect(checksById.GRAND_WEDDING_TABLES?.message).toMatch(/500/);
    expect(checksById.GRAND_WEDDING_STAGE?.severity).toBe("warning");
    expect(checksById.GRAND_WEDDING_CROSS_AISLES?.severity).toBe("warning");
    expect(checksById.GRAND_WEDDING_EGRESS?.message).toMatch(/25\.4m/);

    // Composition gaps
    const missing = advisor.composition!.missingEssentials;
    for (const key of ["mandap", "decor", "entry", "registration", "green_room", "security", "bar", "toilets", "tables"]) {
      expect(missing).toContain(key);
    }
    expect(advisor.composition!.countsByType.tables).toBe(100);
    expect(advisor.composition!.ratios!.avgSeatsPerTable).toBe(8);

    // Suggestions with machine-readable actions.
    const resize = advisor.suggestions.find((s) => s.id === "resize_room");
    expect(resize?.type).toBe("room");
    expect(resize?.priority).toBe("high");
    expect(resize?.action?.kind).toBe("resize_room");
    expect(resize?.action?.params?.recommendedWidthM).toBe(advisor.room!.recommendedWidthM);
    expect(resize?.action?.params?.recommendedLengthM).toBe(advisor.room!.recommendedLengthM);

    const venue = advisor.suggestions.find((s) => s.type === "venue");
    expect(venue?.action?.kind).toBe("resize_room");
    expect(venue?.action?.params?.moveVenue).toBe(true);

    const reduce = advisor.suggestions.find((s) => s.action?.kind === "reduce_guests");
    expect(reduce?.action?.params?.toGuests).toBeLessThan(5000);
    expect(reduce?.action?.params?.toGuests).toBe(Math.floor(2000 / 1.8));

    const egress = advisor.suggestions.find((s) => s.id === "fix_egress");
    expect(egress?.action?.kind).toBe("add_components");
    expect(egress?.action?.params).toMatchObject({
      component: "exits",
      requiredExitCount: 4,
      requiredTotalExitWidthM: 25.4,
      leaveOneOutRequiredM: 12.7,
      addExits: 2,
    });

    const budget = advisor.suggestions.find((s) => s.id === "raise_budget");
    expect(budget?.type).toBe("budget");
    expect(budget?.action?.kind).toBe("change_budget");
    expect(budget?.action?.params?.suggestedMinimum).toBe(advisor.budget!.estimatedMin);
    expect(budget?.action?.params?.gap).toBeGreaterThan(0);

    expect(advisor.suggestions.some((s) => s.action?.kind === "add_components" && s.action?.params?.component === "mandap")).toBe(true);
    expect(advisor.suggestions.some((s) => s.id === "grand_wedding_10_seat_tables" && s.action?.kind === "change_layout")).toBe(true);
    // High-priority suggestions are sorted first.
    const ranks = advisor.suggestions.map((s) => ({ high: 0, medium: 1, low: 2 }[s.priority]));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));

    // Budget/tier data
    expect(advisor.budget).toMatchObject({
      eventValue: 500000,
      status: "low",
      currency: "INR",
      tier: "tier_3",
      threeDMode: "included",
      planningFee: 19999,
    });
    expect(advisor.budget!.estimatedMin!).toBeGreaterThan(500000);
    expect(advisor.budget!.estimatedMin!).toBeLessThan(advisor.budget!.estimatedMax!);
    expect(advisor.budget!.notes!.join(" ")).toMatch(/not a vendor quote/i);

    // Alternatives: bigger room + budget-fit.
    expect(advisor.alternatives!.length).toBeGreaterThanOrEqual(2);
    expect(advisor.alternatives![0].title).toMatch(/Bigger room/i);
    expect(advisor.alternatives![0].room).toEqual({
      widthM: advisor.room!.recommendedWidthM,
      lengthM: advisor.room!.recommendedLengthM,
    });
    expect(advisor.alternatives![0].layoutMode).toBe("banquet");
    expect(advisor.alternatives!.some((a) => /Budget-fit/i.test(a.title))).toBe(true);

    // Deterministic + fast (<100ms pure analysis even for 5,000 guests).
    const t0 = Date.now();
    const second = buildPlanQualityAdvice(plan, { eventValue: 500000, designId: "design-grand-1" });
    const elapsed = Date.now() - t0;
    expect(second).toEqual(advisor);
    expect(elapsed).toBeLessThan(100);
  });

  it("passes a complete 5,000-guest grand wedding with all grand rules and suggests included 3D + premium upgrades", () => {
    const plan = makeCompleteGrandWeddingPlan();
    const advisor = buildPlanQualityAdvice(plan, { eventValue: 45000000, designId: "design-grand-ok" });

    expect(advisor.feasible).toBe(true);
    expect(advisor.score).toBeGreaterThanOrEqual(90);
    expect(advisor.grade).toBe("A");
    expect(advisor.composition!.missingEssentials).toEqual([]);
    expect(advisor.room!.capacityStatus).toBe("ok");
    expect(advisor.checks.some((c) => c.severity === "error")).toBe(false);
    expect(advisor.checks.some((c) => c.id === "GRAND_WEDDING_TABLES")).toBe(false);
    expect(advisor.checks.some((c) => c.id === "GRAND_WEDDING_STAGE")).toBe(false);
    expect(advisor.checks.some((c) => c.id === "GRAND_WEDDING_CROSS_AISLES")).toBe(false);

    expect(advisor.budget).toMatchObject({
      status: "premium",
      tier: "tier_3",
      threeDMode: "included",
      planningFee: 19999,
    });
    const threeD = advisor.suggestions.find((s) => s.action?.kind === "upgrade_3d");
    expect(threeD?.type).toBe("upgrade");
    expect(threeD?.action?.params).toMatchObject({ tier: "tier_3", included: true, threeDMode: "included" });
    expect(advisor.suggestions.some((s) => s.id === "premium_upgrade" && s.type === "upgrade")).toBe(true);
    expect(advisor.alternatives!.length).toBeGreaterThanOrEqual(2);
  });

  it("recommends downsizing + premium upsell for a small birthday in a much-too-large room", () => {
    const plan = generateDesignPlan({
      eventType: "birthday",
      guestCount: 30,
      layoutMode: "banquet",
      room: { lengthM: 25, widthM: 20 },
    });
    const advisor = buildPlanQualityAdvice(plan, { eventValue: 300000, designId: "design-bday" });

    expect(advisor.room!.capacityStatus).toBe("spacious");
    expect(advisor.room!.areaPerGuestM2).toBeGreaterThan(2 * 2.1);
    expect(advisor.room!.recommendedWidthM).toBeLessThan(25);
    expect(advisor.room!.recommendedLengthM).toBeLessThan(20);
    expect(advisor.room!.recommendedWidthM * advisor.room!.recommendedLengthM).toBeCloseTo(30 * 2.1 * 1.2, 0);

    expect(advisor.budget).toMatchObject({
      status: "premium",
      tier: "tier_2",
      threeDMode: "optional",
      planningFee: 9999,
    });

    const downsize = advisor.suggestions.find((s) => s.id === "downsize_room");
    expect(downsize?.type).toBe("room");
    expect(downsize?.action?.kind).toBe("resize_room");
    expect(downsize?.action?.params?.downsize).toBe(true);
    expect(downsize?.action?.params?.recommendedWidthM).toBe(advisor.room!.recommendedWidthM);

    const upsell = advisor.suggestions.find((s) => s.id === "upsell_spacious");
    expect(upsell?.type).toBe("upgrade");
    expect(upsell?.action?.kind).toBe("add_components");
    expect(upsell?.action?.params?.components).toEqual(expect.arrayContaining(["lounge", "photo_booth", "premium_decor"]));

    const premium = advisor.suggestions.find((s) => s.id === "premium_upgrade");
    expect(premium?.type).toBe("upgrade");
    expect(premium?.action?.kind).toBe("add_components");

    const threeD = advisor.suggestions.find((s) => s.action?.kind === "upgrade_3d");
    expect(threeD?.action?.params).toMatchObject({ tier: "tier_2", optional: true, included: false });

    expect(advisor.feasible).toBe(true);
    expect(advisor.score).toBeGreaterThanOrEqual(90);
    expect(advisor.grade).toBe("A");

    expect(advisor.alternatives![0].title).toMatch(/Right-sized room/i);
    expect(advisor.alternatives![0].room!.widthM).toBeLessThan(25);
    expect(advisor.alternatives![0].room!.lengthM).toBeLessThan(20);
    expect(advisor.alternatives!.length).toBeGreaterThanOrEqual(2);
  });

  it("returns a realistic minimum and a scaled-down budget-fit alternative when the budget is too low", () => {
    const plan = generateDesignPlan({
      eventType: "corporate_conference",
      guestCount: 160,
      layoutMode: "theatre",
      room: { lengthM: 18, widthM: 14 },
    });
    const advisor = buildPlanQualityAdvice(plan, { eventValue: 90000, designId: "design-low-budget" });

    expect(advisor.room!.capacityStatus).toBe("ok");
    expect(advisor.budget!.status).toBe("low");
    expect(advisor.budget!.estimatedMin!).toBeGreaterThan(90000);
    expect(advisor.budget!.estimatedMax!).toBeGreaterThan(advisor.budget!.estimatedMin!);
    expect(advisor.budget!.notes!.join(" ")).toMatch(/below the realistic minimum/i);

    const budgetCheck = advisor.checks.find((c) => c.id === "BUDGET_LOW");
    expect(budgetCheck?.severity).toBe("warning");
    expect(budgetCheck?.message).toContain("₹");

    const raise = advisor.suggestions.find((s) => s.id === "raise_budget");
    expect(raise?.type).toBe("budget");
    expect(raise?.priority).toBe("high");
    expect(raise?.action?.kind).toBe("change_budget");
    expect(raise?.action?.params?.suggestedMinimum).toBe(advisor.budget!.estimatedMin);
    expect(raise?.action?.params?.currentBudget).toBe(90000);
    expect(raise?.action?.params?.gap).toBe(advisor.budget!.estimatedMin! - 90000);

    const scaleDown = advisor.suggestions.find((s) => s.action?.kind === "reduce_guests");
    expect(scaleDown?.type).toBe("layout");
    expect(scaleDown?.priority).toBe("high");
    expect(scaleDown?.action?.params?.toGuests).toBeGreaterThanOrEqual(1);
    expect(scaleDown?.action?.params?.toGuests).toBeLessThan(160);
    expect(scaleDown?.action?.params?.layoutMode).toBe("theatre");
    expect(advisor.suggestions.some((s) => s.id === "simplify_services")).toBe(true);

    const budgetAlt = advisor.alternatives!.find((a) => /Budget-fit/i.test(a.title));
    expect(budgetAlt).toBeTruthy();
    expect(budgetAlt!.estimatedBudget).toBe(90000);
    expect(budgetAlt!.room).toEqual({ widthM: 14, lengthM: 18 });
    expect(budgetAlt!.layoutMode).toBe("theatre");
    expect(advisor.alternatives!.length).toBeGreaterThanOrEqual(2);
  });

  it("handles corporate classroom plans with no budget set (estimate + planning fee tier) and missing zones", () => {
    const generated = generateDesignPlan({
      eventType: "corporate_conference",
      guestCount: 100,
      layoutMode: "classroom",
      room: { lengthM: 20, widthM: 16 },
    });
    const unset = buildPlanQualityAdvice(generated, { designId: "design-class" });
    expect(unset.budget!.status).toBe("unset");
    expect(unset.budget!.eventValue).toBeUndefined();
    expect(unset.budget!.estimatedMin).toBeGreaterThan(0);
    expect(unset.budget!.tier).toBe("tier_1");
    expect(unset.budget!.threeDMode).toBe("none");
    expect(unset.budget!.planningFee).toBe(4999);
    expect(unset.checks.find((c) => c.id === "BUDGET_UNSET")?.severity).toBe("info");
    const setBudget = unset.suggestions.find((s) => s.id === "set_budget");
    expect(setBudget?.type).toBe("budget");
    expect(setBudget?.action?.kind).toBe("change_budget");
    expect(setBudget?.action?.params?.suggestedMinimum).toBe(unset.budget!.estimatedMin);
    expect(setBudget?.action?.params?.tier).toBe("tier_1");
    expect(setBudget?.action?.params?.threeDMode).toBe("none");
    expect(unset.composition!.missingEssentials).toEqual([]);
    expect(unset.grade).toBe("A");

    // Hand-crafted corporate theatre plan missing stage, FOH and LED wall for 120 guests.
    const bare = makePlan({
      eventType: "corporate_conference",
      eventTypeLabel: "Corporate Conference",
      layoutMode: "theatre",
      guestCount: 120,
      seatedCapacity: 120,
      room: { lengthM: 18, widthM: 10, areaM2: 180, ceilingHeightM: 3.5 },
      objects: repeat(6, () => obj("chair_row", "Chair row", { width: 4, depth: 0.9, seats: 20, layer: "seating" })),
    });
    const result = buildPlanQualityAdvice(bare, { eventValue: 200000 });
    expect(result.room!.capacityStatus).toBe("ok");
    expect(result.composition!.missingEssentials).toEqual(expect.arrayContaining(["stage", "foh", "led_wall"]));
    expect(result.composition!.missingEssentials).not.toContain("tables");
    for (const key of ["stage", "foh", "led_wall"]) {
      expect(result.checks.find((c) => c.id === `ESSENTIAL_${key.toUpperCase()}`)?.severity).toBe("warning");
      const suggestion = result.suggestions.find((s) => s.id === `add_${key}`);
      expect(suggestion?.type).toBe("components");
      expect(suggestion?.action?.kind).toBe("add_components");
      expect(suggestion?.action?.params?.component).toBe(key);
    }
    expect(result.budget!.status).toBe("ok");
    expect(result.budget!.tier).toBe("tier_2");
    expect(result.budget!.threeDMode).toBe("optional");
    expect(result.feasible).toBe(true);
  });

  it("validates input overrides, accepts Indian currency strings and exposes documented thresholds", () => {
    const plan = makePlan();
    const parsed = buildPlanQualityAdvice(plan, { budget: "₹3,50,000" });
    expect(parsed.budget!.eventValue).toBe(350000);
    expect(parsed.budget!.tier).toBe("tier_2");
    expect(parsed.budget!.threeDMode).toBe("optional");

    const override = buildPlanQualityAdvice(plan, { guestCount: 300 });
    expect(override.room!.capacityStatus).toBe("cramped");
    expect(override.composition!.missingEssentials.length).toBeGreaterThan(0);

    expect(() => buildPlanQualityAdvice(plan, { guestCount: -5 })).toThrow(DesignInputError);
    expect(() => buildPlanQualityAdvice(plan, { guestCount: "abc" })).toThrow(/guestCount/);
    expect(() => buildPlanQualityAdvice(plan, { eventValue: "not money" })).toThrow(/eventValue/);
    expect(() => buildPlanQualityAdvice(plan, { eventValue: -10 })).toThrow(/eventValue/);

    // Tier boundaries via the pure rule engine.
    expect(buildPlanQualityAdvice(plan, { eventValue: 199999 }).budget!.tier).toBe("tier_1");
    expect(buildPlanQualityAdvice(plan, { eventValue: 200000 }).budget!.tier).toBe("tier_2");
    expect(buildPlanQualityAdvice(plan, { eventValue: 500000 }).budget!.tier).toBe("tier_3");

    expect(PLAN_QUALITY_ADVISOR_THRESHOLDS.areaPerGuestM2.banquet).toEqual({ min: 1.8, recommended: 2.1 });
    expect(PLAN_QUALITY_ADVISOR_THRESHOLDS.areaPerGuestM2.standing).toEqual({ min: 0.65, recommended: 0.8 });
    expect(PLAN_QUALITY_ADVISOR_THRESHOLDS.codeProfile.mmPerPerson).toBe(5.08);
    expect(PLAN_QUALITY_ADVISOR_THRESHOLDS.grandWedding.seatsPerTable).toBe(10);
    expect(PLAN_QUALITY_ADVISOR_THRESHOLDS.scoring.weights.capacity).toBe(30);
  });
});

/* -------------------------------------------------------------------------- */
/* Route tests (mocked auth + in-memory Firestore)                            */
/* -------------------------------------------------------------------------- */

describe("Plan Quality Advisor API routes", () => {
  let server: Server;
  let baseUrl = "";

  const request = (method: string, path: string, data?: any) =>
    axios.request({
      method: method as any,
      url: `${baseUrl}${path}`,
      data,
      validateStatus: () => true,
      headers: { "Content-Type": "application/json" },
    });

  function seedDesign(designId = "design-adv-1", ownerId = "owner-1") {
    const plan = generateDesignPlan({
      eventType: "birthday",
      guestCount: 30,
      layoutMode: "banquet",
      room: { lengthM: 25, widthM: 20 },
    });
    mockFs.seed("event_designs", designId, {
      ...plan,
      designId,
      ownerId,
      createdAt: "2027-01-01T00:00:00.000Z",
      updatedAt: "2027-01-01T00:00:00.000Z",
    });
  }

  beforeAll(async () => {
    const app = express();
    app.use(express.json({ limit: "2mb" }));
    app.use("/api/design", designRouter);
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => resolve());
    });
    const addr: any = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(() => {
    mockFs.reset();
    mockUser = { uid: "owner-1", role: "user" };
    seedDesign();
  });

  it("POST /api/design/:id/advisor returns owner-only advice using the saved plan", async () => {
    const res = await request("post", "/api/design/design-adv-1/advisor", { eventValue: 300000 });
    expect(res.status).toBe(200);
    expect(res.data.success).toBe(true);
    expect(res.data.advisor).toMatchObject({
      designId: "design-adv-1",
      feasible: true,
      grade: "A",
    });
    expect(res.data.advisor.room.capacityStatus).toBe("spacious");
    expect(res.data.advisor.budget).toMatchObject({
      eventValue: 300000,
      status: "premium",
      tier: "tier_2",
      threeDMode: "optional",
      planningFee: 9999,
      currency: "INR",
    });
    expect(Array.isArray(res.data.advisor.checks)).toBe(true);
    expect(res.data.advisor.suggestions.some((s: any) => s.action?.kind === "upgrade_3d")).toBe(true);
    expect(res.data.advisor.alternatives.length).toBeGreaterThanOrEqual(2);
    expect(res.data.thresholds.codeProfile.mmPerPerson).toBe(5.08);

    // Not the owner and not an admin -> 403.
    mockUser = { uid: "other-user", role: "user" };
    const forbidden = await request("post", "/api/design/design-adv-1/advisor");
    expect(forbidden.status).toBe(403);
    expect(forbidden.data.code).toBe("DESIGN_FORBIDDEN");

    // Admin can review any design.
    mockUser = { uid: "admin-1", role: "admin" };
    const admin = await request("post", "/api/design/design-adv-1/advisor");
    expect(admin.status).toBe(200);

    // Missing design -> 404; missing auth -> 401.
    const missing = await request("post", "/api/design/does-not-exist/advisor");
    expect(missing.status).toBe(404);
    mockUser = null;
    const unauth = await request("post", "/api/design/design-adv-1/advisor");
    expect(unauth.status).toBe(401);
  });

  it("applies body overrides (guestCount, budget) and admin-configured planning fees", async () => {
    mockFs.seed("config", "planning_fees", {
      tiers: {
        tier_2: { planningFee: 12999, threeDMode: "included" },
      },
    });
    const res = await request("post", "/api/design/design-adv-1/advisor", {
      guestCount: 300,
      budget: "₹4,00,000",
    });
    expect(res.status).toBe(200);
    expect(res.data.advisor.room.capacityStatus).toBe("cramped");
    expect(res.data.advisor.composition.countsByType.tables).toBe(4);
    expect(res.data.advisor.budget).toMatchObject({
      eventValue: 400000,
      tier: "tier_2",
      planningFee: 12999,
      threeDMode: "included",
    });
    expect(res.data.advisor.suggestions.some((s: any) => s.action?.kind === "resize_room")).toBe(true);

    const badGuest = await request("post", "/api/design/design-adv-1/advisor", { guestCount: "abc" });
    expect(badGuest.status).toBe(400);
    expect(badGuest.data.code).toBe("ADVISOR_INPUT_INVALID");

    const badBudget = await request("post", "/api/design/design-adv-1/advisor", { eventValue: "not money" });
    expect(badBudget.status).toBe(400);
    expect(badBudget.data.code).toBe("ADVISOR_INPUT_INVALID");
  });

  it("POST /api/design/advisor requires a saved designId (rejects raw unsaved plan JSON) and enforces ownership", async () => {
    const ok = await request("post", "/api/design/advisor", {
      designId: "design-adv-1",
      eventValue: 100000,
    });
    expect(ok.status).toBe(200);
    expect(ok.data.success).toBe(true);
    expect(ok.data.advisor.designId).toBe("design-adv-1");

    const rawPlan = await request("post", "/api/design/advisor", {
      plan: { eventType: "wedding", guestCount: 5000, room: { lengthM: 40, widthM: 50 } },
    });
    expect(rawPlan.status).toBe(400);
    expect(rawPlan.data.code).toBe("DESIGN_ID_REQUIRED");

    mockUser = { uid: "other-user", role: "user" };
    const forbidden = await request("post", "/api/design/advisor", { designId: "design-adv-1" });
    expect(forbidden.status).toBe(403);
  });

  it("service method rejects missing design ids and uses defaults when fee config is absent", async () => {
    await expect(
      PlanQualityAdvisorService.adviseDesign("", { uid: "owner-1" }, {})
    ).rejects.toMatchObject({ code: "DESIGN_ID_REQUIRED", status: 400 });
    const result = await PlanQualityAdvisorService.adviseDesign("design-adv-1", { uid: "owner-1" }, {});
    expect(result.advisor.budget!.tier).toBe("tier_1");
    expect(result.advisor.budget!.planningFee).toBe(4999);
    expect(result.thresholds).toBe(PLAN_QUALITY_ADVISOR_THRESHOLDS);
  });
});
