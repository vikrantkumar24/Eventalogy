/**
 * Payout Split Guardian tests (updated 31 Dec 2026, Platform V2):
 * default 100% vendor payout / 0% vendor deduction (planning fee billed to client
 * separately), explicit legacy override support, quote integration.
 */

const store: Record<string, Record<string, any>> = {
  enquiries: {},
  quotations: {},
  audit_logs: {},
};

function makeDocRef(col: string, id: string) {
  return {
    id,
    get: async () => ({
      exists: Boolean(store[col]?.[id]),
      id,
      data: () => (store[col]?.[id] ? { ...store[col][id] } : undefined),
    }),
    set: async (data: any) => {
      store[col] = store[col] || {};
      store[col][id] = { ...data };
    },
    update: async (data: any) => {
      store[col] = store[col] || {};
      store[col][id] = { ...(store[col][id] || {}), ...data };
    },
  };
}

let autoId = 0;
jest.mock("../config/firebase", () => ({
  db: {
    collection: (col: string) => ({
      doc: (id?: string) => makeDocRef(col, id || `${col}_auto_${++autoId}`),
    }),
    runTransaction: async (cb: any) => {
      const tx = {
        get: async (ref: any) => ref.get(),
        set: (ref: any, data: any) => ref.set(data),
        update: (ref: any, data: any) => ref.update(data),
      };
      return cb(tx);
    },
  },
}));

import {
  DEFAULT_PLATFORM_MARGIN_BPS,
  DEFAULT_VENDOR_POOL_BPS,
  MarginGuardianService,
} from "../services/margin_guardian_service";
import { quotationService } from "../services/quotation_service";

describe("Payout Split Guardian (V2: 100% vendor payout)", () => {
  beforeEach(() => {
    store.enquiries = {};
    store.quotations = {};
    store.audit_logs = {};
    autoId = 0;
  });

  it("defaults to 0% platform deduction / 100% vendor pool (0 / 10000 bps)", () => {
    expect(DEFAULT_PLATFORM_MARGIN_BPS).toBe(0);
    expect(DEFAULT_VENDOR_POOL_BPS).toBe(10000);
    const policy = MarginGuardianService.resolvePolicy();
    expect(policy.platformFeeBps).toBe(0);
    expect(policy.vendorPoolBps).toBe(10000);
    expect(policy.defaultApplied).toBe(true);
    expect(policy.overrideUsed).toBe(false);
    expect(policy.source).toBe("default");
    expect(policy.splitLabel).toBe("100/0");
  });

  it("supports explicit override and rejects invalid platformFeeBps", () => {
    const override = MarginGuardianService.resolvePolicy(1000);
    expect(override.platformFeeBps).toBe(1000);
    expect(override.vendorPoolBps).toBe(9000);
    expect(override.defaultApplied).toBe(false);
    expect(override.overrideUsed).toBe(true);
    expect(override.source).toBe("explicit_override");
    expect(override.splitLabel).toBe("90/10");

    expect(() => MarginGuardianService.resolvePolicy(-1)).toThrow(/Platform fee basis points/);
    expect(() => MarginGuardianService.resolvePolicy(12000)).toThrow(/Platform fee basis points/);
    expect(() => MarginGuardianService.resolvePolicy(10.5)).toThrow(/Platform fee basis points/);
    expect(() => MarginGuardianService.computeMargin(-100)).toThrow(/Gross amount/);
  });

  it("gives the vendor 100% of ₹50L (₹0 Eventalogy deduction) and sums exactly", () => {
    const gross = 500_000_000; // ₹50,00,000 in paise
    const margin = MarginGuardianService.computeMargin(gross);
    expect(margin.platformFeeBps).toBe(0);
    expect(margin.platformMarginPaise).toBe(0);
    expect(margin.vendorPoolPaise).toBe(500_000_000);
    expect(margin.vendorPoolBps).toBe(10000);
    expect(margin.vendorPoolPaise + margin.platformMarginPaise).toBe(gross);

    // Odd amount stays exact with rounding
    const odd = MarginGuardianService.computeMargin(1001);
    expect(odd.vendorPoolPaise + odd.platformMarginPaise).toBe(1001);
    expect(odd.platformMarginPaise).toBe(0);
    expect(odd.vendorPoolPaise).toBe(1001);

    const overridden = MarginGuardianService.computeMargin(gross, 1000);
    expect(overridden.platformMarginPaise).toBe(50_000_000);
    expect(overridden.vendorPoolPaise).toBe(450_000_000);
    expect(overridden.overrideUsed).toBe(true);
  });

  it("attaches the 100% vendor pool marginGuard breakdown to new quotations by default", async () => {
    store.enquiries["enq_margin_1"] = {
      enquiryId: "enq_margin_1",
      vendorId: "vnd_margin_1",
      eventId: "evt_margin_1",
      customerId: "cust_margin_1",
      serviceId: "srv_margin_1",
      status: "pending",
    };

    const quote = await quotationService.submitQuotation({
      enquiryId: "enq_margin_1",
      vendorId: "vnd_margin_1",
      lineItems: [{ description: "AV Production", quantity: 1, unitPricePaise: 10_000_000 }], // ₹1,00,000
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

    const overridden = await quotationService.submitQuotation({
      enquiryId: "enq_margin_1",
      vendorId: "vnd_margin_1",
      lineItems: [{ description: "Lighting", quantity: 2, unitPricePaise: 5_000_000 }], // ₹1,00,000
      taxPaise: 0,
      platformFeeBps: 1000,
      submittedBy: "vendor_user_1",
    });
    expect(overridden.marginGuard).toMatchObject({
      platformFeeBps: 1000,
      vendorPoolBps: 9000,
      platformMarginPaise: 1_000_000,
      vendorPoolPaise: 9_000_000,
      defaultApplied: false,
      overrideUsed: true,
    });
  });
});
