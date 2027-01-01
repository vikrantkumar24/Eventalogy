/**
 * 3D Design Component Catalog (collection `design_components`).
 *
 * Stores official + custom 3D/2D plan components (tables, chairs, stage,
 * truss, LED, lighting, sound, power, sanitation, tents, decor, catering,
 * security, SFX, etc.) so the 3D scene builder can compose richer scenes
 * from backend data instead of hardcoded frontend lists.
 *
 * Separate from `event_design_components` (custom AI-generated components
 * owned by a single user, see design_components_service.ts) and exposed via:
 *   - GET /api/public/components/catalog            (public, active only)
 *   - GET /api/public/components/catalog/:id        (public, active only)
 *   - /api/admin/components                         (admin CRUD)
 *
 * Canonical units are metres. The website maps `geometry.kind` + `params`
 * to three.js primitives (see docs/PLATFORM_V2_API.md §5).
 */

import { db } from "../../config/firebase";
import {
  PlatformApiError,
  asRecord,
  cleanString,
  isAdminUser,
  platformError,
} from "../platform_v2_common";

export const DESIGN_COMPONENTS_COLLECTION = "design_components";

export const DESIGN_COMPONENT_CATEGORIES = [
  "seating",
  "table",
  "stage",
  "truss",
  "lighting",
  "sound",
  "led",
  "power",
  "tent",
  "venue",
  "decor",
  "catering",
  "sanitation",
  "security",
  "av",
  "sfx",
  "photo",
  "registration",
  "barricade",
  "furniture",
  "other",
] as const;
export type DesignComponentCategory = (typeof DESIGN_COMPONENT_CATEGORIES)[number];

export const DESIGN_COMPONENT_LAYERS = [
  "venue",
  "decor",
  "equipment",
  "seating",
  "catering",
  "power",
  "av",
] as const;
export type DesignComponentLayer = (typeof DESIGN_COMPONENT_LAYERS)[number];

export const DESIGN_COMPONENT_GEOMETRY_KINDS = [
  "box",
  "cylinder",
  "round_table",
  "rect_table",
  "chair",
  "sofa",
  "stool",
  "stage",
  "riser",
  "steps",
  "ramp",
  "runway",
  "podium",
  "dance_floor",
  "truss_bar",
  "truss_tower",
  "truss_arch",
  "goalpost",
  "roof",
  "tent",
  "pagoda",
  "shamiana",
  "panel",
  "line_array",
  "speaker",
  "subwoofer",
  "microphone",
  "mixer",
  "monitor",
  "dj_console",
  "light",
  "moving_head",
  "followspot",
  "chandelier",
  "blinder",
  "led_wall",
  "screen",
  "projector",
  "generator",
  "distro",
  "cable_ramp",
  "fuel_bund",
  "toilet",
  "toilet_trailer",
  "handwash",
  "bar",
  "counter",
  "buffet",
  "food_stall",
  "arch",
  "mandap",
  "backdrop",
  "entry_gate",
  "floral",
  "centerpiece",
  "planter",
  "signage",
  "photo_booth",
  "registration_desk",
  "security_gate",
  "security_post",
  "first_aid",
  "green_room",
  "barricade",
  "cooler",
  "fan",
  "heater",
  "sfx",
  "other",
] as const;
export type DesignComponentGeometryKind = (typeof DESIGN_COMPONENT_GEOMETRY_KINDS)[number];

export const DESIGN_COMPONENT_SOURCES = ["official_catalog", "custom"] as const;
export type DesignComponentSource = (typeof DESIGN_COMPONENT_SOURCES)[number];

export interface DesignComponentGeometry {
  kind: DesignComponentGeometryKind;
  params: Record<string, any>;
}

export interface DesignComponentMaterial {
  color: string;
  metalness: number;
  roughness: number;
  opacity: number;
}

export interface DesignComponent {
  componentId: string;
  name: string;
  category: DesignComponentCategory;
  widthM: number;
  depthM: number;
  heightM: number;
  footprintM2: number;
  geometry: DesignComponentGeometry;
  material: DesignComponentMaterial;
  tags: string[];
  layer: DesignComponentLayer;
  has3D: boolean;
  has2D: boolean;
  symbol: string;
  active: boolean;
  version: number;
  source: DesignComponentSource;
  deactivationReason?: string;
  createdAt: string;
  updatedAt: string;
}

/** Component fields accepted on create/update (timestamps + footprint are derived). */
export type DesignComponentInput = Partial<
  Omit<DesignComponent, "componentId" | "footprintM2" | "createdAt" | "updatedAt">
> & {
  componentId?: string;
  footprintM2?: number;
  geometry?: { kind?: string; params?: Record<string, any> } | any;
};

