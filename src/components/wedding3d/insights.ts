import type { DesignObject, DesignPlan } from "./types";
import { footprintOfObject, validatePlacement } from "./validation";

/* ------------------------------------------------------------------ */
/* Speakers + sound coverage                                           */
/* ------------------------------------------------------------------ */

export interface SpeakerInfo {
  id: string;
  label: string;
  /** Plan-space centre (metres). */
  x: number;
  y: number;
  /** Clockwise rotation in degrees; 0 faces down-plan / south. */
  rotationDeg: number;
  power: number;
}

export function isSpeakerObject(object: DesignObject): boolean {
  const type = String(object.type || "").toLowerCase();
  const label = String(object.label || "").toLowerCase();
  if (type.includes("speaker") || type.includes("subwoofer") || type.includes("line_array") || type.includes("line array")) {
    return true;
  }
  if (label.includes("speaker") || label.includes("subwoofer") || label.includes("line array")) return true;
  // Catalog audio items that are not mapped to speaker_stack may still be speakers.
  const categoryish = `${type} ${label}`;
  return (object.layer === "equipment" || object.layer === "rigging") && /\b(pa|audio|sound)\b/.test(categoryish) && !/light|truss|par\b/.test(categoryish);
}

export function findSpeakers(plan: DesignPlan): SpeakerInfo[] {
  return plan.objects.filter(isSpeakerObject).map((o) => {
    const area = Math.max(0.2, o.width * o.depth);
    const power = Math.max(0.72, Math.min(2.1, area / (0.75 * 0.75)));
    return {
      id: o.id,
      label: o.label,
      x: o.x,
      y: o.y,
      rotationDeg: o.rotation || 0,
      power,
    };
  });
}

export interface SoundCoverage {
  cols: number;
  rows: number;
  widthM: number;
  lengthM: number;
  values: Float32Array;
  speakers: SpeakerInfo[];
  average: number;
  goodPercent: number;
  strongPercent: number;
  peak: number;
}

/** Plan-space direction vector for a clockwise rotation (0 = south). */
export function speakerDirection(rotationDeg: number): { x: number; y: number } {
  const rad = (rotationDeg * Math.PI) / 180;
  return { x: -Math.sin(rad), y: Math.cos(rad) };
}

/**
 * Lightweight relative sound pressure map. It is a planning illustration
 * (inverse-distance + forward directivity), not a calibrated acoustic simulation.
 */
export function computeSoundCoverage(plan: DesignPlan): SoundCoverage {
  const W = plan.room.widthM;
  const L = plan.room.lengthM;
  const cols = Math.max(24, Math.min(96, Math.round(W / 0.45)));
  const rows = Math.max(16, Math.min(80, Math.round(L / 0.45)));
  const speakers = findSpeakers(plan);
  const values = new Float32Array(cols * rows);
  const dirs = speakers.map((s) => speakerDirection(s.rotationDeg));

  let peak = 0;
  let sum = 0;
  let good = 0;
  let strong = 0;

  for (let iy = 0; iy < rows; iy++) {
    const py = ((iy + 0.5) / rows) * L;
    for (let ix = 0; ix < cols; ix++) {
      const px = ((ix + 0.5) / cols) * W;
      let level = 0;
      for (let s = 0; s < speakers.length; s++) {
        const sp = speakers[s];
        const dx = px - sp.x;
        const dy = py - sp.y;
        const dist = Math.max(0.8, Math.hypot(dx, dy));
        const cos = (dx * dirs[s].x + dy * dirs[s].y) / dist;
        // Front hemisphere spreads evenly; behind the speaker only low spill.
        const angular = cos > 0 ? Math.pow(cos, 1.25) : 0.04;
        const falloff = 1 / (1 + Math.pow(dist / 6.5, 1.75));
        level += sp.power * angular * falloff;
      }
      values[iy * cols + ix] = level;
      if (level > peak) peak = level;
      sum += Math.min(1, level);
      if (level >= 0.35) good++;
      if (level >= 0.65) strong++;
    }
  }

  const cells = cols * rows;
  return {
    cols,
    rows,
    widthM: W,
    lengthM: L,
    values,
    speakers,
    average: cells > 0 ? sum / cells : 0,
    goodPercent: cells > 0 ? (good / cells) * 100 : 0,
    strongPercent: cells > 0 ? (strong / cells) * 100 : 0,
    peak,
  };
}

type ColorStop = [number, number, number, number, number]; // value, r, g, b, alpha (0..1)

const HEAT_STOPS: ColorStop[] = [
  [0.0, 59, 130, 246, 0.0],
  [0.06, 59, 130, 246, 0.22],
  [0.24, 56, 189, 248, 0.38],
  [0.36, 45, 212, 191, 0.46],
  [0.52, 163, 230, 53, 0.5],
  [0.68, 250, 204, 21, 0.56],
  [0.84, 251, 146, 60, 0.62],
  [1.0, 244, 63, 94, 0.68],
];

