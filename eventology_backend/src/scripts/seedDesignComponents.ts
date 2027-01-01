/**
 * Safe idempotent seed for the 3D design component catalog (`design_components`).
 *
 * Dimensions come from the 31 Dec 2026 floor plan & 3D research report
 * (section 3 object library; 1 in = 0.0254 m, 1 ft = 0.3048 m). All values are
 * planning defaults in metres, not purchase specifications.
 *
 * Default mode is a dry run (no Firestore reads or writes). Pass --apply to
 * write. Existing docs are never overwritten: only missing fields are merged
 * in, so admin edits (dimensions, active flag, version, source) are preserved.
 * Re-running --apply is a no-op once all seeded fields exist.
 */

import { db } from "../config/firebase";
import {
  DESIGN_COMPONENTS_COLLECTION,
  type DesignComponent,
  type DesignComponentCategory,
  type DesignComponentGeometryKind,
  type DesignComponentLayer,
  type DesignComponentMaterial,
  validateComponentInput,
} from "../services/design/design_component_catalog_service";

export interface DesignComponentSpec {
  componentId: string;
  name: string;
  category: DesignComponentCategory;
  layer?: DesignComponentLayer;
  widthM: number;
  depthM: number;
  heightM: number;
  geometry: { kind: DesignComponentGeometryKind; params?: Record<string, any> };
  material?: Partial<DesignComponentMaterial>;
  tags?: string[];
  symbol?: string;
  has3D?: boolean;
  has2D?: boolean;
}

const M = {
  linen: { color: "#f3ede2", metalness: 0, roughness: 0.88 },
  ivory: { color: "#efe6d2", metalness: 0.05, roughness: 0.7 },
  gold: { color: "#c9a227", metalness: 0.8, roughness: 0.3 },
  wood: { color: "#8a5a3c", metalness: 0, roughness: 0.6 },
  darkWood: { color: "#4a3525", metalness: 0, roughness: 0.6 },
  black: { color: "#1c1c1e", metalness: 0.1, roughness: 0.85 },
  stageBlack: { color: "#18181a", metalness: 0, roughness: 0.9 },
  carpet: { color: "#232326", metalness: 0, roughness: 0.95 },
  metal: { color: "#b8bcc2", metalness: 0.9, roughness: 0.35 },
  whiteMetal: { color: "#e6e8eb", metalness: 0.4, roughness: 0.45 },
  grey: { color: "#8e949c", metalness: 0.2, roughness: 0.6 },
  pvc: { color: "#f4f4f0", metalness: 0, roughness: 0.7 },
  shamiana: { color: "#d9a441", metalness: 0, roughness: 0.9 },
  bluePlastic: { color: "#2e6fb7", metalness: 0, roughness: 0.5 },
  cream: { color: "#e9e1d0", metalness: 0, roughness: 0.7 },
  marigold: { color: "#f2a516", metalness: 0, roughness: 0.8 },
  rose: { color: "#c75b6e", metalness: 0, roughness: 0.8 },
  leaf: { color: "#4f7a4a", metalness: 0, roughness: 0.85 },
  brownPot: { color: "#7a5236", metalness: 0, roughness: 0.8 },
  ledFrame: { color: "#111214", metalness: 0.2, roughness: 0.4 },
  emissive: { color: "#2b6cff", metalness: 0, roughness: 0.25 },
  hazard: { color: "#d9b21f", metalness: 0.2, roughness: 0.5 },
  glass: { color: "#cfe3ee", metalness: 0, roughness: 0.08, opacity: 0.35 },
  gloss: { color: "#f2efe8", metalness: 0, roughness: 0.16 },
  orange: { color: "#e0632a", metalness: 0.1, roughness: 0.55 },
  red: { color: "#c0392b", metalness: 0.1, roughness: 0.55 },
} as const;

/**
 * Raw catalog specs. Validated at load by getDesignComponentSeeds().
 * Format: tables → seating → furniture → stage → truss → LED/AV/lighting →
 * sound → power → sanitation → tents → venue → decor → catering →
 * registration → security → barricade → SFX.
 */
