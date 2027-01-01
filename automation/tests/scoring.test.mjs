import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  SCORING_WEIGHTS,
  aggregateFaults,
  benchmarkSchemaIssues,
  categorizeObject,
  checkBomConsistency,
  checkGeometry,
  checkRequirement,
  checkTextCompleteness,
  gradeForScore,
  scorePlan,
  summarizeResults,
} from "../lib/plan-scoring.mjs";
import {
  checkGeometry as checkGeometryFromStandards,
  computeOccupantLoad,
  getAisleStats,
  getAreaStats,
  getCodeProfile,
  getExitStats,
} from "../lib/standards.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const benchmarks = JSON.parse(
  fs.readFileSync(path.join(ROOT, "benchmarks", "architect-benchmarks.json"), "utf8")
);
const BENCH_WR200 = benchmarks.find((b) => b.id === "WR-200-HALL");
const loadFixture = (name) =>
  JSON.parse(fs.readFileSync(path.join(ROOT, "fixtures", "plans", `${name}.json`), "utf8"));
const PASS_PLAN = loadFixture("wr-200-pass").plan;
const FAIL_PLAN = loadFixture("wr-200-fail").plan;
const OK_FEE = {
  requestStatus: "ok",
  status: 200,
  body: { tier: "tier_2", planningFee: 9999, threeDMode: "optional", currency: "INR" },
};
const clone = (v) => JSON.parse(JSON.stringify(v));

/* -------------------------------------------------------------------------- */
/* Benchmark library                                                          */
/* -------------------------------------------------------------------------- */

test("benchmark library has at least 10 realistic presets and valid schema", () => {
  assert.ok(benchmarks.length >= 10, `expected >= 10 benchmarks, got ${benchmarks.length}`);
  assert.deepEqual(benchmarkSchemaIssues(benchmarks), []);
  const ids = new Set(benchmarks.map((b) => b.id));
  for (const required of [
    "WR-200-HALL",
    "WR-200-LAWN-TENT",
    "SAN-250",
    "CORP-THEATRE-300",
    "CORP-CLASS-120",
    "EXPO-1200",
    "BDAY-60",
    "CONCERT-1000-IN",
    "FEST-5000",
    "CAMPUS-1500",
    "JOBFAIR-1000",
    "WR-5000-GRAND",
  ]) {
    assert.ok(ids.has(required), `missing benchmark ${required}`);
  }
  assert.equal(benchmarks.length, new Set(benchmarks.map((b) => b.id)).size, "benchmark ids must be unique");
  // WR-200-HALL mirrors the report: 30x18 hall, 2x1.8m exits, 9999 fee / optional 3D.
  assert.equal(BENCH_WR200.expected.areaM2, 540);
  assert.equal(BENCH_WR200.expected.minExits, 2);
  assert.equal(BENCH_WR200.expected.tier.planningFee, 9999);
  assert.equal(BENCH_WR200.expected.tier.threeDMode, "optional");
  // Every benchmark must declare required categories and exit/aisle standards.
  for (const b of benchmarks) {
    assert.ok(b.expected.requirements.length >= 3, `${b.id} needs requirements`);
    assert.ok(b.request.room.exits.length >= b.expected.minExits, `${b.id} venue exits below its own minExits`);
  }
});

test("benchmark schema rejects broken entries", () => {
  const bad = [{ id: "X", request: { eventType: "wedding", guestCount: 0, room: {} }, expected: {} }];
  const issues = benchmarkSchemaIssues(bad);
  assert.ok(issues.length > 5);
  assert.ok(issues.some((i) => i.includes("at least 10")));
});

/* -------------------------------------------------------------------------- */
/* Category mapping                                                           */
/* -------------------------------------------------------------------------- */

