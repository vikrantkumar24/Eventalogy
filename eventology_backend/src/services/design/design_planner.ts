/**
 * Deterministic 2D Space Planner for Eventalogy.
 *
 * The AI proposes event type, guest count, layout mode and room data.
 * This module owns all geometry: stage, seating, aisles, exits, capacity,
 * collisions and BOM derivation. No LLM calls, no invented dimensions.
 *
 * Units: metres. Origin: top-left of room (0,0).
 * x runs left-right (0..widthM), y runs top-bottom (0..lengthM).
 */

import {
  CanonicalEventType,
  DESIGN_PALETTES,
  DESIGN_PLAN_DISCLAIMER,
  DesignAisle,
  DesignBomLine,
  DesignMood,
  DesignPaletteId,
  DesignExit,
  DesignExitInput,
  DesignInputError,
  DesignIssue,
  DesignObject,
  DesignPlan,
  DesignPlanRequest,
  DesignRect,
  DesignRevisionOperation,
  DesignRoomInput,
  DesignValidation,
} from "./design_types";
import type { EquipmentItem } from "./equipment_catalog";
import { rectInsidePolygon } from "./design_room_geometry";
import { LayoutSpace, type PackRect } from "./design_layout_packing";

export const DESIGN_PLAN_SCHEMA_VERSION = "EVENT-DESIGN-2026-V1" as const;
export const DESIGN_PLAN_GENERATED_BY = "deterministic-space-planner-v1";

const EVENT_LABELS: Record<CanonicalEventType, string> = {
  wedding: "Wedding",
  corporate_conference: "Corporate Conference",
  birthday: "Birthday / Private Party",
  concert_festival: "Concert / Festival",
  campus_event: "Campus Programme",
};

const SUPPORTED_EVENT_TYPES = "wedding, corporate_conference, birthday, concert_festival, campus_event";

const DEFAULT_CEILING_M = 3.5;
const CELL_GAP_M = 1.2;
const SIDE_AISLE_M = 1.2;
const CROSS_AISLE_M = 1.2;
const REAR_AISLE_M = 1.2;
const MIN_AISLE_WIDTH_M = 1.0;
/** IBC-2021 §1005.3 egress capacity factor (5.08 mm of clear width per person). */
const IBC_EGRESS_MM_PER_PERSON = 5.08;
const GRAND_WEDDING_MIN_GUESTS = 1000;
const LARGE_BANQUET_MIN_GUESTS = 600;
const TABLE_10_SEAT_MIN_GUESTS = 300;
const BAR_COUNTER_WIDTH_M = 2.5;
const BAR_FRONT_M_PER_100_GUESTS = 1.5;
const BUFFET_GUESTS_PER_COUNTER = 150;
const TOILET_GUESTS_PER_UNIT = 50;
const FOOD_STALL_GUESTS_PER_STALL = 500;

/**
 * IBC-2021 §1005.3 egress capacity: 5.08mm of clear width per person. The
 * deterministic validator uses the requested guest count as the occupant load
 * for this check (5,000 guests -> 25.4m total exit width); area-based occupant
 * load is evaluated separately by benchmark presets where declared.
 */
function requiredEgressWidthM(occupantLoad: number): number {
  return round((Math.max(0, occupantLoad) * IBC_EGRESS_MM_PER_PERSON) / 1000);
}

function requiredBarCount(guestCount: number): number {
  const frontageM = (guestCount * BAR_FRONT_M_PER_100_GUESTS) / 100;
  return Math.max(1, Math.ceil(frontageM / BAR_COUNTER_WIDTH_M - 1e-9));
}

function requiredBarFrontageM(guestCount: number): number {
  return round((guestCount * BAR_FRONT_M_PER_100_GUESTS) / 100);
}

function requiredBuffetCount(guestCount: number): number {
  return Math.max(1, Math.ceil(guestCount / BUFFET_GUESTS_PER_COUNTER));
}

function requiredToiletCount(guestCount: number): number {
  return Math.max(1, Math.ceil(guestCount / TOILET_GUESTS_PER_UNIT));
}

function requiredFoodStallCount(guestCount: number): number {
  return Math.max(1, Math.ceil(guestCount / FOOD_STALL_GUESTS_PER_STALL));
}

function requiredExitCountForGuests(guestCount: number): number {
  if (guestCount >= 3000) return 6; // large assembly crowds need distributed gates (open-ground planning rule)
  if (guestCount > 1000) return 4;
  if (guestCount > 500) return 3;
  if (guestCount >= 50) return 2;
  return 1;
}

export function normalizeEventType(raw: unknown): CanonicalEventType {
  if (typeof raw !== "string" || !raw.trim()) {
    throw new DesignInputError(`eventType is required. Supported: ${SUPPORTED_EVENT_TYPES}.`);
  }
  const v = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (["wedding", "shaadi", "marriage", "reception"].includes(v)) return "wedding";
  if (
    ["corporate_conference", "conference", "corporate", "corporate_event", "summit", "seminar"].includes(v)
  ) {
    return "corporate_conference";
  }
  if (["birthday", "birthday_party", "private_party", "party", "anniversary"].includes(v)) {
    return "birthday";
  }
  if (
    [
      "concert_festival",
      "concert",
      "festival",
      "live_music",
      "music_night",
      "music_festival",
      "gig",
      "concert_event",
    ].includes(v)
  ) {
    return "concert_festival";
  }
  if (
    [
      "campus_event",
      "campus",
      "campus_programme",
      "campus_program",
      "college_fest",
      "college",
      "university",
      "school",
      "convocation",
      "tech_fest",
      "cultural_fest",
    ].includes(v)
  ) {
    return "campus_event";
  }
  throw new DesignInputError(
    `Unsupported eventType "${raw}". Currently supported: ${SUPPORTED_EVENT_TYPES}.`
  );
}

export type NormalizedLayoutMode =
  | "banquet"
  | "theatre"
  | "cabaret"
  | "classroom"
  | "cocktail"
  | "exhibition"
  | "standing";

export function normalizeLayoutMode(
  raw: unknown,
  eventType: CanonicalEventType
): NormalizedLayoutMode {
  const fallback: NormalizedLayoutMode =
    eventType === "corporate_conference" || eventType === "campus_event"
      ? "theatre"
      : eventType === "concert_festival"
        ? "standing"
        : "banquet";
  if (raw === undefined || raw === null || raw === "") return fallback;
  if (typeof raw !== "string") throw new DesignInputError("layoutMode must be a string.");
  const v = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (["banquet", "rounds", "round_tables", "dinner", "gala"].includes(v)) return "banquet";
  if (["theatre", "theater", "auditorium", "rows"].includes(v)) return "theatre";
  if (["cabaret", "cabaret_rounds"].includes(v)) return "cabaret";
  if (["classroom", "class", "training", "training_tables"].includes(v)) return "classroom";
  if (["cocktail", "reception", "cocktail_standing"].includes(v)) return "cocktail";
  if (["exhibition", "expo", "booths"].includes(v)) return "exhibition";
  if (["standing", "standing_floor", "general_admission", "ga", "standing_area", "concert_standing"].includes(v)) {
    return "standing";
  }
  throw new DesignInputError(
    `Unsupported layoutMode "${raw}". Supported: banquet, theatre, cabaret, classroom, cocktail, exhibition, standing.`
  );
}

