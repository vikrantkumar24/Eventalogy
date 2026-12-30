/**
 * Phase 5B: AI-generated custom components from reference images.
 *
 * One OpenRouter vision call returns a strict parametric 3D spec composed of
 * simple primitives. The spec is validated, stored in the owner's private
 * component library and rendered in the browser. These are planning-only
 * visuals (never priced or added to the BOM).
 */

import sharp from "sharp";
import { db } from "../../config/firebase";
import { getLLMProvider } from "../../llm/provider";
import { consumeAiQuota } from "./design_ai_plan_service";
import { DesignInputError } from "./design_types";

const COMPONENTS = "event_design_components";
const MAX_REFERENCE_IMAGES = 3;
const MAX_PARTS = 28;
const MAX_RAW_IMAGE_BYTES = 1_500_000;

export const COMPONENT_SHAPES = ["box", "cylinder", "sphere", "cone", "torus"] as const;
export type ComponentShape = (typeof COMPONENT_SHAPES)[number];

export const COMPONENT_CATEGORIES = [
  "Seating",
  "Tables",
  "Decor",
  "Lighting",
  "Stage",
  "Catering",
  "Other",
] as const;
export type ComponentCategory = (typeof COMPONENT_CATEGORIES)[number];

export interface CustomComponentPart {
  shape: ComponentShape;
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  rotation: [number, number, number];
  color: string;
  metalness: number;
  roughness: number;
  opacity: number;
}

export interface CustomComponentSpec {
  version: 1;
  parts: CustomComponentPart[];
}

