import { Router } from "express";
import crypto from "crypto";
import { Timestamp } from "firebase-admin/firestore";
import { razorpayService } from "../services/razorpay_service";
import { verifyFirebaseToken } from "../middleware/auth";
import { db } from "../config/firebase";
import {
  DEFAULT_PAYMENT_MODEL,
  LEGACY_TRANCHES,
  PAYMENT_MODELS,
  isValidPaymentModel,
  resolveBookingPaymentSelection,
  computeTrancheAmountInPaise,
} from "../services/payment_models";
import { lookupPackageForCheckout, PackageSummary, toPublicPackage } from "../services/package_catalog";
import { getPlanningFee } from "../services/planning_fee_service";
import { createWorkOrderPaymentOrder } from "../services/work_order_payment_service";
import {
  getTranchesForModel,
  normalizeStoredPaymentModel,
  type ResolvedPaymentModelKey,
} from "../services/payment_models";

export const paymentRoutes = Router();

/**
 * GET /api/payments/models
 * Public metadata for checkout UIs: supported payment models, tranche keys,
 * default model (30-50-20), and whether the gateway is running in test mode.
 */
paymentRoutes.get("/models", (_req, res) => {
  const isTestMode = razorpayService.isUsingTestDouble();
  res.status(200).json({
    success: true,
    defaultPaymentModel: DEFAULT_PAYMENT_MODEL,
    models: PAYMENT_MODELS.map((model) => ({
      id: model.id,
      label: model.label,
      description: model.description,
      tranches: model.tranches.map((t) => ({
        key: t.key,
        ratio: t.ratio,
        percent: Math.round(t.ratio * 100),
        label: t.label,
        stage: t.stageLabel,
      })),
    })),
    legacyTranches: LEGACY_TRANCHES.map((t) => ({
      key: t.key,
      ratio: t.ratio,
      percent: Math.round(t.ratio * 100),
      label: t.label,
    })),
    isTestMode,
    gatewayMode: isTestMode ? "test" : "live",
  });
});

/**
 * GET /api/payments/planning-fee?eventValue=
 * Tier-gated flat one-time planning fee + 3D mode for the given event value.
 * Vendors keep 100% of their accepted quote; this fee is billed to the client
 * separately. Admin-configurable in Firestore config/planning_fees.
 */
paymentRoutes.get("/planning-fee", async (req, res) => {
  try {
    const raw = req.query.eventValue;
    if (raw === undefined || raw === null || String(raw).trim() === "") {
      return res.status(400).json({
        error: "eventValue query parameter is required (event value in INR).",
        code: "EVENT_VALUE_REQUIRED",
      });
    }
    const result = await getPlanningFee(String(raw));
    if (result.eventValue === null) {
      return res.status(400).json({
        error: "eventValue must be a positive number (INR), e.g. 250000 or ₹2,50,000.",
        code: "INVALID_EVENT_VALUE",
      });
    }
    return res.status(200).json({ success: true, ...result });
  } catch (error: any) {
    console.error("[PaymentRoutes] Planning fee error:", error?.message || error);
    return res.status(500).json({ error: "Failed to resolve planning fee." });
  }
});

/**
 * GET /api/payments/checkout-quote?packageId=&eventValue=&paymentModel=
 * Read-only checkout quote: package price, planning fee + 3D mode, and the
 * client instalment schedule for the selected payment plan. Payment plans are
 * client instalment timing only — they never reduce the vendor payout.
 */
