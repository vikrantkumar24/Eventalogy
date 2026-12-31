/**
 * Phase 5A: OpenRouter vision brief for saved plans + small planning helper chat.
 *
 * Photos are planning references only. Entered dimensions remain the source of
 * truth. AI suggestions are strictly validated and applied through the normal
 * revision rules. Daily per-user caps keep test credits minimal.
 */

import sharp from "sharp";
import { db } from "../../config/firebase";
import { getLLMProvider } from "../../llm/provider";
import { DesignService, StoredDesign, redactDesignPreviewShare } from "./design_service";
import { DesignVenuePhotoService } from "./design_venue_photo_service";
import {
  ASSISTANT_PIECES,
  buildSafeOperationList,
  extractResponseText,
  sanitizeRawOperation,
  type SanitizedOp,
} from "./design_chat_service";
import {
  DESIGN_PALETTES,
  DesignAiBrief,
  DesignInputError,
  DesignPaletteId,
  DesignPlan,
  DesignRevisionOperation,
} from "./design_types";

const AI_USAGE_COLLECTION = "event_design_ai_usage";
const MAX_BRIEF_IMAGES = 4;
const DEFAULT_DAILY_LIMIT = 10;
const PLACEMENTS = ["near_stage", "near_entrance", "left", "right", "center"] as const;

export type AiBriefPlacement = (typeof PLACEMENTS)[number];

export interface AiBriefSuggestion {
  type: string;
  label?: string;
  placement?: AiBriefPlacement;
  reason?: string;
}

export interface ParsedAiBrief {
  summary: string;
  venueNotes: string[];
  style?: { paletteId: DesignPaletteId; mood: "day" | "reception" | "night" };
  suggestedPieces: AiBriefSuggestion[];
}

export interface PlannerHelpContext {
  eventType?: string;
  title?: string;
  guestCount?: number;
  layoutMode?: string;
  widthM?: number;
  lengthM?: number;
  ceilingHeightM?: number;
  openSky?: boolean;
  step?: number;
}

const EVENT_TYPES = ["wedding", "corporate_conference", "birthday", "concert_festival", "campus_event"];
const LAYOUT_MODES = ["banquet", "cabaret", "cocktail", "theatre", "classroom", "standing", "exhibition"];

function dailyAiLimit(): number {
  const raw = Number(process.env.DESIGN_AI_DAILY_LIMIT);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : DEFAULT_DAILY_LIMIT;
}

const memoryUsage = new Map<string, { date: string; count: number }>();

/** Increments the per-user daily AI usage counter (Firestore, with in-memory fallback). */
export async function consumeAiQuota(userId: string): Promise<{ used: number; limit: number }> {
  const limit = dailyAiLimit();
  const date = new Date().toISOString().slice(0, 10);
  const docId = `${userId}_${date}`;
  try {
    const ref = db.collection(AI_USAGE_COLLECTION).doc(docId);
    const snap = await ref.get();
    const current = snap.exists ? Number((snap.data() as any)?.count || 0) : 0;
    const next = current + 1;
    if (next > limit) {
      throw new DesignInputError(
        `Daily AI test limit reached (${limit} calls/day). Try again tomorrow.`,
        "AI_DAILY_LIMIT",
        429
      );
    }
    await ref.set({ userId, date, count: next, updatedAt: new Date().toISOString() });
    return { used: next, limit };
  } catch (err) {
    if (err instanceof DesignInputError) throw err;
    // Fallback for test environments without Firestore transaction support.
    const entry = memoryUsage.get(docId);
    const current = entry?.date === date ? entry.count : 0;
    const next = current + 1;
    if (next > limit) {
      throw new DesignInputError(
        `Daily AI test limit reached (${limit} calls/day). Try again tomorrow.`,
        "AI_DAILY_LIMIT",
        429
      );
    }
    memoryUsage.set(docId, { date, count: next });
    return { used: next, limit };
  }
}

function cleanString(value: unknown, maxLen: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, maxLen) : "";
}

