/**
 * 3D Design Component Catalog tests (1 Jan 2027).
 * Covers normalization/validation, seed dry-run + idempotent apply + merge,
 * public catalog endpoints (active only, filters, cache headers), admin CRUD
 * auth (401/403/200/201/400/404/409) and soft deactivate. Uses the in-memory
 * Firestore mock; no live Firestore reads or writes.
 */

import express from "express";
import http from "http";
import axios from "axios";
import { createFirestoreMock } from "./helpers/firestore_mock";

const mockFs = createFirestoreMock();

jest.mock("../config/firebase", () => ({
  get db() {
    return mockFs.db;
  },
}));

let mockUser: any = null;
jest.mock("../middleware/auth", () => ({
  verifyFirebaseToken: function verifyFirebaseToken(req: any, _res: any, next: any) {
    if (mockUser) req.user = mockUser;
    next();
  },
}));

import {
  DESIGN_COMPONENTS_COLLECTION,
  computeFootprintM2,
  getCatalogComponent,
  normalizeStoredComponent,
  validateComponentInput,
} from "../services/design/design_component_catalog_service";
import {
  DESIGN_COMPONENT_SPECS,
  getDesignComponentSeeds,
  seedDesignComponents,
} from "../scripts/seedDesignComponents";
import { publicRouter } from "../api/public_routes";
import { designComponentAdminRouter } from "../api/design_component_admin_routes";

const ADMIN = { uid: "admin_1", role: "admin", email: "admin@example.com" };
const NORMAL_USER = { uid: "user_1", role: "user", email: "user@example.com" };