test("categorizeObject maps planner and custom objects without false positives", () => {
  assert.equal(categorizeObject({ type: "stage", label: "Main Stage" }), "stage");
  assert.equal(categorizeObject({ type: "dj_stage", label: "DJ Stage" }), "stage");
  assert.equal(categorizeObject({ type: "dance_floor", label: "Dance floor 6x6" }), "dance_floor");
  assert.equal(categorizeObject({ type: "buffet_island", label: "Double-sided Buffet" }), "buffet");
  assert.equal(categorizeObject({ type: "bar_counter", label: "Bar 1 (2.44m)" }), "bar");
  assert.equal(categorizeObject({ type: "custom", label: "Barrier fence" }), "other");
  assert.equal(categorizeObject({ type: "generator", label: "100 kVA Generator" }), "generator");
  assert.equal(categorizeObject({ type: "tent_hangar", label: "Hangar 20x30" }), "tent");
  assert.equal(categorizeObject({ type: "toilet", label: "Accessible toilet" }), "toilets");
  assert.equal(categorizeObject({ type: "foh_desk", label: "FOH Control Desk" }), "foh");
  assert.equal(categorizeObject({ type: "exhibition_booth", label: "Booth 01" }), "exhibition_booth");
  assert.equal(categorizeObject({ type: "photo_booth", label: "Photo Booth" }), "photo_booth");
  assert.equal(categorizeObject({ type: "round_table", label: "Round table 1 (10 seats)" }), "tables");
  assert.equal(categorizeObject({ type: "standing_area", label: "Standing floor" }), "standing_area");
  assert.equal(categorizeObject({ type: "led_wall", label: "LED wall 8x4m" }), "led_wall");
});

/* -------------------------------------------------------------------------- */
/* Standards helpers                                                          */
/* -------------------------------------------------------------------------- */

test("area stats derive area per guest and seats from objects", () => {
  const stats = getAreaStats(PASS_PLAN, BENCH_WR200);
  assert.equal(stats.areaM2, 540);
  assert.equal(stats.guestCount, 200);
  assert.equal(stats.areaPerGuestM2, 2.7);
  assert.equal(stats.derivedSeats, 200);
  assert.equal(stats.seatedCapacity, 200);
  assert.equal(stats.providedCapacity, 200);
});

test("exit stats compute total, widest and leave-one-out widths", () => {
  const stats = getExitStats(PASS_PLAN);
  assert.equal(stats.count, 2);
  assert.equal(stats.totalWidthM, 3.6);
  assert.equal(stats.widestM, 1.8);
  assert.equal(stats.leaveOneOutWidthM, 1.8);
  assert.equal(stats.minWidthM, 1.8);
});

test("occupant load computes guest and area loads with IBC egress targets", () => {
  const ol = computeOccupantLoad(PASS_PLAN, BENCH_WR200, "IBC-2021");
  assert.equal(ol.profile, "IBC-2021");
  assert.equal(ol.guestOccupantLoad, 200);
  assert.equal(ol.areaOccupantLoad, 300); // 540 m² / 1.80 m² per person
  assert.equal(ol.designOccupantLoad, 300);
  assert.equal(ol.requiredExitCount, 2);
  assert.equal(ol.requiredExitWidthM, 1.524); // 300 x 5.08 mm
  assert.equal(ol.requiredTotalExitWidthM, 3.6); // preset minimum wins
  assert.equal(ol.leaveOneOutRequiredM, 0.762); // 50% of 1.524 m guest/area egress width
  // Report worked figure: 1,000 guests need 5.08 m at 5.08 mm/person.
  const profile = getCodeProfile("IBC-2021");
  assert.equal(profile.exitCountRule(1000), 3);
  assert.equal(profile.exitCountRule(1001), 4);
  assert.equal(profile.exitCountRule(49), 1);
  assert.equal(profile.exitCountRule(50), 2);
  assert.equal(profile.exitCountRule(500), 2);
  assert.equal(profile.exitCountRule(501), 3);
  assert.equal(Math.round(1000 * profile.mmPerPerson) / 1000, 5.08);
  // India NBC factor check: 100 m² dining at 1.80 m²/person = 56 people (ceil).
  const tiny = { guestCount: 10, room: { lengthM: 10, widthM: 10, areaM2: 100 }, objects: [], exits: [], aisles: [] };
  const olIn = computeOccupantLoad(tiny, { expected: { codeProfile: "IN-NBC-2016", occupantLoad: { basis: "max_guest_area", factorM2PerPerson: 1.8 } } });
  assert.equal(olIn.areaOccupantLoad, 56);
  assert.equal(olIn.designOccupantLoad, 56);
});

