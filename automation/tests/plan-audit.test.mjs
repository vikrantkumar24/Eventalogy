import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  HIGHLIGHT_DESIGN_IDS,
  aggregateAuditFaults,
  auditPlan,
  auditPlans,
  check3DReadiness,
  checkBudget,
  checkEgress,
  computeTableSeats,
  expectedDanceFloor,
  expectedServiceRatios,
  expectedStageSize,
  extractEventValue,
  normalizeEventType,
  normalizeLayout,
  recommendDimensions,
  redactPii,
  tierForEventValue,
} from "../lib/plan-audit.mjs";
import {
  buildPlanAuditReport,
  loadFixturePlans,
  parsePlanAuditArgs,
  renderPlanAuditMarkdown,
  runPlanAuditCli,
  sanitizePlanRecord,
} from "../run-plan-audit.mjs";
import { normalizePlanAuditReport } from "../run-automation.mjs";
import { buildFixPrompt, collectFixFaults } from "../feedback-loop.mjs";

const FIXTURES_DIR = path.resolve("fixtures/plans");
const loaded = loadFixturePlans({ dir: FIXTURES_DIR });
const passEntry = loaded.entries.find((e) => e && e.fixture?.id === "audit-good-wedding-300-pass");
const failEntry = loaded.entries.find((e) => e && e.fixture?.id === "audit-grand-wedding-5000-fail");
const PASS_PLAN = passEntry.plan;
const FAIL_PLAN = failEntry.plan;
const PASS_AUDIT = auditPlan(PASS_PLAN);
const FAIL_AUDIT = auditPlan(FAIL_PLAN);

function fixtureEntries() {
  return loaded.entries.filter((e) => e && !e.error);
}

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function basePlan(overrides = {}) {
  const plan = {
    schemaVersion: "EVENT-DESIGN-2026-V1",
    designId: "unit-plan",
    eventTitle: "Unit Plan",
    eventType: "wedding",
    layoutMode: "banquet",
    guestCount: 100,
    seatedCapacity: 100,
    room: { lengthM: 22, widthM: 22, ceilingHeightM: 4, openSky: false, areaM2: 484 },
    exits: [
      { id: "e1", wall: "south", widthM: 2, positionM: 5, source: "venue" },
      { id: "e2", wall: "north", widthM: 2, positionM: 5, source: "venue" },
    ],
    aisles: [],
    objects: [],
    bom: [],
    validation: { passed: true, issues: [], errorCount: 0, warningCount: 0 },
    assumptions: ["unit test"],
    warnings: [],
    ...overrides,
  };
  return plan;
}

test("fixtures load both audit regression plans with metadata and all existing fixtures", () => {
  assert.ok(passEntry, "good wedding fixture present");
  assert.ok(failEntry, "grand wedding failure fixture present");
  assert.equal(passEntry.fixture.expectedAuditStatus, "pass");
  assert.equal(failEntry.fixture.expectedAuditStatus, "fail");
  assert.ok(loaded.entries.length >= 18, `expected >=18 fixtures, got ${loaded.entries.length}`);
  assert.ok(fixtureEntries().some((e) => e.fixture.benchmarkId === "FEST-5000"));
});

test("good wedding plan passes 100/100 with zero findings and helpful suggestions", () => {
  assert.equal(PASS_AUDIT.status, "pass");
  assert.equal(PASS_AUDIT.score, 100);
  assert.deepEqual(PASS_AUDIT.findings, []);
  assert.ok(PASS_AUDIT.suggestions.length >= 1);
  assert.equal(PASS_AUDIT.threeD.ready, true);
  assert.equal(PASS_AUDIT.threeD.missingHeightCount, 0);
  assert.equal(PASS_AUDIT.threeD.unsupportedTypeCount, 0);
  assert.equal(PASS_AUDIT.budget.status, "tight");
  assert.equal(PASS_AUDIT.budget.tier, "tier_3");
  assert.equal(PASS_AUDIT.metrics.exits.requiredWidthM, 1.524);
  assert.equal(PASS_AUDIT.guestCount, 300);
  assert.equal(PASS_AUDIT.objectCount, PASS_PLAN.objects.length);
});

