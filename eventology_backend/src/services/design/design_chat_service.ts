/**
 * AI design assistant for the web 3D Studio.
 *
 * The LLM only proposes plan operations as strict JSON. Every proposed edit is
 * sanitized and re-checked through the deterministic design rules before it is
 * saved. Invalid or unsafe edits are repaired (for added pieces) or skipped,
 * so the assistant can never bypass geometry, aisle, exit or locked-item rules.
 * It never creates bookings, payments or approvals.
 */

import { getLLMProvider } from "../../llm/provider";
import { DesignService, StoredDesign } from "./design_service";
import {
  DESIGN_PALETTES,
  DesignInputError,
  DesignObject,
  DesignPaletteId,
  DesignPlan,
  DesignRevisionOperation,
} from "./design_types";
import { applyDesignRevision } from "./design_planner";

export interface AssistantHistoryTurn {
  role: "user" | "assistant";
  content: string;
}

export interface DesignAssistantInput {
  designId: string;
  user: { uid: string; role?: string };
  message: string;
  selectedObjectId?: string;
  history?: AssistantHistoryTurn[];
}

export interface DesignAssistantResult {
  success: true;
  mode: "llm" | "unavailable";
  reply: string;
  design?: StoredDesign | null;
  appliedOperations?: number;
  skippedOperations?: string[];
  reason?: string;
}

interface PieceDefinition {
  type: string;
  label: string;
  layer: DesignObject["layer"];
  shape: DesignObject["shape"];
  width: number;
  depth: number;
  heightM: number;
  metadata?: Record<string, any>;
}

