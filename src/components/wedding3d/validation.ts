import { rectInsidePolygon } from "./roomOutline";
import type {
  DesignIssue,
  DesignObject,
  DesignPlan,
  DesignRect,
  LibraryItem,
  ValidationResult,
} from "./types";

/** Small breathing gap kept around newly moved/placed objects. */
export const SAFE_GAP_M = 0.12;
export const GRID_SNAP_M = 0.25;
const EPSILON = 0.001;

export type PlacementZone = "any" | "stage" | "entrance" | "left" | "right" | "center";

export interface PlacementPreference {
  zone?: PlacementZone;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function snapToGrid(value: number, grid = GRID_SNAP_M): number {
  return round3(Math.round(value / grid) * grid);
}

/** Rotation-aware axis-aligned footprint used for 3D collision checks. */
export function footprintFor(
  x: number,
  y: number,
  width: number,
  depth: number,
  rotationDeg = 0
): DesignRect {
  const normalized = ((rotationDeg % 180) + 180) % 180;
  const swapped = Math.abs(normalized - 90) < 1;
  const w = swapped ? depth : width;
  const d = swapped ? width : depth;
  return { x: round3(x - w / 2), y: round3(y - d / 2), width: round3(w), depth: round3(d) };
}

export function footprintOfObject(object: Pick<DesignObject, "x" | "y" | "width" | "depth" | "rotation">): DesignRect {
  return footprintFor(object.x, object.y, object.width, object.depth, object.rotation || 0);
}

export function rectsOverlap(a: DesignRect, b: DesignRect, gap = 0): boolean {
  const ax = a.x - gap;
  const ay = a.y - gap;
  const aw = a.width + gap * 2;
  const ad = a.depth + gap * 2;
  return (
    ax < b.x + b.width - EPSILON &&
    ax + aw > b.x + EPSILON &&
    ay < b.y + b.depth - EPSILON &&
    ay + ad > b.y + EPSILON
  );
}

/**
 * Mirrors the backend design rules (bounds, L-shape notch, exits, aisles,
 * overlaps) with a small safety gap between movable objects. Rotation-aware
 * footprints make rotation edits safer than the backend's unrotated AABB.
 */
export function validatePlacement(
  plan: DesignPlan,
  candidate: DesignObject,
  options: { ignoreId?: string; safeGap?: number } = {}
): ValidationResult {
  const issues: DesignIssue[] = [];
  const gap = options.safeGap ?? SAFE_GAP_M;

  if (
    !Number.isFinite(candidate.x) ||
    !Number.isFinite(candidate.y) ||
    !Number.isFinite(candidate.width) ||
    !Number.isFinite(candidate.depth) ||
    candidate.width <= 0 ||
    candidate.depth <= 0
  ) {
    return {
      ok: false,
      message: "Invalid object position or size.",
      issues: [{ code: "INVALID_OBJECT_GEOMETRY", severity: "error", message: "Invalid object position or size." }],
    };
  }

  const rect = footprintOfObject(candidate);
  const roomW = plan.room.widthM;
  const roomL = plan.room.lengthM;

  const outOfBounds =
    rect.x < -EPSILON || rect.y < -EPSILON || rect.x + rect.width > roomW + EPSILON || rect.y + rect.depth > roomL + EPSILON;
  if (outOfBounds) {
    issues.push({
      code: "OUT_OF_BOUNDS",
      severity: "error",
      message: `"${candidate.label}" would extend outside the room boundary.`,
      objectIds: [candidate.id],
    });
  }

  const customSpaces =
    plan.room.shape === "custom" && Array.isArray(plan.room.spaces) ? plan.room.spaces : [];
  if (!outOfBounds && customSpaces.length > 0) {
    const insideAny = customSpaces.some((space) => rectInsidePolygon(rect, space.points));
    if (!insideAny) {
      issues.push({
        code: "OUTSIDE_ROOM_OUTLINE",
        severity: "error",
        message: `"${candidate.label}" would extend outside the room/hall outline.`,
        objectIds: [candidate.id],
      });
    }
  }

  const notch = plan.room.shape === "l_shape" ? plan.room.notch : undefined;
  if (notch && notch.widthM > 0 && notch.depthM > 0) {
    const notchRect: DesignRect = {
      x: roomW - notch.widthM,
      y: 0,
      width: notch.widthM,
      depth: notch.depthM,
    };
    if (rectsOverlap(rect, notchRect)) {
      issues.push({
        code: "OBJECT_IN_NOTCH",
        severity: "error",
        message: `"${candidate.label}" would sit inside the L-shaped room cut-out.`,
        objectIds: [candidate.id],
      });
    }
  }

  for (const other of plan.objects) {
    if (other.id === candidate.id || other.id === options.ignoreId) continue;
    if (other.type === "standing_area") continue;
    const otherRect = footprintOfObject(other);
    // Only apply the safety breathing gap to movable real objects.
    const otherGap = other.layer === "circulation" ? 0 : gap;
    if (rectsOverlap(rect, otherRect, otherGap)) {
      issues.push({
        code: "OBJECT_OVERLAP",
        severity: "error",
        message: `"${candidate.label}" is too close to "${other.label}". Keep safe spacing between items.`,
        objectIds: [candidate.id, other.id],
      });
    }
  }

  for (const aisle of plan.aisles) {
    const aisleRect: DesignRect = { x: aisle.x, y: aisle.y, width: aisle.width, depth: aisle.depth };
    if (rectsOverlap(rect, aisleRect)) {
      issues.push({
        code: "AISLE_BLOCKED",
        severity: "error",
        message: `"${candidate.label}" would block the ${aisle.label.toLowerCase()}.`,
        objectIds: [candidate.id],
      });
    }
  }

  for (const exit of plan.exits) {
    if (rectsOverlap(exit.clearanceZone, rect)) {
      issues.push({
        code: "EXIT_BLOCKED",
        severity: "error",
        message: `"${candidate.label}" would block the clearance zone of "${exit.label}".`,
        objectIds: [candidate.id],
      });
    }
  }

  const first = issues[0];
  return {
    ok: issues.length === 0,
    message: first ? first.message : "Placement is clear.",
    issues,
  };
}

/** Validate a patch to an existing object (move / rotate / resize / relabel). */
export function validatePatch(
  plan: DesignPlan,
  objectId: string,
  patch: Partial<Pick<DesignObject, "x" | "y" | "rotation" | "width" | "depth" | "heightM" | "label">>
): ValidationResult {
  const existing = plan.objects.find((o) => o.id === objectId);
  if (!existing) {
    return {
      ok: false,
      message: "Object was not found in this plan.",
      issues: [{ code: "OBJECT_NOT_FOUND", severity: "error", message: "Object was not found." }],
    };
  }
  if (existing.locked && (patch.x !== undefined || patch.y !== undefined || patch.rotation !== undefined || patch.width !== undefined || patch.depth !== undefined)) {
    return {
      ok: false,
      message: `"${existing.label}" is locked. Unlock it before moving or editing.`,
      issues: [{ code: "OBJECT_LOCKED", severity: "error", message: "Object is locked." }],
    };
  }
  return validatePlacement(plan, { ...existing, ...patch, id: existing.id }, { ignoreId: existing.id });
}

export function libraryTemplate(item: LibraryItem): DesignObject {
  return {
    id: "__new__",
    type: item.type,
    label: item.name,
    layer: item.layer,
    shape: item.shape,
    x: 0,
    y: 0,
    width: item.width,
    depth: item.depth,
    heightM: item.height,
    metadata: item.metadata,
    equipmentId: item.equipmentId,
    source: "user",
  };
}

function scoreSpot(
  zone: PlacementZone,
  x: number,
  y: number,
  roomW: number,
  roomL: number
): number {
  switch (zone) {
    case "stage":
      return y * 1.0 + Math.abs(x - roomW / 2) * 0.35;
    case "entrance":
      return (roomL - y) * 1.0 + Math.abs(x - roomW / 2) * 0.45;
    case "left":
      return x * 1.0 + Math.abs(y - roomL * 0.5) * 0.25;
    case "right":
      return (roomW - x) * 1.0 + Math.abs(y - roomL * 0.5) * 0.25;
    case "center":
      return Math.hypot(x - roomW / 2, y - roomL / 2);
    default:
      return Math.hypot((x - roomW / 2) * 0.8, (y - roomL * 0.56) * 0.9);
  }
}

/**
 * Find up to `count` collision-free spots for a new object. Spots are tried on
 * a 0.5m grid; if the requested preference zone is full it falls back to the
 * whole room so the user still gets the best safe placement.
 */
export function findFreeSpots(
  plan: DesignPlan,
  template: DesignObject,
  count = 1,
  preference: PlacementPreference = {}
): DesignObject[] {
  const zone = preference.zone || "any";
  const working: DesignObject[] = plan.objects.map((o) => ({ ...o }));
  const placed: DesignObject[] = [];
  const step = 0.5;
  const margin = 0.2;
  const rotated = ((template.rotation || 0) % 180 + 180) % 180;
  const swapped = Math.abs(rotated - 90) < 1;
  const halfW = (swapped ? template.depth : template.width) / 2;
  const halfD = (swapped ? template.width : template.depth) / 2;

  const xs: number[] = [];
  const minX = halfW + margin;
  const maxX = plan.room.widthM - halfW - margin;
  if (minX <= maxX) {
    for (let x = minX; x <= maxX + 0.0001; x += step) xs.push(snapToGrid(x));
  } else {
    xs.push(plan.room.widthM / 2);
  }
  const ys: number[] = [];
  const minY = halfD + margin;
  const maxY = plan.room.lengthM - halfD - margin;
  if (minY <= maxY) {
    for (let y = minY; y <= maxY + 0.0001; y += step) ys.push(snapToGrid(y));
  } else {
    ys.push(plan.room.lengthM / 2);
  }

  const grid: Array<{ x: number; y: number }> = [];
  for (const y of ys) {
    for (const x of xs) {
      if (x - halfW < -EPSILON || x + halfW > plan.room.widthM + EPSILON) continue;
      if (y - halfD < -EPSILON || y + halfD > plan.room.lengthM + EPSILON) continue;
      grid.push({ x, y });
    }
  }

  const zones: PlacementZone[] = zone === "any" ? ["any"] : [zone, "any"];
  for (let n = 0; n < count; n++) {
    let best: DesignObject | null = null;
    for (const z of zones) {
      const ordered = [...grid].sort((a, b) => scoreSpot(z, a.x, a.y, plan.room.widthM, plan.room.lengthM) - scoreSpot(z, b.x, b.y, plan.room.widthM, plan.room.lengthM));
      for (const spot of ordered) {
        const candidate: DesignObject = {
          ...template,
          id: `__new_${placed.length}`,
          x: spot.x,
          y: spot.y,
        };
        const tempPlan: DesignPlan = { ...plan, objects: working };
        if (validatePlacement(tempPlan, candidate, { ignoreId: candidate.id }).ok) {
          best = candidate;
          break;
        }
      }
      if (best) break;
    }
    if (!best) break;
    placed.push(best);
    working.push(best);
  }
  return placed;
}

/** Nearest safe snapped spot for a click/drop at an arbitrary floor point. */
export function nearestValidPlacement(
  plan: DesignPlan,
  template: DesignObject,
  x: number,
  y: number
): { x: number; y: number; ok: boolean; message: string } {
  const snappedX = snapToGrid(x);
  const snappedY = snapToGrid(y);
  const candidate = { ...template, x: snappedX, y: snappedY };
  const result = validatePlacement(plan, candidate);
  if (result.ok) return { x: snappedX, y: snappedY, ok: true, message: "Release to place" };
  return { x: snappedX, y: snappedY, ok: false, message: result.message };
}

export function planStats(plan: DesignPlan) {
  const tables = plan.objects.filter((o) => /table/.test(o.type) && o.type !== "classroom_table").length;
  const chairs =
    (plan.objects.find((o) => o.type === "standing_area") ? 0 : 0) +
    plan.objects.reduce((sum, o) => {
      if (o.type === "chair_row") return sum + Math.max(0, Number(o.metadata?.seats) || 0);
      if (["round_table", "cabaret_table", "cocktail_table", "classroom_table"].includes(o.type)) {
        return sum + Math.max(0, Number(o.metadata?.seats) || 0);
      }
      return sum;
    }, 0);
  return {
    objects: plan.objects.length,
    tables,
    seats: plan.seatedCapacity || chairs,
    guests: plan.guestCount,
    errors: plan.validation?.errorCount ?? 0,
    warnings: plan.validation?.warningCount ?? 0,
  };
}
