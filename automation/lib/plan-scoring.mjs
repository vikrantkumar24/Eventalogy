/**
 * Benchmark scoring engine for Eventalogy design plans.
 *
 * Pure functions only: no network, no filesystem. The runner supplies the plan,
 * benchmark preset and any planning-fee API result. The same functions back the
 * unit tests and the offline fixture evaluation.
 *
 * Standards reference: floorplan_research_2026-12-31.md (31 Dec 2026),
 * sections 1.5, 2.1, 2.3, 2.5, 4, 7.2 and 8.
 */
import {
  checkGeometry,
  computeOccupantLoad,
  getAisleStats,
  getAreaStats,
  getCodeProfile,
  getExitStats,
  round3,
} from "./standards.mjs";

export const SCORING_WEIGHTS = Object.freeze({
  areaCapacity: 20,
  requirements: 25,
  bomConsistency: 15,
  validationEgress: 20,
  textCompleteness: 10,
  tierGating: 10,
});

export const SCORE_WEIGHTS_TOTAL = Object.values(SCORING_WEIGHTS).reduce((a, b) => a + b, 0);

const DESIGN_PLANNER_FILE = "eventology_backend/src/services/design/design_planner.ts";
const DESIGN_TYPES_FILE = "eventology_backend/src/services/design/design_types.ts";
const DESIGN_SERVICE_FILE = "eventology_backend/src/services/design/design_service.ts";
const EQUIPMENT_CATALOG_FILE = "eventology_backend/src/services/design/equipment_catalog.ts";
const PLANNING_FEE_SERVICE_FILE = "eventology_backend/src/services/planning_fee_service.ts";
const PAYMENT_ROUTES_FILE = "eventology_backend/src/api/payment_routes.ts";
const PUBLIC_ROUTES_FILE = "eventology_backend/src/api/public_routes.ts";

export const ACTION_FILES = Object.freeze({
  requirements: [DESIGN_PLANNER_FILE, DESIGN_TYPES_FILE, EQUIPMENT_CATALOG_FILE],
  areaCapacity: [DESIGN_PLANNER_FILE],
  bomConsistency: [DESIGN_PLANNER_FILE],
  validation: [DESIGN_PLANNER_FILE, "eventology_backend/src/tests/design_routes.test.ts"],
  egress: [DESIGN_PLANNER_FILE, "eventology_backend/src/tests/design_routes.test.ts"],
  aisle: [DESIGN_PLANNER_FILE],
  textCompleteness: [DESIGN_PLANNER_FILE, DESIGN_SERVICE_FILE],
  tierGating: [PLANNING_FEE_SERVICE_FILE, PAYMENT_ROUTES_FILE, PUBLIC_ROUTES_FILE],
});

function clamp(value, lo, hi) {
  return Math.max(lo, Math.min(hi, value));
}

function ratioAtLeast(actual, threshold) {
  if (!Number.isFinite(threshold) || threshold <= 0) return 1;
  return clamp(actual / threshold, 0, 1);
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

function fmt(n, digits = 2) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return "n/a";
  return String(Math.round(Number(n) * 10 ** digits) / 10 ** digits);
}

function makeFault(code, severity, category, message, extra = {}) {
  return {
    code,
    severity,
    category,
    message,
    action: extra.action || "",
    files: extra.files || [],
    ...(extra.expected !== undefined ? { expected: extra.expected } : {}),
    ...(extra.actual !== undefined ? { actual: extra.actual } : {}),
    ...(extra.objectIds ? { objectIds: extra.objectIds } : {}),
    ...(extra.check ? { check: extra.check } : {}),
  };
}

export function gradeForScore(score) {
  if (score >= 90) return "A";
  if (score >= 75) return "B";
  if (score >= 60) return "C";
  if (score >= 45) return "D";
  return "F";
}

/* -------------------------------------------------------------------------- */
/* Category mapping                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Map a plan object to a planning category using its type and label.
 * Underscores, dashes and dots are normalised to spaces before matching.
 */
export function categorizeObject(obj) {
  const type = String(obj?.type || "").toLowerCase();
  const label = String(obj?.label || "").toLowerCase();
  const norm = `${type} ${label}`.replace(/[_\-./]+/g, " ").replace(/\s+/g, " ").trim();
  if (!norm) return "other";

  if (
    type === "standing_area" ||
    (/\bstanding\b/.test(norm) && /\b(area|floor|zone|ga|general admission)\b/.test(norm))
  ) {
    return "standing_area";
  }
  if (/\bphoto booth\b|\b360 booth\b|\bphoto backdrop\b|\bphoto moment\b/.test(norm)) {
    return "photo_booth";
  }
  if (/\bmandap\b/.test(norm)) {
    return "mandap";
  }
  if (/\bentry gate\b|\bentry arch\b|\bwelcome gate\b|\bwelcome arch\b/.test(norm)) {
    return "entry_gate";
  }
  if (/\brunway\b|\bstage ramp\b|\bstage thrust\b/.test(norm)) {
    return "runway";
  }
  if (/\bbackdrop\b|\bfloral\b|\bdecor\b|\bcenterpiece\b|\bwalkway\b/.test(norm)) {
    return "decor";
  }
  if (
    type === "exhibition_booth" ||
    /\bexhibition booth\b|\bsponsor booth\b|\binterview pod\b|\bshell scheme\b/.test(norm) ||
    (/\bbooth\b/.test(norm) && !/photo|360/.test(norm))
  ) {
    return "exhibition_booth";
  }
  if (/\bdance ?floor\b|\bdancefloor\b|\bdance floor\b/.test(norm) || (/\bdance\b/.test(norm) && /floor|area|zone/.test(norm))) {
    return "dance_floor";
  }
  if (/\bfood stall\b|\bfood court\b|\bvendor stall\b|\bstall\b/.test(norm)) {
    return "food_stall";
  }
  if (/\bbuffet\b|\blive counter\b|\bchafing\b|\bfood counter\b|\bcatering counter\b/.test(norm)) {
    return "buffet";
  }
  if (/\bbar\b|\bbars\b|\bback bar\b/.test(norm)) {
    return "bar";
  }
  if (/\bgenerator\b|\bgenset\b|\bgen set\b|\bfuel tank\b|\bfuel bund\b/.test(norm)) {
    return "generator";
  }
  if (/\btruss\b|\brigging\b|\bstage roof\b|\bground support\b/.test(norm)) {
    return "truss";
  }
  if (/\btent\b|\bhangar\b|\bmarquee\b|\bpagoda\b|\bshamiana\b|\bcanopy\b/.test(norm)) {
    return "tent";
  }
  if (/\bled wall\b|\bled screen\b|\bvideo wall\b|\bscreen\b|\bled\b/.test(norm)) {
    return "led_wall";
  }
  if (/\btoilet\b|\btoilets\b|\bwc\b|\brestroom\b|\bhandwash\b|\bsanitation\b|\burinal\b/.test(norm)) {
    return "toilets";
  }
  if (/\bregistration\b|\bcheck in\b|\bcheckin\b|\breception desk\b|\bhelp desk\b/.test(norm)) {
    return "registration";
  }
  if (/\bfirst aid\b|\bmedical\b/.test(norm)) {
    return "first_aid";
  }
  if (/\bfoh\b|\bfront of house\b|\bmix desk\b|\bcontrol desk\b|\bav desk\b/.test(norm)) {
    return "foh";
  }
  if (type === "stage" || obj?.layer === "stage" || /\bstage\b|\bdj\b/.test(norm)) {
    return "stage";
  }
  if (/\bgreen room\b|\bgreenroom\b|\bartist compound\b|\bdressing room\b|\bartist hospitality\b/.test(norm)) {
    return "green_room";
  }
  if (/\bsecurity\b|\bwtmd\b|\bmetal detector\b|\bbag search\b/.test(norm)) {
    return "security";
  }
  if (/\bkitchen\b|\bcatering tent\b/.test(norm)) {
    return "kitchen";
  }
  if (/\bmerch\b/.test(norm)) {
    return "merch";
  }
  if (/\bwater station\b|\bwater refill\b/.test(norm)) {
    return "water_station";
  }
  if (/\bparking\b/.test(norm)) {
    return "parking";
  }
  if (
    /\bround table\b|\bbanquet table\b|\bcabaret table\b|\bcocktail table\b|\bclassroom table\b|\bseminar table\b|\bdining table\b|\bhigh top\b|\bhighboy\b/.test(
      norm
    ) ||
    (type.includes("table") && !/buffet|bar|registration|cake|gift|photo|console|prayer/.test(norm))
  ) {
    return "tables";
  }
  if (
    /\bchair\b|\bchairs\b|\bchair row\b|\bseat\b|\bseats\b|\bseating\b|\blounge\b|\bsofa\b|\bdiwan\b|\bbench\b/.test(
      norm
    )
  ) {
    return "seating";
  }
  if (/\bspeaker\b|\bsubwoofer\b|\bline array\b|\bpa\b/.test(norm)) {
    return "pa";
  }
  return "other";
}