function parseJsonLoose(text: string): any | null {
  const cleaned = String(text || "")
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/i, "")
    .trim();
  const candidates = [cleaned];
  const first = cleaned.indexOf("{");
  const last = cleaned.lastIndexOf("}");
  if (first >= 0 && last > first) candidates.push(cleaned.slice(first, last + 1));
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    } catch {
      // try next candidate
    }
  }
  return null;
}

/** Validates and clamps a raw AI venue brief JSON string. */
export function parseAiBriefResponse(text: string): ParsedAiBrief | null {
  const parsed = parseJsonLoose(text);
  if (!parsed) return null;
  const summary = cleanString(parsed.summary, 700);
  if (!summary) return null;
  const venueNotes = Array.isArray(parsed.venueNotes)
    ? parsed.venueNotes
        .map((v: unknown) => cleanString(v, 220))
        .filter(Boolean)
        .slice(0, 4)
    : [];
  let style: ParsedAiBrief["style"];
  if (parsed.style && typeof parsed.style === "object") {
    const paletteId = String(parsed.style.paletteId || "").trim();
    const mood = String(parsed.style.mood || "reception").trim();
    if (
      (DESIGN_PALETTES as readonly string[]).includes(paletteId) &&
      ["day", "reception", "night"].includes(mood)
    ) {
      style = {
        paletteId: paletteId as DesignPaletteId,
        mood: mood as "day" | "reception" | "night",
      };
    }
  }
  const rawPieces = Array.isArray(parsed.suggestedPieces) ? parsed.suggestedPieces.slice(0, 6) : [];
  const suggestedPieces: AiBriefSuggestion[] = [];
  for (const raw of rawPieces) {
    let type = "";
    let label: string | undefined;
    let placement: AiBriefPlacement | undefined;
    let reason: string | undefined;
    if (typeof raw === "string") {
      type = raw;
    } else if (raw && typeof raw === "object") {
      type = cleanString((raw as any).type || (raw as any).label, 60);
      label = cleanString((raw as any).label, 100) || undefined;
      const p = cleanString((raw as any).placement, 30);
      if ((PLACEMENTS as readonly string[]).includes(p)) placement = p as AiBriefPlacement;
      reason = cleanString((raw as any).reason, 160) || undefined;
    }
    if (!type) continue;
    suggestedPieces.push({ type, label, placement, reason });
  }
  return { summary, venueNotes, style, suggestedPieces };
}

function placementPoint(plan: DesignPlan, placement?: AiBriefPlacement): { x: number; y: number } {
  const W = plan.room.widthM;
  const L = plan.room.lengthM;
  const stage = plan.objects.find((o) => o.type === "stage");
  switch (placement) {
    case "near_stage": {
      const y = stage ? stage.y + stage.depth / 2 + 2.5 : 3.5;
      return { x: W / 2, y: Math.min(Math.max(1.2, L - 1.2), Math.max(1.2, y)) };
    }
    case "near_entrance":
      return { x: W / 2, y: Math.max(1.2, L - 2.2) };
    case "left":
      return { x: Math.max(1.2, W * 0.18), y: L * 0.55 };
    case "right":
      return { x: Math.min(W - 1.2, W * 0.82), y: L * 0.55 };
    case "center":
    default:
      return { x: W / 2, y: L / 2 };
  }
}