paymentRoutes.get("/checkout-quote", async (req, res) => {
  try {
    const packageId = typeof req.query.packageId === "string" ? req.query.packageId.trim() : "";
    if (!packageId) {
      return res.status(400).json({ error: "packageId query parameter is required." });
    }
    const lookup = await lookupPackageForCheckout(packageId);
    if (!lookup.package) {
      return res.status(lookup.status || 404).json({ error: lookup.error || "Package not found." });
    }
    const pkg = lookup.package;
    const eventValueRaw =
      typeof req.query.eventValue === "string" && req.query.eventValue.trim()
        ? req.query.eventValue.trim()
        : undefined;
    const planning = await getPlanningFee(eventValueRaw ?? (pkg.effectivePrice || pkg.price));
    if (eventValueRaw && planning.eventValue === null) {
      return res.status(400).json({ error: "eventValue must be a positive number (INR)." });
    }
    const requestedModel =
      typeof req.query.paymentModel === "string" && req.query.paymentModel.trim()
        ? req.query.paymentModel.trim()
        : "30_50_20";
    if (!isValidPaymentModel(requestedModel)) {
      return res.status(400).json({
        error: "Invalid paymentModel. Allowed values: 80_20, 30_50_20, 50_50, full_100.",
      });
    }
    const model = requestedModel as ResolvedPaymentModelKey;
    const total = Math.round(pkg.effectivePrice * 100) / 100;
    const tranches = getTranchesForModel(model);
    let allocated = 0;
    const milestones = tranches.map((t, index) => {
      const isLast = index === tranches.length - 1;
      const amount = isLast
        ? Math.round(Math.max(0, total - allocated) * 100) / 100
        : Math.round(total * t.ratio * 100) / 100;
      allocated = Math.round((allocated + amount) * 100) / 100;
      return {
        key: t.key,
        label: t.label,
        ratio: t.ratio,
        percent: Math.round(t.ratio * 100),
        amount,
        status: "pending",
      };
    });
    return res.status(200).json({
      success: true,
      package: {
        ...toPublicPackage(pkg),
        planningFee: planning.planningFee,
        threeDMode: planning.threeDMode,
        planningTier: planning.tier,
      },
      packagePrice: total,
      currency: "INR",
      planningFee: planning.planningFee,
      planningTier: planning.tier,
      planningTierLabel: planning.tierLabel,
      threeDMode: planning.threeDMode,
      eventValue: planning.eventValue,
      paymentModel: model,
      paymentSchedule: {
        model,
        total,
        milestones,
        note: "Client instalment timing only; vendor receives 100% of the accepted quote.",
      },
      totalPayable: Math.round((total + planning.planningFee) * 100) / 100,
      planningFeeBilledSeparately: true,
    });
  } catch (error: any) {
    console.error("[PaymentRoutes] Checkout quote error:", error?.message || error);
    return res.status(500).json({ error: "Failed to build checkout quote." });
  }
});

/**
 * POST /api/payments/create-order
 * Create a new or idempotent payment order for a booking or canonical event.
 * Derives payable amount strictly from server-side trusted documents.
 * Supports paymentModel: 80_20 | 30_50_20 | 50_50 | full_100 and legacy
 * 25/50/25 tranche keys for existing bookings.
 */