/** Parametric pieces the assistant is allowed to add (freeform, never auto-billed). */
export const ASSISTANT_PIECES: Record<string, PieceDefinition> = {
  mandap: { type: "mandap", label: "Mandap Canopy", layer: "stage", shape: "rect", width: 5.2, depth: 3.8, heightM: 4.2 },
  floral_arch: { type: "floral_arch", label: "Floral Entrance Arch", layer: "decor", shape: "rect", width: 4.2, depth: 1.0, heightM: 3.4 },
  baraat_gate: { type: "baraat_gate", label: "Baraat Welcome Gate", layer: "decor", shape: "rect", width: 5.0, depth: 1.2, heightM: 3.8 },
  stage_extension: { type: "stage_extension", label: "Stage Platform 4×3m", layer: "stage", shape: "rect", width: 4, depth: 3, heightM: 0.6 },
  led_wall: { type: "led_wall", label: "LED Backdrop Wall", layer: "equipment", shape: "rect", width: 4.0, depth: 0.55, heightM: 2.8 },
  dance_floor: { type: "dance_floor", label: "Dance Floor 5×5m", layer: "decor", shape: "rect", width: 5, depth: 5, heightM: 0.08 },
  round_table: { type: "round_table", label: "Round Table (8 seats)", layer: "seating", shape: "circle", width: 1.8, depth: 1.8, heightM: 0.75, metadata: { seats: 8 } },
  cabaret_table: { type: "cabaret_table", label: "Cabaret Table (6 seats)", layer: "seating", shape: "circle", width: 1.5, depth: 1.5, heightM: 0.75, metadata: { seats: 6 } },
  cocktail_table: { type: "cocktail_table", label: "Cocktail Highboy", layer: "seating", shape: "circle", width: 0.8, depth: 0.8, heightM: 1.05, metadata: { seats: 4 } },
  sofa_lounge: { type: "sofa_lounge", label: "Lounge Sofa", layer: "seating", shape: "rect", width: 2.2, depth: 0.95, heightM: 0.85, metadata: { seats: 3 } },
  chair_row: { type: "chair_row", label: "Chair Row (4 seats)", layer: "seating", shape: "rect", width: 2.2, depth: 0.55, heightM: 0.92, metadata: { seats: 4 } },
  buffet_counter: { type: "buffet_counter", label: "Buffet Counter", layer: "catering", shape: "rect", width: 2.4, depth: 0.95, heightM: 1.1 },
  live_counter: { type: "live_counter", label: "Live Counter", layer: "catering", shape: "rect", width: 2.4, depth: 0.95, heightM: 1.15 },
  bar_counter: { type: "bar_counter", label: "Bar Counter", layer: "catering", shape: "rect", width: 2.6, depth: 0.95, heightM: 1.15 },
  cake_table: { type: "cake_table", label: "Cake Table", layer: "catering", shape: "rect", width: 1.6, depth: 0.8, heightM: 0.95 },
  gift_table: { type: "gift_table", label: "Gift Table", layer: "decor", shape: "rect", width: 1.6, depth: 0.8, heightM: 0.95 },
  dj_booth: { type: "dj_booth", label: "DJ Booth", layer: "foh", shape: "rect", width: 3.0, depth: 1.2, heightM: 1.35 },
  speaker_stack: { type: "speaker_stack", label: "Speaker Stack", layer: "equipment", shape: "rect", width: 0.75, depth: 0.75, heightM: 2.2 },
  par_light: { type: "par_light", label: "Uplight / Par Light", layer: "equipment", shape: "rect", width: 0.45, depth: 0.45, heightM: 1.25 },
  lighting_truss: { type: "lighting_truss", label: "Lighting Truss Tower", layer: "rigging", shape: "rect", width: 0.8, depth: 0.8, heightM: 3.6 },
  photo_booth: { type: "photo_booth", label: "Photo Booth Frame", layer: "decor", shape: "rect", width: 2.2, depth: 1.0, heightM: 2.6 },
  welcome_sign: { type: "welcome_sign", label: "Welcome Sign", layer: "decor", shape: "rect", width: 1.0, depth: 0.5, heightM: 1.75 },
  flower_pillar: { type: "flower_pillar", label: "Flower Pillar", layer: "decor", shape: "circle", width: 0.6, depth: 0.6, heightM: 1.8 },
  palm_planter: { type: "palm_planter", label: "Palm Planter", layer: "decor", shape: "circle", width: 0.8, depth: 0.8, heightM: 2.2 },
  mehendi_swing: { type: "mehendi_swing", label: "Mehendi Swing", layer: "decor", shape: "rect", width: 2.6, depth: 1.4, heightM: 2.8 },
  haldi_backdrop: { type: "haldi_backdrop", label: "Haldi Marigold Backdrop", layer: "decor", shape: "rect", width: 3.4, depth: 0.8, heightM: 2.8 },
  podium: { type: "podium", label: "Podium & Mic", layer: "stage", shape: "rect", width: 1.2, depth: 0.8, heightM: 1.15 },
  balloon_arch: { type: "balloon_arch", label: "Balloon Arch", layer: "decor", shape: "rect", width: 4.2, depth: 1.0, heightM: 3.2 },
  exhibition_booth: { type: "exhibition_booth", label: "Exhibition Booth", layer: "equipment", shape: "rect", width: 3, depth: 3, heightM: 2.5 },
  line_array_speaker: { type: "line_array_speaker", label: "Line Array Speaker", layer: "equipment", shape: "rect", width: 1.1, depth: 0.9, heightM: 4.2 },
  barricade: { type: "barricade", label: "Crowd Barricade", layer: "circulation", shape: "rect", width: 2.0, depth: 0.35, heightM: 1.15 },
  food_stall: { type: "food_stall", label: "Food Stall", layer: "catering", shape: "rect", width: 2.4, depth: 1.2, heightM: 2.3 },
  registration_desk: { type: "registration_desk", label: "Registration Desk", layer: "foh", shape: "rect", width: 2.2, depth: 0.8, heightM: 1.0 },
  festival_banner: { type: "festival_banner", label: "Festival Banner", layer: "decor", shape: "rect", width: 1.0, depth: 0.4, heightM: 2.8 },
};

const PIECE_ALIASES: Record<string, string> = {};
for (const [key, def] of Object.entries(ASSISTANT_PIECES)) {
  PIECE_ALIASES[key.toLowerCase()] = key;
  PIECE_ALIASES[def.label.toLowerCase()] = key;
  PIECE_ALIASES[def.type.toLowerCase()] = key;
}
PIECE_ALIASES["waterfall backdrop"] = "baraat_gate";
PIECE_ALIASES["swing"] = "mehendi_swing";
PIECE_ALIASES["haldi set"] = "haldi_backdrop";
PIECE_ALIASES["mehendi set"] = "mehendi_swing";
PIECE_ALIASES["balloon arch"] = "balloon_arch";
PIECE_ALIASES["balloon decor"] = "balloon_arch";
PIECE_ALIASES["lectern"] = "podium";
PIECE_ALIASES["line array"] = "line_array_speaker";
PIECE_ALIASES["pa speaker"] = "line_array_speaker";
PIECE_ALIASES["speaker tower"] = "line_array_speaker";
PIECE_ALIASES["barrier"] = "barricade";
PIECE_ALIASES["crowd barrier"] = "barricade";
PIECE_ALIASES["food stall"] = "food_stall";
PIECE_ALIASES["stall"] = "food_stall";
PIECE_ALIASES["check-in desk"] = "registration_desk";
PIECE_ALIASES["registration counter"] = "registration_desk";
PIECE_ALIASES["banner"] = "festival_banner";
PIECE_ALIASES["flag banner"] = "festival_banner";

