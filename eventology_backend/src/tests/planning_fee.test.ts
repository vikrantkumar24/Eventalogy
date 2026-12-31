/**
 * Planning fee + tier gating + 100% vendor payout tests (31 Dec 2026).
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

import {
  DEFAULT_PLANNING_FEES,
  computePlanningFee,
  getPlanningFee,
  normalizePlanningFeesConfig,
  parseEventValue,
} from "../services/planning_fee_service";
import {
  DEFAULT_PLATFORM_MARGIN_BPS,
  DEFAULT_VENDOR_POOL_BPS,
  MarginGuardianService,
} from "../services/margin_guardian_service";
import { quotationService } from "../services/quotation_service";
import { paymentRoutes } from "../api/payment_routes";
import { publicRouter } from "../api/public_routes";

describe("Planning fee tiers", () => {
  beforeEach(() => mockFs.reset());

  it("uses defaults ₹4,999 / ₹9,999 / ₹19,999 with 3D mode none / optional / included at tier boundaries", () => {
    expect(DEFAULT_PLANNING_FEES.tier_1).toEqual({ planningFee: 4999, threeDMode: "none" });
    expect(DEFAULT_PLANNING_FEES.tier_2).toEqual({ planningFee: 9999, threeDMode: "optional" });
    expect(DEFAULT_PLANNING_FEES.tier_3).toEqual({ planningFee: 19999, threeDMode: "included" });

    const t1 = computePlanningFee(199999);
    expect(t1).toMatchObject({ tier: "tier_1", planningFee: 4999, threeDMode: "none", source: "default" });

    const t2low = computePlanningFee(200000);
    expect(t2low).toMatchObject({ tier: "tier_2", planningFee: 9999, threeDMode: "optional" });

    const t2high = computePlanningFee(499999);
    expect(t2high).toMatchObject({ tier: "tier_2", planningFee: 9999, threeDMode: "optional" });

    const t3 = computePlanningFee(500000);
    expect(t3).toMatchObject({ tier: "tier_3", planningFee: 19999, threeDMode: "included" });

    // String / Indian formatted values
    expect(parseEventValue("₹3,50,000")).toBe(350000);
    expect(computePlanningFee("₹3,50,000")).toMatchObject({ tier: "tier_2", planningFee: 9999 });
    expect(computePlanningFee("")).toMatchObject({ tier: "tier_1", planningFee: 4999, eventValue: null });
  });

  it("reads admin-configured fees from config/planning_fees and normalises partial invalid configs", async () => {
    mockFs.seed("config", "planning_fees", {
      tiers: {
        tier_1: { planningFee: 5999, threeDMode: "optional" },
        tier_2: { planningFee: "12999", threeDMode: "included" },
      },
    });
    const t1 = await getPlanningFee(150000);
    expect(t1).toMatchObject({ tier: "tier_1", planningFee: 5999, threeDMode: "optional", source: "config" });
    const t2 = await getPlanningFee(250000);
    expect(t2).toMatchObject({ tier: "tier_2", planningFee: 12999, threeDMode: "included", source: "config" });
    // Missing tier_3 falls back to default
    const t3 = await getPlanningFee(900000);
    expect(t3).toMatchObject({ tier: "tier_3", planningFee: 19999, threeDMode: "included", source: "config" });

    const normalized = normalizePlanningFeesConfig({ tiers: { tier_1: { planningFee: -5, threeDMode: "bogus" } } });
    expect(normalized.tiers.tier_1).toEqual(DEFAULT_PLANNING_FEES.tier_1);
  });

  it("defaults to 100% vendor payout (0% deduction) and keeps explicit legacy override support", () => {
    expect(DEFAULT_PLATFORM_MARGIN_BPS).toBe(0);
    expect(DEFAULT_VENDOR_POOL_BPS).toBe(10000);
    const policy = MarginGuardianService.resolvePolicy();
    expect(policy).toMatchObject({ platformFeeBps: 0, vendorPoolBps: 10000, splitLabel: "100/0", defaultApplied: true });
    const split = MarginGuardianService.computeMargin(10_000_000); // ₹1,00,000
    expect(split.platformMarginPaise).toBe(0);
    expect(split.vendorPoolPaise).toBe(10_000_000);
    // Explicit override still supported for legacy negotiated contracts.
    const override = MarginGuardianService.computeMargin(10_000_000, 1000);
    expect(override.platformMarginPaise).toBe(1_000_000);
    expect(override.vendorPoolPaise).toBe(9_000_000);
  });

  it("attaches a 100% vendor pool marginGuard breakdown to new quotations by default", async () => {
    mockFs.seed("enquiries", "enq_1", {
      enquiryId: "enq_1",
      vendorId: "vnd_1",
      eventId: "evt_1",
      customerId: "cust_1",
      serviceId: "srv_1",
      status: "pending",
    });
    const quote = await quotationService.submitQuotation({
      enquiryId: "enq_1",
      vendorId: "vnd_1",
      lineItems: [{ description: "AV Production", quantity: 1, unitPricePaise: 10_000_000 }],
      taxPaise: 0,
      submittedBy: "vendor_user_1",
    });
    expect(quote.totalAmountPaise).toBe(10_000_000);
    expect(quote.marginGuard).toMatchObject({
      platformFeeBps: 0,
      vendorPoolBps: 10000,
      platformMarginPaise: 0,
      vendorPoolPaise: 10_000_000,
      defaultApplied: true,
      overrideUsed: false,
    });
  });
});

describe("Planning fee + package/checkout HTTP responses", () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use("/api/payments", paymentRoutes);
    app.use("/api/public", publicRouter);
    server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    baseUrl = `http://127.0.0.1:${(server.address() as any).port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(() => mockFs.reset());

  it("GET /api/payments/planning-fee validates eventValue and returns tier/fee/3DMode", async () => {
    const res = await axios.get(`${baseUrl}/api/payments/planning-fee?eventValue=250000`);
    expect(res.status).toBe(200);
    expect(res.data).toMatchObject({
      success: true,
      tier: "tier_2",
      planningFee: 9999,
      threeDMode: "optional",
      currency: "INR",
    });

    const tier3 = await axios.get(`${baseUrl}/api/payments/planning-fee?eventValue=600000`);
    expect(tier3.data).toMatchObject({ tier: "tier_3", planningFee: 19999, threeDMode: "included" });

    const missing = await axios.get(`${baseUrl}/api/payments/planning-fee`).catch((e) => e);
    expect(missing.response.status).toBe(400);
    const invalid = await axios.get(`${baseUrl}/api/payments/planning-fee?eventValue=abc`).catch((e) => e);
    expect(invalid.response.status).toBe(400);
  });

  it("includes planningFee + threeDMode in /api/public/packages (package price or eventValue override)", async () => {
    const list = await axios.get(`${baseUrl}/api/public/packages`);
    expect(list.status).toBe(200);
    expect(list.data.packages.length).toBeGreaterThanOrEqual(3);
    const essential = list.data.packages.find((p: any) => p.packageId === "plan-essential");
    const celebration = list.data.packages.find((p: any) => p.packageId === "plan-celebration");
    const corporate = list.data.packages.find((p: any) => p.packageId === "plan-corporate");
    // Essential ₹49,000 (Tier1), Celebration ₹1,49,000 (Tier1), Corporate ₹2,25,000 (Tier2)
    expect(essential).toMatchObject({ planningFee: 4999, threeDMode: "none", planningTier: "tier_1" });
    expect(celebration).toMatchObject({ planningFee: 4999, threeDMode: "none", planningTier: "tier_1" });
    expect(corporate).toMatchObject({ planningFee: 9999, threeDMode: "optional", planningTier: "tier_2" });

    // Optional eventValue override applies to all package entries.
    const override = await axios.get(`${baseUrl}/api/public/packages?eventValue=600000`);
    expect(override.data.packages[0]).toMatchObject({
      planningFee: 19999,
      threeDMode: "included",
      planningTier: "tier_3",
    });

    const detail = await axios.get(`${baseUrl}/api/public/packages/plan-corporate?eventValue=750000`);
    expect(detail.data.package).toMatchObject({
      packageId: "plan-corporate",
      planningFee: 19999,
      threeDMode: "included",
      planningTier: "tier_3",
    });
  });

  it("returns planning fee + client instalment schedule in the checkout quote", async () => {
    const quote = await axios.get(
      `${baseUrl}/api/payments/checkout-quote?packageId=plan-celebration&paymentModel=80_20`
    );
    expect(quote.status).toBe(200);
    expect(quote.data).toMatchObject({
      success: true,
      packagePrice: 149000,
      planningFee: 4999,
      threeDMode: "none",
      planningTier: "tier_1",
      paymentModel: "80_20",
      totalPayable: 153999,
      planningFeeBilledSeparately: true,
    });
    expect(quote.data.paymentSchedule.milestones.map((m: any) => m.key)).toEqual(["booking_80", "final_20"]);
    const sum = quote.data.paymentSchedule.milestones.reduce((s: number, m: any) => s + m.amount, 0);
    expect(sum).toBe(149000);

    const override = await axios.get(
      `${baseUrl}/api/payments/checkout-quote?packageId=plan-celebration&eventValue=250000&paymentModel=50_50`
    );
    expect(override.data).toMatchObject({
      planningFee: 9999,
      threeDMode: "optional",
      planningTier: "tier_2",
      totalPayable: 158999,
    });

    const invalidModel = await axios
      .get(`${baseUrl}/api/payments/checkout-quote?packageId=plan-celebration&paymentModel=bogus`)
      .catch((e) => e);
    expect(invalidModel.response.status).toBe(400);
  });
});
