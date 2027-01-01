import type { EquipmentItem } from "./equipment_catalog";

export type CanonicalEventType =
  | "wedding"
  | "corporate_conference"
  | "birthday"
  | "concert_festival"
  | "campus_event";

export type DesignObjectLayer =
  | "stage"
  | "seating"
  | "foh"
  | "circulation"
  | "decor"
  | "catering"
  | "equipment"
  | "power"
  | "rigging"
  | "annotation";

export type DesignObjectSource = "solver" | "catalog" | "client" | "assumption" | "user";

export interface DesignExitInput {
  id?: string;
  label?: string;
  wall?: "north" | "south" | "east" | "west";
  positionM?: number;
  widthM?: number;
}

export interface DesignRoomNotch {
  widthM: number;
  depthM: number;
}

export interface DesignRoomPoint {
  x: number;
  y: number;
}

export interface DesignRoomSpace {
  id: string;
  label: string;
  kind: "indoor" | "outdoor";
  points: DesignRoomPoint[];
  ceilingHeightM?: number | null;
}

export interface DesignRoomInput {
  lengthM: number;
  widthM: number;
  ceilingHeightM?: number;
  /** True for open ground / open-sky venues: no ceiling limit applies. */
  openSky?: boolean;
  /** "l_shape" cuts a rectangular notch out of the north-east corner; "custom" uses spaces[]. */
  shape?: "rect" | "l_shape" | "custom";
  /** Optional dimension-based notch for L-shaped rooms (no photo guessing). */
  notch?: DesignRoomNotch;
  /** Dot-to-dot straight-line spaces for custom rooms (first space is the primary auto-layout space). */
  spaces?: Array<{
    id?: string;
    label?: string;
    kind?: "indoor" | "outdoor";
    points?: Array<{ x: number; y: number }>;
    ceilingHeightM?: number;
  }>;
  exits?: DesignExitInput[];
  source?: string;
  /** 2-4 photo references for the draft estimate step (not measurements). */
  photos?: string[];
}

export interface DesignPlanRequest {
  eventType: string;
  guestCount: number;
  layoutMode?: string;
  room: DesignRoomInput;
  venueId?: string;
  venueName?: string;
  eventTitle?: string;
  stageRequired?: boolean;
  eventsDateStr?: string;
  venueExits?: DesignExitInput[];
  /** Optional admin equipment library snapshot used to ground dimensions/prices. */
  equipmentLibrary?: EquipmentItem[];
  /** Optional planner hints (e.g. "dance floor", "bar", "registration", "tent"). */
  mustHaves?: string[];
  services?: string[];
  /** Optional venue kind hint: indoor, lawn, open_ground, hangar, marquee, terrace. */
  venueKind?: string;
}

export interface DesignObject {
  id: string;
  type: string;
  label: string;
  layer: DesignObjectLayer;
  shape: "rect" | "circle";
  x: number; // center X in metres (top-left origin of room)
  y: number; // center Y in metres
  width: number; // bounding width X in metres
  depth: number; // bounding depth Y in metres
  rotation?: number;
  heightM?: number;
  locked?: boolean;
  equipmentId?: string;
  source: DesignObjectSource;
  metadata?: Record<string, any>;
}

export interface DesignBomLine {
  itemType: string;
  label: string;
  quantity: number;
  unit: string;
  unitPricePaise: number | null;
  lineTotalPaise: number | null;
  pricingStatus: "catalog_priced" | "missing_catalog_price" | "solver_estimate_not_priced";
  equipmentId?: string;
  vendorId?: string | null;
  source: "catalog" | "solver";
}

export interface DesignExit {
  id: string;
  label: string;
  wall: "north" | "south" | "east" | "west";
  positionM: number;
  widthM: number;
  clearanceZone: DesignRect;
  source: "venue" | "assumed";
}

export interface DesignRect {
  x: number;
  y: number;
  width: number;
  depth: number;
}

export interface DesignAisle extends DesignRect {
  id: string;
  label: string;
  type: "center_aisle" | "side_aisle" | "perimeter_aisle" | "cross_aisle" | "service_aisle";
  widthM: number;
}

