/**
 * Grand-wedding (5,000 guest) planner and validation regression tests.
 * Covers the 1 Jan 2027 fix: 10-seat tables, interior cross aisles/service lane,
 * grand stage/dance scale, scaled bars/buffets/toilets/food stalls, egress
 * width, and wedding showpieces (mandap, entry gate, decor, security, VIP rooms).
 */

import {
  calculateSeatedCapacity,
  generateDesignPlan,
  recalculateBom,
  validateDesignPlan,
} from "../services/design/design_planner";
import { DesignPlan } from "../services/design/design_types";

function grandWeddingRequest() {
  return {
    eventTitle: "Grand Wedding 5000",
    eventType: "wedding",
    guestCount: 5000,
    layoutMode: "banquet",
    room: {
      lengthM: 118,
      widthM: 120,
      openSky: true,
      exits: [
        { id: "ex-1", label: "Gate 1 (2m)", wall: "south" as const, positionM: 20, widthM: 2 },
        { id: "ex-2", label: "Gate 2 (2m)", wall: "south" as const, positionM: 60, widthM: 2 },
        { id: "ex-3", label: "Gate 3 (2m)", wall: "north" as const, positionM: 30, widthM: 2 },
        { id: "ex-4", label: "Gate 4 (2m)", wall: "north" as const, positionM: 90, widthM: 2 },
      ],
    },
    venueKind: "open_ground",
    mustHaves: ["tent", "dance floor", "buffet", "bar", "stage"],
    services: ["catering", "decor"],
  };
}

function objectsOfType(plan: DesignPlan, type: string) {
  return plan.objects.filter((o) => o.type === type);
}

function clonePlan(plan: DesignPlan): DesignPlan {
  return JSON.parse(JSON.stringify(plan));
}