describe("Design component normalization + validation", () => {
  it("computes footprintM2 as circle area for rounds/cylinders and rectangle otherwise", () => {
    expect(computeFootprintM2("round_table", 1.52, 1.52)).toBeCloseTo(1.815, 3);
    expect(computeFootprintM2("round_table", 1.83, 1.83)).toBeCloseTo(2.63, 2);
    expect(computeFootprintM2("cylinder", 0.4, 0.4)).toBeCloseTo(0.13, 2);
    expect(computeFootprintM2("rect_table", 2.44, 0.76)).toBeCloseTo(1.85, 2);
    expect(computeFootprintM2("truss_bar", 3.0, 0.29)).toBeCloseTo(0.87, 2);
  });

  it("normalizes a valid input with defaults derived from category and geometry kind", () => {
    const { component, errors } = validateComponentInput({
      componentId: "  Table.Test-01 ",
      name: "  Test   Round   Table ",
      category: "TABLE",
      widthM: "1.52",
      depthM: 1.52,
      heightM: 0.76,
      geometry: { kind: "round_table", params: { seats: 8, diameterM: 1.52 } },
      tags: ["Banquet", "round", "banquet", "  "],
      material: { color: "#ABC" },
    });
    expect(errors).toEqual([]);
    expect(component).not.toBeNull();
    expect(component!.componentId).toBe("table.test-01");
    expect(component!.name).toBe("Test Round Table");
    expect(component!.category).toBe("table");
    expect(component!.layer).toBe("seating");
    expect(component!.widthM).toBe(1.52);
    expect(component!.footprintM2).toBeCloseTo(1.815, 3);
    expect(component!.geometry).toEqual({ kind: "round_table", params: { seats: 8, diameterM: 1.52 } });
    expect(component!.material).toEqual({ color: "#aabbcc", metalness: 0, roughness: 0.7, opacity: 1 });
    expect(component!.tags).toEqual(["banquet", "round"]);
    expect(component!.symbol).toBe("SYM-TABLE-R");
    expect(component!.has3D).toBe(true);
    expect(component!.has2D).toBe(true);
    expect(component!.active).toBe(true);
    expect(component!.version).toBe(1);
    expect(component!.source).toBe("custom");
  });

  it("derives layer from category when omitted and rejects unknown values", () => {
    const ok = validateComponentInput({
      componentId: "led.wall.test", name: "Test LED", category: "led",
      widthM: 4, depthM: 0.1, heightM: 2.25, geometry: { kind: "led_wall" },
    });
    expect(ok.errors).toEqual([]);
    expect(ok.component!.layer).toBe("av");
    expect(ok.component!.symbol).toBe("SYM-LEDW");

    const bad = validateComponentInput({
      componentId: "x", name: "A", category: "spaceship", layer: "orbit",
      widthM: 1, depthM: 1, heightM: 1, geometry: { kind: "led_wall" },
    });
    const fields = bad.errors.map((e) => e.field);
    expect(fields).toEqual(expect.arrayContaining(["componentId", "name", "category", "layer"]));
    expect(bad.component).toBeNull();
  });

  it("rejects invalid dimensions, geometry, material and tags", () => {
    const bad = validateComponentInput({
      componentId: "bad.component.1",
      name: "Bad Component",
      category: "table",
      widthM: 0,
      depthM: -2,
      heightM: 120,
      geometry: { kind: "spaceship", params: [] },
      material: { color: "gold", metalness: 2, roughness: -1, opacity: 5 },
      tags: "banquet",
      symbol: "bad symbol!",
      has3D: "yes",
      active: "no",
      version: 1.5,
      source: "magic",
    });
    expect(bad.component).toBeNull();
    const fields = bad.errors.map((e) => e.field);
    expect(fields).toEqual(
      expect.arrayContaining([
        "widthM", "depthM", "heightM", "geometry.kind", "geometry.params",
        "material.color", "material.metalness", "material.roughness", "material.opacity",
        "tags", "symbol", "has3D", "active", "version", "source",
      ])
    );

    const missing = validateComponentInput({
      componentId: "no.dims", name: "No dims", category: "stage", geometry: { kind: "stage" },
    });
    expect(missing.errors.map((e) => e.field)).toEqual(
      expect.arrayContaining(["widthM", "depthM", "heightM"])
    );
    expect(validateComponentInput(null).errors[0].field).toBe("body");
  });

  it("keeps componentId immutable on update and supports inactive deactivationReason", () => {
    const existing = {
      componentId: "table.round.60",
      createdAt: "2027-01-01T00:00:00.000Z",
      updatedAt: "2027-01-01T00:00:00.000Z",
    };
    const renamed = validateComponentInput(
      {
        componentId: "table.round.61", name: "Renamed", category: "table",
        widthM: 1.52, depthM: 1.52, heightM: 0.76, geometry: { kind: "round_table" },
      },
      existing as any
    );
    expect(renamed.component).toBeNull();
    expect(renamed.errors.map((e) => e.field)).toContain("componentId");

    const inactive = validateComponentInput(
      {
        componentId: "table.round.60", name: "Inactive Table", category: "table",
        widthM: 1.52, depthM: 1.52, heightM: 0.76, geometry: { kind: "round_table" },
        active: false, deactivationReason: "retired model",
      },
      existing as any
    );
    expect(inactive.errors).toEqual([]);
    expect(inactive.component!.active).toBe(false);
    expect(inactive.component!.deactivationReason).toBe("retired model");
    expect(inactive.component!.createdAt).toBe(existing.createdAt);
  });

  it("normalizes legacy/partial stored docs without throwing", () => {
    const legacy = normalizeStoredComponent("legacy.doc", {
      name: "Legacy Round",
      widthM: 1.83,
      depthM: 1.83,
      heightM: 0.76,
      geometry: { kind: "round_table" },
      active: false,
      deactivationReason: "old",
    });
    expect(legacy.componentId).toBe("legacy.doc");
    expect(legacy.category).toBe("other");
    expect(legacy.footprintM2).toBeCloseTo(2.63, 2);
    expect(legacy.material.color).toBe("#c9c2b6");
    expect(legacy.active).toBe(false);
    expect(legacy.deactivationReason).toBe("old");
    expect(legacy.has3D).toBe(true);
    expect(legacy.source).toBe("official_catalog");
    expect(legacy.createdAt).toBe(new Date(0).toISOString());
  });
});