export const DESIGN_COMPONENT_SPECS: DesignComponentSpec[] = [
  // ── Tables (research §3.1) ────────────────────────────────────────────────
  {
    componentId: "table.round.48", name: "48 in (4 ft) Round Banquet Table", category: "table",
    widthM: 1.22, depthM: 1.22, heightM: 0.74,
    geometry: { kind: "round_table", params: { diameterM: 1.22, topThicknessM: 0.04, seats: 6, comfortableSeats: 5, useDiameterM: 2.74, minCentreSpacingM: 2.75, clothDropM: 0.76, base: "pedestal" } },
    material: M.linen, tags: ["table", "round", "banquet", "48in", "6-seat"], symbol: "SYM-TABLE-R",
  },
  {
    componentId: "table.round.60", name: "60 in (5 ft) Round Banquet Table", category: "table",
    widthM: 1.52, depthM: 1.52, heightM: 0.76,
    geometry: { kind: "round_table", params: { diameterM: 1.52, topThicknessM: 0.04, seats: 8, maxSeats: 10, useDiameterM: 3.05, minCentreSpacingM: 3.05, recommendedCentreSpacingM: 3.35, clothDropM: 0.76, base: "pedestal" } },
    material: M.linen, tags: ["table", "round", "banquet", "60in", "8-seat"], symbol: "SYM-TABLE-R",
  },
  {
    componentId: "table.round.66", name: "66 in Round Banquet Table", category: "table",
    widthM: 1.68, depthM: 1.68, heightM: 0.76,
    geometry: { kind: "round_table", params: { diameterM: 1.68, topThicknessM: 0.04, seats: 9, maxSeats: 11, useDiameterM: 3.2, minCentreSpacingM: 3.2, recommendedCentreSpacingM: 3.5, clothDropM: 0.76, base: "pedestal" } },
    material: M.linen, tags: ["table", "round", "banquet", "66in", "10-seat"], symbol: "SYM-TABLE-R",
  },
  {
    componentId: "table.round.72", name: "72 in (6 ft) Round Banquet Table", category: "table",
    widthM: 1.83, depthM: 1.83, heightM: 0.76,
    geometry: { kind: "round_table", params: { diameterM: 1.83, topThicknessM: 0.04, seats: 10, maxSeats: 12, useDiameterM: 3.35, minCentreSpacingM: 3.35, recommendedCentreSpacingM: 3.66, clothDropM: 0.76, base: "pedestal" } },
    material: M.linen, tags: ["table", "round", "banquet", "72in", "10-seat"], symbol: "SYM-TABLE-R",
  },
  {
    componentId: "table.round.84", name: "84 in (7 ft) Round Banquet Table", category: "table",
    widthM: 2.13, depthM: 2.13, heightM: 0.76,
    geometry: { kind: "round_table", params: { diameterM: 2.13, topThicknessM: 0.04, seats: 12, minSeats: 10, maxSeats: 14, useDiameterM: 3.66, minCentreSpacingM: 3.66, recommendedCentreSpacingM: 4.0, clothDropM: 0.76, base: "pedestal" } },
    material: M.linen, tags: ["table", "round", "banquet", "84in", "12-seat"], symbol: "SYM-TABLE-R",
  },
  {
    componentId: "table.round.96", name: "96 in (8 ft) Round Banquet Table", category: "table",
    widthM: 2.44, depthM: 2.44, heightM: 0.76,
    geometry: { kind: "round_table", params: { diameterM: 2.44, topThicknessM: 0.04, seats: 13, minSeats: 12, maxSeats: 16, useDiameterM: 3.96, minCentreSpacingM: 3.96, recommendedCentreSpacingM: 4.27, clothDropM: 0.76, base: "pedestal" } },
    material: M.linen, tags: ["table", "round", "banquet", "96in", "large-format"], symbol: "SYM-TABLE-R",
  },
  {
    componentId: "table.round.108", name: "108 in (9 ft) Round Banquet Table", category: "table",
    widthM: 2.74, depthM: 2.74, heightM: 0.76,
    geometry: { kind: "round_table", params: { diameterM: 2.74, topThicknessM: 0.04, seats: 14, maxSeats: 16, useDiameterM: 4.27, minCentreSpacingM: 4.27, recommendedCentreSpacingM: 4.6, clothDropM: 0.76, base: "pedestal", customOrder: true } },
    material: M.linen, tags: ["table", "round", "banquet", "108in", "14-seat", "custom"], symbol: "SYM-TABLE-R",
  },
  {
    componentId: "table.round.120", name: "120 in (10 ft) Round Banquet Table", category: "table",
    widthM: 3.05, depthM: 3.05, heightM: 0.76,
    geometry: { kind: "round_table", params: { diameterM: 3.05, topThicknessM: 0.04, seats: 16, maxSeats: 20, useDiameterM: 4.57, minCentreSpacingM: 4.57, recommendedCentreSpacingM: 4.9, clothDropM: 0.76, base: "pedestal", customOrder: true } },
    material: M.linen, tags: ["table", "round", "banquet", "120in", "16-seat", "custom"], symbol: "SYM-TABLE-R",
  },
  {
    componentId: "table.rect.4ft", name: "4 ft x 30 in Banquet Table", category: "table",
    widthM: 1.22, depthM: 0.76, heightM: 0.74,
    geometry: { kind: "rect_table", params: { lengthM: 1.22, depthM: 0.76, topThicknessM: 0.04, seats: 4, maxSeats: 6, useZoneM: [2.4, 1.8], clothDropM: 0.76, legs: 4 } },
    material: M.linen, tags: ["table", "rectangular", "banquet", "4ft", "4-seat"], symbol: "SYM-TABLE-RECT",
  },
  {
    componentId: "table.rect.6ft", name: "6 ft x 30 in Banquet Table", category: "table",
    widthM: 1.83, depthM: 0.76, heightM: 0.74,
    geometry: { kind: "rect_table", params: { lengthM: 1.83, depthM: 0.76, topThicknessM: 0.04, seats: 6, maxSeats: 8, useZoneM: [2.5, 1.8], minCentreSpacingM: 1.8, recommendedCentreSpacingM: 2.0, clothDropM: 0.76, legs: 4 } },
    material: M.linen, tags: ["table", "rectangular", "banquet", "6ft", "6-seat"], symbol: "SYM-TABLE-RECT",
  },
  {
    componentId: "table.rect.8ft", name: "8 ft x 30 in Banquet Table", category: "table",
    widthM: 2.44, depthM: 0.76, heightM: 0.74,
    geometry: { kind: "rect_table", params: { lengthM: 2.44, depthM: 0.76, topThicknessM: 0.04, seats: 8, maxSeats: 10, useZoneM: [3.05, 1.83], minCentreSpacingM: 2.0, recommendedCentreSpacingM: 2.2, clothDropM: 0.76, legs: 4 } },
    material: M.linen, tags: ["table", "rectangular", "banquet", "8ft", "8-seat"], symbol: "SYM-TABLE-RECT",
  },
  {
    componentId: "table.gift.6ft", name: "6 ft Gift Table", category: "table",
    widthM: 1.83, depthM: 0.76, heightM: 0.74,
    geometry: { kind: "rect_table", params: { lengthM: 1.83, depthM: 0.76, seats: 0, role: "gift", useZoneM: [2.5, 1.8], clothDropM: 0.76, legs: 4 } },
    material: M.linen, tags: ["table", "gift", "guest-services", "6ft"], symbol: "SYM-TABLE-RECT",
  },
  {
    componentId: "table.seminar.6ft", name: "6 ft x 18 in Classroom / Seminar Table", category: "table",
    widthM: 1.83, depthM: 0.46, heightM: 0.74,
    geometry: { kind: "rect_table", params: { lengthM: 1.83, depthM: 0.46, seats: 3, oneSideOnly: true, minRowPitchM: 1.2, recommendedRowPitchM: 1.4, clothDropM: 0, legs: 4 } },
    material: M.linen, tags: ["table", "classroom", "seminar", "training", "6ft"], symbol: "SYM-TABLE-RECT",
  },
  {
    componentId: "table.seminar.8ft", name: "8 ft x 18 in Classroom / Seminar Table", category: "table",
    widthM: 2.44, depthM: 0.46, heightM: 0.74,
    geometry: { kind: "rect_table", params: { lengthM: 2.44, depthM: 0.46, seats: 4, oneSideOnly: true, minRowPitchM: 1.2, recommendedRowPitchM: 1.5, thirdsSeats: 3, clothDropM: 0, legs: 4 } },
    material: M.linen, tags: ["table", "classroom", "seminar", "training", "8ft"], symbol: "SYM-TABLE-RECT",
  },
  {
    componentId: "table.cocktail.24", name: "24 in Cocktail / Bistro High-Top Table", category: "table",
    widthM: 0.61, depthM: 0.61, heightM: 1.07,
    geometry: { kind: "round_table", params: { diameterM: 0.61, tableHeightM: 1.07, standing: true, standingCapacity: 2, useDiameterM: 1.5, clothDropM: 0.3, base: "cross" } },
    material: M.ivory, tags: ["table", "cocktail", "high-top", "bistro", "24in"], symbol: "SYM-COCKTAIL",
  },
  {
    componentId: "table.cocktail.30", name: "30 in High-Top Cocktail Table", category: "table",
    widthM: 0.76, depthM: 0.76, heightM: 1.07,
    geometry: { kind: "round_table", params: { diameterM: 0.76, tableHeightM: 1.07, standing: true, standingCapacity: 4, minStandingCapacity: 3, useDiameterM: 1.65, clothDropM: 0.3, base: "cross" } },
    material: M.ivory, tags: ["table", "cocktail", "high-top", "30in", "standing"], symbol: "SYM-COCKTAIL",
  },
  {
    componentId: "table.cocktail.36", name: "36 in High-Top Cocktail Table", category: "table",
    widthM: 0.91, depthM: 0.91, heightM: 1.07,
    geometry: { kind: "round_table", params: { diameterM: 0.91, tableHeightM: 1.07, standing: true, standingCapacity: 4, maxStandingCapacity: 5, useDiameterM: 1.8, clothDropM: 0.3, base: "cross" } },
    material: M.ivory, tags: ["table", "cocktail", "high-top", "36in", "standing"], symbol: "SYM-COCKTAIL",
  },
  {
    componentId: "table.cake.48", name: "48 in Round Cake & Dessert Table", category: "table",
    widthM: 1.22, depthM: 1.22, heightM: 0.74,
    geometry: { kind: "round_table", params: { diameterM: 1.22, tableHeightM: 0.74, role: "cake_dessert", displayOnly: true, useDiameterM: 2.4, clothDropM: 0.76, base: "pedestal" } },
    material: M.ivory, tags: ["table", "cake", "dessert", "display", "48in"], symbol: "SYM-TABLE-R",
  },

  // ── Seating: chairs & bar stools (research §3.1) ──────────────────────────
  {
    componentId: "chair.chiavari", name: "Chiavari Ballroom Chair", category: "seating",
    widthM: 0.42, depthM: 0.46, heightM: 0.92,
    geometry: { kind: "chair", params: { style: "chiavari", seatWidthM: 0.4, seatDepthM: 0.42, seatHeightM: 0.45, backHeightM: 0.92, occupiedWidthM: 0.5, occupiedDepthM: 0.55, stackable: true } },
    material: M.gold, tags: ["chair", "chiavari", "ballroom", "gold", "stackable"], symbol: "SYM-CHAIR",
  },
  {
    componentId: "chair.banquet", name: "Banquet / Ballroom Chair", category: "seating",
    widthM: 0.46, depthM: 0.50, heightM: 0.90,
    geometry: { kind: "chair", params: { style: "banquet", seatWidthM: 0.44, seatDepthM: 0.45, seatHeightM: 0.45, backHeightM: 0.9, occupiedWidthM: 0.5, occupiedDepthM: 0.55, stackable: true } },
    material: M.ivory, tags: ["chair", "banquet", "ballroom", "stackable"], symbol: "SYM-CHAIR",
  },
  {
    componentId: "chair.crossback", name: "Cross-Back Banquet Chair", category: "seating",
    widthM: 0.45, depthM: 0.50, heightM: 0.92,
    geometry: { kind: "chair", params: { style: "cross_back", seatWidthM: 0.43, seatDepthM: 0.45, seatHeightM: 0.46, backHeightM: 0.92, occupiedWidthM: 0.5, occupiedDepthM: 0.55, stackable: true } },
    material: M.darkWood, tags: ["chair", "cross-back", "banquet", "stackable"], symbol: "SYM-CHAIR",
  },
  {
    componentId: "chair.folding", name: "Commercial Folding Chair", category: "seating",
    widthM: 0.47, depthM: 0.51, heightM: 0.85,
    geometry: { kind: "chair", params: { style: "folding", seatWidthM: 0.42, seatDepthM: 0.42, seatHeightM: 0.44, backHeightM: 0.85, occupiedWidthM: 0.5, occupiedDepthM: 0.55, foldable: true } },
    material: M.black, tags: ["chair", "folding", "utility", "stackable"], symbol: "SYM-CHAIR",
  },
  {
    componentId: "chair.arm", name: "Banquet Armchair", category: "seating",
    widthM: 0.56, depthM: 0.60, heightM: 0.85,
    geometry: { kind: "chair", params: { style: "armchair", armrests: true, seatWidthM: 0.46, seatDepthM: 0.48, seatHeightM: 0.45, backHeightM: 0.85, occupiedWidthM: 0.6, occupiedDepthM: 0.6 } },
    material: M.ivory, tags: ["chair", "armchair", "banquet", "vip"], symbol: "SYM-CHAIR",
  },
  {
    componentId: "chair.theatre", name: "Theatre / Auditorium Chair", category: "seating",
    widthM: 0.54, depthM: 0.52, heightM: 0.90,
    geometry: { kind: "chair", params: { style: "theatre", seatWidthM: 0.52, seatDepthM: 0.5, seatHeightM: 0.45, backHeightM: 0.9, seatPitchM: 0.52, rowPitchM: 0.95, minRowPitchM: 0.85, fixed: false, stackable: true } },
    material: M.red, tags: ["chair", "theatre", "auditorium", "conference"], symbol: "SYM-CHAIR",
  },
  {
    componentId: "stool.bar", name: "Bar Stool", category: "seating",
    widthM: 0.40, depthM: 0.40, heightM: 0.75,
    geometry: { kind: "stool", params: { seatDiameterM: 0.4, seatHeightM: 0.75, spacingM: 0.6, backrest: false } },
    material: M.darkWood, tags: ["stool", "bar", "seating"], symbol: "SYM-CHAIR",
  },

  // ── Furniture: lounge, sofas, diwan, accessibility ────────────────────────
  {
    componentId: "chair.lounge", name: "Lounge Armchair", category: "furniture",
    widthM: 0.85, depthM: 0.85, heightM: 0.80,
    geometry: { kind: "chair", params: { style: "lounge", seatHeightM: 0.42, clearanceM: 0.4, seats: 1 } },
    material: M.rose, tags: ["chair", "lounge", "armchair", "soft-seating"], symbol: "SYM-SOFA",
  },
  {
    componentId: "sofa.2", name: "2-Seat Lounge Sofa", category: "furniture",
    widthM: 1.90, depthM: 0.90, heightM: 0.80,
    geometry: { kind: "sofa", params: { style: "sofa", seats: 2, seatHeightM: 0.42, backHeightM: 0.8 } },
    material: M.rose, tags: ["sofa", "lounge", "2-seat"], symbol: "SYM-SOFA",
  },
  {
    componentId: "sofa.3", name: "3-Seat Lounge Sofa", category: "furniture",
    widthM: 2.30, depthM: 0.92, heightM: 0.82,
    geometry: { kind: "sofa", params: { style: "sofa", seats: 3, seatHeightM: 0.42, backHeightM: 0.82 } },
    material: M.rose, tags: ["sofa", "lounge", "3-seat"], symbol: "SYM-SOFA",
  },
  {
    componentId: "lounge.cluster", name: "Lounge Seating Cluster (2 sofas + 2 chairs + coffee table)", category: "furniture",
    widthM: 3.0, depthM: 3.0, heightM: 0.85,
    geometry: { kind: "sofa", params: { cluster: true, composition: { sofas: 2, chairs: 2, coffeeTables: 1 }, seats: 7, clearanceM: 0.6, keepAwayFromSpeakersM: 1.5 } },
    material: M.rose, tags: ["lounge", "cluster", "sofa", "soft-seating"], symbol: "SYM-SOFA",
  },
  {
    componentId: "coffee.table.lounge", name: "Lounge Coffee Table", category: "furniture",
    widthM: 1.2, depthM: 0.6, heightM: 0.4,
    geometry: { kind: "rect_table", params: { lengthM: 1.2, depthM: 0.6, topThicknessM: 0.04, role: "coffee_table", legs: 4 } },
    material: M.wood, tags: ["table", "coffee", "lounge"], symbol: "SYM-TABLE-RECT",
  },
  {
    componentId: "diwan.low", name: "Low Diwan / Floor Seating Cluster", category: "furniture",
    widthM: 2.0, depthM: 1.2, heightM: 0.55,
    geometry: { kind: "sofa", params: { style: "diwan", seatHeightM: 0.35, backrestRoll: true, seats: 5, useWidthM: 2.0, useDepthM: 2.0, walkwayBetweenClustersM: 0.95 } },
    material: M.marigold, tags: ["diwan", "low-seating", "mehndi", "lounge", "floor-seating"], symbol: "SYM-SOFA",
  },
  {
    componentId: "wheelchair.space", name: "Wheelchair Space + Companion", category: "furniture",
    widthM: 0.90, depthM: 1.22, heightM: 0.02,
    geometry: { kind: "box", params: { role: "clearance_marker", clearWidthM: 0.9, clearLengthM: 1.22, companionSeat: true, accessibleRoute: true } },
    material: { color: "#3b82f6", metalness: 0, roughness: 0.6, opacity: 0.3 }, tags: ["accessibility", "wheelchair", "ada", "marker"], symbol: "SYM-CLEAR",
  },

  // ── Stage, risers, ramps, runway, dance floor, drape (research §3.2) ──────
  {
    componentId: "stage.deck.4x4", name: "Modular Stage Deck 4 x 4 ft", category: "stage",
    widthM: 1.22, depthM: 1.22, heightM: 0.61,
    geometry: { kind: "stage", params: { moduleWidthM: 1.22, moduleDepthM: 1.22, deckHeightM: 0.61, heightOptionsM: [0.2, 0.3, 0.41, 0.46, 0.61, 0.81], skirt: true, weightKg: 50, model3D: "merged deck boxes" } },
    material: M.stageBlack, tags: ["stage", "deck", "modular", "4x4"], symbol: "SYM-STAGE",
  },
  {
    componentId: "stage.deck.4x8", name: "Modular Stage Deck 4 x 8 ft", category: "stage",
    widthM: 1.22, depthM: 2.44, heightM: 0.61,
    geometry: { kind: "stage", params: { moduleWidthM: 1.22, moduleDepthM: 2.44, deckHeightM: 0.61, heightOptionsM: [0.41, 0.61, 0.81], skirt: true, loadKgPerM2: 1170, model3D: "merged deck boxes" } },
    material: M.stageBlack, tags: ["stage", "deck", "modular", "4x8"], symbol: "SYM-STAGE",
  },
  {
    componentId: "stage.riser.0.2", name: "Low Stage Riser 0.2 m", category: "stage",
    widthM: 1.22, depthM: 2.44, heightM: 0.20,
    geometry: { kind: "riser", params: { deckHeightM: 0.2, moduleWidthM: 1.22, moduleDepthM: 2.44, skirt: true, stepRequired: false } },
    material: M.carpet, tags: ["stage", "riser", "low", "0.2m"], symbol: "SYM-STAGE",
  },
  {
    componentId: "stage.dj", name: "DJ Stage 3.0 x 2.4 m", category: "stage",
    widthM: 3.0, depthM: 2.4, heightM: 0.40,
    geometry: { kind: "stage", params: { preset: "dj", heightM: 0.4, heightRangeM: [0.4, 0.6], skirt: true, fitsDJBooth: true } },
    material: M.stageBlack, tags: ["stage", "dj", "small", "birthday"], symbol: "SYM-STAGE-BOX",
  },
  {
    componentId: "stage.small.4.8x2.4", name: "Panel / Ceremony Stage 4.8 x 2.4 m", category: "stage",
    widthM: 4.8, depthM: 2.4, heightM: 0.40,
    geometry: { kind: "stage", params: { preset: "panel", heightM: 0.4, heightRangeM: [0.4, 0.6], skirt: true, panelists: 6, accessibleRampRequired: true } },
    material: M.stageBlack, tags: ["stage", "panel", "ceremony", "mehndi"], symbol: "SYM-STAGE",
  },
  {
    componentId: "stage.band.7.3x3.7", name: "Band / Wedding Headline Stage 7.3 x 3.7 m", category: "stage",
    widthM: 7.3, depthM: 3.7, heightM: 0.60,
    geometry: { kind: "stage", params: { preset: "band", heightM: 0.6, heightRangeM: [0.6, 0.9], skirt: true, performers: 8, drumRiserDepthM: 1.5 } },
    material: M.stageBlack, tags: ["stage", "band", "wedding", "reception"], symbol: "SYM-STAGE",
  },
  {
    componentId: "stage.large.9.75x4.9", name: "Large Showband Stage 9.75 x 4.9 m", category: "stage",
    widthM: 9.75, depthM: 4.9, heightM: 0.90,
    geometry: { kind: "stage", params: { preset: "showband", heightM: 0.9, heightRangeM: [0.9, 1.2], skirt: true, performers: 14 } },
    material: M.stageBlack, tags: ["stage", "showband", "large", "runway"], symbol: "SYM-STAGE",
  },
  {
    componentId: "stage.concert.12x8", name: "Concert Main Stage 12 x 8 m", category: "stage",
    widthM: 12.0, depthM: 8.0, heightM: 1.50,
    geometry: { kind: "stage", params: { preset: "concert", heightM: 1.5, heightRangeM: [1.5, 1.8], skirt: true, frontBarrierRequired: true, pitDepthM: 2.0, requiresEngineer: true } },
    material: M.stageBlack, tags: ["stage", "concert", "main-stage", "campus"], symbol: "SYM-STAGE",
  },
  {
    componentId: "stage.festival.15x12", name: "Festival Main Stage 15 x 12 m", category: "stage",
    widthM: 15.0, depthM: 12.0, heightM: 2.0,
    geometry: { kind: "stage", params: { preset: "festival", heightM: 2.0, roofTrimM: 12.0, frontBarrierRequired: true, pitDepthM: 3.0, requiresEngineer: true, requiresFirePermit: true } },
    material: M.stageBlack, tags: ["stage", "festival", "main-stage", "outdoor"], symbol: "SYM-STAGE",
  },
  {
    componentId: "stage.runway.2.4x12", name: "Fashion / Sangeet Runway 2.4 x 12 m", category: "stage",
    widthM: 2.4, depthM: 12.0, heightM: 0.60,
    geometry: { kind: "runway", params: { lengthM: 12.0, widthM: 2.4, heightM: 0.6, heightRangeM: [0.6, 0.9], skirt: true, edgeMarking: true } },
    material: M.stageBlack, tags: ["stage", "runway", "fashion", "sangeet"], symbol: "SYM-STAGE",
  },
  {
    componentId: "stage.thrust.1.8x4.8", name: "Stage Thrust / Extension 1.8 x 4.8 m", category: "stage",
    widthM: 1.8, depthM: 4.8, heightM: 0.60,
    geometry: { kind: "runway", params: { role: "thrust", widthM: 1.8, lengthM: 4.8, heightM: 0.6, skirt: true, edgeMarking: true } },
    material: M.stageBlack, tags: ["stage", "thrust", "extension", "sangeet"], symbol: "SYM-STAGE",
  },
  {
    componentId: "stage.steps", name: "Stage Steps 1.2 m Wide (2 x 0.2 m Rise)", category: "stage",
    widthM: 1.22, depthM: 0.60, heightM: 0.40,
    geometry: { kind: "steps", params: { steps: 2, riseM: 0.2, treadM: 0.3, widthM: 1.22, directionArrow: true } },
    material: M.carpet, tags: ["stage", "steps", "access"], symbol: "SYM-STEP",
  },
  {
    componentId: "stage.ramp.1.2x2.4", name: "Accessible Stage Ramp 1.2 x 2.4 m (1:12)", category: "stage",
    widthM: 1.2, depthM: 2.4, heightM: 0.20,
    geometry: { kind: "ramp", params: { widthM: 1.2, runM: 2.4, riseM: 0.2, maxSlope: "1:12", maxRisePerRunM: 0.76, landingM: 1.52, handrailsAboveRiseM: 0.15 } },
    material: M.metal, tags: ["stage", "ramp", "accessible", "ada"], symbol: "SYM-RAMP",
  },
  {
    componentId: "stage.podium.lectern", name: "Lectern / Podium", category: "stage",
    widthM: 0.60, depthM: 0.50, heightM: 1.15,
    geometry: { kind: "podium", params: { widthM: 0.6, depthM: 0.5, heightM: 1.15, operatorZoneM: [0.9, 1.2], microphoneMount: true } },
    material: M.darkWood, tags: ["stage", "lectern", "podium", "conference"], symbol: "SYM-PODIUM",
  },
  {
    componentId: "dancefloor.tile.1.2x1.2", name: "Modular Dance Floor Tile 1.2 x 1.2 m", category: "stage",
    widthM: 1.2, depthM: 1.2, heightM: 0.04,
    geometry: { kind: "dance_floor", params: { tileM: 1.2, thicknessM: 0.04, areaPerDancerM2: 0.42, bufferFromStageM: 1.0, bufferFromChairBacksM: 1.5 } },
    material: M.gloss, tags: ["dance-floor", "tile", "modular", "gloss"], symbol: "SYM-DANCE",
  },
  {
    componentId: "dancefloor.6x6", name: "Dance Floor 6 x 6 m", category: "stage",
    widthM: 6.0, depthM: 6.0, heightM: 0.04,
    geometry: { kind: "dance_floor", params: { tileM: 1.2, tilesX: 5, tilesZ: 5, areaM2: 36, activeDancers: 80, bufferFromStageM: 1.5 } },
    material: M.gloss, tags: ["dance-floor", "6x6", "wedding", "reception"], symbol: "SYM-DANCE",
  },
  {
    componentId: "dancefloor.8x8", name: "Dance Floor 8 x 8 m", category: "stage",
    widthM: 8.0, depthM: 8.0, heightM: 0.04,
    geometry: { kind: "dance_floor", params: { tileM: 1.2, areaM2: 64, activeDancers: 140, bufferFromStageM: 1.5 } },
    material: M.gloss, tags: ["dance-floor", "8x8", "sangeet", "party"], symbol: "SYM-DANCE",
  },
  {
    componentId: "dancefloor.10x10", name: "Dance Floor 10 x 10 m", category: "stage",
    widthM: 10.0, depthM: 10.0, heightM: 0.04,
    geometry: { kind: "dance_floor", params: { tileM: 1.2, areaM2: 100, activeDancers: 220, bufferFromStageM: 1.5 } },
    material: M.gloss, tags: ["dance-floor", "10x10", "large", "sangeet"], symbol: "SYM-DANCE",
  },
  {
    componentId: "backdrop.pipe_drape.3m", name: "Pipe & Drape Backdrop Bay 3 m", category: "stage",
    widthM: 3.0, depthM: 0.30, heightM: 3.50,
    geometry: { kind: "backdrop", params: { bayWidthM: 3.0, heightM: 3.5, heightRangeM: [3.0, 4.0], drapeThicknessM: 0.05, basePlateM: 0.3, loadBearing: false, layer2D: "EV-STAG-DECK" } },
    material: { color: "#3b3f5c", metalness: 0, roughness: 0.9 }, tags: ["backdrop", "drape", "pipe-and-drape", "partition"], symbol: "SYM-BACKDROP",
  },
  {
    componentId: "backdrop.drape.doorway", name: "Drape Doorway Opening 1.8 m", category: "stage",
    widthM: 1.8, depthM: 0.30, heightM: 3.50,
    geometry: { kind: "backdrop", params: { bayWidthM: 1.8, clearWidthM: 1.8, heightM: 3.5, opening: true, egressOpening: true, basePlateM: 0.3 } },
    material: { color: "#3b3f5c", metalness: 0, roughness: 0.9 }, tags: ["backdrop", "drape", "doorway", "egress"], symbol: "SYM-BACKDROP",
  },

  // ── Truss & rigging (research §3.2, §3.4) ─────────────────────────────────
  {
    componentId: "truss.f34.1m", name: "F34 Box Truss Segment 1.0 m", category: "truss",
    widthM: 1.0, depthM: 0.29, heightM: 0.29,
    geometry: { kind: "truss_bar", params: { lengthM: 1.0, sectionM: 0.29, chordDiameterM: 0.05, weightKg: 8.17, orientation: "horizontal", loadBearing: true } },
    material: M.metal, tags: ["truss", "f34", "1m", "rigging"], symbol: "SYM-TRUSS",
  },
  {
    componentId: "truss.f34.2m", name: "F34 Box Truss Segment 2.0 m", category: "truss",
    widthM: 2.0, depthM: 0.29, heightM: 0.29,
    geometry: { kind: "truss_bar", params: { lengthM: 2.0, sectionM: 0.29, chordDiameterM: 0.05, weightKg: 13.17, orientation: "horizontal", loadBearing: true } },
    material: M.metal, tags: ["truss", "f34", "2m", "rigging"], symbol: "SYM-TRUSS",
  },
  {
    componentId: "truss.f34.3m", name: "F34 Box Truss Segment 3.0 m", category: "truss",
    widthM: 3.0, depthM: 0.29, heightM: 0.29,
    geometry: { kind: "truss_bar", params: { lengthM: 3.0, sectionM: 0.29, chordDiameterM: 0.05, weightKg: 18.16, orientation: "horizontal", loadBearing: true } },
    material: M.metal, tags: ["truss", "f34", "3m", "rigging", "standard-segment"], symbol: "SYM-TRUSS",
  },
  {
    componentId: "truss.f34.4m", name: "F34 Box Truss Segment 4.0 m", category: "truss",
    widthM: 4.0, depthM: 0.29, heightM: 0.29,
    geometry: { kind: "truss_bar", params: { lengthM: 4.0, sectionM: 0.29, chordDiameterM: 0.05, weightKg: 23.15, orientation: "horizontal", loadBearing: true } },
    material: M.metal, tags: ["truss", "f34", "4m", "rigging"], symbol: "SYM-TRUSS",
  },
  {
    componentId: "truss.tower.6m", name: "Ground-Support Truss Tower 6 m", category: "truss",
    widthM: 0.60, depthM: 0.60, heightM: 6.0,
    geometry: { kind: "truss_tower", params: { baseM: 0.6, basePlateM: 0.6, outriggerM: 0.5, heightM: 6.0, heightOptionsM: [4, 5, 6, 7, 8], ballastRequired: true, keepClearM: 0.5 } },
    material: M.metal, tags: ["truss", "tower", "ground-support", "6m"], symbol: "SYM-TRUSS",
  },
  {
    componentId: "truss.tower.8m", name: "Ground-Support Truss Tower 8 m", category: "truss",
    widthM: 0.60, depthM: 0.60, heightM: 8.0,
    geometry: { kind: "truss_tower", params: { baseM: 0.6, basePlateM: 0.6, outriggerM: 0.5, heightM: 8.0, ballastRequired: true, keepClearM: 0.5 } },
    material: M.metal, tags: ["truss", "tower", "ground-support", "8m", "outdoor"], symbol: "SYM-TRUSS",
  },
  {
    componentId: "truss.arch.6m", name: "Truss Arch 6 m Span", category: "truss",
    widthM: 6.0, depthM: 0.60, heightM: 4.2,
    geometry: { kind: "truss_arch", params: { spanM: 6.0, clearHeightM: 3.4, legs: 2, sectionM: 0.29, baseM: 0.6, ballastRequired: true } },
    material: M.metal, tags: ["truss", "arch", "entrance", "goalpost"], symbol: "SYM-TRUSS",
  },
  {
    componentId: "truss.goalpost.8m", name: "Truss Goalpost 8 m Span", category: "truss",
    widthM: 8.0, depthM: 0.60, heightM: 6.0,
    geometry: { kind: "goalpost", params: { spanM: 8.0, trimHeightM: 6.0, towers: 2, sectionM: 0.29, motorHoists: 2, loadRequiresEngineer: true } },
    material: M.metal, tags: ["truss", "goalpost", "stage", "rigging"], symbol: "SYM-TRUSS",
  },
  {
    componentId: "truss.foh.10m", name: "FOH Lighting Truss 10 m", category: "truss",
    widthM: 10.0, depthM: 0.60, heightM: 0.30,
    geometry: { kind: "truss_bar", params: { lengthM: 10.0, role: "foh", sectionM: 0.29, trimHeightM: 6.0, trimHeightRangeM: [5.0, 7.0], maxFixtures: 12, mountingDownstageM: 4.3, angleDeg: 45 } },
    material: M.metal, tags: ["truss", "foh", "lighting-position", "overhead"], symbol: "SYM-TRUSS",
  },
  {
    componentId: "truss.roof.12x10", name: "Stage Roof / Canopy 12 x 10 m", category: "truss",
    widthM: 12.0, depthM: 10.0, heightM: 8.0,
    geometry: { kind: "roof", params: { spanM: 12.0, depthM: 10.0, eaveM: 8.0, trimM: 8.0, roofLoadRequiresEngineer: true, windLoadAssessment: true } },
    material: M.metal, tags: ["truss", "roof", "canopy", "stage"], symbol: "SYM-TRUSS",
  },
  {
    componentId: "truss.roof.15x12", name: "Festival Stage Roof 15 x 12 m", category: "truss",
    widthM: 15.0, depthM: 12.0, heightM: 12.0,
    geometry: { kind: "roof", params: { spanM: 15.0, depthM: 12.0, eaveM: 10.0, trimM: 12.0, roofLoadRequiresEngineer: true, windLoadAssessment: true, requiresFirePermit: true } },
    material: M.metal, tags: ["truss", "roof", "festival", "stage", "outdoor"], symbol: "SYM-TRUSS",
  },

  // ── LED walls & cabinets (research §3.4) ──────────────────────────────────
  {
    componentId: "led.wall.4x2.25", name: "LED Wall 4 x 2.25 m (16:9)", category: "led",
    widthM: 4.0, depthM: 0.10, heightM: 2.25,
    geometry: { kind: "led_wall", params: { widthM: 4.0, heightM: 2.25, cabinetM: 0.5, pixelPitchMm: 3.9, bottomClearanceM: 0.75, avgPowerWPerM2: 250, peakPowerWPerM2: 600, frameDepthM: 0.1, serviceAccessM: 0.4 } },
    material: M.ledFrame, tags: ["led", "wall", "screen", "16:9", "small"], symbol: "SYM-LEDW",
  },
  {
    componentId: "led.wall.6x3", name: "LED Wall 6 x 3 m", category: "led",
    widthM: 6.0, depthM: 0.10, heightM: 3.0,
    geometry: { kind: "led_wall", params: { widthM: 6.0, heightM: 3.0, cabinetM: 0.5, pixelPitchMm: 3.9, bottomClearanceM: 0.75, avgPowerWPerM2: 250, peakPowerWPerM2: 600, frameDepthM: 0.1, serviceAccessM: 0.4 } },
    material: M.ledFrame, tags: ["led", "wall", "screen", "wedding", "corporate"], symbol: "SYM-LEDW",
  },
  {
    componentId: "led.wall.8x4", name: "LED Wall 8 x 4 m", category: "led",
    widthM: 8.0, depthM: 0.10, heightM: 4.0,
    geometry: { kind: "led_wall", params: { widthM: 8.0, heightM: 4.0, cabinetM: 0.5, pixelPitchMm: 3.9, bottomClearanceM: 0.75, avgPowerWPerM2: 250, peakPowerWPerM2: 600, frameDepthM: 0.1, serviceAccessM: 0.4 } },
    material: M.ledFrame, tags: ["led", "wall", "screen", "concert"], symbol: "SYM-LEDW",
  },
  {
    componentId: "led.wall.10x5", name: "LED Wall 10 x 5 m", category: "led",
    widthM: 10.0, depthM: 0.10, heightM: 5.0,
    geometry: { kind: "led_wall", params: { widthM: 10.0, heightM: 5.0, cabinetM: 0.5, pixelPitchMm: 4.8, bottomClearanceM: 0.75, avgPowerWPerM2: 250, peakPowerWPerM2: 600, frameDepthM: 0.1, serviceAccessM: 0.5, riggingRequired: true } },
    material: M.ledFrame, tags: ["led", "wall", "screen", "large", "festival"], symbol: "SYM-LEDW",
  },
  {
    componentId: "led.cabinet.500", name: "LED Wall Cabinet 500 x 500 mm", category: "led",
    widthM: 0.5, depthM: 0.10, heightM: 0.5,
    geometry: { kind: "panel", params: { panelType: "led_cabinet", widthM: 0.5, heightM: 0.5, depthM: 0.1, weightKg: 7.5, tileIncrementM: 0.5 } },
    material: M.ledFrame, tags: ["led", "cabinet", "500x500", "modular"], symbol: "SYM-LEDW",
  },
  {
    componentId: "led.cabinet.500x1000", name: "LED Wall Cabinet 500 x 1000 mm", category: "led",
    widthM: 0.5, depthM: 0.10, heightM: 1.0,
    geometry: { kind: "panel", params: { panelType: "led_cabinet", widthM: 0.5, heightM: 1.0, depthM: 0.1, weightKg: 13, tileIncrementM: 0.5 } },
    material: M.ledFrame, tags: ["led", "cabinet", "500x1000", "modular"], symbol: "SYM-LEDW",
  },

  // ── AV: screens & projectors ──────────────────────────────────────────────
  {
    componentId: "screen.projection.6x3.4", name: "16:9 Projection Screen 6 x 3.4 m", category: "av",
    widthM: 6.0, depthM: 0.30, heightM: 3.4,
    geometry: { kind: "screen", params: { widthM: 6.0, heightM: 3.4, aspect: "16:9", style: "fast_fold", bottomClearanceM: 0.6, firstRowMinMultiplier: 2.0, minimumViewingDistanceM: 2.0 } },
    material: { color: "#f7f7f7", metalness: 0, roughness: 0.85 }, tags: ["screen", "projection", "16:9", "conference", "keynote"], symbol: "SYM-LEDW",
  },
  {
    componentId: "screen.projection.4.8x2.7", name: "16:9 Projection Screen 4.8 x 2.7 m", category: "av",
    widthM: 4.8, depthM: 0.30, heightM: 2.7,
    geometry: { kind: "screen", params: { widthM: 4.8, heightM: 2.7, aspect: "16:9", style: "fast_fold", bottomClearanceM: 0.6, firstRowMinMultiplier: 2.0, minimumViewingDistanceM: 1.6 } },
    material: { color: "#f7f7f7", metalness: 0, roughness: 0.85 }, tags: ["screen", "projection", "16:9", "classroom", "training"], symbol: "SYM-LEDW",
  },
  {
    componentId: "projector.laser.10k", name: "Laser Projector 10,000 lm", category: "av",
    widthM: 0.50, depthM: 0.45, heightM: 0.30,
    geometry: { kind: "projector", params: { lumens: 10000, throwRatio: "1.2-1.7:1", weightKg: 22, powerW: 950, mount: "truss_or_riser", lensToScreenRequired: true } },
    material: M.black, tags: ["projector", "laser", "av", "screen"], symbol: "SYM-LEDW",
  },

  // ── Lighting fixtures (research §3.4) ─────────────────────────────────────
  {
    componentId: "lighting.par", name: "LED PAR Wash Light", category: "lighting",
    widthM: 0.25, depthM: 0.25, heightM: 0.30,
    geometry: { kind: "light", params: { fixtureType: "par", lumens: 8000, beamAngleDeg: 25, weightKg: 5, powerW: 180, mount: "truss_or_floor", clampAndSafetyBond: true } },
    material: M.black, tags: ["lighting", "par", "wash", "uplight", "truss"], symbol: "SYM-LIGHT",
  },
  {
    componentId: "lighting.movinghead", name: "Moving Head Spot / Beam / Wash", category: "lighting",
    widthM: 0.35, depthM: 0.30, heightM: 0.45,
    geometry: { kind: "moving_head", params: { panDeg: 540, tiltDeg: 270, powerW: 450, weightKg: 28, mount: "truss", clampAndSafetyBond: true } },
    material: M.black, tags: ["lighting", "moving-head", "spot", "beam", "wash", "truss"], symbol: "SYM-LIGHT",
  },
  {
    componentId: "lighting.followspot", name: "Follow Spot 1200 W on Stand", category: "lighting",
    widthM: 0.60, depthM: 0.60, heightM: 1.50,
    geometry: { kind: "followspot", params: { wattage: 1200, standHeightM: 1.5, throwM: 25, operatorRequired: true, iris: true } },
    material: M.black, tags: ["lighting", "followspot", "operator", "stage"], symbol: "SYM-LIGHT",
  },
  {
    componentId: "lighting.chandelier.1m", name: "Crystal Chandelier 1.0 m", category: "lighting",
    widthM: 1.0, depthM: 1.0, heightM: 1.2,
    geometry: { kind: "chandelier", params: { diameterM: 1.0, dropM: 1.2, weightKg: 35, bulbs: 12, mount: "ceiling_or_rigging_point", overhead: true, certifiedRiggingPointRequired: true } },
    material: { color: "#f5e6b8", metalness: 0.6, roughness: 0.2 }, tags: ["lighting", "chandelier", "decor", "overhead", "ballroom"], symbol: "SYM-LIGHT",
  },
  {
    componentId: "lighting.blinder.4lite", name: "4-Lite Audience Blinder", category: "lighting",
    widthM: 0.55, depthM: 0.25, heightM: 0.30,
    geometry: { kind: "blinder", params: { lamps: 4, powerW: 2600, weightKg: 9, mount: "truss", momentaryUse: true } },
    material: M.black, tags: ["lighting", "blinder", "audience", "truss", "concert"], symbol: "SYM-LIGHT",
  },
  {
    componentId: "lighting.tower.6m", name: "Mobile Lighting Tower 6 m", category: "lighting",
    widthM: 0.80, depthM: 0.80, heightM: 6.0,
    geometry: { kind: "truss_tower", params: { purpose: "lighting_tower", heightM: 6.0, lamps: 4, powerW: 1600, outriggerM: 1.0, ballastRequired: true, minDistanceFromAudienceM: 3.0 } },
    material: M.black, tags: ["lighting", "tower", "outdoor", "festival"], symbol: "SYM-LIGHT",
  },

  // ── Sound / audio (research §3.4) ─────────────────────────────────────────
  {
    componentId: "speaker.linearray.hang.8", name: "Flown Line Array Hang (8 boxes/side)", category: "sound",
    widthM: 0.73, depthM: 0.50, heightM: 2.0,
    geometry: { kind: "line_array", params: { boxes: 8, elementWidthM: 0.73, elementHeightM: 0.25, elementDepthM: 0.5, weightPerBoxKg: 26, horizontalCoverageDeg: 90, minBottomHeightM: 4.0, requiresRiggingEngineer: true, predictionSoftware: true } },
    material: M.black, tags: ["speaker", "line-array", "pa", "flown", "concert"], symbol: "SYM-LINEARR",
  },
  {
    componentId: "speaker.linearray.hang.12", name: "Flown Line Array Hang (12 boxes/side)", category: "sound",
    widthM: 0.73, depthM: 0.50, heightM: 3.0,
    geometry: { kind: "line_array", params: { boxes: 12, elementWidthM: 0.73, elementHeightM: 0.25, elementDepthM: 0.5, weightPerBoxKg: 26, horizontalCoverageDeg: 90, minBottomHeightM: 4.0, requiresRiggingEngineer: true, predictionSoftware: true, festival: true } },
    material: M.black, tags: ["speaker", "line-array", "pa", "flown", "festival"], symbol: "SYM-LINEARR",
  },
  {
    componentId: "speaker.point.top.15", name: "Point-Source Top Speaker on Tripod Stand", category: "sound",
    widthM: 1.0, depthM: 1.0, heightM: 2.2,
    geometry: { kind: "speaker", params: { role: "top", standBaseDiameterM: 1.0, speakerWidthM: 0.45, speakerDepthM: 0.45, speakerHeightM: 0.65, minHeightM: 1.8, maxHeightM: 2.5, guardStandBase: true } },
    material: M.black, tags: ["speaker", "point-source", "top", "tripod", "corporate"], symbol: "SYM-SPKR",
  },
  {
    componentId: "speaker.sub.18", name: "18 in Subwoofer (Ground Stack)", category: "sound",
    widthM: 0.60, depthM: 0.70, heightM: 0.80,
    geometry: { kind: "subwoofer", params: { driverInch: 18, weightKg: 52, poweredW: 1200, placement: "ground_stack", centreClusterPreferred: true, cardioidOption: true } },
    material: M.black, tags: ["speaker", "subwoofer", "sub", "18in", "low-end"], symbol: "SYM-SPKR",
  },
  {
    componentId: "speaker.frontfill", name: "Front Fill Speaker", category: "sound",
    widthM: 0.50, depthM: 0.35, heightM: 0.30,
    geometry: { kind: "speaker", params: { role: "frontfill", weightKg: 12, placement: "stage_lip", doNotBlockSteps: true } },
    material: M.black, tags: ["speaker", "front-fill", "stage-lip"], symbol: "SYM-SPKR",
  },
  {
    componentId: "speaker.delay.tower", name: "Delay Tower / Array 6 m Trim", category: "sound",
    widthM: 2.0, depthM: 2.0, heightM: 6.0,
    geometry: { kind: "speaker", params: { role: "delay", baseM: 2.0, trimHeightM: 6.0, arrayBoxes: 4, spacingFromMainM: [30, 60], delayAlignMs: [5, 15], engineerDesigned: true } },
    material: M.black, tags: ["speaker", "delay", "tower", "festival", "outdoor"], symbol: "SYM-SPKR",
  },
  {
    componentId: "monitor.stage.wedge", name: "Stage Monitor Wedge", category: "sound",
    widthM: 0.60, depthM: 0.45, heightM: 0.35,
    geometry: { kind: "monitor", params: { role: "stage_wedge", weightKg: 18, powerW: 600, angleDeg: 35 } },
    material: M.black, tags: ["monitor", "wedge", "stage", "foldback"], symbol: "SYM-SPKR",
  },
  {
    componentId: "microphone.wireless", name: "Wireless Handheld Microphone", category: "sound",
    widthM: 0.06, depthM: 0.06, heightM: 0.25,
    geometry: { kind: "microphone", params: { style: "handheld", band: "UHF", channels: 2, batteryHours: 8 } },
    material: M.black, tags: ["microphone", "wireless", "handheld", "mc"], symbol: "SYM-SPKR",
  },
  {
    componentId: "mixer.audio.digital.32", name: "Digital Mixing Console 32-Channel", category: "sound",
    widthM: 1.00, depthM: 0.65, heightM: 0.35,
    geometry: { kind: "mixer", params: { channels: 32, faders: 24, requiresTable: true, operatorZoneM: [1.2, 1.0] } },
    material: M.black, tags: ["mixer", "console", "audio", "foh", "av"], symbol: "SYM-FOH",
  },
  {
    componentId: "mixer.dj.console", name: "DJ Console / Booth 2.4 m", category: "sound",
    widthM: 2.4, depthM: 0.8, heightM: 1.05,
    geometry: { kind: "dj_console", params: { widthM: 2.4, depthM: 0.8, heightM: 1.05, channels: 4, laptopStands: 2, facade: true } },
    material: M.black, tags: ["dj", "console", "booth", "sangeet", "party"], symbol: "SYM-FOH",
  },
  {
    componentId: "foh.position", name: "FOH Mix + Lighting Control Position (3 x 2 m)", category: "sound",
    widthM: 3.0, depthM: 2.0, heightM: 0.40,
    geometry: { kind: "mixer", params: { role: "foh", riserHeightM: 0.4, riserHeightRangeM: [0.3, 0.6], minDistanceFromStageM: 15, distanceFromStageM: [15, 35], depthRatioRange: [0.5, 0.67], fenced: false, sightlineToStage: true } },
    material: M.carpet, tags: ["foh", "mix", "control", "sound", "lighting"], symbol: "SYM-FOH",
  },
  {
    componentId: "foh.festival.compound", name: "Festival FOH Compound (15 x 10 m)", category: "sound",
    widthM: 15.0, depthM: 10.0, heightM: 0.50,
    geometry: { kind: "mixer", params: { role: "foh_festival", fenced: true, riserHeightM: 0.5, distanceFromStageM: [35, 40], includesDelayAndLightingDesk: true, cableRampToStage: true } },
    material: M.carpet, tags: ["foh", "festival", "compound", "outdoor", "production"], symbol: "SYM-FOH",
  },

  // ── Power: generators, distro, cable ramps (research §2.5, §3.6) ──────────
  {
    componentId: "generator.100kva", name: "100 kVA Silent Generator (Skid)", category: "power",
    widthM: 2.85, depthM: 1.10, heightM: 1.60,
    geometry: { kind: "generator", params: { kva: 100, primeKw: 80, fuelL: 230, weightKg: 1950, noiseDbaAt7m: 66, minSetbackFromStageGuestsM: 15, fencedZoneM: [4, 3], clearAroundM: 1.5, bundPercent: 110, exhaustAwayFromGuests: true } },
    material: M.grey, tags: ["power", "generator", "100kva", "outdoor", "silent"], symbol: "SYM-GEN",
  },
  {
    componentId: "generator.250kva", name: "250 kVA Silent Generator (Skid)", category: "power",
    widthM: 3.90, depthM: 1.20, heightM: 1.95,
    geometry: { kind: "generator", params: { kva: 250, primeKw: 200, fuelL: 450, weightKg: 3200, noiseDbaAt7m: 72, minSetbackFromStageGuestsM: 15, fencedZoneM: [6, 4], clearAroundM: 2.0, bundPercent: 110, exhaustAwayFromGuests: true } },
    material: M.grey, tags: ["power", "generator", "250kva", "outdoor", "silent"], symbol: "SYM-GEN",
  },
  {
    componentId: "generator.250kva.trailer", name: "250 kVA Generator Trailer", category: "power",
    widthM: 5.54, depthM: 2.39, heightM: 2.77,
    geometry: { kind: "generator", params: { kva: 250, primeKw: 200, trailer: true, weightKg: 6100, noiseDbaAt7m: 73, minSetbackFromStageGuestsM: 15, fencedZoneM: [7, 4], clearAroundM: 2.0, bundPercent: 110, towAccessRequired: true } },
    material: M.grey, tags: ["power", "generator", "250kva", "trailer", "outdoor"], symbol: "SYM-GEN",
  },
  {
    componentId: "generator.500kva", name: "500 kVA Generator (Festival)", category: "power",
    widthM: 4.60, depthM: 1.50, heightM: 2.30,
    geometry: { kind: "generator", params: { kva: 500, primeKw: 400, fuelL: 900, weightKg: 5200, noiseDbaAt7m: 75, minSetbackFromStageGuestsM: 20, fencedZoneM: [8, 5], clearAroundM: 2.5, bundPercent: 110, exhaustAwayFromGuests: true } },
    material: M.grey, tags: ["power", "generator", "500kva", "festival", "outdoor"], symbol: "SYM-GEN",
  },
  {
    componentId: "distro.63a", name: "Power Distribution Board 63 A", category: "power",
    widthM: 0.60, depthM: 0.40, heightM: 0.80,
    geometry: { kind: "distro", params: { amps: 63, phases: 3, outlets: 6, rcd: true, ipRating: "IP44", earthLeakageProtected: true } },
    material: M.hazard, tags: ["power", "distro", "distribution", "63a"], symbol: "SYM-GEN",
  },
  {
    componentId: "distro.125a", name: "Three-Phase Distro 125 A", category: "power",
    widthM: 0.80, depthM: 0.50, heightM: 1.00,
    geometry: { kind: "distro", params: { amps: 125, phases: 3, outlets: 12, rcd: true, ipRating: "IP55", separateAudioCircuit: true } },
    material: M.hazard, tags: ["power", "distro", "distribution", "125a", "three-phase"], symbol: "SYM-GEN",
  },
  {
    componentId: "cable.ramp.1m", name: "Cable Ramp / Protector 1 m", category: "power",
    widthM: 1.0, depthM: 0.35, heightM: 0.05,
    geometry: { kind: "cable_ramp", params: { lengthM: 1.0, channelWidthM: 0.08, channels: 2, loadKg: 500, yellow: true, tripHazard: true } },
    material: M.hazard, tags: ["power", "cable-ramp", "cable", "route", "safety"], symbol: "SYM-CABLE",
  },
  {
    componentId: "fuel.bund", name: "Fuel Tank + Bund (230 L)", category: "power",
    widthM: 1.20, depthM: 0.80, heightM: 0.60,
    geometry: { kind: "fuel_bund", params: { tankL: 230, bundPercent: 110, fuelType: "diesel", keepAwayFromIgnition: true, noRefuelWhileRunning: true } },
    material: M.hazard, tags: ["power", "fuel", "bund", "diesel", "safety"], symbol: "SYM-GEN",
  },

  // ── Sanitation (research §3.6) ────────────────────────────────────────────
  {
    componentId: "toilet.standard", name: "Standard Portable Toilet", category: "sanitation",
    widthM: 1.15, depthM: 1.20, heightM: 2.30,
    geometry: { kind: "toilet", params: { units: 1, accessible: false, serviceClearFrontM: 3.0, serviceClearSideM: 0.9, doorSwing: "out" } },
    material: M.bluePlastic, tags: ["toilet", "portable", "sanitation", "wc"], symbol: "SYM-TOILET",
  },
  {
    componentId: "toilet.ada", name: "Accessible Portable Toilet", category: "sanitation",
    widthM: 1.65, depthM: 1.80, heightM: 2.30,
    geometry: { kind: "toilet", params: { units: 1, accessible: true, turningCircleM: 1.52, doorClearWidthM: 0.815, serviceClearFrontM: 3.0, serviceClearSideM: 0.9, firmLevelPad: true } },
    material: M.bluePlastic, tags: ["toilet", "portable", "accessible", "ada", "sanitation"], symbol: "SYM-TOILET-ADA",
  },
  {
    componentId: "toilet.trailer.4", name: "4-Station Restroom Trailer", category: "sanitation",
    widthM: 2.80, depthM: 5.80, heightM: 3.60,
    geometry: { kind: "toilet_trailer", params: { stations: 4, bodyLengthM: 4.3, bodyWidthM: 2.0, withTongueLengthM: 5.8, wasteGal: 400, freshWaterGal: 200, powerCircuits: 2, accessible: false, serviceTruckAccess: true } },
    material: M.cream, tags: ["toilet", "trailer", "restroom", "4-station", "sanitation"], symbol: "SYM-TOILET-ADA",
  },
  {
    componentId: "toilet.trailer.8", name: "8-Station Restroom Trailer", category: "sanitation",
    widthM: 2.60, depthM: 10.0, heightM: 3.60,
    geometry: { kind: "toilet_trailer", params: { stations: 8, bodyLengthM: 8.5, bodyWidthM: 2.6, withTongueLengthM: 10.0, wasteGal: 1100, freshWaterGal: 200, powerCircuits: 4, accessible: false, serviceTruckAccess: true } },
    material: M.cream, tags: ["toilet", "trailer", "restroom", "8-station", "sanitation"], symbol: "SYM-TOILET-ADA",
  },
  {
    componentId: "handwash.station", name: "Portable Handwash Station", category: "sanitation",
    widthM: 0.90, depthM: 0.60, heightM: 1.05,
    geometry: { kind: "handwash", params: { sinks: 1, waterL: 50, ratio: "1 per 2-4 toilets", soapAndPaper: true } },
    material: M.whiteMetal, tags: ["handwash", "sanitation", "hygiene"], symbol: "SYM-TOILET",
  },

  // ── Tents & canopies (research §3.3) ──────────────────────────────────────
  {
    componentId: "tent.hangar.10x20", name: "German Hangar Tent 10 x 20 m (200 m²)", category: "tent",
    widthM: 10.0, depthM: 20.0, heightM: 5.2,
    geometry: { kind: "tent", params: { style: "hangar", spanM: 10.0, lengthM: 20.0, bayM: 5.0, bays: 4, eaveM: 3.0, ridgeM: 5.2, internalColumns: false, areaM2: 200, perimeterInsetM: 1.5 } },
    material: M.pvc, tags: ["tent", "hangar", "marquee", "10x20", "200m2"], symbol: "SYM-TENT",
  },
  {
    componentId: "tent.hangar.15x30", name: "German Hangar Tent 15 x 30 m (450 m²)", category: "tent",
    widthM: 15.0, depthM: 30.0, heightM: 6.8,
    geometry: { kind: "tent", params: { style: "hangar", spanM: 15.0, lengthM: 30.0, bayM: 5.0, bays: 6, eaveM: 3.5, ridgeM: 6.8, internalColumns: false, areaM2: 450, perimeterInsetM: 1.5 } },
    material: M.pvc, tags: ["tent", "hangar", "marquee", "15x30", "450m2"], symbol: "SYM-TENT",
  },
  {
    componentId: "tent.hangar.20x30", name: "German Hangar Tent 20 x 30 m (600 m²)", category: "tent",
    widthM: 20.0, depthM: 30.0, heightM: 7.2,
    geometry: { kind: "tent", params: { style: "hangar", spanM: 20.0, lengthM: 30.0, bayM: 5.0, bays: 6, eaveM: 4.0, ridgeM: 7.2, internalColumns: false, areaM2: 600, perimeterInsetM: 2.0 } },
    material: M.pvc, tags: ["tent", "hangar", "marquee", "20x30", "600m2", "wedding"], symbol: "SYM-TENT",
  },
  {
    componentId: "tent.hangar.30x50", name: "German Hangar Tent 30 x 50 m (1,500 m²)", category: "tent",
    widthM: 30.0, depthM: 50.0, heightM: 9.0,
    geometry: { kind: "tent", params: { style: "hangar", spanM: 30.0, lengthM: 50.0, bayM: 5.0, bays: 10, eaveM: 5.0, ridgeM: 9.0, internalColumns: false, areaM2: 1500, perimeterInsetM: 2.0, windLoadPlan: true } },
    material: M.pvc, tags: ["tent", "hangar", "marquee", "30x50", "1500m2", "large"], symbol: "SYM-TENT",
  },
  {
    componentId: "tent.pagoda.3", name: "Pagoda Tent 3 x 3 m", category: "tent",
    widthM: 3.0, depthM: 3.0, heightM: 4.2,
    geometry: { kind: "pagoda", params: { spanM: 3.0, lengthM: 3.0, eaveM: 2.5, ridgeM: 4.2, linkable: true, areaM2: 9, posts: 4 } },
    material: M.pvc, tags: ["tent", "pagoda", "3x3", "registration", "security"], symbol: "SYM-TENT",
  },
  {
    componentId: "tent.pagoda.4", name: "Pagoda Tent 4 x 4 m", category: "tent",
    widthM: 4.0, depthM: 4.0, heightM: 4.8,
    geometry: { kind: "pagoda", params: { spanM: 4.0, lengthM: 4.0, eaveM: 2.5, ridgeM: 4.8, linkable: true, areaM2: 16, posts: 4 } },
    material: M.pvc, tags: ["tent", "pagoda", "4x4", "photo-booth", "bar"], symbol: "SYM-TENT",
  },
  {
    componentId: "tent.pagoda.6", name: "Pagoda Tent 6 x 6 m", category: "tent",
    widthM: 6.0, depthM: 6.0, heightM: 5.7,
    geometry: { kind: "pagoda", params: { spanM: 6.0, lengthM: 6.0, eaveM: 2.6, ridgeM: 5.7, linkable: true, areaM2: 36, posts: 4 } },
    material: M.pvc, tags: ["tent", "pagoda", "6x6", "dance-floor", "dj"], symbol: "SYM-TENT",
  },
  {
    componentId: "tent.pagoda.8", name: "Pagoda Tent 8 x 8 m", category: "tent",
    widthM: 8.0, depthM: 8.0, heightM: 6.0,
    geometry: { kind: "pagoda", params: { spanM: 8.0, lengthM: 8.0, eaveM: 2.5, ridgeM: 6.0, linkable: true, areaM2: 64, posts: 4 } },
    material: M.pvc, tags: ["tent", "pagoda", "8x8"], symbol: "SYM-TENT",
  },
  {
    componentId: "tent.pagoda.10", name: "Pagoda Tent 10 x 10 m", category: "tent",
    widthM: 10.0, depthM: 10.0, heightM: 6.6,
    geometry: { kind: "pagoda", params: { spanM: 10.0, lengthM: 10.0, eaveM: 2.8, ridgeM: 6.6, linkable: true, gutterJoin: true, areaM2: 100, posts: 4 } },
    material: M.pvc, tags: ["tent", "pagoda", "10x10", "linkable"], symbol: "SYM-TENT",
  },
  {
    componentId: "tent.shamiana.20", name: "Traditional Shamiana 20 x 20 ft (6.10 m)", category: "tent",
    widthM: 6.10, depthM: 6.10, heightM: 4.2,
    geometry: { kind: "shamiana", params: { sizeFt: 20, spanM: 6.1, eaveM: 2.0, centreM: 4.2, posts: 4, areaM2: 37, kanat: true, frill: true } },
    material: M.shamiana, tags: ["tent", "shamiana", "traditional", "indian", "20ft"], symbol: "SYM-TENT",
  },
  {
    componentId: "tent.shamiana.24", name: "Traditional Shamiana 24 x 24 ft (7.32 m)", category: "tent",
    widthM: 7.32, depthM: 7.32, heightM: 4.5,
    geometry: { kind: "shamiana", params: { sizeFt: 24, spanM: 7.32, eaveM: 2.0, centreM: 4.5, posts: 4, areaM2: 54, kanat: true, frill: true } },
    material: M.shamiana, tags: ["tent", "shamiana", "traditional", "indian", "24ft"], symbol: "SYM-TENT",
  },
  {
    componentId: "tent.shamiana.30", name: "Traditional Shamiana 30 x 30 ft (9.14 m)", category: "tent",
    widthM: 9.14, depthM: 9.14, heightM: 4.8,
    geometry: { kind: "shamiana", params: { sizeFt: 30, spanM: 9.14, eaveM: 2.05, centreM: 4.8, posts: 4, areaM2: 84, kanat: true, frill: true } },
    material: M.shamiana, tags: ["tent", "shamiana", "traditional", "indian", "30ft"], symbol: "SYM-TENT",
  },
  {
    componentId: "tent.shamiana.40", name: "Traditional Shamiana 40 x 40 ft (12.19 m)", category: "tent",
    widthM: 12.19, depthM: 12.19, heightM: 5.2,
    geometry: { kind: "shamiana", params: { sizeFt: 40, spanM: 12.19, eaveM: 2.1, centreM: 5.2, posts: 4, areaM2: 149, kanat: true, frill: true } },
    material: M.shamiana, tags: ["tent", "shamiana", "traditional", "indian", "40ft", "largest"], symbol: "SYM-TENT",
  },

  // ── Venue / BOH / climate / accessibility flooring ────────────────────────
  {
    componentId: "greenroom.small.3x4", name: "Small Green Room 3 x 4 m", category: "venue",
    widthM: 3.0, depthM: 4.0, heightM: 3.0,
    geometry: { kind: "green_room", params: { areaM2: 12, capacity: 6, features: ["vanity", "sofa", "garment_rack"], privateDoor: true } },
    material: M.cream, tags: ["green-room", "boh", "artist", "dressing"], symbol: "SYM-GREEN",
  },
  {
    componentId: "greenroom.medium.5x6", name: "Band Green Room 5 x 6 m", category: "venue",
    widthM: 5.0, depthM: 6.0, heightM: 3.0,
    geometry: { kind: "green_room", params: { areaM2: 30, capacity: 20, features: ["vanity", "vanity", "wardrobe_rack", "catering_table", "sofa"], privateDoor: true } },
    material: M.cream, tags: ["green-room", "boh", "artist", "dressing"], symbol: "SYM-GREEN",
  },
  {
    componentId: "greenroom.large.10x6", name: "Large Artist Hospitality Room 10 x 6 m", category: "venue",
    widthM: 10.0, depthM: 6.0, heightM: 3.0,
    geometry: { kind: "green_room", params: { areaM2: 60, capacity: 40, features: ["vanity", "wardrobe_rack", "catering_table", "sofa", "private_washroom"], privateDoor: true } },
    material: M.cream, tags: ["green-room", "boh", "artist", "hospitality", "vip"], symbol: "SYM-GREEN",
  },
  {
    componentId: "production.office.3x3", name: "Production / Show Office 3 x 3 m", category: "venue",
    widthM: 3.0, depthM: 3.0, heightM: 3.0,
    geometry: { kind: "green_room", params: { purpose: "production_office", areaM2: 9, features: ["desk", "printer", "radio_base", "charging_station"], nearStage: true } },
    material: M.cream, tags: ["production", "office", "boh", "crew"], symbol: "SYM-GREEN",
  },
  {
    componentId: "waste.station", name: "Waste & Recycling Station", category: "venue",
    widthM: 1.2, depthM: 1.2, heightM: 1.0,
    geometry: { kind: "box", params: { role: "waste_station", bins: 2, areaPer100GuestsM2: 2.5, screened: true, behindServiceLane: true } },
    material: M.leaf, tags: ["waste", "recycling", "boh", "services"], symbol: "SYM-COMPONENT",
  },
  {
    componentId: "walkway.mat.1.2x2.4", name: "Modular Walkway / Flooring Mat 1.2 x 2.4 m", category: "venue",
    widthM: 1.2, depthM: 2.4, heightM: 0.03,
    geometry: { kind: "panel", params: { panelType: "walkway_mat", thicknessM: 0.03, accessibleRoute: true, edgeRamps: "1:12", surfaces: ["lawn", "gravel", "mud", "sand"] } },
    material: { color: "#5c5f63", metalness: 0, roughness: 0.85 }, tags: ["walkway", "mat", "flooring", "accessible", "outdoor"], symbol: "SYM-COMPONENT",
  },
  {
    componentId: "cooler.air.2t", name: "Portable Air Cooler / AC Unit 2 Ton", category: "venue",
    widthM: 0.80, depthM: 0.50, heightM: 1.40,
    geometry: { kind: "cooler", params: { coolingTons: 2, powerW: 2500, coverageM2: 80, requiredCircuitA: 16, exhaustDuct: true } },
    material: M.whiteMetal, tags: ["cooler", "ac", "hvac", "climate", "indoor"], symbol: "SYM-COMPONENT",
  },
  {
    componentId: "cooler.evaporative", name: "Industrial Evaporative Cooler", category: "venue",
    widthM: 1.10, depthM: 0.70, heightM: 1.80,
    geometry: { kind: "cooler", params: { airflowM3h: 18000, waterTankL: 120, powerW: 1100, coverageM2: 120, outdoor: true } },
    material: M.whiteMetal, tags: ["cooler", "evaporative", "hvac", "outdoor", "climate"], symbol: "SYM-COMPONENT",
  },
  {
    componentId: "fan.misting", name: "Misting Fan", category: "venue",
    widthM: 0.70, depthM: 0.70, heightM: 1.80,
    geometry: { kind: "fan", params: { diameterM: 0.65, misting: true, coverageM2: 40, waterSupplyRequired: true, powerW: 250 } },
    material: M.whiteMetal, tags: ["fan", "misting", "cooling", "outdoor", "climate"], symbol: "SYM-COMPONENT",
  },
  {
    componentId: "heater.patio", name: "Patio Heater", category: "venue",
    widthM: 0.50, depthM: 0.50, heightM: 2.20,
    geometry: { kind: "heater", params: { fuel: "lpg", outputKw: 13, safetyRadiusM: 1.0, tipOverSwitch: true, keepAwayFromFabricM: 1.5 } },
    material: M.metal, tags: ["heater", "patio", "winter", "outdoor", "climate"], symbol: "SYM-COMPONENT",
  },

  // ── Decor: mandap, arches, backdrops, floral, signage, photo booths ───────
  {
    componentId: "mandap.3.6", name: "Small Mandap 3.6 x 3.6 m", category: "decor",
    widthM: 3.6, depthM: 3.6, heightM: 3.4,
    geometry: { kind: "mandap", params: { pillars: 4, riserM: 0.2, clearHeightM: 3.2, seats: "couple+priest", pherasClearM: 1.0, openFlameRequiresApproval: true, heroAsset: true } },
    material: M.marigold, tags: ["mandap", "wedding", "ritual", "hero", "indian"], symbol: "SYM-MANDAP",
  },
  {
    componentId: "mandap.4.5", name: "Standard Mandap 4.5 x 4.5 m", category: "decor",
    widthM: 4.5, depthM: 4.5, heightM: 3.6,
    geometry: { kind: "mandap", params: { pillars: 4, riserM: 0.25, clearHeightM: 3.4, seats: "couple+priest+parents", pherasClearM: 1.1, openFlameRequiresApproval: true, heroAsset: true } },
    material: M.marigold, tags: ["mandap", "wedding", "ritual", "hero", "indian"], symbol: "SYM-MANDAP",
  },
  {
    componentId: "mandap.6.0", name: "Grand Mandap 6.0 x 6.0 m", category: "decor",
    widthM: 6.0, depthM: 6.0, heightM: 4.2,
    geometry: { kind: "mandap", params: { pillars: 4, riserM: 0.3, clearHeightM: 3.9, seats: "extended_family", pherasClearM: 1.2, openFlameRequiresApproval: true, heroAsset: true } },
    material: M.marigold, tags: ["mandap", "wedding", "ritual", "grand", "hero", "indian"], symbol: "SYM-MANDAP",
  },
  {
    componentId: "arch.entry.floral", name: "Floral Entry Arch 3.0 m", category: "decor",
    widthM: 3.0, depthM: 0.6, heightM: 2.8,
    geometry: { kind: "arch", params: { spanM: 3.0, clearHeightM: 2.4, style: "floral", flowers: ["marigold", "rose", "jasmine"], lighting: true } },
    material: M.marigold, tags: ["arch", "entry", "floral", "decor", "welcome"], symbol: "SYM-MANDAP",
  },
  {
    componentId: "arch.stage.floral", name: "Stage Floral Arch 4.8 m", category: "decor",
    widthM: 4.8, depthM: 0.6, heightM: 3.4,
    geometry: { kind: "arch", params: { spanM: 4.8, clearHeightM: 3.0, style: "stage_floral", flowers: ["rose", "jasmine", "marigold"], lighting: true } },
    material: M.rose, tags: ["arch", "stage", "floral", "decor", "backdrop"], symbol: "SYM-MANDAP",
  },
  {
    componentId: "backdrop.floral.3x2.4", name: "Floral Backdrop 3.0 x 2.4 m", category: "decor",
    widthM: 3.0, depthM: 0.4, heightM: 2.4,
    geometry: { kind: "backdrop", params: { widthM: 3.0, heightM: 2.4, style: "floral", freestanding: true, panels: 2 } },
    material: M.rose, tags: ["backdrop", "floral", "decor", "stage", "photo"], symbol: "SYM-BACKDROP",
  },
  {
    componentId: "entry.gate.6m", name: "Decorated Entry Gate 6 m", category: "decor",
    widthM: 6.0, depthM: 0.8, heightM: 3.6,
    geometry: { kind: "entry_gate", params: { spanM: 6.0, clearHeightM: 3.0, flowers: true, lighting: true, anchored: true, keepExitClear: true } },
    material: M.marigold, tags: ["entry", "gate", "welcome", "decor", "entrance"], symbol: "SYM-DOOR-EXIT",
  },
  {
    componentId: "floral.pillar.1.6", name: "Floral Pillar Arrangement", category: "decor",
    widthM: 0.6, depthM: 0.6, heightM: 1.6,
    geometry: { kind: "floral", params: { style: "pillar", heightM: 1.6, flowers: ["marigold", "rose"], leaves: true } },
    material: M.marigold, tags: ["floral", "pillar", "decor", "entry"], symbol: "SYM-DECOR",
  },
  {
    componentId: "floral.stage.edge.2m", name: "Stage Edge Floral Arrangement 2.0 m", category: "decor",
    widthM: 2.0, depthM: 0.6, heightM: 0.8,
    geometry: { kind: "floral", params: { style: "stage_edge", lengthM: 2.0, heightM: 0.8, flowers: ["rose", "marigold", "jasmine"] } },
    material: M.marigold, tags: ["floral", "stage", "edge", "decor"], symbol: "SYM-DECOR",
  },
  {
    componentId: "centerpiece.table.round", name: "Table Centerpiece (Floral)", category: "decor",
    widthM: 0.35, depthM: 0.35, heightM: 0.45,
    geometry: { kind: "centerpiece", params: { style: "floral", heightM: 0.45, vase: true, flowers: ["rose", "marigold"] } },
    material: M.rose, tags: ["centerpiece", "table", "floral", "decor"], symbol: "SYM-DECOR",
  },
  {
    componentId: "centerpiece.tall.0.9", name: "Tall Centerpiece Stand 0.9 m", category: "decor",
    widthM: 0.40, depthM: 0.40, heightM: 0.90,
    geometry: { kind: "centerpiece", params: { style: "tall_stand", heightM: 0.9, flowers: ["rose", "orchid"], sightlineFriendly: true } },
    material: M.gold, tags: ["centerpiece", "tall", "table", "floral", "decor"], symbol: "SYM-DECOR",
  },
  {
    componentId: "walkway.aisle.1.5x6", name: "Decorated Aisle Runner 1.5 x 6 m", category: "decor",
    widthM: 1.5, depthM: 6.0, heightM: 0.02,
    geometry: { kind: "panel", params: { panelType: "aisle_runner", widthM: 1.5, lengthM: 6.0, thicknessM: 0.02, runner: true, aisleWidthM: 1.5 } },
    material: M.ivory, tags: ["walkway", "aisle", "runner", "decor", "ceremony"], symbol: "SYM-COMPONENT",
  },
  {
    componentId: "planter.tall.1.8", name: "Tall Planter with Plant 1.8 m", category: "decor",
    widthM: 0.6, depthM: 0.6, heightM: 1.8,
    geometry: { kind: "planter", params: { style: "tall_palm", potDiameterM: 0.6, plantHeightM: 1.8, potColor: "brown" } },
    material: M.leaf, tags: ["planter", "plant", "decor", "entry", "outdoor"], symbol: "SYM-DECOR",
  },
  {
    componentId: "planter.box.1.2", name: "Rectangular Planter Box 1.2 m", category: "decor",
    widthM: 1.2, depthM: 0.4, heightM: 0.9,
    geometry: { kind: "planter", params: { style: "boxwood", lengthM: 1.2, depthM: 0.4, heightM: 0.9 } },
    material: M.leaf, tags: ["planter", "box", "hedge", "decor", "outdoor"], symbol: "SYM-DECOR",
  },
  {
    componentId: "signage.welcome", name: "Welcome Signage Board", category: "decor",
    widthM: 1.2, depthM: 0.4, heightM: 1.8,
    geometry: { kind: "signage", params: { style: "welcome_board", doubleSided: true, freestanding: true, textTemplate: "Welcome to {eventName}" } },
    material: M.ivory, tags: ["signage", "welcome", "board", "decor", "entry"], symbol: "SYM-COMPONENT",
  },
  {
    componentId: "signage.directional", name: "Directional Wayfinding Sign", category: "decor",
    widthM: 0.6, depthM: 0.4, heightM: 1.5,
    geometry: { kind: "signage", params: { style: "directional", panels: 3, freestanding: true } },
    material: M.darkWood, tags: ["signage", "direction", "wayfinding", "decor"], symbol: "SYM-COMPONENT",
  },
  {
    componentId: "photo.booth.backdrop", name: "Photo Booth Backdrop 2.4 x 2.4 m", category: "photo",
    widthM: 2.4, depthM: 2.4, heightM: 2.4,
    geometry: { kind: "photo_booth", params: { backdropWidthM: 2.4, backdropHeightM: 2.4, useWidthM: 3.0, useDepthM: 3.0, minCeilingClearanceM: 2.4, queueOutside: true, keepOffExits: true } },
    material: M.rose, tags: ["photo-booth", "backdrop", "activation", "guest-services"], symbol: "SYM-PHOTO",
  },
  {
    componentId: "photo.booth360", name: "360° Video Booth", category: "photo",
    widthM: 3.4, depthM: 3.4, heightM: 2.6,
    geometry: { kind: "photo_booth", params: { shape: "round", clearDiameterM: 3.4, platformM: 1.0, armHeightM: 2.4, queueOutside: true, minQueueZoneM: [3.4, 3.4] } },
    material: M.black, tags: ["photo-booth", "360", "video", "activation"], symbol: "SYM-PHOTO",
  },

  // ── Catering: buffet, live counters, bars, food stalls (research §3.5) ────
  {
    componentId: "buffet.table.8ft", name: "8 ft Buffet Table (Single-Sided)", category: "catering",
    widthM: 2.44, depthM: 0.76, heightM: 0.90,
    geometry: { kind: "buffet", params: { lengthM: 2.44, depthM: 0.76, heightM: 0.9, doubleSided: false, guestLaneM: 1.2, minGuestLaneM: 0.9, serviceLaneM: 0.9, metresPerChafer: 0.6, chafingCapacity: 6 } },
    material: M.linen, tags: ["buffet", "catering", "8ft", "single-sided", "food"], symbol: "SYM-BUFFET",
  },
  {
    componentId: "buffet.island.4.9m", name: "Double-Sided Buffet Island 4.9 m", category: "catering",
    widthM: 4.9, depthM: 0.80, heightM: 0.90,
    geometry: { kind: "buffet", params: { lengthM: 4.9, depthM: 0.8, heightM: 0.9, doubleSided: true, guestLaneEachSideM: 1.3, minGuestLaneM: 0.9, serviceAccessEndsM: 0.9, queueDepthM: 2.0, servesGuests: 120 } },
    material: M.linen, tags: ["buffet", "catering", "island", "double-sided", "food"], symbol: "SYM-BUFFET",
  },
  {
    componentId: "buffet.island.7.32m", name: "Double-Sided Buffet Island 7.3 m", category: "catering",
    widthM: 7.32, depthM: 0.80, heightM: 0.90,
    geometry: { kind: "buffet", params: { lengthM: 7.32, depthM: 0.8, heightM: 0.9, doubleSided: true, guestLaneEachSideM: 1.4, minGuestLaneM: 0.9, serviceAccessEndsM: 1.0, queueDepthM: 2.0, servesGuests: 160 } },
    material: M.linen, tags: ["buffet", "catering", "island", "double-sided", "large"], symbol: "SYM-BUFFET",
  },
  {
    componentId: "live.counter.2.4", name: "Live Cooking / Chaat Counter 2.4 m", category: "catering",
    widthM: 2.4, depthM: 0.90, heightM: 0.90,
    geometry: { kind: "counter", params: { lengthM: 2.4, depthM: 0.9, heightM: 0.9, cookLaneM: 1.0, guestLaneM: 1.2, heatClearanceM: 1.5, openFlame: true, requiresFireApproval: true, servesPerHour: 55 } },
    material: M.whiteMetal, tags: ["live-counter", "catering", "chaat", "cooking", "food"], symbol: "SYM-BUFFET",
  },
  {
    componentId: "live.counter.1.8", name: "Live Counter 1.8 m", category: "catering",
    widthM: 1.8, depthM: 0.90, heightM: 0.90,
    geometry: { kind: "counter", params: { lengthM: 1.8, depthM: 0.9, heightM: 0.9, cookLaneM: 1.0, guestLaneM: 1.2, heatClearanceM: 1.5, openFlame: false, servesPerHour: 45 } },
    material: M.whiteMetal, tags: ["live-counter", "catering", "food", "small"], symbol: "SYM-BUFFET",
  },
  {
    componentId: "dessert.cart", name: "Dessert / Candy Cart", category: "catering",
    widthM: 1.2, depthM: 0.70, heightM: 1.1,
    geometry: { kind: "counter", params: { cart: true, wheels: true, lengthM: 1.2, depthM: 0.7, heightM: 1.1, displayOnly: true } },
    material: M.wood, tags: ["dessert", "cart", "catering", "display"], symbol: "SYM-BUFFET",
  },
  {
    componentId: "bar.straight.6ft", name: "6 ft Straight Bar", category: "catering",
    widthM: 1.83, depthM: 0.60, heightM: 1.10,
    geometry: { kind: "bar", params: { shape: "straight", lengthM: 1.83, depthM: 0.6, heightM: 1.1, bartenders: 1, servesGuests: 75, staffLaneM: 0.9, backBarDepthM: 0.45, queueDepthM: 1.8, minBarFrontPer100GuestsM: 1.52 } },
    material: M.darkWood, tags: ["bar", "beverage", "6ft", "catering"], symbol: "SYM-BAR",
  },
  {
    componentId: "bar.straight.8ft", name: "8 ft Straight Bar", category: "catering",
    widthM: 2.44, depthM: 0.60, heightM: 1.10,
    geometry: { kind: "bar", params: { shape: "straight", lengthM: 2.44, depthM: 0.6, heightM: 1.1, bartenders: 2, servesGuests: 125, staffLaneM: 0.9, backBarDepthM: 0.45, queueDepthM: 2.0, keepAwayFromStageM: 8.0 } },
    material: M.darkWood, tags: ["bar", "beverage", "8ft", "catering", "standard"], symbol: "SYM-BAR",
  },
  {
    componentId: "bar.round.12ft", name: "Round Island Bar 12 ft", category: "catering",
    widthM: 3.66, depthM: 3.66, heightM: 1.10,
    geometry: { kind: "bar", params: { shape: "round", diameterM: 3.66, heightM: 1.1, stations: 4, staffInside: true, queueClearM: 3.0 } },
    material: M.darkWood, tags: ["bar", "beverage", "round", "island", "large"], symbol: "SYM-BAR",
  },
  {
    componentId: "bar.back.6ft", name: "Back Bar / Cooler 6 ft", category: "catering",
    widthM: 1.83, depthM: 0.45, heightM: 1.20,
    geometry: { kind: "bar", params: { role: "back_bar", lengthM: 1.83, depthM: 0.45, heightM: 1.2, coolers: 2, iceBins: 1, glassware: true } },
    material: M.metal, tags: ["bar", "back-bar", "cooler", "beverage", "catering"], symbol: "SYM-BAR",
  },
  {
    componentId: "chafing.dish", name: "Full-Size Chafing Dish", category: "catering",
    widthM: 0.53, depthM: 0.33, heightM: 0.30,
    geometry: { kind: "box", params: { role: "chafing_dish", capacityL: 9, spacingM: 0.6, heatSource: "gel_or_electric", sitsOnBuffet: true } },
    material: M.metal, tags: ["chafing", "buffet", "catering", "equipment"], symbol: "SYM-DECOR",
  },
  {
    componentId: "food.stall.3x3", name: "Food Stall 3 x 3 m", category: "catering",
    widthM: 3.0, depthM: 3.0, heightM: 2.6,
    geometry: { kind: "food_stall", params: { vendor: 1, frontClearM: 1.0, cylinderSeparationM: 3.0, lpg: true, fireExtinguisher: true, canopyHeightM: 2.6 } },
    material: M.pvc, tags: ["food-stall", "catering", "festival", "vendor"], symbol: "SYM-KITCHEN",
  },
  {
    componentId: "kitchen.tent.5x5", name: "Catering / Kitchen Tent 5 x 5 m", category: "catering",
    widthM: 5.0, depthM: 5.0, heightM: 4.8,
    geometry: { kind: "tent", params: { style: "pagoda", purpose: "kitchen", eaveM: 2.5, ridgeM: 4.8, areaM2: 25, noGuestAccess: true, cylinderSeparationM: 3.0, ventilated: true } },
    material: M.pvc, tags: ["kitchen", "catering", "boh", "tent", "back-of-house"], symbol: "SYM-KITCHEN",
  },
  {
    componentId: "water.station", name: "Water Refill Station", category: "catering",
    widthM: 0.90, depthM: 0.90, heightM: 1.10,
    geometry: { kind: "counter", params: { role: "water_station", queueDepthM: 1.5, servesGuests: 200, taps: 2, chilled: true } },
    material: M.whiteMetal, tags: ["water", "station", "catering", "guest-services"], symbol: "SYM-BUFFET",
  },

  // ── Registration (research §2.5, §3.6) ────────────────────────────────────
  {
    componentId: "registration.table.6ft", name: "Registration / Check-In Table 6 ft", category: "registration",
    widthM: 1.83, depthM: 0.76, heightM: 0.74,
    geometry: { kind: "registration_desk", params: { lengthM: 1.83, depthM: 0.76, heightM: 0.74, lanes: 1, tablets: 2, printer: true, staffBehindM: 1.2, queueLaneM: 1.2, queueLengthM: 5.0, throughputPerHour: 120 } },
    material: M.linen, tags: ["registration", "check-in", "guest-services", "6ft"], symbol: "SYM-REGN",
  },
  {
    componentId: "registration.table.8ft", name: "Registration / Check-In Table 8 ft", category: "registration",
    widthM: 2.44, depthM: 0.76, heightM: 0.74,
    geometry: { kind: "registration_desk", params: { lengthM: 2.44, depthM: 0.76, heightM: 0.74, lanes: 2, tablets: 3, printer: true, staffBehindM: 1.2, queueLaneM: 1.2, queueLengthM: 5.0, throughputPerHour: 240 } },
    material: M.linen, tags: ["registration", "check-in", "guest-services", "8ft"], symbol: "SYM-REGN",
  },
  {
    componentId: "registration.access", name: "Accessible Registration Counter", category: "registration",
    widthM: 1.10, depthM: 0.76, heightM: 0.80,
    geometry: { kind: "registration_desk", params: { lengthM: 1.1, depthM: 0.76, heightM: 0.8, heightRangeM: [0.76, 0.86], accessible: true, kneeClearanceM: 0.76, onAccessibleRoute: true } },
    material: M.linen, tags: ["registration", "accessible", "ada", "check-in", "guest-services"], symbol: "SYM-REGN",
  },

  // ── Security (research §3.6) ──────────────────────────────────────────────
  {
    componentId: "security.wtmd", name: "Walk-Through Metal Detector", category: "security",
    widthM: 0.87, depthM: 0.64, heightM: 2.26,
    geometry: { kind: "security_gate", params: { passageWidthM: 0.73, passageHeightM: 2.0, laneZoneM: [1.2, 2.4], searchSideM: 1.5, keepFromSteelM: 1.0, keepFromElectricalM: 2.0, accessibleBypass: true } },
    material: M.whiteMetal, tags: ["security", "wtmd", "screening", "metal-detector", "entry"], symbol: "SYM-WTMD",
  },
  {
    componentId: "security.table", name: "Bag Search Table", category: "security",
    widthM: 1.83, depthM: 0.60, heightM: 0.74,
    geometry: { kind: "rect_table", params: { role: "bag_search", lengthM: 1.83, depthM: 0.6, heightM: 0.74, lanesServed: 2, searchSideClearM: 1.5 } },
    material: M.linen, tags: ["security", "bag-search", "table", "screening", "entry"], symbol: "SYM-TABLE-RECT",
  },
  {
    componentId: "firstaid.post", name: "First Aid / Medical Post 3 x 3 m", category: "venue",
    widthM: 3.0, depthM: 3.0, heightM: 2.6,
    geometry: { kind: "first_aid", params: { areaM2: 9, minAreaM2: 9, preferredAreaM2: 12, cot: true, chair: true, handwash: true, sharpsBin: true, ambulanceAccess: true, signedFromAllZones: true } },
    material: M.cream, tags: ["first-aid", "medical", "safety", "ops", "guest-services"], symbol: "SYM-FIRST-AID",
  },
  {
    componentId: "security.post", name: "Security / Control Post 2 x 3 m", category: "security",
    widthM: 2.0, depthM: 3.0, heightM: 2.6,
    geometry: { kind: "security_post", params: { areaM2: 6, radio: true, cctvMonitor: true, lostAndFound: true, viewOfEntrance: true } },
    material: M.cream, tags: ["security", "control", "post", "cctv", "ops"], symbol: "SYM-WTMD",
  },

  // ── Barricades & queue (research §3.6, §4 CL-12/13) ───────────────────────
  {
    componentId: "barricade.crowd.2m", name: "Crowd Control Barricade 2 m", category: "barricade",
    widthM: 2.0, depthM: 0.50, heightM: 1.10,
    geometry: { kind: "barricade", params: { segmentLengthM: 2.0, style: "steel_fence", gate: false, weightKg: 18, feetDepthM: 0.5 } },
    material: M.metal, tags: ["barricade", "crowd", "fence", "2m", "safety"], symbol: "SYM-BARRIER",
  },
  {
    componentId: "barricade.stage.front.2m", name: "Front-of-Stage Barrier 2 m", category: "barricade",
    widthM: 2.0, depthM: 0.60, heightM: 1.20,
    geometry: { kind: "barricade", params: { segmentLengthM: 2.0, style: "stage_barrier", gate: false, pitDepthM: 2.0, minPitDepthM: 1.5, engineerSpecRequired: true } },
    material: M.metal, tags: ["barricade", "stage", "front-barrier", "pit", "concert"], symbol: "SYM-BARRIER",
  },
  {
    componentId: "barricade.gate.2m", name: "Barricade Gate 2 m", category: "barricade",
    widthM: 2.0, depthM: 0.60, heightM: 1.20,
    geometry: { kind: "barricade", params: { segmentLengthM: 2.0, style: "stage_barrier", gate: true, clearWidthM: 2.0, opensTowardStage: true, unlockableFromPit: true } },
    material: M.metal, tags: ["barricade", "gate", "pit-exit", "2m", "safety"], symbol: "SYM-BARRIER",
  },
  {
    componentId: "barricade.queue.stanchion", name: "Queue Stanchion + Belt", category: "barricade",
    widthM: 0.40, depthM: 0.40, heightM: 0.95,
    geometry: { kind: "barricade", params: { role: "stanchion", beltLengthM: 1.5, laneWidthM: 1.0, queuePerGuestM: 0.6, keepOutOfExits: true } },
    material: M.metal, tags: ["queue", "stanchion", "barricade", "guest-services"], symbol: "SYM-BARRIER",
  },

  // ── SFX — high-risk assets (research §3.7, CL-24) ─────────────────────────
  {
    componentId: "sfx.coldspark", name: "Cold Spark Machine", category: "sfx",
    widthM: 0.30, depthM: 0.30, heightM: 0.30,
    geometry: { kind: "sfx", params: { effectHeightM: 2.4, safetyRadiusM: 3.0, clearanceAboveM: 1.0, approvedInTents: false, requiresPermit: true, requiresLicensedOperator: true, requiresFireWatch: true, combustiblesClearM: 3.0 } },
    material: M.black, tags: ["sfx", "cold-spark", "pyrotechnic", "permit", "licensed-operator"], symbol: "SYM-SFX",
  },
  {
    componentId: "sfx.co2.jet", name: "CO₂ Jet / Cannon", category: "sfx",
    widthM: 0.40, depthM: 0.40, heightM: 0.80,
    geometry: { kind: "sfx", params: { plumeM: 9.0, safetyRadiusM: 3.0, ejectionClearM: 6.0, aimUpward: true, neverAtPeople: true, requiresVentilation: true, requiresLicensedOperator: true, cylindersSecuredUpright: true } },
    material: M.black, tags: ["sfx", "co2", "jet", "cannon", "licensed-operator"], symbol: "SYM-SFX",
  },
  {
    componentId: "sfx.co2.lowfog", name: "Low-Lying CO₂ Fog Machine", category: "sfx",
    widthM: 0.60, depthM: 0.50, heightM: 0.50,
    geometry: { kind: "sfx", params: { fogZoneRadiusM: 4.5, minClearM: 3.0, noPeopleInFog: true, requiresCo2Monitoring: true, enclosedRoomAssessment: true, requiresVentilation: true } },
    material: M.black, tags: ["sfx", "co2", "low-fog", "dance-floor", "safety"], symbol: "SYM-SFX",
  },
  {
    componentId: "sfx.haze", name: "Haze / Smoke Machine", category: "sfx",
    widthM: 0.50, depthM: 0.40, heightM: 0.35,
    geometry: { kind: "sfx", params: { requiresFireApproval: true, mayIsolateSmokeDetectors: true, neverCoverDetectors: true, fluid: "water_based", keepOffExitRoutes: true, coordinateHvac: true } },
    material: M.black, tags: ["sfx", "haze", "smoke", "atmospheric", "fire-approval"], symbol: "SYM-SFX",
  },
  {
    componentId: "sfx.confetti", name: "Confetti / Streamer Machine", category: "sfx",
    widthM: 0.40, depthM: 0.40, heightM: 0.50,
    geometry: { kind: "sfx", params: { flameRetardantPaper: true, keepFromSparks: true, keepFromAirIntakes: true, keepOffFloorEgress: true, cleanupPlan: true } },
    material: M.black, tags: ["sfx", "confetti", "streamers", "first-dance", "cleanup"], symbol: "SYM-SFX",
  },
];

