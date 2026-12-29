/**
 * Venue reference photos for saved space plans.
 *
 * Photos are optional user references only. They never change entered
 * dimensions, geometry, validation or BOM. Files are compressed server-side
 * and stored in owner-scoped Firestore documents so no public bucket is needed.
 */

import { randomBytes } from "crypto";
import sharp from "sharp";
import { db } from "../../config/firebase";
import { DesignInputError, VenuePhotoRef } from "./design_types";

const DESIGNS = "event_designs";
const PHOTOS = "event_design_photos";

export const MAX_VENUE_PHOTOS = 8;
export const MAX_VENUE_PHOTO_INPUT_BYTES = 5 * 1024 * 1024;
const MAX_STORED_BASE64_CHARS = 800_000;
const MAX_PIXELS = 30_000_000;

export interface ProcessedVenuePhoto {
  buffer: Buffer;
  mimeType: "image/jpeg";
  sizeBytes: number;
  width: number;
  height: number;
}

export interface VenuePhotoListResult {
  venuePhotos: VenuePhotoRef[];
}

function assertPhotoId(photoId: string): string {
  const clean = String(photoId || "").trim();
  if (!/^[a-f0-9]{16,40}$/.test(clean)) {
    throw new DesignInputError("Venue photo was not found.", "VENUE_PHOTO_NOT_FOUND", 404);
  }
  return clean;
}

export function sanitizeVenuePhotoName(raw: unknown): string {
  const base = String(raw || "")
    .replace(/\\/g, "/")
    .split("/")
    .pop()!
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, 120);
  return base || "Venue photo";
}

function assertImageMagic(buffer: Buffer): void {
  const jpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const png =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;
  const webp =
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP";
  if (!jpeg && !png && !webp) {
    throw new DesignInputError(
      "Only JPEG, PNG or WebP photos are allowed.",
      "VENUE_PHOTO_TYPE_INVALID",
      400
    );
  }
}

export async function processVenuePhoto(buffer: Buffer): Promise<ProcessedVenuePhoto> {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new DesignInputError("Upload an image file.", "VENUE_PHOTO_EMPTY", 400);
  }
  if (buffer.length > MAX_VENUE_PHOTO_INPUT_BYTES) {
    throw new DesignInputError(
      "Venue photos must be 5 MB or smaller.",
      "VENUE_PHOTO_TOO_LARGE",
      413
    );
  }
  assertImageMagic(buffer);

  const attempts: Array<{ width: number; quality: number }> = [
    { width: 1600, quality: 82 },
    { width: 1400, quality: 78 },
    { width: 1200, quality: 74 },
    { width: 1000, quality: 68 },
    { width: 800, quality: 62 },
  ];

  let lastError: unknown = null;
  for (const attempt of attempts) {
    try {
      const result = await sharp(buffer, { failOn: "error", limitInputPixels: MAX_PIXELS })
        .rotate()
        .flatten({ background: "#ffffff" })
        .resize({
          width: attempt.width,
          height: attempt.width,
          fit: "inside",
          withoutEnlargement: true,
        })
        .jpeg({ quality: attempt.quality, mozjpeg: true })
        .toBuffer({ resolveWithObject: true });

      const base64Chars = Math.ceil((result.data.length * 4) / 3);
      if (base64Chars > MAX_STORED_BASE64_CHARS) continue;
      return {
        buffer: result.data,
        mimeType: "image/jpeg",
        sizeBytes: result.data.length,
        width: result.info.width,
        height: result.info.height,
      };
    } catch (err) {
      lastError = err;
      break;
    }
  }
  if (lastError) {
    throw new DesignInputError(
      "Could not read this image. Upload a clear JPEG, PNG or WebP venue photo.",
      "VENUE_PHOTO_INVALID",
      400
    );
  }
  throw new DesignInputError(
    "This photo is too detailed to compress safely. Try a smaller or simpler image.",
    "VENUE_PHOTO_TOO_LARGE",
    413
  );
}

function assertCanAccessDesign(data: any, user: { uid?: string; role?: string }): void {
  if (!data) {
    throw new DesignInputError("Plan was not found.", "DESIGN_NOT_FOUND", 404);
  }
  if (data.ownerId !== user?.uid && user?.role !== "admin") {
    throw new DesignInputError("You do not have access to this plan.", "DESIGN_FORBIDDEN", 403);
  }
}

function readVenuePhotos(data: any): VenuePhotoRef[] {
  const raw = data?.room?.venuePhotos;
  return Array.isArray(raw) ? (raw as VenuePhotoRef[]) : [];
}

function photoDocId(designId: string, photoId: string): string {
  return `${designId}_${photoId}`;
}