export interface ComponentFieldError {
  field: string;
  message: string;
}

export const DEFAULT_COMPONENT_MATERIAL: DesignComponentMaterial = {
  color: "#c9c2b6",
  metalness: 0,
  roughness: 0.7,
  opacity: 1,
};

const DEFAULT_LAYER_BY_CATEGORY: Record<DesignComponentCategory, DesignComponentLayer> = {
  seating: "seating",
  table: "seating",
  stage: "equipment",
  truss: "equipment",
  lighting: "equipment",
  sound: "av",
  led: "av",
  power: "power",
  tent: "venue",
  venue: "venue",
  decor: "decor",
  catering: "catering",
  sanitation: "venue",
  security: "venue",
  av: "av",
  sfx: "equipment",
  photo: "decor",
  registration: "venue",
  barricade: "venue",
  furniture: "seating",
  other: "decor",
};

/** Default 2D symbol key from the architecture research symbol library (§5). */
const SYMBOL_BY_KIND: Partial<Record<DesignComponentGeometryKind, string>> = {
  box: "SYM-COMPONENT",
  cylinder: "SYM-COMPONENT",
  round_table: "SYM-TABLE-R",
  rect_table: "SYM-TABLE-RECT",
  chair: "SYM-CHAIR",
  sofa: "SYM-SOFA",
  stool: "SYM-CHAIR",
  stage: "SYM-STAGE",
  riser: "SYM-STAGE",
  steps: "SYM-STEP",
  ramp: "SYM-RAMP",
  runway: "SYM-STAGE",
  podium: "SYM-PODIUM",
  dance_floor: "SYM-DANCE",
  truss_bar: "SYM-TRUSS",
  truss_tower: "SYM-TRUSS",
  truss_arch: "SYM-TRUSS",
  goalpost: "SYM-TRUSS",
  roof: "SYM-TRUSS",
  tent: "SYM-TENT",
  pagoda: "SYM-TENT",
  shamiana: "SYM-TENT",
  panel: "SYM-LEDW",
  line_array: "SYM-LINEARR",
  speaker: "SYM-SPKR",
  subwoofer: "SYM-SPKR",
  microphone: "SYM-SPKR",
  mixer: "SYM-FOH",
  monitor: "SYM-SPKR",
  dj_console: "SYM-FOH",
  light: "SYM-LIGHT",
  moving_head: "SYM-LIGHT",
  followspot: "SYM-LIGHT",
  chandelier: "SYM-LIGHT",
  blinder: "SYM-LIGHT",
  led_wall: "SYM-LEDW",
  screen: "SYM-LEDW",
  projector: "SYM-LEDW",
  generator: "SYM-GEN",
  distro: "SYM-GEN",
  cable_ramp: "SYM-CABLE",
  fuel_bund: "SYM-GEN",
  toilet: "SYM-TOILET",
  toilet_trailer: "SYM-TOILET-ADA",
  handwash: "SYM-TOILET",
  bar: "SYM-BAR",
  counter: "SYM-BUFFET",
  buffet: "SYM-BUFFET",
  food_stall: "SYM-KITCHEN",
  arch: "SYM-MANDAP",
  mandap: "SYM-MANDAP",
  backdrop: "SYM-BACKDROP",
  entry_gate: "SYM-DOOR-EXIT",
  floral: "SYM-DECOR",
  centerpiece: "SYM-DECOR",
  planter: "SYM-DECOR",
  signage: "SYM-COMPONENT",
  photo_booth: "SYM-PHOTO",
  registration_desk: "SYM-REGN",
  security_gate: "SYM-WTMD",
  security_post: "SYM-WTMD",
  first_aid: "SYM-FIRST-AID",
  green_room: "SYM-GREEN",
  barricade: "SYM-BARRIER",
  cooler: "SYM-COMPONENT",
  fan: "SYM-COMPONENT",
  heater: "SYM-COMPONENT",
  sfx: "SYM-SFX",
  other: "SYM-COMPONENT",
};

const COMPONENT_ID_PATTERN = /^[a-z0-9][a-z0-9._-]{2,63}$/;
const HEX_COLOR_PATTERN = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i;
const SYMBOL_PATTERN = /^[A-Za-z0-9_.:-]{2,60}$/;

const WIDTH_DEPTH_MIN_M = 0.05;
const WIDTH_DEPTH_MAX_M = 100;
const HEIGHT_MIN_M = 0.02;
const HEIGHT_MAX_M = 60;
const MAX_TAGS = 20;
const MAX_TAG_LENGTH = 40;
const MAX_PARAMS_JSON_CHARS = 4000;