export function groupObjectsByCategory(plan) {
  const groups = new Map();
  for (const obj of Array.isArray(plan?.objects) ? plan.objects : []) {
    const category = categorizeObject(obj);
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(obj);
  }
  return groups;
}

export function getCategoryCounts(plan) {
  const counts = {};
  for (const [category, objects] of groupObjectsByCategory(plan)) {
    counts[category] = objects.length;
  }
  return counts;
}

/* -------------------------------------------------------------------------- */
/* Requirement checks                                                         */
/* -------------------------------------------------------------------------- */

function collectRequirementMetrics(plan, requirement, ctx) {
  const stats = ctx.areaStats || getAreaStats(plan);
  const objects = Array.isArray(plan?.objects) ? plan.objects : [];

  if (requirement.category === "seating") {
    const seatObjects = objects.filter(
      (o) => typeof o?.metadata?.seats === "number" && Number(o.metadata.seats) > 0
    );
    return {
      matching: seatObjects,
      count: seatObjects.length > 0 ? seatObjects.length : stats.providedCapacity > 0 ? 1 : 0,
      present: stats.providedCapacity > 0,
      seats: stats.providedCapacity,
      minSeatsPerTable: 0,
      maxSeatsPerTable: 0,
      totalAreaM2: seatObjects.reduce((sum, o) => sum + (Number(o.width) || 0) * (Number(o.depth) || 0), 0),
      totalLengthM: 0,
      maxWidthM: Math.max(0, ...seatObjects.map((o) => Number(o.width) || 0)),
      maxDepthM: Math.max(0, ...seatObjects.map((o) => Number(o.depth) || 0)),
      maxHeightM: Math.max(0, ...seatObjects.map((o) => Number(o.heightM) || 0)),
    };
  }

  const groups = groupObjectsByCategory(plan);
  const matching =
    requirement.category === "tables"
      ? groups.get("tables") || []
      : requirement.category === "exhibition_booth"
        ? groups.get("exhibition_booth") || []
        : groups.get(requirement.category) || [];
  // "exhibition_booth" objects also match "booth" shorthand if a benchmark uses it.
  const present = matching.length > 0;
  const tableSeats = matching.map((o) => Number(o?.metadata?.seats) || 0);
  return {
    matching,
    count: matching.length,
    present,
    seats: matching.reduce((sum, o) => sum + (Number(o?.metadata?.seats) || 0), 0),
    minSeatsPerTable: tableSeats.length ? Math.min(...tableSeats) : 0,
    maxSeatsPerTable: tableSeats.length ? Math.max(...tableSeats) : 0,
    totalAreaM2: round3(
      matching.reduce((sum, o) => sum + (Number(o.width) || 0) * (Number(o.depth) || 0), 0)
    ),
    totalLengthM: round3(
      matching.reduce((sum, o) => sum + Math.max(Number(o.width) || 0, Number(o.depth) || 0), 0)
    ),
    maxWidthM: round3(Math.max(0, ...matching.map((o) => Number(o.width) || 0))),
    maxDepthM: round3(Math.max(0, ...matching.map((o) => Number(o.depth) || 0))),
    maxHeightM: round3(Math.max(0, ...matching.map((o) => Number(o.heightM) || 0))),
  };
}

/**
 * Check one benchmark requirement (presence, count, seats, dimensions, area,
 * line length) against a plan. Returns a result with a 0..1 ratio and faults.
 */
export function checkRequirement(plan, requirement, ctx = {}) {
  const benchmarkId = ctx.benchmarkId || ctx.benchmark?.id || "benchmark";
  const metrics = collectRequirementMetrics(plan, requirement, ctx);
  const req = requirement || {};
  const checks = [];
  const addCheck = (name, actual, expected, unit, code) => {
    checks.push({ name, actual, expected, unit, ok: actual >= expected - 1e-6, code });
  };

  if (req.minCount !== undefined) addCheck("minCount", metrics.count, req.minCount, "count", "OBJECT_COUNT_LOW");
  if (req.maxCount !== undefined) {
    checks.push({
      name: "maxCount",
      actual: metrics.count,
      expected: req.maxCount,
      unit: "count",
      ok: metrics.count <= req.maxCount + 1e-6,
      code: "OBJECT_COUNT_HIGH",
    });
  }
  if (req.minSeats !== undefined) addCheck("minSeats", metrics.seats, req.minSeats, "seats", "SEATING_CAPACITY_LOW");
  if (req.minSeatsPerTable !== undefined) {
    addCheck(
      "minSeatsPerTable",
      metrics.minSeatsPerTable,
      req.minSeatsPerTable,
      "seats/table",
      "TABLE_SEAT_SIZE_LOW"
    );
  }
  if (req.minWidthM !== undefined) addCheck("minWidthM", metrics.maxWidthM, req.minWidthM, "m", "OBJECT_TOO_SMALL");
  if (req.minDepthM !== undefined) addCheck("minDepthM", metrics.maxDepthM, req.minDepthM, "m", "OBJECT_TOO_SMALL");
  if (req.minHeightM !== undefined) addCheck("minHeightM", metrics.maxHeightM, req.minHeightM, "m", "OBJECT_TOO_SMALL");
  if (req.minLengthM !== undefined) addCheck("minLengthM", metrics.totalLengthM, req.minLengthM, "m", "OBJECT_LENGTH_LOW");
  if (req.minTotalAreaM2 !== undefined) {
    addCheck("minTotalAreaM2", metrics.totalAreaM2, req.minTotalAreaM2, "m²", "OBJECT_AREA_LOW");
  }

  const missing = !metrics.present || metrics.count === 0;
  const failedHard = checks.filter((c) => !c.ok);
  const met = !missing && failedHard.length === 0;

  // Partial credit ratio.
  let ratio = 0;
  if (!missing && checks.length > 0) {
    const ratios = checks.map((c) => {
      if (c.name === "maxCount") {
        return c.ok ? 1 : clamp(c.expected / Math.max(1, c.actual), 0, 1);
      }
      if (c.name === "minTotalAreaM2" && req.recommendedAreaM2 > c.expected) {
        if (c.actual < c.expected) return 0.5 * ratioAtLeast(c.actual, c.expected);
        return clamp(c.actual / req.recommendedAreaM2, 0, 1);
      }
      return ratioAtLeast(c.actual, c.expected);
    });
    ratio = ratios.reduce((a, b) => a + b, 0) / ratios.length;
  } else if (!missing) {
    ratio = 1;
  }

  const faults = [];
  const severity = req.severity || "error";
  const files = ACTION_FILES.requirements;
  const label = req.label || req.category;

  if (missing) {
    faults.push(
      makeFault(
        "MISSING_OBJECT",
        severity,
        "requirements",
        `${benchmarkId}: missing ${req.category} — ${label}. The plan has 0 matching objects.`,
        {
          expected: { category: req.category, ...pickThresholds(req) },
          actual: { count: 0 },
          action: `Add ${req.category} (${label}) placement to the generated plan and BOM. Wire the asset category into design_planner.ts and the equipment catalog.`,
          files,
          check: req.category,
        }
      )
    );
  } else if (failedHard.length > 0) {
    const first = failedHard[0];
    const code = first.code || "REQUIREMENT_NOT_MET";
    const details = failedHard
      .map(
        (c) =>
          `${c.name} ${fmt(c.actual)} ${c.unit} ${c.code === "OBJECT_COUNT_HIGH" ? ">" : "<"} ${fmt(c.expected)} ${c.unit}`
      )
      .join("; ");
    faults.push(
      makeFault(
        code,
        severity,
        "requirements",
        `${benchmarkId}: ${req.category} — ${label} below standard (${details}). Found ${metrics.count} object(s).`,
        {
          expected: pickThresholds(req),
          actual: {
            count: metrics.count,
            seats: metrics.seats,
            minSeatsPerTable: metrics.minSeatsPerTable,
            totalAreaM2: metrics.totalAreaM2,
            totalLengthM: metrics.totalLengthM,
            maxWidthM: metrics.maxWidthM,
            maxDepthM: metrics.maxDepthM,
            maxHeightM: metrics.maxHeightM,
          },
          action: `Increase/resize ${req.category} in the layout to meet ${label}. Check solver sizing formulas and asset dimensions.`,
          files,
          check: req.category,
        }
      )
    );
  }

  // Soft warning when area meets the minimum but not the recommended target.
  if (
    met &&
    req.minTotalAreaM2 !== undefined &&
    req.recommendedAreaM2 !== undefined &&
    req.recommendedAreaM2 > req.minTotalAreaM2 &&
    metrics.totalAreaM2 < req.recommendedAreaM2 - 0.01
  ) {
    faults.push(
      makeFault(
        "OBJECT_BELOW_RECOMMENDED",
        "warning",
        "requirements",
        `${benchmarkId}: ${req.category} — ${label} meets the minimum (${fmt(metrics.totalAreaM2)} m²) but is below the recommended ${fmt(req.recommendedAreaM2)} m².`,
        {
          expected: { recommendedAreaM2: req.recommendedAreaM2 },
          actual: { totalAreaM2: metrics.totalAreaM2 },
          action: `Grow ${req.category} towards ${fmt(req.recommendedAreaM2)} m² when the room allows.`,
          files,
          check: req.category,
        }
      )
    );
  }

  return {
    requirement: req,
    met,
    ratio: clamp(ratio, 0, 1),
    count: metrics.count,
    metrics: {
      count: metrics.count,
      seats: metrics.seats,
      minSeatsPerTable: metrics.minSeatsPerTable,
      totalAreaM2: metrics.totalAreaM2,
      totalLengthM: metrics.totalLengthM,
      maxWidthM: metrics.maxWidthM,
      maxDepthM: metrics.maxDepthM,
      maxHeightM: metrics.maxHeightM,
    },
    checks,
    faults,
  };
}

