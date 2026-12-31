/**
 * Integration tests for public read-only design preview share links.
 * Uses an in-memory Firestore-shaped store and controllable auth middleware.
 */

let mockUser: any = { uid: "owner-1", role: "user", email: "owner@example.test" };

jest.mock("../middleware/auth", () => ({
  verifyFirebaseToken: (req: any, res: any, next: any) => {
    if (!mockUser) {
      res.status(401).json({ error: "Missing token" });
      return;
    }
    req.user = mockUser;
    next();
  },
}));

jest.mock("../llm/provider", () => ({
  getLLMProvider: jest.fn(() => ({
    invoke: jest.fn(async () => ({ content: "{}" })),
  })),
}));

jest.mock("firebase-admin/firestore", () => ({
  FieldValue: {
    serverTimestamp: () => new Date().toISOString(),
    delete: () => "__DELETE__",
  },
}));

function getFieldPath(data: any, path: string): any {
  return path.split(".").reduce((cur, key) => (cur == null ? undefined : cur[key]), data);
}

var mockStore: Record<string, Record<string, any>> = {
  venues: {},
  events: {},
  vendors: {},
  equipment_items: {},
  equipment_kits: {},
  event_designs: {},
  event_design_revisions: {},
  event_design_feedback: {},
  event_design_evaluation_runs: {},
  event_design_shares: {},
  event_design_comments: {},
};
var mockCounter = 1;

function makeDoc(colName: string, id?: string) {
  let docId = id;
  const ensureId = () => {
    if (!docId) docId = `${colName}-${mockCounter++}`;
    return docId;
  };
  return {
    get id() {
      return ensureId();
    },
    get: jest.fn(async () => {
      const actualId = ensureId();
      const data = mockStore[colName]?.[actualId];
      return {
        id: actualId,
        exists: data !== undefined,
        data: () => (data ? JSON.parse(JSON.stringify(data)) : undefined),
      };
    }),
    set: jest.fn(async (data: any, options?: { merge?: boolean }) => {
      const actualId = ensureId();
      if (!mockStore[colName]) mockStore[colName] = {};
      mockStore[colName][actualId] =
        options?.merge && mockStore[colName][actualId]
          ? { ...mockStore[colName][actualId], ...JSON.parse(JSON.stringify(data)) }
          : JSON.parse(JSON.stringify(data));
    }),
    update: jest.fn(async (data: any) => {
      const actualId = ensureId();
      if (!mockStore[colName]?.[actualId]) throw new Error("not-found");
      mockStore[colName][actualId] = {
        ...mockStore[colName][actualId],
        ...JSON.parse(JSON.stringify(data)),
      };
    }),
    delete: jest.fn(async () => {
      const actualId = ensureId();
      delete mockStore[colName]?.[actualId];
    }),
  };
}

function makeQuery(
  colName: string,
  filters: Array<{ field: string; value: any }> = [],
  limitN?: number
) {
  return {
    where(field: string, _op: string, value: any) {
      return makeQuery(colName, [...filters, { field, value }], limitN);
    },
    limit(n: number) {
      return makeQuery(colName, filters, n);
    },
    async get() {
      const entries = Object.entries(mockStore[colName] ?? {}).filter(([, data]) =>
        filters.every((f) => getFieldPath(data, f.field) === f.value)
      );
      const limited = limitN !== undefined ? entries.slice(0, limitN) : entries;
      const docs = limited.map(([id, data]) => ({
        id,
        exists: true,
        data: () => JSON.parse(JSON.stringify(data)),
      }));
      return {
        docs,
        forEach(cb: (doc: any) => void) {
          docs.forEach(cb);
        },
      };
    },
  };
}

jest.mock("../config/firebase", () => ({
  db: {
    collection: (colName: string) => {
      const query = makeQuery(colName);
      return {
        ...query,
        doc: (id?: string) => makeDoc(colName, id),
        get: () => query.get(),
        where: (field: string, op: string, value: any) => makeQuery(colName).where(field, op, value),
        limit: (n: number) => makeQuery(colName).limit(n),
      };
    },
  },
}));

import express from "express";
import axios from "axios";
import { Server } from "http";
import { designRouter } from "../api/design_routes";
import { publicRouter } from "../api/public_routes";

let server: Server;
let baseUrl = "";