export function extractResponseText(response: any): string {
  let text = "";
  if (typeof response?.content === "string") text = response.content;
  else if (Array.isArray(response?.content)) {
    text = response.content
      .map((part: any) => (typeof part === "string" ? part : typeof part?.text === "string" ? part.text : ""))
      .join("\n");
  }
  if (typeof response?.text === "string" && response.text.length > text.length) text = response.text;
  return text;
}

function parseAssistantJson(
  text: string
): { reply?: string; operations?: unknown[]; style?: unknown } | null {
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
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return {
          reply: typeof parsed.reply === "string" ? parsed.reply : undefined,
          operations: Array.isArray(parsed.operations) ? parsed.operations : [],
          style: parsed.style,
        };
      }
    } catch {
      // try next candidate
    }
  }
  return null;
}

function compactPlanForPrompt(plan: DesignPlan) {
  const round = (n: number) => Math.round(n * 100) / 100;
  return {
    designId: plan.designId,
    title: plan.eventTitle,
    eventType: plan.eventType,
    layoutMode: plan.layoutMode,
    style: plan.style ?? { paletteId: "royal_gold", mood: "reception" },
    guests: plan.guestCount,
    seatedCapacity: plan.seatedCapacity,
    room: {
      widthM: plan.room.widthM,
      lengthM: plan.room.lengthM,
      ceilingHeightM: plan.room.ceilingHeightM,
      openSky: plan.room.openSky,
      shape: plan.room.shape || "rect",
      notch: plan.room.notch,
    },
    exits: plan.exits.map((e) => ({ id: e.id, label: e.label, wall: e.wall, widthM: e.widthM, source: e.source })),
    aisles: plan.aisles.map((a) => ({ id: a.id, label: a.label, type: a.type, x: round(a.x), y: round(a.y), width: round(a.width), depth: round(a.depth) })),
    validationPassed: plan.validation.passed,
    issues: plan.validation.issues.slice(0, 8).map((i) => `${i.severity}: ${i.message}`),
    objects: plan.objects.map((o) => ({
      id: o.id,
      label: o.label,
      type: o.type,
      layer: o.layer,
      shape: o.shape,
      x: round(o.x),
      y: round(o.y),
      width: round(o.width),
      depth: round(o.depth),
      heightM: o.heightM ?? null,
      rotation: o.rotation ?? 0,
      locked: o.locked === true,
      seats: typeof o.metadata?.seats === "number" ? o.metadata.seats : undefined,
    })),
  };
}

function errorKeySet(plan: DesignPlan): Map<string, number> {
  const map = new Map<string, number>();
  for (const issue of plan.validation.issues) {
    if (issue.severity !== "error") continue;
    const key = `${issue.code}|${issue.message}`;
    map.set(key, (map.get(key) || 0) + 1);
  }
  return map;
}

function hasNewErrors(before: DesignPlan, after: DesignPlan): string[] {
  const old = errorKeySet(before);
  const added: string[] = [];
  for (const issue of after.validation.issues) {
    if (issue.severity !== "error") continue;
    const key = `${issue.code}|${issue.message}`;
    const remaining = old.get(key) || 0;
    if (remaining > 0) old.set(key, remaining - 1);
    else added.push(issue.message);
  }
  return added;
}

