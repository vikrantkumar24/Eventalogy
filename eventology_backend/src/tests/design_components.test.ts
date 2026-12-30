/**
 * Phase 5B tests for custom component spec parsing/validation.
 * Pure helpers only; no network or Firestore is touched.
 */

import {
  layerForCategory,
  parseComponentResponse,
} from "../services/design/design_components_service";

describe("Design custom component helpers (Phase 5B)", () => {
  it("parses a valid primitive component and lifts it onto the floor", () => {
    const parsed = parseComponentResponse(
      JSON.stringify({
        reply: "Created a custom arc sofa.",
        name: "  Arc Lounge Sofa  ",
        category: "seating",
        description: "Curved sofa with brass frame",
        widthM: 2.4,
        depthM: 1.0,
        heightM: 0.9,
        parts: [
          { shape: "box", x: 0, y: 0, z: 0, width: 2.2, height: 0.35, depth: 0.85, color: "#8a5a3c", roughness: 0.6 },
          { shape: "cylinder", x: -1.05, y: 0.6, z: 0.3, width: 0.08, height: 0.6, depth: 0.08, color: "bad", metalness: 2 },
          { shape: "cone", x: 1.1, y: 0.2, z: 0.2, width: 0.2, height: 0.4, depth: 0.2 },
        ],
      })
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.name).toBe("Arc Lounge Sofa");
    expect(parsed!.category).toBe("Seating");
    expect(parsed!.widthM).toBeGreaterThanOrEqual(2.3);
    expect(parsed!.depthM).toBeGreaterThanOrEqual(0.95);
    expect(parsed!.heightM).toBeGreaterThanOrEqual(0.9);
    expect(parsed!.parts).toHaveLength(3);
    // Lowest point of the base box was lifted to touch the floor (y = height / 2).
    const base = parsed!.parts[0];
    expect(base.y - base.height / 2).toBeCloseTo(0, 1);
    // Invalid colour falls back to a hex palette colour and metalness is clamped.
    expect(parsed!.parts[1].color).toMatch(/^#[0-9a-f]{6}$/);
    expect(parsed!.parts[1].metalness).toBe(1);
    expect(parsed!.parts[2].color).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("drops invalid shapes and rejects empty/invalid responses", () => {
    const parsed = parseComponentResponse(
      JSON.stringify({
        name: "Test",
        reply: "ok",
        widthM: 1,
        depthM: 1,
        heightM: 1,
        parts: [
          { shape: "pyramid", x: 0, y: 0.5, z: 0, width: 1, height: 1, depth: 1 },
          { shape: "box", x: 0, y: 0.5, z: 0, width: 0.5, height: 1, depth: 0.5, color: "#abc" },
        ],
      })
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.parts).toHaveLength(1);
    expect(parsed!.parts[0].color).toBe("#aabbcc");
    expect(parseComponentResponse("not json")).toBeNull();
    expect(parseComponentResponse(JSON.stringify({ parts: [] }))).toBeNull();
  });

  it("maps categories to plan layers and clamps the part count", () => {
    expect(layerForCategory("Seating")).toBe("seating");
    expect(layerForCategory("Tables")).toBe("seating");
    expect(layerForCategory("Lighting")).toBe("equipment");
    expect(layerForCategory("Catering")).toBe("catering");
    expect(layerForCategory("Stage")).toBe("stage");
    expect(layerForCategory("Other")).toBe("decor");
    const many = Array.from({ length: 40 }, (_, i) => ({
      shape: "box",
      x: (i % 5) * 0.2 - 0.4,
      y: 0.5,
      z: 0,
      width: 0.2,
      height: 1,
      depth: 0.2,
      color: "#d6b25e",
    }));
    const parsed = parseComponentResponse(
      JSON.stringify({ name: "Tall stack", widthM: 1, depthM: 1, heightM: 2, parts: many })
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.parts).toHaveLength(28);
  });
});
