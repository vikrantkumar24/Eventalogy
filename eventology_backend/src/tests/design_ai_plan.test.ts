/**
 * Phase 5A tests for AI venue brief parsing and planner helper validation.
 * These helpers are pure; no network or Firestore is touched.
 */

import {
  parseAiBriefResponse,
  sanitizePlannerHelpUpdates,
} from "../services/design/design_ai_plan_service";

describe("Design AI plan helpers (Phase 5A)", () => {
  it("parses a valid vision brief and clamps limits", () => {
    const parsed = parseAiBriefResponse(
      JSON.stringify({
        summary: "  Warm ivory and gold ballroom with soft drapery.  ",
        venueNotes: ["Tall windows", "Neutral walls", "x".repeat(400), "Fourth note", "Fifth note"],
        style: { paletteId: "emerald_gold", mood: "night" },
        suggestedPieces: [
          { type: "led_wall", placement: "near_stage", reason: "Backdrop" },
          { type: "floral_arch", placement: "near_entrance" },
          { type: "sofa_lounge", placement: "left" },
          { type: "lighting_truss", placement: "right" },
          { type: "round_table", placement: "center" },
          { type: "dj_booth", placement: "center" },
          { type: "bar_counter", placement: "center" },
        ],
      })
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.summary).toBe("Warm ivory and gold ballroom with soft drapery.");
    expect(parsed!.venueNotes).toHaveLength(4);
    expect(parsed!.venueNotes[2].length).toBeLessThanOrEqual(220);
    expect(parsed!.style).toEqual({ paletteId: "emerald_gold", mood: "night" });
    expect(parsed!.suggestedPieces.length).toBe(6);
    expect(parsed!.suggestedPieces[0]).toMatchObject({
      type: "led_wall",
      placement: "near_stage",
      reason: "Backdrop",
    });
  });

  it("rejects unknown palettes and invalid placements, and handles code fences", () => {
    const parsed = parseAiBriefResponse(
      "```json\n" +
        JSON.stringify({
          summary: "Bright hall",
          venueNotes: [],
          style: { paletteId: "neon_party", mood: "midnight" },
          suggestedPieces: [{ type: "podium", placement: "roof" }],
        }) +
        "\n```"
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.style).toBeUndefined();
    expect(parsed!.suggestedPieces).toEqual([
      { type: "podium", label: undefined, placement: undefined, reason: undefined },
    ]);
  });

  it("returns null for invalid or empty brief responses", () => {
    expect(parseAiBriefResponse("not json")).toBeNull();
    expect(parseAiBriefResponse(JSON.stringify({ summary: "" }))).toBeNull();
    expect(parseAiBriefResponse(JSON.stringify({ venueNotes: ["no summary"] }))).toBeNull();
  });

  it("validates planner helper updates against allowed fields and ranges", () => {
    const updates = sanitizePlannerHelpUpdates({
      title: "  Nikhil's Birthday  ",
      eventType: "birthday",
      guestCount: 120.8,
      layoutMode: "cabaret",
      widthM: 18.456,
      lengthM: 1,
      ceilingHeightM: 5.2,
      openSky: false,
      bogus: "ignored",
    });
    expect(updates).toEqual({
      title: "Nikhil's Birthday",
      eventType: "birthday",
      guestCount: 120,
      layoutMode: "cabaret",
      widthM: 18.46,
      ceilingHeightM: 5.2,
      openSky: false,
    });
    expect(sanitizePlannerHelpUpdates({ eventType: "rock_concert", layoutMode: "freeform" })).toEqual({});
  });
});