function buildBriefOperations(
  plan: DesignPlan,
  parsed: ParsedAiBrief
): { operations: DesignRevisionOperation[]; skipped: string[]; notes: string[] } {
  const operations: DesignRevisionOperation[] = [];
  const skipped: string[] = [];
  const currentPalette = plan.style?.paletteId || "royal_gold";
  const currentMood = plan.style?.mood || "reception";
  if (
    parsed.style &&
    (parsed.style.paletteId !== currentPalette || parsed.style.mood !== currentMood)
  ) {
    operations.push({
      op: "set_style",
      style: { paletteId: parsed.style.paletteId, mood: parsed.style.mood },
    });
  }
  const sanitized: SanitizedOp[] = [];
  const seenTypes = new Set<string>();
  for (const suggestion of parsed.suggestedPieces.slice(0, 4)) {
    const point = placementPoint(plan, suggestion.placement);
    const entry = sanitizeRawOperation(
      {
        op: "add",
        object: {
          type: suggestion.type,
          ...(suggestion.label ? { label: suggestion.label } : {}),
          x: point.x,
          y: point.y,
          rotation: 0,
        },
      },
      plan
    );
    if ("error" in entry && entry.error) {
      skipped.push(entry.error);
      continue;
    }
    const resolvedType = entry.addPiece?.type || suggestion.type;
    if (seenTypes.has(resolvedType)) continue;
    seenTypes.add(resolvedType);
    sanitized.push(entry);
  }
  if (sanitized.length > 0) {
    const built = buildSafeOperationList(plan, sanitized);
    operations.push(...built.operations);
    skipped.push(...built.skipped);
  }
  return { operations, skipped, notes: [] };
}

function buildBriefSystemPrompt(): string {
  const pieceKeys = Object.entries(ASSISTANT_PIECES)
    .map(([key, piece]) => `${key} (${piece.label})`)
    .join(", ");
  return [
    "You are Eventalogy's venue planning assistant. You receive 1-4 venue/reference photos plus the user's confirmed plan details.",
    "Entered room dimensions, guest count, event type and layout stay the source of truth; photos are planning references only.",
    "Never invent exact measurements, prices, bookings, approvals or safety certification. Do not claim a photo proves something you cannot clearly see; use cautious wording like 'appears to'.",
    "Return strict JSON only (no markdown fences, no prose outside JSON) with keys:",
    '{"summary": string (2-3 short sentences: visible style/feel and one practical layout idea), "venueNotes": string[] (max 4 short factual observations, AI estimate), "style"?: {"paletteId": "royal_gold"|"pastel_blush"|"emerald_gold"|"midnight_modern"|"sunset_tropical"|"minimal_white", "mood": "day"|"reception"|"night"}, "suggestedPieces": [{"type": "<piece key>", "placement": "near_stage"|"near_entrance"|"left"|"right"|"center", "reason": "short"}]}',
    "suggestedPieces: max 4 pieces, only from the allowed piece keys, only if useful; avoid duplicating existing pieces unless more are clearly useful. Use [] if photos do not justify extra pieces.",
    "Allowed piece keys: " + pieceKeys,
    "Available style palettes: " + DESIGN_PALETTES.join(", ") + ".",
  ].join("\n");
}

function planSummaryForBrief(plan: DesignPlan) {
  const counts: Record<string, number> = {};
  for (const obj of plan.objects) counts[obj.type] = (counts[obj.type] || 0) + 1;
  return {
    title: plan.eventTitle,
    eventType: plan.eventType,
    layoutMode: plan.layoutMode,
    guestCount: plan.guestCount,
    room: {
      widthM: plan.room.widthM,
      lengthM: plan.room.lengthM,
      ceilingHeightM: plan.room.ceilingHeightM,
      openSky: plan.room.openSky,
      shape: plan.room.shape || "rect",
      notch: plan.room.notch,
    },
    currentStyle: plan.style || { paletteId: "royal_gold", mood: "reception" },
    existingObjectCounts: counts,
    validationNotes: plan.validation.issues.slice(0, 5).map((i) => `${i.severity}: ${i.message}`),
  };
}