export interface SeedDesignComponentReportItem {
  componentId: string;
  name: string;
  category: string;
  action: "would_create" | "created" | "merged" | "unchanged";
}

export interface SeedDesignComponentsReport {
  apply: boolean;
  collection: string;
  total: number;
  summary: {
    created: number;
    merged: number;
    unchanged: number;
    wouldCreate: number;
  };
  components: SeedDesignComponentReportItem[];
  applied: boolean;
}

let cachedSeeds: DesignComponent[] | null = null;

/** Builds + validates the full official catalog once (fails fast on bad specs). */
export function getDesignComponentSeeds(): DesignComponent[] {
  if (cachedSeeds) return cachedSeeds;
  const seeds: DesignComponent[] = [];
  const problems: string[] = [];
  for (const spec of DESIGN_COMPONENT_SPECS) {
    const { component, errors } = validateSeedSpec(spec);
    if (!component || errors.length > 0) {
      problems.push(`${spec.componentId}: ${errors.map((e) => `${e.field} (${e.message})`).join("; ")}`);
      continue;
    }
    seeds.push(component);
  }
  if (problems.length > 0) {
    throw new Error(`Invalid design component seeds:\n${problems.join("\n")}`);
  }
  const seen = new Set<string>();
  for (const seed of seeds) {
    if (seen.has(seed.componentId)) {
      throw new Error(`Duplicate design component seed componentId: ${seed.componentId}`);
    }
    seen.add(seed.componentId);
  }
  cachedSeeds = seeds;
  return seeds;
}

