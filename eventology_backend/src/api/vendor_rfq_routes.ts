import { Router, Request, Response } from "express";
import { VendorRfqService, BomLineItem, RfqItemPrice } from "../services/vendor_rfq_service";
import { VendorVerificationService, type BackupVendorRecommendation } from "../services/vendor_verification_service";
import { verifyFirebaseToken } from "../middleware/auth";
import { db, hasFirestoreCredentials, isEmulatorMode } from "../config/firebase";

export const vendorRfqRouter = Router();

function isAdminUser(user: any): boolean {
  return user?.role === "admin";
}

async function isAdminOrWorkflowOwner(user: any, workflowId: string): Promise<boolean> {
  if (!user?.uid) return false;
  if (user.role === "admin") return true;
  const wfSnap = await db.collection("agent_workflows").doc(workflowId).get();
  if (wfSnap.exists) {
    return wfSnap.data()?.userId === user.uid;
  }
  return false;
}

async function isAdminOrVendorOwner(user: any, vendorId: string): Promise<boolean> {
  if (!user?.uid) return false;
  if (user.role === "admin") return true;
  if (user.vendorId && user.vendorId === vendorId) return true;
  const vendSnap = await db.collection("vendors").doc(vendorId).get();
  return vendSnap.exists && vendSnap.data()?.userId === user.uid;
}

async function isAuthorizedForRfqPackage(
  user: any,
  pkg: { workflowId: string; vendorId?: string; matchedVendorIds?: string[] }
): Promise<boolean> {
  if (await isAdminOrWorkflowOwner(user, pkg.workflowId)) return true;
  if (pkg.vendorId && (await isAdminOrVendorOwner(user, pkg.vendorId))) return true;
  if (Array.isArray(pkg.matchedVendorIds)) {
    for (const candidateId of pkg.matchedVendorIds) {
      if (candidateId && (await isAdminOrVendorOwner(user, candidateId))) {
        return true;
      }
    }
  }
  return false;
}

// ─── Vendor 24-hour Verification + Deny-and-Swap routes ──────────────────────

/**
 * POST /api/rfq/verifications/request
 * Body: { vendorId, workflowId?, eventId?, packageId?, vendorName?, category?, city?, preferredByUser? }
 * Creates a 24-hour vendor verification request.
 */
vendorRfqRouter.post("/verifications/request", verifyFirebaseToken, async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const {
      vendorId,
      workflowId,
      eventId,
      packageId,
      vendorName,
      category,
      city,
      preferredByUser,
    } = req.body as Record<string, any>;

    if (!vendorId || typeof vendorId !== "string" || !vendorId.trim()) {
      return res.status(400).json({ error: "vendorId is required." });
    }

    let linkedWorkflowId = typeof workflowId === "string" ? workflowId : undefined;
    let linkedCategory = typeof category === "string" ? category : undefined;
    if (typeof packageId === "string" && packageId.trim()) {
      const pkg = await VendorRfqService.getRfqPackage(packageId);
      if (pkg) {
        if (!linkedWorkflowId) linkedWorkflowId = pkg.workflowId;
        if (!linkedCategory) linkedCategory = pkg.category;
      }
    }
    if (!isAdminUser(user)) {
      if (linkedWorkflowId) {
        if (!(await isAdminOrWorkflowOwner(user, linkedWorkflowId))) {
          return res.status(403).json({ error: "Forbidden: Not authorized for this workflow." });
        }
      } else if (user?.role !== "user" && user?.role !== "vendor" && user?.role !== "admin") {
        return res.status(403).json({ error: "Forbidden: Authenticated user required." });
      }
    }

    const request = await VendorVerificationService.createVerificationRequest({
      vendorId: vendorId.trim(),
      vendorName: typeof vendorName === "string" ? vendorName : undefined,
      workflowId: linkedWorkflowId,
      eventId: typeof eventId === "string" ? eventId : undefined,
      packageId: typeof packageId === "string" ? packageId : undefined,
      category: linkedCategory,
      city: typeof city === "string" ? city : undefined,
      preferredByUser: Boolean(preferredByUser),
      requestedBy: user.uid,
      requestedByRole: user.role || "user",
    });
    return res.status(201).json({ success: true, request });
  } catch (err: any) {
    const msg = err?.message || "Could not create verification request.";
    return res.status(msg.includes("required") ? 400 : 500).json({ error: msg });
  }
});

