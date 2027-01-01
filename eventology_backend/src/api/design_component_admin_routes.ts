/**
 * Admin CRUD for the 3D design component catalog (`design_components`).
 * Mounted at /api/admin/components BEFORE the legacy admin router so the
 * broad admin/reviewer gate does not apply. Requires Firebase auth + admin
 * role (`users/{uid}.role === "admin"` or custom claim role admin).
 *
 * Delete is always a soft deactivate (`active:false`) — components are never
 * hard-deleted so existing designs and BOMs keep resolving.
 */

import { Router, Request, Response, NextFunction } from "express";
import { verifyFirebaseToken } from "../middleware/auth";
import { isAdminUser, sendPlatformError } from "../services/platform_v2_common";
import {
  createComponent,
  deactivateComponent,
  getComponentForAdmin,
  listComponentsForAdmin,
  updateComponent,
} from "../services/design/design_component_catalog_service";

export const designComponentAdminRouter = Router();

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const user = (req as any).user;
  if (!user) {
    res.status(401).json({ success: false, error: "Authentication required.", code: "UNAUTHORIZED" });
    return;
  }
  if (!isAdminUser(user)) {
    res.status(403).json({ success: false, error: "Admin access required.", code: "ADMIN_REQUIRED" });
    return;
  }
  next();
}

designComponentAdminRouter.use(verifyFirebaseToken, requireAdmin);

function queryString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

// List all components (includes inactive by default; pass includeInactive=false to hide).
designComponentAdminRouter.get("/", async (req: Request, res: Response) => {
  try {
    const includeInactive = String(req.query.includeInactive ?? "true").toLowerCase() !== "false";
    const result = await listComponentsForAdmin({
      category: queryString(req.query.category),
      q: queryString(req.query.q),
      limit: queryString(req.query.limit),
      includeInactive,
    });
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not list design components.");
  }
});

designComponentAdminRouter.get("/:componentId", async (req: Request, res: Response) => {
  try {
    const component = await getComponentForAdmin(String(req.params.componentId || ""));
    if (!component) {
      res.status(404).json({ success: false, error: "Component not found.", code: "COMPONENT_NOT_FOUND" });
      return;
    }
    res.status(200).json({ success: true, component });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not load design component.");
  }
});

designComponentAdminRouter.post("/", async (req: Request, res: Response) => {
  try {
    const component = await createComponent(req.body ?? {});
    res.status(201).json({ success: true, component });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not create design component.");
  }
});

async function handleUpdate(req: Request, res: Response): Promise<void> {
  try {
    const component = await updateComponent(String(req.params.componentId || ""), req.body ?? {});
    res.status(200).json({ success: true, component });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not update design component.");
  }
}

designComponentAdminRouter.put("/:componentId", handleUpdate);
designComponentAdminRouter.patch("/:componentId", handleUpdate);

// Soft deactivate (never hard delete).
designComponentAdminRouter.delete("/:componentId", async (req: Request, res: Response) => {
  try {
    const reason =
      (typeof req.body?.reason === "string" && req.body.reason) ||
      (typeof req.body?.deactivationReason === "string" && req.body.deactivationReason) ||
      queryString(req.query.reason);
    const component = await deactivateComponent(String(req.params.componentId || ""), reason);
    res.status(200).json({ success: true, component, deactivated: true });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not deactivate design component.");
  }
});