export interface DesignIssue {
  code: string;
  severity: "error" | "warning";
  message: string;
  objectIds?: string[];
}

export interface DesignValidation {
  passed: boolean;
  issues: DesignIssue[];
  errorCount: number;
  warningCount: number;
}

export const DESIGN_PALETTES = [
  "royal_gold",
  "pastel_blush",
  "emerald_gold",
  "midnight_modern",
  "sunset_tropical",
  "minimal_white",
] as const;

export type DesignPaletteId = (typeof DESIGN_PALETTES)[number];

export type DesignMood = "day" | "reception" | "night";

export interface DesignStyle {
  paletteId: DesignPaletteId;
  mood?: DesignMood;
}

export interface VenuePhotoRef {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  uploadedAt: string;
}

/** Optional AI vision brief created from the plan's venue/reference photos. */
export interface DesignAiBrief {
  summary: string;
  venueNotes: string[];
  mode: "vision" | "unavailable";
  sourcePhotoCount: number;
  createdAt: string;
  appliedPieces: string[];
  skippedPieces: string[];
}

export interface DesignPlan {
  designId?: string;
  schemaVersion: "EVENT-DESIGN-2026-V1";
  workflowId?: string;
  eventId?: string;
  eventTitle?: string;
  eventType: CanonicalEventType;
  eventTypeLabel: string;
  layoutMode: string;
  /** Preview-only visual style (palette/mood). Never changes geometry or BOM. */
  style?: DesignStyle;
  guestCount: number;
  seatedCapacity: number;
  room: {
    lengthM: number;
    widthM: number;
    ceilingHeightM: number | null;
    openSky: boolean;
    areaM2: number;
    source: string;
    shape?: "rect" | "l_shape" | "custom";
    notch?: DesignRoomNotch;
    spaces?: DesignRoomSpace[];
    photoCount?: number;
    venuePhotos?: VenuePhotoRef[];
  };
  /** AI venue/reference brief (optional; photos remain planning references only). */
  aiBrief?: DesignAiBrief;
  venueId?: string;
  venueName?: string;
  units: "m";
  origin: "top_left";
  objects: DesignObject[];
  exits: DesignExit[];
  aisles: DesignAisle[];
  validation: DesignValidation;
  bom: DesignBomLine[];
  assumptions: string[];
  warnings: string[];
  version: number;
  revision: number;
  requiresReview: boolean;
  downstreamStale: boolean;
  staleArtifacts: string[];
  createdAt: string;
  updatedAt: string;
  generatedBy: string;
  disclaimer: string;
}

export type DesignRevisionOperation =
  | { op: "move"; objectId: string; x: number; y: number }
  | {
      op: "update";
      objectId: string;
      patch: Partial<Pick<DesignObject, "x" | "y" | "rotation" | "width" | "depth" | "label" | "locked" | "heightM">>;
    }
  | { op: "remove"; objectId: string }
  | {
      op: "add";
      object: {
        type: string;
        label?: string;
        layer?: DesignObjectLayer;
        shape?: "rect" | "circle";
        x: number;
        y: number;
        width: number;
        depth: number;
        rotation?: number;
        heightM?: number;
        metadata?: Record<string, any>;
      };
    }
  | { op: "lock"; objectId: string; locked?: boolean }
  | { op: "duplicate"; objectId: string; offsetX?: number; offsetY?: number }
  | {
      op: "set_style";
      style: { paletteId?: string; mood?: string };
    };

export const DESIGN_PLAN_DISCLAIMER =
  "Preliminary AI-assisted space plan for discussion only. Not a construction, structural, fire-safety or occupancy-certified drawing. All dimensions, exits, clearances and safety layouts must be verified on site by qualified professionals and local authorities before implementation.";

export class DesignInputError extends Error {
  status: number;
  code: string;
  constructor(message: string, code = "DESIGN_INPUT_INVALID", status = 400) {
    super(message);
    this.name = "DesignInputError";
    this.code = code;
    this.status = status;
  }
}