paymentRoutes.post("/create-order", verifyFirebaseToken, async (req, res) => {
  try {
    const userId = (req as any).user!.uid;
    const userRole = (req as any).user?.role;
    const isAdmin = userRole === "admin";
    const body = req.body || {};
    const { bookingId, eventId, paymentModel, milestoneTranche, workOrderId } = body as {
      bookingId?: string;
      eventId?: string;
      packageId?: string;
      paymentModel?: string;
      milestoneTranche?: string;
      workOrderId?: string;
    };
    const requestedPackageId =
      typeof body.packageId === "string" && body.packageId.trim() !== ""
        ? body.packageId.trim()
        : undefined;
    const requestedWorkOrderId =
      typeof workOrderId === "string" && workOrderId.trim() !== ""
        ? workOrderId.trim()
        : undefined;

    // Work-order payment timing gate: optional workOrderId keeps existing
    // booking/event/package checkout behavior unchanged when omitted.
    if (requestedWorkOrderId) {
      if (bookingId || requestedPackageId) {
        return res.status(400).json({
          error: "Provide either workOrderId or bookingId/packageId, not both.",
        });
      }
      const result = await createWorkOrderPaymentOrder(
        (req as any).user,
        requestedWorkOrderId,
        { paymentModel, milestoneTranche, eventId }
      );
      return res.status(200).json(result);
    }

    if (!bookingId && !eventId) {
      return res.status(400).json({ error: "Either bookingId or eventId is required." });
    }

    if (
      paymentModel !== undefined &&
      paymentModel !== null &&
      paymentModel !== "" &&
      !isValidPaymentModel(paymentModel)
    ) {
      return res.status(400).json({
        error: "Invalid paymentModel. Allowed values: 80_20, 30_50_20, 50_50, full_100.",
      });
    }

    let amountInPaise = 0;
    let purpose = "";
    let resolvedEventId = eventId;
    let resolvedBookingId = bookingId;
    let selectedPackage: PackageSummary | null = null;
    let selectionModel: string | undefined;
    let selectionTrancheKey: string | undefined;
    let bookingPackageUpdate: Record<string, any> | null = null;
    let planningBasisInr: number | undefined;

    if (bookingId) {
      // 1. Retrieve booking to derive trusted amount and verify ownership
      const bookingDoc = await db.collection("bookings").doc(bookingId).get();
      if (!bookingDoc.exists) {
        return res.status(404).json({ error: "Booking not found." });
      }

      const bookingData = bookingDoc.data()!;

      // Validate ownership
      if (bookingData.customerId !== userId && !isAdmin) {
        return res.status(403).json({ error: "Unauthorized access to this booking." });
      }

      if (bookingData.paymentStatus === "paid") {
        return res.status(400).json({ error: "Booking is already paid." });
      }

      // Resolve package pricing strictly from the packages catalog (or a
      // server-stored booking snapshot), never from client-supplied amounts.
      const bookingPackageIdRaw =
        typeof bookingData.packageId === "string" && bookingData.packageId.trim() !== ""
          ? bookingData.packageId.trim()
          : typeof bookingData.packageSnapshot?.packageId === "string" &&
              bookingData.packageSnapshot.packageId.trim() !== ""
          ? bookingData.packageSnapshot.packageId.trim()
          : undefined;
      const bookingPackageId = bookingPackageIdRaw;
      if (requestedPackageId && bookingPackageId && requestedPackageId !== bookingPackageId) {
        return res.status(400).json({ error: "Selected package does not match this booking." });
      }
      const resolvedPackageId = requestedPackageId || bookingPackageId;

      let trustedTotalInPaise = 0;
      if (resolvedPackageId) {
        const lookup = await lookupPackageForCheckout(resolvedPackageId, bookingData);
        if (!lookup.package) {
          return res.status(lookup.status || 400).json({
            error: lookup.error || "Selected package is invalid.",
          });
        }
        selectedPackage = lookup.package;
        trustedTotalInPaise = Math.round(selectedPackage.effectivePrice * 100);
      } else if (typeof bookingData.amountInPaise === "number" && bookingData.amountInPaise > 0) {
        // Prioritize exact integer paise if present, otherwise calculate from whole/fractional rupees
        trustedTotalInPaise = Math.round(bookingData.amountInPaise);
      } else {
        const rawAmount = bookingData.amount ?? bookingData.totalAmount;
        const bookingAmount = typeof rawAmount === "number"
          ? rawAmount
          : parseFloat(rawAmount);

        if (isNaN(bookingAmount) || bookingAmount <= 0) {
          return res.status(400).json({ error: "Invalid booking amount." });
        }

        trustedTotalInPaise = Math.round(bookingAmount * 100);
      }

      planningBasisInr = selectedPackage
        ? selectedPackage.effectivePrice
        : trustedTotalInPaise / 100;

      const paidMilestones = Array.isArray(bookingData.paidMilestones)
        ? bookingData.paidMilestones.map(String)
        : [];
      const selection = resolveBookingPaymentSelection({
        paymentModel,
        milestoneTranche,
        bookingPaymentModel: bookingData.paymentModel,
        paidMilestones,
      });
      if (!selection.ok || !selection.tranche) {
        return res.status(400).json({
          error: selection.error || "Invalid payment schedule selection.",
        });
      }

      selectionModel = selection.model;
      selectionTrancheKey = selection.model ? selection.tranche.key : undefined;
      amountInPaise = computeTrancheAmountInPaise(trustedTotalInPaise, selection.tranche.ratio);

      const shortBookingId = String(bookingId).substring(0, 8);
      purpose = selection.model === undefined
        ? `Booking Payment - ${shortBookingId}`
        : `${selection.tranche.label} - ${shortBookingId}`;

      if (selectedPackage) {
        bookingPackageUpdate = {
          packageId: selectedPackage.packageId,
          packageName: selectedPackage.name,
          packagePrice: selectedPackage.price,
          packageDiscount: selectedPackage.discount,
          packageAmountInPaise: trustedTotalInPaise,
          packageSnapshot: { ...selectedPackage },
          amount: selectedPackage.effectivePrice,
          amountInPaise: trustedTotalInPaise,
          updatedAt: Timestamp.now(),
        };
      }

      resolvedEventId = bookingData.eventId || eventId;
    } else {
      // 2. Retrieve event to derive trusted amount and verify ownership
      const eventDoc = await db.collection("events").doc(eventId).get();
      if (!eventDoc.exists) {
        return res.status(404).json({ error: "Event not found." });
      }

      const eventData = eventDoc.data()!;
      const eventOwnerId = eventData.customerId || eventData.userId;

      // Validate ownership
      if (eventOwnerId !== userId && !isAdmin) {
        return res.status(403).json({ error: "Unauthorized access to this event." });
      }

      if (eventData.paymentStatus === "paid") {
        return res.status(400).json({ error: "Event is already paid." });
      }

      // Derive amount from trusted server-side event data
      let derivedAmount = 0;
      if (typeof eventData.requirements?.advanceAmount === "number" && eventData.requirements.advanceAmount > 0) {
        derivedAmount = eventData.requirements.advanceAmount;
      } else if (typeof eventData.budget === "number" && eventData.budget > 0) {
        // Standard advance deposit policy: 20% of event budget, minimum ₹1,000, capped at total budget
        derivedAmount = Math.min(eventData.budget, Math.max(1000, Math.round(eventData.budget * 0.2)));
      } else {
        // Fallback: check if existing bookings exist for this event and calculate sum
        const bookingsSnap = await db.collection("bookings").where("eventId", "==", eventId).get();
        if (!bookingsSnap.empty) {
          derivedAmount = bookingsSnap.docs.reduce((sum, doc) => {
            const b = doc.data();
            return sum + (typeof b.amount === "number" ? b.amount : 0);
          }, 0);
        }
      }

      if (derivedAmount <= 0) {
        return res.status(400).json({ error: "Cannot derive a valid payable amount from server-side event data." });
      }

      amountInPaise = Math.round(derivedAmount * 100);
      planningBasisInr =
        typeof eventData.budget === "number" && eventData.budget > 0
          ? eventData.budget
          : derivedAmount;
      purpose = `Event Deposit - ${eventData.title || eventId.substring(0, 8)}`;
    }

    if (amountInPaise < 100) {
      return res.status(400).json({ error: "Payable amount must be at least ₹1.00." });
    }

    if (!bookingId && isValidPaymentModel(paymentModel)) {
      selectionModel = paymentModel;
    }

    const effectiveTrancheKey = bookingId
      ? selectionTrancheKey
      : typeof milestoneTranche === "string" && milestoneTranche.trim() !== ""
      ? milestoneTranche.trim()
      : undefined;

    const planning = await getPlanningFee(planningBasisInr ?? amountInPaise / 100);
    if (bookingPackageUpdate) {
      bookingPackageUpdate.planningFee = planning.planningFee;
      bookingPackageUpdate.threeDMode = planning.threeDMode;
      bookingPackageUpdate.planningTier = planning.tier;
    }

    const orderMetadata: {
      bookingId?: string;
      eventId?: string;
      paymentModel?: string;
      milestoneTranche?: string;
      packageId?: string;
      packageName?: string;
      packageAmountInPaise?: number;
      packageSnapshot?: Record<string, any>;
      planningFee?: number;
      planningTier?: string;
      threeDMode?: string;
    } = {
      bookingId: resolvedBookingId,
      eventId: resolvedEventId,
      paymentModel: selectionModel,
      milestoneTranche: effectiveTrancheKey,
      planningFee: planning.planningFee,
      planningTier: planning.tier,
      threeDMode: planning.threeDMode,
    };
    if (selectedPackage) {
      orderMetadata.packageId = selectedPackage.packageId;
      orderMetadata.packageName = selectedPackage.name;
      orderMetadata.packageAmountInPaise = Math.round(selectedPackage.effectivePrice * 100);
      orderMetadata.packageSnapshot = { ...selectedPackage };
    }

    const orderResult = await razorpayService.createOrder(
      userId,
      amountInPaise,
      purpose,
      orderMetadata
    );

    if (bookingId && bookingPackageUpdate) {
      await db.collection("bookings").doc(bookingId).update(bookingPackageUpdate);
    }

    res.status(200).json({
      ...orderResult,
      keyId: razorpayService.getPublicKeyId(),
      isTestMode: razorpayService.isUsingTestDouble(),
      paymentModel: selectionModel ?? null,
      milestoneTranche: effectiveTrancheKey ?? null,
      packageId: selectedPackage?.packageId ?? null,
      planningFee: planning.planningFee,
      threeDMode: planning.threeDMode,
      planningTier: planning.tier,
      planningFeeBilledSeparately: true,
    });
  } catch (error: any) {
    if (
      typeof error?.status === "number" &&
      error.status >= 400 &&
      error.status < 500 &&
      error?.code
    ) {
      res.status(error.status).json({
        success: false,
        error: error.message || "Payment order request failed.",
        code: error.code,
      });
      return;
    }
    console.error("[PaymentRoutes] Create Order Error:", error?.message || error);
    res.status(500).json({ error: error?.message || "Failed to create payment order." });
  }
});

