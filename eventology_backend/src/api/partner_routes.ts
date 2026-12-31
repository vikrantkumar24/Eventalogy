/**
 * Partner onboarding, documents, DigiLocker and inventory API.
 * Mounted at /api/partner.
 */

import { Router, Request, Response, NextFunction } from "express";
import multer from "multer";
import { verifyFirebaseToken } from "../middleware/auth";
import { PartnerService, MAX_PARTNER_DOCUMENT_BYTES } from "../services/partner_service";
import { PartnerDigiLockerService } from "../services/partner_digilocker_service";
import {
  PartnerInventoryService,
  generateInventoryTemplate,
} from "../services/partner_inventory_service";
import { PlatformApiError, platformError, sendPlatformError } from "../services/platform_v2_common";

export const partnerRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PARTNER_DOCUMENT_BYTES },
});

function singleFileUpload(req: Request, res: Response, next: NextFunction): void {
  upload.single("file")(req, res, (err: any) => {
    if (!err) return next();
    if (err.code === "LIMIT_FILE_SIZE" || err.code === "LIMIT_FILE_SIZE_EXCEEDED") {
      return sendPlatformError(
        res,
        platformError("Uploaded file exceeds the 15 MB limit.", 413, "DOCUMENT_TOO_LARGE"),
        "Uploaded file is too large."
      );
    }
    return sendPlatformError(
      res,
      platformError(`Invalid multipart upload: ${err.message || "upload error"}`, 400, "INVALID_UPLOAD"),
      "Invalid upload."
    );
  });
}

function decodeBase64Input(value: unknown): Buffer | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const raw = value.trim();
  const comma = raw.startsWith("data:") ? raw.indexOf(",") : -1;
  const b64 = comma >= 0 ? raw.slice(comma + 1) : raw;
  try {
    return Buffer.from(b64, "base64");
  } catch {
    return null;
  }
}

// ── DigiLocker OAuth callback (no Firebase auth header: redirect from provider) ──
partnerRouter.get("/digilocker/callback", async (req: Request, res: Response) => {
  try {
    const result = await PartnerDigiLockerService.handleCallback(req.query as Record<string, any>);
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    if (err instanceof PlatformApiError && err.code === "DIGILOCKER_NOT_CONFIGURED") {
      res.status(503).json({
        success: false,
        configured: false,
        error: err.message,
        code: err.code,
      });
      return;
    }
    sendPlatformError(res, err, "DigiLocker callback failed.");
  }
});

partnerRouter.use(verifyFirebaseToken);

// ── DigiLocker (auth) ────────────────────────────────────────────────────────
partnerRouter.get("/digilocker/status", async (req: Request, res: Response) => {
  try {
    const uid = String((req as any).user?.uid || "");
    const status = await PartnerDigiLockerService.getStatus(uid);
    res.status(200).json({ success: true, ...status });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not load DigiLocker status.");
  }
});

partnerRouter.get("/digilocker/start", async (req: Request, res: Response) => {
  try {
    const uid = String((req as any).user?.uid || "");
    const result = await PartnerDigiLockerService.start(uid);
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    if (err instanceof PlatformApiError && err.code === "DIGILOCKER_NOT_CONFIGURED") {
      res.status(503).json({
        success: false,
        configured: false,
        error: err.message,
        code: err.code,
      });
      return;
    }
    sendPlatformError(res, err, "Could not start DigiLocker linking.");
  }
});

// ── Onboarding ───────────────────────────────────────────────────────────────
partnerRouter.post("/register", async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const result = await PartnerService.registerPartner(user, req.body || {});
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not register partner.");
  }
});

partnerRouter.get("/me", async (req: Request, res: Response) => {
  try {
    const uid = String((req as any).user?.uid || "");
    const result = await PartnerService.getPartnerMe(uid);
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not load partner profile.");
  }
});

partnerRouter.post("/submit", async (req: Request, res: Response) => {
  try {
    const uid = String((req as any).user?.uid || "");
    const result = await PartnerService.submitPartner(uid);
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not submit partner profile.");
  }
});

// ── Documents ────────────────────────────────────────────────────────────────
partnerRouter.get("/documents", async (req: Request, res: Response) => {
  try {
    const uid = String((req as any).user?.uid || "");
    const documents = await PartnerService.listDocuments(uid);
    res.status(200).json({ success: true, documents });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not list documents.");
  }
});

