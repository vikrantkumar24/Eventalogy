export type Layer =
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

export type RoomWall = "north" | "south" | "east" | "west";

/** Parametric geometry descriptor from the backend 3D component catalog. */
export interface CatalogComponentGeometry {
  kind: string;
  params?: Record<string, any>;
}

export interface CatalogComponentMaterial {
  color?: string;
  metalness?: number;
  roughness?: number;
  opacity?: number;
}

/** Public backend 3D design component (GET /api/public/components/catalog). */
export interface CatalogComponent {
  componentId: string;
  name: string;
  category: string;
  shape?: "rect" | "circle";
  widthM: number;
  depthM: number;
  heightM: number;
  footprintM2?: number;
  geometry: CatalogComponentGeometry;
  material?: CatalogComponentMaterial;
  tags?: string[];
  layer?: string;
  symbol?: string;
  active?: boolean;
  version?: number;
}

/** Metadata stored on a placed catalog object (primitives survive backend revisions). */
export interface CatalogObjectMetadata {
  catalogComponentId?: string;
  catalogCategory?: string;
  catalogKind?: string;
  catalogSymbol?: string;
  geometry?: CatalogComponentGeometry;
  material?: CatalogComponentMaterial;
  symbol?: string;
  [key: string]: any;
}

export interface DesignObject {
  id: string;
  type: string;
  label: string;
  layer: Layer;
  shape: "rect" | "circle";
  /** Centre X in metres from the top-left room origin. */
  x: number;
  /** Centre Y in metres from the top-left room origin (Y grows toward the entrance). */
  y: number;
  width: number;
  depth: number;
  rotation?: number;
  heightM?: number;
  locked?: boolean;
  equipmentId?: string;
  source?: string;
  metadata?: CatalogObjectMetadata;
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
  type: string;
  widthM: number;
}

export interface DesignExit {
  id: string;
  label: string;
  wall: RoomWall;
  positionM: number;
  widthM: number;
  clearanceZone: DesignRect;
  source?: string;
}

export interface DesignIssue {
  code: string;
  severity: "error" | "warning";
  message: string;
  objectIds?: string[];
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

export interface DesignBomLine {
  itemType: string;
  label: string;
  quantity: number;
  unit: string;
  unitPricePaise: number | null;
  lineTotalPaise: number | null;
  pricingStatus: string;
  equipmentId?: string;
  vendorId?: string | null;
  source?: string;
}

export interface RoomOutlinePoint {
  x: number;
  y: number;
}

export interface RoomSpace {
  id: string;
  label: string;
  kind: "indoor" | "outdoor";
  points: RoomOutlinePoint[];
  ceilingHeightM?: number | null;
}

export interface DesignRoom {
  lengthM: number;
  widthM: number;
  ceilingHeightM: number | null;
  openSky: boolean;
  areaM2: number;
  source?: string;
  shape?: "rect" | "l_shape" | "custom";
  notch?: { widthM: number; depthM: number };
  spaces?: RoomSpace[];
  venuePhotos?: VenuePhotoRef[];
}

import type { DesignPaletteId } from "./palettes";

export interface DesignStyle {
  paletteId: DesignPaletteId;
  mood?: ThemeId;
}

export interface DesignAiBrief {
  summary: string;
  venueNotes: string[];
  mode: "vision" | "unavailable";
  sourcePhotoCount: number;
  createdAt: string;
  appliedPieces?: string[];
  skippedPieces?: string[];
}

export interface DesignPlan {
  designId?: string;
  schemaVersion: string;
  workflowId?: string;
  eventId?: string;
  eventTitle?: string;
  eventType: string;
  eventTypeLabel: string;
  layoutMode: string;
  style?: DesignStyle;
  aiBrief?: DesignAiBrief;
  guestCount: number;
  seatedCapacity: number;
  room: DesignRoom;
  venueId?: string;
  venueName?: string;
  units: "m";
  origin: "top_left";
  objects: DesignObject[];
  exits: DesignExit[];
  aisles: DesignAisle[];
  validation: {
    passed: boolean;
    issues: DesignIssue[];
    errorCount: number;
    warningCount: number;
  };
  bom: DesignBomLine[];
  assumptions: string[];
  warnings: string[];
  version: number;
  revision: number;
  requiresReview: boolean;
  updatedAt: string;
  createdAt?: string;
}

export type RevisionOp =
  | { op: "move"; objectId: string; x: number; y: number }
  | {
      op: "update";
      objectId: string;
      patch: Partial<
        Pick<DesignObject, "x" | "y" | "rotation" | "width" | "depth" | "label" | "locked" | "heightM">
      >;
    }
  | { op: "remove"; objectId: string }
  | {
      op: "add";
      object: {
        type: string;
        label?: string;
        layer?: Layer;
        shape?: "rect" | "circle";
        x: number;
        y: number;
        width: number;
        depth: number;
        rotation?: number;
        heightM?: number;
        equipmentId?: string;
        metadata?: Record<string, any>;
      };
    }
  | { op: "lock"; objectId: string; locked?: boolean }
  | { op: "duplicate"; objectId: string; offsetX?: number; offsetY?: number }
  | {
      op: "set_style";
      style: { paletteId?: DesignPaletteId; mood?: ThemeId };
    };

export interface CatalogEquipmentItem {
  equipmentId: string;
  name: string;
  category: string;
  categoryLabel?: string;
  layer?: Layer;
  footprintWidthM?: number;
  footprintDepthM?: number;
  heightM?: number;
  clearanceM?: number;
  unitPricePaise?: number | null;
  vendorId?: string | null;
  tags?: string[];
}

export type LibraryCategory =
  | "Structure"
  | "Staging"
  | "Seating"
  | "Catering"
  | "Production"
  | "Power"
  | "Decor"
  | "Catalog"
  | "Custom"
  | "CC0";

export interface CustomComponentPart {
  shape: "box" | "cylinder" | "sphere" | "cone" | "torus";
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

export interface CustomComponent {
  componentId: string;
  ownerId: string;
  name: string;
  description: string;
  category: string;
  layer: Layer;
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

export interface LibraryItem {
  id: string;
  name: string;
  category: LibraryCategory;
  type: string;
  layer: Layer;
  shape: "rect" | "circle";
  width: number;
  depth: number;
  height: number;
  description?: string;
  equipmentId?: string;
  metadata?: Record<string, any>;
  tags?: string[];
  keywords?: string[];
  color?: string;
}

export type ThemeId = "day" | "reception" | "night";

export interface CreatePlanInput {
  title: string;
  guestCount: number;
  widthM: number;
  lengthM: number;
  ceilingHeightM: number;
  openSky: boolean;
  layoutMode: string;
  eventType: string;
  shape?: "rect" | "l_shape" | "custom";
  notch?: { widthM: number; depthM: number };
  spaces?: Array<{
    id?: string;
    label?: string;
    kind: "indoor" | "outdoor";
    points: Array<{ x: number; y: number }>;
    ceilingHeightM?: number;
  }>;
  /** Extra planning brief context (optional; backend may ignore unknown fields). */
  eventDate?: string;
  dateFlexible?: boolean;
  city?: string;
  eventValue?: number;
  mustHaves?: string[];
  services?: string[];
  venueKind?: "indoor" | "open_ground";
  density?: "essential" | "celebration" | "corporate";
  partnerIds?: string[];
  variant?: string;
}

export interface ValidationResult {
  ok: boolean;
  message: string;
  issues: DesignIssue[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  time: string;
}
