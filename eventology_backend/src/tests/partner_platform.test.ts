/**
 * Partner onboarding, approval, documents, DigiLocker, leads and public
 * suggestions tests (Platform V2 — 31 Dec 2026).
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

let mockUser: any = { uid: "partner_user_1", role: "user", email: "owner@example.com", name: "Partner One" };
jest.mock("../middleware/auth", () => ({
  verifyFirebaseToken: function verifyFirebaseToken(req: any, _res: any, next: any) {
    req.user = mockUser;
    next();
  },
}));

import { PartnerService, validateOnboardingMandatory } from "../services/partner_service";
import { partnerRouter } from "../api/partner_routes";
import { partnerLeadRouter } from "../api/partner_lead_routes";
import { platformAdminRouter } from "../api/platform_admin_routes";
import { publicRouter } from "../api/public_routes";

const FULL_PARTNER_BODY = {
  partnerType: "vendor",
  businessName: "Royal Catering Co",
  displayName: "Royal Catering",
  ownerName: "Aarav Sharma",
  email: "owner@example.com",
  phonePrimary: "9876543210",
  phoneSecondary: "9876543211",
  phoneBackup: "9876543212",
  whatsapp: "9876543210",
  entityType: "company",
  gstin: "22AAAAA0000A1Z5",
  address: "123 Main Road, Raipur",
  city: "Raipur",
  state: "Chhattisgarh",
  pincode: "492001",
  categoryIds: ["cat_catering"],
  subCategories: ["Buffet"],
  eventTypes: ["et_wedding"],
  serviceCities: ["Raipur", "Bhilai"],
};

function authHeader() {
  return { headers: { Authorization: "Bearer test-token" } };
}

describe("Partner onboarding service", () => {
  beforeEach(() => {
    mockFs.reset();
    mockUser = { uid: "partner_user_1", role: "user", email: "owner@example.com", name: "Partner One" };
  });

  it("registers a draft partner + non-public catalog doc and validates mandatory fields on submit", async () => {
    const reg = await PartnerService.registerPartner(
      { uid: "partner_user_1", email: "owner@example.com", name: "Aarav" },
      { partnerType: "vendor", businessName: "Draft Events", displayName: "Draft Events" }
    );
    expect(reg).toMatchObject({ partnerId: "partner_user_1", status: "draft", partnerType: "vendor" });

    const draftCatalog = mockFs.get("vendors", "partner_vendor_partner_user_1");
    expect(draftCatalog).toMatchObject({
      approvalStatus: "draft",
      verified: false,
      status: "draft",
      source: "partner_onboarding",
    });
    // Drafts must never show up in public suggestions.
    const suggestionsBefore = await PartnerService.listPublicSuggestions({ type: "vendor" });
    expect(suggestionsBefore.items).toHaveLength(0);

    // Missing mandatory fields on submit -> 400 + missingFields.
    await expect(PartnerService.submitPartner("partner_user_1")).rejects.toMatchObject({
      status: 400,
      code: "PARTNER_VALIDATION_FAILED",
    });
    const incomplete = validateOnboardingMandatory({ partnerType: "vendor", businessName: "X" });
    expect(incomplete).toEqual(
      expect.arrayContaining(["ownerName", "email", "phonePrimary", "entityType", "address", "city", "state", "pincode", "categoryIds"])
    );

    // Update via register with full fields, then submit.
    const reg2 = await PartnerService.registerPartner({ uid: "partner_user_1" }, FULL_PARTNER_BODY);
    expect(reg2.status).toBe("draft");
    const submitted = await PartnerService.submitPartner("partner_user_1");
    expect(submitted.status).toBe("submitted");
    expect(mockFs.get("partner_onboarding", "partner_user_1")?.status).toBe("submitted");
  });

  it("blocks approval until a verification document or DigiLocker result exists, then publishes catalog record", async () => {
    await PartnerService.registerPartner({ uid: "partner_user_1" }, FULL_PARTNER_BODY);
    await PartnerService.submitPartner("partner_user_1");

    await expect(PartnerService.approvePartner("admin_1", "partner_user_1")).rejects.toMatchObject({
      status: 409,
      code: "PARTNER_DOCUMENTS_REQUIRED",
    });

    // Add ID proof via base64 JSON path -> chunked Firestore storage.
    const doc = await PartnerService.addDocument("partner_user_1", {
      type: "id_proof",
      name: "aadhaar.txt",
      mimeType: "text/plain",
      base64: Buffer.from("id-proof-content").toString("base64"),
    });
    expect(doc.document.storage).toBe("firestore_chunks");
    expect(doc.document.chunkCount).toBe(1);
    expect(mockFs.get("partner_documents", doc.document.documentId)?.verified).toBe(false);

    // Download works for owner and admin, blocked for other users.
    const dl = await PartnerService.getDocumentForDownload({ uid: "partner_user_1", role: "user" }, doc.document.documentId);
    expect(dl.buffer?.toString("utf8")).toBe("id-proof-content");
    await expect(
      PartnerService.getDocumentForDownload({ uid: "someone_else", role: "user" }, doc.document.documentId)
    ).rejects.toMatchObject({ status: 403 });

    const approved = await PartnerService.approvePartner("admin_1", "partner_user_1");
    expect(approved.partner.status).toBe("approved");
    expect(approved.partner.verified).toBe(true);
    expect(approved.partner.approvedAt).toBeTruthy();
    expect(approved.partner.publishedAt).toBeTruthy();

    const published = mockFs.get("vendors", "partner_vendor_partner_user_1")!;
    expect(published).toMatchObject({
      approvalStatus: "approved",
      verified: true,
      status: "active",
      source: "partner_onboarding",
      categoryIds: ["cat_catering"],
      city: "Raipur",
    });
    expect(published.publishedAt).toBeTruthy();

    // Public suggestions now include the approved vendor.
    const suggestions = await PartnerService.listPublicSuggestions({
      type: "vendor",
      city: "raipur",
      categoryId: "cat_catering",
      q: "royal",
    });
    expect(suggestions.items).toHaveLength(1);
    expect(suggestions.items[0]).toMatchObject({
      id: "partner_vendor_partner_user_1",
      type: "vendor",
      name: "Royal Catering",
      verified: true,
      city: "Raipur",
    });
  });

  it("rejects with reason, allows resubmission, and excludes scraped/unapproved records from suggestions", async () => {
    await PartnerService.registerPartner({ uid: "partner_user_2" }, { ...FULL_PARTNER_BODY, email: "two@example.com" });
    await PartnerService.submitPartner("partner_user_2");
    await expect(PartnerService.rejectPartner("admin_1", "partner_user_2", "")).rejects.toMatchObject({ status: 400 });
    const rejected = await PartnerService.rejectPartner("admin_1", "partner_user_2", "GSTIN mismatch");
    expect(rejected.partner.status).toBe("rejected");
    expect(rejected.partner.rejectionReason).toBe("GSTIN mismatch");
    expect(mockFs.get("vendors", "partner_vendor_partner_user_2")).toMatchObject({
      approvalStatus: "rejected",
      verified: false,
      status: "draft",
    });

    // Resubmit after rejection is allowed.
    await PartnerService.registerPartner({ uid: "partner_user_2" }, { ...FULL_PARTNER_BODY, email: "two@example.com" });
    expect(mockFs.get("partner_onboarding", "partner_user_2")?.status).toBe("draft");
    const resubmitted = await PartnerService.submitPartner("partner_user_2");
    expect(resubmitted.status).toBe("submitted");

    // Scraped vendor: status active + verified true but NO approvalStatus.
    mockFs.seed("vendors", "vend_scraped_1", {
      businessName: "Scraped Vendor",
      categoryIds: ["cat_catering"],
      city: "Raipur",
      status: "active",
      verified: true,
      source: "venuelook",
    });
    // Unapproved partner-like record with approvalStatus draft.
    mockFs.seed("vendors", "vend_draft_1", {
      businessName: "Unapproved Partner",
      categoryIds: ["cat_catering"],
      city: "Raipur",
      status: "active",
      verified: true,
      approvalStatus: "draft",
    });
    const suggestions = await PartnerService.listPublicSuggestions({ type: "vendor" });
    expect(suggestions.items).toHaveLength(0);
  });

  it("supports venue approval, capacity/budget filters and category/search matching", async () => {
    await PartnerService.registerPartner(
      { uid: "venue_user_1" },
      {
        ...FULL_PARTNER_BODY,
        partnerType: "venue",
        businessName: "Grand Palace Banquet",
        displayName: "Grand Palace",
        categoryIds: ["cat_venue"],
        city: "Mumbai",
      }
    );
    await PartnerService.submitPartner("venue_user_1");
    await PartnerService.addDocument("venue_user_1", { type: "trade_licence", url: "https://example.com/licence.pdf" });
    await PartnerService.approvePartner("admin_1", "venue_user_1");
    // Give the published venue capacity/price/image fields for filter checks.
    const venueRef = mockFs.get("venues", "partner_venue_venue_user_1")!;
    mockFs.seed("venues", "partner_venue_venue_user_1", {
      ...venueRef,
      capacity: 500,
      priceFrom: 150000,
      images: ["https://example.com/hall.jpg"],
    });
    const match = await PartnerService.listPublicSuggestions({
      type: "venue",
      city: "mumbai",
      minCapacity: 400,
      maxBudget: 200000,
    });
    expect(match.items).toHaveLength(1);
    expect(match.items[0]).toMatchObject({
      type: "venue",
      capacity: 500,
      priceFrom: 150000,
      image: "https://example.com/hall.jpg",
      verified: true,
    });
    const tooSmall = await PartnerService.listPublicSuggestions({ type: "venue", minCapacity: 800 });
    expect(tooSmall.items).toHaveLength(0);
    const tooExpensive = await PartnerService.listPublicSuggestions({ type: "venue", maxBudget: 100000 });
    expect(tooExpensive.items).toHaveLength(0);
  });
});

describe("DigiLocker fail-closed + callback flow", () => {
  const envBackup: Record<string, string | undefined> = {};
  const envKeys = [
    "DIGILOCKER_CLIENT_ID",
    "DIGILOCKER_CLIENT_SECRET",
    "DIGILOCKER_REDIRECT_URI",
    "DIGILOCKER_TOKEN_URL",
    "DIGILOCKER_USER_URL",
    "DIGILOCKER_DOCS_URL",
  ];

  beforeEach(() => {
    mockFs.reset();
    for (const k of envKeys) {
      envBackup[k] = process.env[k];
      delete process.env[k];
    }
    mockUser = { uid: "partner_user_1", role: "user" };
  });

  afterEach(() => {
    for (const k of envKeys) {
      if (envBackup[k] === undefined) delete process.env[k];
      else process.env[k] = envBackup[k];
    }
    jest.restoreAllMocks();
  });

  it("returns configured:false / 503 when DigiLocker env vars are absent", async () => {
    const app = express();
    app.use(express.json());
    app.use("/api/partner", partnerRouter);
    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    const base = `http://127.0.0.1:${(server.address() as any).port}`;
    try {
      const statusRes = await axios.get(`${base}/api/partner/digilocker/status`);
      expect(statusRes.status).toBe(200);
      expect(statusRes.data).toMatchObject({ configured: false, linked: false, verified: false });
      const startErr = await axios.get(`${base}/api/partner/digilocker/start`).catch((e) => e);
      expect(startErr.response.status).toBe(503);
      expect(startErr.response.data).toMatchObject({ configured: false, code: "DIGILOCKER_NOT_CONFIGURED" });
      const callbackErr = await axios.get(`${base}/api/partner/digilocker/callback?code=x&state=y`).catch((e) => e);
      expect(callbackErr.response.status).toBe(503);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it("starts OAuth with state, exchanges code, stores linked docs and never marks verified without a real result", async () => {
    process.env.DIGILOCKER_CLIENT_ID = "test-client";
    process.env.DIGILOCKER_CLIENT_SECRET = "test-secret";
    process.env.DIGILOCKER_REDIRECT_URI = "https://api.eventalogy.com/api/partner/digilocker/callback";
    process.env.DIGILOCKER_TOKEN_URL = "https://digilocker.test/token";
    process.env.DIGILOCKER_USER_URL = "https://digilocker.test/user";
    process.env.DIGILOCKER_DOCS_URL = "https://digilocker.test/docs";

    await PartnerService.registerPartner({ uid: "partner_user_1" }, FULL_PARTNER_BODY);

    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ access_token: "tok_1" }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ id: "dl_user_1", verified: false }) })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ items: [{ id: "doc_1", name: "Aadhaar Card", type: "aadhaar", verified: false }] }),
      });
    (global as any).fetch = fetchMock;

    const start = await (await import("../services/partner_digilocker_service")).PartnerDigiLockerService.start(
      "partner_user_1"
    );
    expect(start.configured).toBe(true);
    expect(start.url).toContain("client_id=test-client");
    expect(start.url).toContain(`state=${start.state}`);
    expect(start.url).toContain(encodeURIComponent("https://api.eventalogy.com/api/partner/digilocker/callback"));

    const callback = await (await import("../services/partner_digilocker_service")).PartnerDigiLockerService.handleCallback(
      { code: "auth-code-1", state: start.state }
    );
    expect(callback.configured).toBe(true);
    expect(callback.linked).toBe(true);
    // Provider returned verified:false -> must NOT be marked verified.
    expect(callback.verified).toBe(false);
    expect(callback.documents).toHaveLength(1);
    expect(callback.documents[0]).toMatchObject({ source: "digilocker", verified: false, name: "Aadhaar Card" });
    expect(fetchMock).toHaveBeenCalledTimes(3);

    const onboarding = mockFs.get("partner_onboarding", "partner_user_1")!;
    expect(onboarding.digilocker).toMatchObject({ linked: true, verified: false });
    expect(onboarding.verified).not.toBe(true);

    const status = await (await import("../services/partner_digilocker_service")).PartnerDigiLockerService.getStatus(
      "partner_user_1"
    );
    expect(status).toMatchObject({ configured: true, linked: true, verified: false });

    // State is one-time use.
    await expect(
      (await import("../services/partner_digilocker_service")).PartnerDigiLockerService.handleCallback({
        code: "auth-code-1",
        state: start.state,
      })
    ).rejects.toMatchObject({ status: 400, code: "DIGILOCKER_INVALID_STATE" });
  });
});

describe("Partner routes, leads and admin gating", () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json({ limit: "5mb" }));
    app.use("/api/partner", partnerRouter);
    app.use("/api/partner-leads", partnerLeadRouter);
    app.use("/api/admin", platformAdminRouter);
    app.use("/api/public", publicRouter);
    server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    baseUrl = `http://127.0.0.1:${(server.address() as any).port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(() => {
    mockFs.reset();
    mockUser = { uid: "partner_user_1", role: "user", email: "owner@example.com", name: "Partner One" };
    delete process.env.DIGILOCKER_CLIENT_ID;
    delete process.env.DIGILOCKER_CLIENT_SECRET;
    delete process.env.DIGILOCKER_REDIRECT_URI;
  });

  it("runs register -> me -> submit -> documents -> admin approve over HTTP with admin gating", async () => {
    const reg = await axios.post(`${baseUrl}/api/partner/register`, FULL_PARTNER_BODY, authHeader());
    expect(reg.status).toBe(200);
    expect(reg.data).toMatchObject({ partnerId: "partner_user_1", status: "draft" });

    const me = await axios.get(`${baseUrl}/api/partner/me`, authHeader());
    expect(me.status).toBe(200);
    expect(me.data.partner.partnerType).toBe("vendor");

    const sub = await axios.post(`${baseUrl}/api/partner/submit`, {}, authHeader());
    expect(sub.data.status).toBe("submitted");

    // Non-admin blocked from platform admin routes.
    const blocked = await axios.get(`${baseUrl}/api/admin/partners`).catch((e) => e);
    expect(blocked.response.status).toBe(403);

    mockUser = { uid: "admin_1", role: "admin", email: "admin@example.com" };
    const list = await axios.get(`${baseUrl}/api/admin/partners?status=submitted`);
    expect(list.status).toBe(200);
    expect(list.data.partners).toHaveLength(1);

    mockUser = { uid: "partner_user_1", role: "user", email: "owner@example.com" };
    const docRes = await axios.post(
      `${baseUrl}/api/partner/documents`,
      { type: "gst_certificate", name: "gst.txt", mimeType: "text/plain", base64: Buffer.from("gst-cert").toString("base64") },
      authHeader()
    );
    expect(docRes.status).toBe(201);
    const docId = docRes.data.document.documentId;
    const download = await axios.get(`${baseUrl}/api/partner/documents/${docId}/download`, authHeader());
    expect(download.status).toBe(200);
    expect(download.data).toBe("gst-cert");

    mockUser = { uid: "admin_1", role: "admin" };
    const approve = await axios.post(`${baseUrl}/api/admin/partners/partner_user_1/approve`, {});
    expect(approve.status).toBe(200);
    expect(approve.data.partner.status).toBe("approved");

    // Public suggestions endpoint (unauthenticated) exposes only approved+verified+active.
    const pub = await axios.get(`${baseUrl}/api/public/partners/suggestions?type=vendor&city=Raipur`);
    expect(pub.status).toBe(200);
    expect(pub.data.items).toHaveLength(1);
    expect(pub.data.items[0].verified).toBe(true);
  });

  it("creates unlimited partner leads, lists mine, and lets admin update status", async () => {
    for (let i = 0; i < 3; i++) {
      const res = await axios.post(
        `${baseUrl}/api/partner-leads`,
        {
          type: i % 2 === 0 ? "vendor" : "venue",
          name: `Lead ${i}`,
          phone: "9876543210",
          city: "Raipur",
          eventId: "evt_1",
          userId: "spoofed_user",
        },
        authHeader()
      );
      expect(res.status).toBe(201);
      expect(res.data.lead.userId).toBe("partner_user_1");
      expect(res.data.lead.status).toBe("new");
    }
    const badType = await axios
      .post(`${baseUrl}/api/partner-leads`, { type: "dj", name: "Bad", phone: "9876543210" }, authHeader())
      .catch((e) => e);
    expect(badType.response.status).toBe(400);
    const badPhone = await axios
      .post(`${baseUrl}/api/partner-leads`, { type: "vendor", name: "Bad", phone: "123" }, authHeader())
      .catch((e) => e);
    expect(badPhone.response.status).toBe(400);

    // Another user's leads stay isolated.
    mockUser = { uid: "other_user", role: "user" };
    const otherMine = await axios.get(`${baseUrl}/api/partner-leads/mine`, authHeader());
    expect(otherMine.data.leads).toHaveLength(0);

    mockUser = { uid: "partner_user_1", role: "user" };
    const mine = await axios.get(`${baseUrl}/api/partner-leads/mine`, authHeader());
    expect(mine.data.leads).toHaveLength(3);
    const leadId = mine.data.leads[0].leadId;

    // Non-admin cannot access admin lead list/update.
    const denied = await axios.get(`${baseUrl}/api/admin/partner-leads`).catch((e) => e);
    expect(denied.response.status).toBe(403);

    mockUser = { uid: "admin_1", role: "admin" };
    const list = await axios.get(`${baseUrl}/api/admin/partner-leads?status=new`);
    expect(list.data.leads).toHaveLength(3);
    const patched = await axios.patch(`${baseUrl}/api/admin/partner-leads/${leadId}`, {
      status: "contacted",
      note: "Called, will share onboarding form",
    });
    expect(patched.status).toBe(200);
    expect(patched.data.lead).toMatchObject({ status: "contacted", lastNote: "Called, will share onboarding form" });
    expect(patched.data.lead.statusHistory).toHaveLength(1);
    const badStatus = await axios
      .patch(`${baseUrl}/api/admin/partner-leads/${leadId}`, { status: "unknown" })
      .catch((e) => e);
    expect(badStatus.response.status).toBe(400);
  });
});