function resolvePiece(rawType: unknown, rawLabel?: unknown): PieceDefinition | null {
  const rawKey = typeof rawType === "string" ? rawType.trim().toLowerCase() : "";
  const rawLabelKey = typeof rawLabel === "string" ? rawLabel.trim().toLowerCase() : "";
  const key = PIECE_ALIASES[rawKey] || (rawLabelKey ? PIECE_ALIASES[rawLabelKey] : undefined);
  if (!key) {
    // Loose contains matching for descriptive model output like "round table".
    const hay = `${rawKey} ${rawLabelKey}`;
    if (hay.includes("round table") || hay.includes("banquet table")) return ASSISTANT_PIECES.round_table;
    if (hay.includes("cocktail")) return ASSISTANT_PIECES.cocktail_table;
    if (hay.includes("line array")) return ASSISTANT_PIECES.line_array_speaker;
    if (hay.includes("speaker")) return ASSISTANT_PIECES.speaker_stack;
    if (hay.includes("barricade") || hay.includes("barrier")) return ASSISTANT_PIECES.barricade;
    if (hay.includes("food stall") || hay.includes("stall")) return ASSISTANT_PIECES.food_stall;
    if (hay.includes("registration") || hay.includes("check-in")) return ASSISTANT_PIECES.registration_desk;
    if (hay.includes("banner")) return ASSISTANT_PIECES.festival_banner;
    if (hay.includes("buffet")) return ASSISTANT_PIECES.buffet_counter;
    if (hay.includes("bar counter") || hay === "bar") return ASSISTANT_PIECES.bar_counter;
    if (hay.includes("swing")) return ASSISTANT_PIECES.mehendi_swing;
    if (hay.includes("baraat")) return ASSISTANT_PIECES.baraat_gate;
    if (hay.includes("haldi")) return ASSISTANT_PIECES.haldi_backdrop;
    if (hay.includes("balloon")) return ASSISTANT_PIECES.balloon_arch;
    if (hay.includes("live counter") || hay.includes("chaat") || hay.includes("live station")) return ASSISTANT_PIECES.live_counter;
    if (hay.includes("podium") || hay.includes("lectern")) return ASSISTANT_PIECES.podium;
    return null;
  }
  return ASSISTANT_PIECES[key] || null;
}

function buildAddObject(piece: PieceDefinition, raw: any, fallbackLabel?: string): Record<string, any> {
  const x = Number(raw?.x);
  const y = Number(raw?.y);
  const rotation = Number(raw?.rotation);
  const label =
    typeof raw?.label === "string" && raw.label.trim()
      ? raw.label.trim().slice(0, 100)
      : fallbackLabel || piece.label;
  return {
    type: piece.type,
    label,
    layer: piece.layer,
    shape: piece.shape,
    x: Number.isFinite(x) ? x : 0,
    y: Number.isFinite(y) ? y : 0,
    width: piece.width,
    depth: piece.depth,
    heightM: piece.heightM,
    ...(Number.isFinite(rotation) ? { rotation } : {}),
    ...(piece.metadata ? { metadata: piece.metadata } : {}),
  };
}

export interface SanitizedOp {
  op?: any;
  kind?: "add" | "move" | "update" | "remove" | "lock" | "duplicate";
  addPiece?: PieceDefinition;
  targetId?: string;
  error?: string;
}