function validateSeedSpec(spec: DesignComponentSpec) {
  return validateComponentInput(
    {
      ...spec,
      active: true,
      version: 1,
      source: "official_catalog",
      has3D: spec.has3D !== false,
      has2D: spec.has2D !== false,
    },
    null
  );
}

function isPlainRecord(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/** Fills only missing keys (recursively for plain objects). Never overwrites existing values. */
function fillMissingFields(
  existing: Record<string, any>,
  seed: Record<string, any>
): { merged: Record<string, any>; changed: boolean } {
  const merged: Record<string, any> = { ...existing };
  let changed = false;
  for (const [key, value] of Object.entries(seed)) {
    if (key === "createdAt" || key === "updatedAt") continue;
    const current = merged[key];
    if (current === undefined || current === null) {
      merged[key] = value;
      changed = true;
    } else if (isPlainRecord(value) && isPlainRecord(current)) {
      const nested = fillMissingFields(current, value);
      if (nested.changed) {
        merged[key] = nested.merged;
        changed = true;
      }
    }
  }
  return { merged, changed };
}

export async function seedDesignComponents(options: {
  apply: boolean;
}): Promise<SeedDesignComponentsReport> {
  const apply = options.apply === true;
  const seeds = getDesignComponentSeeds();
  const report: SeedDesignComponentsReport = {
    apply,
    collection: DESIGN_COMPONENTS_COLLECTION,
    total: seeds.length,
    summary: { created: 0, merged: 0, unchanged: 0, wouldCreate: 0 },
    components: [],
    applied: false,
  };

  if (!apply) {
    // Dry run: no Firestore reads or writes. Validates every spec locally.
    for (const seed of seeds) {
      report.summary.wouldCreate += 1;
      report.components.push({
        componentId: seed.componentId,
        name: seed.name,
        category: seed.category,
        action: "would_create",
      });
    }
    console.log(
      `[dry-run] ${DESIGN_COMPONENTS_COLLECTION}: ${seeds.length} official components validated ` +
        `(would create if missing; existing docs only get missing fields merged).`
    );
    console.log("Dry run only — no Firestore reads/writes. Re-run with --apply to seed design components.");
    return report;
  }

  const nowIso = new Date().toISOString();
  for (const seed of seeds) {
    const ref = db.collection(DESIGN_COMPONENTS_COLLECTION).doc(seed.componentId);
    const snap = await ref.get();
    if (!snap.exists) {
      const doc: DesignComponent = {
        ...seed,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await ref.set(doc);
      report.summary.created += 1;
      report.components.push({
        componentId: seed.componentId,
        name: seed.name,
        category: seed.category,
        action: "created",
      });
      continue;
    }
    const existingRaw = isPlainRecord(snap.data()) ? (snap.data() as Record<string, any>) : {};
    const { merged, changed } = fillMissingFields(existingRaw, seed);
    if (changed) {
      const mergedDoc = {
        ...merged,
        componentId: merged.componentId || seed.componentId,
        createdAt: merged.createdAt || nowIso,
        updatedAt: nowIso,
      };
      await ref.set(mergedDoc);
      report.summary.merged += 1;
      report.components.push({
        componentId: seed.componentId,
        name: seed.name,
        category: seed.category,
        action: "merged",
      });
    } else {
      report.summary.unchanged += 1;
      report.components.push({
        componentId: seed.componentId,
        name: seed.name,
        category: seed.category,
        action: "unchanged",
      });
    }
  }
  report.applied = true;
  console.log(
    `Design component seed applied: ${report.summary.created} created, ${report.summary.merged} merged, ` +
      `${report.summary.unchanged} unchanged (total ${report.total}).`
  );
  return report;
}

if (require.main === module) {
  const args = new Set(process.argv.slice(2));
  const apply = args.has("--apply") && !args.has("--dry-run");
  seedDesignComponents({ apply })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Design component seed failed:", err);
      process.exit(1);
    });
}
