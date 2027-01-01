/**
 * Existing-plan quality & requirement audit (pure helpers).
 *
 * Audits any saved Eventalogy design plan (small to grand events) without a
 * benchmark preset: capacity/layout, egress, composition & service ratios,
 * event-type essentials, planner validation/BOM/geometry consistency, 3D
 * rebuild readiness, and budget/tier mismatch.
 *
 * Planning checks only — not legal, fire, structural or electrical
 * certification. Every finding carries a concrete, actionable suggestion.
 */
import {
  categorizeObject,
  checkBomConsistency,
  checkGeometry,
  getCategoryCounts,
  groupObjectsByCategory,
} from "./plan-scoring.mjs";
import {
  getAreaStats,
  getCodeProfile,
  getExitStats,
  getRoomAreaM2,
  round3,
} from "./standards.mjs";

export const AUDIT_VERSION = "plan-audit-2027-01";
export const DEFAULT_LIMIT = 100;
export const DEFAULT_CODE_PROFILE = "IBC-2021";
export const MM_PER_PERSON_IBC = 5.08;

/** Saved 5,000-guest wedding plans that must be called out explicitly. */
export const HIGHLIGHT_DESIGN_IDS = Object.freeze([
  "uxepKnVsKC7EcJJL6pgK",
  "XJxPkMwfYikWkiFSY2jG",
  "Ux5vGccEgKbLK9yFiw1O",
]);

export const AUDIT_ACTION_FILES = Object.freeze({
  areaCapacity: ["eventology_backend/src/services/design/design_planner.ts"],
  egress: [
    "eventology_backend/src/services/design/design_planner.ts",
    "automation/lib/plan-audit.mjs",
  ],
  composition: [
    "eventology_backend/src/services/design/design_planner.ts",
    "eventology_backend/src/services/design/equipment_catalog.ts",
  ],
  essentials: [
    "eventology_backend/src/services/design/design_planner.ts",
    "eventology_backend/src/services/design/equipment_catalog.ts",
  ],
  validation: ["eventology_backend/src/services/design/design_planner.ts"],
  bom: ["eventology_backend/src/services/design/design_planner.ts"],
  threeD: [
    "eventology_backend/src/services/design/design_planner.ts",
    "automation/lib/plan-audit.mjs",
  ],
  budget: ["eventology_backend/src/services/planning_fee_service.ts", "automation/lib/plan-audit.mjs"],
  audit: ["automation/lib/plan-audit.mjs", "automation/run-plan-audit.mjs"],
});

const RULE_FILES = ["automation/lib/plan-audit.mjs"];

/** Area-per-guest planning bands (m² per guest) by layout mode. */
export const LAYOUT_AREA_RULES = Object.freeze({
  banquet: { min: 2.2, recommended: 2.7, seated: true },
  cabaret: { min: 1.8, recommended: 2.2, seated: true },
  cocktail: { min: 1.4, recommended: 1.7, seated: false },
  theatre: { min: 1.0, recommended: 1.2, seated: true },
  classroom: { min: 1.8, recommended: 2.2, seated: true },
  standing: { min: 0.75, recommended: 1.0, seated: false },
  exhibition: { min: 0.8, recommended: 1.1, seated: false },
  default: { min: 1.5, recommended: 2.0, seated: false },
});

/** Indicative all-in budget bands per guest in INR (planning ranges, not quotes). */
export const BUDGET_PER_GUEST_INR = Object.freeze({
  wedding: { low: 2500, comfortable: 5000 },
  birthday: { low: 1200, comfortable: 2500 },
  corporate_conference: { low: 1500, comfortable: 3000 },
  concert_festival: { low: 600, comfortable: 1500 },
  campus_event: { low: 500, comfortable: 1200 },
  default: { low: 1000, comfortable: 2500 },
});

const SEATED_LAYOUTS = new Set(["banquet", "cabaret", "theatre", "classroom"]);
const STANDING_LAYOUTS = new Set(["standing", "exhibition"]);

/** Object types the 3D rebuild understands (solid or flat surface with footprint + height). */
export const SUPPORTED_3D_TYPES = new Set([
  "stage",
  "stage_extension",
  "stage_roof",
  "dj_booth",
  "podium",
  "foh_desk",
  "dance_floor",
  "round_table",
  "cabaret_table",
  "cocktail_table",
  "classroom_table",
  "chair_row",
  "chair",
  "table",
  "buffet_counter",
  "buffet_island",
  "buffet",
  "live_counter",
  "bar_counter",
  "bar",
  "food_stall",
  "kitchen",
  "toilet_unit",
  "generator",
  "power_distro",
  "tent",
  "tent_marquee",
  "truss",
  "led_wall",
  "led_screen",
  "photo_booth",
  "first_aid",
  "registration_desk",
  "green_room",
  "security_checkpoint",
  "speaker_stack",
  "line_array_speaker",
  "floral_arch",
  "flower_pillar",
  "balloon_arch",
  "mehendi_swing",
  "haldi_backdrop",
  "festival_banner",
  "welcome_sign",
  "gift_table",
  "cake_table",
  "exhibition_booth",
  "standing_area",
  "barricade",
  "mandap",
  "parking",
  "water_station",
  "merch",
  "sofa",
  "lounge",
  "backdrop",
  "arch",
  "pillar",
]);

const DECOR_RE = /decor|floral|flower|balloon|backdrop|pillar|drape|light|centerpiece|mandap|stage.?decor|banner|welcome.?sign|theme/i;
const ENTRY_RE = /registration|welcome|entrance|entry|reception.?desk|help.?desk|check.?in/i;
const SECURITY_RE = /security|barricade|bouncer|guard|bag.?check|metal.?detector|wtmd/i;