export function coverageColor(value: number): [number, number, number, number] {
  const v = Math.max(0, Math.min(1, value));
  for (let i = 0; i < HEAT_STOPS.length - 1; i++) {
    const a = HEAT_STOPS[i];
    const b = HEAT_STOPS[i + 1];
    if (v >= a[0] && v <= b[0]) {
      const t = (v - a[0]) / Math.max(0.0001, b[0] - a[0]);
      return [
        Math.round(a[1] + (b[1] - a[1]) * t),
        Math.round(a[2] + (b[2] - a[2]) * t),
        Math.round(a[3] + (b[3] - a[3]) * t),
        a[4] + (b[4] - a[4]) * t,
      ];
    }
  }
  const last = HEAT_STOPS[HEAT_STOPS.length - 1];
  return [last[1], last[2], last[3], last[4]];
}

export function coverageToCanvas(coverage: SoundCoverage): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = coverage.cols;
  canvas.height = coverage.rows;
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
  const image = ctx.createImageData(coverage.cols, coverage.rows);
  for (let iy = 0; iy < coverage.rows; iy++) {
    for (let ix = 0; ix < coverage.cols; ix++) {
      const value = coverage.values[iy * coverage.cols + ix];
      const [r, g, b, a] = coverageColor(value);
      const idx = (iy * coverage.cols + ix) * 4;
      image.data[idx] = r;
      image.data[idx + 1] = g;
      image.data[idx + 2] = b;
      image.data[idx + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/* ------------------------------------------------------------------ */
/* Zones + guest flow                                                  */
/* ------------------------------------------------------------------ */

export type ZoneKind = "stage" | "seating" | "catering" | "production" | "decor";

export const ZONE_META: Record<ZoneKind, { label: string; color: string; hex: number }> = {
  stage: { label: "Stage & mandap", color: "#a78bfa", hex: 0xa78bfa },
  seating: { label: "Seating", color: "#f9a8d4", hex: 0xf9a8d4 },
  catering: { label: "Catering & bar", color: "#fbbf24", hex: 0xfbbf24 },
  production: { label: "Production / AV", color: "#7dd3fc", hex: 0x7dd3fc },
  decor: { label: "Decor & entrances", color: "#86efac", hex: 0x86efac },
};

export interface ZoneRect {
  id: string;
  kind: ZoneKind;
  label: string;
  x: number;
  y: number;
  width: number;
  depth: number;
}

function zoneKindForLayer(layer: DesignObject["layer"]): ZoneKind | null {
  switch (layer) {
    case "stage":
      return "stage";
    case "seating":
      return "seating";
    case "catering":
      return "catering";
    case "foh":
    case "equipment":
    case "rigging":
    case "power":
      return "production";
    case "decor":
      return "decor";
    default:
      return null;
  }
}

export function buildZoneRects(plan: DesignPlan): ZoneRect[] {
  const out: ZoneRect[] = [];
  for (const object of plan.objects) {
    if (object.type === "standing_area") continue;
    if (object.type === "dance_floor") continue;
    const kind = zoneKindForLayer(object.layer);
    if (!kind) continue;
    const f = footprintOfObject(object);
    const pad = kind === "seating" ? 0.12 : 0.15;
    const x = Math.max(0, f.x - pad);
    const y = Math.max(0, f.y - pad);
    const x2 = Math.min(plan.room.widthM, f.x + f.width + pad);
    const y2 = Math.min(plan.room.lengthM, f.y + f.depth + pad);
    if (x2 - x < 0.2 || y2 - y < 0.2) continue;
    out.push({ id: object.id, kind, label: object.label, x, y, width: x2 - x, depth: y2 - y });
  }
  return out;
}

export interface FlowPath {
  id: string;
  primary: boolean;
  label: string;
  points: Array<{ x: number; y: number }>;
}

function clampNum(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function dedupePoints(points: Array<{ x: number; y: number }>): Array<{ x: number; y: number }> {
  const out: Array<{ x: number; y: number }> = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 0.18) out.push(p);
  }
  return out;
}

/**
 * Builds simple walkable guest-flow routes from each exit through the
 * perimeter/side aisles to the stage front. Used purely as a plan overlay.
 */
export function buildGuestFlowPaths(plan: DesignPlan): FlowPath[] {
  const W = plan.room.widthM;
  const L = plan.room.lengthM;
  const exits = plan.exits.slice(0, 4);
  if (exits.length === 0) return [];

  const rear = plan.aisles.find((a) => a.type === "perimeter_aisle");
  const cross = plan.aisles.find((a) => a.type === "cross_aisle");
  const sides = plan.aisles.filter((a) => a.type === "side_aisle");
  const leftSide = sides.find((a) => a.x < W / 2) || sides[0];
  const rightSide = sides.find((a) => a.x >= W / 2) || sides[sides.length - 1];
  const stage = plan.objects.find((o) => o.type === "stage");
  const stageTarget = {
    x: clampNum(stage?.x ?? W / 2, 1.2, W - 1.2),
    y: clampNum(stage ? stage.y + stage.depth / 2 + 0.85 : L * 0.26, 1.2, L - 1.2),
  };
  const crossY = cross ? cross.y + Math.min(cross.depth / 2, 0.5) : stageTarget.y;
  const rearY = rear ? rear.y + Math.min(rear.depth / 2, 0.55) : L - 0.6;
  const leftX = leftSide ? leftSide.x + Math.min(leftSide.width / 2, 0.55) : 0.65;
  const rightX = rightSide ? rightSide.x + Math.min(rightSide.width / 2, 0.55) : W - 0.65;
  const hasSides = sides.length > 0;

  const southFirst = [...exits].sort((a, b) => (a.wall === "south" ? -1 : 0) - (b.wall === "south" ? -1 : 0));
  let primaryAssigned = false;
  const paths: FlowPath[] = [];

  for (const exit of southFirst) {
    if (paths.length >= 3) break;
    const pos = exit.positionM;
    const pts: Array<{ x: number; y: number }> = [];
    let label = exit.label || "Exit route";

    if (exit.wall === "south") {
      const x = clampNum(pos, 0.75, W - 0.75);
      pts.push({ x, y: L - 1.15 });
      if (rear) pts.push({ x, y: rearY });
      if (hasSides) {
        const sideX = x <= W / 2 ? leftX : rightX;
        pts.push({ x: sideX, y: rearY });
        pts.push({ x: sideX, y: crossY });
        pts.push({ x: stageTarget.x, y: crossY });
      } else {
        pts.push({ x: stageTarget.x, y: rearY });
      }
      pts.push(stageTarget);
    } else if (exit.wall === "north") {
      const x = clampNum(pos, 0.75, W - 0.75);
      pts.push({ x, y: 1.1 });
      pts.push({ x: stageTarget.x, y: stageTarget.y });
    } else if (exit.wall === "east") {
      const y = clampNum(pos, 0.75, L - 0.75);
      const sideX = hasSides ? rightX : W - 0.65;
      pts.push({ x: W - 1.1, y });
      pts.push({ x: sideX, y });
      pts.push({ x: sideX, y: crossY });
      pts.push({ x: stageTarget.x, y: crossY });
      pts.push(stageTarget);
    } else {
      const y = clampNum(pos, 0.75, L - 0.75);
      const sideX = hasSides ? leftX : 0.65;
      pts.push({ x: 1.1, y });
      pts.push({ x: sideX, y });
      pts.push({ x: sideX, y: crossY });
      pts.push({ x: stageTarget.x, y: crossY });
      pts.push(stageTarget);
    }

    const cleaned = dedupePoints(pts);
    if (cleaned.length < 2) continue;
    const isPrimary = !primaryAssigned && exit.wall === "south";
    if (isPrimary) primaryAssigned = true;
    paths.push({ id: exit.id || `flow-${paths.length}`, primary: isPrimary, label, points: cleaned });
    label = exit.label || "Exit route";
  }

  if (!primaryAssigned) {
    // No south exit: highlight the first route as the main flow.
    const first = paths[0];
    if (first) {
      paths[0] = { ...first, primary: true };
    }
  }
  return paths;
}

/** Finds collision-free spots near a preferred plan-space point (0.5m grid scan). */
export function findValidSpotsNear(
  plan: DesignPlan,
  template: DesignObject,
  target: { x: number; y: number },
  count = 1
): DesignObject[] {
  const placed: DesignObject[] = [];
  const working = plan.objects.map((o) => ({ ...o }));
  const halfW = template.width / 2 + 0.2;
  const halfD = template.depth / 2 + 0.2;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let x = halfW; x <= plan.room.widthM - halfW + 0.001; x += 0.5) xs.push(Math.round(x * 100) / 100);
  for (let y = halfD; y <= plan.room.lengthM - halfD + 0.001; y += 0.5) ys.push(Math.round(y * 100) / 100);
  if (xs.length === 0) xs.push(plan.room.widthM / 2);
  if (ys.length === 0) ys.push(plan.room.lengthM / 2);
  const grid: Array<{ x: number; y: number; d: number }> = [];
  for (const y of ys) for (const x of xs) grid.push({ x, y, d: Math.hypot(x - target.x, y - target.y) });
  grid.sort((a, b) => a.d - b.d);

  for (let n = 0; n < count; n++) {
    let found: DesignObject | null = null;
    for (const spot of grid) {
      const candidate: DesignObject = { ...template, id: `__near_${placed.length}`, x: spot.x, y: spot.y };
      const testPlan: DesignPlan = { ...plan, objects: working };
      if (validatePlacement(testPlan, candidate, { ignoreId: candidate.id }).ok) {
        found = candidate;
        break;
      }
    }
    if (!found) break;
    placed.push(found);
    working.push(found);
  }
  return placed;
}