describe("Design component seed catalog", () => {
  it("validates 65+ official components with realistic research dimensions", () => {
    const seeds = getDesignComponentSeeds();
    expect(seeds.length).toBe(DESIGN_COMPONENT_SPECS.length);
    expect(seeds.length).toBeGreaterThanOrEqual(65);
    for (const seed of seeds) {
      expect(seed.active).toBe(true);
      expect(seed.has3D).toBe(true);
      expect(seed.has2D).toBe(true);
      expect(seed.source).toBe("official_catalog");
      expect(seed.widthM).toBeGreaterThan(0);
      expect(seed.footprintM2).toBeGreaterThan(0);
      expect(seed.geometry.kind).toBeTruthy();
    }

    const byId = new Map(seeds.map((s) => [s.componentId, s]));
    // Round tables: 48" = 1.22 m, 60" = 1.52 m, 72" = 1.83 m, 84" = 2.13 m.
    expect(byId.get("table.round.48")!.widthM).toBe(1.22);
    expect(byId.get("table.round.60")!.widthM).toBe(1.52);
    expect(byId.get("table.round.60")!.geometry.params.seats).toBe(8);
    expect(byId.get("table.round.72")!.widthM).toBe(1.83);
    expect(byId.get("table.round.72")!.geometry.params.seats).toBe(10);
    expect(byId.get("table.round.84")!.widthM).toBe(2.13);
    expect(byId.get("table.seminar.8ft")!.depthM).toBe(0.46);
    expect(byId.get("table.cocktail.30")!.heightM).toBe(1.07);
    // Stage decks & truss segments.
    expect(byId.get("stage.deck.4x4")!.widthM).toBe(1.22);
    expect(byId.get("stage.deck.4x8")!.depthM).toBe(2.44);
    expect(byId.get("truss.f34.3m")!.geometry.params.lengthM).toBe(3.0);
    expect(byId.get("truss.f34.3m")!.depthM).toBe(0.29);
    // Tents, generators, toilets, LED wall from the research library.
    expect(byId.get("tent.hangar.20x30")!.geometry.params.areaM2).toBe(600);
    expect(byId.get("generator.100kva")!.geometry.params.kva).toBe(100);
    expect(byId.get("toilet.ada")!.geometry.params.turningCircleM).toBe(1.52);
    expect(byId.get("led.wall.6x3")!.widthM).toBe(6);
    expect(byId.get("sfx.coldspark")!.geometry.params.safetyRadiusM).toBe(3.0);
  });

  it("covers every required category of component", () => {
    const seeds = getDesignComponentSeeds();
    const ids = new Set(seeds.map((s) => s.componentId));
    const requiredIds = [
      "table.round.60", "table.round.72", "table.rect.6ft", "table.seminar.6ft", "table.cocktail.30",
      "chair.chiavari", "chair.banquet", "chair.crossback", "sofa.2", "lounge.cluster",
      "stage.deck.4x4", "stage.riser.0.2", "stage.ramp.1.2x2.4", "stage.runway.2.4x12",
      "truss.f34.3m", "truss.tower.6m", "truss.arch.6m", "truss.goalpost.8m",
      "led.wall.6x3", "screen.projection.6x3.4", "projector.laser.10k",
      "lighting.par", "lighting.movinghead", "lighting.followspot", "lighting.chandelier.1m", "lighting.blinder.4lite",
      "speaker.linearray.hang.8", "speaker.point.top.15", "speaker.sub.18", "microphone.wireless",
      "monitor.stage.wedge", "mixer.audio.digital.32", "mixer.dj.console",
      "generator.100kva", "distro.63a", "cable.ramp.1m",
      "toilet.standard", "toilet.ada",
      "tent.hangar.20x30", "tent.pagoda.6", "tent.shamiana.30",
      "cooler.air.2t", "fan.misting", "heater.patio",
      "mandap.4.5", "arch.entry.floral", "backdrop.floral.3x2.4", "entry.gate.6m",
      "floral.pillar.1.6", "centerpiece.table.round", "walkway.aisle.1.5x6", "photo.booth.backdrop",
      "buffet.table.8ft", "live.counter.2.4", "dessert.cart", "bar.straight.8ft",
      "registration.table.6ft", "firstaid.post", "security.post", "barricade.crowd.2m",
      "sfx.haze", "sfx.co2.jet", "sfx.confetti", "food.stall.3x3", "dancefloor.6x6",
      "greenroom.small.3x4", "signage.welcome", "planter.tall.1.8",
    ];
    const missing = requiredIds.filter((id) => !ids.has(id));
    expect(missing).toEqual([]);
    const categories = new Set(seeds.map((s) => s.category));
    for (const cat of ["seating", "table", "stage", "truss", "lighting", "sound", "led", "power", "tent", "venue", "decor", "catering", "sanitation", "security", "av", "sfx", "photo", "registration", "barricade", "furniture"]) {
      expect(categories.has(cat as any)).toBe(true);
    }
  });

  it("dry-run validates all specs without touching Firestore", async () => {
    const report = await seedDesignComponents({ apply: false });
    expect(report.apply).toBe(false);
    expect(report.applied).toBe(false);
    expect(report.total).toBe(getDesignComponentSeeds().length);
    expect(report.summary.wouldCreate).toBe(report.total);
    expect(report.summary.created).toBe(0);
    expect(report.components.every((c) => c.action === "would_create")).toBe(true);
    expect(mockFs.all(DESIGN_COMPONENTS_COLLECTION)).toHaveLength(0);
  });

  it("--apply creates all components, is idempotent, and merges only missing fields", async () => {
    mockFs.reset();
    const first = await seedDesignComponents({ apply: true });
    const total = first.total;
    expect(first.applied).toBe(true);
    expect(first.summary.created).toBe(total);
    expect(first.summary.merged).toBe(0);
    expect(mockFs.all(DESIGN_COMPONENTS_COLLECTION)).toHaveLength(total);
    const stored = mockFs.get(DESIGN_COMPONENTS_COLLECTION, "table.round.60");
    expect(stored.name).toBe("60 in (5 ft) Round Banquet Table");
    expect(stored.createdAt).toBe(stored.updatedAt);

    const second = await seedDesignComponents({ apply: true });
    expect(second.summary.created).toBe(0);
    expect(second.summary.merged).toBe(0);
    expect(second.summary.unchanged).toBe(total);
    expect(mockFs.get(DESIGN_COMPONENTS_COLLECTION, "table.round.60")).toEqual(stored);

    // Admin edits are preserved; only missing fields are merged back.
    const edited: any = { ...mockFs.get(DESIGN_COMPONENTS_COLLECTION, "table.round.72") };
    edited.name = "Admin Renamed 72 Round";
    edited.active = false;
    delete edited.material;
    delete edited.geometry.params.clothDropM;
    mockFs.seed(DESIGN_COMPONENTS_COLLECTION, "table.round.72", edited);

    const third = await seedDesignComponents({ apply: true });
    expect(third.summary.created).toBe(0);
    expect(third.summary.merged).toBe(1);
    expect(third.summary.unchanged).toBe(total - 1);
    const merged = mockFs.get(DESIGN_COMPONENTS_COLLECTION, "table.round.72");
    expect(merged.name).toBe("Admin Renamed 72 Round");
    expect(merged.active).toBe(false);
    expect(merged.material).toEqual({ color: "#f3ede2", metalness: 0, roughness: 0.88, opacity: 1 });
    expect(merged.geometry.params.clothDropM).toBe(0.76);
    expect(merged.geometry.params.seats).toBe(10);
  });
});