function positive(raw: unknown, label: string): number {
  const n = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() ? Number(raw) : NaN;
  if (!Number.isFinite(n) || n <= 0) throw new DesignInputError(`${label} must be a positive number.`);
  return Math.round(n * 1000) / 1000;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function rectForObject(o: DesignObject): DesignRect {
  return {
    x: round(o.x - o.width / 2),
    y: round(o.y - o.depth / 2),
    width: o.width,
    depth: o.depth,
  };
}

function rectsOverlap(a: DesignRect, b: DesignRect, epsilon = 0.001): boolean {
  return (
    a.x < b.x + b.width - epsilon &&
    a.x + a.width > b.x + epsilon &&
    a.y < b.y + b.depth - epsilon &&
    a.y + a.depth > b.y + epsilon
  );
}

function findEquipment(
  library: EquipmentItem[] | undefined,
  category: string
): EquipmentItem | undefined {
  if (!library || library.length === 0) return undefined;
  return library
    .filter(
      (e) =>
        e.verified === true &&
        e.active === true &&
        e.category.toLowerCase() === category.toLowerCase()
    )
    .sort((a, b) => a.name.localeCompare(b.name) || a.equipmentId.localeCompare(b.equipmentId))[0];
}

function makeExit(
  input: DesignExitInput,
  index: number,
  widthM: number,
  lengthM: number,
  source: "venue" | "assumed"
): DesignExit {
  const defaults: Array<DesignExit["wall"]> = ["south", "east", "west", "north"];
  const wall = input.wall ?? defaults[index % defaults.length];
  const defaultWidth = 2.0;
  const width = input.widthM !== undefined ? Number(input.widthM) : defaultWidth;
  const safeWidth = Number.isFinite(width) && width > 0 ? round(width) : defaultWidth;
  const wallLength = wall === "north" || wall === "south" ? widthM : lengthM;
  const defaultPos = wallLength / 2;
  const pos = input.positionM !== undefined ? Number(input.positionM) : defaultPos;
  const safePos = Number.isFinite(pos) ? clamp(round(pos), 0, wallLength) : defaultPos;
  const label = (input.label ?? `${wall[0].toUpperCase()}${wall.slice(1)} Exit`).trim().slice(0, 80);
  const clearanceDepth = 1.0;
  let clearanceZone: DesignRect;
  if (wall === "south") {
    clearanceZone = {
      x: round(clamp(safePos - safeWidth / 2, 0, Math.max(0, widthM - safeWidth))),
      y: round(Math.max(0, lengthM - clearanceDepth)),
      width: round(Math.min(safeWidth, widthM)),
      depth: round(Math.min(clearanceDepth, lengthM)),
    };
  } else if (wall === "north") {
    clearanceZone = {
      x: round(clamp(safePos - safeWidth / 2, 0, Math.max(0, widthM - safeWidth))),
      y: 0,
      width: round(Math.min(safeWidth, widthM)),
      depth: round(Math.min(clearanceDepth, lengthM)),
    };
  } else if (wall === "east") {
    clearanceZone = {
      x: round(Math.max(0, widthM - clearanceDepth)),
      y: round(clamp(safePos - safeWidth / 2, 0, Math.max(0, lengthM - safeWidth))),
      width: round(Math.min(clearanceDepth, widthM)),
      depth: round(Math.min(safeWidth, lengthM)),
    };
  } else {
    clearanceZone = {
      x: 0,
      y: round(clamp(safePos - safeWidth / 2, 0, Math.max(0, lengthM - safeWidth))),
      width: round(Math.min(clearanceDepth, widthM)),
      depth: round(Math.min(safeWidth, lengthM)),
    };
  }
  return {
    id: (input.id ?? `exit-${index + 1}`).toString().slice(0, 40),
    label,
    wall,
    positionM: safePos,
    widthM: safeWidth,
    clearanceZone,
    source,
  };
}

export function recalculateBom(objects: DesignObject[]): DesignBomLine[] {
  const map = new Map<string, DesignBomLine>();
  const addLine = (line: DesignBomLine) => {
    if (!Number.isFinite(line.quantity) || line.quantity <= 0) return;
    const key = `${line.itemType}|${line.label}|${line.equipmentId ?? ""}|${line.unitPricePaise ?? "none"}|${line.vendorId ?? ""}|${line.pricingStatus}|${line.unit}|${line.source}`;
    const existing = map.get(key);
    if (existing) {
      existing.quantity = round(existing.quantity + line.quantity);
      existing.lineTotalPaise =
        existing.unitPricePaise !== null
          ? Math.round(existing.quantity * existing.unitPricePaise)
          : null;
    } else {
      map.set(key, {
        ...line,
        quantity: round(line.quantity),
        lineTotalPaise:
          line.unitPricePaise !== null ? Math.round(line.quantity * line.unitPricePaise) : null,
      });
    }
  };

  for (const obj of objects) {
    const meta = obj.metadata ?? {};
    if (meta.billable === true) {
      const quantity = Number(meta.bomQuantity ?? meta.seats ?? 1);
      if (!Number.isFinite(quantity) || quantity <= 0) continue;
      const itemType = typeof meta.bomItemType === "string" ? meta.bomItemType : obj.type;
      const label = typeof meta.bomLabel === "string" ? meta.bomLabel : obj.label;
      const unit = typeof meta.bomUnit === "string" ? meta.bomUnit : "unit";
      const equipmentId = obj.equipmentId ?? (typeof meta.equipmentId === "string" ? meta.equipmentId : undefined);
      const unitPrice =
        typeof meta.unitPricePaise === "number" && Number.isFinite(meta.unitPricePaise)
          ? meta.unitPricePaise
          : null;
      const vendorId = typeof meta.vendorId === "string" ? meta.vendorId : null;
      const pricingStatus: DesignBomLine["pricingStatus"] =
        meta.pricingStatus === "catalog_priced" ||
        meta.pricingStatus === "missing_catalog_price" ||
        meta.pricingStatus === "solver_estimate_not_priced"
          ? meta.pricingStatus
          : unitPrice !== null
            ? "catalog_priced"
            : equipmentId
              ? "missing_catalog_price"
              : "solver_estimate_not_priced";
      addLine({
        itemType,
        label,
        quantity,
        unit,
        unitPricePaise: unitPrice,
        lineTotalPaise: unitPrice !== null ? Math.round(quantity * unitPrice) : null,
        pricingStatus,
        equipmentId,
        vendorId,
        source: equipmentId ? "catalog" : "solver",
      });
    }

    // Tables can carry their paired seating requirement (e.g. chairs per round table).
    const seatBom = meta.seatBom;
    if (seatBom && typeof seatBom === "object") {
      const qty = Number(seatBom.quantityPerObject ?? meta.seats ?? 0);
      const price =
        typeof seatBom.unitPricePaise === "number" && Number.isFinite(seatBom.unitPricePaise)
          ? seatBom.unitPricePaise
          : null;
      const equipmentId =
        typeof seatBom.equipmentId === "string" && seatBom.equipmentId ? seatBom.equipmentId : undefined;
      const pricingStatus: DesignBomLine["pricingStatus"] =
        seatBom.pricingStatus === "catalog_priced" ||
        seatBom.pricingStatus === "missing_catalog_price" ||
        seatBom.pricingStatus === "solver_estimate_not_priced"
          ? seatBom.pricingStatus
          : equipmentId
            ? price !== null
              ? "catalog_priced"
              : "missing_catalog_price"
            : "solver_estimate_not_priced";
      addLine({
        itemType: typeof seatBom.itemType === "string" ? seatBom.itemType : "chair",
        label: typeof seatBom.label === "string" ? seatBom.label : "Chair",
        quantity: qty,
        unit: typeof seatBom.unit === "string" ? seatBom.unit : "seat",
        unitPricePaise: price,
        lineTotalPaise: price !== null ? Math.round(qty * price) : null,
        pricingStatus,
        equipmentId,
        vendorId: typeof seatBom.vendorId === "string" ? seatBom.vendorId : null,
        source: equipmentId ? "catalog" : "solver",
      });
    }
  }
  return Array.from(map.values());
}

export function calculateSeatedCapacity(objects: DesignObject[]): number {
  let seats = 0;
  for (const obj of objects) {
    const s = obj.metadata?.seats;
    if (typeof s === "number" && Number.isFinite(s) && s > 0) seats += Math.floor(s);
  }
  return seats;
}

export function validateDesignPlan(
  planLike: Pick<
    DesignPlan,
    "eventType" | "layoutMode" | "guestCount" | "room" | "objects" | "exits" | "aisles"
  >
): DesignValidation {
  const issues: DesignIssue[] = [];
  const room: DesignRect = { x: 0, y: 0, width: planLike.room.widthM, depth: planLike.room.lengthM };

  // Basic geometry + bounds
  const validObjects: DesignObject[] = [];
  for (const obj of planLike.objects) {
    if (
      !Number.isFinite(obj.x) ||
      !Number.isFinite(obj.y) ||
      !Number.isFinite(obj.width) ||
      !Number.isFinite(obj.depth) ||
      obj.width <= 0 ||
      obj.depth <= 0
    ) {
      issues.push({
        code: "INVALID_OBJECT_GEOMETRY",
        severity: "error",
        message: `"${obj.label}" has invalid position or size.`,
        objectIds: [obj.id],
      });
      continue;
    }
    validObjects.push(obj);
    const r = rectForObject(obj);
    const out =
      r.x < -0.001 ||
      r.y < -0.001 ||
      r.x + r.width > room.width + 0.001 ||
      r.y + r.depth > room.depth + 0.001;
    if (out) {
      issues.push({
        code: "OUT_OF_BOUNDS",
        severity: "error",
        message: `"${obj.label}" extends outside the room boundary.`,
        objectIds: [obj.id],
      });
    }
    const customSpaces = planLike.room.shape === "custom" ? planLike.room.spaces : undefined;
    const isCustom = Boolean(customSpaces && customSpaces.length > 0);
    if (!out && isCustom) {
      const insideAny = customSpaces!.some((space) => rectInsidePolygon(r, space.points));
      if (!insideAny) {
        issues.push({
          code: "OUTSIDE_ROOM_OUTLINE",
          severity: "error",
          message: `"${obj.label}" extends outside the room/hall outline. Move it fully inside a space.`,
          objectIds: [obj.id],
        });
      }
    }
    const notch = planLike.room.shape === "l_shape" ? planLike.room.notch : undefined;
    if (!isCustom && notch && notch.widthM > 0 && notch.depthM > 0) {
      const notchRect: DesignRect = {
        x: room.width - notch.widthM,
        y: 0,
        width: notch.widthM,
        depth: notch.depthM,
      };
      if (rectsOverlap(r, notchRect)) {
        issues.push({
          code: "OBJECT_IN_NOTCH",
          severity: "error",
          message: `"${obj.label}" is inside the L-shaped room cut-out (notch). Move it into the usable floor area.`,
          objectIds: [obj.id],
        });
      }
    }
  }

  // Overhead structures (marquee/hangar roof spans) cover the floor without
  // blocking furniture, aisles or exits. Only solid objects participate.
  const blockingObjects = validObjects.filter((o) => o.metadata?.overhead !== true);

  // Object-object overlaps
  for (let i = 0; i < blockingObjects.length; i++) {
    const a = blockingObjects[i];
    const ra = rectForObject(a);
    for (let j = i + 1; j < blockingObjects.length; j++) {
      const b = blockingObjects[j];
      if (rectsOverlap(ra, rectForObject(b))) {
        issues.push({
          code: "OBJECT_OVERLAP",
          severity: "error",
          message: `"${a.label}" overlaps "${b.label}".`,
          objectIds: [a.id, b.id],
        });
      }
    }
  }

  // Aisles: minimum width + keep clear of solid objects
  for (const aisle of planLike.aisles) {
    if (!Number.isFinite(aisle.widthM) || aisle.widthM < MIN_AISLE_WIDTH_M - 0.001) {
      issues.push({
        code: "AISLE_TOO_NARROW",
        severity: "error",
        message: `"${aisle.label}" is narrower than the ${MIN_AISLE_WIDTH_M.toFixed(1)}m planning minimum.`,
      });
    }
    const ar: DesignRect = { x: aisle.x, y: aisle.y, width: aisle.width, depth: aisle.depth };
    for (const obj of blockingObjects) {
      if (rectsOverlap(ar, rectForObject(obj))) {
        issues.push({
          code: "AISLE_BLOCKED",
          severity: "error",
          message: `"${obj.label}" blocks "${aisle.label}".`,
          objectIds: [obj.id],
        });
      }
    }
  }

  // Exits: clear zone must stay free, door width and minimum exits screening
  for (const ex of planLike.exits) {
    if (ex.widthM < 0.8) {
      issues.push({
        code: "EXIT_TOO_NARROW",
        severity: "error",
        message: `"${ex.label}" is only ${ex.widthM.toFixed(2)}m wide; below the 0.8m absolute planning minimum.`,
      });
    } else if (ex.widthM < 1.5) {
      issues.push({
        code: "EXIT_WIDTH_WARNING",
        severity: "warning",
        message: `"${ex.label}" is ${ex.widthM.toFixed(2)}m wide; verify exit width against local fire norms.`,
      });
    }
    for (const obj of blockingObjects) {
      if (rectsOverlap(ex.clearanceZone, rectForObject(obj))) {
        issues.push({
          code: "EXIT_BLOCKED",
          severity: "error",
          message: `"${obj.label}" blocks the clearance zone of "${ex.label}".`,
          objectIds: [obj.id],
        });
      }
    }
  }
  const minExitCount = requiredExitCountForGuests(planLike.guestCount);
  if (planLike.exits.length < minExitCount) {
    issues.push({
      code: "INSUFFICIENT_EXITS",
      severity: "error",
      message: `Only ${planLike.exits.length} exit(s) recorded for ${planLike.guestCount} guests; at least ${minExitCount} independent exit(s) are required for this crowd size (IBC exit-count thresholds plus distributed-gate planning for 3,000+ guest events).`,
    });
  }
  if (planLike.exits.length === 0) {
    issues.push({
      code: "NO_EXITS",
      severity: "error",
      message: "No exits recorded. Add venue exits before relying on this layout.",
    });
  }
  const totalExitWidthM = round(
    planLike.exits.reduce((sum, ex) => sum + (Number.isFinite(ex.widthM) && ex.widthM > 0 ? ex.widthM : 0), 0)
  );
  const minEgressWidthM = requiredEgressWidthM(planLike.guestCount);
  if (planLike.exits.length > 0 && totalExitWidthM + 0.005 < minEgressWidthM) {
    issues.push({
      code: "INSUFFICIENT_EXIT_WIDTH",
      severity: "error",
      message: `Total exit clear width ${totalExitWidthM.toFixed(2)}m is below the IBC egress capacity for ${planLike.guestCount} guests (${minEgressWidthM.toFixed(2)}m at 5.08mm per person). Add or widen exit gates.`,
    });
  }

  // Capacity derived only from actually placed seating objects
  const seated = calculateSeatedCapacity(validObjects);
  if (seated < planLike.guestCount) {
    issues.push({
      code: "CAPACITY_SHORTFALL",
      severity: "error",
      message: `Placed layout accommodates ${seated} of ${planLike.guestCount} guests (seated / standing capacity; ${planLike.guestCount - seated} short). Reduce guests, enlarge the room or change layout mode.`,
    });
  }

  // ---- Crowd-scale service and layout quality rules -----------------------
  const eventType = planLike.eventType;
  const layoutMode = planLike.layoutMode;
  const guestCount = planLike.guestCount;
  const openSky = planLike.room.openSky === true;
  const isSocialEvent = ["wedding", "birthday", "concert_festival", "campus_event"].includes(eventType);
  const isExhibition = layoutMode === "exhibition";
  const objectText = (o: DesignObject) => `${o.type} ${o.label}`.toLowerCase();
  const isBarObject = (o: DesignObject) => o.type === "bar_counter" || (/\bbar\b/.test(objectText(o)) && !/\bbarrier\b/.test(objectText(o)));
  const isBuffetObject = (o: DesignObject) => o.type === "buffet_counter" || /\bbuffet\b|\blive counter\b|\bfood counter\b/.test(objectText(o));
  const isFoodStallObject = (o: DesignObject) => o.type === "food_stall" || /\bfood stall\b/.test(objectText(o));
  const isToiletObject = (o: DesignObject) => o.type === "toilet_unit" || /\btoilet\b|\brestroom\b|\bwc\b|\bsanitation\b/.test(objectText(o));

  const capacityMeetsGuests = seated >= guestCount;
  if (capacityMeetsGuests && isSocialEvent && !isExhibition && guestCount >= 300) {
    const bars = validObjects.filter(isBarObject);
    const barFrontageM = round(
      bars.reduce((sum, o) => sum + Math.max(Number(o.width) || 0, Number(o.depth) || 0), 0)
    );
    const neededFrontageM = requiredBarFrontageM(guestCount);
    if (barFrontageM + 0.01 < neededFrontageM) {
      issues.push({
        code: "INSUFFICIENT_BAR_PROVISION",
        severity: "error",
        message: `Only ${bars.length} bar counter(s) providing ${barFrontageM.toFixed(2)}m frontage for ${guestCount} guests; planning ratio requires at least ${neededFrontageM.toFixed(2)}m bar front (1.5m per 100 guests, about 1 bar per 167 guests at 2.5m each).`,
      });
    }

    if (eventType === "wedding" || eventType === "birthday") {
      const foodCounters = validObjects.filter((o) => isBuffetObject(o) || isFoodStallObject(o)).length;
      const neededBuffets = requiredBuffetCount(guestCount);
      if (foodCounters < neededBuffets) {
        issues.push({
          code: "INSUFFICIENT_BUFFET_PROVISION",
          severity: "error",
          message: `Only ${foodCounters} buffet/live food counter(s) for ${guestCount} guests; planning ratio requires at least ${neededBuffets} (1 double-sided counter per ~150 guests).`,
        });
      }
    }

    if ((eventType === "concert_festival" || eventType === "campus_event") && openSky && layoutMode === "standing") {
      const foodStalls = validObjects.filter(isFoodStallObject).length;
      const neededStalls = requiredFoodStallCount(guestCount);
      if (foodStalls < neededStalls) {
        issues.push({
          code: "INSUFFICIENT_FOOD_COUNTER_PROVISION",
          severity: "error",
          message: `Only ${foodStalls} food stall(s) for ${guestCount} standing guests; open-ground planning requires at least ${neededStalls} (1 stall per ~500 guests).`,
        });
      }
    }

    const toilets = validObjects.filter(isToiletObject).length;
    const neededToilets = requiredToiletCount(guestCount);
    if (toilets < neededToilets) {
      issues.push({
        code: "INSUFFICIENT_TOILET_PROVISION",
        severity: "error",
        message: `Only ${toilets} toilet unit(s) for ${guestCount} guests; planning ratio requires at least ${neededToilets} (1 unit per ~50 guests incl. accessible units).`,
      });
    }
  }

  if ((layoutMode === "banquet" || layoutMode === "cabaret") && guestCount >= 1000) {
    const interiorCross = planLike.aisles.filter(
      (a) =>
        a.type === "cross_aisle" &&
        a.id !== "aisle-cross" &&
        !/front/i.test(a.label || "")
    );
    const crossBands = new Set(
      interiorCross
        .filter((a) => Number.isFinite(a.x) && Number.isFinite(a.y) && Number.isFinite(a.depth))
        .map((a) => `${Math.round(a.y * 10) / 10}:${Math.round(a.depth * 10) / 10}`)
    );
    const neededCrossBands = guestCount >= 3000 ? 3 : 2;
    if (crossBands.size < neededCrossBands) {
      issues.push({
        code: "MISSING_CROSS_AISLES",
        severity: "error",
        message: `Large seated layout (${guestCount} guests) has only ${crossBands.size} interior cross-aisle band(s); at least ${neededCrossBands} are required so no uninterrupted table block forms.`,
      });
    }
    const narrowCross = interiorCross.filter((a) => Number(a.widthM) < 1.2 - 0.001);
    if (narrowCross.length > 0) {
      issues.push({
        code: "CROSS_AISLE_TOO_NARROW",
        severity: "error",
        message: `Interior cross aisle "${narrowCross[0].label}" is ${Number(narrowCross[0].widthM).toFixed(2)}m wide; keep interior cross aisles at least 1.2m (1.5m recommended).`,
      });
    }
    const serviceLanes = planLike.aisles.filter(
      (a) => a.type === "service_aisle" || /service.*lane|catering lane/i.test(a.label || "")
    );
    if (serviceLanes.length === 0) {
      issues.push({
        code: "MISSING_SERVICE_LANE",
        severity: "error",
        message: `Large seated layout (${guestCount} guests) has no interior service/catering lane; add a service lane behind/through seating.`,
      });
    }
  }

  if (eventType === "wedding" && guestCount >= 1000) {
    const minStageWidth = guestCount >= 3000 ? 18 : guestCount >= 2000 ? 16 : 14;
    const minStageDepth = guestCount >= 3000 ? 8 : guestCount >= 2000 ? 7 : 6;
    const stages = validObjects.filter((o) => o.type === "stage" || o.id === "stage");
    const mainStage = stages.slice().sort((a, b) => b.width * b.depth - a.width * a.depth)[0];
    if (!mainStage || mainStage.width < minStageWidth - 0.001 || mainStage.depth < minStageDepth - 0.001) {
      issues.push({
        code: "STAGE_TOO_SMALL_FOR_GUESTS",
        severity: "error",
        message: mainStage
          ? `Main stage is ${mainStage.width.toFixed(1)}m × ${mainStage.depth.toFixed(1)}m; a ${guestCount}-guest wedding needs at least ${minStageWidth}m × ${minStageDepth}m.`
          : `No stage found; a ${guestCount}-guest wedding needs a stage of at least ${minStageWidth}m × ${minStageDepth}m.`,
      });
    }
    const minDanceSide = guestCount >= 3000 ? 15 : 12;
    const danceFloors = validObjects.filter((o) => o.type === "dance_floor");
    const largestDance = danceFloors
      .slice()
      .sort((a, b) => b.width * b.depth - a.width * a.depth)[0];
    if (!largestDance || Math.min(largestDance.width, largestDance.depth) < minDanceSide - 0.001) {
      issues.push({
        code: "DANCE_FLOOR_TOO_SMALL_FOR_GUESTS",
        severity: "error",
        message: largestDance
          ? `Dance floor is ${largestDance.width.toFixed(1)}m × ${largestDance.depth.toFixed(1)}m; a ${guestCount}-guest wedding needs at least ${minDanceSide}m × ${minDanceSide}m.`
          : `No dance floor found; a ${guestCount}-guest wedding needs at least a ${minDanceSide}m × ${minDanceSide}m dance floor.`,
      });
    }
  }

  if ((layoutMode === "banquet" || layoutMode === "cabaret") && guestCount >= 1000) {
    const seatedTables = validObjects.filter(
      (o) => o.type === "round_table" || o.type === "cabaret_table"
    );
    if (seatedTables.length > 0) {
      const seatCounts = seatedTables.map((o) => Number(o.metadata?.seats) || 0);
      const avgSeats = seatCounts.reduce((a, b) => a + b, 0) / seatCounts.length;
      if (avgSeats < 10 - 0.01) {
        issues.push({
          code: "LARGE_BANQUET_TABLE_SIZE_LOW",
          severity: "error",
          message: `Large seated layout uses ${seatedTables.length} tables averaging ${avgSeats.toFixed(1)} seats; use 10-seat tables for ${guestCount} guests so the floor plan stays readable (~${Math.ceil(guestCount / 10)} tables).`,
        });
      }
    }
  }

  const errorCount = issues.filter((i) => i.severity === "error").length;
  const warningCount = issues.filter((i) => i.severity === "warning").length;
  return { passed: errorCount === 0, issues, errorCount, warningCount };
}

function buildExits(raw: DesignPlanRequest, widthM: number, lengthM: number): {
  exits: DesignExit[];
  assumptions: string[];
} {
  const supplied = [
    ...(Array.isArray(raw.room.exits) ? raw.room.exits : []),
    ...(Array.isArray(raw.venueExits) ? raw.venueExits : []),
  ];
  const assumptions: string[] = [];
  if (supplied.length === 0) {
    assumptions.push(
      "No venue exit positions were supplied. Two preliminary exits (south main entrance, east secondary) are assumed at 2.0m width and must be verified on site."
    );
    return {
      exits: [
        makeExit({ id: "exit-main", label: "Main Entrance (assumed, South)", wall: "south", widthM: 2.4 }, 0, widthM, lengthM, "assumed"),
        makeExit({ id: "exit-secondary", label: "Secondary Exit (assumed, East)", wall: "east", widthM: 2.0 }, 1, widthM, lengthM, "assumed"),
      ],
      assumptions,
    };
  }
  const assumptionsLocal: string[] = [];
  const exits = supplied.map((ex, idx) => {
    if (ex.wall === undefined) {
      assumptionsLocal.push(`Exit "${ex.label ?? idx + 1}" had no wall position; assigned to a wall automatically (must be verified).`);
    }
    const normalized: DesignExitInput = {
      ...ex,
      widthM: ex.widthM ?? (ex as any).clearWidthM,
    };
    return makeExit(normalized, idx, widthM, lengthM, ex.wall ? "venue" : "assumed");
  });
  return { exits, assumptions: assumptionsLocal };
}

/** Preliminary assumed exits on the bounding box (used for custom outlines). */
export function buildAssumedExits(
  widthM: number,
  lengthM: number
): { exits: DesignExit[]; assumptions: string[] } {
  return buildExits({ room: { lengthM, widthM }, venueExits: [] } as any, widthM, lengthM);
}

function makeAisle(
  id: string,
  label: string,
  type: DesignAisle["type"],
  rect: DesignRect
): DesignAisle {
  return {
    id,
    label,
    type,
    x: round(rect.x),
    y: round(rect.y),
    width: round(rect.width),
    depth: round(rect.depth),
    widthM: round(Math.min(rect.width, rect.depth)),
  };
}

interface StageSpec {
  width: number;
  depth: number;
  heightM: number;
}

interface PlannerInput {
  eventType: CanonicalEventType;
  layoutMode: NormalizedLayoutMode;
  guestCount: number;
  widthM: number;
  lengthM: number;
  roomArea: number;
  openSky: boolean;
  equipmentLibrary: EquipmentItem[];
  chairItem?: EquipmentItem;
  fohItem?: EquipmentItem;
  stage: StageSpec | null;
  exits: DesignExit[];
  hintText: string;
  hintHas: (re: RegExp) => boolean;
}

interface LayoutAttempt {
  objects: DesignObject[];
  aisles: DesignAisle[];
  assumptions: string[];
  warnings: string[];
  missingCore: string[];
}

interface ServiceSpec {
  key: string;
  type: string;
  label: string;
  count: number;
  width: number;
  depth: number;
  heightM: number;
  layer: DesignObject["layer"];
  bomItemType: string;
  bomLabel: string;
  bomUnit: string;
  priority: "core" | "optional";
  /** Optional placement band preference (entry desks/VIP near the arrival side). */
  preferredBand?: "entry";
  equipmentId?: string;
  billable?: boolean;
  labels?: string[];
  metadata?: Record<string, any>;
  metadataFactory?: (index: number, rect: PackRect) => Record<string, any>;
}

function placementStep(roomArea: number): number {
  return roomArea > 1200 ? 0.5 : 0.25;
}

function gridStep(roomArea: number): number {
  return roomArea > 800 ? 0.5 : 0.25;
}

function estimateOccupantLoadForLayout(
  guestCount: number,
  roomArea: number,
  layoutMode: NormalizedLayoutMode
): number {
  const factor =
    layoutMode === "cocktail" || layoutMode === "standing"
      ? 0.65
      : layoutMode === "exhibition"
        ? 2.79
        : 1.8;
  return Math.max(guestCount, Math.ceil(roomArea / factor));
}

function ibcExitCountFor(occupantLoad: number): number {
  if (occupantLoad > 1000) return 4;
  if (occupantLoad > 500) return 3;
  if (occupantLoad >= 50) return 2;
  return 1;
}

function ensureRequiredExits(
  exits: DesignExit[],
  assumptions: string[],
  suppliedExitCount: number,
  requiredCount: number,
  occupantLoad: number,
  layoutMode: NormalizedLayoutMode,
  widthM: number,
  lengthM: number,
  avoidRect: PackRect | null,
  requiredWidthM: number
): DesignExit[] {
  // If the user supplied fewer than the basic two exits, keep that visible so
  // validation can flag INSUFFICIENT_EXITS instead of silently hiding the gap.
  if (suppliedExitCount === 1) return exits;
  const currentWidth = () =>
    round(exitsWidthSum(exitsList));
  let exitsList = [...exits];
  const hasCount = () => exitsList.length >= requiredCount;
  const hasWidth = () => currentWidth() + 0.005 >= requiredWidthM;
  if (hasCount() && hasWidth()) return exitsList;
  const wallOrder: DesignExit["wall"][] = ["west", "east", "south", "north"];
  const wallCounts = new Map<DesignExit["wall"], number>();
  for (const wall of wallOrder) wallCounts.set(wall, exitsList.filter((e) => e.wall === wall).length);
  const exitWidth = occupantLoad >= 1000 || requiredWidthM >= 12 ? 4.0 : 2.0;
  const wallLengthFor = (wall: DesignExit["wall"]) =>
    wall === "north" || wall === "south" ? widthM : lengthM;
  let added = 0;
  let attempts = 0;
  while ((!hasCount() || !hasWidth()) && attempts < 40) {
    attempts++;
    const ordered = [...wallOrder].sort(
      (a, b) => (wallCounts.get(a) || 0) - (wallCounts.get(b) || 0) || wallOrder.indexOf(a) - wallOrder.indexOf(b)
    );
    let chosen: DesignExit | null = null;
    let chosenWall: DesignExit["wall"] | null = null;
    for (const wall of ordered) {
      const wallLength = wallLengthFor(wall);
      if (wallLength < exitWidth + 0.2) continue;
      const rawPositions = [
        wallLength / 2,
        wallLength * 0.15,
        wallLength * 0.85,
        wallLength * 0.25,
        wallLength * 0.75,
        wallLength * 0.35,
        wallLength * 0.65,
        wallLength * 0.08 + exitWidth / 2,
        wallLength * 0.92 - exitWidth / 2,
        wallLength * 0.2,
        wallLength * 0.8,
        wallLength * 0.4,
        wallLength * 0.6,
        wallLength * 0.1,
        wallLength * 0.9,
        wallLength * 0.3,
        wallLength * 0.7,
      ];
      for (const rawPos of rawPositions) {
        const pos = clamp(round(rawPos), exitWidth / 2, Math.max(exitWidth / 2, wallLength - exitWidth / 2));
        const candidate = makeExit(
          {
            id: `exit-assumed-${exitsList.length + 1}`,
            label: `${wall[0].toUpperCase()}${wall.slice(1)} emergency gate (assumed, ${exitWidth.toFixed(1)}m)`,
            wall,
            positionM: pos,
            widthM: exitWidth,
          },
          exitsList.length,
          widthM,
          lengthM,
          "assumed"
        );
        if (avoidRect && rectsOverlap(candidate.clearanceZone, avoidRect)) continue;
        if (exitsList.some((e) => rectsOverlap(e.clearanceZone, candidate.clearanceZone))) continue;
        chosen = candidate;
        chosenWall = wall;
        break;
      }
      if (chosen) break;
    }
    if (!chosen || !chosenWall) break;
    exitsList.push(chosen);
    wallCounts.set(chosenWall, (wallCounts.get(chosenWall) || 0) + 1);
    added++;
  }
  if (added > 0) {
    assumptions.push(
      `Estimated occupant load (${occupantLoad}, ${layoutMode} layout) and ${requiredWidthM.toFixed(1)}m IBC egress-width target (5.08mm per guest) need at least ${requiredCount} independent exits; ${added} preliminary assumed exit(s)/gate(s) at ${exitWidth.toFixed(1)}m width were added. Verify real doors, positions and clear widths on site.`
    );
  }
  exits = exitsList;
  return exitsList;
}

function exitsWidthSum(exits: DesignExit[]): number {
  return exits.reduce((sum, ex) => sum + (Number.isFinite(ex.widthM) && ex.widthM > 0 ? ex.widthM : 0), 0);
}

function resolveStageSpec(input: {
  eventType: CanonicalEventType;
  layoutMode: NormalizedLayoutMode;
  guestCount: number;
  widthM: number;
  lengthM: number;
  roomArea: number;
  stageRequired: boolean;
  hintHas: (re: RegExp) => boolean;
}): StageSpec | null {
  const { eventType, layoutMode, guestCount, widthM, lengthM, roomArea } = input;
  const wantsStage = input.hintHas(/\bstage\b|\bpodium\b|\bmandap\b/);
  const omitStage =
    layoutMode === "exhibition" && eventType === "campus_event" && !wantsStage;
  if (!input.stageRequired || omitStage) return null;
  let width = 6.0;
  let depth = 3.0;
  let heightM = 0.6;
  if (eventType === "wedding") {
    if (guestCount < 150) {
      width = 4.8;
      depth = 2.4;
      heightM = 0.4;
    } else if (guestCount < 240) {
      width = 7.4;
      depth = 3.7;
      heightM = 0.6;
    } else if (guestCount < 300) {
      width = 8.2;
      depth = 4.6;
      heightM = 0.6;
    } else if (guestCount < 500) {
      width = 9.8;
      depth = 4.9;
      heightM = 0.6;
    } else if (guestCount < 1000) {
      width = 12.0;
      depth = 5.5;
      heightM = 0.8;
    } else if (guestCount < 2000) {
      width = 15.0;
      depth = 6.5;
      heightM = 0.9;
    } else if (guestCount < 3000) {
      width = 18.0;
      depth = 7.5;
      heightM = 1.0;
    } else {
      width = 22.0;
      depth = 9.0;
      heightM = 1.0;
    }
  } else if (eventType === "corporate_conference") {
    if (layoutMode === "classroom") {
      width = 4.8;
      depth = 2.4;
      heightM = 0.4;
    } else if (layoutMode === "exhibition") {
      width = 6.0;
      depth = 3.4;
      heightM = 0.6;
    } else if (layoutMode === "theatre") {
      width = 7.4;
      depth = 3.7;
      heightM = 0.6;
    } else {
      width = 6.0;
      depth = 3.0;
      heightM = 0.6;
    }
  } else if (eventType === "birthday") {
    width = 3.0;
    depth = 2.4;
    heightM = 0.6;
  } else if (eventType === "concert_festival") {
    if (layoutMode === "standing") {
      if (guestCount >= 3000 || roomArea >= 3000) {
        width = 15.0;
        depth = 12.0;
        heightM = 2.0;
      } else {
        width = 12.0;
        depth = 8.0;
        heightM = 1.8;
      }
    } else {
      width = 8.0;
      depth = 4.5;
      heightM = 0.8;
    }
  } else if (eventType === "campus_event") {
    if (layoutMode === "standing") {
      width = 12.0;
      depth = 10.0;
      heightM = 1.6;
    } else {
      width = 7.4;
      depth = 3.7;
      heightM = 0.6;
    }
  }
  const maxWidth = Math.max(0.5, widthM - 2 * (widthM >= 6 ? SIDE_AISLE_M : 0.3));
  const maxDepth = Math.max(0.5, lengthM * 0.45);
  width = Math.min(width, maxWidth);
  depth = Math.min(depth, maxDepth);
  return { width: round(width), depth: round(depth), heightM: round(heightM) };
}

function makeStageObject(widthM: number, stage: StageSpec): DesignObject {
  return {
    id: "stage",
    type: "stage",
    label: "Main Stage",
    layer: "stage",
    shape: "rect",
    x: round(widthM / 2),
    y: round(stage.depth / 2),
    width: round(stage.width),
    depth: round(stage.depth),
    heightM: stage.heightM,
    source: "solver",
    metadata: {
      billable: true,
      bomItemType: "stage_deck",
      bomLabel: "Stage deck (preliminary)",
      bomQuantity: 1,
      bomUnit: "deck",
      pricingStatus: "solver_estimate_not_priced",
      standardRiserHeightM: stage.heightM,
    },
  };
}

function makeServiceObject(
  spec: ServiceSpec,
  rect: PackRect,
  id: string,
  label: string,
  index: number
): DesignObject {
  const base =
    spec.metadataFactory != null
      ? spec.metadataFactory(index, rect)
      : spec.metadata
        ? { ...spec.metadata }
        : {};
  const metadata: Record<string, any> = { ...base };
  if (spec.billable === false) {
    metadata.billable = false;
  } else {
    metadata.billable = true;
    metadata.bomItemType = spec.bomItemType;
    metadata.bomLabel = spec.bomLabel || label;
    metadata.bomQuantity = 1;
    metadata.bomUnit = spec.bomUnit || "unit";
    if (!metadata.pricingStatus) {
      metadata.pricingStatus = spec.equipmentId
        ? metadata.unitPricePaise !== null && metadata.unitPricePaise !== undefined
          ? "catalog_priced"
          : "missing_catalog_price"
        : "solver_estimate_not_priced";
    }
  }
  return {
    id,
    type: spec.type,
    label,
    layer: spec.layer,
    shape: "rect",
    x: round(rect.x + rect.width / 2),
    y: round(rect.y + rect.depth / 2),
    width: round(rect.width),
    depth: round(rect.depth),
    heightM: spec.heightM,
    ...(spec.equipmentId ? { equipmentId: spec.equipmentId } : {}),
    source: spec.equipmentId ? "catalog" : "solver",
    metadata,
  };
}

function placeServiceSpecs(
  specs: ServiceSpec[],
  space: LayoutSpace,
  bands: PackRect[],
  objects: DesignObject[],
  missingCore: string[],
  fallbackAny: boolean,
  step: number
): void {
  const instances: Array<{
    spec: ServiceSpec;
    index: number;
    id: string;
    label: string;
    area: number;
    order: number;
  }> = [];
  let order = 0;
  for (const spec of specs) {
    for (let i = 0; i < spec.count; i++) {
      const label =
        spec.labels && spec.labels[i] !== undefined
          ? spec.labels[i]
          : spec.count > 1
            ? `${spec.label} ${i + 1}`
            : spec.label;
      const id = spec.count > 1 ? `${spec.key}-${i + 1}` : spec.key;
      instances.push({
        spec,
        index: i,
        id,
        label,
        area: spec.width * spec.depth,
        order: order++,
      });
    }
  }
  instances.sort((a, b) => b.area - a.area || a.order - b.order);
  for (const item of instances) {
    const spec = item.spec;
    const w = round(spec.width);
    const d = round(spec.depth);
    let rect: PackRect | null = null;
    for (const band of bands) {
      rect = space.findFree(w, d, { bounds: band, step });
      if (rect) break;
    }
    if (!rect && fallbackAny && spec.priority === "core") {
      rect = space.findFree(w, d, { step });
    }
    if (!rect) {
      if (spec.priority === "core") missingCore.push(spec.key);
      continue;
    }
    space.block(rect);
    objects.push(makeServiceObject(spec, rect, item.id, item.label, item.index));
  }
}

function addStageAndStandardAisles(
  space: LayoutSpace,
  objects: DesignObject[],
  aisles: DesignAisle[],
  input: PlannerInput,
  aisleW: number
): { stageRect: PackRect | null; sideStart: number; rearTop: number } {
  space.blockMany(input.exits.map((e) => e.clearanceZone));
  let stageRect: PackRect | null = null;
  if (input.stage) {
    stageRect = {
      x: round((input.widthM - input.stage.width) / 2),
      y: 0,
      width: round(input.stage.width),
      depth: round(input.stage.depth),
    };
    objects.push(makeStageObject(input.widthM, input.stage));
    space.block(stageRect);
  }
  if (input.stage) {
    const crossDepth = Math.min(aisleW, Math.max(0, input.lengthM - input.stage.depth));
    if (crossDepth > 0.05) {
      const crossRect = {
        x: 0,
        y: round(input.stage.depth),
        width: input.widthM,
        depth: round(crossDepth),
      };
      aisles.push(makeAisle("aisle-cross", "Front cross aisle", "cross_aisle", crossRect));
      space.block(crossRect);
    }
  }
  const rearDepth = Math.min(aisleW, input.lengthM);
  const rearTop = round(Math.max(0, input.lengthM - rearDepth));
  const noStageFront = round(Math.min(3.0, Math.max(1, input.lengthM * 0.25)));
  const sideStart = round(
    input.stage
      ? input.stage.depth + Math.min(aisleW, Math.max(0, input.lengthM - input.stage.depth))
      : noStageFront
  );
  if (input.widthM > 2 * aisleW + 1 && rearTop - sideStart > 0.5) {
    const sideDepth = round(rearTop - sideStart);
    const leftRect = { x: 0, y: sideStart, width: round(aisleW), depth: sideDepth };
    const rightRect = { x: round(input.widthM - aisleW), y: sideStart, width: round(aisleW), depth: sideDepth };
    aisles.push(makeAisle("aisle-left", "Left side aisle", "side_aisle", leftRect));
    aisles.push(makeAisle("aisle-right", "Right side aisle", "side_aisle", rightRect));
    space.block(leftRect);
    space.block(rightRect);
  }
  if (rearDepth > 0.05) {
    const rearRect = { x: 0, y: rearTop, width: input.widthM, depth: round(rearDepth) };
    aisles.push(makeAisle("aisle-rear", "Rear circulation aisle", "perimeter_aisle", rearRect));
    space.block(rearRect);
  }
  return { stageRect, sideStart, rearTop };
}

function buildFohSpec(input: PlannerInput): ServiceSpec | null {
  const { stage, lengthM, widthM, layoutMode, eventType, guestCount, roomArea, fohItem } = input;
  if (!stage) return null;
  const includeFoh =
    lengthM >= 12 &&
    widthM >= 8 &&
    (layoutMode !== "theatre" || (lengthM >= 14 && widthM >= 9));
  if (!includeFoh) return null;
  if (layoutMode === "standing") {
    if (eventType === "concert_festival" && (guestCount >= 800 || roomArea >= 3000)) {
      if (guestCount >= 3000 || roomArea >= 3000) {
        return {
          key: "foh-desk",
          type: "foh_desk",
          label: "FOH compound (15×10m)",
          count: 1,
          width: 15,
          depth: 10,
          heightM: 2.4,
          layer: "foh",
          bomItemType: "foh_desk",
          bomLabel: "FOH compound (15m x 10m, preliminary)",
          bomUnit: "unit",
          priority: "core",
        };
      }
      return {
        key: "foh-desk",
        type: "foh_desk",
        label: "FOH compound (10×6m)",
        count: 1,
        width: 10,
        depth: 6,
        heightM: 2.2,
        layer: "foh",
        bomItemType: "foh_desk",
        bomLabel: "FOH compound (10m x 6m, preliminary)",
        bomUnit: "unit",
        priority: "core",
      };
    }
    if (eventType === "campus_event" && guestCount >= 800) {
      return {
        key: "foh-desk",
        type: "foh_desk",
        label: "FOH compound (8×6m)",
        count: 1,
        width: 8,
        depth: 6,
        heightM: 2.0,
        layer: "foh",
        bomItemType: "foh_desk",
        bomLabel: "FOH compound (8m x 6m, preliminary)",
        bomUnit: "unit",
        priority: "core",
      };
    }
  }
  if (fohItem) {
    const priced = fohItem.unitPricePaise !== null && fohItem.unitPricePaise !== undefined;
    return {
      key: "foh-desk",
      type: "foh_desk",
      label: fohItem.name,
      count: 1,
      width: clamp(fohItem.footprintWidthM, 1.0, Math.max(1.0, widthM - 2 * SIDE_AISLE_M)),
      depth: clamp(fohItem.footprintDepthM, 0.8, 2.5),
      heightM: fohItem.heightM ?? 1.0,
      layer: "foh",
      bomItemType: "foh_desk",
      bomLabel: fohItem.name,
      bomUnit: "unit",
      priority: "core",
      equipmentId: fohItem.equipmentId,
      metadata: {
        unitPricePaise: fohItem.unitPricePaise ?? null,
        vendorId: fohItem.vendorId ?? null,
        pricingStatus: priced ? "catalog_priced" : "missing_catalog_price",
      },
    };
  }
  return {
    key: "foh-desk",
    type: "foh_desk",
    label: "FOH Control Desk",
    count: 1,
    width: Math.min(3.0, Math.max(1.0, widthM * 0.4)),
    depth: 1.5,
    heightM: 1.0,
    layer: "foh",
    bomItemType: "foh_desk",
    bomLabel: "FOH Control Desk (preliminary)",
    bomUnit: "unit",
    priority: "core",
  };
}

function buildGuestServiceSpecs(input: PlannerInput): ServiceSpec[] {
  const {
    eventType,
    layoutMode,
    guestCount,
    widthM,
    lengthM,
    roomArea,
    openSky,
    hintHas,
  } = input;
  const specs: ServiceSpec[] = [];
  const isCatered = eventType === "wedding" || eventType === "birthday";
  const isCorporate = eventType === "corporate_conference";
  const isGrandWedding = eventType === "wedding" && guestCount >= GRAND_WEDDING_MIN_GUESTS;
  const foh = buildFohSpec(input);
  if (foh) specs.push(foh);

  // LED wall / projection screen
  let ledWidth = 0;
  let ledLabel = "";
  if (isCorporate && layoutMode === "classroom") {
    ledWidth = 4.8;
    ledLabel = "Projection screen";
  } else if (isCorporate && layoutMode === "theatre") {
    ledWidth = 6.0;
    ledLabel = "LED wall / screen";
  } else if ((eventType === "concert_festival" || eventType === "campus_event") && layoutMode === "standing") {
    if (eventType === "concert_festival" && (guestCount >= 3000 || roomArea >= 3000)) {
      ledWidth = 6.5;
      ledLabel = "LED side screens";
    } else {
      ledWidth = 8.0;
      ledLabel = "LED wall";
    }
  } else if (isGrandWedding) {
    const stageW = input.stage?.width ?? 12;
    ledWidth = clamp(round(stageW * 0.6), 8, guestCount >= 3000 ? 16 : 12);
    ledLabel = "LED wall / video screen";
  } else if (hintHas(/led wall|led screen|projection|video wall/)) {
    ledWidth = 6.0;
    ledLabel = "LED wall / screen";
  }
  if (ledWidth > 0) {
    specs.push({
      key: "led-wall",
      type: "led_wall",
      label: ledLabel,
      count: 1,
      width: ledWidth,
      depth: 0.4,
      heightM: layoutMode === "standing" || isGrandWedding ? 4.0 : 2.2,
      layer: "stage",
      bomItemType: "led_wall",
      bomLabel: `${ledLabel} (preliminary)`,
      bomUnit: "unit",
      priority: "core",
    });
  }

  // Registration / check-in
  const registrationLanes = guestCount >= 300 ? 4 : 3;
  const wantsRegistration =
    (isCorporate && layoutMode === "theatre") ||
    (eventType === "campus_event" && layoutMode !== "exhibition") ||
    isGrandWedding ||
    hintHas(/registration|check[- ]?in|help desk/);
  if (wantsRegistration) {
    const registrationCount = isGrandWedding && guestCount >= 3000 ? 2 : 1;
    specs.push({
      key: "registration",
      type: "registration_desk",
      label: isGrandWedding
        ? `Registration / welcome desk (${guestCount >= 3000 ? "multi-lane" : "welcome"})`
        : `Registration / check-in desks (${registrationLanes} lanes)`,
      count: registrationCount,
      width: isGrandWedding ? 8.0 : 7.0,
      depth: isGrandWedding ? 1.2 : 1.0,
      heightM: 1.1,
      layer: "equipment",
      bomItemType: "registration_desk",
      bomLabel: "Registration / check-in desks (preliminary)",
      bomUnit: "desk",
      priority: "core",
      ...(isGrandWedding ? { preferredBand: "entry" as const } : {}),
    });
  }

  // First aid
  if (
    layoutMode === "exhibition" ||
    eventType === "concert_festival" ||
    eventType === "campus_event" ||
    guestCount >= 800 ||
    hintHas(/first aid|medical/)
  ) {
    const firstAidCount = eventType === "wedding" && guestCount >= 3000 ? 2 : 1;
    specs.push({
      key: "first-aid",
      type: "first_aid",
      label: "First aid post",
      count: firstAidCount,
      width: 3.0,
      depth: 3.0,
      heightM: 2.5,
      layer: "equipment",
      bomItemType: "first_aid",
      bomLabel: "First aid post (3m x 3m, preliminary)",
      bomUnit: "unit",
      priority: "core",
    });
  }

  // Photo booth
  if (
    (isCatered && ["banquet", "cabaret", "cocktail"].includes(layoutMode)) ||
    hintHas(/photo booth|360 booth/)
  ) {
    specs.push({
      key: "photo-booth",
      type: "photo_booth",
      label: "Photo booth",
      count: 1,
      width: 2.4,
      depth: 2.4,
      heightM: 2.2,
      layer: "equipment",
      bomItemType: "photo_booth",
      bomLabel: "Photo booth (2.4m x 2.4m, preliminary)",
      bomUnit: "unit",
      priority: "optional",
    });
  }

  // Buffet + bar
  const barCount = requiredBarCount(guestCount);
  if (isCatered) {
    const buffetCount = requiredBuffetCount(guestCount);
    if (buffetCount > 0) {
      specs.push({
        key: "buffet",
        type: "buffet_counter",
        label: "Buffet island",
        count: buffetCount,
        width: 5.0,
        depth: 1.0,
        heightM: 0.95,
        layer: "catering",
        bomItemType: "buffet_counter",
        bomLabel: "Buffet island (double-sided, 5m, preliminary)",
        bomUnit: "counter",
        priority: "core",
      });
    }
    specs.push({
      key: "bar",
      type: "bar_counter",
      label: "Bar counter",
      count: barCount,
      width: BAR_COUNTER_WIDTH_M,
      depth: 0.8,
      heightM: 1.1,
      layer: "catering",
      bomItemType: "bar_counter",
      bomLabel: "Bar counter (2.5m, preliminary)",
      bomUnit: "counter",
      priority: "core",
    });
  } else if (
    layoutMode === "standing" ||
    hintHas(/\bbar\b/) ||
    layoutMode === "exhibition"
  ) {
    specs.push({
      key: "bar",
      type: "bar_counter",
      label: "Bar counter",
      count: barCount,
      width: BAR_COUNTER_WIDTH_M,
      depth: 0.8,
      heightM: 1.1,
      layer: "catering",
      bomItemType: "bar_counter",
      bomLabel: "Bar counter (2.5m, preliminary)",
      bomUnit: "counter",
      priority: layoutMode === "standing" ? "core" : "optional",
    });
  }

  // Toilets / sanitation (1 unit per ~50 guests incl. accessible units)
  let toiletCount = 0;
  let singleToiletLabel = "Toilet trailer (4 cubicles + accessible)";
  let singleToiletWidth = 2.4;
  let singleToiletDepth = 1.5;
  const isCrowdEvent = eventType === "concert_festival" || eventType === "campus_event";
  if (openSky && guestCount >= 150) {
    toiletCount = requiredToiletCount(guestCount);
    if (toiletCount === 1) {
      singleToiletLabel = "Portable toilet bank + accessible unit";
      singleToiletWidth = 3.0;
      singleToiletDepth = 2.0;
    }
  } else if (isCatered && guestCount >= 200) {
    toiletCount = requiredToiletCount(guestCount);
  } else if (isCrowdEvent && guestCount >= 300) {
    toiletCount = Math.max(4, requiredToiletCount(guestCount));
  } else if (hintHas(/toilet|restroom|washroom|sanitation/)) {
    toiletCount = 1;
  }
  if (toiletCount === 1) {
    specs.push({
      key: "toilets",
      type: "toilet_unit",
      label: singleToiletLabel,
      count: 1,
      width: singleToiletWidth,
      depth: singleToiletDepth,
      heightM: 2.4,
      layer: "equipment",
      bomItemType: "toilet_unit",
      bomLabel: `${singleToiletLabel} (preliminary)`,
      bomUnit: "unit",
      priority: "core",
    });
  } else if (toiletCount > 1) {
    const accessible = toiletCount >= 20 ? Math.max(2, Math.ceil(toiletCount * 0.05)) : 1;
    const standard = Math.max(1, toiletCount - accessible);
    specs.push({
      key: "toilet-unit",
      type: "toilet_unit",
      label: "Toilet unit",
      count: standard,
      width: 1.2,
      depth: 1.2,
      heightM: 2.3,
      layer: "equipment",
      bomItemType: "toilet_unit",
      bomLabel: "Standard toilet unit (preliminary)",
      bomUnit: "unit",
      priority: "core",
    });
    specs.push({
      key: "accessible-toilet",
      type: "toilet_unit",
      label: "Accessible toilet unit",
      count: accessible,
      width: 1.6,
      depth: 1.6,
      heightM: 2.3,
      layer: "equipment",
      bomItemType: "toilet_unit",
      bomLabel: "Accessible toilet unit (preliminary)",
      bomUnit: "unit",
      priority: "core",
    });
  }

  // Generator + power distribution
  const wantsGenerator =
    !(isCorporate && layoutMode === "exhibition") &&
    (layoutMode === "standing" ||
      (openSky && !isCorporate) ||
      (isCatered && guestCount >= 200 && layoutMode !== "theatre" && layoutMode !== "classroom") ||
      hintHas(/generator|genset|power backup/));
  if (wantsGenerator) {
    const generatorCount = guestCount >= 300 ? 2 : 1;
    specs.push({
      key: "generator",
      type: "generator",
      label: "Generator (100 kVA, fenced)",
      count: generatorCount,
      width: 1.5,
      depth: 1.2,
      heightM: 1.4,
      layer: "power",
      bomItemType: "generator",
      bomLabel: "Generator set (100 kVA, fenced, preliminary)",
      bomUnit: "unit",
      priority: "core",
    });
    specs.push({
      key: "power-distro",
      type: "power_distro",
      label: "Power distribution box",
      count: 1,
      width: 0.6,
      depth: 0.5,
      heightM: 0.7,
      layer: "power",
      bomItemType: "power_distro",
      bomLabel: "Power distribution box (preliminary)",
      bomUnit: "unit",
      priority: "optional",
    });
  }

  // Food stalls (open-ground festivals / campus fests / grand open-ground weddings)
  const openFestivalStalls =
    openSky && (eventType === "concert_festival" || eventType === "campus_event") && layoutMode === "standing";
  if (openFestivalStalls || (isGrandWedding && openSky)) {
    const foodStallCount = openFestivalStalls
      ? guestCount >= 3000
        ? 10
        : guestCount >= 1000
          ? 8
          : Math.max(1, Math.ceil(guestCount / 250))
      : Math.max(6, requiredFoodStallCount(guestCount));
    specs.push({
      key: "food-stall",
      type: "food_stall",
      label: "Food stall / live counter",
      count: foodStallCount,
      width: 3.0,
      depth: 3.0,
      heightM: 2.5,
      layer: "catering",
      bomItemType: "food_stall",
      bomLabel: "Food stall / live counter (3m x 3m, preliminary)",
      bomUnit: "unit",
      priority: "core",
    });
  }

  // Sponsor booths for campus standing events
  if (eventType === "campus_event" && layoutMode === "standing") {
    const sponsorCount = guestCount >= 1000 ? 10 : 5;
    specs.push({
      key: "sponsor-booth",
      type: "exhibition_booth",
      label: "Sponsor booth",
      count: sponsorCount,
      width: 3.0,
      depth: 3.0,
      heightM: 2.5,
      layer: "equipment",
      bomItemType: "exhibition_booth",
      bomLabel: "Sponsor booth (3m x 3m, preliminary)",
      bomUnit: "booth",
      priority: "core",
    });
  }

  // Green room / production office / bridal suite
  if (
    (eventType === "concert_festival" && layoutMode === "standing" && guestCount >= 1000) ||
    isGrandWedding
  ) {
    const greenRoomCount = isGrandWedding && guestCount >= 3000 ? 2 : 1;
    specs.push({
      key: "green-room",
      type: "green_room",
      label: isGrandWedding ? "VIP green room / bridal suite" : "Artist green room / production office",
      count: greenRoomCount,
      width: 6.0,
      depth: 4.0,
      heightM: isGrandWedding ? 2.8 : 2.5,
      layer: "equipment",
      bomItemType: "green_room",
      bomLabel: isGrandWedding
        ? "VIP green room / bridal suite (preliminary)"
        : "Artist green room / production office (preliminary)",
      bomUnit: "unit",
      priority: isGrandWedding ? "core" : "optional",
      ...(isGrandWedding ? { preferredBand: "entry" as const } : {}),
    });
  }

  // Grand wedding scale: mandap, stage runway, backdrop/decor, security, welcome rituals
  if (isGrandWedding) {
    const stageDepth = input.stage?.depth ?? 6;
    specs.push({
      key: "mandap",
      type: "mandap",
      label: "Mandap / ceremonial canopy",
      count: 1,
      width: guestCount >= 3000 ? 12.0 : 10.0,
      depth: round(Math.min(8, Math.max(4, stageDepth))),
      heightM: 3.2,
      layer: "decor",
      bomItemType: "mandap",
      bomLabel: "Grand mandap / ceremonial canopy (preliminary)",
      bomUnit: "unit",
      priority: "core",
    });
    specs.push({
      key: "stage-runway",
      type: "stage_runway",
      label: "Stage runway / access ramp",
      count: 1,
      width: 8.0,
      depth: 3.0,
      heightM: 0.6,
      layer: "stage",
      bomItemType: "stage_runway",
      bomLabel: "Stage runway / access ramp (preliminary)",
      bomUnit: "unit",
      priority: "core",
    });
    specs.push({
      key: "stage-backdrop",
      type: "stage_backdrop",
      label: "Stage backdrop & floral wall",
      count: 1,
      width: guestCount >= 3000 ? 12.0 : 10.0,
      depth: 0.6,
      heightM: 5.0,
      layer: "decor",
      bomItemType: "decor_piece",
      bomLabel: "Stage backdrop & floral wall (preliminary)",
      bomUnit: "unit",
      priority: "core",
    });
    specs.push({
      key: "floral-decor",
      type: "decor_piece",
      label: "Floral walkway & centerpiece decor",
      count: 1,
      width: 8.0,
      depth: 1.0,
      heightM: 1.2,
      layer: "decor",
      bomItemType: "decor_piece",
      bomLabel: "Floral walkway & centerpiece decor (preliminary)",
      bomUnit: "unit",
      priority: "core",
    });
    specs.push({
      key: "security",
      type: "security_post",
      label: "Security post / bag check",
      count: guestCount >= 3000 ? 4 : 2,
      width: 3.0,
      depth: 2.0,
      heightM: 2.4,
      layer: "equipment",
      bomItemType: "security_post",
      bomLabel: "Security post / bag check (preliminary)",
      bomUnit: "post",
      priority: "core",
      preferredBand: "entry",
    });
  }

  // Tents / shade structures
  if (openSky && eventType === "concert_festival" && layoutMode === "standing" && guestCount >= 1000) {
    specs.push({
      key: "production-tent",
      type: "tent",
      label: "Production / catering tent",
      count: 1,
      width: 6.0,
      depth: 4.0,
      heightM: 3.5,
      layer: "decor",
      bomItemType: "tent_marquee",
      bomLabel: "Production / catering tent (preliminary)",
      bomUnit: "unit",
      priority: "core",
    });
  }
  if (
    openSky &&
    isCatered &&
    layoutMode === "cocktail" &&
    (guestCount <= 200 || hintHas(/tent|pagoda|canopy|shade/))
  ) {
    specs.push({
      key: "pagoda",
      type: "tent",
      label: "Pagoda / shade canopy",
      count: 1,
      width: 2.0,
      depth: 2.0,
      heightM: 2.8,
      layer: "decor",
      bomItemType: "tent_marquee",
      bomLabel: "Pagoda / shade canopy (preliminary)",
      bomUnit: "unit",
      priority: "core",
    });
  }
  return specs;
}

function danceFloorSizeFor(input: PlannerInput): number | null {
  const wantsDance =
    (input.eventType === "wedding" || input.eventType === "birthday") &&
    ["banquet", "cabaret", "cocktail"].includes(input.layoutMode);
  if (!wantsDance && !input.hintHas(/dance floor|dancefloor/)) return null;
  const g = input.guestCount;
  let size: number;
  if (g <= 120) size = 4;
  else if (g <= 220) size = 6;
  else if (g <= 245) size = 7;
  else if (g <= 320) size = 8;
  else if (g <= 480) size = 9;
  else if (g <= 600) size = 10;
  else if (g <= 1500) size = 12;
  else if (g <= 3000) size = 15;
  else size = 18;
  const maxFit = Math.floor(Math.min(input.widthM - 2, input.lengthM - 2));
  if (maxFit >= 1) size = Math.min(size, maxFit);
  return size >= 1 ? size : null;
}

function placeDanceFloor(
  input: PlannerInput,
  space: LayoutSpace,
  objects: DesignObject[],
  size: number,
  aisleW: number,
  step: number
): boolean {
  const frontTop = input.stage ? input.stage.depth + Math.min(aisleW, Math.max(0, input.lengthM - input.stage.depth)) : 0;
  const preferred: PackRect = {
    x: round((input.widthM - size) / 2),
    y: round(frontTop),
    width: size,
    depth: size,
  };
  let rect: PackRect | null = null;
  if (space.isFree(preferred)) rect = preferred;
  if (!rect) rect = space.findFree(size, size, { step });
  if (!rect) return false;
  space.block(rect);
  objects.push({
    id: "dance-floor",
    type: "dance_floor",
    label: "Dance floor",
    layer: "seating",
    shape: "rect",
    x: round(rect.x + rect.width / 2),
    y: round(rect.y + rect.depth / 2),
    width: round(rect.width),
    depth: round(rect.depth),
    heightM: 0.08,
    source: "solver",
    metadata: {
      billable: true,
      bomItemType: "dance_floor",
      bomLabel: "Dance floor (preliminary)",
      bomQuantity: 1,
      bomUnit: "floor",
      pricingStatus: "solver_estimate_not_priced",
    },
  });
  return true;
}

function findCocktailStandingRect(space: LayoutSpace, needSeats: number): PackRect | null {
  if (needSeats <= 0) return null;
  const area = needSeats * 0.5;
  const widths = [2.0, 2.5, 3.0, 3.5, 4.0, 5.0, 6.0];
  const candidates: Array<{ w: number; d: number }> = [];
  for (const w of widths) {
    const d = Math.ceil((area / w) * 1000) / 1000;
    if (d <= 0) continue;
    const seats = Math.floor((round(w * d)) / 0.5);
    if (seats >= needSeats) {
      candidates.push({ w: round(w), d: round(d) });
      candidates.push({ w: round(d), d: round(w) });
    }
  }
  candidates.sort((a, b) => a.w * a.d - b.w * b.d || Math.max(a.w, a.d) - Math.max(b.w, b.d));
  for (const c of candidates) {
    const rect = space.findFree(c.w, c.d, { step: 0.25 });
    if (rect) return rect;
  }
  return null;
}

function freeIntervalsAlong(
  start: number,
  end: number,
  blocked: Array<[number, number]>,
  minLength: number
): Array<[number, number]> {
  const clipped = blocked
    .map(([a, b]) => [Math.max(start, a), Math.min(end, b)] as [number, number])
    .filter(([a, b]) => b - a > 0.001)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const gaps: Array<[number, number]> = [];
  let cursor = start;
  for (const [a, b] of clipped) {
    if (a > cursor + 0.001) gaps.push([cursor, Math.min(a, end)]);
    cursor = Math.max(cursor, b);
  }
  if (cursor < end - 0.001) gaps.push([cursor, end]);
  return gaps.filter(([a, b]) => b - a >= minLength - 1e-6);
}

function addHorizontalAisleSegments(
  space: LayoutSpace,
  aisles: DesignAisle[],
  params: {
    xStart: number;
    xEnd: number;
    yTop: number;
    depth: number;
    idPrefix: string;
    label: string;
    type: DesignAisle["type"];
    minLength?: number;
  }
): number {
  if (params.xEnd - params.xStart < (params.minLength ?? 1.0) || params.depth < 0.5) return 0;
  const blocked: Array<[number, number]> = [];
  for (const b of space.blockers) {
    if (b.y < params.yTop + params.depth - 0.001 && b.y + b.depth > params.yTop + 0.001) {
      blocked.push([b.x, b.x + b.width]);
    }
  }
  const gaps = freeIntervalsAlong(params.xStart, params.xEnd, blocked, params.minLength ?? 1.0);
  let added = 0;
  for (const [a, b] of gaps) {
    const rect: PackRect = {
      x: round(a),
      y: round(params.yTop),
      width: round(b - a),
      depth: round(params.depth),
    };
    if (!space.isFree(rect)) continue;
    added++;
    aisles.push(makeAisle(`${params.idPrefix}-${added}`, params.label, params.type, rect));
    space.block(rect);
  }
  return added;
}

function addVerticalAisleSegments(
  space: LayoutSpace,
  aisles: DesignAisle[],
  params: {
    xLeft: number;
    width: number;
    yStart: number;
    yEnd: number;
    idPrefix: string;
    label: string;
    type: DesignAisle["type"];
    minLength?: number;
  }
): number {
  if (params.yEnd - params.yStart < (params.minLength ?? 1.0) || params.width < 0.5) return 0;
  const blocked: Array<[number, number]> = [];
  for (const b of space.blockers) {
    if (b.x < params.xLeft + params.width - 0.001 && b.x + b.width > params.xLeft + 0.001) {
      blocked.push([b.y, b.y + b.depth]);
    }
  }
  const gaps = freeIntervalsAlong(params.yStart, params.yEnd, blocked, params.minLength ?? 1.0);
  let added = 0;
  for (const [a, b] of gaps) {
    const rect: PackRect = {
      x: round(params.xLeft),
      y: round(a),
      width: round(params.width),
      depth: round(b - a),
    };
    if (!space.isFree(rect)) continue;
    added++;
    aisles.push(makeAisle(`${params.idPrefix}-${added}`, params.label, params.type, rect));
    space.block(rect);
  }
  return added;
}

function buildTableLayoutAttempt(
  input: PlannerInput,
  aisleW: number,
  specs: ServiceSpec[]
): LayoutAttempt {
  const objects: DesignObject[] = [];
  const aisles: DesignAisle[] = [];
  const assumptions: string[] = [];
  const warnings: string[] = [];
  const missingCore: string[] = [];
  const space = new LayoutSpace(input.widthM, input.lengthM);
  const { sideStart, rearTop } = addStageAndStandardAisles(space, objects, aisles, input, aisleW);
  const step = placementStep(input.roomArea);

  const danceSize = danceFloorSizeFor(input);
  if (danceSize) {
    const ok = placeDanceFloor(input, space, objects, danceSize, aisleW, step);
    if (!ok) missingCore.push("dance_floor");
  }

  const layoutMode = input.layoutMode;
  const category =
    layoutMode === "cocktail"
      ? "cocktail_table"
      : layoutMode === "cabaret"
        ? "cabaret_table"
        : "round_table";
  const prefersTenSeat =
    (layoutMode === "banquet" || layoutMode === "cabaret") && input.guestCount >= TABLE_10_SEAT_MIN_GUESTS;
  const defaultDiameter =
    layoutMode === "banquet"
      ? prefersTenSeat
        ? 2.0
        : 1.8
      : layoutMode === "cabaret"
        ? prefersTenSeat
          ? 2.0
          : 1.5
        : 0.8;
  const tableItem = findEquipment(input.equipmentLibrary, category);
  const tableDiameter = tableItem ? clamp(tableItem.footprintWidthM, 0.6, 2.4) : defaultDiameter;
  const gapDefault = layoutMode === "banquet" ? 1.2 : layoutMode === "cabaret" ? 1.4 : 1.0;
  const labelBase = layoutMode === "banquet" ? "Round table" : layoutMode === "cabaret" ? "Cabaret table" : "Cocktail highboy";
  if (!tableItem) {
    if (layoutMode === "cocktail") {
      assumptions.push(
        `${labelBase}s assumed as ${defaultDiameter}m diameter with ${gapDefault}m spacing gap and 4 standing guests per table (no verified ${category} in equipment library).`
      );
    } else if (prefersTenSeat) {
      assumptions.push(
        `${labelBase}s assumed as ${defaultDiameter}m diameter (72-inch / 10-seat banquet scale) with ${gapDefault}m spacing gap and 10 seats per table (smaller tables only as fallback for tight rooms); layout uses 10-seat tables for ${input.guestCount} guests to avoid an unreadable table grid.`
      );
    } else {
      const seatText = layoutMode === "banquet" ? "8 seats per table (up to 10 for tight rooms)" : "6 seats per table";
      assumptions.push(
        `${labelBase}s assumed as ${defaultDiameter}m diameter with ${gapDefault}m spacing gap and ${seatText} (no verified ${category} in equipment library).`
      );
    }
  }

  const topBand: PackRect = input.stage
    ? { x: 0, y: 0, width: input.widthM, depth: round(input.stage.depth) }
    : { x: 0, y: 0, width: input.widthM, depth: round(Math.min(3.0, Math.max(1, input.lengthM * 0.25))) };
  const topSpecs = specs.filter((s) => s.preferredBand !== "entry");
  const entrySpecs = specs.filter((s) => s.preferredBand === "entry");
  placeServiceSpecs(topSpecs, space, [topBand], objects, missingCore, true, step);
  if (entrySpecs.length > 0) {
    const availableDepth = Math.max(0, rearTop - sideStart);
    const bandDepth = Math.min(4.0, availableDepth);
    if (bandDepth >= 1.5) {
      const entryBand: PackRect = {
        x: 0,
        y: round(rearTop - bandDepth),
        width: input.widthM,
        depth: round(bandDepth),
      };
      placeServiceSpecs(entrySpecs, space, [entryBand, topBand], objects, missingCore, true, step);
    } else {
      placeServiceSpecs(entrySpecs, space, [topBand], objects, missingCore, true, step);
    }
  }

  // Large seated layouts need interior circulation: main central aisle, cross
  // aisles at regular row intervals and a service/catering lane.
  const largeSeated = input.guestCount >= LARGE_BANQUET_MIN_GUESTS && (layoutMode === "banquet" || layoutMode === "cabaret");
  if (largeSeated && rearTop - sideStart > 8) {
    const innerLeft = round(aisleW);
    const innerRight = round(input.widthM - aisleW);
    const seatingTop = round(sideStart);
    const seatingBottom = round(rearTop);
    const centerW = 2.0;
    const centerX = round(input.widthM / 2 - centerW / 2);
    addVerticalAisleSegments(space, aisles, {
      xLeft: centerX,
      width: centerW,
      yStart: seatingTop,
      yEnd: seatingBottom,
      idPrefix: "aisle-center",
      label: "Main central guest aisle (2.0m)",
      type: "center_aisle",
      minLength: 1.5,
    });
    const serviceLaneW = Math.min(aisleW, 1.5);
    const serviceLaneX = round(innerRight - serviceLaneW);
    if (serviceLaneX > innerLeft + 4) {
      addVerticalAisleSegments(space, aisles, {
        xLeft: serviceLaneX,
        width: serviceLaneW,
        yStart: seatingTop,
        yEnd: seatingBottom,
        idPrefix: "aisle-service",
        label: "Service / catering lane",
        type: "service_aisle",
        minLength: 1.5,
      });
    }
    const cellPitch = tableDiameter + gapDefault;
    const desiredCrossBands = input.guestCount >= 3000 ? 3 : 2;
    const crossDepth = Math.max(aisleW, 1.2);
    const zoneDepth = seatingBottom - seatingTop;
    const sectionRows = Math.max(
      3,
      Math.min(
        6,
        Math.floor((zoneDepth - desiredCrossBands * crossDepth) / (cellPitch * (desiredCrossBands + 1)))
      )
    );
    let cursor = seatingTop;
    let band = 1;
    while (band <= 20) {
      const yTop = round(cursor + sectionRows * cellPitch);
      if (yTop + crossDepth > seatingBottom - 0.5) break;
      const added = addHorizontalAisleSegments(space, aisles, {
        xStart: innerLeft,
        xEnd: innerRight,
        yTop,
        depth: crossDepth,
        idPrefix: `aisle-interior-cross-${band}`,
        label: `Interior cross aisle ${band}`,
        type: "cross_aisle",
        minLength: 1.0,
      });
      cursor = yTop + crossDepth;
      band++;
      if (added === 0 && yTop + sectionRows * cellPitch > seatingBottom) break;
    }
  }

  let placedCells: PackRect[] = [];
  let seatsPerTable = 4;
  if (layoutMode === "cocktail") {
    seatsPerTable = 4;
    const required = Math.max(1, Math.ceil(input.guestCount / seatsPerTable));
    const gaps = [1.0, 0.9, 0.8, 0.7];
    let chosen: PackRect[] = [];
    for (const gap of gaps) {
      const cells = space.gridFreeCells(tableDiameter, tableDiameter, {
        gapX: gap,
        gapY: gap,
        step: gridStep(input.roomArea),
        clearance: 0.3,
      });
      if (cells.length > chosen.length) chosen = cells;
      if (cells.length >= required) {
        chosen = cells;
        break;
      }
    }
    placedCells = chosen.slice(0, Math.min(required, chosen.length));
  } else {
    const seatOptions =
      layoutMode === "banquet"
        ? prefersTenSeat
          ? [10, 8]
          : [8, 10]
        : layoutMode === "cabaret"
          ? prefersTenSeat
            ? [10, 6]
            : [6]
          : [6];
    const gaps = layoutMode === "banquet" ? [1.2, 1.1, 1.0, 0.9] : [1.4, 1.3, 1.2, 1.1];
    let chosenSeats = seatOptions[0];
    let chosenCells: PackRect[] = [];
    let chosenMeets = false;
    for (const seats of seatOptions) {
      const required = Math.max(1, Math.ceil(input.guestCount / seats));
      let bestForSeats: PackRect[] = [];
      let meets = false;
      for (const gap of gaps) {
        const cells = space.gridFreeCells(tableDiameter, tableDiameter, {
          gapX: gap,
          gapY: gap,
          step: gridStep(input.roomArea),
          clearance: 0.3,
        });
        if (cells.length > bestForSeats.length) bestForSeats = cells;
        if (cells.length >= required) {
          bestForSeats = cells;
          meets = true;
          break;
        }
      }
      const placeCount = Math.min(required, bestForSeats.length);
      const pick = bestForSeats.slice(0, placeCount);
      const capacity = placeCount * seats;
      if (!chosenCells.length) {
        chosenSeats = seats;
        chosenCells = pick;
        chosenMeets = meets && placeCount >= required;
      } else {
        const chosenCapacity = chosenCells.length * chosenSeats;
        if ((meets && !chosenMeets) || (meets === chosenMeets && capacity > chosenCapacity)) {
          chosenSeats = seats;
          chosenCells = pick;
          chosenMeets = meets && placeCount >= required;
        }
      }
      if (meets) break;
    }
    seatsPerTable = chosenSeats;
    placedCells = chosenCells;
  }

  const chairPriced = input.chairItem?.unitPricePaise !== null && input.chairItem?.unitPricePaise !== undefined;
  const seatBom =
    layoutMode === "cocktail"
      ? null
      : {
          itemType: "chair",
          label:
            input.chairItem?.name ??
            `${layoutMode === "cabaret" ? "Cabaret" : "Banquet"} chair (preliminary, linked to tables)`,
          quantityPerObject: seatsPerTable,
          unit: "seat",
          equipmentId: input.chairItem?.equipmentId,
          unitPricePaise: input.chairItem?.unitPricePaise ?? null,
          vendorId: input.chairItem?.vendorId ?? null,
          pricingStatus: input.chairItem
            ? chairPriced
              ? "catalog_priced"
              : "missing_catalog_price"
            : "solver_estimate_not_priced",
        };
  const tablePriced = tableItem?.unitPricePaise !== null && tableItem?.unitPricePaise !== undefined;
  placedCells.forEach((cell, idx) => {
    const seq = idx + 1;
    objects.push({
      id: `table-${String(seq).padStart(2, "0")}`,
      type: category,
      label: `${labelBase} ${seq} (${seatsPerTable} ${layoutMode === "cocktail" ? "standing" : "seats"})`,
      layer: "seating",
      shape: "circle",
      x: round(cell.x + tableDiameter / 2),
      y: round(cell.y + tableDiameter / 2),
      width: round(tableDiameter),
      depth: round(tableDiameter),
      heightM: tableItem?.heightM ?? (layoutMode === "cocktail" ? 1.05 : 0.75),
      ...(tableItem?.equipmentId ? { equipmentId: tableItem.equipmentId } : {}),
      source: tableItem ? "catalog" : "solver",
      metadata: {
        seats: seatsPerTable,
        billable: true,
        bomItemType: category,
        bomLabel: tableItem?.name ?? `${labelBase} (preliminary)`,
        bomQuantity: 1,
        bomUnit: "table",
        unitPricePaise: tableItem?.unitPricePaise ?? null,
        vendorId: tableItem?.vendorId ?? null,
        pricingStatus: tableItem
          ? tablePriced
            ? "catalog_priced"
            : "missing_catalog_price"
          : "solver_estimate_not_priced",
        ...(seatBom ? { seatBom } : {}),
      },
    });
    space.block(cell);
  });

  if (layoutMode === "cocktail") {
    let activeRects = placedCells.slice();
    const minTables = Math.min(input.guestCount >= 200 ? 12 : 4, activeRects.length);
    let standingAdded = false;
    while (activeRects.length * 4 < input.guestCount) {
      const need = input.guestCount - activeRects.length * 4;
      const rect = findCocktailStandingRect(space, need);
      if (rect) {
        space.block(rect);
        const seats = Math.max(need, Math.floor((rect.width * rect.depth) / 0.5));
        objects.push({
          id: "standing-area",
          type: "standing_area",
          label: "Cocktail standing & lounge area",
          layer: "circulation",
          shape: "rect",
          x: round(rect.x + rect.width / 2),
          y: round(rect.y + rect.depth / 2),
          width: round(rect.width),
          depth: round(rect.depth),
          heightM: 0.05,
          source: "solver",
          metadata: {
            seats,
            standingDensityM2PerVisitor: 0.5,
            billable: false,
          },
        });
        assumptions.push(
          `Cocktail layout mixes highboy tables with a standing/lounge area estimated at 0.5 m2 per standing guest (${seats} standing guests); verify occupancy against local fire norms.`
        );
        standingAdded = true;
        break;
      }
      if (activeRects.length <= minTables) break;
      const lastRect = activeRects.pop()!;
      space.unblock(lastRect);
      for (let i = objects.length - 1; i >= 0; i--) {
        if (objects[i].type === category) {
          objects.splice(i, 1);
          break;
        }
      }
    }
    if (!standingAdded && activeRects.length * 4 < input.guestCount) {
      assumptions.push(
        "Cocktail standing overflow could not be placed as a separate zone in this room; review capacity manually."
      );
    }
  }
  return { objects, aisles, assumptions, warnings, missingCore };
}

function buildTheatreLayoutAttempt(
  input: PlannerInput,
  aisleW: number,
  specs: ServiceSpec[]
): LayoutAttempt {
  const objects: DesignObject[] = [];
  const aisles: DesignAisle[] = [];
  const assumptions: string[] = [];
  const warnings: string[] = [];
  const missingCore: string[] = [];
  const space = new LayoutSpace(input.widthM, input.lengthM);
  const { sideStart, rearTop } = addStageAndStandardAisles(space, objects, aisles, input, aisleW);
  const step = placementStep(input.roomArea);
  const topBand: PackRect = input.stage
    ? { x: 0, y: 0, width: input.widthM, depth: round(input.stage.depth) }
    : { x: 0, y: 0, width: input.widthM, depth: round(Math.min(3.0, Math.max(1, input.lengthM * 0.25))) };
  placeServiceSpecs(specs, space, [topBand], objects, missingCore, false, step);

  const zoneX = round(aisleW);
  const zoneW = round(input.widthM - 2 * aisleW);
  const zoneY = round(sideStart);
  const zoneD = round(Math.max(0, rearTop - sideStart));
  if (zoneW > 1 && zoneD > 0.5) {
    const chairPitch = input.chairItem ? clamp(input.chairItem.footprintWidthM + 0.05, 0.5, 0.75) : 0.55;
    const chairDepth = input.chairItem ? clamp(input.chairItem.footprintDepthM, 0.4, 0.7) : 0.5;
    const rowPitch = chairDepth + 0.4;
    if (!input.chairItem) {
      assumptions.push("Theatre chairs assumed as 0.55m seat pitch and 0.9m row pitch (no verified chair in equipment library).");
    }
    const useCenterAisle = zoneW >= 12;
    const centreWidth = useCenterAisle ? aisleW : 0;
    const blockWidth = useCenterAisle ? (zoneW - centreWidth) / 2 : zoneW;
    const seatsPerBlock = Math.floor(blockWidth / chairPitch);
    if (seatsPerBlock > 0) {
      const seatsPerRow = seatsPerBlock * (useCenterAisle ? 2 : 1);
      const maxRows = Math.max(0, Math.floor((zoneD - chairDepth) / rowPitch) + 1);
      const rowsNeeded = Math.min(maxRows, Math.max(0, Math.ceil(input.guestCount / seatsPerRow)));
      const seatsWidth = seatsPerBlock * chairPitch;
      const usedWidth = seatsPerRow * chairPitch + centreWidth;
      const startX = zoneX + Math.max(0, (zoneW - usedWidth) / 2);
      const chairPriced = input.chairItem?.unitPricePaise !== null && input.chairItem?.unitPricePaise !== undefined;
      let seq = 0;
      for (let r = 0; r < rowsNeeded; r++) {
        const y = round(zoneY + chairDepth / 2 + r * rowPitch);
        const rowLetter = rowLabel(r);
        const blocks = useCenterAisle
          ? [
              { side: "left" as const, x: round(startX + seatsWidth / 2) },
              {
                side: "right" as const,
                x: round(startX + seatsWidth + centreWidth + seatsWidth / 2),
              },
            ]
          : [{ side: undefined, x: round(startX + seatsWidth / 2) }];
        for (const block of blocks) {
          seq++;
          objects.push({
            id: `row-${String(seq).padStart(3, "0")}`,
            type: "chair_row",
            label: `Row ${rowLetter}${block.side ? ` ${block.side === "left" ? "L" : "R"}` : ""} (${seatsPerBlock} seats)`,
            layer: "seating",
            shape: "rect",
            x: block.x,
            y,
            width: round(seatsWidth),
            depth: round(chairDepth),
            heightM: input.chairItem?.heightM ?? 0.9,
            ...(input.chairItem?.equipmentId ? { equipmentId: input.chairItem.equipmentId } : {}),
            source: input.chairItem ? "catalog" : "solver",
            metadata: {
              seats: seatsPerBlock,
              rowLabel: rowLetter,
              billable: true,
              bomItemType: "chair",
              bomLabel: input.chairItem?.name ?? "Chair (preliminary)",
              bomQuantity: seatsPerBlock,
              bomUnit: "seat",
              unitPricePaise: input.chairItem?.unitPricePaise ?? null,
              vendorId: input.chairItem?.vendorId ?? null,
              pricingStatus: input.chairItem
                ? chairPriced
                  ? "catalog_priced"
                  : "missing_catalog_price"
                : "solver_estimate_not_priced",
            },
          });
        }
      }
      if (useCenterAisle) {
        const centreRect = {
          x: round(startX + seatsWidth),
          y: round(zoneY),
          width: round(centreWidth),
          depth: round(zoneD),
        };
        aisles.push(makeAisle("aisle-centre", "Centre aisle", "center_aisle", centreRect));
      }
    }
  }
  return { objects, aisles, assumptions, warnings, missingCore };
}

function buildClassroomLayoutAttempt(
  input: PlannerInput,
  aisleW: number,
  specs: ServiceSpec[]
): LayoutAttempt {
  const objects: DesignObject[] = [];
  const aisles: DesignAisle[] = [];
  const assumptions: string[] = [];
  const warnings: string[] = [];
  const missingCore: string[] = [];
  const space = new LayoutSpace(input.widthM, input.lengthM);
  const { sideStart, rearTop } = addStageAndStandardAisles(space, objects, aisles, input, aisleW);
  const step = placementStep(input.roomArea);
  const topBand: PackRect = input.stage
    ? { x: 0, y: 0, width: input.widthM, depth: round(input.stage.depth) }
    : { x: 0, y: 0, width: input.widthM, depth: round(Math.min(3.0, Math.max(1, input.lengthM * 0.25))) };
  placeServiceSpecs(specs, space, [topBand], objects, missingCore, false, step);

  const zoneX = round(aisleW);
  const zoneW = round(input.widthM - 2 * aisleW);
  const zoneY = round(sideStart);
  const zoneD = round(Math.max(0, rearTop - sideStart));
  if (zoneW > 1 && zoneD > 0.5) {
    const tableItem = findEquipment(input.equipmentLibrary, "classroom_table");
    const tableWidth = tableItem ? clamp(tableItem.footprintWidthM, 1.0, 2.4) : 1.8;
    const tableDepth = tableItem ? clamp(tableItem.footprintDepthM, 0.35, 0.8) : 0.5;
    const zone: PackRect = { x: zoneX, y: zoneY, width: zoneW, depth: zoneD };
    const cells = space.gridFreeCells(tableWidth, tableDepth, {
      bounds: zone,
      gapX: 0.25,
      gapY: 1.0,
      step: gridStep(input.roomArea),
      clearance: 0.3,
    });
    const required2 = Math.max(1, Math.ceil(input.guestCount / 2));
    const seatsPerTable = cells.length >= required2 ? 2 : 4;
    const required = Math.max(1, Math.ceil(input.guestCount / seatsPerTable));
    const placeCount = Math.min(required, cells.length);
    if (!tableItem) {
      assumptions.push(
        `Classroom tables assumed as ${tableWidth}m x ${tableDepth}m with ${seatsPerTable} seat(s) each and 1.0m row circulation gap (no verified classroom_table in equipment library).`
      );
    }
    const chairPriced = input.chairItem?.unitPricePaise !== null && input.chairItem?.unitPricePaise !== undefined;
    const priced = tableItem?.unitPricePaise !== null && tableItem?.unitPricePaise !== undefined;
    const seatBom = {
      itemType: "chair",
      label: input.chairItem?.name ?? "Classroom chair (preliminary, linked to tables)",
      quantityPerObject: seatsPerTable,
      unit: "seat",
      equipmentId: input.chairItem?.equipmentId,
      unitPricePaise: input.chairItem?.unitPricePaise ?? null,
      vendorId: input.chairItem?.vendorId ?? null,
      pricingStatus: input.chairItem
        ? chairPriced
          ? "catalog_priced"
          : "missing_catalog_price"
        : "solver_estimate_not_priced",
    };
    for (let idx = 0; idx < placeCount; idx++) {
      const cell = cells[idx];
      const seq = idx + 1;
      objects.push({
        id: `table-${String(seq).padStart(2, "0")}`,
        type: "classroom_table",
        label: `Classroom table ${seq} (${seatsPerTable} seats)`,
        layer: "seating",
        shape: "rect",
        x: round(cell.x + tableWidth / 2),
        y: round(cell.y + tableDepth / 2),
        width: round(tableWidth),
        depth: round(tableDepth),
        heightM: tableItem?.heightM ?? 0.75,
        ...(tableItem?.equipmentId ? { equipmentId: tableItem.equipmentId } : {}),
        source: tableItem ? "catalog" : "solver",
        metadata: {
          seats: seatsPerTable,
          billable: true,
          bomItemType: "classroom_table",
          bomLabel: tableItem?.name ?? "Classroom table (preliminary)",
          bomQuantity: 1,
          bomUnit: "table",
          unitPricePaise: tableItem?.unitPricePaise ?? null,
          vendorId: tableItem?.vendorId ?? null,
          pricingStatus: tableItem
            ? priced
              ? "catalog_priced"
              : "missing_catalog_price"
            : "solver_estimate_not_priced",
          seatBom,
        },
      });
    }
  }
  return { objects, aisles, assumptions, warnings, missingCore };
}

function buildStandingLayoutAttempt(
  input: PlannerInput,
  aisleW: number,
  specs: ServiceSpec[]
): LayoutAttempt {
  const objects: DesignObject[] = [];
  const aisles: DesignAisle[] = [];
  const assumptions: string[] = [];
  const warnings: string[] = [];
  const missingCore: string[] = [];
  const space = new LayoutSpace(input.widthM, input.lengthM);
  const { sideStart, rearTop } = addStageAndStandardAisles(space, objects, aisles, input, aisleW);
  const step = placementStep(input.roomArea);
  const left = round(aisleW);
  const width = round(input.widthM - 2 * aisleW);
  const top = round(sideStart);
  const depth = round(Math.max(0, rearTop - sideStart));
  let standingRect: PackRect | null = null;
  if (width > 1 && depth > 1) {
    const candidate: PackRect = { x: left, y: top, width, depth };
    if (space.isFree(candidate)) standingRect = candidate;
    else standingRect = space.findFree(width, depth, { step });
  }
  if (standingRect) {
    const density = 0.5;
    const area = round(standingRect.width * standingRect.depth);
    const seats = Math.floor(area / density);
    space.block(standingRect);
    objects.push({
      id: "standing-area",
      type: "standing_area",
      label: "Standing floor (general admission)",
      layer: "circulation",
      shape: "rect",
      x: round(standingRect.x + standingRect.width / 2),
      y: round(standingRect.y + standingRect.depth / 2),
      width: round(standingRect.width),
      depth: round(standingRect.depth),
      heightM: 0.05,
      source: "solver",
      metadata: {
        seats,
        standingDensityM2PerVisitor: density,
        billable: false,
      },
    });
    assumptions.push(
      `Standing floor capacity is estimated at ${density} m2 per person (${seats} visitors) on a ${round(standingRect.width)}m x ${round(standingRect.depth)}m floor; verify occupancy, exits and local fire norms.`
    );
  } else {
    missingCore.push("standing_area");
  }
  const topBand: PackRect = input.stage
    ? { x: 0, y: 0, width: input.widthM, depth: round(input.stage.depth) }
    : { x: 0, y: 0, width: input.widthM, depth: round(Math.min(4.0, Math.max(1, input.lengthM * 0.25))) };
  placeServiceSpecs(specs, space, [topBand], objects, missingCore, true, step);
  return { objects, aisles, assumptions, warnings, missingCore };
}

function buildExhibitionLayoutAttempt(input: PlannerInput): LayoutAttempt {
  const objects: DesignObject[] = [];
  const aisles: DesignAisle[] = [];
  const assumptions: string[] = [];
  const warnings: string[] = [];
  const missingCore: string[] = [];
  const space = new LayoutSpace(input.widthM, input.lengthM);
  space.blockMany(input.exits.map((e) => e.clearanceZone));
  const step = placementStep(input.roomArea);
  const W = input.widthM;
  const L = input.lengthM;
  const isCampus = input.eventType === "campus_event";

  if (input.stage) {
    const stageRect = {
      x: round((W - input.stage.width) / 2),
      y: 0,
      width: round(input.stage.width),
      depth: round(input.stage.depth),
    };
    objects.push(makeStageObject(W, input.stage));
    space.block(stageRect);
  }

  // Café / F&B zone for large corporate exhibitions
  if (!isCampus && input.eventType === "corporate_conference" && input.guestCount >= 500) {
    const cw = 10;
    const cd = 9;
    const preferred: PackRect = { x: 0.5, y: round(Math.max(0, L - 1.0 - cd)), width: cw, depth: cd };
    let rect: PackRect | null = null;
    if (preferred.x + cw <= W - 0.5 && preferred.y + cd <= L - 0.5 && space.isFree(preferred)) {
      rect = preferred;
    }
    if (!rect) rect = space.findFree(cw, cd, { step: 0.5 });
    if (rect) {
      space.block(rect);
      objects.push({
        id: "cafe-food-counter",
        type: "buffet_counter",
        label: "Café / F&B — food counter (10×9m)",
        layer: "catering",
        shape: "rect",
        x: round(rect.x + rect.width / 2),
        y: round(rect.y + rect.depth / 2),
        width: round(rect.width),
        depth: round(rect.depth),
        heightM: 2.8,
        source: "solver",
        metadata: {
          billable: true,
          bomItemType: "buffet_counter",
          bomLabel: "Café / F&B food counter (10m x 9m, preliminary)",
          bomQuantity: 1,
          bomUnit: "counter",
          pricingStatus: "solver_estimate_not_priced",
        },
      });
    } else {
      missingCore.push("buffet");
    }
  }

  // Booth rows in double-loaded bands with 2m aisles
  const crossDepth = 2.0;
  const startY = input.stage ? round(input.stage.depth + crossDepth) : 0;
  if (input.stage) {
    const maxCross = Math.min(crossDepth, Math.max(0, L - input.stage.depth));
    if (maxCross > 0.05) {
      const crossRect: PackRect = { x: 0, y: round(input.stage.depth), width: W, depth: round(maxCross) };
      aisles.push(makeAisle("aisle-cross", "Exhibition main cross aisle", "cross_aisle", crossRect));
      space.block(crossRect);
    }
  }
  const bottomReserve = isCampus && !input.stage ? Math.min(3.0, L) : 0;
  const maxY = round(Math.max(0, L - bottomReserve));
  const boothSize = 3.0;
  const xMargin = W >= 18 ? 1.5 : 0.5;
  const cols = Math.max(0, Math.floor((W - 2 * xMargin) / boothSize + 1e-6));
  const startX = cols > 0 ? round((W - cols * boothSize) / 2) : 0;
  const aisleW = 2.0;
  const rowOrigins: number[] = [];
  let y = startY;
  while (cols > 0 && y + 2 * boothSize <= maxY + 1e-6) {
    rowOrigins.push(round(y), round(y + boothSize));
    y += 2 * boothSize;
    if (y + aisleW + boothSize <= maxY + 1e-6) {
      const aisleRect: PackRect = { x: 0, y: round(y), width: W, depth: aisleW };
      if (space.isFree(aisleRect)) {
        aisles.push(
          makeAisle(
            `aisle-exhibition-${aisles.length + 1}`,
            "Exhibition standard aisle",
            "side_aisle",
            aisleRect
          )
        );
        space.block(aisleRect);
      }
      y += aisleW;
    }
  }
  if (cols > 0 && y + 0.5 + boothSize <= maxY + 1e-6) {
    rowOrigins.push(round(y + 0.5));
  } else if (cols > 0 && y + boothSize <= maxY + 1e-6) {
    rowOrigins.push(round(y));
  }

  // Service items in top band (with stage) or bottom band (JOBFAIR without stage)
  const band: PackRect = input.stage
    ? { x: 0, y: 0, width: W, depth: round(input.stage.depth) }
    : {
        x: 0,
        y: round(Math.max(0, L - bottomReserve)),
        width: W,
        depth: round(Math.max(1, bottomReserve)),
      };
  const exSpecs: ServiceSpec[] = [];
  if (input.stage) {
    const foh = buildFohSpec(input);
    if (foh) exSpecs.push(foh);
  }
  exSpecs.push({
    key: "registration",
    type: "registration_desk",
    label: "Registration / check-in desks (4 lanes)",
    count: 1,
    width: 7.2,
    depth: 1.0,
    heightM: 1.1,
    layer: "equipment",
    bomItemType: "registration_desk",
    bomLabel: "Registration / check-in desks (4 lanes, preliminary)",
    bomUnit: "desk",
    priority: "core",
  });
  exSpecs.push({
    key: "first-aid",
    type: "first_aid",
    label: "First aid post",
    count: 1,
    width: 3.0,
    depth: 3.0,
    heightM: 2.5,
    layer: "equipment",
    bomItemType: "first_aid",
    bomLabel: "First aid post (3m x 3m, preliminary)",
    bomUnit: "unit",
    priority: "core",
  });
  if (!isCampus) {
    exSpecs.push({
      key: "toilets",
      type: "toilet_unit",
      label: "Sanitation block (toilets)",
      count: 1,
      width: 2.4,
      depth: 2.0,
      heightM: 2.4,
      layer: "equipment",
      bomItemType: "toilet_unit",
      bomLabel: "Sanitation block (preliminary)",
      bomUnit: "block",
      priority: "core",
    });
  }
  placeServiceSpecs(exSpecs, space, [band], objects, missingCore, false, step);

  // Standing / circulation capacity object
  const standingSeats = Math.max(1, Math.floor(input.roomArea / 0.75));
  let standingRect: PackRect | null = null;
  for (const [sw, sd] of [
    [3, 3],
    [2, 2],
    [1, 1],
  ]) {
    standingRect = space.findFree(sw, sd, { bounds: band, step });
    if (!standingRect) standingRect = space.findFree(sw, sd, { step });
    if (standingRect) break;
  }
  if (standingRect) {
    space.block(standingRect);
    objects.push({
      id: "standing-area",
      type: "standing_area",
      label: "Standing & circulation area",
      layer: "circulation",
      shape: "rect",
      x: round(standingRect.x + standingRect.width / 2),
      y: round(standingRect.y + standingRect.depth / 2),
      width: round(standingRect.width),
      depth: round(standingRect.depth),
      heightM: 0.05,
      source: "solver",
      metadata: {
        seats: standingSeats,
        standingDensityM2PerVisitor: 0.75,
        billable: false,
      },
    });
    assumptions.push(
      `Standing visitor capacity in the circulation area is estimated at 0.75 m2 per visitor (${standingSeats} visitors) across the ${round(input.roomArea)} m2 hall; verify occupancy against local fire norms.`
    );
  } else {
    missingCore.push("standing_area");
  }

  assumptions.push(
    "Exhibition booths are preliminary placeholders sized for about 55–60% of the net hall area (3m x 3m booths with 2m standard aisles) and capped by room fit. Confirm exhibitor count, booth sizes and aisle widths with the venue."
  );

  // Booth slots
  const slots: PackRect[] = [];
  for (const rowY of rowOrigins) {
    for (let c = 0; c < cols; c++) {
      const rect: PackRect = {
        x: round(startX + c * boothSize),
        y: round(rowY),
        width: boothSize,
        depth: boothSize,
      };
      if (space.isFree(rect)) slots.push(rect);
    }
  }
  const targetBooths = Math.max(1, Math.round((input.roomArea * 0.58) / 9));
  const toPlace = Math.min(targetBooths, slots.length);
  if (toPlace === 0) missingCore.push("exhibition_booth");
  for (let i = 0; i < toPlace; i++) {
    const rect = slots[i];
    space.block(rect);
    objects.push({
      id: `booth-${String(i + 1).padStart(2, "0")}`,
      type: "exhibition_booth",
      label: `Exhibition booth ${i + 1}`,
      layer: "equipment",
      shape: "rect",
      x: round(rect.x + rect.width / 2),
      y: round(rect.y + rect.depth / 2),
      width: round(rect.width),
      depth: round(rect.depth),
      heightM: 2.5,
      source: "solver",
      metadata: {
        seats: 0,
        billable: true,
        bomItemType: "exhibition_booth",
        bomLabel: "Exhibition booth (3m x 3m, preliminary)",
        bomQuantity: 1,
        bomUnit: "booth",
        pricingStatus: "solver_estimate_not_priced",
      },
    });
  }
  return { objects, aisles, assumptions, warnings, missingCore };
}

function chooseBestAttempt(attempts: LayoutAttempt[], guestCount: number): LayoutAttempt {
  let best = attempts[0];
  let bestIndex = 0;
  for (let i = 1; i < attempts.length; i++) {
    const cand = attempts[i];
    const candCap = calculateSeatedCapacity(cand.objects);
    const bestCap = calculateSeatedCapacity(best.objects);
    const candMeets = candCap >= guestCount;
    const bestMeets = bestCap >= guestCount;
    let better = false;
    if (candMeets !== bestMeets) {
      better = candMeets;
    } else if (cand.missingCore.length !== best.missingCore.length) {
      better = cand.missingCore.length < best.missingCore.length;
    } else if (!candMeets && candCap !== bestCap) {
      better = candCap > bestCap;
    } else if (candMeets && bestMeets && i < bestIndex) {
      better = true;
    }
    if (better) {
      best = cand;
      bestIndex = i;
    }
  }
  return best;
}

export function generateDesignPlan(request: DesignPlanRequest): DesignPlan {
  if (!request || typeof request !== "object") throw new DesignInputError("Design request body is required.");
  const eventType = normalizeEventType(request.eventType);
  const layoutMode = normalizeLayoutMode(request.layoutMode, eventType);
  const guestRaw = Number(request.guestCount);
  if (!Number.isFinite(guestRaw) || guestRaw < 1 || guestRaw > 100000) {
    throw new DesignInputError("guestCount must be a whole number between 1 and 100000.");
  }
  const guestCount = Math.floor(guestRaw);

  if (!request.room || typeof request.room !== "object") {
    throw new DesignInputError(
      "Room dimensions are required (room.lengthM and room.widthM). Guessing room size is not allowed."
    );
  }
  const lengthM = positive(request.room.lengthM, "room.lengthM");
  const widthM = positive(request.room.widthM, "room.widthM");
  if (lengthM > 500 || widthM > 500) {
    throw new DesignInputError("Room dimensions above 500m are not supported. Check the units (metres).");
  }
  if (lengthM < 3 || widthM < 3) {
    throw new DesignInputError("Room must be at least 3m x 3m for any event layout.");
  }
  if (layoutMode === "banquet" || layoutMode === "cabaret" || layoutMode === "classroom" || layoutMode === "cocktail") {
    const maxSeatsPerObject = layoutMode === "banquet" ? 10 : layoutMode === "cabaret" ? 6 : 4;
    if (Math.ceil(guestCount / maxSeatsPerObject) > 2000) {
      throw new DesignInputError(
        "This layout needs more than 2000 placed objects. Split the venue/guest count or reduce the room size for an editable interactive plan.",
        "LAYOUT_TOO_LARGE",
        413
      );
    }
  }
  if (layoutMode === "exhibition" && Math.round((lengthM * widthM * 0.58) / 9) > 2000) {
    throw new DesignInputError(
      "This layout needs more than 2000 placed objects. Split the venue/guest count or reduce the room size for an editable interactive plan.",
      "LAYOUT_TOO_LARGE",
      413
    );
  }

  const assumptions: string[] = [];
  const warnings: string[] = [];

  const openSky = request.room.openSky === true;
  let ceilingHeightM: number | null;
  if (openSky) {
    ceilingHeightM = null;
    assumptions.push(
      "Open ground / open-sky venue: no ceiling limit is applied. Heights are not roof-constrained; ground support, anchoring, wind loading and weather safety must be verified by a qualified professional."
    );
  } else if (request.room.ceilingHeightM === undefined) {
    ceilingHeightM = DEFAULT_CEILING_M;
    assumptions.push(
      `Ceiling height not supplied; ${DEFAULT_CEILING_M}m assumed for 3D preview only (not a structural measurement).`
    );
  } else {
    ceilingHeightM = positive(request.room.ceilingHeightM, "room.ceilingHeightM");
  }

  const roomArea = round(lengthM * widthM);
  const library = request.equipmentLibrary ?? [];
  const chairItem = findEquipment(library, "chair");
  const fohItem = findEquipment(library, "foh_desk");
  const hintStrings = [
    ...(Array.isArray(request.mustHaves) ? request.mustHaves : []),
    ...(Array.isArray(request.services) ? request.services : []),
    ...(request.venueKind ? [request.venueKind] : []),
  ]
    .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
    .map((s) => s.trim());
  const hintText = hintStrings.join(" ").toLowerCase();
  const hintHas = (re: RegExp) => re.test(hintText);

  const stage = resolveStageSpec({
    eventType,
    layoutMode,
    guestCount,
    widthM,
    lengthM,
    roomArea,
    stageRequired: request.stageRequired !== false,
    hintHas,
  });

  const suppliedExitCount =
    (Array.isArray(request.room.exits) ? request.room.exits.length : 0) +
    (Array.isArray(request.venueExits) ? request.venueExits.length : 0);
  const exitBase = buildExits(request, widthM, lengthM);
  const exitAssumptions = [...exitBase.assumptions];
  const estimatedOl = estimateOccupantLoadForLayout(guestCount, roomArea, layoutMode);
  const requiredExitCount = Math.max(
    ibcExitCountFor(estimatedOl),
    requiredExitCountForGuests(guestCount)
  );
  const requiredExitWidthM = requiredEgressWidthM(guestCount);
  const stageAvoidRect: PackRect | null = stage
    ? {
        x: round((widthM - stage.width) / 2),
        y: 0,
        width: round(stage.width),
        depth: round(stage.depth),
      }
    : null;
  const exits = ensureRequiredExits(
    exitBase.exits,
    exitAssumptions,
    suppliedExitCount,
    requiredExitCount,
    estimatedOl,
    layoutMode,
    widthM,
    lengthM,
    stageAvoidRect,
    requiredExitWidthM
  );

  const input: PlannerInput = {
    eventType,
    layoutMode,
    guestCount,
    widthM,
    lengthM,
    roomArea,
    openSky,
    equipmentLibrary: library,
    chairItem,
    fohItem,
    stage,
    exits,
    hintText,
    hintHas,
  };

  let attempt: LayoutAttempt;
  if (layoutMode === "exhibition") {
    attempt = buildExhibitionLayoutAttempt(input);
  } else if (layoutMode === "standing") {
    const specs = buildGuestServiceSpecs(input);
    attempt = chooseBestAttempt(
      [buildStandingLayoutAttempt(input, 1.5, specs), buildStandingLayoutAttempt(input, 1.2, specs)],
      guestCount
    );
  } else if (layoutMode === "theatre") {
    const specs = buildGuestServiceSpecs(input);
    attempt = chooseBestAttempt(
      [buildTheatreLayoutAttempt(input, 1.5, specs), buildTheatreLayoutAttempt(input, 1.2, specs)],
      guestCount
    );
  } else if (layoutMode === "classroom") {
    const specs = buildGuestServiceSpecs(input);
    attempt = chooseBestAttempt(
      [buildClassroomLayoutAttempt(input, 1.5, specs), buildClassroomLayoutAttempt(input, 1.2, specs)],
      guestCount
    );
  } else {
    const specs = buildGuestServiceSpecs(input);
    attempt = chooseBestAttempt(
      [
        buildTableLayoutAttempt(input, 1.5, specs),
        buildTableLayoutAttempt(input, 1.2, specs),
      ],
      guestCount
    );
  }

  const objects: DesignObject[] = attempt.objects;
  const isGrandWedding = eventType === "wedding" && guestCount >= GRAND_WEDDING_MIN_GUESTS;
  if (isGrandWedding) {
    // Grand entry arch spans the south arrival edge (overhead structure so the
    // aisle/exit clearance checks treat it like a gateway arch, not a wall).
    const gateWidth = round(Math.min(12, Math.max(2, widthM - 1)));
    objects.push({
      id: "entry-gate",
      type: "entry_gate",
      label: "Grand entry gate / welcome arch",
      layer: "decor",
      shape: "rect",
      x: round(widthM / 2),
      y: round(lengthM - 0.75),
      width: gateWidth,
      depth: 1.5,
      heightM: 6.0,
      source: "solver",
      metadata: {
        overhead: true,
        billable: true,
        bomItemType: "entry_gate",
        bomLabel: "Grand entry gate / welcome arch (preliminary)",
        bomQuantity: 1,
        bomUnit: "unit",
        pricingStatus: "solver_estimate_not_priced",
      },
    });
    if (stage) {
      const trussWidth = round(Math.min(widthM - 1, stage.width + 4));
      objects.push({
        id: "stage-truss",
        type: "truss",
        label: "Stage truss & event lighting rig",
        layer: "rigging",
        shape: "rect",
        x: round(widthM / 2),
        y: round(stage.depth / 2),
        width: trussWidth,
        depth: round(stage.depth),
        heightM: 6.0,
        source: "solver",
        metadata: {
          overhead: true,
          billable: true,
          bomItemType: "truss",
          bomLabel: "Stage truss & event lighting rig (preliminary)",
          bomQuantity: 1,
          bomUnit: "unit",
          pricingStatus: "solver_estimate_not_priced",
        },
      });
    }
  }

  // Open-sky events receive an overhead marquee/hangar roof structure. It is a
  // floor-spanning overhead zone (ignored by solid collision/aisle checks).
  const wantsOverheadTent =
    openSky &&
    guestCount >= 100 &&
    (["banquet", "cabaret", "classroom", "theatre", "cocktail"].includes(layoutMode) ||
      hintHas(/tent|hangar|marquee|shamiana|pagoda|canopy|shade/));
  if (wantsOverheadTent) {
    const targetArea = Math.max(580, Math.min(roomArea * 0.82, guestCount * 3));
    const maxW = Math.max(4, widthM - 2);
    const maxD = Math.max(4, lengthM - 2);
    let tentW = Math.min(maxW, Math.sqrt(targetArea * 1.5));
    let tentD = Math.min(maxD, targetArea / tentW);
    if (tentW * tentD < targetArea * 0.92) {
      tentW = Math.min(maxW, targetArea / tentD);
    }
    tentW = round(tentW);
    tentD = round(tentD);
    objects.push({
      id: "overhead-marquee",
      type: "tent",
      label: "Hangar / marquee overhead structure",
      layer: "decor",
      shape: "rect",
      x: round(widthM / 2),
      y: round(lengthM / 2),
      width: tentW,
      depth: tentD,
      heightM: 4.5,
      source: "solver",
      metadata: {
        overhead: true,
        billable: true,
        bomItemType: "tent_marquee",
        bomLabel: "Hangar / marquee overhead structure (preliminary)",
        bomQuantity: 1,
        bomUnit: "unit",
        pricingStatus: "solver_estimate_not_priced",
      },
    });
  }

  const aisles: DesignAisle[] = attempt.aisles;
  assumptions.push(...exitAssumptions, ...attempt.assumptions);
  const isSocialServiceEvent = ["wedding", "birthday", "concert_festival", "campus_event"].includes(eventType);
  if (isSocialServiceEvent && guestCount >= 300 && layoutMode !== "exhibition") {
    assumptions.push(
      `Service ratios for ${guestCount} guests: bar front 1.5m per 100 guests (${requiredBarCount(guestCount)} × 2.5m bar counters), buffet/live food counters 1 per ~150 guests for catered events (${requiredBuffetCount(guestCount)}), toilets 1 per ~50 guests including accessible units (${requiredToiletCount(guestCount)}), and open-ground standing food stalls 1 per ~500 guests (${requiredFoodStallCount(guestCount)}).`
    );
  }
  if (eventType === "wedding" && guestCount >= GRAND_WEDDING_MIN_GUESTS) {
    assumptions.push(
      `Grand-wedding scale applied for ${guestCount} guests: ${stage ? `${round(stage.width)}m × ${round(stage.depth)}m stage` : "stage omitted"} with runway, mandap/backdrop/decor, enlarged dance floor, LED wall/video screen, stage truss, entry gate, registration/welcome desks, VIP green rooms, security posts, live food counters and regularly spaced interior cross aisles with a central aisle and service lane.`
    );
  }
  warnings.push(...attempt.warnings);
  if (!fohItem && objects.some((o) => o.type === "foh_desk" && o.width <= 3.05 && o.depth <= 1.55)) {
    assumptions.push("FOH control desk size assumed as 3.0m x 1.5m (no verified FOH desk in equipment library).");
  }
  if (attempt.missingCore.length > 0) {
    warnings.push(
      `Planner could not fit: ${Array.from(new Set(attempt.missingCore)).join(", ")} in this room; add manually or enlarge the room.`
    );
  }

  if (objects.length > 2000) {
    throw new DesignInputError(
      "This layout needs more than 2000 placed objects. Split the venue/guest count or reduce the room size for an editable interactive plan.",
      "LAYOUT_TOO_LARGE",
      413
    );
  }

  const seatedCapacity = calculateSeatedCapacity(objects);
  if (seatedCapacity < guestCount) {
    const capacityLabel =
      layoutMode === "standing"
        ? "standing guests"
        : layoutMode === "cocktail" || layoutMode === "exhibition"
          ? "seated / standing guests"
          : "seated guests";
    warnings.push(
      `Room fits ${seatedCapacity} ${capacityLabel} in ${layoutMode} mode, below the requested ${guestCount}.`
    );
  }

  const bom = recalculateBom(objects);
  const now = new Date().toISOString();
  const draft: DesignPlan = {
    schemaVersion: DESIGN_PLAN_SCHEMA_VERSION,
    eventTitle: request.eventTitle?.trim().slice(0, 160) || undefined,
    eventType,
    eventTypeLabel: EVENT_LABELS[eventType],
    layoutMode,
    style: { paletteId: "royal_gold", mood: "reception" },
    guestCount,
    seatedCapacity,
    room: {
      lengthM,
      widthM,
      ceilingHeightM,
      openSky,
      areaM2: roomArea,
      source: request.room.source ?? (request.venueId ? `venue:${request.venueId}` : "client_supplied"),
    },
    venueId: request.venueId,
    venueName: request.venueName,
    units: "m",
    origin: "top_left",
    objects,
    exits,
    aisles,
    validation: { passed: true, issues: [], errorCount: 0, warningCount: 0 },
    bom,
    assumptions: Array.from(new Set(assumptions)),
    warnings: Array.from(new Set(warnings)),
    version: 1,
    revision: 1,
    requiresReview: true,
    downstreamStale: false,
    staleArtifacts: [],
    createdAt: now,
    updatedAt: now,
    generatedBy: DESIGN_PLAN_GENERATED_BY,
    disclaimer: DESIGN_PLAN_DISCLAIMER,
  };

  draft.validation = validateDesignPlan(draft);
  return draft;
}

function rowLabel(index: number): string {
  // A..Z, AA..AZ etc.
  let n = index;
  let label = "";
  while (n >= 0) {
    label = String.fromCharCode(65 + (n % 26)) + label;
    n = Math.floor(n / 26) - 1;
  }
  return label;
}

function defaultBomUnit(category: string): string {
  if (category === "chair") return "seat";
  if (category === "round_table") return "table";
  return "unit";
}

export function applyDesignRevision(
  plan: DesignPlan,
  operations: DesignRevisionOperation[],
  options: { equipmentLibrary?: EquipmentItem[] } = {}
): DesignPlan {
  if (!Array.isArray(operations) || operations.length === 0) {
    throw new DesignInputError("operations must be a non-empty array.");
  }
  const next: DesignPlan = JSON.parse(JSON.stringify(plan));
  const validLayers = [
    "stage",
    "seating",
    "foh",
    "circulation",
    "decor",
    "catering",
    "equipment",
    "power",
    "rigging",
    "annotation",
  ];

  const findObj = (id: string): DesignObject => {
    const obj = next.objects.find((o) => o.id === id);
    if (!obj) throw new DesignInputError(`Object "${id}" was not found.`, "OBJECT_NOT_FOUND");
    return obj;
  };

  for (const op of operations) {
    if (!op || typeof op !== "object" || typeof (op as any).op !== "string") {
      throw new DesignInputError("Each revision operation must have an op field.");
    }
    if (op.op === "move") {
      const obj = findObj(op.objectId);
      if (obj.locked) throw new DesignInputError(`"${obj.label}" is locked. Unlock it before moving.`, "OBJECT_LOCKED", 409);
      if (!Number.isFinite(op.x) || !Number.isFinite(op.y)) throw new DesignInputError("move coordinates must be finite numbers.");
      obj.x = round(op.x);
      obj.y = round(op.y);
      obj.source = "user";
    } else if (op.op === "update") {
      const obj = findObj(op.objectId);
      if (obj.locked) throw new DesignInputError(`"${obj.label}" is locked. Unlock it before editing.`, "OBJECT_LOCKED", 409);
      const patch = op.patch ?? {};
      for (const key of ["x", "y", "rotation", "width", "depth", "heightM"] as const) {
        if (patch[key] !== undefined) {
          if (typeof patch[key] !== "number" || !Number.isFinite(patch[key])) {
            throw new DesignInputError(`${key} must be a finite number.`);
          }
          if ((key === "width" || key === "depth" || key === "heightM") && (patch[key] as number) <= 0) {
            throw new DesignInputError(`${key} must be positive.`);
          }
          (obj as any)[key] = round(patch[key] as number);
        }
      }
      if (patch.label !== undefined) {
        if (typeof patch.label !== "string" || !patch.label.trim()) throw new DesignInputError("label cannot be empty.");
        obj.label = patch.label.trim().slice(0, 120);
      }
      if (patch.locked !== undefined) obj.locked = patch.locked === true;
      obj.source = "user";
    } else if (op.op === "remove") {
      const obj = findObj(op.objectId);
      if (obj.locked) throw new DesignInputError(`"${obj.label}" is locked. Unlock it before deleting.`, "OBJECT_LOCKED", 409);
      next.objects = next.objects.filter((o) => o.id !== op.objectId);
    } else if (op.op === "lock") {
      const obj = findObj(op.objectId);
      obj.locked = op.locked === undefined ? true : op.locked === true;
    } else if (op.op === "duplicate") {
      const source = findObj(op.objectId);
      const offsetX = op.offsetX === undefined ? 0.5 : Number(op.offsetX);
      const offsetY = op.offsetY === undefined ? 0.5 : Number(op.offsetY);
      if (!Number.isFinite(offsetX) || !Number.isFinite(offsetY)) {
        throw new DesignInputError("duplicate offsets must be finite numbers.");
      }
      if (Math.abs(offsetX) > next.room.widthM || Math.abs(offsetY) > next.room.lengthM) {
        throw new DesignInputError("duplicate offset is unrealistically large for this room.");
      }
      let seq = next.objects.length + 1;
      let id = `obj-${String(seq).padStart(3, "0")}`;
      while (next.objects.some((x) => x.id === id)) id = `obj-${String(++seq).padStart(3, "0")}`;
      const copy: DesignObject = JSON.parse(JSON.stringify(source));
      copy.id = id;
      copy.x = round(source.x + offsetX);
      copy.y = round(source.y + offsetY);
      copy.locked = false;
      copy.source = "user";
      next.objects.push(copy);
    } else if (op.op === "add") {
      const o = op.object;
      if (!o || typeof o !== "object") throw new DesignInputError("add operation requires an object.");
      if (!Number.isFinite(o.x) || !Number.isFinite(o.y)) throw new DesignInputError("Object coordinates must be finite numbers.");
      if (!Number.isFinite(o.width) || !Number.isFinite(o.depth) || o.width <= 0 || o.depth <= 0) {
        throw new DesignInputError("Object width and depth must be positive numbers.");
      }
      if (o.width > next.room.widthM * 2 || o.depth > next.room.lengthM * 2) {
        throw new DesignInputError("Object size is unrealistically larger than the room.");
      }
      let seq = next.objects.length + 1;
      let id = `obj-${String(seq).padStart(3, "0")}`;
      while (next.objects.some((x) => x.id === id)) id = `obj-${String(++seq).padStart(3, "0")}`;
      const layer = validLayers.includes(o.layer as string) ? (o.layer as DesignObject["layer"]) : "equipment";
      const meta: Record<string, any> = {};
      if (o.metadata && typeof o.metadata === "object") {
        for (const k of Object.keys(o.metadata)) {
          const v = (o.metadata as any)[k];
          if (v === null || ["string", "number", "boolean"].includes(typeof v)) meta[k] = v;
        }
      }
      let equipmentId: string | undefined;
      let linkedEquipment: EquipmentItem | undefined;
      if ((o as any).equipmentId) {
        const wanted = String((o as any).equipmentId);
        const found = (options.equipmentLibrary ?? []).find(
          (e) => e.equipmentId === wanted && e.verified === true && e.active === true
        );
        if (!found) {
          throw new DesignInputError(
            `Equipment "${wanted}" is not in the verified active equipment library. Add/verify it in Admin first.`,
            "EQUIPMENT_NOT_VERIFIED"
          );
        }
        linkedEquipment = found;
        equipmentId = found.equipmentId;
        meta.billable = true;
        meta.bomItemType = found.category;
        meta.bomLabel = found.name;
        meta.bomQuantity = 1;
        meta.bomUnit = defaultBomUnit(found.category);
        meta.unitPricePaise = found.unitPricePaise ?? null;
        meta.vendorId = found.vendorId ?? null;
        meta.pricingStatus =
          found.unitPricePaise !== null && found.unitPricePaise !== undefined
            ? "catalog_priced"
            : "missing_catalog_price";
      } else {
        // Client-added freeform objects never enter the priced BOM automatically;
        // only verified catalog equipment can create billable lines.
        delete meta.unitPricePaise;
        delete meta.vendorId;
        delete meta.pricingStatus;
        delete meta.billable;
        delete meta.bomQuantity;
      }
      next.objects.push({
        id,
        type: linkedEquipment ? linkedEquipment.category : String(o.type || "custom_object").slice(0, 60),
        label: linkedEquipment
          ? linkedEquipment.name
          : String(o.label || o.type || "Custom object").slice(0, 120),
        layer: linkedEquipment ? linkedEquipment.layer : layer,
        shape: o.shape === "circle" ? "circle" : "rect",
        x: round(o.x),
        y: round(o.y),
        width: round(linkedEquipment ? linkedEquipment.footprintWidthM : o.width),
        depth: round(linkedEquipment ? linkedEquipment.footprintDepthM : o.depth),
        rotation: Number.isFinite(o.rotation) ? round(o.rotation as number) : undefined,
        heightM: linkedEquipment
          ? linkedEquipment.heightM
          : Number.isFinite(o.heightM) && (o.heightM as number) > 0
            ? round(o.heightM as number)
            : undefined,
        equipmentId,
        source: linkedEquipment ? "catalog" : "user",
        metadata: Object.keys(meta).length ? meta : undefined,
      });
    } else if (op.op === "set_style") {
      const raw = (op.style ?? {}) as { paletteId?: unknown; mood?: unknown };
      const paletteIdRaw =
        raw.paletteId !== undefined ? String(raw.paletteId).trim() : next.style?.paletteId ?? "royal_gold";
      if (!DESIGN_PALETTES.includes(paletteIdRaw as DesignPaletteId)) {
        throw new DesignInputError(
          `Unsupported style palette "${paletteIdRaw}". Allowed: ${DESIGN_PALETTES.join(", ")}.`,
          "STYLE_PALETTE_INVALID"
        );
      }
      const moodRaw =
        raw.mood !== undefined ? String(raw.mood).trim() : next.style?.mood ?? "reception";
      if (!["day", "reception", "night"].includes(moodRaw)) {
        throw new DesignInputError(
          `Unsupported style mood "${moodRaw}". Allowed: day, reception, night.`,
          "STYLE_MOOD_INVALID"
        );
      }
      next.style = {
        paletteId: paletteIdRaw as DesignPaletteId,
        mood: moodRaw as DesignMood,
      };
    } else {
      throw new DesignInputError(`Unsupported revision op "${(op as any).op}".`);
    }
  }

  const styleOnly = operations.every((op) => op.op === "set_style");
  next.version = plan.version + 1;
  next.revision = plan.revision + 1;
  next.updatedAt = new Date().toISOString();
  if (!styleOnly) {
    next.requiresReview = true;
    next.downstreamStale = true;
    next.staleArtifacts = Array.from(
      new Set([
        ...(plan.staleArtifacts ?? []),
        "bom",
        "budget",
        "stage_plot",
        "run_of_show",
        "safety_review",
        "scene_3d",
        "plan_image",
      ])
    );
  }
  next.seatedCapacity = calculateSeatedCapacity(next.objects);
  next.bom = recalculateBom(next.objects);
  next.validation = validateDesignPlan(next);
  return next;
}

export function extractRoomFromVenue(venueData: any): {
  room: DesignRoomInput | null;
  venueName?: string;
  exits: DesignExitInput[];
} {
  const name = typeof venueData?.name === "string" ? venueData.name : undefined;
  const spatial = venueData?.technicalSpecifications?.spatial;
  if (!spatial) return { room: null, venueName: name, exits: [] };
  const lengthM = Number(spatial.lengthM);
  const widthM = Number(spatial.widthM);
  const rawCeiling = spatial.ceilingHeightM;
  const openSky =
    spatial.openSky === true ||
    spatial.openGround === true ||
    spatial.isOpenAir === true ||
    (rawCeiling !== undefined && rawCeiling !== null && rawCeiling !== "" && Number(rawCeiling) === 0);
  const room: DesignRoomInput | null =
    Number.isFinite(lengthM) && lengthM > 0 && Number.isFinite(widthM) && widthM > 0
      ? {
          lengthM,
          widthM,
          ...(openSky
            ? { openSky: true }
            : {
                ceilingHeightM:
                  Number.isFinite(Number(rawCeiling)) && Number(rawCeiling) > 0
                    ? Number(rawCeiling)
                    : undefined,
              }),
          exits: [],
          source: spatial.source || `venue:${name ?? "unknown"}`,
        }
      : null;
  const exits: DesignExitInput[] = Array.isArray(spatial.exits)
    ? spatial.exits.map((ex: any, idx: number) => ({
        id: ex.id ?? `venue-exit-${idx + 1}`,
        label: ex.label ?? `Exit ${idx + 1}`,
        wall: ex.wall,
        positionM: ex.positionM,
        widthM: Number.isFinite(Number(ex.clearWidthM))
          ? Number(ex.clearWidthM)
          : Number(ex.widthM),
      }))
    : [];
  return { room, venueName: name, exits };
}