function isPlainObject(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function roundTo(n: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

function toFiniteNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value.trim());
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function normalizeHexColor(value: unknown, fallback: string): string {
  if (typeof value === "string") {
    const raw = value.trim();
    if (HEX_COLOR_PATTERN.test(raw)) {
      const hex = raw.replace(/^#/, "").toLowerCase();
      if (hex.length === 3) {
        return `#${hex[0]}${hex[0]}${hex[1]}${hex[1]}${hex[2]}${hex[2]}`;
      }
      return `#${hex}`;
    }
  }
  return fallback;
}

function toIsoDateString(value: unknown): string {
  if (typeof value === "string" && value.trim()) {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  if (isPlainObject(value)) {
    if (typeof value.toDate === "function") {
      try {
        const d = value.toDate();
        if (d instanceof Date && !Number.isNaN(d.getTime())) return d.toISOString();
      } catch {
        // fall through
      }
    }
    if (typeof value._seconds === "number") {
      const d = new Date(value._seconds * 1000);
      if (!Number.isNaN(d.getTime())) return d.toISOString();
    }
  }
  return "";
}

export function layerForComponentCategory(category: DesignComponentCategory): DesignComponentLayer {
  return DEFAULT_LAYER_BY_CATEGORY[category] || "decor";
}

export function defaultSymbolForGeometryKind(kind: DesignComponentGeometryKind): string {
  return SYMBOL_BY_KIND[kind] || "SYM-COMPONENT";
}

/**
 * Footprint in square metres. Round tables and cylinders use the circle area
 * (π·w/2·d/2); everything else uses the bounding rectangle (w·d).
 */
export function computeFootprintM2(kind: string, widthM: number, depthM: number): number {
  if (kind === "round_table" || kind === "cylinder") {
    return roundTo(Math.PI * (widthM / 2) * (depthM / 2), 3);
  }
  return roundTo(widthM * depthM, 3);
}

function sanitizeParams(value: unknown, path: string, errors: ComponentFieldError[], depth = 0): any {
  if (depth > 4) {
    errors.push({ field: path, message: "params are nested too deeply (max 4 levels)." });
    return undefined;
  }
  if (value === null || typeof value === "string" || typeof value === "boolean") {
    if (typeof value === "string" && value.length > 300) {
      errors.push({ field: path, message: "string params must be at most 300 characters." });
      return undefined;
    }
    return value;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      errors.push({ field: path, message: "numbers in params must be finite." });
      return undefined;
    }
    return value;
  }
  if (Array.isArray(value)) {
    if (value.length > 64) {
      errors.push({ field: path, message: "arrays in params can have at most 64 items." });
      return undefined;
    }
    const out: any[] = [];
    value.forEach((item, index) => {
      const clean = sanitizeParams(item, `${path}[${index}]`, errors, depth + 1);
      if (clean !== undefined) out.push(clean);
    });
    return out;
  }
  if (isPlainObject(value)) {
    const entries = Object.entries(value);
    if (entries.length > 60) {
      errors.push({ field: path, message: "objects in params can have at most 60 keys." });
      return undefined;
    }
    const out: Record<string, any> = {};
    for (const [key, item] of entries) {
      if (!/^[A-Za-z0-9_.-]{1,60}$/.test(key)) {
        errors.push({ field: `${path}.${key}`, message: "invalid param key." });
        continue;
      }
      if (item === undefined) continue;
      const clean = sanitizeParams(item, `${path}.${key}`, errors, depth + 1);
      if (clean !== undefined) out[key] = clean;
    }
    return out;
  }
  errors.push({ field: path, message: "params must contain JSON values only." });
  return undefined;
}

export interface ValidateComponentResult {
  component: DesignComponent | null;
  errors: ComponentFieldError[];
}

/**
 * Validates and normalizes a complete component document candidate.
 * `existing` is only used for immutability checks (componentId) and to
 * preserve createdAt; all business validation lives here.
 */
export function validateComponentInput(
  raw: unknown,
  existing?: Pick<DesignComponent, "componentId" | "createdAt" | "updatedAt"> | null
): ValidateComponentResult {
  const errors: ComponentFieldError[] = [];
  if (!isPlainObject(raw)) {
    return {
      component: null,
      errors: [{ field: "body", message: "Component payload must be a JSON object." }],
    };
  }

  // componentId
  let componentId = "";
  if (raw.componentId === undefined || raw.componentId === null || raw.componentId === "") {
    if (existing) {
      componentId = existing.componentId;
    } else {
      errors.push({
        field: "componentId",
        message: "componentId is required (3-64 chars: lowercase letters, numbers, dots, dashes, underscores).",
      });
    }
  } else if (typeof raw.componentId !== "string") {
    errors.push({ field: "componentId", message: "componentId must be a string." });
  } else {
    componentId = raw.componentId.trim().toLowerCase();
    if (!COMPONENT_ID_PATTERN.test(componentId)) {
      errors.push({
        field: "componentId",
        message: "componentId must be 3-64 chars using lowercase letters, numbers, dots, dashes or underscores.",
      });
    } else if (existing && componentId !== existing.componentId) {
      errors.push({ field: "componentId", message: "componentId cannot be changed." });
    }
  }

  // name
  const name = typeof raw.name === "string" ? raw.name.replace(/\s+/g, " ").trim() : "";
  if (name.length < 2 || name.length > 120) {
    errors.push({ field: "name", message: "name is required (2-120 characters)." });
  }

  // category
  const categoryRaw = typeof raw.category === "string" ? raw.category.trim().toLowerCase() : "";
  const category = (DESIGN_COMPONENT_CATEGORIES as readonly string[]).includes(categoryRaw)
    ? (categoryRaw as DesignComponentCategory)
    : null;
  if (!category) {
    errors.push({
      field: "category",
      message: `category must be one of: ${DESIGN_COMPONENT_CATEGORIES.join(", ")}.`,
    });
  }

  // layer
  let layer: DesignComponentLayer;
  if (raw.layer === undefined || raw.layer === null || raw.layer === "") {
    layer = category ? layerForComponentCategory(category) : "decor";
  } else {
    const layerRaw = typeof raw.layer === "string" ? raw.layer.trim().toLowerCase() : "";
    if ((DESIGN_COMPONENT_LAYERS as readonly string[]).includes(layerRaw)) {
      layer = layerRaw as DesignComponentLayer;
    } else {
      layer = category ? layerForComponentCategory(category) : "decor";
      errors.push({
        field: "layer",
        message: `layer must be one of: ${DESIGN_COMPONENT_LAYERS.join(", ")}.`,
      });
    }
  }

  // dimensions (metres)
  const readDimension = (field: "widthM" | "depthM" | "heightM", min: number, max: number): number => {
    const n = toFiniteNumber(raw[field]);
    if (n === undefined) {
      errors.push({ field, message: `${field} is required and must be a number in metres.` });
      return 0;
    }
    if (n < min || n > max) {
      errors.push({
        field,
        message: `${field} must be between ${min} and ${max} metres (got ${n}).`,
      });
      return 0;
    }
    return roundTo(n, 3);
  };
  const widthM = readDimension("widthM", WIDTH_DEPTH_MIN_M, WIDTH_DEPTH_MAX_M);
  const depthM = readDimension("depthM", WIDTH_DEPTH_MIN_M, WIDTH_DEPTH_MAX_M);
  const heightM = readDimension("heightM", HEIGHT_MIN_M, HEIGHT_MAX_M);

  // geometry
  let geometry: DesignComponentGeometry = { kind: "box", params: {} };
  if (!isPlainObject(raw.geometry)) {
    errors.push({
      field: "geometry",
      message: `geometry is required: { kind, params } with kind one of ${DESIGN_COMPONENT_GEOMETRY_KINDS.join(", ")}.`,
    });
  } else {
    const kindRaw = typeof raw.geometry.kind === "string" ? raw.geometry.kind.trim().toLowerCase() : "";
    const kindValid = (DESIGN_COMPONENT_GEOMETRY_KINDS as readonly string[]).includes(kindRaw);
    if (!kindValid) {
      errors.push({
        field: "geometry.kind",
        message: `geometry.kind must be one of: ${DESIGN_COMPONENT_GEOMETRY_KINDS.join(", ")}.`,
      });
    }
    let params: Record<string, any> = {};
    if (raw.geometry.params !== undefined) {
      if (!isPlainObject(raw.geometry.params)) {
        errors.push({ field: "geometry.params", message: "geometry.params must be an object." });
      } else {
        const sanitized = sanitizeParams(raw.geometry.params, "geometry.params", errors);
        params = isPlainObject(sanitized) ? sanitized : {};
        let serialized = "";
        try {
          serialized = JSON.stringify(params);
        } catch {
          serialized = "";
        }
        if (serialized.length > MAX_PARAMS_JSON_CHARS) {
          errors.push({
            field: "geometry.params",
            message: `geometry.params is too large (max ${MAX_PARAMS_JSON_CHARS} characters serialized).`,
          });
        }
      }
    }
    geometry = { kind: (kindValid ? kindRaw : "box") as DesignComponentGeometryKind, params };
  }

  // material
  let material: DesignComponentMaterial = { ...DEFAULT_COMPONENT_MATERIAL };
  if (raw.material !== undefined) {
    if (!isPlainObject(raw.material)) {
      errors.push({ field: "material", message: "material must be an object." });
    } else {
      let color = DEFAULT_COMPONENT_MATERIAL.color;
      if (raw.material.color !== undefined) {
        if (typeof raw.material.color !== "string" || !HEX_COLOR_PATTERN.test(raw.material.color.trim())) {
          errors.push({ field: "material.color", message: "material.color must be a hex colour like #c9a227." });
        } else {
          color = normalizeHexColor(raw.material.color, color);
        }
      }
      const readUnit = (field: "metalness" | "roughness" | "opacity", fallback: number): number => {
        if (raw.material[field] === undefined) return fallback;
        const n = toFiniteNumber(raw.material[field]);
        if (n === undefined || n < 0 || n > 1) {
          errors.push({ field: `material.${field}`, message: `material.${field} must be a number between 0 and 1.` });
          return fallback;
        }
        return roundTo(n, 3);
      };
      const metalness = readUnit("metalness", DEFAULT_COMPONENT_MATERIAL.metalness);
      const roughness = readUnit("roughness", DEFAULT_COMPONENT_MATERIAL.roughness);
      const opacity = readUnit("opacity", DEFAULT_COMPONENT_MATERIAL.opacity);
      material = { color, metalness, roughness, opacity };
    }
  }

  // tags
  const tags: string[] = [];
  if (raw.tags !== undefined) {
    if (!Array.isArray(raw.tags)) {
      errors.push({ field: "tags", message: "tags must be an array of strings." });
    } else {
      for (const item of raw.tags) {
        if (typeof item !== "string") {
          errors.push({ field: "tags", message: "tags must be an array of strings." });
          break;
        }
        const clean = item.replace(/\s+/g, " ").trim().toLowerCase().slice(0, MAX_TAG_LENGTH);
        if (clean && !tags.includes(clean)) tags.push(clean);
        if (tags.length >= MAX_TAGS) break;
      }
    }
  }

  // symbol
  let symbol = defaultSymbolForGeometryKind(geometry.kind);
  if (raw.symbol !== undefined) {
    if (typeof raw.symbol !== "string" || !SYMBOL_PATTERN.test(raw.symbol.trim())) {
      errors.push({ field: "symbol", message: "symbol must be a 2D icon key (2-60 chars: letters, numbers, _ . : -)." });
    } else {
      symbol = raw.symbol.trim();
    }
  }

  // booleans
  const readBool = (field: "has3D" | "has2D" | "active", fallback: boolean): boolean => {
    if (raw[field] === undefined) return fallback;
    if (typeof raw[field] !== "boolean") {
      errors.push({ field, message: `${field} must be a boolean.` });
      return fallback;
    }
    return raw[field];
  };
  const has3D = readBool("has3D", true);
  const has2D = readBool("has2D", true);
  const active = readBool("active", true);

  // version
  let version = 1;
  if (raw.version !== undefined) {
    const n = toFiniteNumber(raw.version);
    if (n === undefined || !Number.isInteger(n) || n < 1 || n > 100000) {
      errors.push({ field: "version", message: "version must be a positive integer." });
    } else {
      version = n;
    }
  }

  // source
  let source: DesignComponentSource = existing ? "official_catalog" : "custom";
  if (raw.source !== undefined) {
    const sourceRaw = typeof raw.source === "string" ? raw.source.trim() : "";
    if ((DESIGN_COMPONENT_SOURCES as readonly string[]).includes(sourceRaw)) {
      source = sourceRaw as DesignComponentSource;
    } else {
      errors.push({ field: "source", message: "source must be official_catalog or custom." });
    }
  }

  // deactivationReason (kept only while inactive)
  let deactivationReason: string | undefined;
  if (!active) {
    if (raw.deactivationReason !== undefined && typeof raw.deactivationReason !== "string") {
      errors.push({ field: "deactivationReason", message: "deactivationReason must be a string." });
    } else if (typeof raw.deactivationReason === "string" && raw.deactivationReason.trim()) {
      deactivationReason = raw.deactivationReason.trim().slice(0, 200);
    }
  }

  if (errors.length > 0) {
    return { component: null, errors };
  }

  const nowIso = new Date().toISOString();
  const component: DesignComponent = {
    componentId,
    name,
    category: category as DesignComponentCategory,
    widthM,
    depthM,
    heightM,
    footprintM2: computeFootprintM2(geometry.kind, widthM, depthM),
    geometry,
    material,
    tags,
    layer,
    has3D,
    has2D,
    symbol,
    active,
    version,
    source,
    createdAt: existing?.createdAt || nowIso,
    updatedAt: existing?.updatedAt || nowIso,
  };
  if (deactivationReason) component.deactivationReason = deactivationReason;
  return { component, errors: [] };
}

/**
 * Best-effort normalization of a stored Firestore document for API output.
 * Never throws on legacy/partial rows.
 */
export function normalizeStoredComponent(id: string, data: unknown): DesignComponent {
  const raw = asRecord(data);
  const componentId = cleanString(raw.componentId, 80) || cleanString(id, 80) || "unknown";
  const categoryRaw = cleanString(raw.category, 40).toLowerCase();
  const category = (DESIGN_COMPONENT_CATEGORIES as readonly string[]).includes(categoryRaw)
    ? (categoryRaw as DesignComponentCategory)
    : "other";
  const layerRaw = cleanString(raw.layer, 40).toLowerCase();
  const layer = (DESIGN_COMPONENT_LAYERS as readonly string[]).includes(layerRaw)
    ? (layerRaw as DesignComponentLayer)
    : layerForComponentCategory(category);
  const geoRaw = asRecord(raw.geometry);
  const kindRaw = cleanString(geoRaw.kind, 40).toLowerCase();
  const kind = (DESIGN_COMPONENT_GEOMETRY_KINDS as readonly string[]).includes(kindRaw)
    ? (kindRaw as DesignComponentGeometryKind)
    : "box";
  const widthM = roundTo(Math.max(toFiniteNumber(raw.widthM) ?? 1, 0.001), 3);
  const depthM = roundTo(Math.max(toFiniteNumber(raw.depthM) ?? 1, 0.001), 3);
  const heightM = roundTo(Math.max(toFiniteNumber(raw.heightM) ?? 1, 0.001), 3);
  const matRaw = asRecord(raw.material);
  const material: DesignComponentMaterial = {
    color: normalizeHexColor(matRaw.color, DEFAULT_COMPONENT_MATERIAL.color),
    metalness: Math.min(1, Math.max(0, toFiniteNumber(matRaw.metalness) ?? 0)),
    roughness: Math.min(1, Math.max(0, toFiniteNumber(matRaw.roughness) ?? DEFAULT_COMPONENT_MATERIAL.roughness)),
    opacity: Math.min(1, Math.max(0.05, toFiniteNumber(matRaw.opacity) ?? 1)),
  };
  const tags = Array.isArray(raw.tags)
    ? Array.from(
        new Set(
          raw.tags
            .filter((t: unknown) => typeof t === "string")
            .map((t: string) => t.replace(/\s+/g, " ").trim().toLowerCase())
            .filter(Boolean)
            .slice(0, MAX_TAGS)
        )
      )
    : [];
  const storedFootprint = toFiniteNumber(raw.footprintM2);
  const footprintM2 =
    storedFootprint !== undefined && storedFootprint > 0
      ? roundTo(storedFootprint, 3)
      : computeFootprintM2(kind, widthM, depthM);
  const active = raw.active !== false;
  const sourceRaw = cleanString(raw.source, 40);
  const source = (DESIGN_COMPONENT_SOURCES as readonly string[]).includes(sourceRaw)
    ? (sourceRaw as DesignComponentSource)
    : "official_catalog";
  const versionNum = toFiniteNumber(raw.version);
  const version = versionNum && Number.isInteger(versionNum) && versionNum >= 1 ? versionNum : 1;
  const symbol =
    typeof raw.symbol === "string" && raw.symbol.trim()
      ? raw.symbol.trim()
      : defaultSymbolForGeometryKind(kind);

  const component: DesignComponent = {
    componentId,
    name: cleanString(raw.name, 120) || componentId,
    category,
    widthM,
    depthM,
    heightM,
    footprintM2,
    geometry: { kind, params: isPlainObject(geoRaw.params) ? geoRaw.params : {} },
    material,
    tags,
    layer,
    has3D: raw.has3D !== false,
    has2D: raw.has2D !== false,
    symbol,
    active,
    version,
    source,
    createdAt: toIsoDateString(raw.createdAt) || new Date(0).toISOString(),
    updatedAt: toIsoDateString(raw.updatedAt) || toIsoDateString(raw.createdAt) || new Date(0).toISOString(),
  };
  if (!active && typeof raw.deactivationReason === "string" && raw.deactivationReason.trim()) {
    component.deactivationReason = raw.deactivationReason.trim().slice(0, 200);
  }
  return component;
}

function validationError(errors: ComponentFieldError[]): PlatformApiError {
  const summary = errors
    .slice(0, 3)
    .map((e) => `${e.field}: ${e.message}`)
    .join(" ");
  return platformError(
    `Invalid component: ${summary}`,
    400,
    "COMPONENT_VALIDATION_FAILED",
    { errors }
  );
}

export interface CatalogQueryOptions {
  category?: string;
  q?: string;
  limit?: number | string;
  includeInactive?: boolean;
}

export interface CatalogListResult {
  components: DesignComponent[];
  total: number;
  categories: string[];
}

function parseLimit(value: unknown, fallback = 200, max = 500): number {
  const n = toFiniteNumber(value);
  if (n === undefined) return fallback;
  const int = Math.floor(n);
  if (int < 1) return fallback;
  return Math.min(int, max);
}

function sortComponents(components: DesignComponent[]): DesignComponent[] {
  const order = (c: DesignComponent) => {
    const idx = (DESIGN_COMPONENT_CATEGORIES as readonly string[]).indexOf(c.category);
    return idx === -1 ? DESIGN_COMPONENT_CATEGORIES.length : idx;
  };
  return [...components].sort((a, b) => {
    const cat = order(a) - order(b);
    if (cat !== 0) return cat;
    const nameCmp = a.name.localeCompare(b.name);
    if (nameCmp !== 0) return nameCmp;
    return a.componentId.localeCompare(b.componentId);
  });
}

function matchesQuery(component: DesignComponent, q: string): boolean {
  if (!q) return true;
  const needle = q.toLowerCase();
  if (
    component.name.toLowerCase().includes(needle) ||
    component.componentId.toLowerCase().includes(needle) ||
    component.category.toLowerCase().includes(needle) ||
    component.geometry.kind.toLowerCase().includes(needle) ||
    component.symbol.toLowerCase().includes(needle)
  ) {
    return true;
  }
  return component.tags.some((tag) => tag.includes(needle));
}

function toCatalogResult(
  docs: Array<{ id: string; data: unknown }>,
  options: CatalogQueryOptions
): CatalogListResult {
  const components = docs.map((d) => normalizeStoredComponent(d.id, d.data));
  const categorySet = new Set<string>(components.filter((c) => c.active).map((c) => c.category));
  const categories = DESIGN_COMPONENT_CATEGORIES.filter((cat) => categorySet.has(cat));

  const includeInactive = options.includeInactive === true;
  const categoryFilter = typeof options.category === "string" ? options.category.trim().toLowerCase() : "";
  const q = typeof options.q === "string" ? options.q.trim().toLowerCase() : "";

  const filtered = components.filter((c) => {
    if (!includeInactive && !c.active) return false;
    if (categoryFilter && c.category !== categoryFilter) return false;
    if (!matchesQuery(c, q)) return false;
    return true;
  });

  const sorted = sortComponents(filtered);
  const limit = parseLimit(options.limit, 200, 500);
  return {
    components: sorted.slice(0, limit),
    total: sorted.length,
    categories,
  };
}

/**
 * Public catalog listing: ALWAYS active only (`includeInactive` is ignored here;
 * admin listing uses listComponentsForAdmin).
 */
export async function listCatalogComponents(
  options: CatalogQueryOptions = {}
): Promise<CatalogListResult> {
  const snap = await db
    .collection(DESIGN_COMPONENTS_COLLECTION)
    .where("active", "==", true)
    .get();
  const docs: Array<{ id: string; data: unknown }> = [];
  snap.forEach((doc: any) => docs.push({ id: doc.id, data: doc.data() }));
  return toCatalogResult(docs, { ...options, includeInactive: false });
}

/** Public single component: returns null when missing or inactive. */
export async function getCatalogComponent(componentId: string): Promise<DesignComponent | null> {
  const id = cleanString(componentId, 80).toLowerCase();
  if (!id) return null;
  const snap = await db.collection(DESIGN_COMPONENTS_COLLECTION).doc(id).get();
  if (!snap.exists) return null;
  const component = normalizeStoredComponent(snap.id, snap.data());
  if (!component.active) return null;
  return component;
}

/** Admin listing: includes inactive components unless `includeInactive:false`. */
export async function listComponentsForAdmin(
  options: CatalogQueryOptions = {}
): Promise<CatalogListResult> {
  const snap = await db.collection(DESIGN_COMPONENTS_COLLECTION).get();
  const docs: Array<{ id: string; data: unknown }> = [];
  snap.forEach((doc: any) => docs.push({ id: doc.id, data: doc.data() }));
  return toCatalogResult(docs, { ...options, includeInactive: options.includeInactive !== false });
}

export async function getComponentForAdmin(componentId: string): Promise<DesignComponent | null> {
  const id = cleanString(componentId, 80).toLowerCase();
  if (!id) return null;
  const snap = await db.collection(DESIGN_COMPONENTS_COLLECTION).doc(id).get();
  if (!snap.exists) return null;
  return normalizeStoredComponent(snap.id, snap.data());
}

export async function createComponent(input: unknown): Promise<DesignComponent> {
  const raw = isPlainObject(input) ? { ...input } : input;
  if (isPlainObject(raw) && raw.source === undefined) raw.source = "custom";
  const { component, errors } = validateComponentInput(raw, null);
  if (!component || errors.length > 0) throw validationError(errors);
  const ref = db.collection(DESIGN_COMPONENTS_COLLECTION).doc(component.componentId);
  const existing = await ref.get();
  if (existing.exists) {
    throw platformError(`Component "${component.componentId}" already exists.`, 409, "COMPONENT_EXISTS");
  }
  const now = new Date().toISOString();
  const doc: DesignComponent = { ...component, createdAt: now, updatedAt: now };
  await ref.set(doc);
  return doc;
}

const UPDATABLE_FIELDS = [
  "name",
  "category",
  "layer",
  "widthM",
  "depthM",
  "heightM",
  "geometry",
  "material",
  "tags",
  "symbol",
  "has3D",
  "has2D",
  "active",
  "version",
  "source",
  "deactivationReason",
] as const;

export async function updateComponent(componentId: string, patchInput: unknown): Promise<DesignComponent> {
  const id = cleanString(componentId, 80).toLowerCase();
  const ref = db.collection(DESIGN_COMPONENTS_COLLECTION).doc(id);
  const snap = await ref.get();
  if (!snap.exists) {
    throw platformError(`Component "${id}" was not found.`, 404, "COMPONENT_NOT_FOUND");
  }
  const existing = normalizeStoredComponent(snap.id, snap.data());
  if (!isPlainObject(patchInput)) {
    throw validationError([{ field: "body", message: "Update payload must be a JSON object." }]);
  }
  const patch = patchInput as Record<string, any>;
  const candidate: Record<string, any> = {
    componentId: existing.componentId,
    name: existing.name,
    category: existing.category,
    layer: existing.layer,
    widthM: existing.widthM,
    depthM: existing.depthM,
    heightM: existing.heightM,
    geometry: existing.geometry,
    material: existing.material,
    tags: existing.tags,
    symbol: existing.symbol,
    has3D: existing.has3D,
    has2D: existing.has2D,
    active: existing.active,
    version: patch.version !== undefined ? patch.version : existing.version + 1,
    source: existing.source,
    deactivationReason: existing.deactivationReason,
  };
  for (const field of UPDATABLE_FIELDS) {
    if (patch[field] !== undefined) candidate[field] = patch[field];
  }
  if (patch.componentId !== undefined) candidate.componentId = patch.componentId;
  if (isPlainObject(patch.material)) {
    candidate.material = { ...existing.material, ...patch.material };
  }
  if (candidate.active === true) delete candidate.deactivationReason;

  const { component, errors } = validateComponentInput(candidate, existing);
  if (!component || errors.length > 0) throw validationError(errors);
  const updated: DesignComponent = {
    ...component,
    createdAt: existing.createdAt,
    updatedAt: new Date().toISOString(),
  };
  await ref.set(updated);
  return updated;
}

/**
 * Soft-deactivates a component (never hard-deletes; placements in existing
 * designs and historical BOMs keep resolving). Sets `active:false` plus a
 * `deactivationReason`.
 */
export async function deactivateComponent(
  componentId: string,
  reason?: string
): Promise<DesignComponent> {
  const id = cleanString(componentId, 80).toLowerCase();
  const ref = db.collection(DESIGN_COMPONENTS_COLLECTION).doc(id);
  const snap = await ref.get();
  if (!snap.exists) {
    throw platformError(`Component "${id}" was not found.`, 404, "COMPONENT_NOT_FOUND");
  }
  const existing = normalizeStoredComponent(snap.id, snap.data());
  const cleanReason = cleanString(reason, 200) || existing.deactivationReason || "deactivated_by_admin";
  const updated: DesignComponent = {
    ...existing,
    active: false,
    deactivationReason: cleanReason,
    updatedAt: new Date().toISOString(),
  };
  await ref.set(updated);
  return updated;
}

/** Admin auth helper shared by the admin component router. */
export function assertAdminUser(user: any): void {
  if (!user) {
    throw platformError("Authentication required.", 401, "UNAUTHORIZED");
  }
  if (!isAdminUser(user)) {
    throw platformError("Admin access required.", 403, "ADMIN_REQUIRED");
  }
}