export interface StoredCustomComponent {
  componentId: string;
  ownerId: string;
  name: string;
  description: string;
  category: ComponentCategory;
  layer: string;
  widthM: number;
  depthM: number;
  heightM: number;
  spec: CustomComponentSpec;
  source: "ai";
  mode: "vision";
  referenceImageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ParsedComponent {
  reply: string;
  name: string;
  category: ComponentCategory;
  description: string;
  widthM: number;
  depthM: number;
  heightM: number;
  parts: CustomComponentPart[];
}

const FALLBACK_COLORS = ["#d6b25e", "#f3e8d4", "#8a5a3c", "#4a3b2f", "#c75b6e", "#6d8f76", "#d9d2c3", "#9a7b4f"];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

function finiteNumber(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function cleanString(value: unknown, maxLen: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, maxLen) : "";
}

function normalizeHex(value: unknown, fallback: string): string {
  if (typeof value === "string") {
    const raw = value.trim();
    const long = /^#?([0-9a-f]{6})$/i.exec(raw);
    if (long) return `#${long[1].toLowerCase()}`;
    const short = /^#?([0-9a-f]{3})$/i.exec(raw);
    if (short) {
      const [r, g, b] = short[1].toLowerCase();
      return `#${r}${r}${g}${g}${b}${b}`;
    }
  }
  return fallback;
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

function normalizeCategory(value: unknown): ComponentCategory {
  const raw = cleanString(value, 40).toLowerCase();
  const match = COMPONENT_CATEGORIES.find((c) => c.toLowerCase() === raw);
  return match || "Other";
}

export function layerForCategory(category: ComponentCategory): string {
  if (category === "Seating" || category === "Tables") return "seating";
  if (category === "Lighting") return "equipment";
  if (category === "Stage") return "stage";
  if (category === "Catering") return "catering";
  return "decor";
}

/**
 * Validates and normalizes a raw AI component response into a safe parametric spec.
 * Parts are lifted so nothing sits below the floor and re-centered on the footprint.
 */
export function parseComponentResponse(text: string): ParsedComponent | null {
  const parsed = parseJsonLoose(text);
  if (!parsed) return null;
  const rawParts = Array.isArray(parsed.parts) ? parsed.parts.slice(0, MAX_PARTS) : [];
  const parts: CustomComponentPart[] = [];
  rawParts.forEach((raw: any, index: number) => {
    if (!raw || typeof raw !== "object") return;
    const shape = String(raw.shape || "").trim().toLowerCase();
    if (!(COMPONENT_SHAPES as readonly string[]).includes(shape)) return;
    const width = clamp(finiteNumber(raw.width, 0.1), 0.03, 15);
    const height = clamp(finiteNumber(raw.height, 0.1), 0.03, 15);
    const depth = clamp(finiteNumber(raw.depth, 0.1), 0.03, 15);
    const x = clamp(finiteNumber(raw.x, 0), -15, 15);
    const y = clamp(finiteNumber(raw.y, height / 2), -2, 15);
    const z = clamp(finiteNumber(raw.z, 0), -15, 15);
    let r: [number, number, number] = [0, 0, 0];
    const rawRot = raw.rotation;
    if (Array.isArray(rawRot)) {
      r = [
        clamp(finiteNumber(rawRot[0], 0), -360, 360),
        clamp(finiteNumber(rawRot[1], 0), -360, 360),
        clamp(finiteNumber(rawRot[2], 0), -360, 360),
      ];
    }
    const color = normalizeHex(raw.color, FALLBACK_COLORS[index % FALLBACK_COLORS.length]);
    const metalness = clamp(finiteNumber(raw.metalness, 0), 0, 1);
    const roughness = clamp(finiteNumber(raw.roughness, 0.65), 0.05, 1);
    const opacity = clamp(finiteNumber(raw.opacity, 1), 0.25, 1);
    parts.push({
      shape: shape as ComponentShape,
      x,
      y,
      z,
      width: round2(width),
      height: round2(height),
      depth: round2(depth),
      rotation: [round2(r[0]), round2(r[1]), round2(r[2])],
      color,
      metalness: round2(metalness),
      roughness: round2(roughness),
      opacity: round2(opacity),
    });
  });
  if (parts.length === 0) return null;

  // Lift so the lowest part touches the floor, then center the footprint on x/z.
  let minY = Infinity;
  for (const p of parts) minY = Math.min(minY, p.y - p.height / 2);
  if (minY < 0) {
    for (const p of parts) p.y = round2(p.y - minY);
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let maxTop = 0;
  for (const p of parts) {
    minX = Math.min(minX, p.x - p.width / 2);
    maxX = Math.max(maxX, p.x + p.width / 2);
    minZ = Math.min(minZ, p.z - p.depth / 2);
    maxZ = Math.max(maxZ, p.z + p.depth / 2);
    maxTop = Math.max(maxTop, p.y + p.height / 2);
  }
  const centerX = (minX + maxX) / 2;
  const centerZ = (minZ + maxZ) / 2;
  for (const p of parts) {
    p.x = round2(p.x - centerX);
    p.z = round2(p.z - centerZ);
  }
  const boundsW = Math.max(0.05, maxX - minX);
  const boundsD = Math.max(0.05, maxZ - minZ);
  const boundsH = Math.max(0.05, maxTop);
  const aiW = finiteNumber(parsed.widthM, NaN);
  const aiD = finiteNumber(parsed.depthM, NaN);
  const aiH = finiteNumber(parsed.heightM, NaN);
  const widthM = round2(clamp(Number.isFinite(aiW) && aiW >= boundsW * 0.9 ? aiW : boundsW, 0.2, 20));
  const depthM = round2(clamp(Number.isFinite(aiD) && aiD >= boundsD * 0.9 ? aiD : boundsD, 0.2, 20));
  const heightM = round2(clamp(Number.isFinite(aiH) && aiH >= boundsH * 0.9 ? aiH : boundsH, 0.15, 20));

  const name = cleanString(parsed.name, 60) || "Custom component";
  const category = normalizeCategory(parsed.category);
  const description = cleanString(parsed.description, 220) || `${category} custom component (AI estimate).`;
  const reply = cleanString(parsed.reply, 500) || `Created "${name}" and saved it to your custom components.`;
  return { reply, name, category, description, widthM, depthM, heightM, parts };
}

function buildComponentSystemPrompt(): string {
  return [
    "You are Eventalogy's custom 3D component designer inside an event planning 3D Studio.",
    "Build a stylized parametric 3D component from the user's prompt and 1-3 reference images.",
    "Use ONLY simple primitives: box, cylinder, sphere, cone, torus.",
    "Coordinates are in metres: x = left(-) to right(+), y = up from floor, z = back(-) to front(+) toward the viewer. x/y/z is the centre of each part. A part sitting on the floor has y = height/2.",
    "Keep every part inside the overall widthM x depthM x heightM footprint. Use 4-24 parts for recognisable furniture/decor, fewer for simple items.",
    "Scene style: clean event-furniture planning model with tasteful matching colours (#rrggbb). No people, text, logos or brand names.",
    "If the user gives measurements, respect them. Otherwise estimate realistic dimensions (sofa ~2.2 x 0.9 x 0.85m, chair ~0.6 x 0.6 x 0.9m, arch ~4 x 1 x 3.2m, table ~1.8 x 1.8 x 0.75m).",
    "Never mention prices, bookings or safety certification.",
    "Return strict JSON only, no markdown fences and no prose outside JSON:",
    '{"reply": string (short 1-2 sentences, no markdown), "name": string (max 60 chars), "category": "Seating"|"Tables"|"Decor"|"Lighting"|"Stage"|"Catering"|"Other", "description": string (max 120 chars), "widthM": number, "depthM": number, "heightM": number, "parts": [{"shape": "box"|"cylinder"|"sphere"|"cone"|"torus", "x": number, "y": number, "z": number, "width": number, "height": number, "depth": number, "rotation"?: [xDeg,yDeg,zDeg], "color": "#rrggbb", "metalness"?: 0..1, "roughness"?: 0..1, "opacity"?: 0.25..1}]}',
    "For box use width/height/depth. For cylinder/cone width is the diameter along x and depth along z (keep equal), height is vertical. For sphere width/height/depth are diameters. For torus width/height are ring diameter and depth is tube thickness.",
  ].join("\n");
}

function decodeReferenceImage(raw: unknown): Buffer | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value) return null;
  let base64 = "";
  const dataUrl = /^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(value);
  if (dataUrl) base64 = dataUrl[1];
  else if (/^[A-Za-z0-9+/=\s]+$/.test(value)) base64 = value;
  if (!base64) return null;
  try {
    const buffer = Buffer.from(base64.replace(/\s+/g, ""), "base64");
    if (buffer.length === 0 || buffer.length > MAX_RAW_IMAGE_BYTES) return null;
    return buffer;
  } catch {
    return null;
  }
}

async function prepareReferenceImages(rawImages: unknown): Promise<string[]> {
  if (!Array.isArray(rawImages)) return [];
  if (rawImages.length > MAX_REFERENCE_IMAGES) {
    throw new DesignInputError(
      `Attach up to ${MAX_REFERENCE_IMAGES} reference images.`,
      "COMPONENT_TOO_MANY_IMAGES",
      400
    );
  }
  const out: string[] = [];
  for (const raw of rawImages) {
    const buffer = decodeReferenceImage(raw);
    if (!buffer) continue;
    try {
      await sharp(buffer, { failOn: "error", limitInputPixels: 30_000_000 }).metadata();
      const resized = await sharp(buffer, { failOn: "error", limitInputPixels: 30_000_000 })
        .rotate()
        .flatten({ background: "#ffffff" })
        .resize({ width: 512, height: 512, fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 72, mozjpeg: true })
        .toBuffer();
      out.push(`data:image/jpeg;base64,${resized.toString("base64")}`);
    } catch {
      // Skip unreadable image; other references may still work.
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

export interface ComponentGenerationInput {
  prompt?: unknown;
  images?: unknown;
  widthM?: unknown;
  depthM?: unknown;
  heightM?: unknown;
}

export interface ComponentGenerationResult {
  success: true;
  mode: "vision" | "unavailable";
  reply: string;
  reason?: string;
  component?: StoredCustomComponent;
}

export async function generateCustomComponent(
  user: { uid: string; role?: string },
  input: ComponentGenerationInput
): Promise<ComponentGenerationResult> {
  const prompt = cleanString(input?.prompt, 600) || "Create a custom event component inspired by these reference images.";
  const images = await prepareReferenceImages(input?.images);
  if (images.length === 0) {
    throw new DesignInputError(
      "Attach 1-3 clear JPEG, PNG or WebP reference images to create a custom component.",
      "COMPONENT_REFERENCE_REQUIRED",
      400
    );
  }
  const requestedDims = {
    widthM: Number(input?.widthM),
    depthM: Number(input?.depthM),
    heightM: Number(input?.heightM),
  };
  const hasRequestedDims =
    Object.values(requestedDims).every((n) => Number.isFinite(n) && n >= 0.2 && n <= 20);

  const hasKey = Boolean(
    (process.env.OPENROUTER_API_KEY || "").trim() || (process.env.GEMINI_API_KEY || "").trim()
  );
  if (!hasKey) {
    return {
      success: true,
      mode: "unavailable",
      reply: "Custom component AI is not configured on the server right now.",
      reason: "AI provider not configured.",
    };
  }
  await consumeAiQuota(user.uid);

  let parsed: ParsedComponent | null = null;
  try {
    const llm = getLLMProvider({ role: "chat", temperature: 0.3, maxTokens: 1800 });
    const textPayload = {
      prompt,
      ...(hasRequestedDims
        ? {
            requestedDimensionsMetres: {
              widthM: round2(requestedDims.widthM),
              depthM: round2(requestedDims.depthM),
              heightM: round2(requestedDims.heightM),
            },
          }
        : {}),
    };
    const response: any = await withTimeout(
      llm.invoke([
        { role: "system", content: buildComponentSystemPrompt() },
        {
          role: "user",
          content: [
            { type: "text", text: JSON.stringify(textPayload) },
            ...images.map((url) => ({ type: "image_url", image_url: { url } })),
          ],
        },
      ]),
      45000
    );
    const text = (() => {
      const r = response as any;
      if (typeof r?.content === "string") return r.content;
      if (Array.isArray(r?.content)) {
        return r.content
          .map((part: any) => (typeof part === "string" ? part : typeof part?.text === "string" ? part.text : ""))
          .join("\n");
      }
      if (typeof r?.text === "string") return r.text;
      return "";
    })();
    parsed = parseComponentResponse(text);
  } catch (err: any) {
    return {
      success: true,
      mode: "unavailable",
      reply:
        err?.message === "AI request timed out"
          ? "The component designer timed out. Try again with a shorter request."
          : "The component designer is temporarily unavailable. Try again in a moment.",
      reason: err?.message || "provider error",
    };
  }
  if (!parsed) {
    return {
      success: true,
      mode: "unavailable",
      reply: "The AI could not turn those references into a safe 3D component. Try clearer photos or a simpler description.",
      reason: "Invalid component response.",
    };
  }

  // If the caller supplied exact dimensions, scale the parts to fit them.
  if (hasRequestedDims) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    let maxY = 0;
    for (const p of parsed.parts) {
      minX = Math.min(minX, p.x - p.width / 2);
      maxX = Math.max(maxX, p.x + p.width / 2);
      minZ = Math.min(minZ, p.z - p.depth / 2);
      maxZ = Math.max(maxZ, p.z + p.depth / 2);
      maxY = Math.max(maxY, p.y + p.height / 2);
    }
    const sx = requestedDims.widthM / Math.max(0.05, maxX - minX);
    const sz = requestedDims.depthM / Math.max(0.05, maxZ - minZ);
    const sy = requestedDims.heightM / Math.max(0.05, maxY);
    for (const p of parsed.parts) {
      p.x = round2(p.x * sx);
      p.z = round2(p.z * sz);
      p.y = round2(p.y * sy);
      p.width = round2(p.width * sx);
      p.depth = round2(p.depth * sz);
      p.height = round2(p.height * sy);
    }
    parsed.widthM = round2(requestedDims.widthM);
    parsed.depthM = round2(requestedDims.depthM);
    parsed.heightM = round2(requestedDims.heightM);
  }

  const docRef = db.collection(COMPONENTS).doc();
  const componentId = docRef.id;
  const now = new Date().toISOString();
  const component: StoredCustomComponent = {
    componentId,
    ownerId: user.uid,
    name: parsed.name,
    description: parsed.description,
    category: parsed.category,
    layer: layerForCategory(parsed.category),
    widthM: parsed.widthM,
    depthM: parsed.depthM,
    heightM: parsed.heightM,
    spec: { version: 1, parts: parsed.parts },
    source: "ai",
    mode: "vision",
    referenceImageCount: images.length,
    createdAt: now,
    updatedAt: now,
  };
  await docRef.set(JSON.parse(JSON.stringify(component)));
  return {
    success: true,
    mode: "vision",
    reply: parsed.reply,
    component,
  };
}

export async function listCustomComponents(ownerId: string): Promise<StoredCustomComponent[]> {
  if (!ownerId) return [];
  const snap = await db.collection(COMPONENTS).where("ownerId", "==", ownerId).limit(100).get();
  const items: StoredCustomComponent[] = [];
  snap.forEach((doc: any) => {
    const data = doc.data() as StoredCustomComponent;
    items.push({ ...data, componentId: doc.id || data.componentId });
  });
  return items.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
}

export async function deleteCustomComponent(
  componentId: string,
  user: { uid: string; role?: string }
): Promise<{ componentId: string }> {
  if (!componentId) throw new DesignInputError("Component was not found.", "COMPONENT_NOT_FOUND", 404);
  const ref = db.collection(COMPONENTS).doc(componentId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw new DesignInputError("Component was not found.", "COMPONENT_NOT_FOUND", 404);
  }
  const data = snap.data() as StoredCustomComponent;
  if (data.ownerId !== user.uid && user.role !== "admin") {
    throw new DesignInputError("You do not have access to this component.", "COMPONENT_FORBIDDEN", 403);
  }
  await ref.delete();
  return { componentId };
}
