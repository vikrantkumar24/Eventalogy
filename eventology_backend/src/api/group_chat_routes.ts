import { Router, Request, Response } from "express";
import { verifyFirebaseToken } from "../middleware/auth";
import {
  EventGroupChatService,
  GroupChatError,
  type GroupChatActor,
} from "../services/event_group_chat_service";

export const groupChatRouter = Router();
groupChatRouter.use(verifyFirebaseToken);

function actorFromRequest(req: Request): GroupChatActor {
  const user = (req as any).user || {};
  return {
    uid: user.uid,
    role: user.role,
    displayName: user.name || user.displayName || user.email,
    vendorId: user.vendorId || null,
  };
}

function sendError(res: Response, err: any, fallback: string) {
  if (err instanceof GroupChatError || typeof err?.status === "number") {
    return res.status(err.status).json({ error: err.message, code: err.code });
  }
  return res.status(500).json({ error: err?.message || fallback });
}

/**
 * GET /api/group-chat/:eventId
 * Opens (or creates for the host/admin) the event group chat room.
 */
groupChatRouter.get("/:eventId", async (req: Request, res: Response) => {
  try {
    const room = await EventGroupChatService.getOrCreateRoom(
      String(req.params.eventId),
      actorFromRequest(req)
    );
    return res.status(200).json({ success: true, room });
  } catch (err: any) {
    return sendError(res, err, "Could not open event group chat.");
  }
});

/**
 * POST /api/group-chat/:eventId/participants
 * Body: { role: "vendor"|"coordinator"|"host", userId?, vendorId?, displayName? }
 * Host/admin adds a vendor or coordinator to the room.
 */
groupChatRouter.post("/:eventId/participants", async (req: Request, res: Response) => {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const room = await EventGroupChatService.addParticipant(
      String(req.params.eventId),
      actorFromRequest(req),
      {
        role: body.role,
        userId: body.userId,
        vendorId: body.vendorId,
        displayName: body.displayName,
      }
    );
    return res.status(200).json({ success: true, room });
  } catch (err: any) {
    return sendError(res, err, "Could not add group chat participant.");
  }
});

/**
 * GET /api/group-chat/:eventId/messages?limit=100
 * Lists chronological messages for participants/host/admin.
 */
groupChatRouter.get("/:eventId/messages", async (req: Request, res: Response) => {
  try {
    const limit = req.query.limit !== undefined ? Number(req.query.limit) : undefined;
    const messages = await EventGroupChatService.listMessages(
      String(req.params.eventId),
      actorFromRequest(req),
      Number.isFinite(limit) ? { limit: limit as number } : {}
    );
    return res.status(200).json({ success: true, messages });
  } catch (err: any) {
    return sendError(res, err, "Could not load group chat messages.");
  }
});

/**
 * POST /api/group-chat/:eventId/messages
 * Body: { text, metadata? } — host/vendor/coordinator posts a message.
 */
groupChatRouter.post("/:eventId/messages", async (req: Request, res: Response) => {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const message = await EventGroupChatService.postMessage(
      String(req.params.eventId),
      actorFromRequest(req),
      body.text,
      body.metadata && typeof body.metadata === "object" ? { metadata: body.metadata } : {}
    );
    return res.status(201).json({ success: true, message });
  } catch (err: any) {
    return sendError(res, err, "Could not send group chat message.");
  }
});

/**
 * POST /api/group-chat/:eventId/stud-messages
 * Body: { text, metadata? } — admin/coordinator appends a Stud agent message.
 */
groupChatRouter.post("/:eventId/stud-messages", async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (user?.role !== "admin" && user?.role !== "coordinator") {
      return res.status(403).json({ error: "Admin or coordinator authorization required." });
    }
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const message = await EventGroupChatService.postStudMessage(
      String(req.params.eventId),
      body.text,
      body.metadata && typeof body.metadata === "object" ? body.metadata : undefined
    );
    return res.status(201).json({ success: true, message });
  } catch (err: any) {
    return sendError(res, err, "Could not append Stud message.");
  }
});