function resetStore() {
  mockStore.venues = {};
  mockStore.events = {};
  mockStore.vendors = {};
  mockStore.equipment_items = {};
  mockStore.equipment_kits = {};
  mockStore.event_designs = {};
  mockStore.event_design_revisions = {};
  mockStore.event_design_feedback = {};
  mockStore.event_design_evaluation_runs = {};
  mockStore.event_design_shares = {};
  mockStore.event_design_comments = {};
  mockCounter = 1;
  mockUser = { uid: "owner-1", role: "user", email: "owner@example.test" };
}

const request = (method: string, path: string, data?: any) =>
  axios.request({
    method: method as any,
    url: `${baseUrl}${path}`,
    data,
    validateStatus: () => true,
    headers: { "Content-Type": "application/json" },
  });

async function createDesign(overrides: Record<string, any> = {}) {
  mockUser = { uid: "owner-1", role: "user" };
  const res = await request("post", "/api/design/generate", {
    eventType: "wedding",
    guestCount: 80,
    eventTitle: "Riya & Kabir Wedding",
    room: { lengthM: 20, widthM: 16 },
    ...overrides,
  });
  expect(res.status).toBe(201);
  return res.data.design;
}

beforeAll(async () => {
  const app = express();
  app.use(express.json({ limit: "2mb" }));
  app.use("/api/design", designRouter);
  app.use("/api/public", publicRouter);
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", () => resolve());
  });
  const addr: any = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

beforeEach(() => {
  resetStore();
});