/**
 * POST /api/payments/verify
 * Verify payment signature from client-side checkout.
 * Enforces ownership validation so users cannot verify other users' payment orders.
 */
paymentRoutes.post("/verify", verifyFirebaseToken, async (req, res) => {
  try {
    const userId = (req as any).user!.uid;
    const userRole = (req as any).user?.role;
    const isAdmin = userRole === "admin";
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ error: "Missing Razorpay verification parameters." });
    }

    const isValid = await razorpayService.verifyPaymentSignature(
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature
    );

    if (!isValid) {
      return res.status(400).json({ error: "Invalid payment signature." });
    }

    // Verify ownership of the payment record
    const paymentsSnapshot = await db
      .collection("payments")
      .where("razorpayOrderId", "==", razorpay_order_id)
      .limit(1)
      .get();

    if (paymentsSnapshot.empty) {
      return res.status(404).json({ error: "Order not found." });
    }

    const payment = paymentsSnapshot.docs[0].data();
    if (payment.userId !== userId && !isAdmin) {
      return res.status(403).json({ error: "Unauthorized access to this payment order." });
    }

    const result = await razorpayService.handlePaymentSuccess(
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      "client_verify"
    );

    if (!result.success) {
      return res.status(400).json({ error: result.error || "Failed to process payment." });
    }

    res.status(200).json({
      success: true,
      message: "Payment verified successfully.",
      alreadyTerminal: result.alreadyTerminal || false,
    });
  } catch (error) {
    console.error("[PaymentRoutes] Verify Payment Error:", error);
    res.status(500).json({ error: "Failed to verify payment." });
  }
});

