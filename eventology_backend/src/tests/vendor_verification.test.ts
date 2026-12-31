/**
 * Vendor 24-hour verification + deny-and-swap tests (31 Dec 2026).
 */

import express from "express";
import http from "http";
import axios from "axios";

let mockUser: any = { uid: "admin_1", role: "admin", email: "admin@example.com" };
jest.mock("../middleware/auth", () => ({
  verifyFirebaseToken: (req: any, _res: any, next: any) => {
    req.user = mockUser;
    next();
  },
}));

const store: Record<string, Record<string, any>> = {};
let autoId = 0;

function clone<T>(v: T): T {
  return v == null ? v : JSON.parse(JSON.stringify(v));
}

function makeDocRef(col: string, id?: string) {
  const docId = id || `${col}_auto_${++autoId}`;
  return {
    id: docId,
    get: async () => {
      const data = store[col]?.[docId];
      return { exists: Boolean(data), id: docId, data: () => (data ? clone(data) : undefined) };
    },
    set: async (data: any) => {
      store[col] = store[col] || {};
      store[col][docId] = clone(data);
    },
    update: async (data: any) => {
      store[col] = store[col] || {};
      if (!store[col][docId]) throw new Error(`Missing ${col}/${docId}`);
      store[col][docId] = { ...store[col][docId], ...clone(data) };
    },
  };
}

class MockQuery {
  private filters: Array<{ field: string; value: any }> = [];
  private max?: number;
  constructor(private col: string) {}
  where(field: string, _op: string, value: any) {
    const q = new MockQuery(this.col);
    q.filters = [...this.filters, { field, value }];
    q.max = this.max;
    return q;
  }
  limit(n: number) {
    const q = new MockQuery(this.col);
    q.filters = this.filters;
    q.max = n;
    return q;
  }
  async get() {
    const rows = Object.entries(store[this.col] || {})
      .filter(([, data]) =>
        this.filters.every((f) => (data as any)[f.field] === f.value)
      )
      .slice(0, this.max ?? Infinity)
      .map(([id, data]) => ({ id, data: () => clone(data) }));
    return { docs: rows, empty: rows.length === 0 };
  }
}

jest.mock("../config/firebase", () => ({
  db: {
    collection: (col: string) => {
      const query = new MockQuery(col);
      return Object.assign(query, {
        doc: (id?: string) => makeDocRef(col, id),
      });
    },
  },
}));

import {
  VENDOR_VERIFICATION_TTL_MS,
  VendorVerificationService,
} from "../services/vendor_verification_service";
import { vendorRfqRouter } from "../api/vendor_rfq_routes";

const T0 = "2026-12-31T10:00:00.000Z";

function seedVendors() {
  store.vendors = {
    v1: { vendorId: "v1", businessName: "Denied Audio Co", status: "active", categoryIds: ["Audio"], rating: 4.8 },
    v2: { vendorId: "v2", businessName: "Bravo Sound", status: "active", categoryIds: ["Audio"], rating: 4.5 },
    v3: { vendorId: "v3", businessName: "Alpha AV", status: "active", categoryIds: ["Audio"], rating: 4.9 },
    v4: { vendorId: "v4", businessName: "Decor Only", status: "active", categoryIds: ["Decor"], rating: 5.0 },
    v5: { vendorId: "v5", businessName: "Backup Audio 3", status: "active", categoryIds: ["Audio"], rating: 3.9 },
    v6: { vendorId: "v6", businessName: "Preferred AV", status: "active", categoryIds: ["Audio"], rating: 4.2 },
  };
}