test("5000-guest grand wedding fixture fails with egress, scale, service, 3D and budget findings + suggestions", () => {
  assert.equal(FAIL_AUDIT.status, "fail");
  assert.equal(FAIL_AUDIT.score < 40, true);
  assert.equal(FAIL_AUDIT.highlighted, true);
  assert.equal(FAIL_AUDIT.objectCount, 704);
  const codes = FAIL_AUDIT.findings.map((f) => f.code);
  for (const code of [
    "EGRESS_WIDTH_SHORTFALL",
    "EGRESS_LEAVE_ONE_OUT_FAIL",
    "STAGE_TOO_SMALL",
    "DANCE_FLOOR_TOO_SMALL",
    "TOILETS_SHORTFALL",
    "BARS_BELOW_RATIO",
    "MISSING_DECOR",
    "MISSING_ENTRY",
    "MISSING_GREEN_ROOM",
    "MISSING_SECURITY",
    "CROSS_AISLES_LOW",
    "EXITS_ASSUMED",
    "3D_PERFORMANCE_RISK",
    "BUDGET_TOO_LOW",
  ]) {
    assert.ok(codes.includes(code), `missing expected finding ${code}; got ${codes.join(", ")}`);
  }
  const egress = FAIL_AUDIT.findings.find((f) => f.code === "EGRESS_WIDTH_SHORTFALL");
  assert.match(egress.message, /8\.4 m/);
  assert.match(egress.message, /25\.4 m/);
  assert.match(egress.message, /5000 guests/);
  assert.equal(FAIL_AUDIT.metrics.exits.requiredWidthM, 25.4);
  assert.equal(FAIL_AUDIT.metrics.exits.requiredExitCount, 4);
  assert.equal(FAIL_AUDIT.metrics.exits.totalWidthM, 8.4);
  assert.equal(FAIL_AUDIT.metrics.exits.leaveOneOutWidthM, 6);
  assert.equal(FAIL_AUDIT.metrics.exits.leaveOneOutRequiredM, 12.7);
  assert.equal(FAIL_AUDIT.metrics.stage.expectedMinAreaM2, 187);
  assert.equal(FAIL_AUDIT.metrics.danceFloor.expectedMinAreaM2, 300);
  assert.equal(FAIL_AUDIT.metrics.services.toilets, 34);
  assert.equal(FAIL_AUDIT.metrics.services.expectedToilets, 67);
  assert.equal(FAIL_AUDIT.metrics.services.bars, 4);
  assert.equal(FAIL_AUDIT.metrics.services.expectedBars, 7);
  assert.equal(FAIL_AUDIT.metrics.services.crossAisles, 1);
  assert.equal(FAIL_AUDIT.metrics.services.expectedCrossAisles, 4);
  // 3D separate report: ready data, but 704 objects is a performance risk.
  assert.equal(FAIL_AUDIT.threeD.ready, true);
  assert.equal(FAIL_AUDIT.threeD.performanceRisk, true);
  assert.ok(FAIL_AUDIT.threeD.score < 100);
  // Budget: ₹50L for 5000 guests is far below realistic range; tier/3D mode derived.
  assert.equal(FAIL_AUDIT.budget.status, "low");
  assert.equal(FAIL_AUDIT.budget.eventValue, 5000000);
  assert.equal(FAIL_AUDIT.budget.perGuest, 1000);
  assert.equal(FAIL_AUDIT.budget.tier, "tier_3");
  assert.equal(FAIL_AUDIT.budget.threeDMode, "included");
  assert.equal(FAIL_AUDIT.budget.planningRange.lowTotal, 12500000);
  // Actionable suggestions.
  const types = new Set(FAIL_AUDIT.suggestions.map((s) => s.type));
  for (const t of ["egress", "scale_component", "add_component", "budget", "performance"]) {
    assert.ok(types.has(t), `missing suggestion type ${t}; got ${[...types].join(", ")}`);
  }
  const egressSuggestion = FAIL_AUDIT.suggestions.find((s) => s.title === "Widen or add exits to meet egress width");
  assert.match(egressSuggestion.message, /25\.4 m/);
  const budgetSuggestion = FAIL_AUDIT.suggestions.find((s) => s.type === "budget" && /scale the event down/i.test(s.title));
  assert.match(budgetSuggestion.message, /2000 guests/);
  const stageSuggestion = FAIL_AUDIT.suggestions.find((s) => s.title === "Enlarge the stage");
  assert.match(stageSuggestion.message, /290 m²/);
  const toiletSuggestion = FAIL_AUDIT.suggestions.find((s) => s.title === "Add toilet units");
  assert.match(toiletSuggestion.message, /33 more toilet/);
});

