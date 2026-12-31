import express from "express";
import axios from "axios";
import { Server } from "http";
import crypto from "crypto";

// In-memory Firestore store for test isolation
const store: {
  events: Record<string, any>;
  bookings: Record<string, any>;
  payments: Record<string, any>;
  quotations: Record<string, any>;
  allocations: Record<string, any>;
  packages: Record<string, any>;
} = {
  events: {},
  bookings: {},
  payments: {},
  quotations: {},
  allocations: {},
  packages: {},
};

let currentTestUser: { uid: string; email: string; role?: string } = {
  uid: "cust_alice_101",
  email: "alice@eventology.in",
  role: "user",
};

jest.mock("../middleware/auth", () => ({
  verifyFirebaseToken: (req: any, res: any, next: any) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Missing or invalid Authorization header." });
    }
    const token = authHeader.split("Bearer ")[1];
    if (token === "invalid_token") {
      return res.status(403).json({ error: "Invalid token." });
    }
    req.user = currentTestUser;
    next();
  },
}));

function createMockDocRef(colName: string, docId: string) {
  return {
    id: docId,
    get: jest.fn().mockImplementation(async () => {
      const data = (store as any)[colName]?.[docId];
      return {
        exists: !!data,
        id: docId,
        ref: createMockDocRef(colName, docId),
        data: () => (data ? { ...data } : undefined),
      };
    }),
    set: jest.fn().mockImplementation(async (data: any) => {
      if (!(store as any)[colName]) (store as any)[colName] = {};
      (store as any)[colName][docId] = { ...data };
    }),
    update: jest.fn().mockImplementation(async (updates: any) => {
      if (!(store as any)[colName]?.[docId]) {
        throw new Error(`Doc ${docId} does not exist in ${colName}`);
      }
      const prev = (store as any)[colName][docId];
      const resolvedUpdates: Record<string, any> = { ...updates };
      for (const [key, value] of Object.entries(resolvedUpdates)) {
        if (value && typeof value === "object" && Array.isArray((value as any).elements)) {
          const existing = Array.isArray(prev[key]) ? prev[key] : [];
          resolvedUpdates[key] = Array.from(new Set([...existing, ...(value as any).elements]));
        }
      }
      (store as any)[colName][docId] = {
        ...prev,
        ...resolvedUpdates,
      };
    }),
  };
}

class MockQuery {
  private colName: string;
  private filters: Array<{ field: string; op: string; val: any }> = [];
  private limitNum?: number;

  constructor(colName: string) {
    this.colName = colName;
  }

  where(field: string, op: string, val: any) {
    const q = new MockQuery(this.colName);
    q.filters = [...this.filters, { field, op, val }];
    q.limitNum = this.limitNum;
    return q;
  }

  orderBy(_field: string, _dir?: string) {
    return this;
  }

  limit(n: number) {
    const q = new MockQuery(this.colName);
    q.filters = [...this.filters];
    q.limitNum = n;
    return q;
  }

  async get() {
    const colData = (store as any)[this.colName] || {};
    let docs = Object.keys(colData).map((id) => ({
      id,
      ref: createMockDocRef(this.colName, id),
      data: () => ({ ...colData[id] }),
    }));

    for (const filter of this.filters) {
      if (filter.op === "==") {
        docs = docs.filter((d) => d.data()[filter.field] === filter.val);
      }
    }

    if (this.limitNum !== undefined) {
      docs = docs.slice(0, this.limitNum);
    }

    return {
      empty: docs.length === 0,
      size: docs.length,
      docs,
    };
  }
}

