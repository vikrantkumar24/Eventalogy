/**
 * Dynamic work order tests (Platform V2 — 31 Dec 2026):
 * from-plan drafting, admin send + 24h/36h windows, outbox notifications,
 * quote/accept/decline, expiry, changes delta-to-final-unpaid, login-gated share.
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

let mockUser: any = { uid: "owner_1", role: "user", email: "owner@example.com", name: "Owner One" };
jest.mock("../middleware/auth", () => ({
  verifyFirebaseToken: function verifyFirebaseToken(req: any, _res: any, next: any) {
    req.user = mockUser;
    next();
  },
}));

import {
  WorkOrderService,
  applyDeltaToSchedule,
  buildPaymentSchedule,
  WORK_ORDER_STATUSES,
} from "../services/work_order_service";
import { workOrderRouter } from "../api/work_order_routes";
import { platformAdminRouter } from "../api/platform_admin_routes";

const OWNER = { uid: "owner_1", role: "user", email: "owner@example.com" };
const ADMIN = { uid: "admin_1", role: "admin", email: "admin@example.com" };
const PARTNER = { uid: "p_vendor_1", role: "vendor" };
const OUTSIDER = { uid: "outsider_1", role: "user" };

function seedBaseData() {
  mockFs.seed("partner_onboarding", "p_vendor_1", {
    partnerId: "p_vendor_1",
    partnerType: "vendor",
    businessName: "Royal Catering",
    ownerName: "Aarav",
    phonePrimary: "9876543210",
    whatsapp: "9876543210",
    email: "royal@example.com",
    status: "approved",
  });
  mockFs.seed("users", "owner_1", {
    uid: "owner_1",
    name: "Owner One",
    email: "owner@example.com",
    phone: "9000000001",
  });
  mockFs.seed("event_designs", "design_1", {
    designId: "design_1",
    ownerId: "owner_1",
    eventTitle: "Wedding Gala",
    guestCount: 200,
    eventsDateStr: "2026-12-31",
    room: { lengthM: 20, widthM: 15, ceilingHeightM: 6, openSky: false, areaM2: 300 },
    bom: [
      { itemType: "audio", label: "Line Array Speaker", quantity: 4, unit: "pcs", unitPricePaise: 500000 },
      { itemType: "lighting", label: "LED Par Light", quantity: 6, unit: "pcs", unitPricePaise: 100000 },
    ],
    objects: [
      { id: "o1", type: "round_table", label: "Round Table", layer: "seating" },
      { id: "o2", type: "round_table", label: "Round Table", layer: "seating" },
      { id: "o3", type: "speaker", label: "Line Array Speaker", layer: "equipment" },
    ],
  });
  mockFs.seed("events", "evt_1", {
    eventId: "evt_1",
    title: "Wedding Gala",
    eventDate: "2026-12-31",
    city: "Raipur",
    guestCount: 200,
  });
}

async function createTwoDrafts() {
  const result = await WorkOrderService.generateFromPlan(OWNER, {
    designId: "design_1",
    eventId: "evt_1",
    paymentModel: "30_50_20",
    candidates: [
      { type: "vendor", entityId: "p_vendor_1", name: "Royal Catering" },
      {
        type: "venue",
        name: "Grand Hall",
        external: true,
        contact: { name: "Hall Manager", phone: "9998887776", email: "hall@example.com", city: "Raipur" },
      },
    ],
  });
  return result.workOrders;
}

describe("WorkOrderService", () => {
  beforeEach(() => {
    mockFs.reset();
    seedBaseData();
    delete process.env.WHATSAPP_ACCESS_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    delete process.env.RESEND_API_KEY;
    delete process.env.EMAIL_FROM;
    delete process.env.NOTIFICATION_EMAIL_FROM;
    // Keep the deterministic path in unit tests even if a provider key exists in the shell env.
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.GEMINI_API_KEY;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("builds separate deterministic vendor and venue draft work orders from the plan (no AI prices)", async () => {
    const workOrders = await createTwoDrafts();
    expect(workOrders).toHaveLength(2);

    const vendorWo = workOrders.find((w) => w.type === "vendor")!;
    const venueWo = workOrders.find((w) => w.type === "venue")!;

    expect(vendorWo).toMatchObject({
      ownerId: "owner_1",
      designId: "design_1",
      eventId: "evt_1",
      partnerId: "p_vendor_1",
      status: "draft",
      version: 1,
      responseWindowHours: 24,
      responseDueAt: null,
      subtotal: 0,
      taxes: 0,
      quotedTotal: 0,
      acceptedQuoteTotal: 0,
    });
    expect(vendorWo.externalContact).toBeNull();
    expect(vendorWo.venueDetails).toBeNull();
    expect(vendorWo.vendorRequirements).toMatchObject({ city: "Raipur", eventDate: "2026-12-31" });
    expect(vendorWo.scopeItems.map((i) => i.itemName)).toEqual(["Line Array Speaker", "LED Par Light"]);
    // Vendor supplies rates later — imported plan items start with rate 0 (ignoring design catalog price).
    expect(vendorWo.scopeItems.every((i) => i.rate === 0 && i.amount === 0)).toBe(true);
    expect(vendorWo.schedule.eventDate).toBe("2026-12-31");
    expect(vendorWo.paymentSchedule.model).toBe("30_50_20");
    expect(vendorWo.paymentSchedule.milestones.map((m) => m.key)).toEqual(["booking_30", "production_50", "final_20"]);

    expect(venueWo).toMatchObject({
      type: "venue",
      partnerId: null,
      status: "draft",
      responseWindowHours: 36,
    });
    expect(venueWo.vendorRequirements).toBeNull();
    expect(venueWo.externalContact).toMatchObject({ name: "Hall Manager", phone: "9998887776", email: "hall@example.com" });
    expect(venueWo.venueDetails).toMatchObject({ venueName: "Grand Hall", guestCount: 200 });
    expect(venueWo.scopeItems).toEqual([
      expect.objectContaining({ itemName: "Round Table", quantity: 2, unit: "pcs", rate: 0, amount: 0 }),
    ]);

    // Version history entries recorded.
    expect(mockFs.all("work_order_versions")).toHaveLength(2);
    expect(mockFs.all("work_order_versions").every((v: any) => v.version === 1)).toBe(true);
  });

  it("enforces owner/admin authorization for from-plan and admin-only send; outbox records skipped channels", async () => {
    await expect(
      WorkOrderService.generateFromPlan(OUTSIDER, { designId: "design_1", ownerId: "owner_1", candidates: [] })
    ).rejects.toMatchObject({ status: 403 });

    // Only non-admin: cannot send.
    const drafts = await createTwoDrafts();
    const vendorWo = drafts[0];
    await expect(WorkOrderService.sendWorkOrder(OWNER, vendorWo.workOrderId)).rejects.toMatchObject({ status: 403 });

    const sentVendor = await WorkOrderService.sendWorkOrder(ADMIN, vendorWo.workOrderId);
    expect(sentVendor.workOrder.status).toBe("sent");
    expect(sentVendor.workOrder.responseWindowHours).toBe(24);
    const dueMs = new Date(sentVendor.workOrder.responseDueAt!).getTime();
    const sentMs = new Date(sentVendor.workOrder.sentAt!).getTime();
    expect(dueMs - sentMs).toBe(24 * 60 * 60 * 1000);
    expect(sentVendor.share.path).toBe(`/work-order/${sentVendor.share.token}`);
    expect(mockFs.get("work_order_shares", sentVendor.share.token)).toMatchObject({
      workOrderId: vendorWo.workOrderId,
      createdBy: "admin_1",
    });
    expect(sentVendor.outbox).toHaveLength(2);
    const wa = sentVendor.outbox.find((o) => o.channel === "whatsapp")!;
    const email = sentVendor.outbox.find((o) => o.channel === "email")!;
    expect(wa).toMatchObject({ to: "9876543210", status: "skipped", reason: "whatsapp_not_configured" });
    expect(email).toMatchObject({ to: "royal@example.com", status: "skipped", reason: "email_not_configured" });
    expect(sentVendor.outbox.some((o) => o.channel === "sms")).toBe(false);
    expect(mockFs.all("notification_outbox")).toHaveLength(2);

    // Venue (external contact) gets 36h window and external contact is the recipient.
    const venueWo = drafts[1];
    const sentVenue = await WorkOrderService.sendWorkOrder(ADMIN, venueWo.workOrderId);
    expect(sentVenue.workOrder.responseWindowHours).toBe(36);
    expect(
      new Date(sentVenue.workOrder.responseDueAt!).getTime() - new Date(sentVenue.workOrder.sentAt!).getTime()
    ).toBe(36 * 60 * 60 * 1000);
    expect(sentVenue.outbox.map((o) => o.to).sort()).toEqual(["9998887776", "hall@example.com"]);
    expect(sentVenue.outbox.every((o) => o.status === "skipped")).toBe(true);

    // Second send of already-sent WO blocked.
    await expect(WorkOrderService.sendWorkOrder(ADMIN, vendorWo.workOrderId)).rejects.toMatchObject({ status: 409 });

    // Optional responseWindowHours override (e.g. tests/admin override).
    const overrideDraft = (
      await WorkOrderService.generateFromPlan(OWNER, {
        designId: "design_1",
        candidates: [{ type: "vendor", entityId: "p_vendor_1", name: "Royal Catering" }],
      })
    ).workOrders[0];
    const sentOverride = await WorkOrderService.sendWorkOrder(ADMIN, overrideDraft.workOrderId, {
      responseWindowHours: 2,
    });
    expect(sentOverride.workOrder.responseWindowHours).toBe(2);
    expect(
      new Date(sentOverride.workOrder.responseDueAt!).getTime() - new Date(sentOverride.workOrder.sentAt!).getTime()
    ).toBe(2 * 60 * 60 * 1000);
  });

  it("supports partner quote, accept (100% payout schedule) and decline with access control", async () => {
    const drafts = await createTwoDrafts();
    const [wo1, wo2] = drafts;
    await WorkOrderService.sendWorkOrder(ADMIN, wo1.workOrderId);
    await WorkOrderService.sendWorkOrder(ADMIN, wo2.workOrderId);

    // Owner/outsider cannot quote.
    await expect(
      WorkOrderService.quoteWorkOrder(OWNER, wo1.workOrderId, { scopeItems: [] })
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      WorkOrderService.quoteWorkOrder(OUTSIDER, wo1.workOrderId, { scopeItems: [] })
    ).rejects.toMatchObject({ status: 403 });

    const quoted = await WorkOrderService.quoteWorkOrder(PARTNER, wo1.workOrderId, {
      scopeItems: [
        { itemName: "Line Array Speaker", specification: "audio", unit: "pcs", quantity: 4, rate: 10000 },
        { itemName: "LED Par Light", unit: "pcs", quantity: 6, rate: 0 },
      ],
      taxes: 5000,
      notes: "Including delivery",
    });
    expect(quoted.workOrder).toMatchObject({
      status: "sent", // stays sent until accepted
      subtotal: 40000,
      taxes: 5000,
      quotedTotal: 45000,
    });
    expect(quoted.workOrder.vendorQuote).toMatchObject({ quotedTotal: 45000, notes: "Including delivery" });

    const accepted = await WorkOrderService.acceptWorkOrder(PARTNER, wo1.workOrderId, {});
    expect(accepted.workOrder).toMatchObject({
      status: "accepted",
      acceptedQuoteTotal: 45000,
      quotedTotal: 45000,
    });
    expect(accepted.workOrder.paymentSchedule.total).toBe(45000);
    const amounts = accepted.workOrder.paymentSchedule.milestones.map((m) => m.amount);
    expect(amounts).toEqual([13500, 22500, 9000]);
    // Vendor gets 100% of accepted quote — no platform margin/deduction fields applied.
    expect(amounts.reduce((a, b) => a + b, 0)).toBe(45000);
    expect(accepted.workOrder.paymentSchedule.creditAdjustments).toEqual([]);

    // External venue contact has no login; admin can record decline on their behalf.
    const declined = await WorkOrderService.declineWorkOrder(ADMIN, wo2.workOrderId, { reason: "Venue unavailable" });
    expect(declined.workOrder).toMatchObject({ status: "declined", declineReason: "Venue unavailable" });
    // Unrelated users cannot decline.
    await expect(
      WorkOrderService.declineWorkOrder(OUTSIDER, wo1.workOrderId, { reason: "x" })
    ).rejects.toMatchObject({ status: 403 });

    // List APIs: owner sees own, partner sees assigned, admin sees all.
    const ownerList = await WorkOrderService.listMine(OWNER);
    expect(ownerList).toHaveLength(2);
    await expect(WorkOrderService.listMine(OWNER, "someone_else")).rejects.toMatchObject({ status: 403 });
    const partnerList = await WorkOrderService.listWorkOrders(PARTNER, { status: "accepted" });
    expect(partnerList.map((w) => w.workOrderId)).toEqual([wo1.workOrderId]);
    const adminList = await WorkOrderService.listWorkOrders(ADMIN);
    expect(adminList).toHaveLength(2);
  });

  it("expires sent work orders past the response window and blocks accept/quote", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-12-31T10:00:00.000Z"));
    const wo = (
      await WorkOrderService.generateFromPlan(OWNER, {
        designId: "design_1",
        candidates: [{ type: "vendor", entityId: "p_vendor_1", name: "Royal Catering" }],
      })
    ).workOrders[0];
    await WorkOrderService.sendWorkOrder(ADMIN, wo.workOrderId);
    expect(mockFs.get("work_orders", wo.workOrderId)?.responseDueAt).toBe("2027-01-01T10:00:00.000Z");

    // Still within window at due time exactly.
    jest.setSystemTime(new Date("2027-01-01T10:00:00.000Z"));
    const stillValid = await WorkOrderService.getWorkOrder(OWNER, wo.workOrderId);
    expect(stillValid.status).toBe("sent");

    // One minute past the 24h window -> expired and blocked.
    jest.setSystemTime(new Date("2027-01-01T10:01:00.000Z"));
    await expect(
      WorkOrderService.acceptWorkOrder(PARTNER, wo.workOrderId, { quotedTotal: 50000 })
    ).rejects.toMatchObject({ status: 409, code: "WORK_ORDER_EXPIRED" });
    expect(mockFs.get("work_orders", wo.workOrderId)?.status).toBe("expired");

    // Admin expire endpoint helper reports expired work orders; list auto-marks too.
    const wo2 = (
      await WorkOrderService.generateFromPlan(OWNER, {
        designId: "design_1",
        candidates: [{ type: "vendor", entityId: "p_vendor_1", name: "Royal Catering" }],
      })
    ).workOrders[0];
    await WorkOrderService.sendWorkOrder(ADMIN, wo2.workOrderId);
    jest.setSystemTime(new Date("2027-01-02T12:00:00.000Z"));
    const expiredRun = await WorkOrderService.expireWorkOrders();
    expect(expiredRun.expired.map((w) => w.workOrderId)).toContain(wo2.workOrderId);
    expect(mockFs.get("work_orders", wo2.workOrderId)?.status).toBe("expired");
  });

  it("handles owner change request -> partner revise -> owner approve adding delta to final unpaid milestone", async () => {
    const wo = (
      await WorkOrderService.generateFromPlan(OWNER, {
        designId: "design_1",
        candidates: [{ type: "vendor", entityId: "p_vendor_1", name: "Royal Catering" }],
      })
    ).workOrders[0];
    await WorkOrderService.sendWorkOrder(ADMIN, wo.workOrderId);
    await WorkOrderService.quoteWorkOrder(PARTNER, wo.workOrderId, {
      scopeItems: [{ itemName: "Line Array Speaker", unit: "pcs", quantity: 4, rate: 10000 }],
      taxes: 5000,
    });
    await WorkOrderService.acceptWorkOrder(PARTNER, wo.workOrderId, {});
    const acceptedDoc = mockFs.get("work_orders", wo.workOrderId)!;
    expect(acceptedDoc.acceptedQuoteTotal).toBe(45000);

    // Non-owner cannot create change.
    await expect(
      WorkOrderService.createChange(OUTSIDER, wo.workOrderId, { description: "Hack" })
    ).rejects.toMatchObject({ status: 403 });

    const created = await WorkOrderService.createChange(OWNER, wo.workOrderId, {
      description: "Add 2 wireless mics",
      deltaItems: [{ itemName: "Wireless Mic", unit: "pcs", quantity: 2 }],
    });
    expect(created.change).toMatchObject({ status: "pending_vendor", description: "Add 2 wireless mics" });
    expect(created.workOrder.status).toBe("change_pending_vendor");
    expect(created.workOrder.pendingChangeId).toBe(created.change.changeId);
    expect(created.outbox.length).toBe(2); // partner notified via WhatsApp + email

    // Non-partner cannot revise.
    await expect(
      WorkOrderService.reviseChange(OUTSIDER, wo.workOrderId, created.change.changeId, {
        scopeItems: [{ itemName: "x", unit: "pcs", quantity: 1, rate: 1 }],
        revisedTotal: 46000,
      })
    ).rejects.toMatchObject({ status: 403 });

    const revised = await WorkOrderService.reviseChange(PARTNER, wo.workOrderId, created.change.changeId, {
      scopeItems: [
        { itemName: "Line Array Speaker", unit: "pcs", quantity: 4, rate: 10000 },
        { itemName: "Wireless Mic", unit: "pcs", quantity: 2, rate: 5000 },
      ],
      revisedTotal: 55000,
      notes: "Includes 2 mics",
    });
    expect(revised.change).toMatchObject({ status: "pending_owner" });
    expect(revised.change.vendorRevision).toMatchObject({ revisedTotal: 55000, notes: "Includes 2 mics" });
    expect(revised.workOrder.status).toBe("change_pending_owner");
    expect(revised.outbox.length).toBe(2); // owner notified

    // Partner cannot approve own revision.
    await expect(
      WorkOrderService.approveChange(PARTNER, wo.workOrderId, created.change.changeId)
    ).rejects.toMatchObject({ status: 403 });

    const approved = await WorkOrderService.approveChange(OWNER, wo.workOrderId, created.change.changeId);
    expect(approved.delta).toBe(10000);
    expect(approved.version).toBe(2);
    expect(approved.change).toMatchObject({
      status: "approved",
      delta: 10000,
      previousAcceptedTotal: 45000,
      revisedTotal: 55000,
    });
    expect(approved.workOrder).toMatchObject({
      status: "change_approved",
      version: 2,
      acceptedQuoteTotal: 55000,
      quotedTotal: 55000,
      pendingChangeId: null,
    });
    const milestones = approved.workOrder.paymentSchedule.milestones;
    // Delta added to final unpaid milestone; earlier unpaid milestones untouched.
    expect(milestones.map((m) => m.amount)).toEqual([13500, 22500, 19000]);
    expect(milestones.every((m) => m.status !== "paid")).toBe(true);
    expect(approved.workOrder.paymentSchedule.total).toBe(55000);
    // New version snapshot saved and partner notified.
    const versions = mockFs.all("work_order_versions").filter((v: any) => v.workOrderId === wo.workOrderId && v.version === 2);
    expect(versions).toHaveLength(1);
    expect(approved.outbox.length).toBe(2);

    // Reject flow: nothing confirmed, status restored to accepted.
    const change2 = await WorkOrderService.createChange(OWNER, wo.workOrderId, {
      description: "Add LED wall",
    });
    const rev2 = await WorkOrderService.reviseChange(PARTNER, wo.workOrderId, change2.change.changeId, {
      scopeItems: [{ itemName: "LED Wall", unit: "sqft", quantity: 10, rate: 1000 }],
      revisedTotal: 65000,
    });
    const rejected = await WorkOrderService.rejectChange(OWNER, wo.workOrderId, rev2.change.changeId, {
      reason: "Too expensive",
    });
    expect(rejected.change.status).toBe("rejected");
    expect(rejected.workOrder.status).toBe("accepted");
    expect(rejected.workOrder.acceptedQuoteTotal).toBe(55000);
    expect(rejected.workOrder.paymentSchedule.milestones.map((m) => m.amount)).toEqual([13500, 22500, 19000]);
  });

  it("never modifies paid milestones when applying change delta (picks final unpaid; appends adjustment if all paid)", async () => {
    // Case 1: final milestone paid -> delta goes to last remaining unpaid (production_50).
    const schedule = {
      model: "30_50_20",
      total: 100000,
      milestones: [
        { key: "booking_30", label: "30%", ratio: 0.3, amount: 30000, status: "paid", paidAt: "2026-12-01T00:00:00.000Z" },
        { key: "production_50", label: "50%", ratio: 0.5, amount: 50000, status: "pending" },
        { key: "final_20", label: "20%", ratio: 0.2, amount: 20000, status: "paid", paidAt: "2026-12-20T00:00:00.000Z" },
      ],
      creditAdjustments: [],
    };
    mockFs.seed("work_orders", "wo_paid_edge", {
      workOrderId: "wo_paid_edge",
      ownerId: "owner_1",
      type: "vendor",
      partnerId: "p_vendor_1",
      title: "Paid edge WO",
      status: "accepted",
      version: 1,
      scopeItems: [],
      schedule: {},
      subtotal: 100000,
      taxes: 0,
      quotedTotal: 100000,
      acceptedQuoteTotal: 100000,
      paymentSchedule: schedule,
      responseWindowHours: 24,
      responseDueAt: null,
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    });
    const change = await WorkOrderService.createChange(OWNER, "wo_paid_edge", { description: "Extra lighting" });
    await WorkOrderService.reviseChange(PARTNER, "wo_paid_edge", change.change.changeId, {
      scopeItems: [{ itemName: "Extra Lighting", unit: "pcs", quantity: 1, rate: 10000 }],
      revisedTotal: 110000,
    });
    const approved = await WorkOrderService.approveChange(OWNER, "wo_paid_edge", change.change.changeId);
    expect(approved.delta).toBe(10000);
    const ms = approved.workOrder.paymentSchedule.milestones;
    expect(ms.find((m) => m.key === "booking_30")).toMatchObject({ amount: 30000, status: "paid" });
    expect(ms.find((m) => m.key === "final_20")).toMatchObject({ amount: 20000, status: "paid" });
    expect(ms.find((m) => m.key === "production_50")).toMatchObject({ amount: 60000, status: "pending" });
    expect(approved.workOrder.paymentSchedule.total).toBe(110000);

    // Pure helper: all milestones paid -> positive delta appends a new unpaid adjustment milestone.
    const allPaid = {
      model: "50_50",
      total: 100000,
      milestones: [
        { key: "booking_50", label: "50%", ratio: 0.5, amount: 50000, status: "paid" },
        { key: "final_50", label: "50%", ratio: 0.5, amount: 50000, status: "paid" },
      ],
      creditAdjustments: [],
    };
    const withPositive = applyDeltaToSchedule(allPaid, 5000, "chg_1", 105000);
    expect(withPositive.milestones.filter((m) => m.status === "paid").map((m) => m.amount)).toEqual([50000, 50000]);
    expect(withPositive.milestones).toHaveLength(3);
    expect(withPositive.milestones[2]).toMatchObject({ key: "adjustment_chg_1", amount: 5000, status: "pending" });
    expect(withPositive.total).toBe(105000);

    // Pure helper: all paid + negative delta -> credit adjustment, paid milestones untouched.
    const withNegative = applyDeltaToSchedule(allPaid, -3000, "chg_2", 97000);
    expect(withNegative.milestones).toHaveLength(2);
    expect(withNegative.creditAdjustments).toEqual([
      expect.objectContaining({ changeId: "chg_2", amount: -3000 }),
    ]);

    // Default payment schedule distribution sums exactly.
    const sched = buildPaymentSchedule("80_20", 45000);
    expect(sched.milestones.map((m) => m.amount)).toEqual([36000, 9000]);
    expect(sched.milestones.reduce((s, m) => s + m.amount, 0)).toBe(45000);
  });
});

describe("Work order HTTP routes (admin send, login-gated share, expire, changes)", () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use("/api/admin", platformAdminRouter);
    app.use("/api/work-orders", workOrderRouter);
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
    seedBaseData();
    mockUser = OWNER;
    delete process.env.WHATSAPP_ACCESS_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
    delete process.env.RESEND_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.GEMINI_API_KEY;
  });

  it("exposes all expected work order statuses", () => {
    expect(WORK_ORDER_STATUSES).toEqual(
      expect.arrayContaining([
        "draft",
        "sent",
        "accepted",
        "declined",
        "expired",
        "change_pending_vendor",
        "change_pending_owner",
        "change_approved",
        "cancelled",
      ])
    );
  });

  it("gates /api/admin/work-orders/:id/send to admins and creates login-gated share links", async () => {
    const created = await axios.post(
      `${baseUrl}/api/work-orders/from-plan`,
      {
        designId: "design_1",
        candidates: [{ type: "vendor", entityId: "p_vendor_1", name: "Royal Catering" }],
      },
      { headers: { Authorization: "Bearer owner-token" } }
    );
    expect(created.status).toBe(201);
    const woId = created.data.workOrders[0].workOrderId;

    // Owner cannot call admin send.
    const denied = await axios
      .post(`${baseUrl}/api/admin/work-orders/${woId}/send`, {})
      .catch((e) => e);
    expect(denied.response.status).toBe(403);

    mockUser = ADMIN;
    const sent = await axios.post(`${baseUrl}/api/admin/work-orders/${woId}/send`, {});
    expect(sent.status).toBe(200);
    expect(sent.data.workOrder.status).toBe("sent");
    const token = sent.data.share.token;
    expect(sent.data.share.path).toBe(`/work-order/${token}`);

    // Outbox admin endpoint lists skipped channel records.
    const outbox = await axios.get(`${baseUrl}/api/admin/notifications/outbox?workOrderId=${woId}`);
    expect(outbox.data.outbox).toHaveLength(2);
    expect(outbox.data.channels.sms).toMatchObject({ enabled: false });

    // Shared route requires authentication middleware before handler (login-gated, no public route).
    const stack: any[] = (workOrderRouter as any).stack || [];
    const authLayerIndex = stack.findIndex((l) => l.name === "verifyFirebaseToken");
    const sharedLayerIndex = stack.findIndex((l) => l.route?.path === "/shared/:token");
    expect(authLayerIndex).toBeGreaterThanOrEqual(0);
    expect(sharedLayerIndex).toBeGreaterThan(authLayerIndex);

    // Any logged-in user with the token can read the work order.
    mockUser = OUTSIDER;
    const shared = await axios.get(`${baseUrl}/api/work-orders/shared/${token}`);
    expect(shared.status).toBe(200);
    expect(shared.data.workOrder.workOrderId).toBe(woId);

    // Invalid token -> 404.
    const bad = await axios.get(`${baseUrl}/api/work-orders/shared/not-a-token`).catch((e) => e);
    expect(bad.response.status).toBe(404);

    // Owner/outsider cannot create share token; owner can.
    const outsiderShare = await axios.post(`${baseUrl}/api/work-orders/${woId}/share`, {}).catch((e) => e);
    expect(outsiderShare.response.status).toBe(403);
    mockUser = OWNER;
    const ownerShare = await axios.post(`${baseUrl}/api/work-orders/${woId}/share`, {});
    expect(ownerShare.status).toBe(200);
    expect(ownerShare.data.path).toBe(`/work-order/${ownerShare.data.token}`);
  });

  it("runs partner quote/accept and owner change flow over HTTP; admin expire endpoint works", async () => {
    const created = await axios.post(`${baseUrl}/api/work-orders/from-plan`, {
      designId: "design_1",
      candidates: [{ type: "vendor", entityId: "p_vendor_1", name: "Royal Catering" }],
    });
    const woId = created.data.workOrders[0].workOrderId;
    mockUser = ADMIN;
    await axios.post(`${baseUrl}/api/admin/work-orders/${woId}/send`, {});

    mockUser = PARTNER;
    const quote = await axios.post(`${baseUrl}/api/work-orders/${woId}/quote`, {
      scopeItems: [{ itemName: "Line Array Speaker", unit: "pcs", quantity: 4, rate: 10000 }],
      taxes: 0,
    });
    expect(quote.data.workOrder.quotedTotal).toBe(40000);
    const accept = await axios.post(`${baseUrl}/api/work-orders/${woId}/accept`, {});
    expect(accept.data.workOrder.status).toBe("accepted");
    expect(accept.data.workOrder.acceptedQuoteTotal).toBe(40000);

    mockUser = OWNER;
    const change = await axios.post(`${baseUrl}/api/work-orders/${woId}/changes`, {
      description: "Add one mic",
      deltaItems: [{ itemName: "Mic", unit: "pcs", quantity: 1 }],
    });
    expect(change.status).toBe(201);
    const changeId = change.data.change.changeId;

    mockUser = PARTNER;
    const revise = await axios.post(`${baseUrl}/api/work-orders/${woId}/changes/${changeId}/revise`, {
      scopeItems: [{ itemName: "Mic", unit: "pcs", quantity: 1, rate: 5000 }],
      revisedTotal: 45000,
    });
    expect(revise.data.change.status).toBe("pending_owner");

    mockUser = OWNER;
    const approve = await axios.post(`${baseUrl}/api/work-orders/${woId}/changes/${changeId}/approve`, {});
    expect(approve.status).toBe(200);
    expect(approve.data.delta).toBe(5000);
    expect(approve.data.workOrder.acceptedQuoteTotal).toBe(45000);
    // 80-20? default model 30_50_20: 12000 / 20000 / 13000 (8000 + 5000 delta on final unpaid)
    expect(approve.data.workOrder.paymentSchedule.milestones.map((m: any) => m.amount)).toEqual([12000, 20000, 13000]);

    // Admin expire endpoint requires admin.
    const deniedExpire = await axios.post(`${baseUrl}/api/work-orders/expire`, {}).catch((e) => e);
    expect(deniedExpire.response.status).toBe(403);
    mockUser = ADMIN;
    const expire = await axios.post(`${baseUrl}/api/work-orders/expire`, {});
    expect(expire.status).toBe(200);
    expect(expire.data.count).toBeGreaterThanOrEqual(0);
  });
});
