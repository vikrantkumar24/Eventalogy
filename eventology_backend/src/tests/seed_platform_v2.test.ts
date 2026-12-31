/**
 * Platform V2 seed script tests (31 Dec 2026): dry-run is read/write free,
 * --apply adds only missing categories and preserves existing/inactive docs
 * and admin-configured planning fees.
 */

import { createFirestoreMock } from "./helpers/firestore_mock";

const mockFs = createFirestoreMock();

jest.mock("../config/firebase", () => ({
  get db() {
    return mockFs.db;
  },
}));

import {
  PLATFORM_V2_CATEGORIES,
  seedPlatformV2,
} from "../scripts/seedPlatformV2";
import { DEFAULT_PLANNING_FEES } from "../services/planning_fee_service";

describe("seedPlatformV2", () => {
  beforeEach(() => {
    mockFs.reset();
    jest.restoreAllMocks();
  });

  it("dry-run (default) performs no Firestore reads or writes", async () => {
    const collectionSpy = jest.spyOn(mockFs.db, "collection");
    const report = await seedPlatformV2({ apply: false });
    expect(collectionSpy).not.toHaveBeenCalled();
    expect(report.applied).toBe(false);
    expect(report.categories).toHaveLength(4);
    expect(report.categories.every((c) => c.action === "would_create")).toBe(true);
    expect(report.planningFees.action).toBe("would_create");
    expect(report.planningFees.tiers).toEqual(DEFAULT_PLANNING_FEES);
    expect(Object.keys(mockFs.store)).toHaveLength(0);
  });

  it("--apply adds the 4 missing VL-01 categories as active and seeds planning fee defaults", async () => {
    const report = await seedPlatformV2({ apply: true });
    expect(report.applied).toBe(true);
    expect(report.categories.map((c) => c.action)).toEqual(["created", "created", "created", "created"]);
    expect(report.planningFees.action).toBe("created");

    const ids = PLATFORM_V2_CATEGORIES.map((c) => c.categoryId);
    expect(ids).toEqual([
      "cat_legal_licensing",
      "cat_digital_marketing",
      "cat_props_costumes",
      "cat_sfx_fireworks",
    ]);
    for (const cat of PLATFORM_V2_CATEGORIES) {
      expect(mockFs.get("categories", cat.categoryId)).toMatchObject({
        categoryId: cat.categoryId,
        name: cat.name,
        active: true,
        source: "platform_v2_seed",
      });
    }
    expect(mockFs.get("config", "planning_fees")?.tiers).toEqual({
      tier_1: { planningFee: 4999, threeDMode: "none" },
      tier_2: { planningFee: 9999, threeDMode: "optional" },
      tier_3: { planningFee: 19999, threeDMode: "included" },
    });

    // Re-running is idempotent: nothing overwritten, actions report exists.
    const second = await seedPlatformV2({ apply: true });
    expect(second.categories.every((c) => c.action === "exists")).toBe(true);
    expect(second.planningFees.action).toBe("exists");
  });

  it("never touches existing or inactive categories and preserves admin-configured planning fees", async () => {
    // Existing inactive legacy category must stay untouched.
    mockFs.seed("categories", "cat_legal_licensing", {
      categoryId: "cat_legal_licensing",
      name: "Old Legal Category",
      active: false,
      mergedInto: "cat_other",
      legacy: true,
    });
    mockFs.seed("categories", "cat_digital_marketing", {
      categoryId: "cat_digital_marketing",
      name: "Digital Marketing",
      active: true,
      custom: "keep-me",
    });
    mockFs.seed("config", "planning_fees", {
      configId: "planning_fees",
      tiers: {
        tier_1: { planningFee: 7777, threeDMode: "included" },
      },
      customField: "preserve",
    });

    const report = await seedPlatformV2({ apply: true });
    const byId = Object.fromEntries(report.categories.map((c) => [c.categoryId, c.action]));
    expect(byId.cat_legal_licensing).toBe("exists");
    expect(byId.cat_digital_marketing).toBe("exists");
    expect(byId.cat_props_costumes).toBe("created");
    expect(byId.cat_sfx_fireworks).toBe("created");

    // Existing inactive category untouched.
    expect(mockFs.get("categories", "cat_legal_licensing")).toMatchObject({
      name: "Old Legal Category",
      active: false,
      legacy: true,
    });
    // Existing active category untouched.
    expect(mockFs.get("categories", "cat_digital_marketing")).toMatchObject({
      custom: "keep-me",
      active: true,
    });
    // Newly added categories exist and are active.
    expect(mockFs.get("categories", "cat_props_costumes")).toMatchObject({ name: "Props & Costumes", active: true });
    expect(mockFs.get("categories", "cat_sfx_fireworks")).toMatchObject({ name: "SFX & Fireworks", active: true });

    // Admin-configured fees preserved; missing tiers merged with defaults.
    expect(report.planningFees.action).toBe("merged");
    const config = mockFs.get("config", "planning_fees")!;
    expect(config.customField).toBe("preserve");
    expect(config.tiers.tier_1).toEqual({ planningFee: 7777, threeDMode: "included" });
    expect(config.tiers.tier_2).toEqual({ planningFee: 9999, threeDMode: "optional" });
    expect(config.tiers.tier_3).toEqual({ planningFee: 19999, threeDMode: "included" });
  });
});