/**
 * GET /api/rfq/verifications/pending
 * Admin/coordinator queue of pending verification requests (auto-expires overdue ones).
 */
vendorRfqRouter.get("/verifications/pending", verifyFirebaseToken, async (req: Request, res: Response) => {
  try {
    if (!isAdminUser((req as any).user)) {
      return res.status(403).json({ error: "Forbidden: Admin authorization required." });
    }
    const now = typeof req.query.now === "string" ? req.query.now : undefined;
    const requests = await VendorVerificationService.listPendingRequests(now);
    return res.status(200).json({ success: true, requests });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Could not list pending verification requests." });
  }
});

/**
 * POST /api/rfq/verifications/expire
 * Body: { now? } — marks all pending requests older than 24h as expired, with backups.
 */
vendorRfqRouter.post("/verifications/expire", verifyFirebaseToken, async (req: Request, res: Response) => {
  try {
    if (!isAdminUser((req as any).user)) {
      return res.status(403).json({ error: "Forbidden: Admin authorization required." });
    }
    const now = typeof req.body?.now === "string" ? req.body.now : undefined;
    const expired = await VendorVerificationService.expireOverdueRequests(now);
    return res.status(200).json({ success: true, expiredCount: expired.length, expired });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Could not expire verification requests." });
  }
});

/**
 * GET /api/rfq/vendor/:vendorId/verifications
 * Lists verification requests addressed to a vendor (admin or that vendor only).
 * Overdue pending requests are auto-expired with backup recommendations.
 */
vendorRfqRouter.get("/vendor/:vendorId/verifications", verifyFirebaseToken, async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const vendorId = String(req.params.vendorId);
    if (!(await isAdminOrVendorOwner(user, vendorId))) {
      return res.status(403).json({
        error: `Forbidden: Not authorized to view verification requests for vendor '${vendorId}'.`,
      });
    }
    // Time override is an admin/test affordance; vendors always use server time.
    const now =
      isAdminUser(user) && typeof req.query.now === "string" ? req.query.now : undefined;
    const requests = await VendorVerificationService.listRequestsForVendor(vendorId, now);
    return res.status(200).json({ success: true, vendorId, requests });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Could not load vendor verification requests." });
  }
});

/**
 * GET /api/rfq/verifications/:requestId
 * Request owner, addressed vendor, workflow owner, or admin can view a verification request.
 */
vendorRfqRouter.get("/verifications/:requestId", verifyFirebaseToken, async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const request = await VendorVerificationService.getRequest(String(req.params.requestId));
    if (!request) {
      return res.status(404).json({ error: "Verification request not found." });
    }
    const allowed =
      isAdminUser(user) ||
      request.requestedBy === user.uid ||
      (request.workflowId ? await isAdminOrWorkflowOwner(user, request.workflowId) : false) ||
      (await isAdminOrVendorOwner(user, request.vendorId));
    if (!allowed) {
      return res.status(403).json({ error: "Forbidden: Not authorized to view this verification request." });
    }
    return res.status(200).json({ success: true, request });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Could not load verification request." });
  }
});

/**
 * POST /api/rfq/verifications/:requestId/verify
 * Body: { note? } — admin or the addressed vendor verifies a pending request.
 */
vendorRfqRouter.post("/verifications/:requestId/verify", verifyFirebaseToken, async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const requestId = String(req.params.requestId);
    const existing = await VendorVerificationService.getRequest(requestId);
    if (!existing) {
      return res.status(404).json({ error: `Verification request '${requestId}' not found.` });
    }
    const isAdmin = isAdminUser(user);
    const isAddressedVendor = await isAdminOrVendorOwner(user, existing.vendorId);
    if (!isAdmin && !isAddressedVendor) {
      return res.status(403).json({
        error: "Forbidden: Only the addressed vendor or an admin can respond to this verification request.",
      });
    }
    const request = await VendorVerificationService.verifyRequest(
      requestId,
      user.uid,
      typeof req.body?.note === "string" ? req.body.note : undefined
    );
    return res.status(200).json({ success: true, request });
  } catch (err: any) {
    const msg = err?.message || "Could not verify vendor request.";
    const status = msg.includes("not found") ? 404 : msg.includes("Cannot verify") ? 400 : 500;
    return res.status(status).json({ error: msg });
  }
});

