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

/**
 * Planning clearances used by the 2D planner checks. These are practical
 * planning defaults compiled from common venue / event-safety guidance, not
 * code compliance: always confirm the actual rules with the venue.
 */
export const CLEARANCE = {
  stageFrontM: 1.2,
  danceFloorBufferM: 1.0,
  buffetQueueDepthM: 2.4,
  buffetSideClearM: 0.6,
  tableSpacingM: 1.4,
  mainAisleMinM: 1.5,
  aisleMinM: 1.2,
  accessibleAisleMinM: 0.9,
  generatorSeparationM: 6.0,
  sfxBufferM: 3.0,
  perimeterClearM: 0.3,
} as const;

function hayOf(o: Pick<DesignObject, "type" | "label">): string {
  return `${String(o.type || "")} ${String(o.label || "")}`.toLowerCase();
}

function isMainStage(o: Pick<DesignObject, "type" | "label" | "layer"> & { depth?: number }): boolean {
  const hay = hayOf(o);
  if (/extension|ramp|step|backdrop|riser|walkway|truss/.test(hay)) return false;
  if (o.type === "stage" || o.type.startsWith("stage_")) return (o.depth || 0) >= 1.2;
  if (o.type === "mandap" || /mandap/.test(o.type)) return true;
  if (o.type === "podium") return false;
  return o.layer === "stage" && /\bstage\b/.test(hay) && (o.depth || 0) >= 1.2;
}

function isDanceFloor(o: Pick<DesignObject, "type" | "label">): boolean {
  const hay = hayOf(o);
  return /dance[_\s-]?floor/.test(hay);
}

function isBuffet(o: Pick<DesignObject, "type" | "label">): boolean {
  const hay = hayOf(o);
  return /buffet/.test(hay) && !/queue/.test(hay);
}

function isGenerator(o: Pick<DesignObject, "type" | "label">): boolean {
  const hay = hayOf(o);
  return /generator|genset|\bdg\b|diesel/.test(hay);
}

function isTent(o: Pick<DesignObject, "type" | "label">): boolean {
  const hay = hayOf(o);
  return /tent|shamiana|pagoda|marquee|hangar|canopy/.test(hay);
}

function isSfx(o: Pick<DesignObject, "type" | "label">): boolean {
  return /\bsfx\b|cold[_\s-]?spark|pyro|smoke/.test(hayOf(o));
}

function isSeatingOrGuestObject(o: Pick<DesignObject, "type" | "label" | "layer">): boolean {
  if (o.layer === "seating" || o.layer === "catering") return true;
  const hay = hayOf(o);
  return /table|chair|seat|sofa|buffet|bar_counter|counter/.test(hay) && o.layer !== "circulation";
}

function isMovableGuestBlocker(o: Pick<DesignObject, "type" | "label" | "layer">): boolean {
  // Low-profile aisle runners / walkways are allowed in clearance zones.
  if (o.layer === "circulation") return false;
  const hay = hayOf(o);
  if (/walkway|carpet|runner|standing_area|aisle|exit|sfx|stage_ramp|stairs|steps/.test(hay)) return false;
  return true;
}

function isStageExempt(o: Pick<DesignObject, "type" | "label" | "layer">): boolean {
  const hay = hayOf(o);
  if (o.layer === "circulation" || /walkway|carpet|runner|standing_area/.test(hay)) return true;
  if (/stage_.*(extension|ramp|step)|stage_ramp|stage_extension|stairs|steps/.test(hay)) return true;
  if (isMainStage(o)) return true;
  return false;
}

function rectGap(a: DesignRect, b: DesignRect): number {
  const dx = Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width), 0);
  const dy = Math.max(b.y - (a.y + a.depth), a.y - (b.y + b.depth), 0);
  if (dx === 0) return dy;
  if (dy === 0) return dx;
  return Math.hypot(dx, dy);
}

function issueKey(issue: DesignIssue): string {
  return `${issue.code}:${(issue.objectIds || []).slice().sort().join(",")}`;
}