describe("Design public preview share links", () => {
  it("lets the owner enable a preview link and serves a sanitized public plan", async () => {
    const design = await createDesign();
    const id = design.designId;

    // Add private/priced data to the stored doc to verify strict sanitization.
    const stored = mockStore.event_designs[id];
    stored.ownerEmail = "owner@example.test";
    stored.budget = { totalPaise: 999999 };
    stored.room.venuePhotos = [{ id: "photo-1", name: "venue.jpg" }];
    stored.assumptions = ["internal assumption"];
    stored.warnings = ["internal warning"];
    if (stored.objects.length > 0) {
      stored.objects[0].metadata = {
        unitPricePaise: 150000,
        vendorId: "vendor-secret",
        bomLabel: "Secret Table",
      };
      stored.objects[0].equipmentId = "eq-secret";
    }

    const enabled = await request("post", `/api/design/${id}/preview-share`, { enabled: true });
    expect(enabled.status).toBe(200);
    expect(enabled.data).toMatchObject({
      success: true,
      enabled: true,
      slug: "riya-kabir-wedding",
    });
    expect(enabled.data.token).toMatch(/^[A-Za-z0-9_-]{32,}$/);
    expect(Buffer.from(enabled.data.token, "base64url").length).toBeGreaterThanOrEqual(16);
    expect(enabled.data.path).toBe(`/api/public/preview/${enabled.data.token}/riya-kabir-wedding`);

    // Token is stored server-side on the design document.
    expect(mockStore.event_designs[id].previewShare.token).toBe(enabled.data.token);

    // Public unauthenticated lookup by token works with the returned path.
    mockUser = null;
    const preview = await request("get", enabled.data.path);
    expect(preview.status).toBe(200);
    expect(preview.headers["cache-control"]).toContain("no-store");
    expect(String(preview.headers["x-robots-tag"])).toContain("noindex");
    const plan = preview.data.plan;
    expect(plan).toMatchObject({
      title: "Riya & Kabir Wedding",
      eventType: "wedding",
      guestCount: 80,
    });
    expect(plan.room).toMatchObject({ widthM: 16, lengthM: 20, openSky: false });
    expect(plan.objects.length).toBeGreaterThan(0);
    for (const obj of plan.objects) {
      expect(obj).not.toHaveProperty("metadata");
      expect(obj).not.toHaveProperty("equipmentId");
      expect(obj).not.toHaveProperty("source");
      expect(obj).not.toHaveProperty("locked");
    }
    expect(plan).not.toHaveProperty("bom");
    expect(plan).not.toHaveProperty("ownerId");
    expect(plan).not.toHaveProperty("ownerEmail");
    expect(plan).not.toHaveProperty("designId");
    expect(plan).not.toHaveProperty("budget");
    expect(plan).not.toHaveProperty("validation");
    expect(plan).not.toHaveProperty("assumptions");
    expect(plan).not.toHaveProperty("warnings");
    expect(plan).not.toHaveProperty("previewShare");
    expect(plan.room).not.toHaveProperty("venuePhotos");
    expect(plan.room).not.toHaveProperty("photoCount");
    const serialized = JSON.stringify(preview.data);
    expect(serialized).not.toMatch(/unitPricePaise|ownerId|vendor-secret|eq-secret|owner@example\.test|previewShare/i);
    expect(serialized).not.toMatch(/"bom"/);
  });

  it("rejects missing auth and blocks non-owners on owner preview-share endpoints", async () => {
    const design = await createDesign();
    const id = design.designId;

    mockUser = null;
    expect(
      (await request("post", `/api/design/${id}/preview-share`, { enabled: true })).status
    ).toBe(401);
    expect(
      (await request("post", `/api/design/${id}/preview-share`, { enabled: false })).status
    ).toBe(401);

    mockUser = { uid: "other-user", role: "user" };
    const blocked = await request("post", `/api/design/${id}/preview-share`, { enabled: true });
    expect(blocked.status).toBe(403);
    expect(blocked.data.code).toBe("DESIGN_FORBIDDEN");
    expect(mockStore.event_designs[id].previewShare).toBeUndefined();

    // Input validation
    mockUser = { uid: "owner-1", role: "user" };
    const bad = await request("post", `/api/design/${id}/preview-share`, { enabled: "yes" });
    expect(bad.status).toBe(400);
  });

  it("disables/revokes, rotates tokens, and returns generic 404 for unknown or revoked tokens", async () => {
    const design = await createDesign();
    const id = design.designId;

    const first = await request("post", `/api/design/${id}/preview-share`, { enabled: true });
    expect(first.status).toBe(200);
    const token1 = first.data.token;

    // Calling enable again rotates to a fresh token; old token stops working.
    const rotated = await request("post", `/api/design/${id}/preview-share`, { enabled: true });
    expect(rotated.status).toBe(200);
    const token2 = rotated.data.token;
    expect(token2).not.toBe(token1);
    expect(token2).toMatch(/^[A-Za-z0-9_-]{32,}$/);

    mockUser = null;
    const oldTokenRes = await request("get", `/api/public/preview/${token1}`);
    expect(oldTokenRes.status).toBe(404);
    expect(oldTokenRes.data).toEqual({
      error: "Preview link is invalid or has expired.",
      code: "DESIGN_PREVIEW_NOT_FOUND",
    });
    expect((await request("get", `/api/public/preview/${token2}`)).status).toBe(200);

    // Disable clears/revokes token immediately.
    mockUser = { uid: "owner-1", role: "user" };
    const disabled = await request("post", `/api/design/${id}/preview-share`, {
      enabled: false,
    });
    expect(disabled.status).toBe(200);
    expect(disabled.data).toMatchObject({
      success: true,
      enabled: false,
      token: null,
      path: null,
    });
    expect(mockStore.event_designs[id].previewShare.enabled).toBe(false);
    expect(mockStore.event_designs[id].previewShare.token).toBeUndefined();

    mockUser = null;
    const revokedRes = await request("get", `/api/public/preview/${token2}`);
    expect(revokedRes.status).toBe(404);
    expect(revokedRes.data.error).toBe("Preview link is invalid or has expired.");
    expect(revokedRes.headers["cache-control"]).toContain("no-store");

    // Unknown/malformed tokens return the same generic 404
    const unknown = await request("get", "/api/public/preview/this-token-does-not-exist-123456");
    expect(unknown.status).toBe(404);
    expect(unknown.data.error).toBe("Preview link is invalid or has expired.");
    expect((await request("get", "/api/public/preview/bad")).status).toBe(404);
  });

  it("resolves only by token: slug tampering or another design id never exposes another plan", async () => {
    const designA = await createDesign({ eventTitle: "Alpha Gala", guestCount: 50 });
    const designB = await createDesign({ eventTitle: "Beta Summit", guestCount: 120 });

    const shareA = await request("post", `/api/design/${designA.designId}/preview-share`, {
      enabled: true,
      slug: "custom-alpha-slug",
    });
    expect(shareA.status).toBe(200);
    expect(shareA.data.slug).toBe("custom-alpha-slug");
    const tokenA = shareA.data.token;

    const shareB = await request("post", `/api/design/${designB.designId}/preview-share`, {
      enabled: true,
    });
    const tokenB = shareB.data.token;

    mockUser = null;
    // Cosmetic slug can be anything; response is still design A.
    const tamperedSlug = await request(
      "get",
      `/api/public/preview/${tokenA}/beta-summit-${designB.designId}`
    );
    expect(tamperedSlug.status).toBe(200);
    expect(tamperedSlug.data.plan.title).toBe("Alpha Gala");
    expect(tamperedSlug.data.plan.guestCount).toBe(50);

    // Token B with design A's slug still returns design B only.
    const otherToken = await request(
      "get",
      `/api/public/preview/${tokenB}/custom-alpha-slug`
    );
    expect(otherToken.status).toBe(200);
    expect(otherToken.data.plan.title).toBe("Beta Summit");

    // Slug alone (or a design id) is never enough to resolve a plan.
    expect((await request("get", "/api/public/preview/custom-alpha-slug")).status).toBe(404);
    expect((await request("get", `/api/public/preview/${designA.designId}`)).status).toBe(404);
  });

  it("keeps tokens out of owner design responses and existing public share links", async () => {
    const design = await createDesign({ eventTitle: "Shared Plan Test" });
    const id = design.designId;

    const enabled = await request("post", `/api/design/${id}/preview-share`, { enabled: true });
    expect(enabled.status).toBe(200);
    const previewToken = enabled.data.token;

    mockUser = { uid: "owner-1", role: "user" };
    const getDesign = await request("get", `/api/design/${id}`);
    expect(getDesign.status).toBe(200);
    expect(getDesign.data.design.previewShare).toBeUndefined();
    expect(JSON.stringify(getDesign.data)).not.toContain(previewToken);

    const listDesigns = await request("get", "/api/design");
    expect(listDesigns.status).toBe(200);
    expect(listDesigns.data.designs[0].previewShare).toBeUndefined();
    expect(JSON.stringify(listDesigns.data)).not.toContain(previewToken);

    // Existing share-link feature still works and does not leak the preview token.
    const share = await request("post", `/api/design/${id}/share`, { permission: "view" });
    expect(share.status).toBe(201);
    const shareToken = share.data.share.token;

    mockUser = null;
    const shared = await request("get", `/api/design/shared/${shareToken}`);
    expect(shared.status).toBe(200);
    expect(shared.data.design.previewShare).toBeUndefined();
    expect(JSON.stringify(shared.data)).not.toContain(previewToken);

    // Other users still cannot read the owner design or its preview token.
    mockUser = { uid: "someone-else", role: "user" };
    expect((await request("get", `/api/design/${id}`)).status).toBe(403);
  });

  it("preserves preview share across revisions and restore without exposing it in history snapshots", async () => {
    const design = await createDesign();
    const id = design.designId;

    const enabled = await request("post", `/api/design/${id}/preview-share`, { enabled: true });
    const token = enabled.data.token;

    const table = design.objects.find((o: any) => o.type === "round_table") || design.objects[0];
    const revised = await request("post", `/api/design/${id}/revision`, {
      operations: [{ op: "move", objectId: table.id, x: table.x + 0.25, y: table.y }],
    });
    expect(revised.status).toBe(200);
    expect(revised.data.design.previewShare).toBeUndefined();
    expect(mockStore.event_designs[id].previewShare.token).toBe(token);

    mockUser = null;
    const afterRevision = await request("get", `/api/public/preview/${token}`);
    expect(afterRevision.status).toBe(200);
    expect(afterRevision.data.plan.version).toBe(2);
    expect(afterRevision.data.plan.revision).toBe(2);

    // History snapshots must not contain the preview token.
    const snapshots = Object.values(mockStore.event_design_revisions);
    expect(snapshots.length).toBeGreaterThan(0);
    for (const snap of snapshots) {
      expect(JSON.stringify(snap)).not.toContain(token);
      expect(snap.snapshot?.previewShare).toBeUndefined();
    }

    // Restoring a snapshot keeps the active preview share intact.
    mockUser = { uid: "owner-1", role: "user" };
    const history = await request("get", `/api/design/${id}/history`);
    const initialEntry = history.data.entries[history.data.entries.length - 1];
    const restored = await request("post", `/api/design/${id}/restore`, {
      entryId: initialEntry.entryId,
    });
    expect(restored.status).toBe(200);
    expect(restored.data.design.previewShare).toBeUndefined();
    expect(mockStore.event_designs[id].previewShare.token).toBe(token);

    mockUser = null;
    expect((await request("get", `/api/public/preview/${token}`)).status).toBe(200);
  });
});