describe("Grand wedding 5000 planner scale", () => {
  const plan = generateDesignPlan(grandWeddingRequest() as any);

  it("produces a valid, error-free layout within the 2000-object limit", () => {
    expect(plan.validation.passed).toBe(true);
    expect(plan.validation.errorCount).toBe(0);
    expect(plan.validation.warningCount).toBe(0);
    expect(plan.room.openSky).toBe(true);
    expect(plan.objects.length).toBeLessThanOrEqual(2000);
    expect(plan.objects.length).toBeGreaterThan(400);
    expect(calculateSeatedCapacity(plan.objects)).toBe(plan.seatedCapacity);
    expect(plan.seatedCapacity).toBeGreaterThanOrEqual(5000);
    expect(plan.bom).toEqual(recalculateBom(plan.objects));
  });

  it("uses ~500 10-seat round tables (not 625 × 8-seat tables)", () => {
    const tables = objectsOfType(plan, "round_table");
    expect(tables.length).toBe(500);
    expect(tables.every((t) => t.metadata?.seats === 10)).toBe(true);
    expect(tables.every((t) => t.width >= 1.9 && t.width <= 2.2)).toBe(true);
    const tableBom = plan.bom.find((b) => b.itemType === "round_table");
    const chairBom = plan.bom.find((b) => b.itemType === "chair");
    expect(tableBom?.quantity).toBe(500);
    expect(chairBom?.quantity).toBe(5000);
  });

  it("scales stage, runway, dance floor and wedding showpieces", () => {
    const stage = objectsOfType(plan, "stage")[0];
    expect(stage.width).toBeGreaterThanOrEqual(20);
    expect(stage.depth).toBeGreaterThanOrEqual(8);
    expect(objectsOfType(plan, "stage_runway").length).toBeGreaterThanOrEqual(1);
    const dance = objectsOfType(plan, "dance_floor")[0];
    expect(dance.width).toBeGreaterThanOrEqual(18);
    expect(dance.depth).toBeGreaterThanOrEqual(18);
    expect(dance.width * dance.depth).toBeGreaterThanOrEqual(225);

    expect(objectsOfType(plan, "mandap").length).toBeGreaterThanOrEqual(1);
    expect(objectsOfType(plan, "entry_gate").length).toBeGreaterThanOrEqual(1);
    expect(objectsOfType(plan, "stage_backdrop").length).toBeGreaterThanOrEqual(1);
    expect(objectsOfType(plan, "decor_piece").length).toBeGreaterThanOrEqual(1);
    expect(objectsOfType(plan, "truss").length).toBeGreaterThanOrEqual(1);
    expect(objectsOfType(plan, "led_wall").length).toBeGreaterThanOrEqual(1);
    expect(objectsOfType(plan, "security_post").length).toBeGreaterThanOrEqual(2);
    expect(objectsOfType(plan, "registration_desk").length).toBeGreaterThanOrEqual(2);
    expect(objectsOfType(plan, "green_room").length).toBeGreaterThanOrEqual(2);
    expect(objectsOfType(plan, "first_aid").length).toBeGreaterThanOrEqual(1);
    expect(objectsOfType(plan, "food_stall").length).toBeGreaterThanOrEqual(8);
    expect(objectsOfType(plan, "tent").length).toBeGreaterThanOrEqual(1);
    expect(objectsOfType(plan, "foh_desk").length).toBeGreaterThanOrEqual(1);
    expect(objectsOfType(plan, "generator").length).toBeGreaterThanOrEqual(2);
  });

  it("scales bars, buffets and toilets to the 5000-guest ratios", () => {
    const bars = objectsOfType(plan, "bar_counter");
    const barFront = bars.reduce((s, b) => s + Math.max(b.width, b.depth), 0);
    expect(bars.length).toBeGreaterThanOrEqual(20);
    expect(barFront).toBeGreaterThanOrEqual(75 - 0.01); // 1.5m per 100 guests

    const buffets = objectsOfType(plan, "buffet_counter");
    expect(buffets.length).toBeGreaterThanOrEqual(30);
    expect(buffets.reduce((s, b) => s + Math.max(b.width, b.depth), 0)).toBeGreaterThanOrEqual(150);

    const toilets = objectsOfType(plan, "toilet_unit");
    expect(toilets.length).toBeGreaterThanOrEqual(100); // 1 per 50 guests
    expect(toilets.some((t) => /accessible/i.test(t.label))).toBe(true);
  });

  it("adds enough exit gates and clear width for IBC egress (≥25.4m for 5000)", () => {
    const totalWidth = plan.exits.reduce((s, e) => s + e.widthM, 0);
    expect(totalWidth).toBeGreaterThanOrEqual(25.4);
    expect(plan.exits.length).toBeGreaterThanOrEqual(6);
    expect(plan.exits.every((e) => e.widthM >= 2 && e.widthM <= 4)).toBe(true);
    expect(plan.exits.some((e) => e.source === "assumed")).toBe(true);
    expect(plan.assumptions.join(" ")).toMatch(/egress-width target/i);
  });

  it("adds interior cross aisles, a main central aisle and a service lane", () => {
    expect(Math.min(...plan.aisles.map((a) => a.widthM))).toBeGreaterThanOrEqual(1.5);
    const interiorCross = plan.aisles.filter(
      (a) => a.type === "cross_aisle" && a.id !== "aisle-cross" && !/front/i.test(a.label)
    );
    const bands = new Set(interiorCross.map((a) => `${Math.round(a.y * 10) / 10}:${Math.round(a.depth * 10) / 10}`));
    expect(bands.size).toBeGreaterThanOrEqual(3);
    expect(interiorCross.every((a) => a.widthM >= 1.2)).toBe(true);
    expect(plan.aisles.some((a) => a.type === "center_aisle" && a.widthM >= 1.5)).toBe(true);
    expect(plan.aisles.some((a) => a.type === "service_aisle" && a.widthM >= 1.2)).toBe(true);
    expect(plan.aisles.some((a) => a.id === "aisle-rear")).toBe(true);
  });

  it("also scales the large cabaret variant to 10-seat tables and interior aisles", () => {
    const cabaret = generateDesignPlan({ ...grandWeddingRequest(), layoutMode: "cabaret" } as any);
    expect(cabaret.layoutMode).toBe("cabaret");
    expect(cabaret.validation.passed).toBe(true);
    expect(cabaret.seatedCapacity).toBeGreaterThanOrEqual(5000);
    const tables = objectsOfType(cabaret, "cabaret_table");
    expect(tables.length).toBeLessThanOrEqual(550);
    expect(tables.length).toBeGreaterThanOrEqual(450);
    expect(tables.every((t) => t.metadata?.seats === 10)).toBe(true);
    const interiorCross = cabaret.aisles.filter(
      (a) => a.type === "cross_aisle" && a.id !== "aisle-cross" && !/front/i.test(a.label)
    );
    const bands = new Set(interiorCross.map((a) => `${Math.round(a.y * 10) / 10}:${Math.round(a.depth * 10) / 10}`));
    expect(bands.size).toBeGreaterThanOrEqual(3);
    expect(cabaret.aisles.some((a) => a.type === "service_aisle")).toBe(true);
  });
});