/**
 * POST /api/payments/webhook
 * Razorpay webhook handler.
 * Verifies HMAC SHA256 against raw request body and secret.
 * Handles payment.captured and payment.failed idempotently with state machine protection.
 */
paymentRoutes.post("/webhook", async (req, res) => {
  try {
    const signature = req.headers["x-razorpay-signature"] as string;

    if (!signature) {
      return res.status(400).json({ error: "Missing x-razorpay-signature header." });
    }

    const rawBody = (req as any).rawBody || (typeof req.body === "string" ? req.body : JSON.stringify(req.body));
    const isValid = razorpayService.verifyWebhookSignature(rawBody, signature);

    if (!isValid) {
      return res.status(400).json({ error: "Invalid webhook signature." });
    }

    const event = req.body;
    if (!event || typeof event !== "object" || !event.event) {
      return res.status(400).json({ error: "Malformed webhook payload." });
    }

    if (event.event === "payment.captured" || event.event === "order.paid") {
      const paymentEntity = event.payload?.payment?.entity;
      const orderId = paymentEntity?.order_id;
      const paymentId = paymentEntity?.id;

      if (!orderId || !paymentId) {
        return res.status(400).json({ error: "Missing order or payment identifiers in payload." });
      }

      await razorpayService.handlePaymentSuccess(
        orderId,
        paymentId,
        signature,
        "webhook",
        paymentEntity
      );

      return res.status(200).json({ success: true, processed: true, event: event.event });
    }

    if (event.event === "payment.failed") {
      const paymentEntity = event.payload?.payment?.entity;
      const orderId = paymentEntity?.order_id;
      const failureReason = paymentEntity?.error_description ||
        paymentEntity?.error_reason ||
        "Payment transaction failed";

      if (orderId) {
        await razorpayService.handlePaymentFailure(
          orderId,
          failureReason,
          "webhook",
          paymentEntity
        );
      }

      return res.status(200).json({ success: true, processed: true, event: event.event });
    }

    if (event.event === "refund.processed" || event.event === "payment.refunded") {
      const refundEntity = event.payload?.refund?.entity;
      const paymentEntity = event.payload?.payment?.entity;
      const razorpayPaymentId = refundEntity?.payment_id || paymentEntity?.id;
      const refundId = refundEntity?.id;

      if (razorpayPaymentId) {
        await razorpayService.handlePaymentRefund(
          razorpayPaymentId,
          refundId,
          refundEntity || paymentEntity
        );
      }

      return res.status(200).json({ success: true, processed: true, event: event.event });
    }

    // Acknowledge unsupported or informational events gracefully
    res.status(200).json({ success: true, ignored: true, event: event.event });
  } catch (error) {
    console.error("[PaymentRoutes] Webhook Error:", error);
    res.status(500).json({ error: "Failed to process webhook." });
  }
});

