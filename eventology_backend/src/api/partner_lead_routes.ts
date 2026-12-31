/**
 * Client-submitted partner leads (suggest a vendor/venue for onboarding).
 * Mounted at /api/partner-leads. Unlimited for authenticated clients.
 */

import { Router, Request, Response } from "express";
import { verifyFirebaseToken } from "../middleware/auth";
import { PartnerService } from "../services/partner_service";
import { sendPlatformError } from "../services/platform_v2_common";

export const partnerLeadRouter = Router();

partnerLeadRouter.use(verifyFirebaseToken);

partnerLeadRouter.post("/", async (req: Request, res: Response) => {
  try {
    const result = await PartnerService.createLead((req as any).user, req.body || {});
    res.status(201).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not submit partner lead.");
  }
});

partnerLeadRouter.get("/mine", async (req: Request, res: Response) => {
  try {
    const uid = String((req as any).user?.uid || "");
    const leads = await PartnerService.listMyLeads(uid);
    res.status(200).json({ success: true, leads });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not load your partner leads.");
  }
});