test("guest-basis open-ground occupant load keeps guest count as design load", () => {
  const bench = benchmarks.find((b) => b.id === "FEST-5000");
  const plan = clone(loadFixture("live-FEST-5000").plan);
  const ol = computeOccupantLoad(plan, bench, "IBC-2021");
  assert.equal(ol.basis, "guest");
  assert.equal(ol.guestOccupantLoad, 5000);
  assert.equal(ol.areaOccupantLoad, Math.ceil(4000 / 0.65));
  assert.equal(ol.designOccupantLoad, 5000);
  assert.equal(ol.requiredExitWidthM, 25.4);
  assert.equal(ol.requiredExitCount, 6);
});

/* -------------------------------------------------------------------------- */
/* Geometry & requirements                                                    */
/* -------------------------------------------------------------------------- */

test("passing fixture has clean independent geometry", () => {
  assert.deepEqual(checkGeometry(PASS_PLAN), []);
  assert.deepEqual(checkGeometryFromStandards(PASS_PLAN), []);
});

test("geometry check detects overlap, out-of-bounds, aisle block and exit block", () => {
  const plan = {
    room: { lengthM: 10, widthM: 10 },
    objects: [
      { id: "a", label: "Stage", x: 5, y: 2, width: 4, depth: 2 },
      { id: "b", label: "Table", x: 5, y: 2.5, width: 1.8, depth: 1.8 },
      { id: "c", label: "Outside", x: 9.8, y: 9.8, width: 1, depth: 1 },
      { id: "d", label: "Blocked exit object", x: 5, y: 9.5, width: 1, depth: 1 },
    ],
    aisles: [{ id: "a1", label: "Side aisle", x: 0, y: 0, width: 0.8, depth: 10, widthM: 0.8 }],
    exits: [{ id: "e1", label: "Main", wall: "south", positionM: 5, widthM: 1.5 }],
  };
  const issues = checkGeometry(plan);
  const codes = new Set(issues.map((i) => i.code));
  assert.ok(codes.has("QA_OBJECT_OVERLAP"));
  assert.ok(codes.has("QA_OUT_OF_BOUNDS"));
  assert.ok(codes.has("QA_EXIT_BLOCKED"));
  assert.ok(codes.has("QA_AISLE_BELOW_ABSOLUTE_MIN"));
  assert.ok(issues.every((i) => i.severity === "error"));
});

test("checkRequirement passes the WR-200 stage and fails missing/small objects", () => {
  const stageReq = BENCH_WR200.expected.requirements.find((r) => r.category === "stage");
  const ok = checkRequirement(PASS_PLAN, stageReq, { benchmarkId: "WR-200-HALL" });
  assert.equal(ok.met, true);
  assert.equal(ok.ratio, 1);
  assert.equal(ok.faults.length, 0);

  const smallPlan = clone(PASS_PLAN);
  smallPlan.objects.find((o) => o.type === "stage").width = 4;
  const small = checkRequirement(smallPlan, stageReq, { benchmarkId: "WR-200-HALL" });
  assert.equal(small.met, false);
  assert.ok(small.ratio < 1);
  assert.equal(small.faults[0].code, "OBJECT_TOO_SMALL");
  assert.equal(small.faults[0].severity, "error");

  const danceReq = BENCH_WR200.expected.requirements.find((r) => r.category === "dance_floor");
  const noDance = clone(PASS_PLAN);
  noDance.objects = noDance.objects.filter((o) => o.type !== "dance_floor");
  const missing = checkRequirement(noDance, danceReq, { benchmarkId: "WR-200-HALL" });
  assert.equal(missing.met, false);
  assert.equal(missing.ratio, 0);
  assert.equal(missing.faults[0].code, "MISSING_OBJECT");

  const seatingReq = BENCH_WR200.expected.requirements.find((r) => r.category === "seating");
  const short = clone(PASS_PLAN);
  short.seatedCapacity = 120;
  short.objects.find((o) => o.type === "round_table").metadata.seats = 0;
  const seating = checkRequirement(short, seatingReq, { benchmarkId: "WR-200-HALL" });
  assert.equal(seating.met, false);
  assert.ok(seating.faults.some((f) => f.code === "SEATING_CAPACITY_LOW"));
});

