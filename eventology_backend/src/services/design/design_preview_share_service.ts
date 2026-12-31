/**
 * Public read-only preview share links for saved 3D/2D space plans.
 *
 * - Only the design owner (or an admin) can enable, disable or rotate the link.
 * - The token is 192 random bits (24 bytes, base64url) and is stored inside the
 *   design document under `previewShare` so old plans need no migration.
 * - Public lookup resolves ONLY by token. The slug in the URL is cosmetic.
 * - Public responses are explicitly whitelisted and exclude BOM/pricing,
 *   owner/user data, internal validation, assumptions/warnings, photos, chat,
 *   and any share tokens.
 */

import crypto from "crypto";
import { db } from "../../config/firebase";
import { DesignInputError } from "./design_types";
import {
  DesignPreviewShareRecord,
  DesignService,
  StoredDesign,
} from "./design_service";

const DESIGNS = "event_designs";
const PREVIEW_TOKEN_BYTES = 24; // 192 bits >= 128 bits
const PREVIEW_TOKEN_PATTERN = /^[A-Za-z0-9_-]{22,128}$/;
const SLUG_MAX = 64;

export interface PreviewShareMutationResult {
  enabled: boolean;
  token: string | null;
  slug: string;
  path: string | null;
}

export interface PublicPreviewPlan {
  title: string;
  eventType: string;
  eventTypeLabel: string;
  layoutMode: string;
  style?: { paletteId: string; mood?: string };
  guestCount: number;
  seatedCapacity: number;
  room: {
    shape: string;
    widthM: number;
    lengthM: number;
    ceilingHeightM: number | null;
    openSky: boolean;
    areaM2: number;
    spaces?: Array<{
      id: string;
      label: string;
      kind: "indoor" | "outdoor";
      points: Array<{ x: number; y: number }>;
      ceilingHeightM?: number | null;
    }>;
  };
  objects: Array<{
    id: string;
    type: string;
    label: string;
    layer: string;
    shape: string;
    x: number;
    y: number;
    width: number;
    depth: number;
    heightM?: number;
    rotation?: number;
  }>;
  exits: Array<Record<string, any>>;
  aisles: Array<Record<string, any>>;
  version: number;
  revision: number;
  updatedAt: string;
}

export function buildPreviewSlug(rawTitle: unknown): string {
  const raw = typeof rawTitle === "string" ? rawTitle : "";
  const slug = raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX)
    .replace(/-+$/g, "");
  return slug || "event-plan";
}

function sanitizeRequestedSlug(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const slug = raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX)
    .replace(/-+$/g, "");
  return slug || null;
}

export function buildPreviewPath(token: string, slug: string): string {
  return `/api/public/preview/${token}/${slug}`;
}

function generatePreviewToken(): string {
  return crypto.randomBytes(PREVIEW_TOKEN_BYTES).toString("base64url");
}