/** Cheap clearance warnings/errors for a single candidate placement (drag preview, drop check). */
function clearanceIssuesForCandidate(plan: DesignPlan, candidate: DesignObject, rect: DesignRect): DesignIssue[] {
  const issues: DesignIssue[] = [];
  const candidateStage = isMainStage(candidate);
  const candidateSeatGuest = isSeatingOrGuestObject(candidate);
  for (const other of plan.objects) {
    if (other.id === candidate.id) continue;
    if (other.type === "standing_area") continue;
    const otherRect = footprintOfObject(other);

    // Stage-front clearance
    if (!candidateStage && !isStageExempt(candidate)) {
      if (isMainStage(other)) {
        const zone: DesignRect = {
          x: otherRect.x,
          y: otherRect.y + otherRect.depth,
          width: otherRect.width,
          depth: CLEARANCE.stageFrontM,
        };
        if (rectsOverlap(rect, zone)) {
          issues.push({
            code: "STAGE_FRONT_CLEARANCE",
            severity: "warning",
            message: `Keep ${CLEARANCE.stageFrontM}m clear in front of the ${other.label.toLowerCase()} for access and sightlines.`,
            objectIds: [candidate.id, other.id],
          });
        }
      }
    }

    // Dance floor buffer
    if (isDanceFloor(other) && candidateSeatGuest && !isDanceFloor(candidate)) {
      if (rectGap(rect, otherRect) < CLEARANCE.danceFloorBufferM && !rectsOverlap(rect, otherRect)) {
        issues.push({
          code: "DANCE_FLOOR_BUFFER",
          severity: "warning",
          message: `Keep a ${CLEARANCE.danceFloorBufferM}m buffer around the dance floor so dancers don't back into furniture.`,
          objectIds: [candidate.id, other.id],
        });
      }
    }

    // Buffet queue clearance (in front = toward the entrance / +Y)
    if (isBuffet(other) && !isBuffet(candidate) && candidate.layer !== "catering" && !isStageExempt(candidate)) {
      const queue: DesignRect = {
        x: otherRect.x - CLEARANCE.buffetSideClearM,
        y: otherRect.y + otherRect.depth,
        width: otherRect.width + CLEARANCE.buffetSideClearM * 2,
        depth: CLEARANCE.buffetQueueDepthM,
      };
      if (rectsOverlap(rect, queue) && other.layer !== "circulation") {
        issues.push({
          code: "BUFFET_QUEUE_CLEARANCE",
          severity: "warning",
          message: `Keep about ${CLEARANCE.buffetQueueDepthM}m clear in front of the ${other.label.toLowerCase()} for the queue.`,
          objectIds: [candidate.id, other.id],
        });
      }
    }

    // Generator separation from tents and guest seating
    if (isGenerator(candidate) && (isTent(other) || isSeatingOrGuestObject(other) || isMainStage(other))) {
      if (rectGap(rect, otherRect) < CLEARANCE.generatorSeparationM) {
        issues.push({
          code: "GENERATOR_CLEARANCE",
          severity: "warning",
          message: `Keep generators at least ${CLEARANCE.generatorSeparationM}m from tents, stages and guest seating.`,
          objectIds: [candidate.id, other.id],
        });
      }
    } else if (isGenerator(other) && (isTent(candidate) || isSeatingOrGuestObject(candidate) || isMainStage(candidate))) {
      if (rectGap(rect, otherRect) < CLEARANCE.generatorSeparationM) {
        issues.push({
          code: "GENERATOR_CLEARANCE",
          severity: "warning",
          message: `Keep the ${other.label.toLowerCase()} at least ${CLEARANCE.generatorSeparationM}m from tents, stages and guest seating.`,
          objectIds: [candidate.id, other.id],
        });
      }
    }

    // SFX safety buffer
    if (
      (isSfx(candidate) && (isSeatingOrGuestObject(other) || other.layer === "seating")) ||
      (isSfx(other) && (isSeatingOrGuestObject(candidate) || candidate.layer === "seating"))
    ) {
      if (rectGap(rect, otherRect) < CLEARANCE.sfxBufferM) {
        issues.push({
          code: "SFX_BUFFER",
          severity: "warning",
          message: `Keep a ${CLEARANCE.sfxBufferM}m safety buffer around SFX / cold-spark positions.`,
          objectIds: [candidate.id, other.id],
        });
      }
    }
  }
  return issues;
}