/* -------------------------------------------------------------------------- */
/* BOM / text                                                                 */
/* -------------------------------------------------------------------------- */

test("BOM check passes the consistent fixture and flags tampering", () => {
  const clean = checkBomConsistency(PASS_PLAN);
  assert.equal(clean.ok, true);
  assert.equal(clean.issues.length, 0);
  assert.equal(clean.bomByType.round_table, 20);
  assert.equal(clean.bomByType.chair, 200);

  const wrongQty = clone(PASS_PLAN);
  wrongQty.bom.find((l) => l.itemType === "round_table").quantity = 18;
  const mismatch = checkBomConsistency(wrongQty);
  assert.equal(mismatch.ok, false);
  assert.ok(mismatch.issues.some((i) => i.code === "BOM_COUNT_MISMATCH" && i.itemType === "round_table"));

  const wrongChairs = clone(PASS_PLAN);
  wrongChairs.bom.find((l) => l.itemType === "chair").quantity = 150;
  const chairs = checkBomConsistency(wrongChairs);
  assert.ok(chairs.issues.some((i) => i.code === "BOM_CHAIR_SHORTFALL"));

  const wrongSeats = clone(PASS_PLAN);
  wrongSeats.seatedCapacity = 180;
  const seats = checkBomConsistency(wrongSeats);
  assert.ok(seats.issues.some((i) => i.code === "SEATED_CAPACITY_MISMATCH"));

  const priced = clone(PASS_PLAN);
  const line = priced.bom.find((l) => l.itemType === "round_table");
  line.unitPricePaise = 150000;
  line.lineTotalPaise = 12345;
  const totals = checkBomConsistency(priced);
  assert.ok(totals.issues.some((i) => i.code === "BOM_TOTAL_MISMATCH"));
});

test("text completeness passes the full fixture and catches missing disclaimer", () => {
  const ok = checkTextCompleteness(PASS_PLAN, BENCH_WR200);
  assert.equal(ok.ratio, 1);
  assert.equal(ok.faults.length, 0);

  const noDisclaimer = clone(PASS_PLAN);
  noDisclaimer.disclaimer = "";
  const bad = checkTextCompleteness(noDisclaimer, BENCH_WR200);
  assert.ok(bad.faults.some((f) => f.code === "TEXT_DISCLAIMER_MISSING" && f.severity === "error"));
  assert.equal(bad.ok, false);
});

/* -------------------------------------------------------------------------- */
/* Full scoring                                                               */
/* -------------------------------------------------------------------------- */

test("passing fixture scores 100 / grade A with zero errors", () => {
  const result = scorePlan(PASS_PLAN, BENCH_WR200, { feeResult: OK_FEE, source: "fixture" });
  assert.equal(result.passed, true);
  assert.equal(result.errorCount, 0);
  assert.equal(result.warningCount, 0);
  assert.equal(result.score, 100);
  assert.equal(result.grade, "A");
  assert.equal(result.availableMax, 100);
  assert.equal(result.factors.length, 6);
  assert.equal(result.factors.reduce((s, f) => s + f.max, 0), Object.values(SCORING_WEIGHTS).reduce((a, b) => a + b, 0));
  assert.equal(gradeForScore(92), "A");
  assert.equal(gradeForScore(76), "B");
  assert.equal(gradeForScore(61), "C");
  assert.equal(gradeForScore(46), "D");
  assert.equal(gradeForScore(20), "F");
});