function tokensMatch(a: unknown, b: string): boolean {
  if (typeof a !== "string") return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  try {
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

function previewNotFound(): DesignInputError {
  // Same generic message/code for unknown, malformed and revoked tokens.
  return new DesignInputError(
    "Preview link is invalid or has expired.",
    "DESIGN_PREVIEW_NOT_FOUND",
    404
  );
}

function pickDefined(obj: Record<string, any>): Record<string, any> {
  for (const key of Object.keys(obj)) {
    if (obj[key] === undefined) delete obj[key];
  }
  return obj;
}

/**
 * Whitelist-copy a stored design into the public preview shape.
 * Never returns raw Firestore documents or internal pricing/owner fields.
 */
export function sanitizeDesignForPreview(design: StoredDesign | Record<string, any>): PublicPreviewPlan {
  const d = (design || {}) as Record<string, any>;
  const roomRaw = d.room && typeof d.room === "object" ? d.room : {};
  const room: PublicPreviewPlan["room"] = {
    shape: typeof roomRaw.shape === "string" ? roomRaw.shape : "rect",
    widthM: Number(roomRaw.widthM) || 0,
    lengthM: Number(roomRaw.lengthM) || 0,
    ceilingHeightM:
      roomRaw.ceilingHeightM === undefined || roomRaw.ceilingHeightM === null
        ? null
        : Number(roomRaw.ceilingHeightM),
    openSky: roomRaw.openSky === true,
    areaM2: Number(roomRaw.areaM2) || 0,
  };
  if (Array.isArray(roomRaw.spaces)) {
    room.spaces = roomRaw.spaces.map((space: any) =>
      pickDefined({
        id: String(space?.id ?? ""),
        label: String(space?.label ?? ""),
        kind: space?.kind === "outdoor" ? "outdoor" : "indoor",
        points: Array.isArray(space?.points)
          ? space.points.map((p: any) => ({
              x: Number(p?.x) || 0,
              y: Number(p?.y) || 0,
            }))
          : [],
        ceilingHeightM:
          space?.ceilingHeightM === undefined || space?.ceilingHeightM === null
            ? undefined
            : Number(space.ceilingHeightM),
      })
    ) as PublicPreviewPlan["room"]["spaces"];
  }

  const objects: PublicPreviewPlan["objects"] = Array.isArray(d.objects)
    ? d.objects.map((o: any) =>
        pickDefined({
          id: String(o?.id ?? ""),
          type: String(o?.type ?? ""),
          label: String(o?.label ?? ""),
          layer: String(o?.layer ?? ""),
          shape: o?.shape === "circle" ? "circle" : "rect",
          x: Number(o?.x) || 0,
          y: Number(o?.y) || 0,
          width: Number(o?.width) || 0,
          depth: Number(o?.depth) || 0,
          heightM:
            o?.heightM === undefined || o?.heightM === null || !Number.isFinite(Number(o.heightM))
              ? undefined
              : Number(o.heightM),
          rotation:
            o?.rotation === undefined || o?.rotation === null || !Number.isFinite(Number(o.rotation))
              ? undefined
              : Number(o.rotation),
        })
      ) as PublicPreviewPlan["objects"]
    : [];

  const exits = Array.isArray(d.exits)
    ? d.exits.map((ex: any) => {
        const out: Record<string, any> = pickDefined({
          id: typeof ex?.id === "string" ? ex.id : undefined,
          label: typeof ex?.label === "string" ? ex.label : undefined,
          wall: typeof ex?.wall === "string" ? ex.wall : undefined,
          positionM: Number.isFinite(Number(ex?.positionM)) ? Number(ex.positionM) : undefined,
          widthM: Number.isFinite(Number(ex?.widthM)) ? Number(ex.widthM) : undefined,
        });
        const zone = ex?.clearanceZone;
        if (zone && typeof zone === "object") {
          out.clearanceZone = {
            x: Number(zone.x) || 0,
            y: Number(zone.y) || 0,
            width: Number(zone.width) || 0,
            depth: Number(zone.depth) || 0,
          };
        }
        return out;
      })
    : [];

  const aisles = Array.isArray(d.aisles)
    ? d.aisles.map((a: any) =>
        pickDefined({
          id: typeof a?.id === "string" ? a.id : undefined,
          label: typeof a?.label === "string" ? a.label : undefined,
          type: typeof a?.type === "string" ? a.type : undefined,
          x: Number.isFinite(Number(a?.x)) ? Number(a.x) : undefined,
          y: Number.isFinite(Number(a?.y)) ? Number(a.y) : undefined,
          width: Number.isFinite(Number(a?.width)) ? Number(a.width) : undefined,
          depth: Number.isFinite(Number(a?.depth)) ? Number(a.depth) : undefined,
          widthM: Number.isFinite(Number(a?.widthM)) ? Number(a.widthM) : undefined,
        })
      )
    : [];

  let style: PublicPreviewPlan["style"];
  if (d.style && typeof d.style === "object" && typeof d.style.paletteId === "string") {
    style = { paletteId: d.style.paletteId };
    if (typeof d.style.mood === "string") style.mood = d.style.mood;
  }

  const title =
    (typeof d.eventTitle === "string" && d.eventTitle.trim()) ||
    (typeof d.eventTypeLabel === "string" && d.eventTypeLabel.trim()) ||
    "Event plan";

  return {
    title,
    eventType: String(d.eventType ?? ""),
    eventTypeLabel: String(d.eventTypeLabel ?? ""),
    layoutMode: String(d.layoutMode ?? ""),
    ...(style ? { style } : {}),
    guestCount: Number(d.guestCount) || 0,
    seatedCapacity: Number(d.seatedCapacity) || 0,
    room,
    objects,
    exits,
    aisles,
    version: Number(d.version) || 0,
    revision: Number(d.revision) || 0,
    updatedAt: String(d.updatedAt ?? ""),
  };
}

export class DesignPreviewShareService {
  private static async requireAccess(
    designId: string,
    user: { uid: string; role?: string }
  ): Promise<StoredDesign> {
    if (!user?.uid) {
      throw new DesignInputError("Sign in to manage preview links.", "AUTH_REQUIRED", 401);
    }
    const design = await DesignService.getDesign(designId);
    if (!design) {
      throw new DesignInputError("Design was not found.", "DESIGN_NOT_FOUND", 404);
    }
    if (design.ownerId !== user.uid && user.role !== "admin") {
      throw new DesignInputError(
        "You do not have access to this design.",
        "DESIGN_FORBIDDEN",
        403
      );
    }
    return design;
  }

  static async setPreviewShare(
    designId: string,
    user: { uid: string; role?: string },
    rawBody: { enabled?: unknown; slug?: unknown }
  ): Promise<PreviewShareMutationResult> {
    const design = await this.requireAccess(designId, user);
    if (typeof rawBody?.enabled !== "boolean") {
      throw new DesignInputError("enabled must be true or false.", "DESIGN_PREVIEW_INVALID", 400);
    }
    const existing = design.previewShare;
    const now = new Date().toISOString();
    const requestedSlug = sanitizeRequestedSlug(rawBody?.slug);
    const fallbackSlug =
      existing?.slug && existing.slug.trim()
        ? sanitizeRequestedSlug(existing.slug) || buildPreviewSlug(design.eventTitle)
        : buildPreviewSlug(design.eventTitle);
    const slug = requestedSlug || fallbackSlug;

    if (!rawBody.enabled) {
      const disabledRecord: DesignPreviewShareRecord = {
        enabled: false,
        slug,
        updatedAt: now,
      };
      await db.collection(DESIGNS).doc(design.designId).update({ previewShare: disabledRecord });
      return { enabled: false, token: null, slug, path: null };
    }

    const token = generatePreviewToken();
    const record: DesignPreviewShareRecord = {
      enabled: true,
      token,
      slug,
      createdAt:
        existing?.enabled && existing.createdAt ? existing.createdAt : now,
      ...(existing?.token ? { rotatedAt: now } : {}),
      updatedAt: now,
    };
    await db.collection(DESIGNS).doc(design.designId).update({ previewShare: record });
    return {
      enabled: true,
      token,
      slug,
      path: buildPreviewPath(token, slug),
    };
  }

  static async getPublicPreview(token: string): Promise<{ plan: PublicPreviewPlan }> {
    const cleanToken = typeof token === "string" ? token.trim() : "";
    if (!PREVIEW_TOKEN_PATTERN.test(cleanToken)) {
      throw previewNotFound();
    }
    const snap = await db
      .collection(DESIGNS)
      .where("previewShare.token", "==", cleanToken)
      .limit(2)
      .get();
    let matched: StoredDesign | null = null;
    snap.forEach((doc: any) => {
      if (matched) return;
      const data = doc.data() || {};
      const share = data.previewShare;
      if (share && share.enabled === true && tokensMatch(share.token, cleanToken)) {
        matched = { ...data, designId: doc.id ?? data.designId } as StoredDesign;
      }
    });
    if (!matched) {
      throw previewNotFound();
    }
    return { plan: sanitizeDesignForPreview(matched) };
  }
}
