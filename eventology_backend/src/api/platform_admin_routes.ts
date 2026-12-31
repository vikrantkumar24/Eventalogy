/**
 * Admin endpoints for Platform V2 (partners, partner leads, work order send,
 * notification outbox). Mounted at /api/admin BEFORE the legacy admin router.
 *
 * Every route requires Firebase auth + admin role (engineering reviewers do NOT
 * get access to these platform admin endpoints).
 */

import { Router, Request, Response, NextFunction } from "express";
import { verifyFirebaseToken } from "../middleware/auth";
import { PartnerService } from "../services/partner_service";
import { WorkOrderService } from "../services/work_order_service";
import { OutboundMessageService } from "../services/outbound_message_service";
import { isAdminUser, sendPlatformError } from "../services/platform_v2_common";

export const platformAdminRouter = Router();

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!isAdminUser((req as any).user)) {
    res.status(403).json({ success: false, error: "Admin access required.", code: "ADMIN_REQUIRED" });
    return;
  }
  next();
}

const adminOnly = [verifyFirebaseToken, requireAdmin];

// ── Partners ─────────────────────────────────────────────────────────────────
platformAdminRouter.get("/partners", ...adminOnly, async (req: Request, res: Response) => {
  try {
    const status = typeof req.query.status === "string" && req.query.status.trim()
      ? req.query.status.trim()
      : undefined;
    const partners = await PartnerService.listPartnersForAdmin(status);
    res.status(200).json({ success: true, partners });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not list partners.");
  }
});

platformAdminRouter.get("/partners/:id", ...adminOnly, async (req: Request, res: Response) => {
  try {
    const result = await PartnerService.getPartnerDetailForAdmin(String(req.params.id));
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not load partner details.");
  }
});

platformAdminRouter.post("/partners/:id/approve", ...adminOnly, async (req: Request, res: Response) => {
  try {
    const result = await PartnerService.approvePartner(
      String((req as any).user?.uid || ""),
      String(req.params.id)
    );
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not approve partner.");
  }
});

platformAdminRouter.post("/partners/:id/reject", ...adminOnly, async (req: Request, res: Response) => {
  try {
    const result = await PartnerService.rejectPartner(
      String((req as any).user?.uid || ""),
      String(req.params.id),
      req.body?.reason
    );
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not reject partner.");
  }
});

// ── Partner leads ────────────────────────────────────────────────────────────
platformAdminRouter.get("/partner-leads", ...adminOnly, async (req: Request, res: Response) => {
  try {
    const status = typeof req.query.status === "string" && req.query.status.trim()
      ? req.query.status.trim()
      : undefined;
    const leads = await PartnerService.listLeadsForAdmin(status);
    res.status(200).json({ success: true, leads });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not list partner leads.");
  }
});

platformAdminRouter.patch("/partner-leads/:id", ...adminOnly, async (req: Request, res: Response) => {
  try {
    const result = await PartnerService.updateLeadForAdmin(
      String((req as any).user?.uid || ""),
      String(req.params.id),
      req.body || {}
    );
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not update partner lead.");
  }
});

// ── Work orders ──────────────────────────────────────────────────────────────
platformAdminRouter.post("/work-orders/:id/send", ...adminOnly, async (req: Request, res: Response) => {
  try {
    const result = await WorkOrderService.sendWorkOrder(
      (req as any).user,
      String(req.params.id),
      req.body || {}
    );
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not send work order.");
  }
});

// ── Notification outbox ──────────────────────────────────────────────────────
platformAdminRouter.get("/notifications/outbox", ...adminOnly, async (req: Request, res: Response) => {
  try {
    const outbox = await OutboundMessageService.listOutbox({
      status: typeof req.query.status === "string" ? req.query.status : undefined,
      workOrderId: typeof req.query.workOrderId === "string" ? req.query.workOrderId : undefined,
    });
    res.status(200).json({
      success: true,
      outbox,
      channels: OutboundMessageService.channelStatus(),
    });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not load notification outbox.");
  }
});
