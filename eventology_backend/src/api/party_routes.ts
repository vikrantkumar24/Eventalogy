/**
 * Family party co-planning API. Mounted at /api/party. All routes require auth;
 * there is no public route. Non-members receive 403.
 */

import { Router, Request, Response } from "express";
import { verifyFirebaseToken } from "../middleware/auth";
import { PlanningPartyService } from "../services/planning_party_service";
import { PartyMessageService } from "../services/party_message_service";
import { sendPlatformError } from "../services/platform_v2_common";

export const partyRouter = Router();

partyRouter.use(verifyFirebaseToken);

function userOf(req: Request): any {
  return (req as any).user || {};
}

partyRouter.post("/", async (req: Request, res: Response) => {
  try {
    const result = await PlanningPartyService.createParty(userOf(req), req.body || {});
    res.status(201).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not create planning party.");
  }
});

partyRouter.get("/mine", async (req: Request, res: Response) => {
  try {
    const parties = await PlanningPartyService.listMine(userOf(req));
    res.status(200).json({ success: true, parties });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not list your planning parties.");
  }
});

partyRouter.post("/join", async (req: Request, res: Response) => {
  try {
    const result = await PlanningPartyService.joinParty(userOf(req), req.body || {});
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not join planning party.");
  }
});

partyRouter.get("/:id", async (req: Request, res: Response) => {
  try {
    const result = await PlanningPartyService.getParty(userOf(req), String(req.params.id));
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not load planning party.");
  }
});

partyRouter.patch("/:id/members/:uid", async (req: Request, res: Response) => {
  try {
    const result = await PlanningPartyService.updateMember(
      userOf(req),
      String(req.params.id),
      String(req.params.uid),
      req.body || {}
    );
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not update party member.");
  }
});

partyRouter.post("/:id/lock", async (req: Request, res: Response) => {
  try {
    const result = await PlanningPartyService.lockParty(userOf(req), String(req.params.id));
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not lock planning party.");
  }
});

partyRouter.post("/:id/finalize", async (req: Request, res: Response) => {
  try {
    const result = await PlanningPartyService.finalizeParty(userOf(req), String(req.params.id));
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not finalize planning party.");
  }
});

partyRouter.post("/:id/complete", async (req: Request, res: Response) => {
  try {
    const result = await PlanningPartyService.completeParty(userOf(req), String(req.params.id));
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not complete planning party.");
  }
});

partyRouter.get("/:id/design", async (req: Request, res: Response) => {
  try {
    const result = await PlanningPartyService.getPartyDesign(userOf(req), String(req.params.id));
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not load party design.");
  }
});

partyRouter.post("/:id/design/revision", async (req: Request, res: Response) => {
  try {
    const result = await PlanningPartyService.revisePartyDesign(
      userOf(req),
      String(req.params.id),
      req.body || {}
    );
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not save party design revision.");
  }
});

// ── Shared party conversation + shared Stud AI context ───────────────────────

partyRouter.get("/:id/messages", async (req: Request, res: Response) => {
  try {
    const messages = await PartyMessageService.listMessages(userOf(req), String(req.params.id));
    res.status(200).json({ success: true, messages });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not load party messages.");
  }
});

partyRouter.post("/:id/messages", async (req: Request, res: Response) => {
  try {
    const result = await PartyMessageService.postMessage(
      userOf(req),
      String(req.params.id),
      req.body || {}
    );
    res.status(201).json({ success: true, message: result.message });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not send party message.");
  }
});

partyRouter.post("/:id/ai", async (req: Request, res: Response) => {
  try {
    const result = await PartyMessageService.askAi(
      userOf(req),
      String(req.params.id),
      req.body || {}
    );
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not get party AI reply.");
  }
});
