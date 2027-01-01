/**
 * Work-order payment timing gate tests (V3 — 1 Jan 2027).
 * Client payment is allowed only for the work order owner and only when the
 * work order status is `accepted` or `change_approved`. Covers accepted vs
 * draft/sent/expired/declined/pending states, unauthorized users, accepted
 * total + planning fee metadata, dedicated payment-order route, and idempotency.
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

import { paymentRoutes } from "../api/payment_routes";
import { workOrderRouter } from "../api/work_order_routes";

const OWNER = { uid: "owner_1", role: "user", email: "owner@example.com", name: "Owner One" };
const OUTSIDER = { uid: "outsider_1", role: "user", email: "out@example.com", name: "Outsider" };
const PARTNER = { uid: "p_vendor_1", role: "vendor", vendorId: "p_vendor_1" };

function scheduleFor(total: number) {
  const booking = Math.round(total * 0.3 * 100) / 100;
  const production = Math.round(total * 0.5 * 100) / 100;
  const final = Math.round((total - booking - production) * 100) / 100;
  return {
    model: "30_50_20",
    total,
    milestones: [
      { key: "booking_30", label: "30% Booking Deposit", ratio: 0.3, amount: booking, status: "pending" },
      { key: "production_50", label: "50% Production Payment", ratio: 0.5, amount: production, status: "pending" },
      { key: "final_20", label: "20% Completion Balance", ratio: 0.2, amount: final, status: "pending" },
    ],
    creditAdjustments: [],
  };
}

function seedWorkOrder(id: string, status: string, overrides: Record<string, any> = {}) {
  const ready = status === "accepted" || status === "change_approved";
  const total = overrides.acceptedQuoteTotal !== undefined
    ? Number(overrides.acceptedQuoteTotal)
    : ready
    ? 45000
    : 0;
  const doc = {
    workOrderId: id,
    ownerId: "owner_1",
    eventId: "evt_1",
    designId: "design_1",
    type: "vendor",
    partnerId: "p_vendor_1",
    title: "Royal Catering Work Order",
    status,
    version: 1,
    scopeItems: [
      {
        itemName: "Line Array Speaker",
        unit: "pcs",
        quantity: 4,
        rateType: "rental",
        rate: 10000,
        amount: 40000,
      },
    ],
    subtotal: 40000,
    taxes: 5000,
    quotedTotal: 45000,
    acceptedQuoteTotal: total,
    paymentSchedule: scheduleFor(total || 45000),
    responseWindowHours: 24,
    responseDueAt: null,
    createdAt: "2026-12-31T10:00:00.000Z",
    updatedAt: "2026-12-31T10:00:00.000Z",
    ...overrides,
  };
  mockFs.seed("work_orders", id, doc);
  return doc;
}

describe("Work-order payment timing gate", () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use("/api/payments", paymentRoutes);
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
    mockUser = OWNER;
  });

  it("allows the owner to create an order for an accepted work order using acceptedQuoteTotal instalment + planning fee metadata", async () => {
    seedWorkOrder("wo_accepted", "accepted");
    const res = await axios.post(`${baseUrl}/api/payments/create-order`, {
      workOrderId: "wo_accepted",
      // Client-supplied amounts must be ignored.
      amount: 1,
      amountInPaise: 100,
    });
    expect(res.status).toBe(200);
    expect(res.data).toMatchObject({
      success: true,
      workOrderId: "wo_accepted",
      paymentModel: "30_50_20",
      milestoneTranche: "booking_30",
      acceptedQuoteTotal: 45000,
      planningFee: 4999,
      planningTier: "tier_1",
      threeDMode: "none",
      planningFeeBilledSeparately: true,
    });
    // 30% of ₹45,000 = ₹13,500 = 1,350,000 paise.
    expect(res.data.amount).toBe(1350000);
    expect(res.data.orderId).toBeTruthy();
    expect(res.data.paymentSchedule).toMatchObject({
      model: "30_50_20",
      total: 45000,
    });

    const payment = mockFs.all("payments").find((p: any) => p.workOrderId === "wo_accepted");
    expect(payment).toBeDefined();
    expect(payment).toMatchObject({
      workOrderId: "wo_accepted",
      eventId: "evt_1",
      amount: 13500,
      amountInPaise: 1350000,
      status: "pending",
      paymentModel: "30_50_20",
      milestoneTranche: "booking_30",
      metadata: {
        workOrderId: "wo_accepted",
        acceptedQuoteTotal: 45000,
        workOrderTotal: 45000,
        planningFee: 4999,
        planningTier: "tier_1",
        threeDMode: "none",
        planningFeeBilledSeparately: true,
      },
    });

    // Idempotent retry returns the same pending order.
    const retry = await axios.post(`${baseUrl}/api/payments/create-order`, {
      workOrderId: "wo_accepted",
    });
    expect(retry.status).toBe(200);
    expect(retry.data.orderId).toBe(res.data.orderId);
    expect(retry.data.isExisting).toBe(true);
    expect(mockFs.all("payments").filter((p: any) => p.workOrderId === "wo_accepted")).toHaveLength(1);

    // Explicit next milestone computes from the accepted total.
    const next = await axios.post(`${baseUrl}/api/payments/create-order`, {
      workOrderId: "wo_accepted",
      paymentModel: "30_50_20",
      milestoneTranche: "production_50",
    });
    expect(next.status).toBe(200);
    expect(next.data.amount).toBe(2250000); // 50% of ₹45,000
    expect(next.data.milestoneTranche).toBe("production_50");
  });

  it("supports the dedicated owner payment-order route, full_100 and tier planning fee on acceptedQuoteTotal", async () => {
    seedWorkOrder("wo_route", "accepted");
    const routeRes = await axios.post(`${baseUrl}/api/work-orders/wo_route/payment-order`, {});
    expect(routeRes.status).toBe(200);
    expect(routeRes.data).toMatchObject({
      success: true,
      workOrderId: "wo_route",
      milestoneTranche: "booking_30",
      acceptedQuoteTotal: 45000,
    });
    expect(routeRes.data.amount).toBe(1350000);

    // Full payment + larger accepted total => Tier 2 planning fee (₹9,999).
    seedWorkOrder("wo_large", "accepted", {
      acceptedQuoteTotal: 250000,
      paymentSchedule: scheduleFor(250000),
    });
    const full = await axios.post(`${baseUrl}/api/work-orders/wo_large/payment-order`, {
      paymentModel: "full_100",
    });
    expect(full.status).toBe(200);
    expect(full.data).toMatchObject({
      workOrderId: "wo_large",
      paymentModel: "full_100",
      milestoneTranche: "full",
      acceptedQuoteTotal: 250000,
      planningFee: 9999,
      planningTier: "tier_2",
      threeDMode: "optional",
      planningFeeBilledSeparately: true,
    });
    expect(full.data.amount).toBe(25000000); // full accepted total in paise
    const stored = mockFs.get("payments", full.data.paymentId);
    expect(stored).toMatchObject({
      workOrderId: "wo_large",
      amount: 250000,
      metadata: { workOrderId: "wo_large", planningFee: 9999, planningTier: "tier_2" },
    });
  });

  it("allows change_approved work orders and uses the accepted total schedule", async () => {
    seedWorkOrder("wo_change", "change_approved", {
      acceptedQuoteTotal: 55000,
      quotedTotal: 55000,
      paymentSchedule: {
        model: "30_50_20",
        total: 55000,
        milestones: [
          { key: "booking_30", label: "30% Booking Deposit", ratio: 0.3, amount: 13500, status: "paid" },
          { key: "production_50", label: "50% Production Payment", ratio: 0.5, amount: 22500, status: "pending" },
          { key: "final_20", label: "20% Completion Balance", ratio: 0.2, amount: 19000, status: "pending" },
        ],
        creditAdjustments: [],
      },
    });

    // Next unpaid milestone is production_50 (booking_30 already paid).
    const next = await axios.post(`${baseUrl}/api/payments/create-order`, {
      workOrderId: "wo_change",
    });
    expect(next.status).toBe(200);
    expect(next.data).toMatchObject({
      workOrderId: "wo_change",
      milestoneTranche: "production_50",
      acceptedQuoteTotal: 55000,
    });
    expect(next.data.amount).toBe(2250000);

    // Explicit final_20 reflects the change-approved schedule amount (₹19,000).
    const final = await axios.post(`${baseUrl}/api/work-orders/wo_change/payment-order`, {
      milestoneTranche: "final_20",
    });
    expect(final.status).toBe(200);
    expect(final.data.amount).toBe(1900000);
    expect(final.data.milestoneTranche).toBe("final_20");
  });

  it("rejects every non-accepted status with 409 WORK_ORDER_NOT_ACCEPTED (draft/sent/expired/declined/pending/cancelled)", async () => {
    const blockedStatuses = [
      "draft",
      "sent",
      "declined",
      "expired",
      "change_pending_vendor",
      "change_pending_owner",
      "cancelled",
    ];
    for (const status of blockedStatuses) {
      const id = `wo_${status}`;
      seedWorkOrder(id, status, {
        // Even if a total exists, the status gate must reject payment.
        acceptedQuoteTotal: 45000,
        paymentSchedule: scheduleFor(45000),
      });
      const res = await axios
        .post(`${baseUrl}/api/payments/create-order`, { workOrderId: id })
        .catch((e) => e);
      expect(res.response.status).toBe(409);
      expect(res.response.data.code).toBe("WORK_ORDER_NOT_ACCEPTED");

      const routeRes = await axios
        .post(`${baseUrl}/api/work-orders/${id}/payment-order`, {})
        .catch((e) => e);
      expect(routeRes.response.status).toBe(409);
      expect(routeRes.response.data.code).toBe("WORK_ORDER_NOT_ACCEPTED");
    }
    expect(mockFs.all("payments")).toHaveLength(0);
  });

  it("expires an overdue sent work order and rejects payment with 409 WORK_ORDER_NOT_ACCEPTED", async () => {
    seedWorkOrder("wo_overdue", "sent", {
      responseDueAt: "2020-01-01T00:00:00.000Z",
      acceptedQuoteTotal: 45000,
    });
    const res = await axios
      .post(`${baseUrl}/api/payments/create-order`, { workOrderId: "wo_overdue" })
      .catch((e) => e);
    expect(res.response.status).toBe(409);
    expect(res.response.data.code).toBe("WORK_ORDER_NOT_ACCEPTED");
    expect(mockFs.get("work_orders", "wo_overdue")?.status).toBe("expired");
    expect(mockFs.all("payments")).toHaveLength(0);
  });

  it("rejects unauthorized users, missing work orders, and conflicting booking/event input", async () => {
    seedWorkOrder("wo_accepted", "accepted");

    // Outsider and even the assigned partner (not the owner) are forbidden.
    for (const actor of [OUTSIDER, PARTNER]) {
      mockUser = actor;
      const res = await axios
        .post(`${baseUrl}/api/payments/create-order`, { workOrderId: "wo_accepted" })
        .catch((e) => e);
      expect(res.response.status).toBe(403);
      expect(res.response.data.code).toBe("WORK_ORDER_FORBIDDEN");

      const routeRes = await axios
        .post(`${baseUrl}/api/work-orders/wo_accepted/payment-order`, {})
        .catch((e) => e);
      expect(routeRes.response.status).toBe(403);
      expect(routeRes.response.data.code).toBe("WORK_ORDER_FORBIDDEN");
    }
    expect(mockFs.all("payments")).toHaveLength(0);

    mockUser = OWNER;
    const missing = await axios
      .post(`${baseUrl}/api/payments/create-order`, { workOrderId: "wo_missing" })
      .catch((e) => e);
    expect(missing.response.status).toBe(404);
    expect(missing.response.data.code).toBe("WORK_ORDER_NOT_FOUND");

    const missingRoute = await axios
      .post(`${baseUrl}/api/work-orders/wo_missing/payment-order`, {})
      .catch((e) => e);
    expect(missingRoute.response.status).toBe(404);
    expect(missingRoute.response.data.code).toBe("WORK_ORDER_NOT_FOUND");

    const conflict = await axios
      .post(`${baseUrl}/api/payments/create-order`, {
        workOrderId: "wo_accepted",
        bookingId: "bk_some",
      })
      .catch((e) => e);
    expect(conflict.response.status).toBe(400);

    const eventMismatch = await axios
      .post(`${baseUrl}/api/payments/create-order`, {
        workOrderId: "wo_accepted",
        eventId: "evt_other",
      })
      .catch((e) => e);
    expect(eventMismatch.response.status).toBe(400);
    expect(eventMismatch.response.data.code).toBe("WORK_ORDER_EVENT_MISMATCH");
  });
});