test("egress helper follows IBC 5.08 mm/person, exit count thresholds, leave-one-out and wall checks", () => {
  const e5000 = checkEgress({
    guestCount: 5000,
    exits: [
      { wall: "south", widthM: 2.4, source: "assumed" },
      { wall: "east", widthM: 2, source: "assumed" },
      { wall: "west", widthM: 2, source: "assumed" },
      { wall: "north", widthM: 2, source: "assumed" },
    ],
  });
  assert.equal(e5000.requiredWidthM, 25.4);
  assert.equal(e5000.requiredExitCount, 4);
  assert.equal(e5000.leaveOneOutRequiredM, 12.7);
  assert.ok(e5000.findings.some((f) => f.code === "EGRESS_WIDTH_SHORTFALL" && f.severity === "error"));
  assert.ok(e5000.findings.some((f) => f.code === "EGRESS_LEAVE_ONE_OUT_FAIL"));
  assert.ok(e5000.findings.some((f) => f.code === "EXITS_ASSUMED"));

  // 800 guests needs 3 exits (>500) and 4.064 m total width.
  const e800 = checkEgress({
    guestCount: 800,
    exits: [
      { wall: "south", widthM: 2, source: "venue" },
      { wall: "north", widthM: 2, source: "venue" },
    ],
  });
  assert.equal(e800.requiredWidthM, 4.064);
  assert.equal(e800.requiredExitCount, 3);
  assert.ok(e800.findings.some((f) => f.code === "EGRESS_EXIT_COUNT_LOW"));
  assert.ok(e800.findings.some((f) => f.code === "EGRESS_LEAVE_ONE_OUT_FAIL"));

  // 20 guests needs 1 exit; two exits on the same wall is warned; narrow exit errors.
  const e20 = checkEgress({
    guestCount: 20,
    exits: [
      { wall: "south", widthM: 0.6, source: "venue" },
      { wall: "south", widthM: 1.5, source: "venue" },
    ],
  });
  assert.equal(e20.requiredExitCount, 1);
  assert.equal(e20.requiredWidthM, 0.102);
  assert.ok(e20.findings.some((f) => f.code === "EXITS_SINGLE_WALL"));
  assert.ok(e20.findings.some((f) => f.code === "EGRESS_EXIT_TOO_NARROW"));
  assert.equal(e20.findings.some((f) => f.code === "EGRESS_WIDTH_SHORTFALL"), false);
});

test("cramped rooms recommend bigger venue dimensions, fewer guests and layout alternatives; sparse rooms warn", () => {
  const cramped = basePlan({
    guestCount: 500,
    seatedCapacity: 100,
    room: { lengthM: 25, widthM: 20, openSky: false, areaM2: 500 },
    exits: [
      { wall: "south", widthM: 3, positionM: 10, source: "assumed" },
      { wall: "north", widthM: 3, positionM: 10, source: "assumed" },
      { wall: "east", widthM: 3, positionM: 12, source: "assumed" },
    ],
    objects: [
      { id: "s", type: "stage", label: "Stage", width: 8, depth: 4, heightM: 0.6, x: 10, y: 3, layer: "stage" },
    ],
  });
  const a = auditPlan(cramped);
  assert.equal(a.status, "fail");
  const codes = a.findings.map((f) => f.code);
  assert.ok(codes.includes("ROOM_TOO_SMALL"));
  assert.ok(codes.includes("CAPACITY_SHORTFALL"));
  assert.ok(codes.includes("MISSING_DANCE_FLOOR"));
  const bigger = a.suggestions.find((s) => s.type === "bigger_venue");
  assert.ok(bigger);
  // 500 guests × 2.7 rec = 1350 m², aspect 20:25 -> ~33 × 41.5 m (rounded to 0.5)
  assert.match(bigger.message, /33 × 41\.5 m/);
  assert.ok(a.suggestions.some((s) => s.type === "reduce_guests"));
  const layoutSug = a.suggestions.find((s) => s.type === "layout_change");
  assert.ok(layoutSug && /theatre|standing|classroom/.test(layoutSug.message));

  const sparse = basePlan({
    guestCount: 40,
    seatedCapacity: 40,
    room: { lengthM: 40, widthM: 40, ceilingHeightM: 5, openSky: false, areaM2: 1600 },
    objects: [],
  });
  const s = auditPlan(sparse);
  assert.ok(s.findings.some((f) => f.code === "ROOM_SPARSE" && f.severity === "warning"));
});

test("recommendDimensions keeps aspect ratio and rounds up; table seat fallback uses 10 seats", () => {
  const dims = recommendDimensions({ widthM: 20, lengthM: 30 }, 600);
  // aspect 2/3 -> width sqrt(600*2/3)=20, length 30
  assert.deepEqual(dims, { widthM: 20, lengthM: 30, areaM2: 600 });
  const dims2 = recommendDimensions({ widthM: 10, lengthM: 10 }, 500);
  assert.equal(dims2.widthM, 22.5);
  assert.equal(dims2.lengthM, 22.5);

  const objects = [];
  for (let i = 0; i < 30; i++) objects.push({ id: `t${i}`, type: "round_table", label: `Table ${i}`, metadata: {} });
  const ts = computeTableSeats({ objects });
  assert.equal(ts.tableCount, 30);
  assert.equal(ts.seats, 300);
  assert.equal(ts.fallbackTables, 30);
  // Cabaret fallback stays 6.
  const cab = computeTableSeats({ objects: [{ type: "cabaret_table", label: "Cab", metadata: {} }] });
  assert.equal(cab.seats, 6);
  // 300 guests in 42x30 room with 30 fallback-seat tables is NOT a capacity shortfall.
  const a = auditPlan(basePlan({ guestCount: 300, seatedCapacity: 300, objects, room: { lengthM: 30, widthM: 42, areaM2: 1260 }, exits: [{ wall: "south", widthM: 2, source: "venue" }, { wall: "north", widthM: 2, source: "venue" }] }));
  assert.equal(a.findings.some((f) => f.code === "CAPACITY_SHORTFALL"), false);
  assert.equal(a.metrics.tableSeats, 300);
});