export function normalizeLayout(layoutMode) {
  const raw = String(layoutMode || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (!raw) return "banquet";
  if (raw === "theater") return "theatre";
  if (raw === "rounds" || raw === "round_tables" || raw === "dining") return "banquet";
  if (raw === "reception" || raw === "standing_cocktail") return "cocktail";
  if (raw === "expo" || raw === "fair" || raw === "trade_show") return "exhibition";
  if (raw === "general_admission" || raw === "ga" || raw === "concert") return "standing";
  if (raw === "u_shape" || raw === "training") return "classroom";
  return raw;
}

export function normalizeEventType(eventType) {
  const raw = String(eventType || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (!raw) return "unknown";
  if (/wedding|shaadi|shadi|reception/.test(raw)) return "wedding";
  if (/corporate|conference|expo|exhibition|meeting|seminar/.test(raw)) return "corporate_conference";
  if (/birthday|bday|anniversary/.test(raw)) return "birthday";
  if (/concert|festival|music/.test(raw)) return "concert_festival";
  if (/campus|college|university|school/.test(raw)) return "campus_event";
  return raw;
}

export function layoutRuleFor(layoutMode) {
  const layout = normalizeLayout(layoutMode);
  return { layout, ...(LAYOUT_AREA_RULES[layout] || LAYOUT_AREA_RULES.default) };
}

export function isSeatedLayout(layoutMode) {
  return SEATED_LAYOUTS.has(normalizeLayout(layoutMode));
}

export function tierForEventValue(eventValue) {
  const v = Number(eventValue);
  if (!Number.isFinite(v) || v <= 0) return null;
  if (v < 200000) return { eventValue: v, tier: "tier_1", planningFee: 4999, threeDMode: "none" };
  if (v < 500000) return { eventValue: v, tier: "tier_2", planningFee: 9999, threeDMode: "optional" };
  return { eventValue: v, tier: "tier_3", planningFee: 19999, threeDMode: "included" };
}

/** Extract a numeric planning budget/event value from common saved-plan fields. */
export function extractEventValue(plan) {
  const candidates = [
    plan?.eventValue,
    plan?.budget,
    plan?.eventBudget,
    plan?.budgetInr,
    plan?.budgetRupees,
    plan?.budgetPaise != null ? Number(plan.budgetPaise) / 100 : undefined,
  ];
  for (const c of candidates) {
    if (c === null || c === undefined) continue;
    if (typeof c === "object") continue;
    const n = typeof c === "number" ? c : Number(String(c).replace(/[^0-9.]/g, ""));
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

function ceilHalf(n) {
  return Math.ceil(n * 2) / 2;
}

function fmt(n, digits = 2) {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return "n/a";
  return String(Math.round(Number(n) * 10 ** digits) / 10 ** digits);
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/** Redact e-mail/phone-like PII and secrets from report strings. */
export function redactPii(text) {
  return String(text ?? "")
    .replace(/Bearer\s+[A-Za-z0-9._\-]+/gi, "Bearer <redacted>")
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, "<redacted-key>")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "<email-redacted>")
    .replace(/(?<![\w])\+?\d[\d\s\-().]{8,}\d(?![\w])/g, (m) => (m.replace(/\D/g, "").length >= 10 ? "<phone-redacted>" : m));
}

/** Required/recommended room dimensions preserving the current room aspect ratio. */
export function recommendDimensions(room, requiredAreaM2) {
  const area = Number(requiredAreaM2);
  if (!Number.isFinite(area) || area <= 0) return null;
  const widthM = Number(room?.widthM) || 0;
  const lengthM = Number(room?.lengthM) || 0;
  const aspect = widthM > 0 && lengthM > 0 ? widthM / lengthM : 1;
  const idealWidth = Math.sqrt(area * aspect);
  const idealLength = area / idealWidth;
  const rw = ceilHalf(idealWidth);
  const rl = ceilHalf(idealLength);
  return { widthM: rw, lengthM: rl, areaM2: round3(rw * rl) };
}

export function expectedStageSize(guestCount) {
  const g = Math.max(0, Number(guestCount) || 0);
  const minAreaM2 = round3(12 + g * 0.035);
  const recommendedAreaM2 = round3(15 + g * 0.055);
  return { minAreaM2, recommendedAreaM2 };
}

export function expectedDanceFloor(guestCount) {
  const g = Math.max(0, Number(guestCount) || 0);
  return {
    minAreaM2: round3(clamp(g * 0.08, 9, 300)),
    recommendedAreaM2: round3(clamp(g * 0.14, 16, 450)),
  };
}

/** Service & seating ratios for a plan (counts are minimum recommended). */
export function expectedServiceRatios(plan) {
  const guests = Math.max(0, Number(plan?.guestCount) || 0);
  const eventType = normalizeEventType(plan?.eventType);
  const layout = normalizeLayout(plan?.layoutMode);
  const seated = SEATED_LAYOUTS.has(layout);
  const standing = STANDING_LAYOUTS.has(layout) || eventType === "concert_festival";
  const foodPer = standing ? 500 : 200;
  const barPer = seated && eventType === "wedding" ? 800 : 1250;
  const toiletPer = eventType === "wedding" || (seated && eventType !== "concert_festival") ? 75 : 150;
  return {
    guests,
    eventType,
    layout,
    seated,
    foodCounters: guests > 0 ? Math.max(1, Math.ceil(guests / foodPer)) : 0,
    bars: guests >= 60 ? Math.max(1, Math.ceil(guests / barPer)) : 0,
    toilets: guests >= 250 ? Math.max(2, Math.ceil(guests / toiletPer)) : 0,
    crossAisles: seated && guests >= 300 ? Math.max(1, Math.ceil(guests / 1500)) : 0,
    tableSeatFallback: 10,
  };
}

function categoryObjects(plan, category) {
  return groupObjectsByCategory(plan).get(category) || [];
}

function objectText(o) {
  return `${o?.type || ""} ${o?.label || ""}`.toLowerCase();
}

function isDecorObject(o) {
  const type = String(o?.type || "").toLowerCase();
  if (/stage|tent|truss|led|speaker|generator|power|table|chair|bar|buffet|toilet|foh|first.?aid|dance|standing/.test(type)) return false;
  return DECOR_RE.test(`${objectText(o)} ${type}`);
}

function isEntryObject(o) {
  return categorizeObject(o) === "registration" || ENTRY_RE.test(objectText(o));
}

function isSecurityObject(o) {
  return categorizeObject(o) === "security" || SECURITY_RE.test(objectText(o));
}

/** Table seating with metadata.seats, falling back to 10 seats for large tables. */
export function computeTableSeats(plan) {
  const tables = categoryObjects(plan, "tables");
  let seats = 0;
  let fallbackTables = 0;
  for (const t of tables) {
    const explicit = Number(t?.metadata?.seats);
    if (Number.isFinite(explicit) && explicit > 0) {
      seats += Math.floor(explicit);
    } else {
      const type = String(t?.type || "").toLowerCase();
      seats += type.includes("cabaret") || type.includes("cocktail") ? 6 : 10;
      fallbackTables += 1;
    }
  }
  return { tableCount: tables.length, seats, fallbackTables };
}

/** Egress metrics + findings (IBC 2021 default: 5.08 mm clear width per person). */
export function checkEgress(plan, options = {}) {
  const profile = getCodeProfile(options.codeProfile || DEFAULT_CODE_PROFILE);
  const guestCount = Math.max(0, Number(plan?.guestCount) || 0);
  const exits = getExitStats(plan);
  const occupantLoad = guestCount > 0 ? guestCount : 0;
  const requiredWidthM = round3((occupantLoad * profile.mmPerPerson) / 1000);
  const requiredExitCount = occupantLoad > 0 ? profile.exitCountRule(occupantLoad) : 0;
  const leaveOneOutRequiredM = round3(requiredWidthM * profile.leaveOneOutRatio);
  const findings = [];
  const suggestions = [];
  const add = (code, severity, title, message) => findings.push({ code, severity, title, message });

  if (occupantLoad > 0) {
    if (exits.count < requiredExitCount) {
      add(
        "EGRESS_EXIT_COUNT_LOW",
        "error",
        "Too few exits for occupant load",
        `${exits.count} exit(s) for ${occupantLoad} guests; ${profile.label} requires at least ${requiredExitCount} independent exits.`
      );
      suggestions.push({
        type: "egress",
        title: "Add independent exits",
        message: `Provide at least ${requiredExitCount} independent exits (currently ${exits.count}) spread across different walls, and verify them on site.`,
        action: `Add ${requiredExitCount - exits.count} exit(s) in the plan and validate they open to clear outside space.`,
      });
    }
    if (exits.totalWidthM + 0.001 < requiredWidthM) {
      const shortfall = round3(requiredWidthM - exits.totalWidthM);
      add(
        "EGRESS_WIDTH_SHORTFALL",
        "error",
        "Exit width below occupant load",
        `Total exit width is ${fmt(exits.totalWidthM)} m (${exits.count} exit${exits.count === 1 ? "" : "s"}) for ${occupantLoad} guests; ${profile.label} requires ${fmt(requiredWidthM)} m at ${profile.mmPerPerson} mm/person (short by ${fmt(shortfall)} m).`
      );
      suggestions.push({
        type: "egress",
        title: "Widen or add exits to meet egress width",
        message: `Increase total clear exit width from ${fmt(exits.totalWidthM)} m to at least ${fmt(requiredWidthM)} m (+${fmt(shortfall)} m), e.g. six 4.3 m gates or twelve 2.1 m gates; keep each exit clear and unlocked.`,
        action: "Re-run egress sizing against occupant load; replace assumed exits with measured venue doors/gates.",
      });
    }
    if (exits.count > 0 && exits.leaveOneOutWidthM + 0.001 < leaveOneOutRequiredM) {
      add(
        "EGRESS_LEAVE_ONE_OUT_FAIL",
        "error",
        "Remaining exits too narrow if widest exit is blocked",
        `If the widest exit (${fmt(exits.widestM)} m) is unusable, remaining width is ${fmt(exits.leaveOneOutWidthM)} m — below 50% of the required ${fmt(requiredWidthM)} m (${fmt(leaveOneOutRequiredM)} m).`
      );
      suggestions.push({
        type: "egress",
        title: "Distribute exit capacity across independent exits",
        message: `Each exit can carry at most half of the required width loss: ensure every exit is redundant so remaining exits provide at least ${fmt(leaveOneOutRequiredM)} m.`,
      });
    }
    if (exits.count > 0 && exits.minWidthM + 0.001 < profile.minDoorClearWidthM) {
      add(
        "EGRESS_EXIT_TOO_NARROW",
        "error",
        "Exit narrower than minimum clear width",
        `The narrowest exit is ${fmt(exits.minWidthM)} m wide; minimum clear width is ${fmt(profile.minDoorClearWidthM)} m.`
      );
    }
    const assumed = (Array.isArray(plan?.exits) ? plan.exits : []).filter((e) => e?.source === "assumed").length;
    if (assumed > 0) {
      add(
        "EXITS_ASSUMED",
        "warning",
        "Exits are assumed placeholders",
        `${assumed} of ${exits.count} exits are assumed placeholders (${profile.label} sizing), not measured venue exits. Verify real doors/gates, swing direction and outside discharge on site.`
      );
      suggestions.push({
        type: "compliance",
        title: "Verify real venue exits on site",
        message: "Replace assumed 2.0 m exits with measured door/gate widths and positions from the venue; get a fire-safety professional to confirm the final egress plan.",
      });
    }
    const walls = new Set((Array.isArray(plan?.exits) ? plan.exits : []).map((e) => e?.wall).filter(Boolean));
    if (exits.count >= 2 && walls.size === 1) {
      add(
        "EXITS_SINGLE_WALL",
        "warning",
        "All exits are on one wall",
        `All ${exits.count} exits are on the same wall; distribute exits across at least two sides so guests can evacuate away from an incident.`
      );
    }
  }

  return {
    profile: profile.id,
    occupantLoad,
    requiredWidthM,
    requiredExitCount,
    leaveOneOutRequiredM,
    count: exits.count,
    totalWidthM: exits.totalWidthM,
    widestM: exits.widestM,
    minWidthM: exits.minWidthM,
    leaveOneOutWidthM: exits.leaveOneOutWidthM,
    findings,
    suggestions,
  };
}

/** 3D rebuild readiness: geometry, heights, supported types, count/perf risk. */
export function check3DReadiness(plan, options = {}) {
  const objects = Array.isArray(plan?.objects) ? plan.objects : [];
  const findings = [];
  const warnings = [];
  let missingHeightCount = 0;
  let invalidGeometryCount = 0;
  let unsupportedTypeCount = 0;
  const missingHeightTypes = new Map();
  const unsupportedTypes = new Map();

  for (const obj of objects) {
    const type = String(obj?.type || "unknown").toLowerCase();
    const w = Number(obj?.width);
    const d = Number(obj?.depth);
    const x = Number(obj?.x);
    const y = Number(obj?.y);
    const h = Number(obj?.heightM);
    if (![w, d, x, y].every(Number.isFinite) || w <= 0 || d <= 0) invalidGeometryCount += 1;
    if (!Number.isFinite(h) || h <= 0) {
      missingHeightCount += 1;
      missingHeightTypes.set(type, (missingHeightTypes.get(type) || 0) + 1);
    }
    if (!SUPPORTED_3D_TYPES.has(type) || obj?.layer === "annotation") {
      unsupportedTypeCount += 1;
      unsupportedTypes.set(type, (unsupportedTypes.get(type) || 0) + 1);
    }
  }

  const objectCount = objects.length;
  const heightCoverage = objectCount > 0 ? round3((objectCount - missingHeightCount) / objectCount) : 1;
  const performanceRisk = objectCount > 500;
  const highPerformanceRisk = objectCount > 1500;
  let score = 100;
  score -= Math.min(35, objectCount > 0 ? (missingHeightCount / objectCount) * 40 : 0);
  score -= Math.min(30, objectCount > 0 ? (unsupportedTypeCount / objectCount) * 40 : 0);
  score -= Math.min(30, objectCount > 0 ? (invalidGeometryCount / objectCount) * 50 : 0);
  if (performanceRisk) score -= highPerformanceRisk ? 30 : 15;
  score = Math.round(clamp(score, 0, 100));

  if (missingHeightCount > 0) {
    const types = [...missingHeightTypes.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    const msg = `${missingHeightCount} of ${objectCount} objects have no positive heightM (${types.map(([t, n]) => `${t}×${n}`).join(", ")}). 3D extrusions will fall back to flat blocks or fail.`;
    findings.push({
      code: "3D_MISSING_HEIGHT",
      severity: "warning",
      title: "Missing object heights for 3D",
      message: msg,
    });
    warnings.push(msg);
  }
  if (unsupportedTypeCount > 0) {
    const types = [...unsupportedTypes.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
    const msg = `${unsupportedTypeCount} object(s) use types not mapped for 3D rebuild: ${types.map(([t, n]) => `${t}×${n}`).join(", ")}.`;
    findings.push({
      code: "3D_UNSUPPORTED_OBJECT_TYPES",
      severity: "warning",
      title: "Unsupported 3D object types",
      message: msg,
    });
    warnings.push(msg);
  }
  if (invalidGeometryCount > 0) {
    findings.push({
      code: "3D_INVALID_GEOMETRY",
      severity: "warning",
      title: "Objects with invalid 3D geometry",
      message: `${invalidGeometryCount} object(s) have missing/invalid position or width/depth, so they cannot be placed in a 3D scene.`,
    });
  }
  if (performanceRisk) {
    findings.push({
      code: "3D_PERFORMANCE_RISK",
      severity: "warning",
      title: "High object count may slow 3D rebuild",
      message: `${objectCount} objects in this plan${highPerformanceRisk ? " (very high)" : ""}; expect heavy geometry/draw calls in 3D. Use instancing/merged meshes for repeated tables/chairs and simplify small repeated assets.`,
    });
  }

  return {
    objectCount,
    missingHeightCount,
    heightCoverage,
    invalidGeometryCount,
    unsupportedTypeCount,
    unsupportedTypes: Object.fromEntries([...unsupportedTypes.entries()].sort((a, b) => b[1] - a[1])),
    performanceRisk,
    highPerformanceRisk,
    ready: invalidGeometryCount === 0 && missingHeightCount === 0 && unsupportedTypeCount === 0,
    score,
    warnings,
    findings,
  };
}

/** Budget/event-value mismatch check. Returns null budget when no value is stored. */
export function checkBudget(plan, context = {}) {
  const eventValue = extractEventValue(plan);
  const findings = [];
  const suggestions = [];
  const eventType = normalizeEventType(plan?.eventType);
  const guests = Math.max(0, Number(plan?.guestCount) || 0);
  const band = BUDGET_PER_GUEST_INR[eventType] || BUDGET_PER_GUEST_INR.default;
  const tierInfo = tierForEventValue(eventValue);
  const budgetLines = Array.isArray(plan?.bom) ? plan.bom : [];
  const pricedLines = budgetLines.filter(
    (l) => l && l.lineTotalPaise !== null && l.lineTotalPaise !== undefined && Number.isFinite(Number(l.lineTotalPaise))
  );
  const bomTotalPaise = pricedLines.reduce((s, l) => s + Number(l.lineTotalPaise), 0);
  const bomTotalInr = pricedLines.length ? Math.round(bomTotalPaise / 100) : null;

  if (eventValue === null) {
    if (budgetLines.length && pricedLines.length === 0) {
      suggestions.push({
        type: "budget",
        title: "Price the BOM before locking a budget",
        message: `${budgetLines.length} BOM line(s) are unpriced placeholders. Add catalog/vendor rates to compare real cost against a target budget; structural advice only until then.`,
      });
    }
    return { budget: null, tierInfo: null, findings, suggestions };
  }

  const lowTotal = guests > 0 ? guests * band.low : 0;
  const comfortableTotal = guests > 0 ? guests * band.comfortable : 0;
  const currency = "INR";
  let status = "ok";
  if (guests > 0 && eventValue < lowTotal) {
    status = "low";
    const affordableGuests = Math.max(1, Math.floor(eventValue / band.low));
    findings.push({
      code: "BUDGET_TOO_LOW",
      severity: "warning",
      title: "Budget looks low for the guest count",
      message: `Event value ₹${Math.round(eventValue).toLocaleString("en-IN")} is about ₹${Math.round(eventValue / guests).toLocaleString("en-IN")} per guest for ${guests} guests; a realistic ${eventType.replace(/_/g, " ")} planning range is ₹${band.low.toLocaleString("en-IN")}–${band.comfortable.toLocaleString("en-IN")} per guest (₹${Math.round(lowTotal).toLocaleString("en-IN")}–${Math.round(comfortableTotal).toLocaleString("en-IN")} total).`,
    });
    suggestions.push({
      type: "budget",
      title: "Raise the budget or scale the event down",
      message: `To stay within ₹${Math.round(eventValue).toLocaleString("en-IN")}, plan for about ${affordableGuests} guests at ₹${band.low.toLocaleString("en-IN")}/guest, or reduce scope: choose a smaller venue, simpler catering, fewer paid decor pieces and fewer bars/counters.`,
      action: `Either raise the budget to at least ₹${Math.round(lowTotal).toLocaleString("en-IN")} (comfortable ₹${Math.round(comfortableTotal).toLocaleString("en-IN")}) or reduce guests from ${guests} to about ${affordableGuests}.`,
    });
  } else if (guests > 0 && eventValue < comfortableTotal) {
    status = "tight";
    suggestions.push({
      type: "budget",
      title: "Budget is workable but tight",
      message: `₹${Math.round(eventValue).toLocaleString("en-IN")} (₹${Math.round(eventValue / guests).toLocaleString("en-IN")}/guest) covers essentials for ${guests} guests; keep contingency ~10% and prioritise venue/catering over extras. Comfortable planning range: ₹${Math.round(comfortableTotal).toLocaleString("en-IN")}.`,
    });
  }

  if (bomTotalInr !== null && bomTotalInr > eventValue) {
    if (status === "ok" || status === "tight") status = "over";
    findings.push({
      code: "PLAN_EXCEEDS_BUDGET",
      severity: "warning",
      title: "Priced BOM exceeds the event value",
      message: `Priced BOM total is ₹${bomTotalInr.toLocaleString("en-IN")} (${pricedLines.length} priced line(s)), above the event value ₹${Math.round(eventValue).toLocaleString("en-IN")} by ₹${Math.round(bomTotalInr - eventValue).toLocaleString("en-IN")}.`,
    });
    suggestions.push({
      type: "budget",
      title: "Cut scope or increase the budget",
      message: `Remove or downgrade ${Math.max(1, Math.ceil((bomTotalInr - eventValue) / Math.max(1, bomTotalInr / Math.max(1, pricedLines.length))))} high-cost BOM line(s), reduce guest count, or raise the budget to at least ₹${bomTotalInr.toLocaleString("en-IN")}.`,
    });
  }

  if (tierInfo) {
    const storedTier = plan?.tier || plan?.planningTier;
    const storedMode = plan?.threeDMode;
    if (storedTier && String(storedTier) !== tierInfo.tier) {
      findings.push({
        code: "TIER_MISMATCH",
        severity: "warning",
        title: "Stored tier does not match event value",
        message: `Plan stores tier "${storedTier}" but event value ₹${Math.round(eventValue).toLocaleString("en-IN")} maps to ${tierInfo.tier} (planning fee ₹${tierInfo.planningFee}).`,
      });
    }
    if (storedMode && String(storedMode) !== tierInfo.threeDMode) {
      findings.push({
        code: "THREED_MODE_MISMATCH",
        severity: "warning",
        title: "Stored 3D mode does not match event value",
        message: `Plan stores threeDMode "${storedMode}" but event value ₹${Math.round(eventValue).toLocaleString("en-IN")} maps to "${tierInfo.threeDMode}" (${tierInfo.tier}).`,
      });
    }
  }

  const budget = {
    eventValue,
    currency,
    perGuest: guests > 0 ? Math.round(eventValue / guests) : null,
    tier: tierInfo?.tier || null,
    planningFee: tierInfo?.planningFee ?? null,
    threeDMode: tierInfo?.threeDMode || null,
    planningRange: guests > 0 ? { lowTotal: Math.round(lowTotal), comfortableTotal: Math.round(comfortableTotal) } : null,
    bomTotalInr,
    status,
  };
  return { budget, tierInfo, findings, suggestions };
}

function stageSuggestionDims(areaM2, currentWidth, currentDepth) {
  const aspect = currentWidth > 0 && currentDepth > 0 ? clamp(currentWidth / currentDepth, 1.2, 3) : 2;
  const width = ceilHalf(Math.sqrt(areaM2 * aspect));
  const depth = ceilHalf(areaM2 / width);
  return { widthM: width, depthM: depth };
}

function addFinding(list, code, severity, title, message) {
  if (list.some((f) => f.code === code)) return;
  list.push({ code, severity, title, message });
}

function addSuggestion(list, suggestion) {
  if (!suggestion || !suggestion.title) return;
  if (list.some((s) => s.title === suggestion.title)) return;
  list.push(suggestion);
}

function layoutCapacityEstimates(areaM2) {
  const out = {};
  for (const [layout, rule] of Object.entries(LAYOUT_AREA_RULES)) {
    if (layout === "default") continue;
    out[layout] = Math.floor(areaM2 / rule.min);
  }
  return out;
}

/**
 * Audit one plan. Pure: no network/filesystem.
 * Returns the per-plan audit record required by reports/tests.
 */
export function auditPlan(plan, options = {}) {
  const p = plan && typeof plan === "object" ? plan : {};
  const objects = Array.isArray(p.objects) ? p.objects : [];
  const room = p.room || {};
  const guestCount = Math.max(0, Number(p.guestCount) || 0);
  const layoutRule = layoutRuleFor(p.layoutMode);
  const layout = layoutRule.layout;
  const eventType = normalizeEventType(p.eventType);
  const areaM2 = getRoomAreaM2(room);
  const areaPerGuestM2 = guestCount > 0 && areaM2 > 0 ? round3(areaM2 / guestCount) : null;
  const openSky = room.openSky === true;
  const dims = {
    widthM: Number(room.widthM) || 0,
    lengthM: Number(room.lengthM) || 0,
    ceilingHeightM: room.ceilingHeightM ?? null,
    openSky,
  };
  const findings = [];
  const suggestions = [];
  const categories = getCategoryCounts(p);
  const tableSeats = computeTableSeats(p);
  const derivedSeats = objects.reduce((sum, o) => {
    const s = o?.metadata?.seats;
    return typeof s === "number" && Number.isFinite(s) && s > 0 ? sum + Math.floor(s) : sum;
  }, 0);
  const reportedSeated = Number(p.seatedCapacity);
  const seatedCapacity = Number.isFinite(reportedSeated) && reportedSeated > 0 ? reportedSeated : derivedSeats;
  const providedCapacity = Math.max(derivedSeats, seatedCapacity);
  const exits = getExitStats(p);
  const ratios = expectedServiceRatios(p);
  const isSeated = SEATED_LAYOUTS.has(layout);
  const isStanding = STANDING_LAYOUTS.has(layout) || eventType === "concert_festival";
  const bespokeHighlight = Boolean(p.highlighted) || HIGHLIGHT_DESIGN_IDS.includes(p.designId);
  const isGrandWedding = eventType === "wedding" && guestCount >= 5000;
  const highlighted = bespokeHighlight || isGrandWedding;

  /* ---------------------------------------------------------------- */
  /* 1. Area, capacity, layout                                        */
  /* ---------------------------------------------------------------- */
  if (guestCount > 0 && areaM2 > 0) {
    if (areaPerGuestM2 < layoutRule.min) {
      const requiredArea = recommendDimensions(room, guestCount * layoutRule.recommended);
      const minArea = recommendDimensions(room, guestCount * layoutRule.min);
      const fitsRecommended = Math.floor(areaM2 / layoutRule.recommended);
      const fitsMinimum = Math.floor(areaM2 / layoutRule.min);
      const alts = layoutCapacityEstimates(areaM2);
      addFinding(
        findings,
        "ROOM_TOO_SMALL",
        "error",
        "Room is too small for the guest count",
        `Room is ${fmt(areaM2, 1)} m² (${fmt(dims.widthM, 1)}×${fmt(dims.lengthM, 1)} m) for ${guestCount} guests = ${fmt(areaPerGuestM2)} m²/guest, below the ${layoutRule.min} m²/guest minimum for ${layout} (recommended ${layoutRule.recommended}).`
      );
      addSuggestion(suggestions, {
        type: "bigger_venue",
        title: "Book a bigger room/venue",
        message: `Need at least ${fmt(guestCount * layoutRule.min, 0)} m² (recommended ${fmt(guestCount * layoutRule.recommended, 0)} m²). Look for a room around ${requiredArea.widthM} × ${requiredArea.lengthM} m (minimum ~${minArea.widthM} × ${minArea.lengthM} m, keeping the current shape).`,
        action: "Increase room width/length or switch to a larger venue/hall/open ground.",
      });
      addSuggestion(suggestions, {
        type: "reduce_guests",
        title: "Reduce guest count to fit this room",
        message: `This ${fmt(areaM2, 0)} m² room fits about ${fitsRecommended} guests comfortably (max ~${fitsMinimum}) in ${layout} layout.`,
      });
      const altText = Object.entries(alts)
        .filter(([l]) => l !== layout)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([l, n]) => `${l} ~${n}`)
        .join(", ");
      addSuggestion(suggestions, {
        type: "layout_change",
        title: "Switch layout to fit more guests",
        message: `If the room cannot grow, denser layouts fit more people: ${altText}.`,
        action: "Change layoutMode or split the event across zones/days.",
      });
    } else if (areaPerGuestM2 < layoutRule.recommended) {
      const requiredArea = recommendDimensions(room, guestCount * layoutRule.recommended);
      addFinding(
        findings,
        "ROOM_TIGHT",
        "warning",
        "Room is tight for comfort",
        `Room provides ${fmt(areaPerGuestM2)} m²/guest; meets the ${layoutRule.min} minimum but is below the ${layoutRule.recommended} recommended for ${layout} (${guestCount} guests in ${fmt(areaM2, 1)} m²).`
      );
      addSuggestion(suggestions, {
        type: "bigger_venue",
        title: "Consider slightly more space",
        message: `Recommended room is about ${requiredArea.widthM} × ${requiredArea.lengthM} m (${fmt(guestCount * layoutRule.recommended, 0)} m²). If the room is fixed, reduce decor/extra counters so aisles stay clear.`,
      });
    } else if (areaPerGuestM2 > Math.max(layoutRule.recommended * 3, 12)) {
      addFinding(
        findings,
        "ROOM_SPARSE",
        "warning",
        "Room is very large for the guest count",
        `Room gives ${fmt(areaPerGuestM2)} m²/guest (${fmt(areaM2, 0)} m² for ${guestCount} guests), far above the ${layoutRule.recommended} m²/guest recommended for ${layout}. Large empty areas look sparse and need extra staffing/decor.`
      );
      addSuggestion(suggestions, {
        type: "layout_change",
        title: "Use the extra space or shrink the footprint",
        message: "Add lounge/photo/decor zones or a secondary activity area, or choose a smaller room/curtained section to reduce cost and walking distance.",
      });
    }
  }

  if (guestCount > 0 && isSeated) {
    if (providedCapacity + 0.5 < guestCount) {
      const shortfall = guestCount - providedCapacity;
      addFinding(
        findings,
        "CAPACITY_SHORTFALL",
        "error",
        "Seated capacity is below guest count",
        `Plan seats ${providedCapacity} guests but ${guestCount} are expected (${shortfall} short) in ${layout} layout with ${tableSeats.tableCount} tables.`
      );
      const fitsCurrent = areaM2 > 0 ? Math.floor(areaM2 / layoutRule.recommended) : null;
      addSuggestion(suggestions, {
        type: "reduce_guests",
        title: "Reduce guests or add seating",
        message: fitsCurrent && fitsCurrent < guestCount
          ? `Add at least ${Math.ceil(shortfall / 10)} tables (10-seat fallback) or reduce guests to ~${fitsCurrent}.`
          : `Add seating for ${shortfall} more guests (${Math.ceil(shortfall / 10)} tables of 10) and re-check aisles.`,
      });
      if (fitsCurrent && fitsCurrent < guestCount) {
        const requiredArea = recommendDimensions(room, guestCount * layoutRule.recommended);
        addSuggestion(suggestions, {
          type: "bigger_venue",
          title: "Plan a bigger venue for this guest count",
          message: `A ${layout} plan for ${guestCount} guests needs about ${requiredArea.widthM} × ${requiredArea.lengthM} m (${fmt(guestCount * layoutRule.recommended, 0)} m²).`,
        });
      }
    } else if (reportedSeated > 0 && derivedSeats > 0 && reportedSeated > derivedSeats + Math.max(1, derivedSeats * 0.02)) {
      addFinding(
        findings,
        "SEATED_CAPACITY_OPTIMISTIC",
        "warning",
        "Reported seated capacity is higher than placed seats",
        `Plan reports seatedCapacity ${reportedSeated} but objects provide ${derivedSeats} seats.`
      );
    }
  } else if (guestCount > 0 && isStanding) {
    const standingCapacity = Math.max(providedCapacity, derivedSeats);
    if (standingCapacity > 0 && standingCapacity < guestCount) {
      addFinding(
        findings,
        "CAPACITY_SHORTFALL",
        "error",
        "Standing capacity is below guest count",
        `Plan provides ${standingCapacity} visitor places but ${guestCount} guests are expected; add standing area or increase floor area.`
      );
    } else if (standingCapacity === 0) {
      addSuggestion(suggestions, {
        type: "add_component",
        title: "Mark the audience/standing area",
        message: `Add a standing_area or seated rows sized for ${guestCount} guests so capacity and egress can be verified.`,
      });
    }
  } else if (guestCount > 0 && layout === "cocktail") {
    if (providedCapacity > 0 && providedCapacity < guestCount * 0.25) {
      addFinding(
        findings,
        "SEATING_LOW_FOR_COCKTAIL",
        "warning",
        "Very little seating for a cocktail plan",
        `Only ${providedCapacity} seats for ${guestCount} guests (under 25%); elderly and long events need more seating.`
      );
      addSuggestion(suggestions, {
        type: "add_component",
        title: "Add lounge/cocktail seating",
        message: `Add seating for at least ~${Math.ceil(guestCount * 0.25)} guests (cocktail/cabaret tables or lounge clusters).`,
      });
    }
  }

  /* ---------------------------------------------------------------- */
  /* 2. Egress                                                        */
  /* ---------------------------------------------------------------- */
  const egress = checkEgress(p, options);
  for (const f of egress.findings) addFinding(findings, f.code, f.severity, f.title, f.message);
  for (const s of egress.suggestions) addSuggestion(suggestions, s);

  /* ---------------------------------------------------------------- */
  /* 3. Composition / scale                                           */
  /* ---------------------------------------------------------------- */
  const stages = categoryObjects(p, "stage");
  const stageObjs = stages.length
    ? stages
    : objects.filter((o) => /mandap|stage/i.test(objectText(o)));
  const stageArea = stageObjs.reduce((s, o) => s + (Number(o.width) || 0) * (Number(o.depth) || 0), 0);
  const stageMaxWidth = Math.max(0, ...stageObjs.map((o) => Number(o.width) || 0));
  const stageMaxDepth = Math.max(0, ...stageObjs.map((o) => Number(o.depth) || 0));
  const stageMaxHeight = Math.max(0, ...stageObjs.map((o) => Number(o.heightM) || 0));
  const stageExpect = expectedStageSize(guestCount);

  const danceObjs = categoryObjects(p, "dance_floor");
  const danceArea = danceObjs.reduce((s, o) => s + (Number(o.width) || 0) * (Number(o.depth) || 0), 0);
  const danceExpect = expectedDanceFloor(guestCount);

  const foodCount = (categories.buffet || 0) + (categories.food_stall || 0) + (categories.kitchen || 0);
  const barCount = categories.bar || 0;
  const toiletCount = categories.toilets || 0;
  const greenRooms = categories.green_room || 0;
  const registrationCount = categories.registration || 0;
  const firstAidCount = categories.first_aid || 0;
  const generatorCount = categories.generator || 0;
  const fohCount = categories.foh || 0;
  const ledCount = categories.led_wall || 0;
  const boothCount = categories.exhibition_booth || 0;
  const decorCount = objects.filter(isDecorObject).length;
  const entryCount = objects.filter(isEntryObject).length;
  const securityCount = objects.filter(isSecurityObject).length;
  const tentObjs = objects.filter((o) => categorizeObject(o) === "tent");
  const tentArea = tentObjs.reduce((s, o) => s + (Number(o.width) || 0) * (Number(o.depth) || 0), 0);

  const requireStage = (severity, roleLabel = "stage") => {
    if (stageObjs.length === 0) {
      addFinding(
        findings,
        "MISSING_STAGE",
        severity,
        `Missing ${roleLabel}`,
        `Plan has no ${roleLabel} object for ${guestCount} guests (${eventType.replace(/_/g, " ")}).`
      );
      addSuggestion(suggestions, {
        type: "add_component",
        title: `Add a ${roleLabel}`,
        message: `Add a ${roleLabel} sized for ${guestCount} guests: at least ${fmt(stageExpect.minAreaM2, 0)} m² (recommended ${fmt(stageExpect.recommendedAreaM2, 0)} m²).`,
      });
    }
  };

  const checkStageScale = (requireForEvent = true) => {
    if (stageObjs.length === 0 || guestCount <= 0) return;
    if (stageArea + 0.01 < stageExpect.minAreaM2) {
      const dimsRec = stageSuggestionDims(stageExpect.recommendedAreaM2, stageMaxWidth, stageMaxDepth);
      addFinding(
        findings,
        "STAGE_TOO_SMALL",
        "error",
        "Stage is too small for the guest count",
        `Stage is ${fmt(stageMaxWidth, 1)}×${fmt(stageMaxDepth, 1)} m (${fmt(stageArea, 1)} m²) for ${guestCount} guests; expected at least ${fmt(stageExpect.minAreaM2, 0)} m² (recommended ${fmt(stageExpect.recommendedAreaM2, 0)} m²).`
      );
      addSuggestion(suggestions, {
        type: "scale_component",
        title: "Enlarge the stage",
        message: `Scale the stage to at least ${fmt(stageExpect.minAreaM2, 0)} m² (recommended ${fmt(stageExpect.recommendedAreaM2, 0)} m², e.g. ${dimsRec.widthM} × ${dimsRec.depthM} m) and keep clear space in front for stairs/ramp and accessible access.`,
      });
    } else if (requireForEvent && stageArea + 0.01 < stageExpect.recommendedAreaM2) {
      addFinding(
        findings,
        "STAGE_BELOW_RECOMMENDED",
        "warning",
        "Stage is smaller than recommended",
        `Stage ${fmt(stageArea, 1)} m² meets the ${fmt(stageExpect.minAreaM2, 0)} m² minimum for ${guestCount} guests but is below the recommended ${fmt(stageExpect.recommendedAreaM2, 0)} m².`
      );
    }
    if ((eventType === "concert_festival" || (eventType === "campus_event" && layout === "standing")) && guestCount >= 1000) {
      const minH = guestCount >= 2000 ? 1.5 : 1.2;
      if (stageMaxHeight > 0 && stageMaxHeight + 0.001 < minH) {
        addFinding(
          findings,
          "STAGE_TOO_LOW",
          "error",
          "Stage is too low for a standing crowd",
          `Stage height is ${fmt(stageMaxHeight)} m for ${guestCount} standing guests; at least ${minH} m is needed for sightlines over a standing audience.`
        );
        addSuggestion(suggestions, {
          type: "scale_component",
          title: "Raise the stage deck",
          message: `Raise the stage to ${minH}–1.8 m (with steps, ramp and edge barriers) so the audience can see the performers.`,
        });
      }
    }
  };

  const checkDanceFloor = (required, severity) => {
    if (guestCount <= 0) return;
    if (danceObjs.length === 0) {
      if (!required) return;
      addFinding(
        findings,
        "MISSING_DANCE_FLOOR",
        severity,
        "Missing dance floor",
        `No dance floor for ${guestCount} guests (${eventType.replace(/_/g, " ")}).`
      );
      addSuggestion(suggestions, {
        type: "add_component",
        title: "Add a dance floor",
        message: `Add a dance floor of at least ${fmt(danceExpect.minAreaM2, 0)} m² (recommended ${fmt(danceExpect.recommendedAreaM2, 0)} m²).`,
      });
      return;
    }
    if (danceArea + 0.01 < danceExpect.minAreaM2) {
      addFinding(
        findings,
        "DANCE_FLOOR_TOO_SMALL",
        severity,
        "Dance floor is too small",
        `Dance floor is ${fmt(danceArea, 1)} m² for ${guestCount} guests; expected at least ${fmt(danceExpect.minAreaM2, 0)} m² (recommended ${fmt(danceExpect.recommendedAreaM2, 0)} m²).`
      );
      addSuggestion(suggestions, {
        type: "scale_component",
        title: "Enlarge the dance floor",
        message: `Increase dance floor to at least ${fmt(danceExpect.minAreaM2, 0)} m² (recommended ${fmt(danceExpect.recommendedAreaM2, 0)} m²) with clear access and no trip edges.`,
      });
    } else if (danceArea + 0.01 < danceExpect.recommendedAreaM2) {
      addFinding(
        findings,
        "DANCE_FLOOR_BELOW_RECOMMENDED",
        "warning",
        "Dance floor is smaller than recommended",
        `Dance floor ${fmt(danceArea, 1)} m² meets the ${fmt(danceExpect.minAreaM2, 0)} m² minimum for ${guestCount} guests but is below the recommended ${fmt(danceExpect.recommendedAreaM2, 0)} m².`
      );
    }
  };

  const checkFood = (severityMissing, severityShort) => {
    if (ratios.foodCounters <= 0) return;
    if (foodCount === 0) {
      addFinding(
        findings,
        "MISSING_CATERING",
        severityMissing,
        "Missing food counters / catering zone",
        `No buffet, live counter or food stall found for ${guestCount} guests; recommend at least ${ratios.foodCounters} counter(s).`
      );
      addSuggestion(suggestions, {
        type: "add_component",
        title: "Add food counters / buffet",
        message: `Add at least ${ratios.foodCounters} food counter(s) (buffet islands or live counters) sized for ${guestCount} guests with clear queues.`,
      });
    } else if (foodCount < ratios.foodCounters) {
      addFinding(
        findings,
        "FOOD_COUNTERS_BELOW_RATIO",
        severityShort,
        "Food counters below service ratio",
        `${foodCount} food counter(s) for ${guestCount} guests; recommend at least ${ratios.foodCounters} (~1 per ${isStanding ? 500 : 200} guests). Long queues are likely.`
      );
      addSuggestion(suggestions, {
        type: "add_component",
        title: "Add food counters",
        message: `Add ${ratios.foodCounters - foodCount} more counter(s) or extend buffet line length.`,
      });
    }
  };

  const checkBars = (severityMissing, severityShort) => {
    if (ratios.bars <= 0) return;
    if (barCount === 0) {
      addFinding(
        findings,
        "MISSING_BAR",
        severityMissing,
        "Missing bar / beverage counter",
        `No bar counter found for ${guestCount} guests; recommend at least ${ratios.bars} bar(s).`
      );
      addSuggestion(suggestions, {
        type: "add_component",
        title: "Add bar counters",
        message: `Add at least ${ratios.bars} bar counter(s) away from buffet queues and exits.`,
      });
    } else if (barCount < ratios.bars) {
      addFinding(
        findings,
        "BARS_BELOW_RATIO",
        severityShort,
        "Bars below service ratio",
        `${barCount} bar(s) for ${guestCount} guests; recommend at least ${ratios.bars} so queues stay manageable.`
      );
      addSuggestion(suggestions, {
        type: "add_component",
        title: "Add bar counters",
        message: `Add ${ratios.bars - barCount} more bar counter(s) (planned ${barCount}, target ${ratios.bars}).`,
      });
    }
  };

  const checkToilets = (severityMissing, severityShort, errorSeverity) => {
    if (ratios.toilets <= 0) return;
    if (toiletCount === 0) {
      addFinding(
        findings,
        "MISSING_TOILETS",
        severityMissing,
        "Missing toilet units",
        `No toilets found for ${guestCount} guests; recommend at least ${ratios.toilets} unit(s) including an accessible unit.`
      );
      addSuggestion(suggestions, {
        type: "add_component",
        title: "Add toilet units",
        message: `Add at least ${ratios.toilets} toilet unit(s) (including accessible) with handwash and clear access.`,
      });
    } else if (toiletCount < ratios.toilets) {
      const ratio = toiletCount / ratios.toilets;
      const sev = ratio < 0.6 ? errorSeverity : severityShort;
      addFinding(
        findings,
        "TOILETS_SHORTFALL",
        sev,
        "Toilets below planning ratio",
        `${toiletCount} toilet unit(s) for ${guestCount} guests; recommend at least ${ratios.toilets} (~1 per ${eventType === "wedding" || isSeated ? 75 : 150} guests).`
      );
      addSuggestion(suggestions, {
        type: "add_component",
        title: "Add toilet units",
        message: `Add about ${ratios.toilets - toiletCount} more toilet unit(s) (target ${ratios.toilets}, currently ${toiletCount}), including accessible units and handwash stations.`,
      });
    }
  };

  if (eventType === "wedding") {
    requireStage("error", "stage or mandap");
    checkStageScale();
    checkDanceFloor(guestCount >= 80, "error");
    if (guestCount >= 50) checkFood("error", "warning");
    if (guestCount >= 100) checkBars("error", "warning");
    if (guestCount >= 250) checkToilets("error", "warning", "error");
    if (guestCount >= 100) {
      if (decorCount === 0) {
        addFinding(findings, "MISSING_DECOR", "warning", "No decor elements", `Wedding plan for ${guestCount} guests has no decor items (floral arch, flower pillars, stage backdrop, signage).`);
        addSuggestion(suggestions, { type: "add_component", title: "Add wedding decor", message: "Add entry arch/flowers, stage backdrop, table centerpieces and signage so the plan reflects the wedding brief." });
      }
      if (guestCount >= 200 && entryCount === 0) {
        addFinding(findings, "MISSING_ENTRY", "warning", "Missing entry / welcome / registration", `No entry, welcome or registration element for a ${guestCount}-guest wedding.`);
        addSuggestion(suggestions, { type: "add_component", title: "Add entry/registration zone", message: "Add a welcome/registration desk or entrance decor at the guest entry with a clear queue area away from exits." });
      }
    }
    if (guestCount >= 400) {
      if (greenRooms === 0) {
        addFinding(findings, "MISSING_GREEN_ROOM", "warning", "Missing green room / artist area", `No green room or bridal/artist staging room for a ${guestCount}-guest wedding.`);
        addSuggestion(suggestions, { type: "add_component", title: "Add green room / bridal room", message: "Add a green room / bridal staging room (or mark a quiet space) with access to the stage and toilets." });
      }
      if (securityCount === 0) {
        addFinding(findings, "MISSING_SECURITY", "warning", "No security / crowd control planned", `No security checkpoint, guard post or barricade for a ${guestCount}-guest wedding.`);
        addSuggestion(suggestions, { type: "add_component", title: "Add security & crowd control", message: "Plan entry bag-check/security desks, guard positions and barricades or held areas for the expected crowd." });
      }
    }
  } else if (eventType === "corporate_conference") {
    if (layout === "exhibition") {
      const requiredBooths = guestCount > 0 ? Math.max(1, Math.ceil(guestCount / 20)) : 0;
      if (boothCount === 0) {
        addFinding(findings, "MISSING_BOOTHS", "error", "No exhibition booths", `Exhibition plan for ${guestCount} visitors has no booths.`);
        addSuggestion(suggestions, { type: "add_component", title: "Add exhibition booths", message: `Add about ${requiredBooths} booths (1 per ~20 visitors) with aisle clearance.` });
      } else if (boothCount < requiredBooths) {
        addFinding(findings, "BOOTHS_BELOW_RATIO", "warning", "Booth count below visitor ratio", `${boothCount} booths for ${guestCount} visitors; recommend about ${requiredBooths} (1 per ~20 visitors).`);
        addSuggestion(suggestions, { type: "add_component", title: "Add exhibition booths", message: `Add ${requiredBooths - boothCount} more booths or reduce the visitor target.` });
      }
      if (registrationCount === 0) {
        addFinding(findings, "MISSING_ENTRY_REGISTRATION", "warning", "Missing registration / check-in", `Exhibition plan has no registration/check-in desk.`);
        addSuggestion(suggestions, { type: "add_component", title: "Add registration desks", message: "Add registration/check-in desks with a queue zone sized for peak arrival." });
      }
      if (firstAidCount === 0 && guestCount >= 100) {
        addFinding(findings, "MISSING_FIRST_AID", "warning", "Missing first aid post", `No first aid post for ${guestCount} visitors.`);
        addSuggestion(suggestions, { type: "add_component", title: "Add first aid post", message: "Add a 3×3 m first aid post with clear ambulance/paramedic access." });
      }
      if (guestCount >= 100) checkFood("warning", "warning");
      if (guestCount >= 250) checkToilets("warning", "warning", "warning");
    } else {
      if (guestCount >= 30) requireStage("warning", "stage / podium");
      checkStageScale();
      if (guestCount >= 100) {
        if (registrationCount + entryCount === 0) {
          addFinding(findings, "MISSING_ENTRY_REGISTRATION", "warning", "Missing registration / check-in", `No registration or check-in desk for ${guestCount} attendees.`);
          addSuggestion(suggestions, { type: "add_component", title: "Add registration desk", message: "Add registration/check-in desks near the entrance with a queue area away from exits." });
        }
        if (ledCount === 0) {
          addFinding(findings, "MISSING_LED_WALL", "warning", "Missing screen / LED wall", `No LED wall or projection screen for ${guestCount} attendees; visibility from the back will be poor.`);
          addSuggestion(suggestions, { type: "add_component", title: "Add screen / LED wall", message: "Add a screen or LED wall sized so the back rows can read slides, plus confidence monitors if needed." });
        }
        checkFood("warning", "warning");
      }
      if (guestCount >= 150) checkDanceFloor(false, "warning");
      if (guestCount >= 300) checkToilets("warning", "warning", "warning");
    }
  } else if (eventType === "concert_festival") {
    requireStage("error");
    checkStageScale();
    if (fohCount === 0) {
      addFinding(findings, "MISSING_FOH", "error", "Missing FOH / sound control", `No FOH mix position for a ${guestCount}-guest concert/festival.`);
      addSuggestion(suggestions, { type: "add_component", title: "Add FOH control position", message: "Add a FOH desk facing the stage with clear line-of-sight and cable/power access." });
    }
    if (layout === "standing" && (categories.standing_area || 0) === 0) {
      addFinding(findings, "MISSING_STANDING_AREA", "warning", "No standing area marked", `Standing event for ${guestCount} guests has no standing_area object; capacity cannot be verified.`);
      addSuggestion(suggestions, { type: "add_component", title: "Mark the standing audience area", message: "Add a standing_area/GA floor with density assumptions and clear egress lanes." });
    }
    checkFood("error", "warning");
    checkBars("error", "warning");
    checkToilets("error", "warning", "error");
    if (guestCount >= 500) {
      if (firstAidCount === 0) {
        addFinding(findings, "MISSING_FIRST_AID", "error", "Missing first aid post", `No first aid post for a ${guestCount}-guest event.`);
        addSuggestion(suggestions, { type: "add_component", title: "Add first aid post", message: "Add a 3×3 m first aid post with ambulance access and a marked meeting point." });
      }
      if (ledCount === 0) {
        addFinding(findings, "MISSING_LED_WALL", "warning", "Missing LED side screens", `No LED wall/screen for ${guestCount} standing guests.`);
        addSuggestion(suggestions, { type: "add_component", title: "Add LED side screens", message: "Add LED side screens (e.g. 6×4 m each) so the crowd at the back can see the stage." });
      }
      if (securityCount === 0) {
        addFinding(findings, "MISSING_SECURITY", "warning", "No security / barricades", `No security, bag-check or crowd barricade for ${guestCount} guests.`);
        addSuggestion(suggestions, { type: "add_component", title: "Add security & barricades", message: "Add front-of-stage barricade, entry security checks and a crowd-management plan." });
      }
    }
    if (guestCount >= 1000 && greenRooms === 0) {
      addFinding(findings, "MISSING_GREEN_ROOM", "warning", "Missing artist / production area", `No green room/artist compound for ${guestCount} guests.`);
      addSuggestion(suggestions, { type: "add_component", title: "Add artist green room", message: "Add an artist compound/green room with toilets and a clear route to the stage." });
    }
  } else if (eventType === "birthday") {
    const hasBackdrop = decorCount > 0 || objects.some((o) => /backdrop|arch|stage/i.test(objectText(o)));
    if (stageObjs.length === 0 && !hasBackdrop) {
      addFinding(findings, "MISSING_STAGE", "error", "Missing stage / backdrop", `Birthday plan for ${guestCount} guests has no stage, backdrop or cake area.`);
      addSuggestion(suggestions, { type: "add_component", title: "Add stage / backdrop", message: `Add a small stage or decorated backdrop (at least ${fmt(stageExpect.minAreaM2, 0)} m²) with the cake table near it.` });
    }
    checkStageScale();
    checkDanceFloor(guestCount >= 40, "error");
    if (guestCount >= 30) checkFood("error", "warning");
    if (guestCount >= 60) checkBars("error", "warning");
    if (guestCount >= 150) checkToilets("warning", "warning", "warning");
    if (guestCount >= 30 && (categories.photo_booth || 0) === 0) {
      addFinding(findings, "MISSING_PHOTO_BOOTH", "warning", "Missing photo booth", `No photo booth for a ${guestCount}-guest birthday.`);
      addSuggestion(suggestions, { type: "add_component", title: "Add a photo booth", message: "Add a photo booth/backdrop (2.4×2.4 m) near decor with clear queue space." });
    }
    if (guestCount >= 40 && decorCount === 0) {
      addFinding(findings, "MISSING_DECOR", "warning", "No decor elements", `Birthday plan has no decor/backdrop items.`);
      addSuggestion(suggestions, { type: "add_component", title: "Add birthday decor", message: "Add balloon arch/backdrop, cake table and signage." });
    }
  } else if (eventType === "campus_event") {
    if (layout === "exhibition") {
      const requiredBooths = guestCount > 0 ? Math.ceil(guestCount / 22) : 0;
      if (boothCount === 0) {
        addFinding(findings, "MISSING_BOOTHS", "error", "No exhibition booths", `Campus expo/fair for ${guestCount} visitors has no booths.`);
        addSuggestion(suggestions, { type: "add_component", title: "Add exhibition booths", message: `Add about ${requiredBooths} booths (1 per ~22 visitors) with clear aisles.` });
      } else if (boothCount < requiredBooths) {
        addFinding(findings, "BOOTHS_BELOW_RATIO", "warning", "Booth count below visitor ratio", `${boothCount} booths for ${guestCount} visitors; recommend about ${requiredBooths}.`);
        addSuggestion(suggestions, { type: "add_component", title: "Add exhibition booths", message: `Add ${requiredBooths - boothCount} more booths.` });
      }
      if (registrationCount + entryCount === 0) {
        addFinding(findings, "MISSING_ENTRY_REGISTRATION", "warning", "Missing registration / check-in", `Campus fair has no registration/check-in desk.`);
        addSuggestion(suggestions, { type: "add_component", title: "Add registration desk", message: "Add registration/check-in desks at the entrance." });
      }
      if (firstAidCount === 0) {
        addFinding(findings, "MISSING_FIRST_AID", "warning", "Missing first aid post", `No first aid post for ${guestCount} visitors.`);
        addSuggestion(suggestions, { type: "add_component", title: "Add first aid post", message: "Add a first aid post with clear access." });
      }
      if (guestCount >= 250) checkToilets("warning", "warning", "warning");
    } else {
      requireStage("error");
      checkStageScale();
      if (fohCount === 0) {
        addFinding(findings, "MISSING_FOH", "warning", "Missing FOH / sound control", `No FOH position for a ${guestCount}-guest campus event.`);
        addSuggestion(suggestions, { type: "add_component", title: "Add FOH control position", message: "Add a FOH desk facing the stage." });
      }
      checkFood("error", "warning");
      checkBars("warning", "warning");
      checkToilets("error", "warning", "error");
      if (guestCount >= 500 && firstAidCount === 0) {
        addFinding(findings, "MISSING_FIRST_AID", "error", "Missing first aid post", `No first aid post for ${guestCount} guests.`);
        addSuggestion(suggestions, { type: "add_component", title: "Add first aid post", message: "Add a first aid post with ambulance access." });
      }
      if (guestCount >= 500 && categoryObjects(p, "exhibition_booth").length === 0) {
        addFinding(findings, "MISSING_BOOTHS", "warning", "No activity/stall booths", `Campus fest for ${guestCount} guests has no activity or sponsor booths.`);
        addSuggestion(suggestions, { type: "add_component", title: "Add activity/sponsor booths", message: "Add activity/stall booths around the edges away from egress routes." });
      }
      if (registrationCount + entryCount === 0) {
        addFinding(findings, "MISSING_ENTRY_REGISTRATION", "warning", "Missing registration / check-in", `Campus event has no registration/check-in desk.`);
        addSuggestion(suggestions, { type: "add_component", title: "Add registration desk", message: "Add registration/check-in desks at the entrance." });
      }
    }
  } else {
    // Unknown/generic event type: light-touch structural advice only.
    if (guestCount >= 150 && stageObjs.length > 0) checkStageScale();
    if (guestCount >= 150 && isSeated) checkDanceFloor(false, "warning");
  }

  /* ---------------------------------------------------------------- */
  /* Shared service / power / tent / aisle checks                     */
  /* ---------------------------------------------------------------- */
  if (generatorCount === 0 && (guestCount >= 500 || (openSky && guestCount >= 200))) {
    addFinding(
      findings,
      "MISSING_GENERATOR",
      "error",
      "Missing generator / power source",
      `No generator found for ${guestCount} guests${openSky ? " on open ground" : ""}; power for lighting, sound, catering and toilets is at risk.`
    );
    addSuggestion(suggestions, {
      type: "add_component",
      title: "Add generator(s) and power distribution",
      message: `Add at least ${guestCount >= 2000 ? 2 : 1} generator(s) fenced away from guest areas, with fuel bund and distribution boards.`,
    });
  }

  if (openSky && guestCount >= 200) {
    if (tentObjs.length === 0) {
      addFinding(
        findings,
        "OPEN_SKY_NO_TENT",
        "warning",
        "Open-ground plan has no tent/marquee",
        `Open-sky venue for ${guestCount} guests has no tent, marquee or covered backup area; rain/heat can disrupt the event.`
      );
      addSuggestion(suggestions, {
        type: "add_component",
        title: "Add a tent/marquee or covered backup",
        message: "Add a tent/marquee covering dining/stage (or a clearly marked wet-weather backup) and check anchoring, wind loading and drainage.",
      });
    } else if (areaM2 > 0 && tentArea / areaM2 < 0.45) {
      addFinding(
        findings,
        "TENT_COVERAGE_LOW",
        "warning",
        "Tent covers less than half the plan",
        `Tent/marquee covers ${fmt((tentArea / areaM2) * 100, 0)}% of the ${fmt(areaM2, 0)} m² plan; guests and catering may be exposed.`
      );
      addSuggestion(suggestions, {
        type: "scale_component",
        title: "Extend or add weather cover",
        message: "Extend the marquee/tent or add covered zones for dining, buffet and stage.",
      });
    }
  }

  // Interior cross aisles for large seated plans.
  if (ratios.crossAisles > 0) {
    const aisles = Array.isArray(p.aisles) ? p.aisles : [];
    const crossCount = aisles.filter((a) => a?.type === "cross_aisle").length;
    if (crossCount < ratios.crossAisles) {
      addFinding(
        findings,
        "CROSS_AISLES_LOW",
        "warning",
        "Too few interior cross aisles",
        `${crossCount} cross aisle(s) for ${guestCount} seated guests; recommend at least ${ratios.crossAisles} interior cross aisle(s) (~1 per 1,500 guests) so guests can reach exits from every table.`
      );
      addSuggestion(suggestions, {
        type: "add_component",
        title: "Add interior cross aisles",
        message: `Add ${ratios.crossAisles - crossCount} more cross aisle(s) (minimum clear width ${getCodeProfile(options.codeProfile || DEFAULT_CODE_PROFILE).minAisleM} m) cutting across table blocks to exits.`,
      });
    }
  }
  const aisles = Array.isArray(p.aisles) ? p.aisles : [];
  const minAisle = getCodeProfile(options.codeProfile || DEFAULT_CODE_PROFILE).minAisleM;
  const narrowAisles = aisles.filter((a) => a && Number.isFinite(Number(a.widthM)) && Number(a.widthM) + 0.001 < minAisle);
  if (narrowAisles.length > 0) {
    addFinding(
      findings,
      "AISLE_TOO_NARROW",
      "warning",
      "Aisle narrower than planning minimum",
      `${narrowAisles.length} aisle(s) are narrower than ${minAisle} m (narrowest ${fmt(Math.min(...narrowAisles.map((a) => Number(a.widthM))))} m).`
    );
    addSuggestion(suggestions, {
      type: "scale_component",
      title: "Widen narrow aisles",
      message: `Widen all guest aisles to at least ${minAisle} m clear.`,
    });
  }

  /* ---------------------------------------------------------------- */
  /* 4. Planner validation, BOM, geometry                             */
  /* ---------------------------------------------------------------- */
  const validation = p.validation;
  if (validation && typeof validation === "object") {
    const issues = Array.isArray(validation.issues) ? validation.issues : [];
    const errIssues = issues.filter((i) => i?.severity === "error");
    const warnIssues = issues.filter((i) => i?.severity === "warning");
    const errCount = Math.max(Number(validation.errorCount) || 0, errIssues.length);
    const warnCount = Math.max(Number(validation.warningCount) || 0, warnIssues.length);
    if (errCount > 0) {
      const sample = errIssues.slice(0, 3).map((i) => `${i.code || "ISSUE"}: ${i.message || ""}`).join(" | ");
      addFinding(
        findings,
        "PLANNER_VALIDATION_ERROR",
        "error",
        "Planner validation reports errors",
        `Stored validation has ${errCount} error(s)${sample ? ` — ${sample}` : ""}.`
      );
      addSuggestion(suggestions, {
        type: "fix_validation",
        title: "Resolve planner validation errors",
        message: "Regenerate or edit the plan until validation shows zero errors; verify blocked exits/aisles and capacity shortfalls.",
      });
    }
    if (warnCount > 0) {
      const sample = warnIssues.slice(0, 2).map((i) => `${i.code || "ISSUE"}: ${i.message || ""}`).join(" | ");
      addFinding(
        findings,
        "PLANNER_VALIDATION_WARNING",
        "warning",
        "Planner validation warnings",
        `Stored validation has ${warnCount} warning(s)${sample ? ` — ${sample}` : ""}.`
      );
    }
  } else {
    addFinding(findings, "VALIDATION_MISSING", "warning", "No planner validation stored", "Plan has no validation block (issues/errorCount/warningCount), so built-in checks cannot be trusted.");
  }

  if (objects.length > 0) {
    const bom = checkBomConsistency(p);
    for (const issue of bom.issues) {
      addFinding(
        findings,
        issue.code,
        issue.severity === "warning" ? "warning" : "error",
        "BOM / count inconsistency",
        issue.message
      );
    }
    if (bom.issues.length) {
      addSuggestion(suggestions, {
        type: "fix_bom",
        title: "Reconcile BOM with placed objects",
        message: "Regenerate the BOM from placed billable objects and linked seat counts so quantities, prices and totals match the plan.",
      });
    }
    if (Array.isArray(p.bom) && p.bom.length > 0 && bom.unpricedLines === p.bom.length) {
      addSuggestion(suggestions, {
        type: "budget",
        title: "Price the BOM before locking a budget",
        message: `All ${p.bom.length} BOM line(s) are unpriced placeholders; confirm catalog/vendor rates to compare real cost with budget.`,
      });
    }
  }

  const geoIssues = checkGeometry(p);
  if (geoIssues.length) {
    const byCode = new Map();
    for (const issue of geoIssues) {
      if (!byCode.has(issue.code)) byCode.set(issue.code, { severity: issue.severity, messages: [], count: 0 });
      const g = byCode.get(issue.code);
      g.count += 1;
      if (g.messages.length < 3) g.messages.push(issue.message);
    }
    for (const [code, group] of byCode.entries()) {
      addFinding(
        findings,
        `GEOMETRY_${code.replace(/^QA_/, "")}`,
        group.severity === "warning" ? "warning" : "error",
        "Independent geometry check issue",
        `${group.count} geometry issue(s): ${group.messages.join(" | ")}`
      );
    }
    addSuggestion(suggestions, {
      type: "fix_geometry",
      title: "Fix object overlaps / blocked routes",
      message: "Open the plan in the editor and clear overlapping objects, room-boundary violations and blocked aisles/exit clearance zones.",
    });
  }

  /* ---------------------------------------------------------------- */
  /* 5. 3D readiness                                                  */
  /* ---------------------------------------------------------------- */
  const threeDCheck = check3DReadiness(p, options);
  for (const f of threeDCheck.findings) addFinding(findings, f.code, f.severity, f.title, f.message);
  if (threeDCheck.missingHeightCount > 0) {
    addSuggestion(suggestions, {
      type: "3d",
      title: "Fill missing heights for 3D",
      message: "Set a positive heightM on every object so the 3D viewer and GLB export can extrude it correctly.",
    });
  }
  if (threeDCheck.unsupportedTypeCount > 0) {
    addSuggestion(suggestions, {
      type: "3d",
      title: "Map unsupported object types for 3D",
      message: `Add 3D mappings/geometry for: ${Object.keys(threeDCheck.unsupportedTypes).slice(0, 6).join(", ")}.`,
    });
  }
  if (threeDCheck.performanceRisk) {
    addSuggestion(suggestions, {
      type: "performance",
      title: "Optimise 3D performance for large plans",
      message: `${threeDCheck.objectCount} objects: instance repeated tables/chairs, merge static geometry, use LOD/impostors for far objects and lazy-load the 3D scene.`,
    });
  }

  /* ---------------------------------------------------------------- */
  /* 6. Budget / tier                                                 */
  /* ---------------------------------------------------------------- */
  const budgetCheck = checkBudget(p, { eventType, guestCount });
  for (const f of budgetCheck.findings) addFinding(findings, f.code, f.severity, f.title, f.message);
  for (const s of budgetCheck.suggestions) addSuggestion(suggestions, s);

  if (budgetCheck.tierInfo) {
    threeDCheck.tier = budgetCheck.tierInfo.tier;
    threeDCheck.eventValue = budgetCheck.tierInfo.eventValue;
    threeDCheck.planningFee = budgetCheck.tierInfo.planningFee;
    threeDCheck.threeDMode = budgetCheck.tierInfo.threeDMode;
  } else {
    threeDCheck.tier = null;
  }
  if (threeDCheck.performanceRisk) {
    addSuggestion(suggestions, {
      type: "3d",
      title: "Chunk large 3D builds",
      message: "Build the 3D scene in chunks/instanced batches so 700+ objects stay interactive on mid-range phones and laptops.",
    });
  }

  /* ---------------------------------------------------------------- */
  /* Score, status, output                                            */
  /* ---------------------------------------------------------------- */
  const errors = findings.filter((f) => f.severity === "error");
  const warnings = findings.filter((f) => f.severity === "warning");
  let score = 100 - errors.length * 10 - warnings.length * 3;
  score = Math.max(0, Math.min(100, Math.round(score)));
  const status = errors.length > 0 ? "fail" : warnings.length > 0 ? "warning" : "pass";
  const sortedFindings = [...errors, ...warnings];

  const title = redactPii(String(p.eventTitle || p.title || "(untitled plan)"));
  const result = {
    designId: p.designId || p.id || null,
    ownerId: p.ownerId || null,
    title,
    eventType,
    guestCount,
    layoutMode: layout,
    areaM2: round3(areaM2),
    dims,
    objectCount: objects.length,
    status,
    score,
    findings: sortedFindings,
    suggestions,
    ...(budgetCheck.budget ? { budget: budgetCheck.budget } : {}),
    threeD: threeDCheck,
    highlighted,
    metrics: {
      areaPerGuestM2,
      layoutAreaRule: { min: layoutRule.min, recommended: layoutRule.recommended },
      seatedCapacity,
      derivedSeats,
      tableSeats: tableSeats.seats,
      tableCount: tableSeats.tableCount,
      providedCapacity,
      exits: {
        count: egress.count,
        totalWidthM: egress.totalWidthM,
        requiredWidthM: egress.requiredWidthM,
        requiredExitCount: egress.requiredExitCount,
        leaveOneOutWidthM: egress.leaveOneOutWidthM,
        leaveOneOutRequiredM: egress.leaveOneOutRequiredM,
      },
      stage: {
        count: stageObjs.length,
        areaM2: round3(stageArea),
        widthM: round3(stageMaxWidth),
        depthM: round3(stageMaxDepth),
        heightM: round3(stageMaxHeight),
        expectedMinAreaM2: stageExpect.minAreaM2,
        expectedRecommendedAreaM2: stageExpect.recommendedAreaM2,
      },
      danceFloor: {
        count: danceObjs.length,
        areaM2: round3(danceArea),
        expectedMinAreaM2: danceExpect.minAreaM2,
        expectedRecommendedAreaM2: danceExpect.recommendedAreaM2,
      },
      services: {
        foodCounters: foodCount,
        expectedFoodCounters: ratios.foodCounters,
        bars: barCount,
        expectedBars: ratios.bars,
        toilets: toiletCount,
        expectedToilets: ratios.toilets,
        generators: generatorCount,
        crossAisles: aisles.filter((a) => a?.type === "cross_aisle").length,
        expectedCrossAisles: ratios.crossAisles,
        tentAreaM2: round3(tentArea),
      },
      counts: categories,
      errorCount: errors.length,
      warningCount: warnings.length,
      source: options.source || null,
      updatedAt: p.updatedAt || null,
    },
  };
  if (options.source) result.source = options.source;
  if (p.updatedAt) result.updatedAt = p.updatedAt;
  return result;
}

/** Aggregate error findings across plans into fix-loop faults. */
export function aggregateAuditFaults(results, options = {}) {
  const severities = options.severities || ["error"];
  const map = new Map();
  for (const r of results || []) {
    for (const f of r.findings || []) {
      if (!severities.includes(f.severity)) continue;
      if (!map.has(f.code)) {
        map.set(f.code, {
          code: f.code,
          severity: f.severity,
          category: "planAudit",
          count: 0,
          plans: [],
          sampleMessages: [],
          recommendation: recommendationForFinding(f.code),
          files: filesForFinding(f.code),
        });
      }
      const g = map.get(f.code);
      g.count += 1;
      if (r.designId && !g.plans.includes(r.designId)) g.plans.push(r.designId);
      if (g.sampleMessages.length < 3) {
        const prefix = r.designId ? `[${r.designId}] ` : "";
        g.sampleMessages.push(redactPii(`${prefix}${r.title}: ${f.message}`));
      }
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));
}

/** Recommendation text for a finding code (used by FIX_PROMPT / merged report). */
export function recommendationForFinding(code) {
  if (/^EGRESS_|^EXITS_/.test(code)) {
    return "Fix egress sizing in the design planner: check exit count and total clear width against occupant load (IBC 2021 5.08 mm/person, leave-one-out 50%), replace assumed exits with real venue exits, and re-validate.";
  }
  if (/^ROOM_|^CAPACITY_|^SEATED_/.test(code)) {
    return "Fix area/capacity planning: compute required room area by layout and guest count, warn when the room is cramped/sparse, and suggest a bigger venue, fewer guests or a denser layout.";
  }
  if (/^STAGE_|^DANCE_|^MISSING_DANCE|^MISSING_STAGE/.test(code)) {
    return "Scale stage and dance floor with guest count instead of using fixed sizes, and add the missing component to the planner solver and BOM.";
  }
  if (/^TOILETS_|^MISSING_TOILETS|^BARS_|^MISSING_BAR|^FOOD_|^MISSING_CATERING|^CROSS_AISLES|^AISLE_|^TENT_|^OPEN_SKY|^MISSING_GENERATOR/.test(code)) {
    return "Fix composition ratios in the planner: scale food counters, bars, toilets, generators, weather cover and interior cross aisles with guest count and event type, then add regression tests.";
  }
  if (/^MISSING_/.test(code)) {
    return "Add the missing event-type essential to the planner requirements/catalog so saved plans include it, and keep a regression fixture.";
  }
  if (/^BUDGET_|^PLAN_EXCEEDS|^TIER_|^THREED_MODE/.test(code)) {
    return "Align budget/tier handling: surface a realistic budget range or scaled-down alternative when the stored event value is too low, and derive tier/3D mode from the same event-value thresholds.";
  }
  if (/^3D_/.test(code)) {
    return "Improve 3D readiness data: every object needs dimensions + heightM and a mapped 3D type; instance repeated assets and chunk large scenes.";
  }
  if (/^BOM_|^PLANNER_VALIDATION/.test(code)) {
    return "Fix planner validation/BOM consistency so quantities, seats and prices match placed objects and validation reports real issues.";
  }
  if (/^GEOMETRY_/.test(code)) {
    return "Fix layout geometry: prevent out-of-bounds objects, overlaps and blocked aisles/exit clearance zones in the solver.";
  }
  return "Review the plan finding and fix the underlying rule in the planner or audit helper; add a regression fixture.";
}

export function filesForFinding(code) {
  if (/^EGRESS_|^EXITS_/.test(code)) return AUDIT_ACTION_FILES.egress;
  if (/^ROOM_|^CAPACITY_|^SEATED_/.test(code)) return AUDIT_ACTION_FILES.areaCapacity;
  if (/^STAGE_|^DANCE_|^TOILETS_|^BARS_|^FOOD_|^MISSING_/.test(code)) return AUDIT_ACTION_FILES.composition;
  if (/^BUDGET_|^PLAN_EXCEEDS|^TIER_|^THREED_MODE/.test(code)) return AUDIT_ACTION_FILES.budget;
  if (/^3D_/.test(code)) return AUDIT_ACTION_FILES.threeD;
  if (/^BOM_|^PLANNER_VALIDATION/.test(code)) return AUDIT_ACTION_FILES.validation;
  if (/^GEOMETRY_/.test(code)) return AUDIT_ACTION_FILES.validation;
  return RULE_FILES;
}

/** Audit a list of plans and build the full report. */
export function auditPlans(plans, options = {}) {
  const list = Array.isArray(plans) ? plans : [];
  const results = list.map((entry) => {
    const plan = entry?.plan || entry;
    const audit = auditPlan(plan, {
      ...options,
      source: entry?.source || options.source || null,
    });
    if (entry?.designId && !audit.designId) audit.designId = entry.designId;
    if (entry?.fixture) audit.fixture = entry.fixture;
    return audit;
  });
  const sorted = [...results].sort((a, b) => {
    if (a.highlighted !== b.highlighted) return a.highlighted ? -1 : 1;
    const rank = { fail: 0, warning: 1, pass: 2 };
    if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
    return a.score - b.score || String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
  });
  const counts = {
    total: sorted.length,
    pass: sorted.filter((r) => r.status === "pass").length,
    warning: sorted.filter((r) => r.status === "warning").length,
    fail: sorted.filter((r) => r.status === "fail").length,
  };
  const totalScore = sorted.reduce((s, r) => s + r.score, 0);
  const findingsBySeverity = { error: 0, warning: 0 };
  for (const r of sorted) for (const f of r.findings) findingsBySeverity[f.severity] = (findingsBySeverity[f.severity] || 0) + 1;
  const faultGroups = aggregateAuditFaults(sorted, { severities: ["error"] });
  const warningGroups = aggregateAuditFaults(sorted, { severities: ["warning"] });
  const highlightedPlans = sorted.filter((r) => r.highlighted);
  const threeD = {
    plansWithIssues: sorted.filter((r) => r.threeD.findings.length > 0).length,
    averageScore: sorted.length ? Math.round(sorted.reduce((s, r) => s + r.threeD.score, 0) / sorted.length) : 100,
    missingHeightObjects: sorted.reduce((s, r) => s + r.threeD.missingHeightCount, 0),
    unsupportedTypeObjects: sorted.reduce((s, r) => s + r.threeD.unsupportedTypeCount, 0),
    invalidGeometryObjects: sorted.reduce((s, r) => s + r.threeD.invalidGeometryCount, 0),
    performanceRiskPlans: sorted.filter((r) => r.threeD.performanceRisk).length,
    maxObjectCount: sorted.reduce((m, r) => Math.max(m, r.threeD.objectCount), 0),
  };
  return {
    auditVersion: AUDIT_VERSION,
    generatedAt: new Date().toISOString(),
    mode: options.mode || "live",
    source: options.source || "firestore",
    skipped: Boolean(options.skipped),
    skipReason: options.skipReason || null,
    limit: options.limit ?? null,
    summary: {
      ...counts,
      averageScore: sorted.length ? Math.round(totalScore / sorted.length) : null,
      findingsBySeverity,
      highlightedPlans: highlightedPlans.length,
      faultGroups: faultGroups.length,
      warningGroups: warningGroups.length,
    },
    highlightedPlans: highlightedPlans.map((r) => ({
      designId: r.designId,
      title: r.title,
      status: r.status,
      score: r.score,
      guestCount: r.guestCount,
      keyFindings: r.findings.filter((f) => f.severity === "error").slice(0, 8).map((f) => f.code),
      suggestions: r.suggestions.slice(0, 8),
    })),
    faults: faultGroups,
    warningGroups,
    threeD,
    plans: sorted,
  };
}

export { getAreaStats, getCodeProfile, round1, getCategoryCounts };