async function prepareVisionImages(
  photos: Array<{ buffer: Buffer; mimeType: string }>
): Promise<string[]> {
  const out: string[] = [];
  for (const photo of photos.slice(0, MAX_BRIEF_IMAGES)) {
    try {
      const resized = await sharp(photo.buffer, { failOn: "error" })
        .rotate()
        .resize({ width: 512, height: 512, fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 70, mozjpeg: true })
        .toBuffer();
      out.push(`data:image/jpeg;base64,${resized.toString("base64")}`);
    } catch {
      // Skip unreadable photo; continue with the rest.
    }
  }
  return out;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let handle: ReturnType<typeof setTimeout> | null = null;
  const timeout = new Promise<T>((_, reject) => {
    handle = setTimeout(() => reject(new Error("AI request timed out")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (handle) clearTimeout(handle);
  }) as Promise<T>;
}

export interface AiBriefRouteResult {
  success: true;
  mode: "vision" | "unavailable";
  reason?: string;
  brief?: DesignAiBrief;
  design: StoredDesign;
  appliedOperations: number;
  skippedPieces?: string[];
}

export async function generateAiPlanBrief(
  designId: string,
  user: { uid: string; role?: string }
): Promise<AiBriefRouteResult> {
  const existing = await DesignService.getDesign(designId);
  if (!existing) {
    throw new DesignInputError("Plan was not found.", "DESIGN_NOT_FOUND", 404);
  }
  if (existing.ownerId !== user.uid && user.role !== "admin") {
    throw new DesignInputError("You do not have access to this plan.", "DESIGN_FORBIDDEN", 403);
  }
  const photos = await DesignVenuePhotoService.getVenuePhotosForAi(designId, user, MAX_BRIEF_IMAGES);
  if (photos.length === 0) {
    return {
      success: true,
      mode: "unavailable",
      reason: "Add at least one venue or reference photo to get an AI venue brief.",
      design: redactDesignPreviewShare(existing as any) as StoredDesign,
      appliedOperations: 0,
    };
  }
  const hasKey = Boolean(
    (process.env.OPENROUTER_API_KEY || "").trim() || (process.env.GEMINI_API_KEY || "").trim()
  );
  if (!hasKey) {
    return {
      success: true,
      mode: "unavailable",
      reason: "AI provider is not configured on the server.",
      design: redactDesignPreviewShare(existing as any) as StoredDesign,
      appliedOperations: 0,
    };
  }
  const images = await prepareVisionImages(photos);
  if (images.length === 0) {
    return {
      success: true,
      mode: "unavailable",
      reason: "Venue photos could not be read for the AI brief.",
      design: redactDesignPreviewShare(existing as any) as StoredDesign,
      appliedOperations: 0,
    };
  }
  await consumeAiQuota(user.uid);

  let parsed: ParsedAiBrief | null = null;
  try {
    const llm = getLLMProvider({ role: "chat", temperature: 0.2, maxTokens: 750 });
    const response: any = await withTimeout(
      llm.invoke([
        { role: "system", content: buildBriefSystemPrompt() },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: JSON.stringify({ plan: planSummaryForBrief(existing) }),
            },
            ...images.map((url) => ({ type: "image_url", image_url: { url } })),
          ],
        },
      ]),
      35000
    );
    parsed = parseAiBriefResponse(extractResponseText(response));
  } catch (err: any) {
    return {
      success: true,
      mode: "unavailable",
      reason: err?.message === "AI request timed out"
        ? "AI venue brief timed out."
        : "AI venue brief is temporarily unavailable.",
      design: redactDesignPreviewShare(existing as any) as StoredDesign,
      appliedOperations: 0,
    };
  }
  if (!parsed) {
    return {
      success: true,
      mode: "unavailable",
      reason: "AI returned an invalid brief; the plan was not changed.",
      design: redactDesignPreviewShare(existing as any) as StoredDesign,
      appliedOperations: 0,
    };
  }

  const built = buildBriefOperations(existing, parsed);
  let baseDesign: StoredDesign = existing;
  let appliedOperations = 0;
  if (built.operations.length > 0) {
    try {
      const saved = await DesignService.reviseDesign(
        designId,
        { uid: user.uid, role: user.role },
        built.operations,
        {
          expectedVersion: existing.version,
          label: "AI venue brief: style & suggested pieces",
        }
      );
      baseDesign = saved.design as StoredDesign;
      appliedOperations = built.operations.length;
    } catch (err: any) {
      return {
        success: true,
        mode: "unavailable",
        reason:
          err instanceof DesignInputError
            ? err.message
            : "AI suggestions could not be saved safely; the plan was not changed.",
        design: redactDesignPreviewShare(existing as any) as StoredDesign,
        appliedOperations: 0,
      };
    }
  }

  const appliedPieces = built.operations
    .filter((op) => op.op === "add")
    .map((op: any) => String(op.object?.label || op.object?.type || "piece").slice(0, 100));
  const skippedPieces = built.skipped.slice(0, 5);
  const brief: DesignAiBrief = {
    summary: parsed.summary,
    venueNotes: parsed.venueNotes,
    mode: "vision",
    sourcePhotoCount: photos.length,
    createdAt: new Date().toISOString(),
    appliedPieces,
    skippedPieces,
  };
  try {
    await db.collection("event_designs").doc(designId).update({ aiBrief: brief });
  } catch {
    // Non-fatal: brief is still returned in the response for this session.
  }
  const finalDesign: StoredDesign = {
    ...(redactDesignPreviewShare(baseDesign as any) as StoredDesign),
    aiBrief: brief,
  };
  return {
    success: true,
    mode: "vision",
    brief,
    design: finalDesign,
    appliedOperations,
    skippedPieces,
  };
}