test("event-type essentials: exhibition, concert, birthday, campus and generic rules", () => {
  // Corporate exhibition: booths below ratio, missing registration/first aid/catering.
  const expo = basePlan({
    eventType: "corporate_conference",
    layoutMode: "exhibition",
    guestCount: 200,
    room: { lengthM: 25, widthM: 20, openSky: false, areaM2: 500 },
    objects: [{ id: "b1", type: "exhibition_booth", label: "Booth 1", width: 3, depth: 3, heightM: 2.5, x: 5, y: 5, layer: "seating" }],
  });
  const expoCodes = auditPlan(expo).findings.map((f) => f.code);
  for (const c of ["BOOTHS_BELOW_RATIO", "MISSING_ENTRY_REGISTRATION", "MISSING_FIRST_AID", "MISSING_CATERING"]) {
    assert.ok(expoCodes.includes(c), `expo missing ${c}: ${expoCodes.join(",")}`);
  }

  // Concert: stage too low + missing FOH/food/bars/toilets/first aid/generator/security/LED/green room.
  const concert = basePlan({
    eventType: "concert_festival",
    layoutMode: "standing",
    guestCount: 1000,
    seatedCapacity: 1200,
    room: { lengthM: 30, widthM: 40, openSky: true, areaM2: 1200 },
    exits: [
      { wall: "south", widthM: 2, source: "venue" },
      { wall: "north", widthM: 2, source: "venue" },
      { wall: "east", widthM: 2, source: "venue" },
      { wall: "west", widthM: 2, source: "venue" },
    ],
    objects: [
      { id: "st", type: "stage", label: "Stage", width: 10, depth: 8, heightM: 0.6, x: 20, y: 5, layer: "stage" },
      { id: "sa", type: "standing_area", label: "GA Floor", width: 30, depth: 20, heightM: 0.05, x: 20, y: 18, layer: "circulation", metadata: { seats: 1200 } },
    ],
  });
  const concertCodes = auditPlan(concert).findings.map((f) => f.code);
  for (const c of [
    "STAGE_TOO_LOW",
    "MISSING_FOH",
    "MISSING_CATERING",
    "MISSING_BAR",
    "MISSING_TOILETS",
    "MISSING_FIRST_AID",
    "MISSING_GENERATOR",
    "MISSING_SECURITY",
    "MISSING_LED_WALL",
    "MISSING_GREEN_ROOM",
  ]) {
    assert.ok(concertCodes.includes(c), `concert missing ${c}: ${concertCodes.join(",")}`);
  }

  // Birthday 60: missing stage, dance floor, food, bar, photo booth, decor.
  const bday = basePlan({
    eventType: "birthday",
    layoutMode: "banquet",
    guestCount: 60,
    seatedCapacity: 60,
    room: { lengthM: 12, widthM: 15, openSky: false, areaM2: 180 },
    exits: [
      { wall: "south", widthM: 1.5, source: "venue" },
      { wall: "north", widthM: 1.5, source: "venue" },
    ],
    objects: [{ id: "t1", type: "round_table", label: "Table 1", width: 1.8, depth: 1.8, heightM: 0.75, x: 5, y: 5, layer: "seating", metadata: { seats: 60 } }],
  });
  const bdayCodes = auditPlan(bday).findings.map((f) => f.code);
  for (const c of ["MISSING_STAGE", "MISSING_DANCE_FLOOR", "MISSING_CATERING", "MISSING_BAR", "MISSING_PHOTO_BOOTH", "MISSING_DECOR"]) {
    assert.ok(bdayCodes.includes(c), `birthday missing ${c}: ${bdayCodes.join(",")}`);
  }

  // Campus expo: booths below ratio, registration/first-aid/toilets missing.
  const campus = basePlan({
    eventType: "campus_event",
    layoutMode: "exhibition",
    guestCount: 500,
    room: { lengthM: 20, widthM: 30, openSky: false, areaM2: 600 },
    exits: [
      { wall: "south", widthM: 2, source: "venue" },
      { wall: "north", widthM: 2, source: "venue" },
    ],
    objects: [{ id: "b1", type: "exhibition_booth", label: "Booth", width: 3, depth: 3, heightM: 2.5, x: 5, y: 5, layer: "seating" }],
  });
  const campusCodes = auditPlan(campus).findings.map((f) => f.code);
  for (const c of ["BOOTHS_BELOW_RATIO", "MISSING_ENTRY_REGISTRATION", "MISSING_FIRST_AID", "MISSING_TOILETS"]) {
    assert.ok(campusCodes.includes(c), `campus missing ${c}: ${campusCodes.join(",")}`);
  }
});