/**
 * POST /api/rfq/verifications/:requestId/deny
 * Body: { reason?, backupCandidates? } — admin or addressed vendor denies request and returns automatic backup vendors.
 */
vendorRfqRouter.post("/verifications/:requestId/deny", verifyFirebaseToken, async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const requestId = String(req.params.requestId);
    const existing = await VendorVerificationService.getRequest(requestId);
    if (!existing) {
      return res.status(404).json({ error: `Verification request '${requestId}' not found.` });
    }
    const isAdmin = isAdminUser(user);
    const isAddressedVendor = await isAdminOrVendorOwner(user, existing.vendorId);
    if (!isAdmin && !isAddressedVendor) {
      return res.status(403).json({
        error: "Forbidden: Only the addressed vendor or an admin can respond to this verification request.",
      });
    }
    // Only admins may supply pre-resolved backup candidates; vendors always get server-side backups.
    const backupCandidates: BackupVendorRecommendation[] | undefined =
      isAdmin && Array.isArray(req.body?.backupCandidates)
        ? req.body.backupCandidates
        : undefined;
    const request = await VendorVerificationService.denyRequest(
      requestId,
      user.uid,
      {
        reason: typeof req.body?.reason === "string" ? req.body.reason : undefined,
        backupCandidates,
      }
    );
    return res.status(200).json({
      success: true,
      request,
      backupRecommendations: request.backupRecommendations,
      swapTriggered: Boolean(request.swapTriggered),
    });
  } catch (err: any) {
    const msg = err?.message || "Could not deny vendor request.";
    const status = msg.includes("not found") ? 404 : msg.includes("Cannot deny") ? 400 : 500;
    return res.status(status).json({ error: msg });
  }
});

/**
 * POST /api/rfq/preferred-vendors
 * Body: { vendorId, vendorName?, workflowId?, eventId?, packageId?, category?, city? }
 * Lets a user add their preferred vendor and creates a 24h verification request.
 */
vendorRfqRouter.post("/preferred-vendors", verifyFirebaseToken, async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const { vendorId, vendorName, workflowId, eventId, packageId, category, city } = req.body as Record<string, any>;
    if (!vendorId || typeof vendorId !== "string" || !vendorId.trim()) {
      return res.status(400).json({ error: "vendorId is required." });
    }
    if (workflowId && !isAdminUser(user) && !(await isAdminOrWorkflowOwner(user, workflowId))) {
      return res.status(403).json({ error: "Forbidden: Not authorized for this workflow." });
    }
    const result = await VendorVerificationService.addPreferredVendor({
      userId: user.uid,
      vendorId: vendorId.trim(),
      vendorName: typeof vendorName === "string" ? vendorName : undefined,
      workflowId: typeof workflowId === "string" ? workflowId : undefined,
      eventId: typeof eventId === "string" ? eventId : undefined,
      packageId: typeof packageId === "string" ? packageId : undefined,
      category: typeof category === "string" ? category : undefined,
      city: typeof city === "string" ? city : undefined,
    });
    return res.status(201).json({
      success: true,
      preference: result.preference,
      verificationRequest: result.verificationRequest,
    });
  } catch (err: any) {
    const msg = err?.message || "Could not add preferred vendor.";
    return res.status(msg.includes("required") ? 400 : 500).json({ error: msg });
  }
});

/**
 * GET /api/rfq/preferred-vendors
 * Returns the authenticated user's preferred vendors.
 */
vendorRfqRouter.get("/preferred-vendors", verifyFirebaseToken, async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const preferences = await VendorVerificationService.listPreferredVendors(user.uid);
    return res.status(200).json({ success: true, preferences });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Could not load preferred vendors." });
  }
});