test("failing fixture fails hard gates with actionable top faults", () => {
  const result = scorePlan(FAIL_PLAN, BENCH_WR200, {
    feeResult: { requestStatus: "ok", status: 200, body: { tier: "tier_1", planningFee: 4999, threeDMode: "none" } },
    source: "fixture",
  });
  assert.equal(result.passed, false);
  assert.ok(result.score < 50, `expected failing score, got ${result.score}`);
  assert.equal(result.grade, "F");
  assert.ok(result.errorCount >= 10);
  const codes = new Set(result.faults.map((f) => f.code));
  for (const code of [
    "AREA_PER_GUEST_LOW",
    "CAPACITY_SHORTFALL",
    "ROOM_OCCUPANCY_MISMATCH",
    "MISSING_OBJECT",
    "OBJECT_TOO_SMALL",
    "BOM_COUNT_MISMATCH",
    "EXIT_COUNT_LOW",
    "EXIT_WIDTH_LOW",
    "LEAVE_ONE_OUT_LOW",
    "AISLE_TOO_NARROW",
    "QA_EXIT_BLOCKED",
    "QA_OBJECT_OVERLAP",
    "QA_OUT_OF_BOUNDS",
    "TEXT_DISCLAIMER_MISSING",
    "TEXT_ASSUMPTIONS_MISSING",
    "FEE_VALUE_MISMATCH",
    "FEE_TIER_MISMATCH",
    "FEE_3D_MODE_MISMATCH",
  ]) {
    assert.ok(codes.has(code), `expected fault ${code}; got ${[...codes].join(", ")}`);
  }
  const missing = result.faults.filter((f) => f.code === "MISSING_OBJECT");
  assert.ok(missing.length >= 4, "dance floor, buffet, bar and photo booth should be reported missing");
  assert.ok(result.faults.every((f) => f.action && f.files.length > 0), "every fault needs an action and code area");
  const dance = result.requirementResults.find((r) => r.requirement.category === "dance_floor");
  assert.equal(dance.met, false);
});

test("tier gating is skipped (not faked) when fee API is unavailable", () => {
  const result = scorePlan(PASS_PLAN, BENCH_WR200, {
    feeResult: { requestStatus: "unavailable", error: "network down" },
  });
  assert.equal(result.passed, true);
  assert.equal(result.score, 100);
  assert.equal(result.weightsNormalized, true);
  assert.equal(result.availableMax, 90);
  const tier = result.factors.find((f) => f.id === "tierGating");
  assert.equal(tier.skipped, true);
  assert.equal(tier.earned, 0);
});

test("tier gating marks HTTP failure as an error and missing threeDMode as a fault", () => {
  const failed = scorePlan(PASS_PLAN, BENCH_WR200, {
    feeResult: { requestStatus: "http_error", status: 404, body: null },
  });
  assert.equal(failed.passed, false);
  assert.ok(failed.faults.some((f) => f.code === "FEE_API_FAILED" && f.severity === "error"));
  assert.equal(failed.score, 90);

  const noMode = scorePlan(PASS_PLAN, BENCH_WR200, {
    feeResult: { requestStatus: "ok", status: 200, body: { tier: "tier_2", planningFee: 9999 } },
  });
  assert.ok(noMode.faults.some((f) => f.code === "FEE_3D_MODE_MISMATCH"));
  assert.equal(noMode.score, 98);
});