jest.mock("../config/firebase", () => {
  return {
    db: {
      collection: (colName: string) => ({
        doc: (id?: string) => {
          const docId = id || `doc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
          return createMockDocRef(colName, docId);
        },
        where: (field: string, op: string, val: any) => new MockQuery(colName).where(field, op, val),
        orderBy: (field: string, dir?: string) => new MockQuery(colName).orderBy(field, dir),
        limit: (n: number) => new MockQuery(colName).limit(n),
        get: async () => new MockQuery(colName).get(),
      }),
      runTransaction: jest.fn().mockImplementation(async (updateFunction: any) => {
        const transaction = {
          get: async (docRef: any) => await docRef.get(),
          update: async (docRef: any, updates: any) => await docRef.update(updates),
          set: async (docRef: any, data: any) => await docRef.set(data),
        };
        return await updateFunction(transaction);
      }),
    },
  };
});

import { paymentRoutes } from "../api/payment_routes";
import { razorpayService } from "../services/razorpay_service";
import {
  getPublicPackageById,
  listPublicPackages,
  mapPackageData,
  toPublicPackage,
} from "../services/package_catalog";
import {
  OFFICIAL_PACKAGES,
  findOfficialPackage,
  officialPackageToDoc,
  recommendedOfficialPlanForBudget,
} from "../services/official_packages";

describe("Customer Booking Payment Checkout & Verification Suite (STEP-DEV-CUSTOMER-BOOKING-PAYMENT-CHECKOUT-01)", () => {
  let app: express.Express;
  let server: Server;
  let baseURL: string;

  beforeAll((done) => {
    app = express();
    app.use(express.json());
    app.use("/api/payments", paymentRoutes);

    server = app.listen(0, () => {
      const addr = server.address() as any;
      baseURL = `http://localhost:${addr.port}`;
      done();
    });
  });

  afterAll((done) => {
    server.close(done);
  });

  beforeEach(() => {
    store.events = {};
    store.bookings = {};
    store.payments = {};
    store.quotations = {};
    store.allocations = {};
    store.packages = {};

    currentTestUser = { uid: "cust_alice_101", email: "alice@eventology.in", role: "user" };

    // Seed active package catalog items used by package checkout tests
    store.packages["pkg_wedding_photo"] = {
      packageId: "pkg_wedding_photo",
      name: "Wedding Photo Essential",
      description: "Full-day photography and album",
      price: 150000,
      discount: 10000,
      serviceIds: ["srv_photo_pkg", "srv_album"],
      inclusions: ["Full-day coverage", "Premium album"],
      active: true,
    };
    store.packages["pkg_inactive"] = {
      packageId: "pkg_inactive",
      name: "Retired Package",
      price: 50000,
      discount: 0,
      serviceIds: ["srv_photo_pkg"],
      active: false,
    };
    store.packages["pkg_zero_price"] = {
      packageId: "pkg_zero_price",
      name: "Invalid Price Package",
      price: 0,
      discount: 0,
      serviceIds: ["srv_photo_pkg"],
      active: true,
    };

    // Seed Alice's event
    store.events["evt_alice_wedding"] = {
      eventId: "evt_alice_wedding",
      userId: "cust_alice_101",
      title: "Alice & Bob Royal Wedding",
      budget: 1500000,
      paymentStatus: "unpaid",
    };

    // Seed Alice's quotation-derived booking (₹1,25,000 = 12,500,000 paise)
    store.bookings["bk_alice_photo"] = {
      bookingId: "bk_alice_photo",
      eventId: "evt_alice_wedding",
      userId: "cust_alice_101",
      customerId: "cust_alice_101",
      vendorId: "vnd_lenscraft",
      serviceType: "photography",
      totalAmount: 125000,
      amountInPaise: 12500000,
      currency: "INR",
      quotationId: "qt_alice_lenscraft",
      status: "confirmed",
      paymentStatus: "unpaid",
    };

    // Seed Bob's booking (for unauthorized boundary checks)
    store.bookings["bk_bob_dj"] = {
      bookingId: "bk_bob_dj",
      eventId: "evt_bob_party",
      userId: "cust_bob_202",
      customerId: "cust_bob_202",
      vendorId: "vnd_soundwaves",
      serviceType: "music_dj",
      totalAmount: 45000,
      amountInPaise: 4500000,
      currency: "INR",
      status: "confirmed",
      paymentStatus: "unpaid",
    };
  });

  describe("Authorization & Identity Boundary", () => {
    it("rejects order creation without authentication header (HTTP 401)", async () => {
      try {
        await axios.post(`${baseURL}/api/payments/create-order`, { bookingId: "bk_alice_photo" });
        fail("Should have failed with HTTP 401");
      } catch (err: any) {
        expect(err.response.status).toBe(401);
      }
    });

    it("prevents Customer Alice from creating an order for Customer Bob's booking (HTTP 403)", async () => {
      currentTestUser = { uid: "cust_alice_101", email: "alice@eventology.in", role: "user" };

      try {
        await axios.post(
          `${baseURL}/api/payments/create-order`,
          { bookingId: "bk_bob_dj" },
          { headers: { Authorization: "Bearer valid_token" } }
        );
        fail("Should have failed with HTTP 403");
      } catch (err: any) {
        expect(err.response.status).toBe(403);
        expect(err.response.data.error).toContain("Unauthorized access to this booking.");
      }
    });

    it("prevents Customer Bob from verifying payment for Customer Alice's order (HTTP 403)", async () => {
      // 1. Alice creates order
      currentTestUser = { uid: "cust_alice_101", email: "alice@eventology.in", role: "user" };
      const orderRes = await axios.post(
        `${baseURL}/api/payments/create-order`,
        { bookingId: "bk_alice_photo" },
        { headers: { Authorization: "Bearer valid_token" } }
      );
      const { orderId } = orderRes.data;

      // 2. Generate a valid HMAC signature for this order with Bob's payment ID
      const secret = process.env.RAZORPAY_KEY_SECRET || "TEST_KEY_SECRET";
      const validSig = crypto
        .createHmac("sha256", secret)
        .update(`${orderId}|pay_bob_checkout`)
        .digest("hex");

      // 3. Bob attempts verification of Alice's order
      currentTestUser = { uid: "cust_bob_202", email: "bob@eventology.in", role: "user" };
      try {
        await axios.post(
          `${baseURL}/api/payments/verify`,
          {
            razorpay_order_id: orderId,
            razorpay_payment_id: "pay_bob_checkout",
            razorpay_signature: validSig,
          },
          { headers: { Authorization: "Bearer valid_token" } }
        );
        fail("Should have failed with HTTP 403");
      } catch (err: any) {
        expect(err.response.status).toBe(403);
        expect(err.response.data.error).toContain("Unauthorized access to this payment order.");
      }
    });
  });

  describe("Server-Side Amount Calculation & Precision", () => {
    it("uses exact canonical amountInPaise and ignores client-supplied amount or status", async () => {
      currentTestUser = { uid: "cust_alice_101", email: "alice@eventology.in", role: "user" };

      // Client attempts to pass a forged amount of 1 Rupee and status 'paid'
      const res = await axios.post(
        `${baseURL}/api/payments/create-order`,
        {
          bookingId: "bk_alice_photo",
          amount: 1,
          amountInPaise: 100,
          paymentStatus: "paid",
        },
        { headers: { Authorization: "Bearer valid_token" } }
      );

      expect(res.status).toBe(200);
      expect(res.data.amount).toBe(12500000); // Canonical ₹1,25,000 in paise
      expect(res.data.currency).toBe("INR");

      // Verify payment document in store
      const paymentDoc = Object.values(store.payments).find((p: any) => p.bookingId === "bk_alice_photo");
      expect(paymentDoc).toBeDefined();
      expect(paymentDoc.amount).toBe(125000); // Stored in INR
      expect(paymentDoc.amountInPaise).toBe(12500000); // Stored in paise
      expect(paymentDoc.status).toBe("pending"); // Not paid yet!
    });

    it("falls back to Math.round(totalAmount * 100) safely when amountInPaise is not present", async () => {
      delete store.bookings["bk_alice_photo"].amountInPaise;
      store.bookings["bk_alice_photo"].totalAmount = 85000;

      const res = await axios.post(
        `${baseURL}/api/payments/create-order`,
        { bookingId: "bk_alice_photo" },
        { headers: { Authorization: "Bearer valid_token" } }
      );

      expect(res.status).toBe(200);
      expect(res.data.amount).toBe(8500000); // 85,000 * 100
    });
  });

  describe("Idempotency & Duplicate Order Protections", () => {
    it("returns existing active order on duplicate requests without creating a new obligation", async () => {
      currentTestUser = { uid: "cust_alice_101", email: "alice@eventology.in", role: "user" };

      const res1 = await axios.post(
        `${baseURL}/api/payments/create-order`,
        { bookingId: "bk_alice_photo" },
        { headers: { Authorization: "Bearer valid_token" } }
      );

      const res2 = await axios.post(
        `${baseURL}/api/payments/create-order`,
        { bookingId: "bk_alice_photo" },
        { headers: { Authorization: "Bearer valid_token" } }
      );

      expect(res1.data.orderId).toBe(res2.data.orderId);
      expect(res2.data.isExisting).toBe(true);
      expect(Object.keys(store.payments).length).toBe(1);
    });

    it("rejects order creation if the booking is already paid (HTTP 400)", async () => {
      store.bookings["bk_alice_photo"].paymentStatus = "paid";

      try {
        await axios.post(
          `${baseURL}/api/payments/create-order`,
          { bookingId: "bk_alice_photo" },
          { headers: { Authorization: "Bearer valid_token" } }
        );
        fail("Should have failed with HTTP 400");
      } catch (err: any) {
        expect(err.response.status).toBe(400);
        expect(err.response.data.error).toContain("Booking is already paid.");
      }
    });
  });

  describe("Sandbox Payment Simulation & Cryptographic Verification", () => {
    it("simulates successful test payment and generates valid HMAC SHA256 signature", async () => {
      currentTestUser = { uid: "cust_alice_101", email: "alice@eventology.in", role: "user" };

      // 1. Create order
      const orderRes = await axios.post(
        `${baseURL}/api/payments/create-order`,
        { bookingId: "bk_alice_photo" },
        { headers: { Authorization: "Bearer valid_token" } }
      );
      const { orderId } = orderRes.data;

      // 2. Call sandbox simulation
      const simRes = await axios.post(
        `${baseURL}/api/payments/sandbox-simulate-payment`,
        { orderId },
        { headers: { Authorization: "Bearer valid_token" } }
      );

      expect(simRes.status).toBe(200);
      expect(simRes.data.razorpay_order_id).toBe(orderId);
      expect(simRes.data.razorpay_payment_id).toMatch(/^pay_sim_/);
      expect(simRes.data.razorpay_signature).toBeDefined();

      // 3. Cryptographically verify signature matches test key secret
      const expectedSig = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET || "TEST_KEY_SECRET")
        .update(`${orderId}|${simRes.data.razorpay_payment_id}`)
        .digest("hex");

      expect(simRes.data.razorpay_signature).toBe(expectedSig);

      // 4. Submit to verify endpoint
      const verifyRes = await axios.post(
        `${baseURL}/api/payments/verify`,
        {
          razorpay_order_id: simRes.data.razorpay_order_id,
          razorpay_payment_id: simRes.data.razorpay_payment_id,
          razorpay_signature: simRes.data.razorpay_signature,
        },
        { headers: { Authorization: "Bearer valid_token" } }
      );

      expect(verifyRes.status).toBe(200);
      expect(verifyRes.data.success).toBe(true);

      // 5. Assert canonical state updates
      expect(store.bookings["bk_alice_photo"].paymentStatus).toBe("paid");
      expect(store.events["evt_alice_wedding"].paymentStatus).toBe("paid");

      const paymentDoc = Object.values(store.payments).find((p: any) => p.razorpayOrderId === orderId);
      expect(paymentDoc.status).toBe("paid");
      expect(paymentDoc.razorpayPaymentId).toBe(simRes.data.razorpay_payment_id);
    });

    it("rejects forged frontend payment verification with invalid signature (HTTP 400)", async () => {
      currentTestUser = { uid: "cust_alice_101", email: "alice@eventology.in", role: "user" };

      const orderRes = await axios.post(
        `${baseURL}/api/payments/create-order`,
        { bookingId: "bk_alice_photo" },
        { headers: { Authorization: "Bearer valid_token" } }
      );
      const { orderId } = orderRes.data;

      try {
        await axios.post(
          `${baseURL}/api/payments/verify`,
          {
            razorpay_order_id: orderId,
            razorpay_payment_id: "pay_forged_attempt",
            razorpay_signature: "forged_invalid_signature_hash_12345",
          },
          { headers: { Authorization: "Bearer valid_token" } }
        );
        fail("Should have failed with HTTP 400");
      } catch (err: any) {
        expect(err.response.status).toBe(400);
        expect(err.response.data.error).toContain("Invalid payment signature");
        expect(store.bookings["bk_alice_photo"].paymentStatus).toBe("unpaid");
      }
    });

    it("records payment failure via sandbox-simulate-failure without marking booking paid", async () => {
      currentTestUser = { uid: "cust_alice_101", email: "alice@eventology.in", role: "user" };

      const orderRes = await axios.post(
        `${baseURL}/api/payments/create-order`,
        { bookingId: "bk_alice_photo" },
        { headers: { Authorization: "Bearer valid_token" } }
      );
      const { orderId } = orderRes.data;

      const failRes = await axios.post(
        `${baseURL}/api/payments/sandbox-simulate-failure`,
        { orderId, reason: "card_declined" },
        { headers: { Authorization: "Bearer valid_token" } }
      );

      expect(failRes.status).toBe(200);
      expect(failRes.data.status).toBe("failed");

      // Invariant: Booking is not paid
      expect(store.bookings["bk_alice_photo"].paymentStatus).not.toBe("paid");

      const paymentDoc = Object.values(store.payments).find((p: any) => p.razorpayOrderId === orderId);
      expect(paymentDoc.status).toBe("failed");
      expect(paymentDoc.failureReason).toBe("card_declined");
    });
  });

  describe("Four Official Payment Models (80-20, 30-50-20, 50-50, 100% at once)", () => {
    const auth = { headers: { Authorization: "Bearer valid_token" } };
    const secret = process.env.RAZORPAY_KEY_SECRET || "TEST_KEY_SECRET";

    const resetAliceBooking = () => {
      store.bookings["bk_alice_photo"] = {
        bookingId: "bk_alice_photo",
        eventId: "evt_alice_wedding",
        userId: "cust_alice_101",
        customerId: "cust_alice_101",
        vendorId: "vnd_lenscraft",
        serviceType: "photography",
        totalAmount: 125000,
        amountInPaise: 12500000,
        currency: "INR",
        quotationId: "qt_alice_lenscraft",
        status: "confirmed",
        paymentStatus: "unpaid",
      };
      store.events["evt_alice_wedding"] = {
        eventId: "evt_alice_wedding",
        userId: "cust_alice_101",
        title: "Alice & Bob Royal Wedding",
        budget: 1500000,
        paymentStatus: "unpaid",
      };
      store.payments = {};
      currentTestUser = { uid: "cust_alice_101", email: "alice@eventology.in", role: "user" };
    };

    const createAndVerify = async (
      body: Record<string, any>,
      paymentId: string
    ) => {
      const orderRes = await axios.post(
        `${baseURL}/api/payments/create-order`,
        body,
        auth
      );
      const orderId = orderRes.data.orderId;
      const signature = crypto
        .createHmac("sha256", secret)
        .update(`${orderId}|${paymentId}`)
        .digest("hex");
      const verifyRes = await axios.post(
        `${baseURL}/api/payments/verify`,
        {
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: signature,
        },
        auth
      );
      expect(verifyRes.status).toBe(200);
      return orderRes;
    };

    it("exposes the four models and defaults to 30_50_20 on the models endpoint", async () => {
      const res = await axios.get(`${baseURL}/api/payments/models`);
      expect(res.status).toBe(200);
      expect(res.data.defaultPaymentModel).toBe("30_50_20");
      expect(res.data.models.map((m: any) => m.id)).toEqual([
        "80_20",
        "30_50_20",
        "50_50",
        "full_100",
      ]);
      const m302 = res.data.models.find((m: any) => m.id === "30_50_20");
      expect(m302.tranches.map((t: any) => t.key)).toEqual([
        "booking_30",
        "production_50",
        "final_20",
      ]);
      expect(res.data.legacyTranches.map((t: any) => t.key)).toEqual([
        "deposit_25",
        "pre_event_50",
        "completion_25",
      ]);
    });

    it("calculates server-side tranche amounts for every tranche of all 4 models", async () => {
      const cases: Array<{ model: string; tranche: string; expectedPaise: number }> = [
        { model: "80_20", tranche: "booking_80", expectedPaise: 10000000 },
        { model: "80_20", tranche: "final_20", expectedPaise: 2500000 },
        { model: "30_50_20", tranche: "booking_30", expectedPaise: 3750000 },
        { model: "30_50_20", tranche: "production_50", expectedPaise: 6250000 },
        { model: "30_50_20", tranche: "final_20", expectedPaise: 2500000 },
        { model: "50_50", tranche: "booking_50", expectedPaise: 6250000 },
        { model: "50_50", tranche: "final_50", expectedPaise: 6250000 },
        { model: "full_100", tranche: "full", expectedPaise: 12500000 },
      ];

      for (const c of cases) {
        resetAliceBooking();
        const res = await axios.post(
          `${baseURL}/api/payments/create-order`,
          {
            bookingId: "bk_alice_photo",
            paymentModel: c.model,
            milestoneTranche: c.tranche,
            amount: 1,
            amountInPaise: 100,
          },
          auth
        );
        expect(res.status).toBe(200);
        expect(res.data.amount).toBe(c.expectedPaise);
        expect(res.data.paymentModel).toBe(c.model);
        expect(res.data.milestoneTranche).toBe(c.tranche);
      }
    });

    it("defaults to the first tranche when paymentModel is provided without milestoneTranche", async () => {
      const cases: Array<{ model: string; tranche: string; expectedPaise: number }> = [
        { model: "80_20", tranche: "booking_80", expectedPaise: 10000000 },
        { model: "30_50_20", tranche: "booking_30", expectedPaise: 3750000 },
        { model: "50_50", tranche: "booking_50", expectedPaise: 6250000 },
        { model: "full_100", tranche: "full", expectedPaise: 12500000 },
      ];
      for (const c of cases) {
        resetAliceBooking();
        const res = await axios.post(
          `${baseURL}/api/payments/create-order`,
          { bookingId: "bk_alice_photo", paymentModel: c.model },
          auth
        );
        expect(res.status).toBe(200);
        expect(res.data.amount).toBe(c.expectedPaise);
        expect(res.data.milestoneTranche).toBe(c.tranche);
      }
    });

    it("rejects invalid paymentModel and invalid or mismatched tranche keys (HTTP 400)", async () => {
      resetAliceBooking();

      await expect(
        axios.post(
          `${baseURL}/api/payments/create-order`,
          { bookingId: "bk_alice_photo", paymentModel: "25_75" },
          auth
        )
      ).rejects.toMatchObject({
        response: {
          status: 400,
          data: { error: expect.stringContaining("Invalid paymentModel") },
        },
      });

      await expect(
        axios.post(
          `${baseURL}/api/payments/create-order`,
          {
            bookingId: "bk_alice_photo",
            paymentModel: "80_20",
            milestoneTranche: "deposit_25",
          },
          auth
        )
      ).rejects.toMatchObject({
        response: {
          status: 400,
          data: { error: expect.stringContaining("Invalid milestoneTranche") },
        },
      });

      await expect(
        axios.post(
          `${baseURL}/api/payments/create-order`,
          {
            bookingId: "bk_alice_photo",
            paymentModel: "30_50_20",
            milestoneTranche: "booking_50",
          },
          auth
        )
      ).rejects.toMatchObject({
        response: {
          status: 400,
          data: { error: expect.stringContaining("Invalid milestoneTranche") },
        },
      });

      await expect(
        axios.post(
          `${baseURL}/api/payments/create-order`,
          { bookingId: "bk_alice_photo", milestoneTranche: "booking_99" },
          auth
        )
      ).rejects.toMatchObject({
        response: {
          status: 400,
          data: { error: expect.stringContaining("Invalid milestoneTranche") },
        },
      });
    });

    it("moves booking paymentStatus partial -> paid through all tranches for every model", async () => {
      const cases: Array<{
        model: string;
        tranches: Array<{ key: string; expectedPaise: number; statusAfter: string }>;
      }> = [
        {
          model: "80_20",
          tranches: [
            { key: "booking_80", expectedPaise: 10000000, statusAfter: "partial" },
            { key: "final_20", expectedPaise: 2500000, statusAfter: "paid" },
          ],
        },
        {
          model: "30_50_20",
          tranches: [
            { key: "booking_30", expectedPaise: 3750000, statusAfter: "partial" },
            { key: "production_50", expectedPaise: 6250000, statusAfter: "partial" },
            { key: "final_20", expectedPaise: 2500000, statusAfter: "paid" },
          ],
        },
        {
          model: "50_50",
          tranches: [
            { key: "booking_50", expectedPaise: 6250000, statusAfter: "partial" },
            { key: "final_50", expectedPaise: 6250000, statusAfter: "paid" },
          ],
        },
        {
          model: "full_100",
          tranches: [
            { key: "full", expectedPaise: 12500000, statusAfter: "paid" },
          ],
        },
      ];

      for (const modelCase of cases) {
        resetAliceBooking();
        for (let i = 0; i < modelCase.tranches.length; i++) {
          const tranche = modelCase.tranches[i];
          const orderRes = await createAndVerify(
            {
              bookingId: "bk_alice_photo",
              paymentModel: modelCase.model,
              milestoneTranche: tranche.key,
            },
            `pay_${modelCase.model}_${i}`
          );
          expect(orderRes.data.amount).toBe(tranche.expectedPaise);
          expect(store.bookings["bk_alice_photo"].paymentStatus).toBe(tranche.statusAfter);
          expect(store.bookings["bk_alice_photo"].paymentModel).toBe(modelCase.model);
          expect(store.bookings["bk_alice_photo"].paidMilestones).toContain(tranche.key);
        }
        expect(store.bookings["bk_alice_photo"].paymentStatus).toBe("paid");
      }
    });

    it("keeps legacy 25/50/25 tranche keys working for existing bookings (partial -> paid)", async () => {
      resetAliceBooking();

      const o1 = await createAndVerify(
        { bookingId: "bk_alice_photo", milestoneTranche: "deposit_25" },
        "pay_legacy_1"
      );
      expect(o1.data.amount).toBe(3125000);
      expect(o1.data.paymentModel).toBe("legacy_25_50_25");
      expect(store.bookings["bk_alice_photo"].paymentStatus).toBe("partial");

      const o2 = await createAndVerify(
        { bookingId: "bk_alice_photo", milestoneTranche: "pre_event_50" },
        "pay_legacy_2"
      );
      expect(o2.data.amount).toBe(6250000);
      expect(store.bookings["bk_alice_photo"].paymentStatus).toBe("partial");

      const o3 = await createAndVerify(
        { bookingId: "bk_alice_photo", milestoneTranche: "completion_25" },
        "pay_legacy_3"
      );
      expect(o3.data.amount).toBe(3125000);
      expect(store.bookings["bk_alice_photo"].paymentStatus).toBe("paid");
      expect(store.bookings["bk_alice_photo"].paidMilestones).toEqual(
        expect.arrayContaining(["deposit_25", "pre_event_50", "completion_25"])
      );
      expect(store.bookings["bk_alice_photo"].paymentModel).toBe("legacy_25_50_25");
    });

    it("preserves backwards compatibility when paymentModel and milestoneTranche are omitted", async () => {
      resetAliceBooking();
      const res = await axios.post(
        `${baseURL}/api/payments/create-order`,
        { bookingId: "bk_alice_photo" },
        auth
      );
      expect(res.status).toBe(200);
      expect(res.data.amount).toBe(12500000);
      expect(res.data.paymentModel).toBeNull();
      expect(res.data.milestoneTranche).toBeNull();
    });
  });

  describe("Package Checkout (server-side package pricing)", () => {
    const auth = { headers: { Authorization: "Bearer valid_token" } };

    const resetAliceBooking = () => {
      store.bookings["bk_alice_photo"] = {
        bookingId: "bk_alice_photo",
        eventId: "evt_alice_wedding",
        userId: "cust_alice_101",
        customerId: "cust_alice_101",
        vendorId: "vnd_lenscraft",
        serviceType: "photography",
        totalAmount: 125000,
        amountInPaise: 12500000,
        currency: "INR",
        quotationId: "qt_alice_lenscraft",
        status: "confirmed",
        paymentStatus: "unpaid",
      };
      store.payments = {};
      currentTestUser = { uid: "cust_alice_101", email: "alice@eventology.in", role: "user" };
    };

    it("computes package payable amount server-side from package data and ignores client amounts", async () => {
      resetAliceBooking();
      // Admin package: price 150000 - discount 10000 = 140000 (14,000,000 paise)
      const res = await axios.post(
        `${baseURL}/api/payments/create-order`,
        {
          bookingId: "bk_alice_photo",
          packageId: "pkg_wedding_photo",
          paymentModel: "30_50_20",
          milestoneTranche: "booking_30",
          amount: 1,
          amountInPaise: 100,
          packagePrice: 1,
          packageSnapshot: { packageId: "pkg_wedding_photo", effectivePrice: 1, price: 1 },
        },
        auth
      );

      expect(res.status).toBe(200);
      expect(res.data.amount).toBe(4200000); // 30% of 14,000,000 paise
      expect(res.data.packageId).toBe("pkg_wedding_photo");
      expect(res.data.paymentModel).toBe("30_50_20");

      const booking = store.bookings["bk_alice_photo"];
      expect(booking.packageId).toBe("pkg_wedding_photo");
      expect(booking.packageName).toBe("Wedding Photo Essential");
      expect(booking.packageAmountInPaise).toBe(14000000);
      expect(booking.amountInPaise).toBe(14000000);
      expect(booking.amount).toBe(140000);
      expect(booking.packageSnapshot.effectivePrice).toBe(140000);

      const paymentDoc = Object.values(store.payments).find(
        (p: any) => p.bookingId === "bk_alice_photo"
      );
      expect(paymentDoc.metadata.packageId).toBe("pkg_wedding_photo");
      expect(paymentDoc.metadata.packageAmountInPaise).toBe(14000000);
      expect(paymentDoc.metadata.packageSnapshot.effectivePrice).toBe(140000);
    });

    it("uses catalog package pricing even when booking has a linked packageId and tampered amount", async () => {
      resetAliceBooking();
      store.bookings["bk_alice_photo"].packageId = "pkg_wedding_photo";
      store.bookings["bk_alice_photo"].amount = 1;
      store.bookings["bk_alice_photo"].amountInPaise = 100;
      store.bookings["bk_alice_photo"].totalAmount = 1;

      const res = await axios.post(
        `${baseURL}/api/payments/create-order`,
        { bookingId: "bk_alice_photo", paymentModel: "full_100", milestoneTranche: "full" },
        auth
      );

      expect(res.status).toBe(200);
      expect(res.data.amount).toBe(14000000);
    });

    it("falls back to a server-stored booking packageSnapshot when the catalog doc is gone", async () => {
      resetAliceBooking();
      store.bookings["bk_alice_photo"].packageId = "pkg_archived_snapshot";
      store.bookings["bk_alice_photo"].packageSnapshot = {
        packageId: "pkg_archived_snapshot",
        name: "Archived Package",
        price: 40000,
        discount: 5000,
        effectivePrice: 35000,
        active: true,
        serviceIds: [],
      };
      const res = await axios.post(
        `${baseURL}/api/payments/create-order`,
        { bookingId: "bk_alice_photo", paymentModel: "50_50", milestoneTranche: "booking_50" },
        auth
      );
      expect(res.status).toBe(200);
      expect(res.data.amount).toBe(1750000); // 50% of 35,000
    });

    it("rejects inactive, missing, unpriced, or mismatched packages (HTTP 400/404)", async () => {
      resetAliceBooking();

      await expect(
        axios.post(
          `${baseURL}/api/payments/create-order`,
          { bookingId: "bk_alice_photo", packageId: "pkg_inactive", paymentModel: "50_50" },
          auth
        )
      ).rejects.toMatchObject({
        response: {
          status: 400,
          data: { error: expect.stringContaining("not active") },
        },
      });

      await expect(
        axios.post(
          `${baseURL}/api/payments/create-order`,
          { bookingId: "bk_alice_photo", packageId: "pkg_zero_price", paymentModel: "50_50" },
          auth
        )
      ).rejects.toMatchObject({
        response: {
          status: 400,
          data: { error: expect.stringContaining("valid price") },
        },
      });

      await expect(
        axios.post(
          `${baseURL}/api/payments/create-order`,
          { bookingId: "bk_alice_photo", packageId: "pkg_missing", paymentModel: "50_50" },
          auth
        )
      ).rejects.toMatchObject({
        response: { status: 404 },
      });

      store.bookings["bk_alice_photo"].packageId = "pkg_wedding_photo";
      await expect(
        axios.post(
          `${baseURL}/api/payments/create-order`,
          { bookingId: "bk_alice_photo", packageId: "pkg_inactive", paymentModel: "50_50" },
          auth
        )
      ).rejects.toMatchObject({
        response: {
          status: 400,
          data: { error: expect.stringContaining("does not match this booking") },
        },
      });
    });
  });

  describe("Official Plans (Essential, Celebration, Corporate)", () => {
    const auth = { headers: { Authorization: "Bearer valid_token" } };

    it("defines the 3 official plans with website catalog prices and architecture tier mapping", () => {
      expect(OFFICIAL_PACKAGES.map((p) => p.packageId)).toEqual([
        "plan-essential",
        "plan-celebration",
        "plan-corporate",
      ]);
      const byId = Object.fromEntries(OFFICIAL_PACKAGES.map((p) => [p.packageId, p]));

      expect(byId["plan-essential"]).toMatchObject({
        name: "Essential",
        price: 49000,
        priceLabel: "From ₹49,000",
        tier: "essential",
        budgetTier: "tier_1",
        budgetRangeLabel: "Under ₹2L",
        active: true,
        official: true,
      });
      expect(byId["plan-celebration"]).toMatchObject({
        name: "Celebration",
        price: 149000,
        priceLabel: "From ₹1,49,000",
        tier: "celebration",
        budgetTier: "tier_2",
        budgetRangeLabel: "₹2L–₹5L",
        active: true,
        official: true,
      });
      expect(byId["plan-corporate"]).toMatchObject({
        name: "Corporate",
        price: 225000,
        priceLabel: "From ₹2,25,000",
        tier: "corporate",
        budgetTier: "tier_3",
        budgetRangeLabel: "₹5L+",
        active: true,
        official: true,
      });

      for (const plan of OFFICIAL_PACKAGES) {
        expect(plan.inclusions.length).toBeGreaterThanOrEqual(3);
        expect(plan.serviceIds.length).toBeGreaterThan(0);
        expect(plan.inclusions.join(" ")).not.toContain("25/50/25");
      }
    });

    it("maps budget thresholds to Tier 1 / Tier 2 / Tier 3 plans", () => {
      expect(recommendedOfficialPlanForBudget(49000).packageId).toBe("plan-essential");
      expect(recommendedOfficialPlanForBudget(199999).packageId).toBe("plan-essential");
      expect(recommendedOfficialPlanForBudget(200000).packageId).toBe("plan-celebration");
      expect(recommendedOfficialPlanForBudget(499999).packageId).toBe("plan-celebration");
      expect(recommendedOfficialPlanForBudget(500000).packageId).toBe("plan-corporate");
      expect(recommendedOfficialPlanForBudget(1200000).packageId).toBe("plan-corporate");
    });

    it("maps official plan docs to public package fields (tier, benefits, pricing)", () => {
      const definition = findOfficialPackage("plan-celebration")!;
      const summary = mapPackageData(
        definition.packageId,
        officialPackageToDoc(definition)
      );
      expect(summary).toMatchObject({
        packageId: "plan-celebration",
        name: "Celebration",
        price: 149000,
        discount: 0,
        effectivePrice: 149000,
        currency: "INR",
        priceLabel: "From ₹1,49,000",
        tier: "celebration",
        budgetTier: "tier_2",
        budgetRangeLabel: "₹2L–₹5L",
        official: true,
        active: true,
      });
      expect(summary.benefits).toHaveLength(4);
      expect(summary.inclusions).toEqual(summary.benefits);

      const publicPkg = toPublicPackage(summary);
      expect(publicPkg).toMatchObject({
        id: "plan-celebration",
        packageId: "plan-celebration",
        tier: "celebration",
        budgetTier: "tier_2",
        budgetRangeLabel: "₹2L–₹5L",
        official: true,
      });
    });

    it("lists the 3 official plans first and serves detail before Firestore seed", async () => {
      const list = await listPublicPackages();
      expect(list.slice(0, 3).map((p) => p.packageId)).toEqual([
        "plan-essential",
        "plan-celebration",
        "plan-corporate",
      ]);
      expect(list.slice(0, 3).map((p) => p.price)).toEqual([49000, 149000, 225000]);
      expect(list.some((p) => p.packageId === "pkg_wedding_photo")).toBe(true);

      const detail = await getPublicPackageById("plan-corporate");
      expect(detail).toMatchObject({
        packageId: "plan-corporate",
        name: "Corporate",
        price: 225000,
        tier: "corporate",
        budgetTier: "tier_3",
        budgetRangeLabel: "₹5L+",
        official: true,
      });
      expect(await getPublicPackageById("plan-missing")).toBeNull();
    });

    it("checkout computes server-side amounts for all 3 official plans without a seed", async () => {
      const plans = [
        { id: "plan-essential", name: "Essential", price: 49000, tier: "essential", budgetTier: "tier_1" },
        { id: "plan-celebration", name: "Celebration", price: 149000, tier: "celebration", budgetTier: "tier_2" },
        { id: "plan-corporate", name: "Corporate", price: 225000, tier: "corporate", budgetTier: "tier_3" },
      ];

      for (const plan of plans) {
        store.bookings["bk_alice_photo"] = {
          bookingId: "bk_alice_photo",
          eventId: "evt_alice_wedding",
          userId: "cust_alice_101",
          customerId: "cust_alice_101",
          vendorId: "vnd_lenscraft",
          serviceType: "photography",
          totalAmount: 125000,
          amountInPaise: 12500000,
          currency: "INR",
          packageId: plan.id,
          status: "confirmed",
          paymentStatus: "unpaid",
        };
        store.payments = {};
        currentTestUser = { uid: "cust_alice_101", email: "alice@eventology.in", role: "user" };

        const res = await axios.post(
          `${baseURL}/api/payments/create-order`,
          {
            bookingId: "bk_alice_photo",
            paymentModel: "full_100",
            milestoneTranche: "full",
            amount: 1,
            amountInPaise: 100,
          },
          auth
        );
        expect(res.status).toBe(200);
        expect(res.data.amount).toBe(plan.price * 100);
        expect(res.data.packageId).toBe(plan.id);

        const booking = store.bookings["bk_alice_photo"];
        expect(booking.packageId).toBe(plan.id);
        expect(booking.packageName).toBe(plan.name);
        expect(booking.packageAmountInPaise).toBe(plan.price * 100);
        expect(booking.packageSnapshot.tier).toBe(plan.tier);
        expect(booking.packageSnapshot.budgetTier).toBe(plan.budgetTier);
        expect(booking.packageSnapshot.official).toBe(true);
      }
    });
  });

  describe("Vendor Payout Isolation Invariant", () => {
    it("ensures vendor payout remains strictly disabled and payout_not_configured", async () => {
      // Verify RazorpayService does not support or execute live bank payouts
      expect(razorpayService).toBeDefined();
      expect(typeof (razorpayService as any).createPayout).toBe("undefined");
      expect(typeof (razorpayService as any).disburseFunds).toBe("undefined");
    });
  });
});