function pickThresholds(req) {
  const out = {};
  for (const key of [
    "minCount",
    "maxCount",
    "minSeats",
    "minSeatsPerTable",
    "minWidthM",
    "minDepthM",
    "minHeightM",
    "minLengthM",
    "minTotalAreaM2",
    "recommendedAreaM2",
  ]) {
    if (req[key] !== undefined) out[key] = req[key];
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/* BOM / count consistency                                                    */
/* -------------------------------------------------------------------------- */

export function checkBomConsistency(plan) {
  const issues = [];
  const add = (code, severity, message, extra = {}) =>
    issues.push({ code, severity, message, ...extra });
  const objects = Array.isArray(plan?.objects) ? plan.objects : [];
  const bom = Array.isArray(plan?.bom) ? plan.bom : [];

  if (bom.length === 0) {
    if (objects.length > 0) {
      add("BOM_MISSING", "error", "Plan places objects but has no BOM lines.", {
        expected: "non-empty BOM derived from placed objects",
        actual: 0,
      });
    }
  }

  // Line-level sanity + actual totals by itemType.
  const bomByType = new Map();
  for (const line of bom) {
    const qty = Number(line?.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      add("BOM_INVALID_QUANTITY", "error", `BOM line "${line?.label || line?.itemType}" has invalid quantity ${line?.quantity}.`);
      continue;
    }
    const itemType = String(line.itemType || "unknown");
    bomByType.set(itemType, round3((bomByType.get(itemType) || 0) + qty));
    const unitPrice = line.unitPricePaise;
    if (unitPrice !== null && unitPrice !== undefined) {
      if (!Number.isFinite(Number(unitPrice)) || Number(unitPrice) < 0) {
        add("BOM_INVALID_PRICE", "error", `BOM line "${line.label || itemType}" has invalid unitPricePaise.`);
      } else {
        const expectedTotal = Math.round(qty * Number(unitPrice));
        if (Number(line.lineTotalPaise) !== expectedTotal) {
          add(
            "BOM_TOTAL_MISMATCH",
            "error",
            `BOM line "${line.label || itemType}" lineTotalPaise ${line.lineTotalPaise} does not equal quantity ${qty} × unitPrice ${unitPrice} = ${expectedTotal}.`
          );
        }
      }
    }
    if (!["catalog_priced", "missing_catalog_price", "solver_estimate_not_priced"].includes(line.pricingStatus)) {
      add("BOM_PRICING_STATUS_INVALID", "warning", `BOM line "${line.label || itemType}" has unknown pricingStatus "${line.pricingStatus}".`);
    }
  }

  // Expected quantities derived from billable objects and linked seat BOMs.
  const expectedByType = new Map();
  const addExpected = (itemType, qty) => {
    if (!Number.isFinite(qty) || qty <= 0) return;
    expectedByType.set(itemType, round3((expectedByType.get(itemType) || 0) + qty));
  };
  let expectedLinkedSeats = 0;
  for (const obj of objects) {
    const meta = obj?.metadata || {};
    if (meta.billable === true) {
      const itemType = typeof meta.bomItemType === "string" ? meta.bomItemType : String(obj.type || "unknown");
      const qty = Number(meta.bomQuantity ?? meta.seats ?? 1);
      addExpected(itemType, qty);
    }
    const seatBom = meta.seatBom;
    if (seatBom && typeof seatBom === "object") {
      const perObject = Number(seatBom.quantityPerObject ?? meta.seats ?? 0);
      const count = Number(meta.bomQuantity ?? 1) || 1;
      const total = perObject * count;
      addExpected(typeof seatBom.itemType === "string" ? seatBom.itemType : "chair", total);
      expectedLinkedSeats += total;
    }
  }

  for (const [itemType, expectedQty] of expectedByType.entries()) {
    const actualQty = bomByType.get(itemType) || 0;
    if (Math.abs(actualQty - expectedQty) > 0.01) {
      add(
        "BOM_COUNT_MISMATCH",
        "error",
        `BOM quantity for "${itemType}" is ${fmt(actualQty)}, but placed billable objects imply ${fmt(expectedQty)}.`,
        { expected: expectedQty, actual: actualQty, itemType }
      );
    }
  }

  // Seat count consistency.
  const derivedSeats = objects.reduce((sum, o) => {
    const s = o?.metadata?.seats;
    return typeof s === "number" && Number.isFinite(s) && s > 0 ? sum + Math.floor(s) : sum;
  }, 0);
  const reportedSeats = Number(plan?.seatedCapacity);
  if (Number.isFinite(reportedSeats) && derivedSeats !== reportedSeats) {
    add(
      "SEATED_CAPACITY_MISMATCH",
      "error",
      `Plan reports seatedCapacity ${reportedSeats} but placed object metadata.seats totals ${derivedSeats}.`,
      { expected: derivedSeats, actual: reportedSeats }
    );
  }

  // Chairs BOM must cover linked table seats when the plan carries seat BOMs.
  if (expectedLinkedSeats > 0) {
    const chairBomQty = bomByType.get("chair") || 0;
    if (chairBomQty + 0.01 < expectedLinkedSeats) {
      add(
        "BOM_CHAIR_SHORTFALL",
        "error",
        `BOM lists ${fmt(chairBomQty)} chairs but linked table seating requires ${fmt(expectedLinkedSeats)}.`,
        { expected: expectedLinkedSeats, actual: chairBomQty }
      );
    }
  }

  const errorCount = issues.filter((i) => i.severity === "error").length;
  const warningCount = issues.filter((i) => i.severity === "warning").length;
  const unpricedLines = bom.filter((l) => l.unitPricePaise === null || l.unitPricePaise === undefined).length;
  return {
    ok: errorCount === 0,
    issues,
    errorCount,
    warningCount,
    bomLineCount: bom.length,
    billableObjectCount: objects.filter((o) => o?.metadata?.billable === true).length,
    bomByType: Object.fromEntries([...bomByType.entries()].sort(([a], [b]) => a.localeCompare(b))),
    expectedByType: Object.fromEntries([...expectedByType.entries()].sort(([a], [b]) => a.localeCompare(b))),
    unpricedLines,
    pricedLines: bom.length - unpricedLines,
  };
}

/* -------------------------------------------------------------------------- */
/* Text completeness                                                          */
/* -------------------------------------------------------------------------- */

export function checkTextCompleteness(plan, benchmark, ctx = {}) {
  const checks = [];
  const faults = [];
  const add = (id, weight, ok, detail, options = {}) => {
    checks.push({ id, weight, ok: Boolean(ok), detail });
    if (!ok) {
      faults.push(
        makeFault(
          options.code || `TEXT_${id.toUpperCase()}_MISSING`,
          options.severity || "warning",
          "textCompleteness",
          options.message || `Plan text incomplete: ${detail}.`,
          {
            action: options.action || "Fill the missing plan field in generateDesignPlan() so clients and reviewers see complete documentation.",
            files: ACTION_FILES.textCompleteness,
            check: id,
          }
        )
      );
    }
  };

  const room = plan?.room || {};
  const roomArea = Number(room.areaM2);
  const dimsArea = (Number(room.lengthM) || 0) * (Number(room.widthM) || 0);
  const titleRequired = Boolean(benchmark?.request?.eventTitle);
  const exits = Array.isArray(plan?.exits) ? plan.exits : [];
  const aisles = Array.isArray(plan?.aisles) ? plan.aisles : [];
  const objects = Array.isArray(plan?.objects) ? plan.objects : [];
  const disclaimer = String(plan?.disclaimer || "");

  add(
    "schema",
    1,
    plan?.schemaVersion === "EVENT-DESIGN-2026-V1" && plan?.units === "m" && Boolean(plan?.origin),
    "schemaVersion EVENT-DESIGN-2026-V1, units m and origin must be present"
  );
  add(
    "room",
    1,
    Number(room.lengthM) > 0 &&
      Number(room.widthM) > 0 &&
      Number.isFinite(roomArea) &&
      Math.abs(roomArea - dimsArea) <= Math.max(0.2, dimsArea * 0.01),
    "room dimensions and areaM2 must be present and consistent"
  );
  if (titleRequired) {
    add("title", 1, Boolean(plan?.eventTitle && String(plan.eventTitle).trim()), "eventTitle missing even though the request supplied one", {
      code: "TEXT_TITLE_MISSING",
    });
  } else {
    add("title", 1, true, "title not required");
  }
  add(
    "disclaimer",
    2,
    disclaimer.length >= 40 && /not|preliminary|verify|review/i.test(disclaimer),
    "safety disclaimer missing or too short",
    {
      code: "TEXT_DISCLAIMER_MISSING",
      severity: "error",
      message: "Plan has no preliminary/safety disclaimer. Report §7.4 requires every plan to be labelled as a planning aid.",
      action: "Return DESIGN_PLAN_DISCLAIMER on every generated plan.",
    }
  );
  add(
    "assumptions",
    1.5,
    Array.isArray(plan?.assumptions) &&
      plan.assumptions.length > 0 &&
      plan.assumptions.every((a) => typeof a === "string" && a.trim().length > 0),
    "assumptions[] missing or empty; assumed exits, dimensions and densities must be explained",
    {
      code: "TEXT_ASSUMPTIONS_MISSING",
      message: "Plan documents no assumptions (exits, spacing, heights or densities).",
    }
  );
  add("warnings", 0.5, Array.isArray(plan?.warnings), "warnings[] must be an array");
  add("review", 0.5, plan?.requiresReview === true, "requiresReview flag must be true for a preliminary plan", {
    code: "TEXT_REVIEW_FLAG_MISSING",
  });
  add(
    "exits",
    1,
    exits.length > 0 && exits.every((e) => e && e.label && Number(e.widthM) > 0),
    "every exit needs a label and widthM",
    { code: "TEXT_EXITS_METADATA_MISSING" }
  );
  add(
    "aisles",
    0.5,
    aisles.length > 0 && aisles.every((a) => a && a.label && Number(a.widthM) > 0),
    "every aisle needs a label and widthM",
    { code: "TEXT_AISLE_METADATA_MISSING" }
  );
  add(
    "audit",
    0.5,
    Boolean(plan?.generatedBy) && Boolean(plan?.createdAt) && Boolean(plan?.updatedAt),
    "generatedBy, createdAt and updatedAt audit fields are required",
    { code: "TEXT_AUDIT_MISSING" }
  );
  add(
    "labels",
    0.5,
    Boolean(plan?.eventTypeLabel) &&
      Boolean(plan?.layoutMode) &&
      objects.every((o) => o && o.id && o.label),
    "eventTypeLabel, layoutMode and object id/label are required",
    { code: "TEXT_LABELS_MISSING" }
  );

  const totalWeight = checks.reduce((s, c) => s + c.weight, 0);
  const earnedWeight = checks.filter((c) => c.ok).reduce((s, c) => s + c.weight, 0);
  return {
    ok: faults.every((f) => f.severity !== "error"),
    checks,
    faults,
    earnedWeight: round3(earnedWeight),
    totalWeight: round3(totalWeight),
    ratio: totalWeight > 0 ? earnedWeight / totalWeight : 1,
  };
}

/* -------------------------------------------------------------------------- */
/* Area & capacity factor                                                     */
/* -------------------------------------------------------------------------- */

export function scoreAreaCapacity(plan, benchmark, ctx) {
  const max = SCORING_WEIGHTS.areaCapacity;
  const { areaStats, ol } = ctx;
  const expected = benchmark?.expected || {};
  const faults = [];
  const sub = {};
  let earned = 0;

  // 1) Area per guest (8 points)
  const areaMax = 8;
  const apg = expected.areaPerGuestM2;
  if (apg && Number.isFinite(apg.min) && Number.isFinite(apg.recommended) && areaStats.areaPerGuestM2 !== null) {
    const actual = areaStats.areaPerGuestM2;
    let ratio;
    if (actual >= apg.recommended) ratio = 1;
    else if (actual >= apg.min) ratio = apg.recommended > apg.min ? 0.6 + 0.4 * ((actual - apg.min) / (apg.recommended - apg.min)) : 0.8;
    else ratio = 0.5 * clamp(actual / apg.min, 0, 1);
    const areaEarned = areaMax * ratio;
    earned += areaEarned;
    sub.areaPerGuest = { earned: round3(areaEarned), max: areaMax, actual, min: apg.min, recommended: apg.recommended, ratio: round3(ratio) };
    if (actual < apg.min) {
      faults.push(
        makeFault(
          "AREA_PER_GUEST_LOW",
          "error",
          "areaCapacity",
          `${benchmark.id}: room provides ${fmt(actual)} m²/guest; minimum ${fmt(apg.min)} m²/guest (recommended ${fmt(apg.recommended)}). Room ${fmt(areaStats.areaM2)} m² for ${areaStats.guestCount} guests.`,
          {
            expected: { minAreaPerGuestM2: apg.min, recommendedAreaPerGuestM2: apg.recommended },
            actual: actual,
            action: "Increase room size, reduce guest count or pick a layout mode with a lower area-per-guest requirement; surface the shortfall as a warning in the planner.",
            files: ACTION_FILES.areaCapacity,
          }
        )
      );
    } else if (actual < apg.recommended) {
      faults.push(
        makeFault(
          "AREA_PER_GUEST_BELOW_RECOMMENDED",
          "warning",
          "areaCapacity",
          `${benchmark.id}: room provides ${fmt(actual)} m²/guest; meets minimum ${fmt(apg.min)} but below recommended ${fmt(apg.recommended)} m²/guest.`,
          {
            expected: { recommendedAreaPerGuestM2: apg.recommended },
            actual: actual,
            action: "Flag the tight comfort margin in plan warnings; consider a larger room or reduced guest count.",
            files: ACTION_FILES.areaCapacity,
          }
        )
      );
    }
  } else {
    earned += areaMax;
    sub.areaPerGuest = { earned: areaMax, max: areaMax, skipped: true };
  }

  // 2) Capacity vs target (8 points)
  const capMax = 8;
  const capExpected = expected.capacity || { mode: "seated", minProvided: areaStats.guestCount };
  const requiredCapacity = Number.isFinite(capExpected.minProvided) ? capExpected.minProvided : areaStats.guestCount;
  const provided = areaStats.providedCapacity;
  const capRatio = ratioAtLeast(provided, requiredCapacity);
  const capEarned = capMax * capRatio;
  earned += capEarned;
  sub.capacity = {
    earned: round3(capEarned),
    max: capMax,
    mode: capExpected.mode || "seated",
    provided,
    required: requiredCapacity,
    guestCount: areaStats.guestCount,
    ratio: round3(capRatio),
  };
  if (provided + 1e-6 < requiredCapacity) {
    faults.push(
      makeFault(
        "CAPACITY_SHORTFALL",
        "error",
        "areaCapacity",
        `${benchmark.id}: plan provides capacity for ${provided} ${capExpected.mode === "standing" ? "standing" : capExpected.mode === "mixed" ? "seated/standing" : "seated"} guests; needs at least ${requiredCapacity} (event has ${areaStats.guestCount}).`,
        {
          expected: requiredCapacity,
          actual: provided,
          action: "Fit more tables/seats/standing area or reduce guest count; warn the user when the room cannot hold the requested layout.",
          files: ACTION_FILES.areaCapacity,
        }
      )
    );
  }

  // 3) Room/occupancy consistency (4 points)
  const occMax = 4;
  const reqRoom = benchmark?.request?.room || {};
  let occRatio = 1;
  const occChecks = [];
  if (Number.isFinite(reqRoom.widthM) && Math.abs(areaStats.widthM - reqRoom.widthM) > 0.01) {
    occRatio -= 0.25;
    occChecks.push(`width ${areaStats.widthM}m ≠ requested ${reqRoom.widthM}m`);
  }
  if (Number.isFinite(reqRoom.lengthM) && Math.abs(areaStats.lengthM - reqRoom.lengthM) > 0.01) {
    occRatio -= 0.25;
    occChecks.push(`length ${areaStats.lengthM}m ≠ requested ${reqRoom.lengthM}m`);
  }
  const expectOpenSky = benchmark?.expected?.venueType === "outdoor" || reqRoom.openSky === true;
  if (expectOpenSky && !areaStats.openSky) {
    occRatio -= 0.5;
    occChecks.push("outdoor/open-ground brief but room.openSky is not true");
  }
  if (areaStats.guestCount !== Number(benchmark?.request?.guestCount)) {
    occRatio -= 0.25;
    occChecks.push(`guestCount ${areaStats.guestCount} ≠ requested ${benchmark?.request?.guestCount}`);
  }
  occRatio = clamp(occRatio, 0, 1);
  const occEarned = occMax * occRatio;
  earned += occEarned;
  sub.occupancy = {
    earned: round3(occEarned),
    max: occMax,
    ratio: round3(occRatio),
    guestOccupantLoad: ol.guestOccupantLoad,
    areaOccupantLoad: ol.areaOccupantLoad,
    designOccupantLoad: ol.designOccupantLoad,
    basis: ol.basis,
    factorM2PerPerson: ol.factorM2PerPerson,
    areaPerGuestM2: areaStats.areaPerGuestM2,
    note: "Both guest-count and area-based occupant loads are reported; design load follows the benchmark basis.",
  };
  if (occChecks.length > 0) {
    faults.push(
      makeFault(
        "ROOM_OCCUPANCY_MISMATCH",
        "error",
        "areaCapacity",
        `${benchmark.id}: generated plan does not match the brief: ${occChecks.join("; ")}.`,
        {
          expected: { room: reqRoom, guestCount: benchmark?.request?.guestCount },
          actual: { widthM: areaStats.widthM, lengthM: areaStats.lengthM, openSky: areaStats.openSky, guestCount: areaStats.guestCount },
          action: "Pass the requested room dimensions, openSky flag and guestCount through unchanged in the design API/solver.",
          files: ACTION_FILES.areaCapacity,
        }
      )
    );
  }

  return { earned: round3(earned), max, sub, faults };
}

/* -------------------------------------------------------------------------- */
/* Requirements factor                                                        */
/* -------------------------------------------------------------------------- */

export function scoreRequirements(plan, benchmark, ctx) {
  const max = SCORING_WEIGHTS.requirements;
  const requirements = Array.isArray(benchmark?.expected?.requirements) ? benchmark.expected.requirements : [];
  if (requirements.length === 0) {
    return { earned: max, max, sub: { skipped: true }, faults: [], results: [] };
  }
  const results = [];
  const faults = [];
  let weightedRatio = 0;
  let totalWeight = 0;
  for (const req of requirements) {
    const weight = Number(req.weight) > 0 ? Number(req.weight) : 1;
    const result = checkRequirement(plan, req, ctx);
    results.push({ ...result, weight });
    weightedRatio += weight * result.ratio;
    totalWeight += weight;
    faults.push(...result.faults);
  }
  const ratio = totalWeight > 0 ? weightedRatio / totalWeight : 0;
  return {
    earned: round3(max * ratio),
    max,
    sub: { ratio: round3(ratio), totalWeight, requirementCount: requirements.length, metCount: results.filter((r) => r.met).length },
    faults,
    results,
  };
}

/* -------------------------------------------------------------------------- */
/* BOM factor                                                                 */
/* -------------------------------------------------------------------------- */

export function scoreBom(plan) {
  const max = SCORING_WEIGHTS.bomConsistency;
  const report = checkBomConsistency(plan);
  let earned = max;
  for (const issue of report.issues) {
    earned -= issue.severity === "error" ? 5 : 1;
  }
  earned = clamp(earned, 0, max);
  const faults = report.issues.map((issue) =>
    makeFault(issue.code, issue.severity, "bomConsistency", issue.message, {
      expected: issue.expected,
      actual: issue.actual,
      action:
        "Recalculate the BOM from placed objects (recalculateBom) so quantities, linked seats and line totals match the layout.",
      files: ACTION_FILES.bomConsistency,
      ...(issue.itemType ? { check: issue.itemType } : {}),
    })
  );
  return { earned: round3(earned), max, sub: report, faults };
}

/* -------------------------------------------------------------------------- */
/* Validation + egress + aisle factor                                         */
/* -------------------------------------------------------------------------- */

export function scoreValidationEgress(plan, benchmark, ctx) {
  const max = SCORING_WEIGHTS.validationEgress;
  const { exitStats, ol, geometryIssues } = ctx;
  const expected = benchmark?.expected || {};
  const profile = getCodeProfile(ol.profile);
  const faults = [];

  // ---- A. Exit provision (8 points) ----
  const exitMax = 8;
  const countRatio = ratioAtLeast(exitStats.count, ol.requiredExitCount);
  const requiredWidth = ol.requiredTotalExitWidthM;
  const widthRatio = ratioAtLeast(exitStats.totalWidthM, requiredWidth);
  const looRatio = ratioAtLeast(exitStats.leaveOneOutWidthM, ol.leaveOneOutRequiredM);
  let exitEarned = 3 * countRatio + 3 * widthRatio + 2 * looRatio;
  let exitPenalty = 0;

  if (exitStats.count < ol.requiredExitCount) {
    faults.push(
      makeFault(
        "EXIT_COUNT_LOW",
        "error",
        "egress",
        `${benchmark.id}: plan provides ${exitStats.count} exit(s); at least ${ol.requiredExitCount} required (preset minimum ${ol.expectedExitCount}, ${profile.id} rule for design occupant load ${ol.designOccupantLoad} = ${ol.profileExitCount}).`,
        {
          expected: ol.requiredExitCount,
          actual: exitStats.count,
          action: "Add independent exits to the plan and exit schedule; verify exit positions and keep 2× exit width clearance free inside and outside.",
          files: ACTION_FILES.egress,
        }
      )
    );
  }
  if (exitStats.totalWidthM + 0.005 < requiredWidth) {
    faults.push(
      makeFault(
        "EXIT_WIDTH_LOW",
        "error",
        "egress",
        `${benchmark.id}: total exit clear width ${fmt(exitStats.totalWidthM)}m is below required ${fmt(requiredWidth)}m (design occupant load ${ol.designOccupantLoad} × ${ol.mmPerPerson} mm/person; preset minimum ${fmt(ol.presetMinTotalWidthM)}m).`,
        {
          expected: requiredWidth,
          actual: exitStats.totalWidthM,
          action: "Widen or add exits so egress capacity meets the code profile for both guest-count and area-based occupant loads.",
          files: ACTION_FILES.egress,
        }
      )
    );
  }
  const minExitWidthRequired = Number(expected.minExitWidthM) || profile.minDoorClearWidthM;
  const narrowExits = exitStats.entries.filter((e) => e.widthM < minExitWidthRequired - 0.001);
  if (narrowExits.length > 0) {
    exitPenalty += Math.min(1.5, 0.75 * narrowExits.length);
    faults.push(
      makeFault(
        "EXIT_TOO_NARROW",
        "error",
        "egress",
        `${benchmark.id}: ${narrowExits.length} exit(s) narrower than the ${fmt(minExitWidthRequired)}m minimum (${narrowExits
          .map((e) => `${e.label || e.id} ${fmt(e.widthM)}m`)
          .join(", ")}).`,
        {
          expected: minExitWidthRequired,
          actual: Math.min(...narrowExits.map((e) => e.widthM)),
          action: "Widen exit doors/gates to the code minimum and record clearWidthM on every exit.",
          files: ACTION_FILES.egress,
        }
      )
    );
  }
  if (exitStats.leaveOneOutWidthM + 0.005 < ol.leaveOneOutRequiredM) {
    faults.push(
      makeFault(
        "LEAVE_ONE_OUT_LOW",
        ol.leaveOneOutSeverity === "error" ? "error" : "warning",
        "egress",
        `${benchmark.id}: after losing the widest exit (${fmt(exitStats.widestM)}m), remaining width ${fmt(exitStats.leaveOneOutWidthM)}m is below ${fmt(ol.leaveOneOutRequiredM)}m (${Math.round(ol.leaveOneOutRatio * 100)}% of ${fmt(requiredWidth)}m required).`,
        {
          expected: ol.leaveOneOutRequiredM,
          actual: exitStats.leaveOneOutWidthM,
          action: "Add or rebalance exit widths so loss of any single exit still leaves at least 50% of required egress capacity.",
          files: ACTION_FILES.egress,
        }
      )
    );
  }
  exitEarned = Math.max(0, exitEarned - exitPenalty);

  // ---- B. Validator + independent geometry (6 points) ----
  const valMax = 6;
  const inlineIssues = Array.isArray(plan?.validation?.issues) ? plan.validation.issues : [];
  const inlineErrors = Math.max(
    inlineIssues.filter((i) => i?.severity === "error").length,
    Number(plan?.validation?.errorCount) || 0
  );
  const inlineWarnings = inlineIssues.filter((i) => i?.severity === "warning").length;
  const indepErrors = geometryIssues.filter((i) => i.severity === "error").length;
  const effectiveErrors = Math.max(inlineErrors, indepErrors);
  let valEarned;
  if (effectiveErrors === 0) {
    valEarned = valMax * (1 - Math.min(0.3, Math.max(inlineWarnings, geometryIssues.length) * 0.05));
  } else if (effectiveErrors === 1) {
    valEarned = valMax * 0.45;
  } else if (effectiveErrors === 2) {
    valEarned = valMax * 0.1;
  } else {
    valEarned = 0;
  }
  valEarned = Math.max(0, valEarned);

  if (!plan?.validation || !Array.isArray(plan.validation.issues)) {
    faults.push(
      makeFault(
        "VALIDATION_MISSING",
        "warning",
        "validation",
        `${benchmark.id}: plan has no validation block with issues[].`,
        {
          action: "Attach validateDesignPlan() output to every generated plan before it is saved or shown.",
          files: ACTION_FILES.validation,
        }
      )
    );
  }
  for (const issue of inlineIssues) {
    faults.push(
      makeFault(
        issue?.code || "VALIDATION_ISSUE",
        issue?.severity === "error" ? "error" : "warning",
        "validation",
        `${benchmark.id} validator: ${issue?.message || "validation issue"}`,
        {
          objectIds: issue?.objectIds || [],
          action: "Resolve the validator issue in the solver geometry (placement, clearance or capacity) and add a regression fixture.",
          files: ACTION_FILES.validation,
        }
      )
    );
  }
  if (inlineErrors > inlineIssues.filter((i) => i?.severity === "error").length) {
    faults.push(
      makeFault(
        "VALIDATION_COUNT_MISMATCH",
        "warning",
        "validation",
        `${benchmark.id}: validation.errorCount (${inlineErrors}) does not match error issues (${inlineIssues.filter((i) => i?.severity === "error").length}).`,
        { action: "Keep errorCount/warningCount derived from issues[] in validateDesignPlan().", files: ACTION_FILES.validation }
      )
    );
  }
  for (const issue of geometryIssues) {
    faults.push(
      makeFault(
        issue.code || "QA_GEOMETRY_ISSUE",
        "error",
        "validation",
        `${benchmark.id} independent QA geometry: ${issue.message}`,
        {
          objectIds: issue.objectIds || [],
          action: "Fix object footprint clearance/bounds in the layout solver and add a regression fixture for this collision.",
          files: ACTION_FILES.validation,
        }
      )
    );
  }

  // ---- C. Aisle widths (6 points) ----
  const aisleMax = 6;
  const expectedAisle = expected.aisle || {};
  const aisleMin = Number(expectedAisle.minM ?? expected.minAisleM ?? getCodeProfile(ol.profile).minAisleM);
  const aisleRec = Number(expectedAisle.recommendedM ?? expected.recommendedAisleM ?? aisleMin * 1.25);
  const aisles = Array.isArray(plan?.aisles) ? plan.aisles : [];
  const aisleWidths = aisles
    .map((a) => Number(a?.widthM ?? Math.min(Number(a?.width) || 0, Number(a?.depth) || 0)))
    .filter((n) => Number.isFinite(n));
  const minAisleM = aisleWidths.length ? Math.min(...aisleWidths) : 0;
  let aisleRatio;
  if (aisles.length === 0) {
    aisleRatio = 0;
    faults.push(
      makeFault(
        "NO_AISLES",
        "error",
        "aisle",
        `${benchmark.id}: plan has no circulation aisles.`,
        {
          expected: { minAisleM: aisleMin },
          actual: 0,
          action: "Generate guest aisles (front cross, side, rear/perimeter) in the layout solver.",
          files: ACTION_FILES.aisle,
        }
      )
    );
  } else if (minAisleM < aisleMin - 0.001) {
    aisleRatio = 0.5 * clamp(minAisleM / aisleMin, 0, 1);
    faults.push(
      makeFault(
        "AISLE_TOO_NARROW",
        "error",
        "aisle",
        `${benchmark.id}: narrowest aisle is ${fmt(minAisleM)}m; minimum ${fmt(aisleMin)}m${expectedAisle.note ? ` (${expectedAisle.note})` : ""}.`,
        {
          expected: aisleMin,
          actual: minAisleM,
          action: "Widen generated aisles to the standard before packing tables or booths; keep the main aisle at the recommended width.",
          files: ACTION_FILES.aisle,
        }
      )
    );
  } else if (minAisleM < aisleRec - 0.001) {
    aisleRatio = 0.6 + 0.4 * ((minAisleM - aisleMin) / Math.max(0.01, aisleRec - aisleMin));
    faults.push(
      makeFault(
        "AISLE_BELOW_RECOMMENDED",
        "warning",
        "aisle",
        `${benchmark.id}: narrowest aisle is ${fmt(minAisleM)}m; meets ${fmt(aisleMin)}m minimum but below recommended ${fmt(aisleRec)}m.`,
        {
          expected: aisleRec,
          actual: minAisleM,
          action: "Prefer recommended aisle widths (1.2–1.8m guests; 2.0–3.0m exhibition) where the room allows.",
          files: ACTION_FILES.aisle,
        }
      )
    );
  } else {
    aisleRatio = 1;
  }
  let aisleEarned = aisleMax * clamp(aisleRatio, 0, 1);
  const aisleStats = getAisleStats(plan);
  const expectedCross = expected.crossAisles;
  let crossAisleRatio = 1;
  if (expectedCross) {
    const minCrossCount = Number(expectedCross.minCount) || 0;
    const minCrossWidthM = Number(expectedCross.minWidthM) || 0;
    const crossCountRatio = minCrossCount > 0 ? ratioAtLeast(aisleStats.crossAisleBands, minCrossCount) : 1;
    const crossWidthRatio =
      minCrossWidthM > 0
        ? aisleStats.crossAisleCount > 0
          ? ratioAtLeast(aisleStats.crossAisleMinWidthM, minCrossWidthM)
          : 0
        : 1;
    crossAisleRatio = Math.min(crossCountRatio, crossWidthRatio);
    if (minCrossCount > 0 && aisleStats.crossAisleBands < minCrossCount) {
      faults.push(
        makeFault(
          "CROSS_AISLE_MISSING",
          "error",
          "aisle",
          `${benchmark.id}: plan has ${aisleStats.crossAisleBands} interior cross-aisle band(s); at least ${minCrossCount} required for large seated layouts.`,
          {
            expected: minCrossCount,
            actual: aisleStats.crossAisleBands,
            action:
              "Add interior cross aisles at regular row intervals (plus a main central aisle) so no uninterrupted table block forms.",
            files: ACTION_FILES.aisle,
          }
        )
      );
    }
    if (minCrossWidthM > 0 && aisleStats.crossAisleCount > 0 && aisleStats.crossAisleMinWidthM < minCrossWidthM - 0.001) {
      faults.push(
        makeFault(
          "CROSS_AISLE_TOO_NARROW",
          "error",
          "aisle",
          `${benchmark.id}: narrowest interior cross aisle is ${fmt(aisleStats.crossAisleMinWidthM)}m; minimum ${fmt(minCrossWidthM)}m.`,
          {
            expected: minCrossWidthM,
            actual: aisleStats.crossAisleMinWidthM,
            action: "Widen interior cross aisles to at least 1.2–1.5m and re-pack tables around them.",
            files: ACTION_FILES.aisle,
          }
        )
      );
    }
    if (expectedCross.minServiceLanes !== undefined) {
      const minLanes = Number(expectedCross.minServiceLanes) || 0;
      if (aisleStats.serviceLaneCount < minLanes) {
        crossAisleRatio = Math.min(
          crossAisleRatio,
          ratioAtLeast(aisleStats.serviceLaneCount, minLanes)
        );
        faults.push(
          makeFault(
            "SERVICE_LANE_MISSING",
            "error",
            "aisle",
            `${benchmark.id}: plan has ${aisleStats.serviceLaneCount} service/catering lane(s); at least ${minLanes} required.`,
            {
              expected: minLanes,
              actual: aisleStats.serviceLaneCount,
              action: "Reserve a service/catering lane along or through the seating zone for catering and back-of-house movement.",
              files: ACTION_FILES.aisle,
            }
          )
        );
      }
    }
    aisleEarned = aisleEarned * clamp(crossAisleRatio, 0, 1);
  }

  const earned = clamp(exitEarned + valEarned + aisleEarned, 0, max);
  return {
    earned: round3(earned),
    max,
    sub: {
      exitProvision: {
        earned: round3(exitEarned),
        max: exitMax,
        countRatio: round3(countRatio),
        widthRatio: round3(widthRatio),
        leaveOneOutRatio: round3(looRatio),
        requiredExitCount: ol.requiredExitCount,
        requiredTotalExitWidthM: requiredWidth,
        leaveOneOutRequiredM: ol.leaveOneOutRequiredM,
        minExitWidthRequiredM: minExitWidthRequired,
      },
      validation: {
        earned: round3(valEarned),
        max: valMax,
        inlineErrors,
        inlineWarnings,
        independentErrors: indepErrors,
        effectiveErrors,
      },
      aisles: {
        earned: round3(aisleEarned),
        max: aisleMax,
        minAisleM: round3(minAisleM),
        requiredMinM: aisleMin,
        recommendedM: aisleRec,
        count: aisles.length,
        ratio: round3(aisleRatio),
        crossAisleBands: aisleStats.crossAisleBands,
        crossAisleMinWidthM: aisleStats.crossAisleMinWidthM,
        serviceLaneCount: aisleStats.serviceLaneCount,
        centerAisleCount: aisleStats.centerAisleCount,
        crossAisleRatio: round3(crossAisleRatio),
      },
    },
    faults,
  };
}

/* -------------------------------------------------------------------------- */
/* Tier / 3D gating factor                                                    */
/* -------------------------------------------------------------------------- */

export function scoreTierGating(benchmark, feeResult) {
  const max = SCORING_WEIGHTS.tierGating;
  const tier = benchmark?.expected?.tier;
  if (!tier) {
    return { earned: max, max, skipped: true, reason: "Benchmark has no tier expectation.", faults: [] };
  }
  if (!feeResult || ["unavailable", "skipped"].includes(feeResult.requestStatus)) {
    return {
      earned: 0,
      max,
      skipped: true,
      reason:
        feeResult?.error ||
        "Planning-fee API not queried (offline mode or API unreachable); tier/3D gating not scored.",
      faults: [],
    };
  }
  const faults = [];
  if (feeResult.requestStatus === "http_error" || feeResult.status !== 200 || !feeResult.body) {
    faults.push(
      makeFault(
        "FEE_API_FAILED",
        "error",
        "tierGating",
        `${benchmark.id}: GET /api/payments/planning-fee?eventValue=${tier.eventValue} failed (${feeResult.status ? `HTTP ${feeResult.status}` : feeResult.error || "no response"}).`,
        {
          expected: { status: 200, planningFee: tier.planningFee, threeDMode: tier.threeDMode, tier: tier.tier },
          actual: { status: feeResult.status || 0 },
          action: "Deploy/repair the planning-fee endpoint and verify the tier policy config.",
          files: ACTION_FILES.tierGating,
        }
      )
    );
    return { earned: 0, max, sub: { status: feeResult.status || 0 }, faults };
  }
  const body = feeResult.body;
  const sub = {};
  let earned = 0;

  const feeOk = Number(body.planningFee) === Number(tier.planningFee);
  sub.fee = { expected: tier.planningFee, actual: body.planningFee ?? null, ok: feeOk };
  if (feeOk) earned += 5;
  else {
    faults.push(
      makeFault(
        "FEE_VALUE_MISMATCH",
        "error",
        "tierGating",
        `${benchmark.id}: planning fee for eventValue ₹${tier.eventValue} is ${body.planningFee ?? "missing"}, expected ${tier.planningFee}.`,
        {
          expected: tier.planningFee,
          actual: body.planningFee ?? null,
          action: "Check planning-fee tier policy defaults and config/planning_fees in Firestore.",
          files: ACTION_FILES.tierGating,
        }
      )
    );
  }

  const tierOk = tier.tier ? body.tier === tier.tier : true;
  sub.tier = { expected: tier.tier ?? null, actual: body.tier ?? null, ok: tierOk };
  if (tierOk) earned += 3;
  else {
    faults.push(
      makeFault(
        "FEE_TIER_MISMATCH",
        "error",
        "tierGating",
        `${benchmark.id}: planning-fee tier for eventValue ₹${tier.eventValue} is ${body.tier ?? "missing"}, expected ${tier.tier}.`,
        {
          expected: tier.tier,
          actual: body.tier ?? null,
          action: "Align budget-tier thresholds in stud_tier_policy.ts with the published tier policy.",
          files: ACTION_FILES.tierGating,
        }
      )
    );
  }

  const modeOk = tier.threeDMode ? body.threeDMode === tier.threeDMode : true;
  sub.threeDMode = { expected: tier.threeDMode ?? null, actual: body.threeDMode ?? null, ok: modeOk };
  if (modeOk) earned += 2;
  else {
    faults.push(
      makeFault(
        "FEE_3D_MODE_MISMATCH",
        "error",
        "tierGating",
        `${benchmark.id}: 3D mode for eventValue ₹${tier.eventValue} is ${body.threeDMode ?? "missing"}, expected ${tier.threeDMode}.`,
        {
          expected: tier.threeDMode,
          actual: body.threeDMode ?? null,
          action: "Return threeDMode (none/optional/included) with every planning-fee response and package listing.",
          files: ACTION_FILES.tierGating,
        }
      )
    );
  }

  return { earned, max, sub, faults };
}

/* -------------------------------------------------------------------------- */
/* Full plan scoring                                                          */
/* -------------------------------------------------------------------------- */

/**
 * Score one plan against one benchmark.
 * @param {object} plan DesignPlan-shaped JSON
 * @param {object} benchmark Benchmark preset from architect-benchmarks.json
 * @param {object} options { feeResult?: {requestStatus, status, body, error} }
 */
export function scorePlan(plan, benchmark, options = {}) {
  if (!plan || typeof plan !== "object") {
    return {
      benchmarkId: benchmark?.id || "unknown",
      benchmarkName: benchmark?.name || "",
      score: 0,
      grade: "F",
      passed: false,
      errorCount: 1,
      warningCount: 0,
      faults: [
        makeFault("PLAN_MISSING", "error", "requirements", "No plan JSON available to evaluate.", {
          action: "Provide a saved plan fixture or fix plan generation.",
          files: ACTION_FILES.requirements,
        }),
      ],
      factors: [],
      metrics: {},
      requirementResults: [],
    };
  }

  const expected = benchmark?.expected || {};
  const areaStats = getAreaStats(plan, benchmark);
  const exitStats = getExitStats(plan);
  const ol = computeOccupantLoad(plan, benchmark, expected.codeProfile);
  const geometryIssues = checkGeometry(plan);
  const ctx = { benchmarkId: benchmark.id, benchmark, areaStats, exitStats, ol, geometryIssues };

  const areaResult = scoreAreaCapacity(plan, benchmark, ctx);
  const reqResult = scoreRequirements(plan, benchmark, ctx);
  const bomResult = scoreBom(plan);
  const valResult = scoreValidationEgress(plan, benchmark, ctx);
  const textReport = checkTextCompleteness(plan, benchmark, ctx);
  const textEarned = round3(SCORING_WEIGHTS.textCompleteness * textReport.ratio);
  const textResult = { earned: textEarned, max: SCORING_WEIGHTS.textCompleteness, sub: textReport, faults: textReport.faults };
  const tierResult = scoreTierGating(benchmark, options.feeResult);

  const factors = [
    { id: "areaCapacity", label: "Area & capacity", ...areaResult },
    { id: "requirements", label: "Required objects & densities", ...reqResult },
    { id: "bomConsistency", label: "BOM / count consistency", ...bomResult },
    { id: "validationEgress", label: "Validation & egress", ...valResult },
    { id: "textCompleteness", label: "Text completeness", ...textResult },
    { id: "tierGating", label: "Tier / 3D gating", ...tierResult },
  ];

  const scored = factors.filter((f) => !f.skipped);
  const availableMax = scored.reduce((s, f) => s + f.max, 0);
  const earnedTotal = scored.reduce((s, f) => s + f.earned, 0);
  const score = availableMax > 0 ? round1((earnedTotal / availableMax) * 100) : 0;

  const faults = factors.flatMap((f) => f.faults || []).map((f) => ({ ...f, benchmarkId: benchmark.id }));
  const errorFaults = faults.filter((f) => f.severity === "error");
  const warningFaults = faults.filter((f) => f.severity === "warning");

  const factorsOut = factors.map((f) => ({
    id: f.id,
    label: f.label,
    earned: f.earned,
    max: f.max,
    skipped: Boolean(f.skipped),
    ...(f.skipped ? { reason: f.reason } : {}),
    sub: f.sub,
  }));

  return {
    benchmarkId: benchmark.id,
    benchmarkName: benchmark.name || benchmark.id,
    preset: benchmark.preset || benchmark.id,
    reportSection: benchmark.reportSection || "",
    scoredAt: options.now || new Date().toISOString(),
    source: options.source || "unknown",
    sourceDetail: options.sourceDetail || null,
    weightsNormalized: scored.length !== factors.length,
    availableMax: round3(availableMax),
    earnedTotal: round3(earnedTotal),
    score,
    grade: gradeForScore(score),
    passed: errorFaults.length === 0,
    errorCount: errorFaults.length,
    warningCount: warningFaults.length,
    faults,
    factors: factorsOut,
    requirementResults: reqResult.results || [],
    metrics: {
      areaM2: areaStats.areaM2,
      areaPerGuestM2: areaStats.areaPerGuestM2,
      guestCount: areaStats.guestCount,
      seatedCapacity: areaStats.seatedCapacity,
      derivedSeats: areaStats.derivedSeats,
      providedCapacity: areaStats.providedCapacity,
      openSky: areaStats.openSky,
      exits: exitStats,
      occupantLoad: ol,
      categoryCounts: getCategoryCounts(plan),
      validation: {
        reportedPassed: plan?.validation?.passed ?? null,
        reportedErrors: plan?.validation?.errorCount ?? null,
        reportedWarnings: plan?.validation?.warningCount ?? null,
        independentGeometryErrors: geometryIssues.length,
      },
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Aggregation                                                                */
/* -------------------------------------------------------------------------- */

export function aggregateFaults(results, options = {}) {
  const limit = options.limit || 15;
  const map = new Map();
  for (const result of results || []) {
    for (const fault of result?.faults || []) {
      const key = fault.code;
      let group = map.get(key);
      if (!group) {
        group = {
          code: key,
          severity: fault.severity,
          category: fault.category,
          count: 0,
          benchmarks: [],
          sampleMessages: [],
          action: fault.action || "",
          files: fault.files || [],
        };
        map.set(key, group);
      }
      group.count += 1;
      if (fault.severity === "error") group.severity = "error";
      if (!group.benchmarks.includes(result.benchmarkId)) group.benchmarks.push(result.benchmarkId);
      if (fault.message && group.sampleMessages.length < 2 && !group.sampleMessages.includes(fault.message)) {
        group.sampleMessages.push(fault.message);
      }
      if (!group.action && fault.action) group.action = fault.action;
      if ((!group.files || group.files.length === 0) && fault.files?.length) group.files = fault.files;
    }
  }
  const severityRank = { error: 0, warning: 1, info: 2 };
  return [...map.values()]
    .sort(
      (a, b) =>
        (severityRank[a.severity] ?? 3) - (severityRank[b.severity] ?? 3) ||
        b.count - a.count ||
        a.code.localeCompare(b.code)
    )
    .slice(0, limit)
    .map((g, i) => ({
      rank: i + 1,
      ...g,
      recommendation: g.action || "Review the affected code area and add a regression fixture.",
    }));
}

export function summarizeResults(results) {
  const evaluated = (results || []).filter((r) => r && typeof r.score === "number");
  const totalScore = evaluated.reduce((s, r) => s + r.score, 0);
  const errorFaults = evaluated.reduce((s, r) => s + (r.errorCount || 0), 0);
  const warningFaults = evaluated.reduce((s, r) => s + (r.warningCount || 0), 0);
  const grades = {};
  for (const r of evaluated) grades[r.grade] = (grades[r.grade] || 0) + 1;
  const sources = {};
  for (const r of evaluated) sources[r.source] = (sources[r.source] || 0) + 1;
  return {
    benchmarkCount: evaluated.length,
    passedCount: evaluated.filter((r) => r.passed).length,
    failedCount: evaluated.filter((r) => !r.passed).length,
    averageScore: evaluated.length ? round1(totalScore / evaluated.length) : 0,
    errorFaults,
    warningFaults,
    grades,
    sources,
  };
}

export function benchmarkSchemaIssues(benchmarks) {
  const issues = [];
  if (!Array.isArray(benchmarks)) return ["Benchmark file must contain an array of benchmarks."];
  if (benchmarks.length < 10) issues.push(`Expected at least 10 benchmarks, found ${benchmarks.length}.`);
  const seen = new Set();
  for (const [i, b] of benchmarks.entries()) {
    const prefix = `benchmark[${i}] ${b?.id || "?"}`;
    if (!b || typeof b !== "object") {
      issues.push(`${prefix}: not an object`);
      continue;
    }
    if (!b.id) issues.push(`${prefix}: missing id`);
    if (seen.has(b.id)) issues.push(`${prefix}: duplicate id`);
    seen.add(b.id);
    if (!b.name) issues.push(`${prefix}: missing name`);
    if (!b.request) issues.push(`${prefix}: missing request`);
    if (!b.request?.eventType) issues.push(`${prefix}: request.eventType missing`);
    if (!(Number(b.request?.guestCount) > 0)) issues.push(`${prefix}: request.guestCount must be > 0`);
    if (!(Number(b.request?.room?.lengthM) > 0) || !(Number(b.request?.room?.widthM) > 0)) {
      issues.push(`${prefix}: request.room lengthM/widthM required`);
    }
    const e = b.expected || {};
    if (!(Number(e.areaM2) > 0)) issues.push(`${prefix}: expected.areaM2 required`);
    if (!e.areaPerGuestM2 || !(e.areaPerGuestM2.min > 0) || !(e.areaPerGuestM2.recommended >= e.areaPerGuestM2.min)) {
      issues.push(`${prefix}: expected.areaPerGuestM2 {min, recommended} required`);
    }
    if (!(Number(e.minExits) >= 1)) issues.push(`${prefix}: expected.minExits required`);
    if (!(Number(e.minExitWidthM) > 0)) issues.push(`${prefix}: expected.minExitWidthM required`);
    if (!e.capacity || !(Number(e.capacity.minProvided) > 0)) issues.push(`${prefix}: expected.capacity.minProvided required`);
    if (!e.aisle || !(Number(e.aisle.minM) > 0)) issues.push(`${prefix}: expected.aisle.minM required`);
    if (!e.tier || !(Number(e.tier.eventValue) > 0) || !e.tier.tier || !(Number(e.tier.planningFee) >= 0) || !e.tier.threeDMode) {
      issues.push(`${prefix}: expected.tier {eventValue, tier, planningFee, threeDMode} required`);
    }
    if (!Array.isArray(e.requirements) || e.requirements.length === 0) {
      issues.push(`${prefix}: expected.requirements[] required`);
    }
  }
  return issues;
}

export { clamp, checkGeometry, computeOccupantLoad, getAreaStats, getExitStats };
