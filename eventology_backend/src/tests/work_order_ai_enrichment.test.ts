/**
 * Work-order AI enrichment tests (V3 — 1 Jan 2027).
 * Deterministic fallback without keys, mocked LLM enrichment normalization
 * (title/scopeNotes/scheduleNotes only; quantities/rates/prices untouched),
 * and error/invalid-output fallbacks.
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

jest.mock("../llm/provider", () => ({
  getLLMProvider: jest.fn(),
}));

import { workOrderRouter } from "../api/work_order_routes";
import { getLLMProvider } from "../llm/provider";
import {
  buildDeterministicScheduleNotes,
  buildDeterministicScopeNotes,
  parseWorkOrderAiEnrichment,
} from "../services/work_order_service";

function seedBaseData() {
  mockFs.seed("partner_onboarding", "p_vendor_1", {
    partnerId: "p_vendor_1",
    partnerType: "vendor",
    businessName: "Royal Catering",
    ownerName: "Aarav",
    phonePrimary: "9876543210",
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

const CANDIDATES = [
  { type: "vendor", entityId: "p_vendor_1", name: "Royal Catering" },
  {
    type: "venue",
    name: "Grand Hall",
    external: true,
    contact: { name: "Hall Manager", phone: "9998887776", email: "hall@example.com", city: "Raipur" },
  },
];

describe("Work-order AI enrichment (POST /api/work-orders/from-plan)", () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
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
    mockUser = { uid: "owner_1", role: "user", email: "owner@example.com", name: "Owner One" };
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.GEMINI_API_KEY;
    (getLLMProvider as jest.Mock).mockReset();
  });

  afterEach(() => {
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.GEMINI_API_KEY;
  });

  it("falls back to the deterministic builder when no AI provider is configured", async () => {
    const res = await axios.post(`${baseUrl}/api/work-orders/from-plan`, {
      designId: "design_1",
      eventId: "evt_1",
      candidates: CANDIDATES,
    });
    expect(res.status).toBe(201);
    expect(getLLMProvider).not.toHaveBeenCalled();
    expect(res.data.workOrders).toHaveLength(2);

    const vendor = res.data.workOrders.find((w: any) => w.type === "vendor");
    expect(vendor).toMatchObject({
      title: "Vendor work order — Royal Catering",
      aiEnriched: false,
      subtotal: 0,
      taxes: 0,
      quotedTotal: 0,
      acceptedQuoteTotal: 0,
    });
    expect(vendor.scopeNotes).toContain("Vendor scope");
    expect(vendor.scopeNotes).toContain("Line Array Speaker");
    expect(vendor.scopeNotes).toContain("Rates to be quoted by the vendor");
    expect(vendor.scheduleNotes).toContain("Event date: 2026-12-31");
    expect(vendor.scopeItems.every((i: any) => i.rate === 0 && i.amount === 0)).toBe(true);
    expect(vendor.paymentSchedule.total).toBe(0);

    const venue = res.data.workOrders.find((w: any) => w.type === "venue");
    expect(venue.aiEnriched).toBe(false);
    expect(venue.scopeNotes).toContain("Venue scope");
    expect(venue.scheduleNotes).toContain("2026-12-31");
  });

  it("uses mocked LLM copy, normalizes limits, and never lets the LLM change quantities/rates/prices", async () => {
    process.env.OPENROUTER_API_KEY = "test-openrouter-key";
    const mockInvoke = jest.fn().mockResolvedValue({
      content:
        "```json\n" +
        JSON.stringify({
          workOrders: [
            {
              index: 0,
              title: "  Royal Catering — Audio & Lighting Work Order  ",
              scopeNotes: "Supply and operate the line array and LED lighting for the wedding gala.",
              scheduleNotes: "Load-in on 31 Dec 2026 morning; timings to be confirmed.",
              // Hostile/extra fields that must be ignored.
              scopeItems: [{ itemName: "Hacked", quantity: 999, rate: 5000, amount: 999999 }],
              quantity: 999,
              rate: 5000,
              amount: 999999,
              subtotal: 12345,
            },
            {
              index: 1,
              title: "Grand Hall — Venue Work Order for Wedding Gala",
              scopeNotes: "Venue space for 200 guests with round-table seating.",
              scheduleNotes: "Venue access from 8 am; confirm load-in window.",
            },
          ],
        }) +
        "\n```",
    });
    (getLLMProvider as jest.Mock).mockReturnValue({ invoke: mockInvoke });

    const res = await axios.post(`${baseUrl}/api/work-orders/from-plan`, {
      designId: "design_1",
      eventId: "evt_1",
      paymentModel: "30_50_20",
      candidates: CANDIDATES,
    });
    expect(res.status).toBe(201);
    expect(getLLMProvider).toHaveBeenCalledTimes(1);
    expect(mockInvoke).toHaveBeenCalledTimes(1);

    // Prompt context should not include catalog prices.
    const llmInput = JSON.stringify(mockInvoke.mock.calls[0][0]);
    expect(llmInput).not.toContain("unitPricePaise");
    expect(llmInput).not.toContain("500000");

    const vendor = res.data.workOrders.find((w: any) => w.type === "vendor");
    expect(vendor).toMatchObject({
      title: "Royal Catering — Audio & Lighting Work Order",
      scopeNotes: "Supply and operate the line array and LED lighting for the wedding gala.",
      scheduleNotes: "Load-in on 31 Dec 2026 morning; timings to be confirmed.",
      aiEnriched: true,
      subtotal: 0,
      taxes: 0,
      quotedTotal: 0,
      acceptedQuoteTotal: 0,
    });
    // Scope items, quantities and zero rates stay deterministic.
    expect(vendor.scopeItems.map((i: any) => [i.itemName, i.quantity, i.unit, i.rate, i.amount])).toEqual([
      ["Line Array Speaker", 4, "pcs", 0, 0],
      ["LED Par Light", 6, "pcs", 0, 0],
    ]);
    expect(vendor.paymentSchedule.total).toBe(0);

    const venue = res.data.workOrders.find((w: any) => w.type === "venue");
    expect(venue).toMatchObject({
      title: "Grand Hall — Venue Work Order for Wedding Gala",
      scopeNotes: "Venue space for 200 guests with round-table seating.",
      scheduleNotes: "Venue access from 8 am; confirm load-in window.",
      aiEnriched: true,
    });
    expect(venue.scopeItems).toEqual([
      expect.objectContaining({ itemName: "Round Table", quantity: 2, rate: 0, amount: 0 }),
    ]);

    // Stored docs carry the enriched copy too.
    expect(mockFs.get("work_orders", vendor.workOrderId)).toMatchObject({
      title: "Royal Catering — Audio & Lighting Work Order",
      aiEnriched: true,
    });
  });

  it("falls back deterministically on provider errors and invalid LLM output", async () => {
    process.env.OPENROUTER_API_KEY = "test-openrouter-key";
    const mockInvoke = jest.fn();
    (getLLMProvider as jest.Mock).mockReturnValue({ invoke: mockInvoke });

    mockInvoke.mockRejectedValueOnce(new Error("provider timeout"));
    const failed = await axios.post(`${baseUrl}/api/work-orders/from-plan`, {
      designId: "design_1",
      eventId: "evt_1",
      candidates: [CANDIDATES[0]],
    });
    expect(failed.status).toBe(201);
    expect(failed.data.workOrders[0]).toMatchObject({
      title: "Vendor work order — Royal Catering",
      aiEnriched: false,
    });
    expect(failed.data.workOrders[0].scopeNotes).toContain("Rates to be quoted by the vendor");

    mockInvoke.mockResolvedValueOnce({ content: "not json at all" });
    const invalid = await axios.post(`${baseUrl}/api/work-orders/from-plan`, {
      designId: "design_1",
      eventId: "evt_1",
      candidates: [CANDIDATES[0]],
    });
    expect(invalid.status).toBe(201);
    expect(invalid.data.workOrders[0].aiEnriched).toBe(false);
    expect(invalid.data.workOrders[0].title).toBe("Vendor work order — Royal Catering");
    expect(invalid.data.workOrders[0].scopeNotes).toBe(
      buildDeterministicScopeNotes("vendor", invalid.data.workOrders[0].scopeItems)
    );
    expect(invalid.data.workOrders[0].scheduleNotes).toBe(
      buildDeterministicScheduleNotes(invalid.data.workOrders[0].schedule)
    );
  });
});

describe("Work-order AI enrichment normalization helpers", () => {
  it("clamps text limits, ignores bad indexes and drops unknown properties", () => {
    const parsed = parseWorkOrderAiEnrichment(
      JSON.stringify({
        workOrders: [
          {
            index: 0,
            title: "T".repeat(300),
            scopeNotes: "S".repeat(1200),
            scheduleNotes: "N".repeat(900),
            rate: 999,
            quantity: 5,
          },
          { index: 5, title: "Out of range" },
          { index: 1, title: "   " },
        ],
      }),
      2
    );
    const entry = parsed.get(0)!;
    expect(entry.title!.length).toBe(140);
    expect(entry.scopeNotes!.length).toBe(600);
    expect(entry.scheduleNotes!.length).toBe(400);
    expect(Object.keys(entry).sort()).toEqual(["scheduleNotes", "scopeNotes", "title"]);
    expect(parsed.has(1)).toBe(false);
    expect(parsed.has(5)).toBe(false);
    expect(parseWorkOrderAiEnrichment("broken", 2).size).toBe(0);
  });
});