describe("Vendor 24-hour verification + deny-and-swap", () => {
  beforeEach(() => {
    for (const key of Object.keys(store)) delete store[key];
    autoId = 0;
    seedVendors();
    store.vendor_verification_requests = {};
    store.user_preferred_vendors = {};
  });

  it("creates a pending request with a strict 24-hour expiry and is idempotent while pending", async () => {
    const req = await VendorVerificationService.createVerificationRequest({
      vendorId: "v1",
      workflowId: "wf_1",
      category: "Audio",
      requestedBy: "user_1",
      now: T0,
    });
    expect(req.status).toBe("pending");
    expect(req.requestId).toMatch(/^vver_/);
    expect(req.expiresAt).toBe("2027-01-01T10:00:00.000Z");
    expect(new Date(req.expiresAt).getTime() - new Date(req.requestedAt).getTime()).toBe(
      VENDOR_VERIFICATION_TTL_MS
    );
    expect(store.vendor_verification_requests[req.requestId]).toBeDefined();

    const again = await VendorVerificationService.createVerificationRequest({
      vendorId: "v1",
      workflowId: "wf_1",
      category: "Audio",
      requestedBy: "user_2",
      now: "2026-12-31T12:00:00.000Z",
    });
    expect(again.requestId).toBe(req.requestId);
  });

  it("auto-expires overdue pending requests and returns backup vendor recommendations", async () => {
    const req = await VendorVerificationService.createVerificationRequest({
      vendorId: "v1",
      workflowId: "wf_1",
      category: "Audio",
      requestedBy: "user_1",
      now: T0,
    });

    const stillPending = await VendorVerificationService.getRequest(
      req.requestId,
      "2027-01-01T09:59:59.000Z"
    );
    expect(stillPending?.status).toBe("pending");

    const expired = await VendorVerificationService.getRequest(
      req.requestId,
      "2027-01-01T10:00:01.000Z"
    );
    expect(expired?.status).toBe("expired");
    expect(expired?.decidedBy).toBe("system_auto_expiry");
    expect(expired?.swapTriggered).toBe(true);
    // Audio backups sorted by rating desc: v3 (4.9), v2 (4.5), v6 (4.2), v5 (3.9)
    expect(expired?.backupRecommendations.map((b) => b.vendorId)).toEqual(["v3", "v2", "v6", "v5"]);
    expect(expired?.backupRecommendations.some((b) => b.vendorId === "v1")).toBe(false);
    expect(expired?.backupRecommendations.some((b) => b.vendorId === "v4")).toBe(false);

    const pending = await VendorVerificationService.listPendingRequests("2027-01-01T11:00:00.000Z");
    expect(pending).toHaveLength(0);

    const req2 = await VendorVerificationService.createVerificationRequest({
      vendorId: "v2",
      category: "Audio",
      requestedBy: "user_1",
      now: T0,
    });
    const bulkExpired = await VendorVerificationService.expireOverdueRequests("2027-01-01T12:00:00.000Z");
    expect(bulkExpired.map((r) => r.requestId)).toContain(req2.requestId);
    expect(bulkExpired[0].status).toBe("expired");
  });

  it("verifies a pending request and marks the vendor verified; rejects non-pending/expired", async () => {
    const req = await VendorVerificationService.createVerificationRequest({
      vendorId: "v6",
      requestedBy: "user_1",
      now: T0,
    });
    const verified = await VendorVerificationService.verifyRequest(
      req.requestId,
      "admin_1",
      "KYC + GST checked",
      "2026-12-31T11:00:00.000Z"
    );
    expect(verified.status).toBe("verified");
    expect(verified.decidedBy).toBe("admin_1");
    expect(verified.decisionNote).toBe("KYC + GST checked");
    expect(store.vendors.v6.verified).toBe(true);
    expect(store.vendors.v6.status).toBe("active");
    expect(store.vendors.v6.payoutStatus).toBe("verified");

    await expect(
      VendorVerificationService.verifyRequest(req.requestId, "admin_1")
    ).rejects.toThrow(/Cannot verify/);

    const expiringReq = await VendorVerificationService.createVerificationRequest({
      vendorId: "v2",
      requestedBy: "user_1",
      now: T0,
    });
    await expect(
      VendorVerificationService.verifyRequest(expiringReq.requestId, "admin_1", undefined, "2027-01-02T10:00:00.000Z")
    ).rejects.toThrow(/expired/);

    await expect(
      VendorVerificationService.verifyRequest("vver_missing", "admin_1")
    ).rejects.toThrow(/not found/);
  });

  it("deny triggers automatic backup recommendations (and supports explicit candidates)", async () => {
    const req = await VendorVerificationService.createVerificationRequest({
      vendorId: "v5",
      workflowId: "wf_deny",
      category: "Audio",
      requestedBy: "user_1",
      now: T0,
    });
    const denied = await VendorVerificationService.denyRequest(req.requestId, "admin_1", {
      reason: "GST certificate mismatch",
      now: "2026-12-31T12:00:00.000Z",
    });
    expect(denied.status).toBe("denied");
    expect(denied.denyReason).toBe("GST certificate mismatch");
    expect(denied.decidedBy).toBe("admin_1");
    expect(denied.swapTriggered).toBe(true);
    expect(denied.backupRecommendations.map((b) => b.vendorId)).toEqual(["v3", "v1", "v2", "v6"]);
    expect(denied.backupRecommendations.some((b) => b.vendorId === "v5")).toBe(false);

    // Explicit backup candidates are used when supplied and exclude the denied vendor.
    const req2 = await VendorVerificationService.createVerificationRequest({
      vendorId: "v2",
      category: "Audio",
      requestedBy: "user_1",
      now: T0,
    });
    const denied2 = await VendorVerificationService.denyRequest(req2.requestId, "admin_1", {
      backupCandidates: [
        { vendorId: "v_custom", name: "Custom Backup", rating: 4.4 },
        { vendorId: "v2", name: "Self Must Be Excluded", rating: 5 },
      ],
      now: T0,
    });
    expect(denied2.backupRecommendations.map((b) => b.vendorId)).toEqual(["v_custom"]);

    await expect(
      VendorVerificationService.denyRequest(req2.requestId, "admin_1")
    ).rejects.toThrow(/Cannot deny/);
  });

  it("allows a user to add a preferred vendor with a 24h verification request", async () => {
    const { preference, verificationRequest } = await VendorVerificationService.addPreferredVendor({
      userId: "user_1",
      vendorId: "v6",
      vendorName: "Preferred AV",
      workflowId: "wf_pref",
      category: "Audio",
      city: "Pune",
      now: T0,
    });
    expect(preference.userId).toBe("user_1");
    expect(preference.vendorId).toBe("v6");
    expect(preference.preferenceId).toBe("user_1_v6");
    expect(preference.verificationRequestId).toBe(verificationRequest.requestId);
    expect(verificationRequest.status).toBe("pending");
    expect(verificationRequest.preferredByUser).toBe(true);
    expect(verificationRequest.requestedBy).toBe("user_1");
    expect(verificationRequest.expiresAt).toBe("2027-01-01T10:00:00.000Z");
    expect(store.user_preferred_vendors["user_1_v6"]).toBeDefined();

    const list = await VendorVerificationService.listPreferredVendors("user_1");
    expect(list).toHaveLength(1);
    expect(list[0].vendorId).toBe("v6");
    expect(await VendorVerificationService.listPreferredVendors("user_2")).toEqual([]);
  });
});