/**
 * POST /api/rfq/:workflowId/dispatch
 * Body: { bomLineItems, eventName, eventDate?, venueName?, guestCount?,
 *         deliveryDeadlineIso, specialRequirements?, linkedArtifactId? }
 * Splits BOM into category packages and dispatches them to Firestore.
 */
vendorRfqRouter.post("/:workflowId/dispatch", verifyFirebaseToken, async (req: Request, res: Response) => {
  try {
    const workflowId = String(req.params.workflowId);
    if (!(await isAdminOrWorkflowOwner((req as any).user, workflowId))) {
      return res.status(403).json({ error: "Forbidden: Not authorized to dispatch RFQs for this workflow." });
    }
    const {
      bomLineItems,
      eventName,
      eventDate,
      venueName,
      guestCount,
      deliveryDeadlineIso,
      specialRequirements,
      linkedArtifactId,
      candidateVendors,
    } = req.body as {
      bomLineItems: BomLineItem[];
      eventName: string;
      eventDate?: string;
      venueName?: string;
      guestCount?: number;
      deliveryDeadlineIso: string;
      specialRequirements?: string[];
      linkedArtifactId?: string;
      candidateVendors?: any[];
    };

    if (!Array.isArray(bomLineItems) || bomLineItems.length === 0) {
      return res.status(400).json({ error: "bomLineItems must be a non-empty array." });
    }
    if (!eventName || typeof eventName !== "string") {
      return res.status(400).json({ error: "eventName is required." });
    }
    if (!deliveryDeadlineIso) {
      return res.status(400).json({ error: "deliveryDeadlineIso is required." });
    }

    // Auto-resolve active candidate vendors from Firestore if none were provided
    let resolvedCandidates = candidateVendors;
    const isRealFirestore = (db as any)?.constructor?.name === "Firestore";
    const canQueryFirestore =
      hasFirestoreCredentials &&
      db &&
      typeof (db as any).collection === "function" &&
      !(process.env.NODE_ENV === "test" && !isEmulatorMode && isRealFirestore);

    if ((!Array.isArray(resolvedCandidates) || resolvedCandidates.length === 0) && canQueryFirestore) {
      try {
        const vendSnap = await db.collection("vendors").where("status", "==", "active").limit(10).get();
        resolvedCandidates = vendSnap.docs.map((d) => {
          const data = d.data() || {};
          const rawCategories = Array.isArray(data.equipmentCategories)
            ? data.equipmentCategories
            : Array.isArray(data.categoryIds)
            ? data.categoryIds
            : [];
          return {
            vendorId: d.id,
            name: data.businessName || data.name || d.id,
            equipmentCategories: rawCategories,
            city: data.city || data.locationId || "",
            rating: typeof data.rating === "number" ? data.rating : undefined,
            verified: data.verified,
            contactEmail: data.email || data.contactEmail,
            contactPhone: data.phone || data.contactPhone,
          };
        });
      } catch {
        resolvedCandidates = [];
      }
    }

    const result = await VendorRfqService.dispatchRfqBatch({
      workflowId,
      bomLineItems,
      eventName,
      eventDate,
      venueName,
      guestCount,
      deliveryDeadlineIso,
      specialRequirements,
      linkedArtifactId,
      candidateVendors: resolvedCandidates,
    });

    return res.status(201).json({
      success: true,
      rfqBatchId: result.rfqBatchId,
      totalPackages: result.totalPackages,
      totalEstimatedCostPaise: result.totalEstimatedCostPaise,
      totalEstimatedCostInr: result.totalEstimatedCostPaise / 100,
      packages: result.packages,
    });
  } catch (err: any) {
    console.error("[vendorRfqRouter] dispatch error:", err);
    return res.status(500).json({ error: err?.message || "Internal server error" });
  }
});

/**
 * GET /api/rfq/batch/:rfqBatchId
 * Returns the summary for a single RFQ batch.
 */