export class DesignVenuePhotoService {
  static async addVenuePhoto(
    designId: string,
    user: { uid?: string; role?: string },
    rawBuffer: Buffer,
    fileName?: unknown
  ): Promise<VenuePhotoListResult & { photo: VenuePhotoRef }> {
    const processed = await processVenuePhoto(rawBuffer);
    const designRef = db.collection(DESIGNS).doc(designId);
    const photoId = randomBytes(16).toString("hex");
    const now = new Date().toISOString();
    const photo: VenuePhotoRef = {
      id: photoId,
      name: sanitizeVenuePhotoName(fileName),
      mimeType: processed.mimeType,
      sizeBytes: processed.sizeBytes,
      width: processed.width,
      height: processed.height,
      uploadedAt: now,
    };
    const photoRef = db.collection(PHOTOS).doc(photoDocId(designId, photoId));

    const venuePhotos = await db.runTransaction(async (tx) => {
      const snap = await tx.get(designRef);
      if (!snap.exists) {
        throw new DesignInputError("Plan was not found.", "DESIGN_NOT_FOUND", 404);
      }
      const data = snap.data() as any;
      assertCanAccessDesign(data, user);
      const current = readVenuePhotos(data);
      if (current.length >= MAX_VENUE_PHOTOS) {
        throw new DesignInputError(
          `A plan can hold up to ${MAX_VENUE_PHOTOS} venue photos. Remove one before adding another.`,
          "VENUE_PHOTO_LIMIT",
          400
        );
      }
      const base64 = processed.buffer.toString("base64");
      tx.set(photoRef, {
        photoId,
        designId,
        ownerId: data.ownerId ?? null,
        mimeType: processed.mimeType,
        sizeBytes: processed.sizeBytes,
        width: processed.width,
        height: processed.height,
        base64,
        createdAt: now,
      });
      const next = [...current, photo];
      tx.update(designRef, { "room.venuePhotos": next, updatedAt: now });
      return next;
    });

    return { photo, venuePhotos };
  }

  static async removeVenuePhoto(
    designId: string,
    user: { uid?: string; role?: string },
    rawPhotoId: string
  ): Promise<VenuePhotoListResult> {
    const photoId = assertPhotoId(rawPhotoId);
    const designRef = db.collection(DESIGNS).doc(designId);
    const photoRef = db.collection(PHOTOS).doc(photoDocId(designId, photoId));
    const now = new Date().toISOString();

    const venuePhotos = await db.runTransaction(async (tx) => {
      const snap = await tx.get(designRef);
      if (!snap.exists) {
        throw new DesignInputError("Plan was not found.", "DESIGN_NOT_FOUND", 404);
      }
      const data = snap.data() as any;
      assertCanAccessDesign(data, user);
      const current = readVenuePhotos(data);
      const next = current.filter((p) => p.id !== photoId);
      if (next.length === current.length) {
        throw new DesignInputError("Venue photo was not found.", "VENUE_PHOTO_NOT_FOUND", 404);
      }
      tx.delete(photoRef);
      tx.update(designRef, { "room.venuePhotos": next, updatedAt: now });
      return next;
    });

    return { venuePhotos };
  }

  static async getVenuePhoto(
    designId: string,
    user: { uid?: string; role?: string },
    rawPhotoId: string
  ): Promise<{ buffer: Buffer; mimeType: string; fileName: string }> {
    const photoId = assertPhotoId(rawPhotoId);
    const designSnap = await db.collection(DESIGNS).doc(designId).get();
    if (!designSnap.exists) {
      throw new DesignInputError("Plan was not found.", "DESIGN_NOT_FOUND", 404);
    }
    const designData = designSnap.data() as any;
    assertCanAccessDesign(designData, user);
    const ref = readVenuePhotos(designData).find((p) => p.id === photoId);
    if (!ref) {
      throw new DesignInputError("Venue photo was not found.", "VENUE_PHOTO_NOT_FOUND", 404);
    }
    const photoSnap = await db.collection(PHOTOS).doc(photoDocId(designId, photoId)).get();
    if (!photoSnap.exists) {
      throw new DesignInputError("Venue photo was not found.", "VENUE_PHOTO_NOT_FOUND", 404);
    }
    const photoData = photoSnap.data() as any;
    if (photoData?.designId !== designId || typeof photoData?.base64 !== "string") {
      throw new DesignInputError("Venue photo was not found.", "VENUE_PHOTO_NOT_FOUND", 404);
    }
    return {
      buffer: Buffer.from(photoData.base64, "base64"),
      mimeType: typeof photoData.mimeType === "string" ? photoData.mimeType : "image/jpeg",
      fileName: ref.name || "venue-photo.jpg",
    };
  }

  /** Reads up to `limit` venue/reference photos (compressed) for a vision brief. Owner/admin only. */
  static async getVenuePhotosForAi(
    designId: string,
    user: { uid?: string; role?: string },
    limit = 4
  ): Promise<Array<{ buffer: Buffer; mimeType: string; name: string }>> {
    const designSnap = await db.collection(DESIGNS).doc(designId).get();
    if (!designSnap.exists) {
      throw new DesignInputError("Plan was not found.", "DESIGN_NOT_FOUND", 404);
    }
    const designData = designSnap.data() as any;
    assertCanAccessDesign(designData, user);
    const refs = readVenuePhotos(designData).slice(0, Math.max(0, Math.min(8, limit)));
    const out: Array<{ buffer: Buffer; mimeType: string; name: string }> = [];
    for (const ref of refs) {
      const photoSnap = await db.collection(PHOTOS).doc(photoDocId(designId, ref.id)).get();
      if (!photoSnap.exists) continue;
      const photoData = photoSnap.data() as any;
      if (photoData?.designId !== designId || typeof photoData?.base64 !== "string") continue;
      out.push({
        buffer: Buffer.from(photoData.base64, "base64"),
        mimeType: typeof photoData.mimeType === "string" ? photoData.mimeType : "image/jpeg",
        name: ref.name || "venue-photo.jpg",
      });
    }
    return out;
  }

  static async deleteVenuePhotosForDesign(designId: string): Promise<void> {
    if (!designId) return;
    try {
      const snap = await db.collection(PHOTOS).where("designId", "==", designId).limit(50).get();
      if (snap.empty) return;
      const batch = db.batch();
      snap.docs.forEach((doc: any) => batch.delete(doc.ref));
      await batch.commit();
    } catch (err) {
      console.warn(
        "[DesignVenuePhotoService] Could not clean venue photo docs:",
        (err as Error)?.message || err
      );
    }
  }
}