/* ------------------------------------------------------------------ */
/* Planner helper chat (guides the 5-step wizard; never saves a plan)  */
/* ------------------------------------------------------------------ */

export interface PlannerHelpInput {
  message?: unknown;
  history?: unknown;
  current?: unknown;
}

export interface PlannerHelpResult {
  success: true;
  mode: "llm" | "unavailable";
  reply: string;
  updates: Record<string, unknown>;
}

function sanitizeCurrentContext(raw: unknown): PlannerHelpContext {
  const out: PlannerHelpContext = {};
  if (!raw || typeof raw !== "object") return out;
  const src = raw as Record<string, unknown>;
  const eventType = cleanString(src.eventType, 40);
  if (EVENT_TYPES.includes(eventType)) out.eventType = eventType;
  const title = cleanString(src.title, 120);
  if (title) out.title = title;
  const layoutMode = cleanString(src.layoutMode, 30);
  if (LAYOUT_MODES.includes(layoutMode)) out.layoutMode = layoutMode;
  const guest = Number(src.guestCount);
  if (Number.isFinite(guest) && guest >= 1 && guest <= 100000) out.guestCount = Math.floor(guest);
  const width = Number(src.widthM);
  if (Number.isFinite(width) && width >= 3 && width <= 500) out.widthM = width;
  const length = Number(src.lengthM);
  if (Number.isFinite(length) && length >= 3 && length <= 500) out.lengthM = length;
  const ceiling = Number(src.ceilingHeightM);
  if (Number.isFinite(ceiling) && ceiling > 0 && ceiling <= 100) out.ceilingHeightM = ceiling;
  if (typeof src.openSky === "boolean") out.openSky = src.openSky;
  return out;
}

/** Validates field updates suggested by the planning helper. */
export function sanitizePlannerHelpUpdates(raw: unknown): Record<string, unknown> {
  const updates: Record<string, unknown> = {};
  if (!raw || typeof raw !== "object") return updates;
  const src = raw as Record<string, unknown>;
  const eventType = cleanString(src.eventType, 40);
  if (EVENT_TYPES.includes(eventType)) updates.eventType = eventType;
  const title = cleanString(src.title, 120);
  if (title) updates.title = title;
  const layoutMode = cleanString(src.layoutMode, 30);
  if (LAYOUT_MODES.includes(layoutMode)) updates.layoutMode = layoutMode;
  const guest = Number(src.guestCount);
  if (Number.isFinite(guest) && guest >= 1 && guest <= 100000) updates.guestCount = Math.floor(guest);
  const width = Number(src.widthM);
  if (Number.isFinite(width) && width >= 3 && width <= 500) updates.widthM = Math.round(width * 100) / 100;
  const length = Number(src.lengthM);
  if (Number.isFinite(length) && length >= 3 && length <= 500) updates.lengthM = Math.round(length * 100) / 100;
  const ceiling = Number(src.ceilingHeightM);
  if (Number.isFinite(ceiling) && ceiling > 0 && ceiling <= 100) updates.ceilingHeightM = Math.round(ceiling * 100) / 100;
  if (typeof src.openSky === "boolean") updates.openSky = src.openSky;
  return updates;
}