/**
 * GET /api/payments/booking/:bookingId
 * Get payment record for a specific booking with ownership validation.
 */
paymentRoutes.get("/booking/:bookingId", verifyFirebaseToken, async (req, res) => {
  try {
    const userId = (req as any).user!.uid;
    const userRole = (req as any).user?.role;
    const isAdmin = userRole === "admin";
    const bookingId = req.params.bookingId as string;

    // Verify booking exists and user has ownership before returning payments
    const bookingDoc = await db.collection("bookings").doc(bookingId).get();
    if (!bookingDoc.exists) {
      return res.status(404).json({ error: "Booking not found." });
    }

    const bookingData = bookingDoc.data()!;
    if (bookingData.customerId !== userId && !isAdmin) {
      return res.status(403).json({ error: "Unauthorized access to this booking's payments." });
    }

    const paymentsSnapshot = await db
      .collection("payments")
      .where("bookingId", "==", bookingId)
      .orderBy("createdAt", "desc")
      .limit(1)
      .get();

    if (paymentsSnapshot.empty) {
      return res.status(404).json({ error: "No payment found for this booking." });
    }

    const payment = paymentsSnapshot.docs[0].data();
    res.status(200).json(payment);
  } catch (error) {
    console.error("[PaymentRoutes] Get Booking Payment Error:", error);
    res.status(500).json({ error: "Failed to retrieve payment." });
  }
});

/**
 * GET /api/payments/event/:eventId
 * Get payment record for a specific event with ownership validation.
 */
paymentRoutes.get("/event/:eventId", verifyFirebaseToken, async (req, res) => {
  try {
    const userId = (req as any).user!.uid;
    const userRole = (req as any).user?.role;
    const isAdmin = userRole === "admin";
    const eventId = req.params.eventId as string;

    // Verify event exists and user has ownership before returning payments
    const eventDoc = await db.collection("events").doc(eventId).get();
    if (!eventDoc.exists) {
      return res.status(404).json({ error: "Event not found." });
    }

    const eventData = eventDoc.data()!;
    const eventOwnerId = eventData.customerId || eventData.userId;
    if (eventOwnerId !== userId && !isAdmin) {
      return res.status(403).json({ error: "Unauthorized access to this event's payments." });
    }

    const paymentsSnapshot = await db
      .collection("payments")
      .where("eventId", "==", eventId)
      .orderBy("createdAt", "desc")
      .limit(1)
      .get();

    if (paymentsSnapshot.empty) {
      return res.status(404).json({ error: "No payments found for this event." });
    }

    const payment = paymentsSnapshot.docs[0].data();
    res.status(200).json(payment);
  } catch (error) {
    console.error("[PaymentRoutes] Get Event Payment Error:", error);
    res.status(500).json({ error: "Failed to retrieve payment." });
  }
});