test("helpers: layout/event normalization, stage/dance/service targets, tier boundaries", () => {
  assert.equal(normalizeLayout("Round Tables"), "banquet");
  assert.equal(normalizeLayout("theater"), "theatre");
  assert.equal(normalizeEventType("Wedding Reception"), "wedding");
  assert.equal(normalizeEventType("corporate"), "corporate_conference");
  assert.deepEqual(expectedStageSize(5000), { minAreaM2: 187, recommendedAreaM2: 290 });
  assert.deepEqual(expectedDanceFloor(5000), { minAreaM2: 300, recommendedAreaM2: 450 });
  assert.deepEqual(expectedDanceFloor(200), { minAreaM2: 16, recommendedAreaM2: 28 });
  const ratios = expectedServiceRatios({ guestCount: 5000, eventType: "wedding", layoutMode: "banquet" });
  assert.equal(ratios.foodCounters, 25);
  assert.equal(ratios.bars, 7);
  assert.equal(ratios.toilets, 67);
  assert.equal(ratios.crossAisles, 4);
  assert.equal(tierForEventValue(199999).tier, "tier_1");
  assert.equal(tierForEventValue(199999).threeDMode, "none");
  assert.equal(tierForEventValue(200000).tier, "tier_2");
  assert.equal(tierForEventValue(200000).threeDMode, "optional");
  assert.equal(tierForEventValue(499999).tier, "tier_2");
  assert.equal(tierForEventValue(500000).tier, "tier_3");
  assert.equal(tierForEventValue(500000).threeDMode, "included");
  assert.equal(tierForEventValue(null), null);
  assert.equal(extractEventValue({ budget: "₹12,50,000" }), 1250000);
  assert.equal(extractEventValue({ budgetPaise: 50000000 }), 500000);
});

test("3D readiness checks missing heights, unsupported types, invalid geometry and performance", () => {
  const objects = [];
  for (let i = 0; i < 600; i++) {
    objects.push({ id: `t${i}`, type: "round_table", label: "Table", width: 1.8, depth: 1.8, heightM: i === 0 ? null : 0.75, x: 1, y: 1 });
  }
  objects.push({ id: "bad", type: "hologram_drone", label: "Drone", width: 1, depth: 1, heightM: 1, x: 1, y: 1 });
  objects.push({ id: "broken", type: "stage", label: "Stage", width: 0, depth: 0, heightM: 1, x: 1, y: 1 });
  const td = check3DReadiness({ objects });
  assert.equal(td.missingHeightCount, 1);
  assert.equal(td.unsupportedTypeCount, 1);
  assert.equal(td.invalidGeometryCount, 1);
  assert.equal(td.performanceRisk, true);
  assert.equal(td.ready, false);
  const codes = td.findings.map((f) => f.code);
  for (const c of ["3D_MISSING_HEIGHT", "3D_UNSUPPORTED_OBJECT_TYPES", "3D_INVALID_GEOMETRY", "3D_PERFORMANCE_RISK"]) {
    assert.ok(codes.includes(c), `missing ${c}`);
  }
  // High-performance risk above 1500 objects.
  const huge = check3DReadiness({ objects: Array.from({ length: 1600 }, (_, i) => ({ id: `o${i}`, type: "round_table", width: 1, depth: 1, heightM: 0.7, x: 0, y: 0 })) });
  assert.equal(huge.highPerformanceRisk, true);
  assert.ok(huge.score < td.score);
});