test("aggregateFaults groups by code, prioritises errors and adds recommendations", () => {
  const r1 = scorePlan(FAIL_PLAN, BENCH_WR200, { feeResult: { requestStatus: "http_error", status: 404 } });
  const r2 = scorePlan(PASS_PLAN, BENCH_WR200, { feeResult: { requestStatus: "http_error", status: 404 } });
  const top = aggregateFaults([r1, r2], { limit: 5 });
  assert.equal(top.length, 5);
  assert.equal(top[0].severity, "error");
  assert.ok(top[0].count >= 2);
  assert.ok(top[0].recommendation.length > 10);
  assert.ok(top[0].files.length > 0);
  const fee = aggregateFaults([r1, r2], { limit: 50 }).find((f) => f.code === "FEE_API_FAILED");
  assert.equal(fee.count, 2);
  assert.deepEqual(fee.benchmarks, ["WR-200-HALL"]);

  const summary = summarizeResults([r1, r2]);
  assert.equal(summary.benchmarkCount, 2);
  assert.equal(summary.passedCount, 0); // both carry the FEE_API_FAILED error
  assert.equal(summary.failedCount, 2);
  assert.ok(summary.averageScore > 0 && summary.averageScore < 100);
});

/* -------------------------------------------------------------------------- */
/* Grand wedding (WR-5000-GRAND)                                              */
/* -------------------------------------------------------------------------- */

const BENCH_GRAND = benchmarks.find((b) => b.id === "WR-5000-GRAND");
const GRAND_PLAN = loadFixture("live-WR-5000-GRAND").plan;
const GRAND_FEE = {
  requestStatus: "ok",
  status: 200,
  body: { tier: "tier_3", planningFee: 19999, threeDMode: "included", currency: "INR" },
};

test("WR-5000-GRAND preset declares grand-wedding scale expectations", () => {
  assert.ok(BENCH_GRAND, "WR-5000-GRAND benchmark must exist");
  assert.equal(BENCH_GRAND.request.eventType, "wedding");
  assert.equal(BENCH_GRAND.request.guestCount, 5000);
  assert.equal(BENCH_GRAND.request.layoutMode, "banquet");
  assert.equal(BENCH_GRAND.request.room.lengthM, 118);
  assert.equal(BENCH_GRAND.request.room.widthM, 120);
  assert.equal(BENCH_GRAND.request.room.openSky, true);
  assert.ok(BENCH_GRAND.request.room.exits.length >= 6);
  assert.ok(BENCH_GRAND.expected.minTotalExitWidthM >= 25);
  assert.ok(BENCH_GRAND.expected.crossAisles.minCount >= 3);
  const req = (category) => BENCH_GRAND.expected.requirements.find((r) => r.category === category);
  assert.ok(req("stage").minWidthM >= 18);
  assert.ok(req("stage").minDepthM >= 8);
  assert.equal(req("tables").minSeatsPerTable, 10);
  assert.ok(req("bar").minCount >= 20);
  assert.ok(req("toilets").minCount >= 50);
  for (const category of ["mandap", "decor", "entry_gate", "green_room", "security", "registration", "food_stall"]) {
    assert.ok(req(category), `WR-5000-GRAND needs ${category} requirement`);
  }
});

test("categorizeObject maps grand-wedding features", () => {
  assert.equal(categorizeObject({ type: "mandap", label: "Mandap / ceremonial canopy" }), "mandap");
  assert.equal(categorizeObject({ type: "entry_gate", label: "Grand entry gate / welcome arch" }), "entry_gate");
  assert.equal(categorizeObject({ type: "stage_runway", label: "Stage runway / access ramp" }), "runway");
  assert.equal(categorizeObject({ type: "stage_backdrop", label: "Stage backdrop & floral wall" }), "decor");
  assert.equal(categorizeObject({ type: "decor_piece", label: "Floral walkway & centerpiece decor" }), "decor");
  assert.equal(categorizeObject({ type: "security_post", label: "Security post / bag check" }), "security");
  assert.equal(categorizeObject({ type: "truss", label: "Stage truss & event lighting rig" }), "truss");
  assert.equal(categorizeObject({ type: "led_wall", label: "LED wall / video screen" }), "led_wall");
});