/** Plan-wide spacing & clearance audit (side-panel checks, review summaries). */
export function validatePlanClearances(plan: DesignPlan): DesignIssue[] {
  const issues: DesignIssue[] = [];
  const push = (issue: DesignIssue) => {
    if (!issues.some((existing) => issueKey(existing) === issueKey(issue))) issues.push(issue);
  };
  const objects = (plan.objects || []).filter((o) => o.type !== "standing_area");

  // Aisles: width rules
  for (const aisle of plan.aisles || []) {
    const width = Math.min(Number(aisle.widthM) || Number(aisle.width) || 0, Number(aisle.width) || Number(aisle.widthM) || 0);
    const name = aisle.label || "aisle";
    if (width > 0 && width < CLEARANCE.accessibleAisleMinM) {
      push({
        code: "AISLE_TOO_NARROW",
        severity: "error",
        message: `${name} is ${width.toFixed(2)}m wide — below the ${CLEARANCE.accessibleAisleMinM}m accessible minimum. Widen it.`,
        objectIds: [aisle.id],
      });
    } else if (width > 0 && width < CLEARANCE.aisleMinM) {
      push({
        code: "AISLE_NARROW",
        severity: "warning",
        message: `${name} is ${width.toFixed(2)}m wide — plan at least ${CLEARANCE.aisleMinM}m for guest circulation.`,
        objectIds: [aisle.id],
      });
    } else if (/main|central|primary/i.test(aisle.label || "") && width < CLEARANCE.mainAisleMinM) {
      push({
        code: "MAIN_AISLE_NARROW",
        severity: "warning",
        message: `${name} is ${width.toFixed(2)}m wide — main aisles should be at least ${CLEARANCE.mainAisleMinM}m.`,
        objectIds: [aisle.id],
      });
    }
  }

  // Exits: clear zones + exit width
  for (const exit of plan.exits || []) {
    if (Number(exit.widthM) > 0 && Number(exit.widthM) < 0.9) {
      push({
        code: "EXIT_TOO_NARROW",
        severity: "warning",
        message: `${exit.label || "Exit"} is only ${exit.widthM}m wide. Confirm the required egress width with the venue.`,
        objectIds: [exit.id],
      });
    }
    for (const obj of objects) {
      if (!isMovableGuestBlocker(obj)) continue;
      if (rectsOverlap(exit.clearanceZone, footprintOfObject(obj))) {
        push({
          code: "EXIT_BLOCKED",
          severity: "error",
          message: `"${obj.label}" blocks the clearance zone of "${exit.label || "exit"}". Keep exits and their approach clear.`,
          objectIds: [obj.id, exit.id],
        });
      }
    }
  }

  // Objects blocking aisles / service lanes
  for (const aisle of plan.aisles || []) {
    const aisleRect: DesignRect = { x: aisle.x, y: aisle.y, width: aisle.width, depth: aisle.depth };
    for (const obj of objects) {
      if (obj.layer === "circulation") continue;
      if (!isMovableGuestBlocker(obj)) continue;
      // Low objects like dance floors may sit in open zones only; anything movable blocking is an issue.
      if (rectsOverlap(aisleRect, footprintOfObject(obj), -0.01)) {
        const catering = obj.layer === "catering";
        push({
          code: catering ? "SERVICE_LANE_BLOCKED" : "AISLE_BLOCKED",
          severity: "error",
          message: catering
            ? `"${obj.label}" sits in the ${aisle.label || "aisle"} — keep service routes and guest aisles clear.`
            : `"${obj.label}" blocks the ${aisle.label || "aisle"}.`,
          objectIds: [obj.id, aisle.id],
        });
      }
    }
  }

  // Pairwise clearances
  for (let i = 0; i < objects.length; i += 1) {
    const a = objects[i];
    const aRect = footprintOfObject(a);
    for (let j = i + 1; j < objects.length; j += 1) {
      const b = objects[j];
      const bRect = footprintOfObject(b);
      const gap = rectGap(aRect, bRect);

      // Table-to-table spacing (round/banquet tables and classroom tables)
      const aTable = /table/.test(a.type) && a.layer === "seating" && !/cocktail/.test(a.type);
      const bTable = /table/.test(b.type) && b.layer === "seating" && !/cocktail/.test(b.type);
      if (aTable && bTable && gap > 0 && gap < CLEARANCE.tableSpacingM - 0.05) {
        push({
          code: "TABLE_SPACING",
          severity: "warning",
          message: `"${a.label}" and "${b.label}" are ${gap.toFixed(2)}m apart — keep at least ${CLEARANCE.tableSpacingM}m between tables for chairs and service.`,
          objectIds: [a.id, b.id],
        });
      }

      const checkStageFront = (stageObj: DesignObject, stageRect: DesignRect, guestObj: DesignObject, guestRect: DesignRect) => {
        const zone: DesignRect = {
          x: stageRect.x,
          y: stageRect.y + stageRect.depth,
          width: stageRect.width,
          depth: CLEARANCE.stageFrontM,
        };
        if (rectsOverlap(guestRect, zone)) {
          push({
            code: "STAGE_FRONT_CLEARANCE",
            severity: "warning",
            message: `"${guestObj.label}" is within ${CLEARANCE.stageFrontM}m of the stage front. Keep a clear front zone for access and sightlines.`,
            objectIds: [guestObj.id, stageObj.id],
          });
        }
      };
      if (isMainStage(b) && !isStageExempt(a) && !isMainStage(a)) {
        checkStageFront(b, bRect, a, aRect);
      } else if (isMainStage(a) && !isStageExempt(b) && !isMainStage(b)) {
        checkStageFront(a, aRect, b, bRect);
      }

      if (isDanceFloor(b) && isSeatingOrGuestObject(a) && !isDanceFloor(a) && gap < CLEARANCE.danceFloorBufferM) {
        push({
          code: "DANCE_FLOOR_BUFFER",
          severity: "warning",
          message: `"${a.label}" is within ${CLEARANCE.danceFloorBufferM}m of the dance floor — add a buffer so dancers don't back into furniture.`,
          objectIds: [a.id, b.id],
        });
      } else if (isDanceFloor(a) && isSeatingOrGuestObject(b) && !isDanceFloor(b) && gap < CLEARANCE.danceFloorBufferM) {
        push({
          code: "DANCE_FLOOR_BUFFER",
          severity: "warning",
          message: `"${b.label}" is within ${CLEARANCE.danceFloorBufferM}m of the dance floor — add a buffer.`,
          objectIds: [a.id, b.id],
        });
      }

      if (isBuffet(a) && !isBuffet(b) && b.layer !== "catering" && !isStageExempt(b)) {
        const queue: DesignRect = {
          x: aRect.x - CLEARANCE.buffetSideClearM,
          y: aRect.y + aRect.depth,
          width: aRect.width + CLEARANCE.buffetSideClearM * 2,
          depth: CLEARANCE.buffetQueueDepthM,
        };
        if (rectsOverlap(bRect, queue)) {
          push({
            code: "BUFFET_QUEUE_CLEARANCE",
            severity: "warning",
            message: `"${b.label}" sits in the ${CLEARANCE.buffetQueueDepthM}m queue zone in front of "${a.label}".`,
            objectIds: [a.id, b.id],
          });
        }
      } else if (isBuffet(b) && !isBuffet(a) && a.layer !== "catering" && !isStageExempt(a)) {
        const queue: DesignRect = {
          x: bRect.x - CLEARANCE.buffetSideClearM,
          y: bRect.y + bRect.depth,
          width: bRect.width + CLEARANCE.buffetSideClearM * 2,
          depth: CLEARANCE.buffetQueueDepthM,
        };
        if (rectsOverlap(aRect, queue)) {
          push({
            code: "BUFFET_QUEUE_CLEARANCE",
            severity: "warning",
            message: `"${a.label}" sits in the ${CLEARANCE.buffetQueueDepthM}m queue zone in front of "${b.label}".`,
            objectIds: [a.id, b.id],
          });
        }
      }

      if (isGenerator(a) && (isTent(b) || isSeatingOrGuestObject(b) || isMainStage(b)) && gap < CLEARANCE.generatorSeparationM) {
        push({
          code: "GENERATOR_CLEARANCE",
          severity: "warning",
          message: `"${a.label}" is ${gap.toFixed(1)}m from "${b.label}" — keep generators at least ${CLEARANCE.generatorSeparationM}m from tents, stages and guest seating.`,
          objectIds: [a.id, b.id],
        });
      } else if (isGenerator(b) && (isTent(a) || isSeatingOrGuestObject(a) || isMainStage(a)) && gap < CLEARANCE.generatorSeparationM) {
        push({
          code: "GENERATOR_CLEARANCE",
          severity: "warning",
          message: `"${b.label}" is ${gap.toFixed(1)}m from "${a.label}" — keep generators at least ${CLEARANCE.generatorSeparationM}m from tents, stages and guest seating.`,
          objectIds: [a.id, b.id],
        });
      }

      if (
        (isSfx(a) && (isSeatingOrGuestObject(b) || b.layer === "seating")) ||
        (isSfx(b) && (isSeatingOrGuestObject(a) || a.layer === "seating"))
      ) {
        if (gap < CLEARANCE.sfxBufferM) {
          push({
            code: "SFX_BUFFER",
            severity: "warning",
            message: `Keep a ${CLEARANCE.sfxBufferM}m safety buffer between SFX effects and guest seating or tables.`,
            objectIds: [a.id, b.id],
          });
        }
      }
    }
  }

  // Perimeter clearance: large movable objects too close to walls (warning only)
  const W = plan.room.widthM;
  const L = plan.room.lengthM;
  for (const obj of objects) {
    if (!isMovableGuestBlocker(obj)) continue;
    if (obj.layer === "equipment" || obj.layer === "rigging" || obj.layer === "power") continue;
    const rect = footprintOfObject(obj);
    const nearWall = Math.min(rect.x, rect.y, W - (rect.x + rect.width), L - (rect.y + rect.depth));
    if (nearWall >= -0.01 && nearWall < CLEARANCE.perimeterClearM && Math.max(rect.width, rect.depth) >= 1.5) {
      const stillOk = /buffet|bar|registration|backdrop|led|wall|tent|flooring|deck|stage|exhibition|toilet|green_room|security/.test(obj.type);
      if (!stillOk) {
        push({
          code: "WALL_CLEARANCE",
          severity: "warning",
          message: `"${obj.label}" is very close to the room boundary — allow ${CLEARANCE.perimeterClearM}m+ for chairs, circulation and wall services.`,
          objectIds: [obj.id],
        });
      }
    }
  }

  return issues;
}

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

  issues.push(...clearanceIssuesForCandidate(plan, candidate, rect));

  const firstError = issues.find((issue) => issue.severity === "error");
  const firstWarning = issues.find((issue) => issue.severity === "warning");
  return {
    ok: !firstError,
    message: firstError
      ? firstError.message
      : firstWarning
        ? firstWarning.message
        : "Placement is clear.",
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
  const tables = plan.objects.filter(
    (o) => /table/.test(o.type) && !/cocktail|classroom/.test(o.type)
  ).length;
  const chairs = plan.objects.reduce((sum, o) => {
    if (o.type === "standing_area") return sum;
    const seats = Math.max(0, Number(o.metadata?.seats) || 0);
    if (seats <= 0) return sum;
    if (
      /table|chair_row|chiavari_row|banquet_chair_row|sofa/.test(o.type) ||
      o.layer === "seating"
    ) {
      return sum + seats;
    }
    return sum;
  }, 0);
  const clearanceIssues = validatePlanClearances(plan);
  const extraErrors = clearanceIssues.filter((issue) => issue.severity === "error").length;
  const extraWarnings = clearanceIssues.filter((issue) => issue.severity === "warning").length;
  return {
    objects: plan.objects.length,
    tables,
    seats: Math.max(plan.seatedCapacity || 0, chairs),
    guests: plan.guestCount,
    errors: (plan.validation?.errorCount ?? 0) + extraErrors,
    warnings: (plan.validation?.warningCount ?? 0) + extraWarnings,
  };
}