test("budget mismatch suggests realistic range/scaled-down plan; no budget gives structural advice only", () => {
  const low = basePlan({ guestCount: 100, eventValue: 100000, objects: [{ id: "s", type: "stage", label: "Stage", width: 8, depth: 4, heightM: 0.6, x: 5, y: 5, layer: "stage" }] });
  const a = auditPlan(low);
  const b = a.findings.find((f) => f.code === "BUDGET_TOO_LOW");
  assert.ok(b && b.severity === "warning");
  assert.equal(a.budget.status, "low");
  assert.equal(a.budget.perGuest, 1000);
  const sug = a.suggestions.find((s) => s.type === "budget" && /scale the event down/i.test(s.title));
  assert.ok(sug && /40 guests/.test(sug.message));
  assert.match(sug.message, /2,500/);

  // No event value: no budget block and no budget findings; BOM suggestion is structural advice only.
  const noBudget = basePlan({
    guestCount: 100,
    bom: [{ itemType: "stage_deck", label: "Stage", quantity: 1, unit: "deck", unitPricePaise: null, lineTotalPaise: null, pricingStatus: "solver_estimate_not_priced", source: "solver" }],
    objects: [{ id: "s", type: "stage", label: "Stage", width: 8, depth: 4, heightM: 0.6, x: 5, y: 5, layer: "stage", metadata: { billable: true, bomItemType: "stage_deck", bomQuantity: 1 } }],
  });
  const nb = auditPlan(noBudget);
  assert.equal(nb.budget, undefined);
  assert.equal(nb.findings.some((f) => /BUDGET|EXCEEDS/.test(f.code)), false);
  assert.ok(nb.suggestions.some((s) => s.type === "budget" && /Price the BOM/i.test(s.title)));

  // Priced BOM over budget + tier/3D mode mismatch.
  const over = basePlan({
    guestCount: 100,
    eventValue: 250000,
    tier: "tier_1",
    threeDMode: "none",
    objects: [
      {
        id: "s",
        type: "stage",
        label: "Stage",
        width: 8,
        depth: 4,
        heightM: 0.6,
        x: 5,
        y: 5,
        layer: "stage",
        metadata: { billable: true, bomItemType: "stage_deck", bomQuantity: 1 },
      },
    ],
    bom: [
      { itemType: "stage_deck", label: "Stage", quantity: 1, unit: "deck", unitPricePaise: 30000000, lineTotalPaise: 30000000, pricingStatus: "catalog_priced", source: "catalog" },
    ],
  });
  const o = auditPlan(over);
  assert.ok(o.findings.some((f) => f.code === "PLAN_EXCEEDS_BUDGET"));
  assert.ok(o.findings.some((f) => f.code === "TIER_MISMATCH"));
  assert.ok(o.findings.some((f) => f.code === "THREED_MODE_MISMATCH"));
  assert.equal(o.budget.status, "over");
  assert.equal(o.budget.bomTotalInr, 300000);
  const direct = checkBudget({ guestCount: 100, eventType: "birthday", eventValue: 500000 });
  assert.equal(direct.budget.status, "ok");
  assert.deepEqual(direct.findings, []);
});

test("BOM, capacity, validation and geometry inconsistencies are reported as findings", () => {
  const broken = JSON.parse(JSON.stringify(PASS_PLAN));
  broken.designId = "broken-copy";
  // BOM quantity mismatch + optimistic seated capacity.
  broken.bom.find((l) => l.itemType === "round_table").quantity = 29;
  broken.seatedCapacity = 360;
  // Validation error.
  broken.validation = {
    passed: false,
    errorCount: 1,
    warningCount: 0,
    issues: [{ code: "CAPACITY_SHORTFALL", severity: "error", message: "Short by 10 seats." }],
  };
  // Out-of-bounds object + overlapping object.
  broken.objects.push({ id: "oob", type: "round_table", label: "OOB table", width: 2, depth: 2, heightM: 0.75, x: 44.5, y: 5, layer: "seating", metadata: { seats: 10 } });
  const a = auditPlan(broken);
  const codes = a.findings.map((f) => f.code);
  for (const c of ["BOM_COUNT_MISMATCH", "SEATED_CAPACITY_OPTIMISTIC", "PLANNER_VALIDATION_ERROR", "GEOMETRY_OUT_OF_BOUNDS"]) {
    assert.ok(codes.includes(c), `missing ${c}: ${codes.join(",")}`);
  }
  assert.equal(a.status, "fail");
  assert.ok(a.suggestions.some((s) => s.type === "fix_bom"));
  assert.ok(a.suggestions.some((s) => s.type === "fix_geometry"));
});

test("auditPlans builds grouped report, highlighted plans, fault groups and 3D summary", () => {
  const report = auditPlans(
    [
      { plan: PASS_PLAN, source: "fixture" },
      { plan: FAIL_PLAN, source: "fixture" },
      { plan: { ...FAIL_PLAN, designId: HIGHLIGHT_DESIGN_IDS[0], highlighted: false, eventTitle: "Live-style 5000 wedding" }, source: "fixture" },
    ],
    { mode: "fixtures", source: "fixtures", limit: 100 }
  );
  assert.equal(report.mode, "fixtures");
  assert.equal(report.skipped, false);
  assert.equal(report.summary.total, 3);
  assert.equal(report.summary.pass, 1);
  assert.equal(report.summary.fail, 2);
  assert.equal(report.highlightedPlans.length, 2);
  assert.ok(report.faults.some((f) => f.code === "EGRESS_WIDTH_SHORTFALL" && f.plans.includes(HIGHLIGHT_DESIGN_IDS[0]) && f.count === 2));
  assert.ok(report.warningGroups.some((g) => g.code === "BARS_BELOW_RATIO"));
  assert.equal(report.plans[0].highlighted, true, "highlighted plans sort first");
  assert.ok(report.threeD.performanceRiskPlans >= 2);
  const faults = aggregateAuditFaults(report.plans, { severities: ["warning"] });
  assert.ok(faults.some((f) => f.code === "EXITS_ASSUMED"));
  const md = renderPlanAuditMarkdown(report);
  assert.match(md, /Highlighted 5,000-guest wedding plans/);
  assert.match(md, /EGRESS_WIDTH_SHORTFALL/);
  assert.match(md, /3D readiness/);
  assert.match(md, /Method & limits/);
});