partnerRouter.post("/documents", singleFileUpload, async (req: Request, res: Response) => {
  try {
    const uid = String((req as any).user?.uid || "");
    const body = req.body || {};
    const file = (req as any).file;
    const result = await PartnerService.addDocument(uid, {
      type: body.type,
      name: body.name || file?.originalname,
      mimeType: body.mimeType || file?.mimetype,
      size: body.size ?? file?.size,
      base64: body.base64 ?? body.fileBase64,
      url: body.url,
      buffer: file?.buffer,
      originalName: file?.originalname,
    });
    res.status(201).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not upload document.");
  }
});

partnerRouter.get("/documents/:id/download", async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const result = await PartnerService.getDocumentForDownload(user, String(req.params.id));
    if (result.url && !result.buffer) {
      res.status(200).json({ success: true, url: result.url, document: result.document });
      return;
    }
    const buffer = result.buffer || Buffer.alloc(0);
    res.setHeader("Content-Type", result.document.mimeType || "application/octet-stream");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${String(result.document.name || "document").replace(/["\r\n]/g, "_")}"`
    );
    res.setHeader("Content-Length", String(buffer.length));
    res.status(200).send(buffer);
  } catch (err: any) {
    sendPlatformError(res, err, "Could not download document.");
  }
});

// ── Inventory ────────────────────────────────────────────────────────────────
partnerRouter.get("/inventory/template", async (req: Request, res: Response) => {
  try {
    const formatRaw = String(req.query.format || "csv").toLowerCase();
    if (formatRaw !== "csv" && formatRaw !== "xlsx") {
      res.status(400).json({ success: false, error: "format must be csv or xlsx." });
      return;
    }
    const categoryId = typeof req.query.categoryId === "string" ? req.query.categoryId : undefined;
    const template = generateInventoryTemplate(formatRaw, categoryId);
    res.setHeader("Content-Type", template.contentType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${categoryId ? `${categoryId}_` : ""}${template.filename}"`
    );
    res.setHeader("Content-Length", String(template.buffer.length));
    res.status(200).send(template.buffer);
  } catch (err: any) {
    sendPlatformError(res, err, "Could not build inventory template.");
  }
});

partnerRouter.post("/inventory/import", singleFileUpload, async (req: Request, res: Response) => {
  try {
    const uid = String((req as any).user?.uid || "");
    const body = req.body || {};
    const file = (req as any).file;
    let buffer: Buffer | null = file?.buffer || null;
    if (!buffer) {
      buffer = decodeBase64Input(body.base64 ?? body.fileBase64 ?? body.content);
    }
    if (!buffer || buffer.length === 0) {
      res.status(400).json({
        success: false,
        error: "Provide an inventory CSV/XLSX file (multipart field 'file') or JSON base64 content.",
        code: "IMPORT_FILE_REQUIRED",
      });
      return;
    }
    const formatRaw = typeof body.format === "string" ? body.format.toLowerCase() : undefined;
    const format = formatRaw === "xlsx" || formatRaw === "csv" ? formatRaw : undefined;
    const commitRaw = body.commit;
    const commit = commitRaw === true || commitRaw === "true" || commitRaw === "1";
    const result = await PartnerInventoryService.importRows(uid, {
      buffer,
      filename: body.filename || file?.originalname,
      format,
      commit,
      categoryId: body.categoryId,
    });
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not import inventory.");
  }
});

partnerRouter.get("/inventory", async (req: Request, res: Response) => {
  try {
    const uid = String((req as any).user?.uid || "");
    const categoryId =
      typeof req.query.categoryId === "string" && req.query.categoryId.trim()
        ? req.query.categoryId.trim()
        : undefined;
    const items = await PartnerInventoryService.list(uid, { categoryId });
    res.status(200).json({ success: true, items });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not list inventory.");
  }
});

partnerRouter.post("/inventory", async (req: Request, res: Response) => {
  try {
    const uid = String((req as any).user?.uid || "");
    const result = await PartnerInventoryService.create(uid, req.body || {});
    res.status(201).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not add inventory item.");
  }
});

partnerRouter.put("/inventory/:itemId", async (req: Request, res: Response) => {
  try {
    const uid = String((req as any).user?.uid || "");
    const result = await PartnerInventoryService.update(uid, String(req.params.itemId), req.body || {});
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not update inventory item.");
  }
});

partnerRouter.delete("/inventory/:itemId", async (req: Request, res: Response) => {
  try {
    const uid = String((req as any).user?.uid || "");
    const result = await PartnerInventoryService.remove(uid, String(req.params.itemId));
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    sendPlatformError(res, err, "Could not delete inventory item.");
  }
});