/**
 * POST /api/payments/sandbox-simulate-payment
 * ONLY active in sandbox / test double environments (when live gateway credentials are absent).
 * Generates an authentic cryptographic signature for the authenticated user's order,
 * which is then verified through the standard POST /api/payments/verify endpoint.
 */
paymentRoutes.post("/sandbox-simulate-payment", verifyFirebaseToken, async (req, res) => {
  try {
    if (!razorpayService.isUsingTestDouble()) {
      return res.status(403).json({ error: "Sandbox simulation is disabled in live production mode." });
    }

    const userId = (req as any).user!.uid;
    const userRole = (req as any).user?.role;
    const isAdmin = userRole === "admin";
    const { orderId } = req.body;

    if (!orderId) {
      return res.status(400).json({ error: "Missing required orderId." });
    }

    const paymentsSnapshot = await db
      .collection("payments")
      .where("razorpayOrderId", "==", orderId)
      .limit(1)
      .get();

    if (paymentsSnapshot.empty) {
      return res.status(404).json({ error: "Payment order not found." });
    }

    const payment = paymentsSnapshot.docs[0].data();
    if (payment.userId !== userId && !isAdmin) {
      return res.status(403).json({ error: "Unauthorized access to this payment order." });
    }

    if (payment.status === "paid") {
      return res.status(400).json({ error: "Payment order is already marked paid." });
    }

    const mockPaymentId = `pay_sim_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const secret = process.env.RAZORPAY_KEY_SECRET || "TEST_KEY_SECRET";
    const signature = crypto
      .createHmac("sha256", secret)
      .update(`${orderId}|${mockPaymentId}`)
      .digest("hex");

    res.status(200).json({
      razorpay_order_id: orderId,
      razorpay_payment_id: mockPaymentId,
      razorpay_signature: signature,
    });
  } catch (error: any) {
    console.error("[PaymentRoutes] Sandbox Simulation Error:", error);
    res.status(500).json({ error: "Failed to simulate sandbox payment." });
  }
});

/**
 * POST /api/payments/sandbox-simulate-failure
 * Simulates a payment failure in sandbox mode.
 */
paymentRoutes.post("/sandbox-simulate-failure", verifyFirebaseToken, async (req, res) => {
  try {
    if (!razorpayService.isUsingTestDouble()) {
      return res.status(403).json({ error: "Sandbox simulation is disabled in live production mode." });
    }

    const userId = (req as any).user!.uid;
    const userRole = (req as any).user?.role;
    const isAdmin = userRole === "admin";
    const { orderId, reason } = req.body;

    if (!orderId) {
      return res.status(400).json({ error: "Missing required orderId." });
    }

    const paymentsSnapshot = await db
      .collection("payments")
      .where("razorpayOrderId", "==", orderId)
      .limit(1)
      .get();

    if (paymentsSnapshot.empty) {
      return res.status(404).json({ error: "Payment order not found." });
    }

    const payment = paymentsSnapshot.docs[0].data();
    if (payment.userId !== userId && !isAdmin) {
      return res.status(403).json({ error: "Unauthorized access to this payment order." });
    }

    const result = await razorpayService.handlePaymentFailure(
      orderId,
      reason || "Payment declined by issuing bank (Sandbox Simulation)",
      "client",
      { error_code: "BAD_REQUEST_ERROR" }
    );

    res.status(200).json(result);
  } catch (error: any) {
    console.error("[PaymentRoutes] Sandbox Failure Error:", error);
    res.status(500).json({ error: "Failed to simulate failure." });
  }
});