vendorRfqRouter.get("/batch/:rfqBatchId", verifyFirebaseToken, async (req: Request, res: Response) => {
  try {
    const rfqBatchId = String(req.params.rfqBatchId);
    const batch = await VendorRfqService.getRfqBatch(rfqBatchId);
    if (!batch) {
      return res.status(404).json({ error: `RFQ batch '${rfqBatchId}' not found.` });
    }
    if (!(await isAdminOrWorkflowOwner((req as any).user, batch.workflowId))) {
      return res.status(403).json({ error: "Forbidden: Not authorized to view this RFQ batch." });
    }
    return res.status(200).json({ success: true, batch });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Internal server error" });
  }
});

/**
 * GET /api/rfq/:workflowId/packages
 * Returns all RFQ packages for a workflow.
 */
vendorRfqRouter.get("/:workflowId/packages", verifyFirebaseToken, async (req: Request, res: Response) => {
  try {
    const workflowId = String(req.params.workflowId);
    if (!(await isAdminOrWorkflowOwner((req as any).user, workflowId))) {
      return res.status(403).json({ error: "Forbidden: Not authorized to view RFQ packages for this workflow." });
    }
    const packages = await VendorRfqService.getPackagesByWorkflow(workflowId);
    return res.status(200).json({ success: true, workflowId, packages });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Internal server error" });
  }
});

/**
 * GET /api/rfq/vendor/:vendorId/packages
 * Returns all RFQ packages dispatched to or assigned to a specific vendor.
 * Supports token authorization when available.
 */
vendorRfqRouter.get("/vendor/:vendorId/packages", verifyFirebaseToken, async (req: Request, res: Response) => {
  try {
    const requestedVendorId = String(req.params.vendorId);

    const user = (req as any).user;
    if (!(await isAdminOrVendorOwner(user, requestedVendorId))) {
      return res.status(403).json({
        error: `Forbidden: Not authorized to access RFQ inbox for '${requestedVendorId}'.`,
      });
    }

    const packages = await VendorRfqService.getPackagesForVendor(requestedVendorId);
    return res.status(200).json({ success: true, vendorId: requestedVendorId, packages });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Internal server error" });
  }
});

/**
 * GET /api/rfq/package/:packageId
 * Returns a single RFQ package.
 */
vendorRfqRouter.get("/package/:packageId", verifyFirebaseToken, async (req: Request, res: Response) => {
  try {
    const packageId = String(req.params.packageId);
    const pkg = await VendorRfqService.getRfqPackage(packageId);
    if (!pkg) {
      return res.status(404).json({ error: `RFQ package '${packageId}' not found.` });
    }
    if (!(await isAuthorizedForRfqPackage((req as any).user, pkg))) {
      return res.status(403).json({ error: "Forbidden: Not authorized to view this RFQ package." });
    }
    return res.status(200).json({ success: true, package: pkg });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Internal server error" });
  }
});

/**
 * POST /api/rfq/package/:packageId/acknowledge
 * Body: { vendorId }
 * Vendor acknowledges receipt of an RFQ package.
 */
vendorRfqRouter.post("/package/:packageId/acknowledge", verifyFirebaseToken, async (req: Request, res: Response) => {
  try {
    const packageId = String(req.params.packageId);
    const { vendorId } = req.body as { vendorId: string };

    if (!vendorId) {
      return res.status(400).json({ error: "vendorId is required." });
    }
    if (!(await isAdminOrVendorOwner((req as any).user, vendorId))) {
      return res.status(403).json({ error: `Forbidden: You do not own vendor '${vendorId}'.` });
    }

    const pkg = await VendorRfqService.acknowledgeRfq(packageId, vendorId);
    return res.status(200).json({ success: true, package: pkg });
  } catch (err: any) {
    const msg = err?.message || "Internal server error";
    if (msg.includes("not authorized")) {
      return res.status(403).json({ error: msg });
    }
    if (msg.includes("terminal")) {
      return res.status(400).json({ error: msg });
    }
    return res.status(500).json({ error: msg });
  }
});