describe("Design component catalog HTTP routes", () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use("/api/public", publicRouter);
    app.use("/api/admin/components", designComponentAdminRouter);
    server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    baseUrl = `http://127.0.0.1:${(server.address() as any).port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(async () => {
    mockFs.reset();
    mockUser = null;
    await seedDesignComponents({ apply: true });
  });

  const newCustomBody = () => ({
    componentId: "custom.signage.led",
    name: "Custom LED Signage 1.5 m",
    category: "decor",
    widthM: 1.5,
    depthM: 0.3,
    heightM: 1.2,
    geometry: { kind: "signage", params: { style: "led", doubleSided: true } },
    material: { color: "#222222", metalness: 0.3, roughness: 0.4 },
    tags: ["Custom", "LED", "signage"],
    symbol: "SYM-LEDW",
  });

  it("serves the public catalog (active only) with filters, categories and cache headers", async () => {
    const res = await axios.get(`${baseUrl}/api/public/components/catalog`);
    expect(res.status).toBe(200);
    expect(res.data.success).toBe(true);
    expect(res.data.total).toBe(getDesignComponentSeeds().length);
    expect(res.data.components).toHaveLength(res.data.total);
    expect(res.data.categories).toEqual(
      expect.arrayContaining(["seating", "table", "stage", "truss", "lighting", "sound", "led", "power", "tent", "decor", "catering", "sanitation", "security", "sfx"])
    );
    expect(res.headers["cache-control"]).toContain("public");
    expect(res.headers["cache-control"]).toContain("max-age=120");

    const tables = await axios.get(`${baseUrl}/api/public/components/catalog?category=table`);
    expect(tables.data.success).toBe(true);
    expect(tables.data.total).toBeGreaterThanOrEqual(18);
    expect(tables.data.components.every((c: any) => c.category === "table")).toBe(true);
    // Category chips list stays complete when a category filter is applied.
    expect(tables.data.categories.length).toBeGreaterThanOrEqual(15);

    const search = await axios.get(`${baseUrl}/api/public/components/catalog?q=chiavari`);
    expect(search.data.total).toBe(1);
    expect(search.data.components[0].componentId).toBe("chair.chiavari");

    const seatsSearch = await axios.get(`${baseUrl}/api/public/components/catalog?q=8-seat`);
    expect(seatsSearch.data.components.map((c: any) => c.componentId)).toContain("table.round.60");

    const limited = await axios.get(`${baseUrl}/api/public/components/catalog?limit=5`);
    expect(limited.data.components).toHaveLength(5);
    expect(limited.data.total).toBe(getDesignComponentSeeds().length);

    const unknownCategory = await axios.get(`${baseUrl}/api/public/components/catalog?category=moon_base`);
    expect(unknownCategory.data.components).toEqual([]);
    expect(unknownCategory.data.total).toBe(0);
  });

  it("serves a single active component and 404s for inactive or missing ones", async () => {
    const res = await axios.get(`${baseUrl}/api/public/components/catalog/table.round.72`);
    expect(res.status).toBe(200);
    expect(res.data.success).toBe(true);
    expect(res.data.component).toMatchObject({
      componentId: "table.round.72",
      category: "table",
      widthM: 1.83,
      heightM: 0.76,
      active: true,
      has3D: true,
      has2D: true,
      source: "official_catalog",
    });
    expect(res.data.component.geometry.kind).toBe("round_table");
    expect(res.data.component.geometry.params.seats).toBe(10);
    expect(res.data.component.footprintM2).toBeCloseTo(2.63, 2);
    expect(res.headers["cache-control"]).toContain("max-age=120");

    const missing = await axios.get(`${baseUrl}/api/public/components/catalog/no.such.component`).catch((e) => e);
    expect(missing.response.status).toBe(404);
    expect(missing.response.data.code).toBe("COMPONENT_NOT_FOUND");

    // Deactivated components disappear from public list/detail.
    mockFs.seed(DESIGN_COMPONENTS_COLLECTION, "chair.chiavari", {
      ...mockFs.get(DESIGN_COMPONENTS_COLLECTION, "chair.chiavari"),
      active: false,
    });
    const inactiveDetail = await axios.get(`${baseUrl}/api/public/components/catalog/chair.chiavari`).catch((e) => e);
    expect(inactiveDetail.response.status).toBe(404);
    const list = await axios.get(`${baseUrl}/api/public/components/catalog?includeInactive=true`);
    expect(list.data.components.some((c: any) => c.componentId === "chair.chiavari")).toBe(false);
    expect(list.data.total).toBe(getDesignComponentSeeds().length - 1);
  });

  it("protects admin routes: 401 without user, 403 for non-admin, 200 for admin", async () => {
    mockUser = null;
    const noAuth = await axios.get(`${baseUrl}/api/admin/components`).catch((e) => e);
    expect(noAuth.response.status).toBe(401);
    const noAuthPost = await axios.post(`${baseUrl}/api/admin/components`, newCustomBody()).catch((e) => e);
    expect(noAuthPost.response.status).toBe(401);

    mockUser = NORMAL_USER;
    const forbiddenList = await axios.get(`${baseUrl}/api/admin/components`).catch((e) => e);
    expect(forbiddenList.response.status).toBe(403);
    expect(forbiddenList.response.data.code).toBe("ADMIN_REQUIRED");
    const forbiddenCreate = await axios.post(`${baseUrl}/api/admin/components`, newCustomBody()).catch((e) => e);
    expect(forbiddenCreate.response.status).toBe(403);
    const forbiddenUpdate = await axios.put(`${baseUrl}/api/admin/components/table.round.60`, { name: "Hacked" }).catch((e) => e);
    expect(forbiddenUpdate.response.status).toBe(403);
    const forbiddenDelete = await axios.delete(`${baseUrl}/api/admin/components/chair.chiavari`).catch((e) => e);
    expect(forbiddenDelete.response.status).toBe(403);
    expect(mockFs.get(DESIGN_COMPONENTS_COLLECTION, "custom.signage.led")).toBeUndefined();

    mockUser = ADMIN;
    const list = await axios.get(`${baseUrl}/api/admin/components`);
    expect(list.status).toBe(200);
    expect(list.data.success).toBe(true);
    expect(list.data.total).toBe(getDesignComponentSeeds().length);
    expect(list.data.components.every((c: any) => c.active === true)).toBe(true);
  });

  it("validates admin create payloads and blocks duplicate componentIds", async () => {
    mockUser = ADMIN;
    const invalid = await axios.post(`${baseUrl}/api/admin/components`, {
      componentId: "Bad Id!",
      name: "X",
      category: "not-a-category",
      widthM: -1,
      depthM: 0,
      heightM: 999,
      geometry: { kind: "nope" },
      material: { color: "red", metalness: 5 },
    }).catch((e) => e);
    expect(invalid.response.status).toBe(400);
    expect(invalid.response.data.success).toBe(false);
    expect(invalid.response.data.code).toBe("COMPONENT_VALIDATION_FAILED");
    const errorFields = invalid.response.data.errors.map((e: any) => e.field);
    expect(errorFields).toEqual(
      expect.arrayContaining(["componentId", "name", "category", "widthM", "depthM", "heightM", "geometry.kind", "material.color", "material.metalness"])
    );
    expect(mockFs.get(DESIGN_COMPONENTS_COLLECTION, "custom.signage.led")).toBeUndefined();

    const created = await axios.post(`${baseUrl}/api/admin/components`, newCustomBody());
    expect(created.status).toBe(201);
    expect(created.data.success).toBe(true);
    expect(created.data.component).toMatchObject({
      componentId: "custom.signage.led",
      name: "Custom LED Signage 1.5 m",
      category: "decor",
      layer: "decor",
      widthM: 1.5,
      depthM: 0.3,
      heightM: 1.2,
      footprintM2: 0.45,
      active: true,
      version: 1,
      source: "custom",
      has3D: true,
      has2D: true,
    });
    expect(created.data.component.tags).toEqual(["custom", "led", "signage"]);
    expect(created.data.component.createdAt).toBeTruthy();
    expect(created.data.component.updatedAt).toBeTruthy();

    // Duplicate create → 409.
    const duplicate = await axios.post(`${baseUrl}/api/admin/components`, newCustomBody()).catch((e) => e);
    expect(duplicate.response.status).toBe(409);
    expect(duplicate.response.data.code).toBe("COMPONENT_EXISTS");
    // Duplicate against seeded official component → 409.
    const dupSeed = await axios.post(`${baseUrl}/api/admin/components`, { ...newCustomBody(), componentId: "table.round.60" }).catch((e) => e);
    expect(dupSeed.response.status).toBe(409);

    // Newly created component is immediately visible publicly.
    const publicDetail = await axios.get(`${baseUrl}/api/public/components/catalog/custom.signage.led`);
    expect(publicDetail.status).toBe(200);
    expect(publicDetail.data.component.name).toBe("Custom LED Signage 1.5 m");
  });

  it("updates components, bumps version, rejects bad edits, and soft-deletes without removing docs", async () => {
    mockUser = ADMIN;
    // Seed a custom component first.
    const created = await axios.post(`${baseUrl}/api/admin/components`, newCustomBody());
    expect(created.status).toBe(201);

    // Partial update (PATCH): material merges with existing values, version bumps.
    const patched = await axios.patch(`${baseUrl}/api/admin/components/custom.signage.led`, {
      name: "Updated LED Signage",
      widthM: 2.0,
      material: { roughness: 0.2 },
    });
    expect(patched.status).toBe(200);
    expect(patched.data.component.name).toBe("Updated LED Signage");
    expect(patched.data.component.widthM).toBe(2.0);
    expect(patched.data.component.footprintM2).toBe(0.6);
    expect(patched.data.component.material).toEqual({ color: "#222222", metalness: 0.3, roughness: 0.2, opacity: 1 });
    expect(patched.data.component.version).toBe(2);
    expect(patched.data.component.createdAt).toBe(created.data.component.createdAt);
    expect(new Date(patched.data.component.updatedAt).getTime()).toBeGreaterThanOrEqual(
      new Date(created.data.component.createdAt).getTime()
    );

    // Invalid update rejected, stored doc unchanged.
    const badUpdate = await axios.put(`${baseUrl}/api/admin/components/custom.signage.led`, { heightM: -3 }).catch((e) => e);
    expect(badUpdate.response.status).toBe(400);
    expect(badUpdate.response.data.code).toBe("COMPONENT_VALIDATION_FAILED");
    expect(mockFs.get(DESIGN_COMPONENTS_COLLECTION, "custom.signage.led").name).toBe("Updated LED Signage");

    // componentId is immutable.
    const renameId = await axios.put(`${baseUrl}/api/admin/components/custom.signage.led`, { componentId: "custom.signage.other" }).catch((e) => e);
    expect(renameId.response.status).toBe(400);
    expect(renameId.response.data.errors.map((e: any) => e.field)).toContain("componentId");

    // Inactive via update (active:false) then reactivate (clears deactivationReason).
    const deactivated = await axios.put(`${baseUrl}/api/admin/components/custom.signage.led`, {
      active: false, deactivationReason: "out of season",
    });
    expect(deactivated.data.component.active).toBe(false);
    expect(deactivated.data.component.deactivationReason).toBe("out of season");
    expect(deactivated.data.component.version).toBe(3);
    const hidden = await axios.get(`${baseUrl}/api/public/components/catalog/custom.signage.led`).catch((e) => e);
    expect(hidden.response.status).toBe(404);
    const reactivated = await axios.patch(`${baseUrl}/api/admin/components/custom.signage.led`, { active: true });
    expect(reactivated.data.component.active).toBe(true);
    expect(reactivated.data.component.deactivationReason).toBeUndefined();
    expect(reactivated.data.component.version).toBe(4);

    // DELETE = soft deactivate (doc stays in Firestore, hidden publicly, listed for admin).
    const del = await axios.delete(`${baseUrl}/api/admin/components/custom.signage.led?reason=retired+model`);
    expect(del.status).toBe(200);
    expect(del.data.deactivated).toBe(true);
    expect(del.data.component.active).toBe(false);
    expect(del.data.component.deactivationReason).toBe("retired model");
    const stored = mockFs.get(DESIGN_COMPONENTS_COLLECTION, "custom.signage.led");
    expect(stored).toBeDefined();
    expect(stored.active).toBe(false);

    const publicGone = await axios.get(`${baseUrl}/api/public/components/catalog/custom.signage.led`).catch((e) => e);
    expect(publicGone.response.status).toBe(404);
    const adminList = await axios.get(`${baseUrl}/api/admin/components`);
    expect(adminList.data.components.some((c: any) => c.componentId === "custom.signage.led" && c.active === false)).toBe(true);
    expect(adminList.data.total).toBe(getDesignComponentSeeds().length + 1);
    const adminActiveOnly = await axios.get(`${baseUrl}/api/admin/components?includeInactive=false`);
    expect(adminActiveOnly.data.components.some((c: any) => c.componentId === "custom.signage.led")).toBe(false);
    expect(adminActiveOnly.data.total).toBe(getDesignComponentSeeds().length);
    const adminDetail = await axios.get(`${baseUrl}/api/admin/components/custom.signage.led`);
    expect(adminDetail.status).toBe(200);
    expect(adminDetail.data.component.active).toBe(false);

    // Unknown ids → 404.
    const delMissing = await axios.delete(`${baseUrl}/api/admin/components/no.such.component`).catch((e) => e);
    expect(delMissing.response.status).toBe(404);
    expect(delMissing.response.data.code).toBe("COMPONENT_NOT_FOUND");
    const getMissing = await axios.get(`${baseUrl}/api/admin/components/no.such.component`).catch((e) => e);
    expect(getMissing.response.status).toBe(404);
    const putMissing = await axios.put(`${baseUrl}/api/admin/components/no.such.component`, { name: "Nope" }).catch((e) => e);
    expect(putMissing.response.status).toBe(404);

    // Service-level guard: public getter never returns inactive docs.
    expect(await getCatalogComponent("custom.signage.led")).toBeNull();
  });
});