export function sanitizeRawOperation(raw: any, plan: DesignPlan, selection?: string): SanitizedOp {
  if (!raw || typeof raw !== "object") return { error: "Operation must be an object." };
  const op = String(raw.op || "").toLowerCase();
  if (op === "add") {
    const piece = resolvePiece(raw.object?.type, raw.object?.label);
    if (!piece) return { error: `Unsupported piece type "${raw.object?.type ?? "unknown"}".` };
    const customLabel =
      typeof raw.object?.label === "string" && raw.object.label.trim()
        ? raw.object.label.trim().slice(0, 100)
        : undefined;
    return { op: raw, kind: "add", addPiece: piece, targetId: customLabel || piece.label };
  }
  if (op === "move") {
    const objectId = String(raw.objectId || selection || "").trim();
    if (!objectId) return { error: "move requires objectId." };
    const x = Number(raw.x ?? raw.patch?.x);
    const y = Number(raw.y ?? raw.patch?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return { error: "move requires numeric x and y." };
    return { op: { op: "move", objectId, x, y }, kind: "move", targetId: objectId };
  }
  if (op === "update") {
    const objectId = String(raw.objectId || selection || "").trim();
    if (!objectId) return { error: "update requires objectId." };
    const patchIn = raw.patch && typeof raw.patch === "object" ? raw.patch : raw;
    const patch: Record<string, any> = {};
    for (const key of ["rotation", "width", "depth", "heightM"] as const) {
      if (patchIn[key] !== undefined) {
        const value = Number(patchIn[key]);
        if (Number.isFinite(value)) {
          if ((key === "width" || key === "depth") && (value <= 0.05 || value > 60)) continue;
          if (key === "heightM" && (value <= 0.02 || value > 30)) continue;
          patch[key] = value;
        }
      }
    }
    if (typeof patchIn.label === "string" && patchIn.label.trim()) patch.label = patchIn.label.trim().slice(0, 120);
    if (typeof patchIn.locked === "boolean") patch.locked = patchIn.locked;
    if (Object.keys(patch).length === 0) return { error: "update patch has no supported fields." };
    return { op: { op: "update", objectId, patch }, kind: "update", targetId: objectId };
  }
  if (op === "remove" || op === "delete") {
    const objectId = String(raw.objectId || selection || "").trim();
    if (!objectId) return { error: "remove requires objectId." };
    return { op: { op: "remove", objectId }, kind: "remove", targetId: objectId };
  }
  if (op === "lock") {
    const objectId = String(raw.objectId || selection || "").trim();
    if (!objectId) return { error: "lock requires objectId." };
    return { op: { op: "lock", objectId, locked: typeof raw.locked === "boolean" ? raw.locked : true }, kind: "lock", targetId: objectId };
  }
  if (op === "duplicate") {
    const objectId = String(raw.objectId || selection || "").trim();
    if (!objectId) return { error: "duplicate requires objectId." };
    return {
      op: {
        op: "duplicate",
        objectId,
        offsetX: Number.isFinite(Number(raw.offsetX)) ? Number(raw.offsetX) : 0.8,
        offsetY: Number.isFinite(Number(raw.offsetY)) ? Number(raw.offsetY) : 0.8,
      },
      kind: "duplicate",
      targetId: objectId,
    };
  }
  return { error: `Unsupported operation "${op}".` };
}

function countSameType(plan: DesignPlan, type: string): number {
  return plan.objects.filter((o) => o.type === type).length;
}

function tryApplyOne(plan: DesignPlan, op: DesignRevisionOperation): { plan: DesignPlan | null; error?: string; newErrors?: string[] } {
  try {
    const next = applyDesignRevision(plan, [op]);
    const added = hasNewErrors(plan, next);
    if (added.length > 0) return { plan: null, newErrors: added, error: added[0] };
    return { plan: next };
  } catch (err: any) {
    return { plan: null, error: err?.message || "Operation could not be applied." };
  }
}

/** Applies LLM operations with repair/skip safety checks and returns the safe operation list. */
export function buildSafeOperationList(
  plan: DesignPlan,
  sanitized: SanitizedOp[],
  selection?: string
): { operations: DesignRevisionOperation[]; working: DesignPlan; skipped: string[]; pendingNotes: string[] } {
  let working: DesignPlan = JSON.parse(JSON.stringify(plan));
  const operations: DesignRevisionOperation[] = [];
  const skipped: string[] = [];
  const pendingNotes: string[] = [];

  let addIndex = 0;
  for (const entry of sanitized) {
    if ("error" in entry && entry.error) {
      skipped.push(entry.error);
      continue;
    }
    if (!entry.kind || !entry.op) continue;
    const kind = entry.kind;
    const raw = entry.op;
    if (kind === "add" && entry.addPiece) {
      const piece = entry.addPiece;
      const existing = countSameType(working, piece.type);
      const baseLabel = entry.targetId || piece.label;
      const label = existing > 0 && baseLabel === piece.label ? `${piece.label} #${existing + 1 + addIndex}` : baseLabel;
      addIndex++;
      const object = buildAddObject(piece, raw.object || {}, label);
      const preferred = { x: Number(object.x), y: Number(object.y) };
      const candidates: Array<{ x: number; y: number }> = [];
      const seen = new Set<string>();
      const pushCandidate = (x: number, y: number) => {
        const rx = Math.round(x * 100) / 100;
        const ry = Math.round(y * 100) / 100;
        const key = `${rx}:${ry}`;
        if (seen.has(key)) return;
        seen.add(key);
        candidates.push({ x: rx, y: ry });
      };
      pushCandidate(preferred.x, preferred.y);
      const xs: number[] = [];
      const ys: number[] = [];
      const halfW = piece.width / 2 + 0.1;
      const halfD = piece.depth / 2 + 0.1;
      if (halfW * 2 <= working.room.widthM) {
        for (let x = halfW; x <= working.room.widthM - halfW + 0.001; x += 0.5) xs.push(x);
      }
      if (halfD * 2 <= working.room.lengthM) {
        for (let y = halfD; y <= working.room.lengthM - halfD + 0.001; y += 0.5) ys.push(y);
      }
      if (xs.length === 0) xs.push(working.room.widthM / 2);
      if (ys.length === 0) ys.push(working.room.lengthM / 2);
      const grid: Array<{ x: number; y: number; d: number }> = [];
      for (const y of ys) for (const x of xs) grid.push({ x, y, d: Math.hypot(x - preferred.x, y - preferred.y) });
      grid.sort((a, b) => a.d - b.d);
      for (const g of grid) pushCandidate(g.x, g.y);

      let placed: DesignPlan | null = null;
      let placedAt: { x: number; y: number } | null = null;
      let lastError = "No safe free spot was found.";
      let attempts = 0;
      for (const spot of candidates) {
        attempts++;
        // Bounded search keeps the API response fast even in tightly packed rooms.
        if (attempts > 450) break;
        const op: DesignRevisionOperation = {
          op: "add",
          object: { ...object, x: spot.x, y: spot.y },
        } as DesignRevisionOperation;
        const result = tryApplyOne(working, op);
        if (result.plan) {
          placed = result.plan;
          placedAt = spot;
          operations.push(op);
          break;
        }
        lastError = result.error || lastError;
      }
      if (!placed || !placedAt) {
        skipped.push(`Could not add "${piece.label}": ${lastError}`);
      } else {
        const moved = Math.hypot(placedAt.x - preferred.x, placedAt.y - preferred.y) > 1.0;
        if (moved && (Number.isFinite(preferred.x) || Number.isFinite(preferred.y))) {
          pendingNotes.push(`"${piece.label}" was moved to a nearby clear spot to keep safe spacing.`);
        }
        working = placed;
      }
      continue;
    }

    if (kind === "duplicate") {
      // Prefer a safe explicit add copy over raw duplicate offsets.
      const source = working.objects.find((o) => o.id === entry.targetId);
      if (!source) {
        skipped.push("Duplicate target was not found.");
        continue;
      }
      const piece = resolvePiece(source.type, source.label);
      if (!piece) {
        skipped.push(`"${source.label}" is a custom object and cannot be duplicated automatically.`);
        continue;
      }
      const fakeEntry: any = {
        kind: "add",
        addPiece: piece,
        targetId: `${source.label} copy`,
        op: { object: { x: source.x + 1, y: source.y + 1 } },
      };
      sanitized.push(fakeEntry);
      continue;
    }

    const candidateResult = tryApplyOne(working, raw as DesignRevisionOperation);
    if (candidateResult.plan) {
      operations.push(raw as DesignRevisionOperation);
      working = candidateResult.plan;
    } else {
      const label = working.objects.find((o) => o.id === entry.targetId)?.label || entry.targetId || "item";
      skipped.push(`Could not ${kind} "${label}": ${candidateResult.error || "blocked by layout rules"}.`);
    }
  }
  return { operations, working, skipped, pendingNotes };
}

function buildSystemPrompt(): string {
  const catalogLines = Object.values(ASSISTANT_PIECES)
    .map((p) => `${p.type}: ${p.label} (${p.width}×${p.depth}m, ${p.heightM}m tall, layer ${p.layer})`)
    .join("; ");
  return [
    "You are Eventalogy's 3D Event Studio assistant inside a browser 3D planner.",
    "You may edit the saved plan ONLY by returning operations in strict JSON; the server validates and applies them safely.",
    "Never claim bookings, payments, approvals, structural/fire certification, or prices. Geometry-only edits, no BOM changes.",
    "Coordinates are in metres: x is the object centre from the west/left wall (0..room width), y is the object centre from the north/stage wall (0..room length).",
    "Rotation is clockwise degrees; 0 faces south (toward the entrance). Keep exits, clearance zones and aisles clear, keep 0.12m safe spacing, respect locked objects.",
    "Response format MUST be strict JSON only, no markdown fences and no prose outside the JSON object ? even for questions: {\"reply\": string, \"operations\": [ ... ], \"style\"?: {\"paletteId\"?: string, \"mood\"?: \"day\"|\"reception\"|\"night\"}}.",
    "Allowed style palettes (preview only; never changes geometry or BOM): " + DESIGN_PALETTES.join(", ") + ".",
    "Use the optional style field only for visual palette/mood requests. Never invent prices; for budget questions tell the user to check the Budget tab, which uses the saved BOM and catalog prices.",
    "Allowed operations:",
    "1) {\"op\":\"add\",\"object\":{\"type\":\"<piece key>\",\"x\":number,\"y\":number,\"rotation\"?:number,\"label\"?:string}} — only these piece keys: " + catalogLines,
    "2) {\"op\":\"move\",\"objectId\":\"<existing id>\",\"x\":number,\"y\":number}",
    "3) {\"op\":\"update\",\"objectId\":\"<existing id>\",\"patch\":{\"rotation\"?:number,\"width\"?:number,\"depth\"?:number,\"heightM\"?:number,\"label\"?:string}}",
    "4) {\"op\":\"remove\",\"objectId\":\"<existing id>\"}",
    "5) {\"op\":\"lock\",\"objectId\":\"<existing id>\",\"locked\":boolean}",
    "If the user asks a question or something outside editing, reply with a helpful answer and \"operations\":[]. If a spot is tight, choose a sensible clear area near where the user asked; the server repairs placement if needed.",
    "Keep replies short (1-3 sentences), practical and friendly. Use the plan's event type: weddings (mandap, floral, haldi/mehendi), corporate (stage, LED wall, podium, classroom/theatre), birthday (balloon arch, cake table, photo booth, DJ), concert/festival (line array speakers, barricades, truss, LED wall, food stalls), campus programmes (registration desk, banner, podium, stage, food stalls).",
  ].join("\n");
}

export async function runDesignAssistant(input: DesignAssistantInput): Promise<DesignAssistantResult> {
  const message = String(input.message || "").trim();
  if (!message) {
    throw new DesignInputError("Message is required for the design assistant.", "ASSISTANT_MESSAGE_REQUIRED", 400);
  }
  if (message.length > 1200) {
    throw new DesignInputError("Message is too long. Keep it under 1200 characters.", "ASSISTANT_MESSAGE_TOO_LONG", 400);
  }
  const plan = await DesignService.getDesign(input.designId);
  if (!plan) {
    throw new DesignInputError("Design was not found.", "DESIGN_NOT_FOUND", 404);
  }
  if (plan.ownerId !== input.user.uid && input.user.role !== "admin") {
    throw new DesignInputError("You do not have access to this design.", "DESIGN_FORBIDDEN", 403);
  }
  const hasKey = Boolean(
    (process.env.OPENROUTER_API_KEY || "").trim() || (process.env.GEMINI_API_KEY || "").trim()
  );
  if (!hasKey) {
    return {
      success: true,
      mode: "unavailable",
      reply: "The AI assistant is not configured on the server right now. You can still add, move, rotate or remove pieces using short commands like \"add 2 round tables near the stage\".",
      reason: "No LLM provider key configured.",
    };
  }

  const history = (Array.isArray(input.history) ? input.history : [])
    .filter((h) => h && (h.role === "user" || h.role === "assistant") && typeof h.content === "string")
    .slice(-6)
    .map((h) => ({ role: h.role, content: h.content.slice(0, 500) }));
  const selection = typeof input.selectedObjectId === "string" ? input.selectedObjectId.slice(0, 120) : "";
  const selectedObject = selection ? plan.objects.find((o) => o.id === selection) : undefined;

  try {
    const llm = getLLMProvider({ role: "chat", temperature: 0.15 });
    const userPayload = {
      plan: compactPlanForPrompt(plan),
      selectedObjectId: selection || null,
      selectedObjectLabel: selectedObject?.label ?? null,
      recentConversation: history,
      userMessage: message,
    };
    const invokePromise = llm.invoke([
      { role: "system", content: buildSystemPrompt() },
      { role: "user", content: JSON.stringify(userPayload) },
    ]);
    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
    const timeoutPromise = new Promise((_, reject) => {
      timeoutHandle = setTimeout(() => reject(new Error("AI assistant timed out")), 28000);
    });
    let response: any;
    try {
      response = await Promise.race([invokePromise, timeoutPromise]);
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    }
    const text = extractResponseText(response);
    const parsed = parseAssistantJson(text);
    if (!parsed) {
      // The model occasionally answers a question in plain prose instead of JSON.
      // Never run unvalidated operations from malformed output, but do show the
      // helpful text and be honest that nothing was changed.
      const plain = String(text || "")
        .replace(/^```(?:json)?/i, "")
        .replace(/```$/i, "")
        .trim();
      const replyMatch = plain.match(/"reply"\s*:\s*"((?:[^"\\]|\\.)*)"/);
      let fallbackText = "";
      if (replyMatch) {
        try {
          fallbackText = JSON.parse(`"${replyMatch[1]}"`);
        } catch {
          fallbackText = replyMatch[1];
        }
      } else if (plain && !plain.trim().startsWith("{")) {
        fallbackText = plain;
      }
      if (fallbackText) {
        return {
          success: true,
          mode: "llm",
          reply: `${fallbackText.slice(0, 1000)}\n\nNo plan changes were saved from that reply — ask for a specific piece and place to edit the plan.`,
          appliedOperations: 0,
        };
      }
      return {
        success: true,
        mode: "unavailable",
        reply: "I couldn't turn that into a safe plan change. Try rephrasing with a specific piece and place, for example \"add a mehendi swing on the left side\".",
        reason: "LLM returned invalid JSON.",
      };
    }
    const reply = String(parsed.reply || "").trim().slice(0, 1200) || "Done.";
    const rawOps = Array.isArray(parsed.operations) ? parsed.operations.slice(0, 12) : [];
    const styleOps: DesignRevisionOperation[] = [];
    let styleNote = "";
    if (parsed.style && typeof parsed.style === "object") {
      const rawStyle = parsed.style as { paletteId?: unknown; mood?: unknown };
      const paletteId = rawStyle.paletteId !== undefined ? String(rawStyle.paletteId).trim() : plan.style?.paletteId ?? "royal_gold";
      const mood = rawStyle.mood !== undefined ? String(rawStyle.mood).trim() : plan.style?.mood ?? "reception";
      if (DESIGN_PALETTES.includes(paletteId as DesignPaletteId) && ["day", "reception", "night"].includes(mood)) {
        styleOps.push({ op: "set_style", style: { paletteId, mood } });
      } else {
        styleNote = " (That palette was not recognised, so the style was not changed.)";
      }
    }

    if (rawOps.length === 0 && styleOps.length === 0) {
      return { success: true, mode: "llm", reply: reply + styleNote, appliedOperations: 0, design: null };
    }

    const sanitized: SanitizedOp[] = [];
    for (const raw of rawOps) {
      sanitized.push(sanitizeRawOperation(raw, plan, selection));
    }
    const { operations, skipped, pendingNotes } = buildSafeOperationList(plan, sanitized, selection);
    const allOps: DesignRevisionOperation[] = [...styleOps, ...operations];
    if (allOps.length === 0) {
      const note = skipped.slice(0, 3).join(" ");
      return {
        success: true,
        mode: "llm",
        reply: note ? `${reply}\n\nNo change was saved: ${note}` : reply + styleNote,
        appliedOperations: 0,
        skippedOperations: skipped.slice(0, 5),
        design: null,
      };
    }

    const saved = await DesignService.reviseDesign(input.designId, input.user, allOps, {
      expectedVersion: plan.version,
      label: `AI assistant: ${message.slice(0, 70)}`,
    });
    const notes: string[] = [...pendingNotes, ...skipped];
    const finalReply = notes.length > 0
      ? `${reply}\n\nServer safety check: ${notes.slice(0, 3).join(" ")}`
      : reply + styleNote;
    return {
      success: true,
      mode: "llm",
      reply: finalReply,
      design: saved.design,
      appliedOperations: allOps.length,
      skippedOperations: skipped.slice(0, 5),
    };
  } catch (err: any) {
    if (err instanceof DesignInputError) throw err;
    if (err?.code === "DESIGN_VERSION_CONFLICT" || err?.status === 409) throw err;
    return {
      success: true,
      mode: "unavailable",
      reply: "The AI assistant is temporarily unavailable. You can still edit with drag-and-drop or short commands like \"add a floral arch near the stage\".",
      reason: err?.message || "LLM request failed",
    };
  }
}