describe("Grand wedding validation rules reject the old broken plan patterns", () => {
  const plan = generateDesignPlan(grandWeddingRequest() as any);
  const issueCodes = (p: DesignPlan) => validateDesignPlan(p).issues.map((i) => i.code);

  it("flags total exit width below occupant load × 5.08mm", () => {
    const bad = clonePlan(plan);
    bad.exits = bad.exits.slice(0, 4).map((e) => ({ ...e, widthM: 2 }));
    const codes = issueCodes(bad);
    expect(codes).toContain("INSUFFICIENT_EXIT_WIDTH");
    expect(codes).toContain("INSUFFICIENT_EXITS");
  });

  it("flags insufficient bars, buffets and toilets", () => {
    const noBars = clonePlan(plan);
    noBars.objects = noBars.objects.filter((o) => o.type !== "bar_counter");
    expect(issueCodes(noBars)).toContain("INSUFFICIENT_BAR_PROVISION");

    const fewBuffets = clonePlan(plan);
    fewBuffets.objects = fewBuffets.objects.filter((o) => o.type !== "buffet_counter");
    expect(issueCodes(fewBuffets)).toContain("INSUFFICIENT_BUFFET_PROVISION");

    const fewToilets = clonePlan(plan);
    fewToilets.objects = fewToilets.objects.filter((o) => o.type !== "toilet_unit");
    expect(issueCodes(fewToilets)).toContain("INSUFFICIENT_TOILET_PROVISION");
  });

  it("flags insufficient food stalls for large open-ground standing events", () => {
    const festival = generateDesignPlan({
      eventType: "concert_festival",
      guestCount: 5000,
      layoutMode: "standing",
      room: {
        lengthM: 70,
        widthM: 80,
        openSky: true,
        exits: [
          { id: "a", wall: "south", positionM: 15, widthM: 6 },
          { id: "b", wall: "south", positionM: 40, widthM: 6 },
          { id: "c", wall: "south", positionM: 65, widthM: 6 },
          { id: "d", wall: "north", positionM: 12, widthM: 6 },
          { id: "e", wall: "north", positionM: 28, widthM: 6 },
          { id: "f", wall: "north", positionM: 52, widthM: 6 },
        ],
      },
    });
    expect(festival.validation.passed).toBe(true);
    const bad = clonePlan(festival);
    bad.objects = bad.objects.filter((o) => o.type !== "food_stall");
    expect(issueCodes(bad)).toContain("INSUFFICIENT_FOOD_COUNTER_PROVISION");
  });

  it("flags missing interior cross aisles and service lane for large seated layouts", () => {
    const noCross = clonePlan(plan);
    noCross.aisles = noCross.aisles.filter(
      (a) => !(a.type === "cross_aisle" && a.id !== "aisle-cross" && !/front/i.test(a.label))
    );
    expect(issueCodes(noCross)).toContain("MISSING_CROSS_AISLES");

    const noServiceLane = clonePlan(plan);
    noServiceLane.aisles = noServiceLane.aisles.filter((a) => a.type !== "service_aisle");
    expect(issueCodes(noServiceLane)).toContain("MISSING_SERVICE_LANE");
  });

  it("flags undersized stage, dance floor and 8-seat tables for a 5000-guest wedding", () => {
    const oldStage = clonePlan(plan);
    const stage = oldStage.objects.find((o) => o.type === "stage")!;
    stage.width = 12;
    stage.depth = 5.5;
    expect(issueCodes(oldStage)).toContain("STAGE_TOO_SMALL_FOR_GUESTS");

    const oldDance = clonePlan(plan);
    const dance = oldDance.objects.find((o) => o.type === "dance_floor")!;
    dance.width = 10;
    dance.depth = 10;
    expect(issueCodes(oldDance)).toContain("DANCE_FLOOR_TOO_SMALL_FOR_GUESTS");

    const oldTables = clonePlan(plan);
    for (const table of oldTables.objects.filter((o) => o.type === "round_table")) {
      table.metadata = { ...(table.metadata ?? {}), seats: 8 };
      table.label = table.label.replace("10 seats", "8 seats");
    }
    expect(issueCodes(oldTables)).toContain("LARGE_BANQUET_TABLE_SIZE_LOW");
  });
});