function buildPlannerHelpSystemPrompt(): string {
  return [
    "You are Eventalogy's planning helper for the 5-step event planner.",
    "Help the user choose answers for: 1) event type + plan title, 2) guests + layout style, 3) room width, length, ceiling + indoor/open-sky, 4) room outline (rect or L-shape), 5) venue/reference photos.",
    "Be concise and practical: reply in 1-3 short sentences. If the user gives enough information, suggest sensible answers. Never invent exact venue measurements as facts — if estimating dimensions, say they are rough estimates the user must confirm.",
    "Never mention prices, bookings, approvals or safety certification as confirmed.",
    "Return strict JSON only, no markdown fences: {\"reply\": string, \"updates\": {\"title\"?: string, \"eventType\"?: \"wedding\"|\"corporate_conference\"|\"birthday\"|\"concert_festival\"|\"campus_event\", \"guestCount\"?: number, \"layoutMode\"?: \"banquet\"|\"cabaret\"|\"cocktail\"|\"theatre\"|\"classroom\"|\"standing\"|\"exhibition\", \"widthM\"?: number, \"lengthM\"?: number, \"ceilingHeightM\"?: number, \"openSky\"?: boolean}}.",
    "Only include fields in updates that the user clearly provided or that you are suggestionally filling with reasonable estimates (still say estimate in reply). Omit unknown fields. Do not invent a room size if the user has not given any clue.",
  ].join("\n");
}

export async function runPlannerHelp(
  user: { uid: string; role?: string },
  input: PlannerHelpInput
): Promise<PlannerHelpResult> {
  const message = typeof input?.message === "string" ? input.message.trim() : "";
  if (!message) {
    throw new DesignInputError("Message is required for the planner helper.", "PLANNER_HELP_MESSAGE_REQUIRED", 400);
  }
  if (message.length > 600) {
    throw new DesignInputError("Keep your message under 600 characters.", "PLANNER_HELP_MESSAGE_TOO_LONG", 400);
  }
  const hasKey = Boolean(
    (process.env.OPENROUTER_API_KEY || "").trim() || (process.env.GEMINI_API_KEY || "").trim()
  );
  if (!hasKey) {
    return {
      success: true,
      mode: "unavailable",
      reply: "The AI helper is not configured right now. You can fill the 5 steps directly.",
      updates: {},
    };
  }
  const history = (Array.isArray(input?.history) ? input.history : [])
    .filter(
      (h: any) =>
        h && (h.role === "user" || h.role === "assistant") && typeof h.content === "string"
    )
    .slice(-6)
    .map((h: any) => ({ role: h.role, content: h.content.slice(0, 400) }));
  const current = sanitizeCurrentContext(input?.current);
  await consumeAiQuota(user.uid);

  try {
    const llm = getLLMProvider({ role: "chat", temperature: 0.25, maxTokens: 380 });
    const response: any = await withTimeout(
      llm.invoke([
        { role: "system", content: buildPlannerHelpSystemPrompt() },
        ...history,
        {
          role: "user",
          content: JSON.stringify({ currentAnswers: current, userMessage: message }),
        },
      ]),
      28000
    );
    const parsed = parseJsonLoose(extractResponseText(response));
    const reply = cleanString(parsed?.reply, 700);
    if (!reply) {
      return {
        success: true,
        mode: "unavailable",
        reply: "The AI helper returned an unclear answer. Try again or fill the steps directly.",
        updates: {},
      };
    }
    return {
      success: true,
      mode: "llm",
      reply,
      updates: sanitizePlannerHelpUpdates(parsed?.updates),
    };
  } catch (err: any) {
    return {
      success: true,
      mode: "unavailable",
      reply:
        err?.message === "AI request timed out"
          ? "The AI helper timed out. You can continue filling the steps directly."
          : "The AI helper is temporarily unavailable. You can fill the 5 steps directly.",
      updates: {},
    };
  }
}