describe("Vendor verification & preferred vendor routes (/api/rfq)", () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll((done) => {
    const app = express();
    app.use(express.json());
    app.use("/api/rfq", vendorRfqRouter);
    server = app.listen(0, () => {
      const addr = server.address() as any;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      done();
    });
  });

  afterAll((done) => {
    server.close(done);
  });

  beforeEach(() => {
    for (const key of Object.keys(store)) delete store[key];
    autoId = 0;
    seedVendors();
    store.vendor_verification_requests = {};
    store.user_preferred_vendors = {};
    mockUser = { uid: "admin_1", role: "admin", email: "admin@example.com" };
  });

  it("creates a verification request, denies it and returns automatic backups", async () => {
    const reqRes = await axios.post(`${baseUrl}/api/rfq/verifications/request`, {
      vendorId: "v1",
      category: "Audio",
      vendorName: "Denied Audio Co",
    });
    expect(reqRes.status).toBe(201);
    const requestId = reqRes.data.request.requestId;
    expect(reqRes.data.request.status).toBe("pending");

    const denyRes = await axios.post(`${baseUrl}/api/rfq/verifications/${requestId}/deny`, {
      reason: "GST mismatch",
    });
    expect(denyRes.status).toBe(200);
    expect(denyRes.data.request.status).toBe("denied");
    expect(denyRes.data.swapTriggered).toBe(true);
    expect(denyRes.data.backupRecommendations.length).toBeGreaterThan(0);
    expect(denyRes.data.backupRecommendations.some((b: any) => b.vendorId === "v1")).toBe(false);

    // Non-admin can't deny
    mockUser = { uid: "user_1", role: "user", email: "user@example.com" };
    try {
      await axios.post(`${baseUrl}/api/rfq/verifications/${requestId}/deny`, { reason: "x" });
      throw new Error("Should have failed with 403");
    } catch (err: any) {
      expect(err.response.status).toBe(403);
    }
  });

  it("lets a user add and list their preferred vendor with a 24h verification request", async () => {
    mockUser = { uid: "user_1", role: "user", email: "user@example.com" };
    const addRes = await axios.post(`${baseUrl}/api/rfq/preferred-vendors`, {
      vendorId: "v6",
      vendorName: "Preferred AV",
      category: "Audio",
      city: "Pune",
    });
    expect(addRes.status).toBe(201);
    expect(addRes.data.preference.vendorId).toBe("v6");
    expect(addRes.data.verificationRequest.status).toBe("pending");
    expect(addRes.data.verificationRequest.preferredByUser).toBe(true);

    const listRes = await axios.get(`${baseUrl}/api/rfq/preferred-vendors`);
    expect(listRes.status).toBe(200);
    expect(listRes.data.preferences).toHaveLength(1);
    expect(listRes.data.preferences[0].vendorId).toBe("v6");
  });
});