test("checkRequirement enforces table count ceiling and 10-seat table minimum", () => {
  const tablesReq = BENCH_GRAND.expected.requirements.find((r) => r.category === "tables");
  const ok = checkRequirement(GRAND_PLAN, tablesReq, { benchmarkId: "WR-5000-GRAND" });
  assert.equal(ok.met, true);
  assert.equal(ok.ratio, 1);
  assert.equal(ok.metrics.minSeatsPerTable, 10);

  const eightSeat = clone(GRAND_PLAN);
  eightSeat.objects.find((o) => o.type === "round_table").metadata.seats = 8;
  const seatFail = checkRequirement(eightSeat, tablesReq, { benchmarkId: "WR-5000-GRAND" });
  assert.equal(seatFail.met, false);
  assert.ok(seatFail.faults.some((f) => f.code === "TABLE_SEAT_SIZE_LOW"));

  const tooMany = clone(GRAND_PLAN);
  const tableTemplate = tooMany.objects.find((o) => o.type === "round_table");
  for (let i = 0; i < 60; i++) {
    tooMany.objects.push({ ...clone(tableTemplate), id: `extra-table-${i}`, label: `Extra table ${i}` });
  }
  const countFail = checkRequirement(tooMany, tablesReq, { benchmarkId: "WR-5000-GRAND" });
  assert.equal(countFail.met, false);
  assert.ok(countFail.faults.some((f) => f.code === "OBJECT_COUNT_HIGH"));
});

test("grand-wedding fixture scores 100 with clean egress, aisles and validation", () => {
  const aisleStats = getAisleStats(GRAND_PLAN);
  assert.ok(aisleStats.crossAisleBands >= 3, `expected >=3 interior cross-aisle bands, got ${aisleStats.crossAisleBands}`);
  assert.ok(aisleStats.serviceLaneCount >= 1);
  assert.ok(aisleStats.centerAisleCount >= 1);
  assert.ok(aisleStats.minWidthM >= 1.5);
  const exitStats = getExitStats(GRAND_PLAN);
  assert.ok(exitStats.count >= 6);
  assert.ok(exitStats.totalWidthM >= 25.4);
  const result = scorePlan(GRAND_PLAN, BENCH_GRAND, { feeResult: GRAND_FEE, source: "fixture" });
  assert.equal(result.passed, true, JSON.stringify(result.faults.slice(0, 5)));
  assert.equal(result.errorCount, 0);
  assert.equal(result.warningCount, 0, JSON.stringify(result.faults.filter((f) => f.severity === "warning")));
  assert.equal(result.score, 100);
  assert.equal(result.grade, "A");
  assert.equal(result.metrics.categoryCounts.tables, 500);
  assert.equal(result.metrics.categoryCounts.mandap, 1);
  assert.equal(result.metrics.categoryCounts.entry_gate, 1);
  assert.equal(result.metrics.categoryCounts.security, 4);
  assert.equal(result.metrics.categoryCounts.green_room, 2);
  assert.equal(result.metrics.categoryCounts.registration, 2);
});

test("grand-wedding scoring flags missing cross aisles and service lane", () => {
  const stripped = clone(GRAND_PLAN);
  stripped.aisles = stripped.aisles.filter(
    (a) => a.type !== "service_aisle" && !/^aisle-interior-cross/.test(a.id)
  );
  const result = scorePlan(stripped, BENCH_GRAND, { feeResult: GRAND_FEE, source: "fixture" });
  assert.equal(result.passed, false);
  const codes = new Set(result.faults.map((f) => f.code));
  assert.ok(codes.has("CROSS_AISLE_MISSING"));
  assert.ok(codes.has("SERVICE_LANE_MISSING"));
});