/**
 * POST /api/rfq/package/:packageId/quote
 * Body: { vendorId, quotedAmountPaise, counterBidAmountPaise?, itemPrices?, notes?, quoteValidityDays?, deliveryCommitment? }
 * Vendor submits a quotation (or counter-bid) for the package.
 */
vendorRfqRouter.post("/package/:packageId/quote", verifyFirebaseToken, async (req: Request, res: Response) => {
  try {
    const packageId = String(req.params.packageId);
    const {
      vendorId,
      quotedAmountPaise,
      counterBidAmountPaise,
      itemPrices,
      notes,
      quoteValidityDays,
      deliveryCommitment,
    } = req.body as {
      vendorId: string;
      quotedAmountPaise: number;
      counterBidAmountPaise?: number;
      itemPrices?: RfqItemPrice[];
      notes?: string;
      quoteValidityDays?: number;
      deliveryCommitment?: string;
    };

    if (!vendorId || typeof quotedAmountPaise !== "number" || quotedAmountPaise <= 0) {
      return res.status(400).json({
        error: "vendorId and a positive quotedAmountPaise are required.",
      });
    }
    if (!(await isAdminOrVendorOwner((req as any).user, vendorId))) {
      return res.status(403).json({ error: `Forbidden: You do not own vendor '${vendorId}'.` });
    }

    const pkg = await VendorRfqService.submitVendorQuotation({
      rfqPackageId: packageId,
      vendorId,
      quotedAmountPaise,
      counterBidAmountPaise,
      itemPrices,
      notes,
      quoteValidityDays,
      deliveryCommitment,
    });

    return res.status(200).json({ success: true, package: pkg });
  } catch (err: any) {
    const msg = err?.message || "Internal server error";
    if (msg.includes("not authorized")) {
      return res.status(403).json({ error: msg });
    }
    if (
      msg.includes("Cannot modify") ||
      msg.includes("Cannot quote") ||
      msg.includes("greater than zero") ||
      msg.includes("Invalid price") ||
      msg.includes("must specify")
    ) {
      return res.status(400).json({ error: msg });
    }
    return res.status(500).json({ error: msg });
  }
});

/**
 * POST /api/rfq/package/:packageId/accept
 * Accepts the vendor quotation and creates a payment milestone escrow link.
 */
vendorRfqRouter.post("/package/:packageId/accept", verifyFirebaseToken, async (req: Request, res: Response) => {
  try {
    const packageId = String(req.params.packageId);
    const existingPkg = await VendorRfqService.getRfqPackage(packageId);
    if (existingPkg && !(await isAdminOrWorkflowOwner((req as any).user, existingPkg.workflowId))) {
      return res.status(403).json({ error: "Forbidden: Not authorized to accept this quotation." });
    }
    const result = await VendorRfqService.acceptQuotation(packageId);

    return res.status(200).json({
      success: result.success,
      paymentMilestoneId: result.paymentMilestoneId,
      package: result.rfqPackage,
    });
  } catch (err: any) {
    const msg = err?.message || "Internal server error";
    if (msg.includes("Cannot accept quotation")) {
      return res.status(400).json({ error: msg });
    }
    return res.status(500).json({ error: msg });
  }
});

/**
 * POST /api/rfq/package/:packageId/decline
 * Body: { declineReason? }
 * Declines the vendor quotation.
 */
vendorRfqRouter.post("/package/:packageId/decline", verifyFirebaseToken, async (req: Request, res: Response) => {
  try {
    const packageId = String(req.params.packageId);
    const existingPkg = await VendorRfqService.getRfqPackage(packageId);
    if (existingPkg && !(await isAdminOrWorkflowOwner((req as any).user, existingPkg.workflowId))) {
      return res.status(403).json({ error: "Forbidden: Not authorized to decline this quotation." });
    }
    const { declineReason } = req.body as { declineReason?: string };
    const pkg = await VendorRfqService.declineQuotation(packageId, declineReason);
    return res.status(200).json({ success: true, package: pkg });
  } catch (err: any) {
    const msg = err?.message || "Internal server error";
    if (msg.includes("Cannot decline")) {
      return res.status(400).json({ error: msg });
    }
    return res.status(500).json({ error: msg });
  }
});