test("CLI fixtures mode supports --only, writes reports and returns documented exit codes", async () => {
  const dir = makeTempDir("eventalogy-plan-audit-");
  try {
    const passCode = await runPlanAuditCli(["--fixtures", "--only=audit-good-wedding-300", "--json-only"], {
      reportsDir: dir,
      silent: true,
      skipEnvLoad: true,
    });
    assert.equal(passCode, 0);
    const json = JSON.parse(fs.readFileSync(path.join(dir, "plan-audit.json"), "utf8"));
    assert.equal(json.summary.total, 1);
    assert.equal(json.summary.pass, 1);
    assert.equal(json.summary.fail, 0);
    const md = fs.readFileSync(path.join(dir, "LATEST_PLAN_AUDIT.md"), "utf8");
    assert.match(md, /audit-good-wedding-300/);
    assert.match(md, /pass \*\*1\*\*, warning \*\*0\*\*, fail \*\*0\*\*/);

    const failCode = await runPlanAuditCli(["--fixtures", "--only=audit-grand-wedding-5000-fail"], {
      reportsDir: dir,
      silent: true,
      skipEnvLoad: true,
    });
    assert.equal(failCode, 1);
    const failJson = JSON.parse(fs.readFileSync(path.join(dir, "plan-audit.json"), "utf8"));
    assert.equal(failJson.summary.fail, 1);
    assert.ok(failJson.highlightedPlans[0].keyFindings.includes("EGRESS_WIDTH_SHORTFALL"));
    const failMd = fs.readFileSync(path.join(dir, "LATEST_PLAN_AUDIT.md"), "utf8");
    assert.match(failMd, /Widen or add exits to meet egress width/);
    assert.match(failMd, /Grand Wedding 5000/);

    // --skip-expected-fail drop the deliberately failing fixtures before auditing.
    const allClean = await buildPlanAuditReport({ fixtures: true, skipExpectedFail: true });
    assert.ok(allClean.summary.total >= 16);
    assert.equal(allClean.plans.some((p) => p.designId === "audit-grand-wedding-5000-fail"), false);

    const args = parsePlanAuditArgs(["--limit=25", "--fixtures", "--json-only", "--skip-expected-fail", "--only=a,b"]);
    assert.equal(args.limit, 25);
    assert.equal(args.fixtures, true);
    assert.equal(args.jsonOnly, true);
    assert.equal(args.skipExpectedFail, true);
    assert.deepEqual(args.only, ["a", "b"]);
    const defaults = parsePlanAuditArgs([]);
    assert.equal(defaults.limit, 100);
    assert.equal(defaults.fixtures, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});

test("Firestore unavailable is marked skipped with reason and exit 0 (no crash)", async () => {
  const saved = {
    cred: process.env.GOOGLE_APPLICATION_CREDENTIALS,
    sa: process.env.FIREBASE_SERVICE_ACCOUNT,
    envFile: process.env.EVENTOLOGY_BACKEND_ENV_FILE,
  };
  delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
  delete process.env.FIREBASE_SERVICE_ACCOUNT;
  delete process.env.EVENTOLOGY_BACKEND_ENV_FILE;
  const dir = makeTempDir("eventalogy-plan-audit-skip-");
  try {
    const report = await buildPlanAuditReport({ skipEnvLoad: true, limit: 5 });
    assert.equal(report.skipped, true);
    assert.match(report.skipReason, /credentials|firebase-admin/i);
    assert.equal(report.summary.fail, 0);
    const code = await runPlanAuditCli([], { reportsDir: dir, silent: true, skipEnvLoad: true });
    assert.equal(code, 0);
    const json = JSON.parse(fs.readFileSync(path.join(dir, "plan-audit.json"), "utf8"));
    assert.equal(json.skipped, true);
    assert.ok(json.skipReason);
    const md = fs.readFileSync(path.join(dir, "LATEST_PLAN_AUDIT.md"), "utf8");
    assert.match(md, /## Skipped/);
    assert.match(md, /Saved-plan audit skipped/);
    // normalizePlanAuditReport keeps skipped runs out of failure counts.
    const norm = normalizePlanAuditReport(json, { exitCode: 0 }, { reportFile: "automation/reports/plan-audit.json" });
    assert.equal(norm.skipped, true);
    assert.equal(norm.summary, null);
    assert.equal(norm.skipReason, json.skipReason);
  } finally {
    if (saved.cred !== undefined) process.env.GOOGLE_APPLICATION_CREDENTIALS = saved.cred;
    if (saved.sa !== undefined) process.env.FIREBASE_SERVICE_ACCOUNT = saved.sa;
    if (saved.envFile !== undefined) process.env.EVENTOLOGY_BACKEND_ENV_FILE = saved.envFile;
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});

test("privacy: sanitizePlanRecord drops previewShare/photos/contact fields and redactPii masks PII", () => {
  const sanitized = sanitizePlanRecord("design-1", {
    ownerId: "owner-1",
    ownerEmail: "owner@example.com",
    ownerPhone: "+91 98765 43210",
    previewShare: { enabled: true, token: "secret-token-value" },
    eventTitle: "Wedding of a@b.com and +91 9876543210",
    guestCount: 100,
    room: { widthM: 20, lengthM: 30, areaM2: 600, openSky: false, photos: ["https://example.com/p.jpg"], venuePhotos: [{ id: "p" }] },
    exits: [],
    objects: [],
    bom: [],
  });
  assert.equal(sanitized.designId, "design-1");
  assert.equal(sanitized.ownerId, "owner-1");
  assert.equal(sanitized.ownerEmail, undefined);
  assert.equal(sanitized.ownerPhone, undefined);
  assert.equal(sanitized.previewShare, undefined);
  assert.equal(sanitized.room.photos, undefined);
  assert.equal(sanitized.room.venuePhotos, undefined);
  assert.equal(JSON.stringify(sanitized).includes("secret-token-value"), false);
  assert.equal(redactPii("mail a@b.com phone +91 98765 43210 Bearer abc.def AIza1234567890123456789012345"), "mail <email-redacted> phone <phone-redacted> Bearer <redacted> <redacted-key>");
  // Redaction also applies to plan titles in audit output.
  const a = auditPlan({ ...PASS_PLAN, eventTitle: "Contact a@b.com or 9876543210" });
  assert.equal(a.title.includes("a@b.com"), false);
  assert.equal(/\d{10}/.test(a.title), false);
});

test("feedback loop picks up plan-audit faults and FIX_PROMPT highlights 5000-guest wedding detail", () => {
  const report = auditPlans([{ plan: FAIL_PLAN, source: "fixture" }, { plan: PASS_PLAN, source: "fixture" }], {
    mode: "fixtures",
    source: "fixtures",
  });
  const pa = normalizePlanAuditReport(report, { exitCode: 1 }, { reportFile: "automation/reports/plan-audit.json", markdownFile: "automation/reports/LATEST_PLAN_AUDIT.md" });
  assert.equal(pa.skipped, false);
  assert.equal(pa.summary.fail, 1);
  assert.ok(pa.faults.length > 0);

  const faults = collectFixFaults({ planAudit: pa });
  assert.ok(faults.some((f) => f.code === "EGRESS_WIDTH_SHORTFALL" && f.category === "planAudit"));
  assert.ok(faults.some((f) => f.benchmarks.includes("audit-grand-wedding-5000-fail")));
  // Skipped plan audit contributes zero faults.
  assert.deepEqual(collectFixFaults({ planAudit: { skipped: true, skipReason: "no creds" } }), []);

  const prompt = buildFixPrompt(
    {
      generatedAt: "2027-01-01T00:00:00.000Z",
      failureCount: 1,
      planAuditFailures: 1,
      planAudit: pa,
    },
    { branch: "auto/fix-test" }
  );
  assert.match(prompt, /Plan audit detail \(existing saved plans\)/);
  assert.match(prompt, /Highlighted 5,000-guest wedding audit-grand-wedding-5000-fail/);
  assert.match(prompt, /EGRESS_WIDTH_SHORTFALL/);
  assert.match(prompt, /plan-audit fixtures behave|audit-grand-wedding-5000-fail/);
  assert.match(prompt, /run-plan-audit\.mjs --fixtures/);
  assert.match(prompt, /plan audit failed plans 1/);
});

test("normalizePlanAuditReport handles missing and summary-only reports", () => {
  assert.equal(normalizePlanAuditReport(null, null, {}), null);
  const summaryOnly = normalizePlanAuditReport(
    { summary: { total: 5, pass: 2, warning: 1, fail: 2, averageScore: 55 }, plans: [] },
    { exitCode: 1 }
  );
  assert.equal(summaryOnly.summary.fail, 2);
  assert.equal(summaryOnly.skipped, false);
  const runOnly = normalizePlanAuditReport(null, { exitCode: 0 }, { markdownFile: "automation/reports/LATEST_PLAN_AUDIT.md" });
  assert.equal(runOnly.skipped, true);
  assert.ok(runOnly.skipReason);
});
