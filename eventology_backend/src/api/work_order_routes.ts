/**
 * Dynamic work order API. Mounted at /api/work-orders.
 * Every route — including the shared link resolver — requires Firebase login.
 */

import { Router, Request, Response } from "express";
import { verifyFirebaseToken } from "../middleware/auth";
import { WorkOrderService } from "../services/work_order_service";
import { createWorkOrderPaymentOrder } from "../services/work_order_payment_service";
import { isAdminUser, sendPlatformError } from "../services/platform_v2_common";

export const workOrderRouter = Router();

workOrderRouter.use(verifyFirebaseToken);

function userOf(req: Request): any {
  return (req as any).user || {};
}

async function attachChanges(user: any, workOrder: any): Promise<any> {
  const workOrderId = String(workOrder?.workOrderId || workOrder?.id || "");
  if (!workOrderId) return workOrder;
  try {
    const changes = await WorkOrderService.listChanges(user, workOrderId);
    return { ...workOrder, changes, changeRequests: changes };
  } catch {
    return { ...workOrder, changes: [], changeRequests: [] };
  }
}

async function attachChangesToList(user: any, workOrders: any[]): Promise<any[]> {
  return Promise.all(workOrders.map((wo) => attachChanges(user, wo)));
}

// Static paths before /:id
workOrderRouter.get("/", async (req: Request, res: Response) => {
  try {
    const workOrders = await WorkOrderService.listWorkOrders(userOf(req), {
      status: typeof req.query.status === "string" ? req.query.status : undefined,
      type: typeof req.query.type === "string" ? req.query.type : undefined,
    });
    res.status(200).json({
      success: true,
      workOrders: await attachChangesToList(userOf(req), workOrders),
    });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not list work orders.");
  }
});

workOrderRouter.get("/mine", async (req: Request, res: Response) => {
  try {
    const ownerId = typeof req.query.ownerId === "string" ? req.query.ownerId : undefined;
    const workOrders = await WorkOrderService.listMine(userOf(req), ownerId);
    res.status(200).json({
      success: true,
      workOrders: await attachChangesToList(userOf(req), workOrders),
    });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not list your work orders.");
  }
});

workOrderRouter.post("/expire", async (req: Request, res: Response) => {
  try {
    if (!isAdminUser(userOf(req))) {
      res.status(403).json({ success: false, error: "Admin access required.", code: "ADMIN_REQUIRED" });
      return;
    }
    const result = await WorkOrderService.expireWorkOrders();
    res.status(200).json({ success: true, expired: result.expired, count: result.count });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not expire work orders.");
  }
});

workOrderRouter.post("/from-plan", async (req: Request, res: Response) => {
  try {
    const result = await WorkOrderService.generateFromPlan(userOf(req), req.body || {});
    res.status(201).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not generate work orders from plan.");
  }
});

// Login-gated shared link resolver (verifyFirebaseToken runs via router.use above).
workOrderRouter.get("/shared/:token", async (req: Request, res: Response) => {
  try {
    const result = await WorkOrderService.getSharedWorkOrder(String(req.params.token || ""));
    const workOrder = await attachChanges(userOf(req), result.workOrder);
    res.status(200).json({ success: true, ...result, workOrder });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not open shared work order.");
  }
});

workOrderRouter.get("/:id", async (req: Request, res: Response) => {
  try {
    const workOrder = await WorkOrderService.getWorkOrder(userOf(req), String(req.params.id));
    res.status(200).json({ success: true, workOrder: await attachChanges(userOf(req), workOrder) });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not load work order.");
  }
});

/**
 * Owner-only payment order for a work order. Requires status `accepted` or
 * `change_approved`; otherwise 409 WORK_ORDER_NOT_ACCEPTED.
 */
workOrderRouter.post("/:id/payment-order", async (req: Request, res: Response) => {
  try {
    const result = await createWorkOrderPaymentOrder(
      userOf(req),
      String(req.params.id),
      req.body || {}
    );
    res.status(200).json(result);
  } catch (err: any) {
    sendPlatformError(res, err, "Could not create work order payment order.");
  }
});

// ── Partner actions ──────────────────────────────────────────────────────────
workOrderRouter.post("/:id/quote", async (req: Request, res: Response) => {
  try {
    const result = await WorkOrderService.quoteWorkOrder(userOf(req), String(req.params.id), req.body || {});
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not save work order quote.");
  }
});

workOrderRouter.post("/:id/accept", async (req: Request, res: Response) => {
  try {
    const result = await WorkOrderService.acceptWorkOrder(userOf(req), String(req.params.id), req.body || {});
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not accept work order.");
  }
});

workOrderRouter.post("/:id/decline", async (req: Request, res: Response) => {
  try {
    const result = await WorkOrderService.declineWorkOrder(userOf(req), String(req.params.id), req.body || {});
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not decline work order.");
  }
});

// ── Owner share link ─────────────────────────────────────────────────────────
workOrderRouter.post("/:id/share", async (req: Request, res: Response) => {
  try {
    const expiresInHours =
      req.body?.expiresInHours !== undefined ? Number(req.body.expiresInHours) : undefined;
    const share = await WorkOrderService.createShareToken(userOf(req), String(req.params.id), {
      expiresInHours,
    });
    res.status(200).json({ success: true, ...share });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not create share link.");
  }
});

// ── Changes / add-ons ────────────────────────────────────────────────────────
workOrderRouter.get("/:id/changes", async (req: Request, res: Response) => {
  try {
    const changes = await WorkOrderService.listChanges(userOf(req), String(req.params.id));
    res.status(200).json({ success: true, changes });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not list work order changes.");
  }
});

workOrderRouter.post("/:id/changes", async (req: Request, res: Response) => {
  try {
    const result = await WorkOrderService.createChange(userOf(req), String(req.params.id), req.body || {});
    res.status(201).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not create change request.");
  }
});

workOrderRouter.post("/:id/changes/:changeId/revise", async (req: Request, res: Response) => {
  try {
    const result = await WorkOrderService.reviseChange(
      userOf(req),
      String(req.params.id),
      String(req.params.changeId),
      req.body || {}
    );
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not save change revision.");
  }
});

workOrderRouter.post("/:id/changes/:changeId/approve", async (req: Request, res: Response) => {
  try {
    const result = await WorkOrderService.approveChange(
      userOf(req),
      String(req.params.id),
      String(req.params.changeId)
    );
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not approve change.");
  }
});

workOrderRouter.post("/:id/changes/:changeId/reject", async (req: Request, res: Response) => {
  try {
    const result = await WorkOrderService.rejectChange(
      userOf(req),
      String(req.params.id),
      String(req.params.changeId),
      req.body || {}
    );
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not reject change.");
  }
});
