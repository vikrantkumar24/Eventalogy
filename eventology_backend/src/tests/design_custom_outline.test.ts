/**
 * Phase 5C tests for custom straight-line room outlines, multi-space
 * normalization, inscribed layout rectangle and polygon containment validation.
 */

import {
  largestInscribedRect,
  normalizeCustomSpaces,
  polygonArea,
  rectInsidePolygon,
} from "../services/design/design_room_geometry";
import { DesignInputError, DesignPlan } from "../services/design/design_types";
import { generateDesignPlan, validateDesignPlan } from "../services/design/design_planner";

describe("Design custom room outlines (Phase 5C)", () => {
  const hexagon = [
    { x: 3, y: 0 },
    { x: 19, y: 0 },
    { x: 22, y: 6 },
    { x: 19, y: 16 },
    { x: 3, y: 16 },
    { x: 0, y: 6 },
  ];

  it("normalizes a valid custom polygon space and reports area", () => {
    const spaces = normalizeCustomSpaces(
      [{ id: "hall-1", label: "Main hall", kind: "indoor", points: hexagon }],
      22,
      16
    );
    expect(spaces).toHaveLength(1);
    expect(spaces[0].label).toBe("Main hall");
    expect(spaces[0].kind).toBe("indoor");
    expect(spaces[0].points).toHaveLength(6);
    expect(polygonArea(spaces[0].points)).toBeGreaterThan(250);
  });

  it("supports multiple non-overlapping halls and outdoor boundaries", () => {
    const spaces = normalizeCustomSpaces(
      [
        { label: "Indoor hall", kind: "indoor", points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 12 }, { x: 0, y: 12 }] },
        { label: "Outdoor lawn", kind: "outdoor", points: [{ x: 11, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 12 }, { x: 11, y: 12 }] },
      ],
      22,
      14
    );
    expect(spaces).toHaveLength(2);
    expect(spaces[1].kind).toBe("outdoor");
    expect(spaces[0].id).toBe("space-1");
  });

  it("rejects self-intersecting, overlapping, too-small and out-of-bounds outlines", () => {
    const bad = (spaces: any[], w = 20, l = 14) => {
      try {
        normalizeCustomSpaces(spaces, w, l);
        return null;
      } catch (err) {
        return err as DesignInputError;
      }
    };
    // Bow-tie / crossed lines.
    const crossed = bad([
      { points: [{ x: 1, y: 1 }, { x: 8, y: 8 }, { x: 8, y: 1 }, { x: 1, y: 8 }] },
    ]);
    expect(crossed?.code).toBe("ROOM_OUTLINE_SELF_INTERSECT");
    // Two spaces overlapping in the middle.
    const overlap = bad([
      { points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }] },
      { points: [{ x: 5, y: 5 }, { x: 15, y: 5 }, { x: 15, y: 12 }, { x: 5, y: 12 }] },
    ]);
    expect(overlap?.code).toBe("ROOM_OUTLINE_OVERLAP");
    // Only two dots.
    const few = bad([{ points: [{ x: 0, y: 0 }, { x: 5, y: 5 }] }]);
    expect(few?.code).toBe("ROOM_OUTLINE_TOO_FEW_POINTS");
    // Dot outside entered room bounds.
    const outside = bad([
      { points: [{ x: 0, y: 0 }, { x: 25, y: 0 }, { x: 25, y: 10 }, { x: 0, y: 10 }] },
    ]);
    expect(outside?.code).toBe("ROOM_OUTLINE_OUT_OF_BOUNDS");
  });

  it("finds a rectangle that fits inside an angled polygon", () => {
    const rect = largestInscribedRect(hexagon);
    expect(rect).not.toBeNull();
    expect(rect!.width).toBeGreaterThanOrEqual(12);
    expect(rect!.depth).toBeGreaterThanOrEqual(10);
    expect(rectInsidePolygon(rect!, hexagon)).toBe(true);
    expect(rectInsidePolygon({ x: 20, y: 0, width: 2, depth: 2 }, hexagon)).toBe(false);
  });

  it("flags objects outside all custom spaces while allowing objects inside a second hall", () => {
    const base = generateDesignPlan({
      eventType: "wedding",
      guestCount: 40,
      room: { lengthM: 12, widthM: 20 },
    });
    const spaces = normalizeCustomSpaces(
      [
        { id: "hall", label: "Hall", kind: "indoor", points: [{ x: 0, y: 0 }, { x: 9, y: 0 }, { x: 9, y: 10 }, { x: 0, y: 10 }] },
        { id: "lawn", label: "Lawn", kind: "outdoor", points: [{ x: 10, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 12 }, { x: 10, y: 12 }] },
      ],
      20,
      12
    );
    const customPlan: DesignPlan = {
      ...base,
      room: { ...base.room, widthM: 20, lengthM: 12, shape: "custom", spaces, areaM2: 9 * 10 + 10 * 12 },
      exits: [],
      aisles: [],
      objects: [
        { ...base.objects[0], id: "inside-hall", label: "Inside hall", x: 4.5, y: 4, width: 2, depth: 2 },
        { ...base.objects[0], id: "inside-lawn", label: "Inside lawn", x: 15, y: 6, width: 2, depth: 2 },
        { ...base.objects[0], id: "outside", label: "Outside", x: 9.8, y: 11.2, width: 1, depth: 1 },
      ],
    };
    const validation = validateDesignPlan(customPlan);
    const outsideIssues = validation.issues.filter((i) => i.code === "OUTSIDE_ROOM_OUTLINE");
    expect(outsideIssues.some((i) => i.objectIds?.includes("inside-hall"))).toBe(false);
    expect(outsideIssues.some((i) => i.objectIds?.includes("inside-lawn"))).toBe(false);
    expect(outsideIssues.some((i) => i.objectIds?.includes("outside"))).toBe(true);
  });
});
