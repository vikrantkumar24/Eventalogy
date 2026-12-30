/**
 * Phase 5C: straight-line polygon room geometry helpers for custom outlines.
 * Pure functions used by the planner, validation, renderers and DesignService.
 */

import { DesignInputError, DesignRect, DesignRoomPoint, DesignRoomSpace } from "./design_types";

const EPS = 1e-6;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

export function polygonArea(points: DesignRoomPoint[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

export function polygonCentroid(points: DesignRoomPoint[]): { x: number; y: number } {
  if (points.length === 0) return { x: 0, y: 0 };
  let cx = 0;
  let cy = 0;
  let area2 = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const cross = a.x * b.y - b.x * a.y;
    area2 += cross;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
  }
  if (Math.abs(area2) < EPS) {
    const sx = points.reduce((s, p) => s + p.x, 0) / points.length;
    const sy = points.reduce((s, p) => s + p.y, 0) / points.length;
    return { x: sx, y: sy };
  }
  return { x: cx / (3 * area2), y: cy / (3 * area2) };
}

function orient(a: DesignRoomPoint, b: DesignRoomPoint, c: DesignRoomPoint): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function pointOnSegment(p: DesignRoomPoint, a: DesignRoomPoint, b: DesignRoomPoint): boolean {
  const cross = Math.abs(orient(a, b, p));
  if (cross > 1e-5) return false;
  const dot = (p.x - a.x) * (p.x - b.x) + (p.y - a.y) * (p.y - b.y);
  return dot <= 1e-5;
}

/** Returns true for points inside or on the boundary of the polygon. */
export function pointInPolygon(x: number, y: number, points: DesignRoomPoint[]): boolean {
  if (points.length < 3) return false;
  const p = { x, y };
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (pointOnSegment(p, a, b)) return true;
  }
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i];
    const b = points[j];
    const intersects =
      a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

function strictlyInside(x: number, y: number, points: DesignRoomPoint[]): boolean {
  if (!pointInPolygon(x, y, points)) return false;
  for (let i = 0; i < points.length; i++) {
    if (pointOnSegment({ x, y }, points[i], points[(i + 1) % points.length])) return false;
  }
  return true;
}

function segmentsIntersect(a: DesignRoomPoint, b: DesignRoomPoint, c: DesignRoomPoint, d: DesignRoomPoint): boolean {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  if (((o1 > EPS && o2 < -EPS) || (o1 < -EPS && o2 > EPS)) &&
      ((o3 > EPS && o4 < -EPS) || (o3 < -EPS && o4 > EPS))) {
    return true;
  }
  if (Math.abs(o1) <= EPS && pointOnSegment(c, a, b)) return true;
  if (Math.abs(o2) <= EPS && pointOnSegment(d, a, b)) return true;
  if (Math.abs(o3) <= EPS && pointOnSegment(a, c, d)) return true;
  if (Math.abs(o4) <= EPS && pointOnSegment(b, c, d)) return true;
  return false;
}

function segmentsProperCross(a: DesignRoomPoint, b: DesignRoomPoint, c: DesignRoomPoint, d: DesignRoomPoint): boolean {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  return (
    ((o1 > EPS && o2 < -EPS) || (o1 < -EPS && o2 > EPS)) &&
    ((o3 > EPS && o4 < -EPS) || (o3 < -EPS && o4 > EPS))
  );
}

export function polygonSelfIntersects(points: DesignRoomPoint[]): boolean {
  const n = points.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    for (let j = i + 1; j < n; j++) {
      // Skip adjacent edges (including last + first wrap).
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      const c = points[j];
      const d = points[(j + 1) % n];
      if (segmentsIntersect(a, b, c, d)) return true;
    }
  }
  return false;
}

function polygonsOverlapInterior(a: DesignRoomPoint[], b: DesignRoomPoint[]): boolean {
  for (const p of a) if (strictlyInside(p.x, p.y, b)) return true;
  for (const p of b) if (strictlyInside(p.x, p.y, a)) return true;
  for (let i = 0; i < a.length; i++) {
    const a1 = a[i];
    const a2 = a[(i + 1) % a.length];
    const mid = { x: (a1.x + a2.x) / 2, y: (a1.y + a2.y) / 2 };
    if (strictlyInside(mid.x, mid.y, b)) return true;
    for (let j = 0; j < b.length; j++) {
      const b1 = b[j];
      const b2 = b[(j + 1) % b.length];
      if (segmentsProperCross(a1, a2, b1, b2)) return true;
    }
  }
  for (let j = 0; j < b.length; j++) {
    const b1 = b[j];
    const b2 = b[(j + 1) % b.length];
    const mid = { x: (b1.x + b2.x) / 2, y: (b1.y + b2.y) / 2 };
    if (strictlyInside(mid.x, mid.y, a)) return true;
  }
  return false;
}

/** Checks if an axis-aligned rectangle lies fully inside a straight-line polygon. */
export function rectInsidePolygon(rect: DesignRect, points: DesignRoomPoint[]): boolean {
  if (!points || points.length < 3) return false;
  const x0 = rect.x;
  const y0 = rect.y;
  const x1 = rect.x + rect.width;
  const y1 = rect.y + rect.depth;
  const samples: Array<[number, number]> = [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
    [(x0 + x1) / 2, y0],
    [(x0 + x1) / 2, y1],
    [x0, (y0 + y1) / 2],
    [x1, (y0 + y1) / 2],
    [(x0 + x1) / 2, (y0 + y1) / 2],
  ];
  for (const [x, y] of samples) {
    if (!pointInPolygon(x, y, points)) return false;
  }
  // A concave cut-out vertex inside the rectangle means the polygon boundary cuts through it.
  for (const p of points) {
    if (p.x > x0 + 1e-4 && p.x < x1 - 1e-4 && p.y > y0 + 1e-4 && p.y < y1 - 1e-4) {
      return false;
    }
  }
  const rectEdges: Array<[DesignRoomPoint, DesignRoomPoint]> = [
    [{ x: x0, y: y0 }, { x: x1, y: y0 }],
    [{ x: x1, y: y0 }, { x: x1, y: y1 }],
    [{ x: x1, y: y1 }, { x: x0, y: y1 }],
    [{ x: x0, y: y1 }, { x: x0, y: y0 }],
  ];
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    for (const [r1, r2] of rectEdges) {
      if (segmentsProperCross(a, b, r1, r2)) return false;
    }
  }
  return true;
}

/** Validates/normalizes user-drawn custom spaces (straight-line polygons). */
export function normalizeCustomSpaces(
  rawSpaces: unknown,
  widthM: number,
  lengthM: number,
  defaultCeilingHeightM?: number
): DesignRoomSpace[] {
  if (!Array.isArray(rawSpaces) || rawSpaces.length === 0) {
    throw new DesignInputError(
      "Custom outline needs at least one space with 3 or more dots.",
      "ROOM_OUTLINE_INVALID",
      400
    );
  }
  if (rawSpaces.length > 8) {
    throw new DesignInputError("A custom outline can have up to 8 spaces.", "ROOM_OUTLINE_TOO_MANY_SPACES", 400);
  }
  const spaces: DesignRoomSpace[] = rawSpaces.map((raw: any, idx: number) => {
    if (!raw || typeof raw !== "object") {
      throw new DesignInputError(`Space ${idx + 1} is invalid.`, "ROOM_OUTLINE_INVALID", 400);
    }
    const rawPoints = Array.isArray(raw.points) ? raw.points : [];
    const points: DesignRoomPoint[] = [];
    for (const p of rawPoints) {
      const x = Number(p?.x);
      const y = Number(p?.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        throw new DesignInputError(`Space ${idx + 1} has an invalid dot.`, "ROOM_OUTLINE_INVALID", 400);
      }
      if (x < -0.01 || x > widthM + 0.01 || y < -0.01 || y > lengthM + 0.01) {
        throw new DesignInputError(
          `Space ${idx + 1} has a dot outside the ${widthM}m × ${lengthM}m room bounds.`,
          "ROOM_OUTLINE_OUT_OF_BOUNDS",
          400
        );
      }
      const pt = { x: round2(clamp(x, 0, widthM)), y: round2(clamp(y, 0, lengthM)) };
      const prev = points[points.length - 1];
      if (prev && Math.abs(prev.x - pt.x) < 0.001 && Math.abs(prev.y - pt.y) < 0.001) continue;
      points.push(pt);
    }
    if (points.length > 1) {
      const first = points[0];
      const last = points[points.length - 1];
      if (Math.abs(first.x - last.x) < 0.001 && Math.abs(first.y - last.y) < 0.001) points.pop();
    }
    if (points.length < 3) {
      throw new DesignInputError(
        `Space ${idx + 1} needs at least 3 dots connected as straight lines.`,
        "ROOM_OUTLINE_TOO_FEW_POINTS",
        400
      );
    }
    if (points.length > 60) {
      throw new DesignInputError(`Space ${idx + 1} has too many dots (max 60).`, "ROOM_OUTLINE_TOO_MANY_POINTS", 400);
    }
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      if (Math.hypot(b.x - a.x, b.y - a.y) < 0.25) {
        throw new DesignInputError(
          `Space ${idx + 1} has two dots too close together (min 0.25m apart).`,
          "ROOM_OUTLINE_EDGE_TOO_SHORT",
          400
        );
      }
    }
    if (polygonSelfIntersects(points)) {
      throw new DesignInputError(
        `Space ${idx + 1} outline crosses itself. Reorder or move dots so lines do not cross.`,
        "ROOM_OUTLINE_SELF_INTERSECT",
        400
      );
    }
    const area = polygonArea(points);
    if (area < 1) {
      throw new DesignInputError(`Space ${idx + 1} is too small (min 1 m²).`, "ROOM_OUTLINE_TOO_SMALL", 400);
    }
    const kind = raw.kind === "outdoor" ? "outdoor" : "indoor";
    const labelRaw = typeof raw.label === "string" ? raw.label.replace(/\s+/g, " ").trim().slice(0, 60) : "";
    const label = labelRaw || (kind === "outdoor" ? `Outdoor area ${idx + 1}` : `Hall ${idx + 1}`);
    let ceiling: number | null | undefined;
    if (kind === "indoor") {
      const rawCeiling =
        raw.ceilingHeightM !== undefined && raw.ceilingHeightM !== null && raw.ceilingHeightM !== ""
          ? Number(raw.ceilingHeightM)
          : NaN;
      if (Number.isFinite(rawCeiling) && rawCeiling >= 2 && rawCeiling <= 100) {
        ceiling = round2(rawCeiling);
      } else if (
        defaultCeilingHeightM !== undefined &&
        Number.isFinite(defaultCeilingHeightM) &&
        defaultCeilingHeightM >= 2 &&
        defaultCeilingHeightM <= 100
      ) {
        ceiling = round2(defaultCeilingHeightM);
      }
    }
    return {
      id: typeof raw.id === "string" && raw.id.trim() ? raw.id.trim().slice(0, 30) : `space-${idx + 1}`,
      label,
      kind,
      points,
      ...(ceiling !== undefined ? { ceilingHeightM: ceiling } : {}),
    };
  });
  for (let i = 0; i < spaces.length; i++) {
    for (let j = i + 1; j < spaces.length; j++) {
      if (polygonsOverlapInterior(spaces[i].points, spaces[j].points)) {
        throw new DesignInputError(
          `"${spaces[i].label}" and "${spaces[j].label}" overlap. Separate the spaces or share a boundary line.`,
          "ROOM_OUTLINE_OVERLAP",
          400
        );
      }
    }
  }
  return spaces;
}

/** Approximates the largest axis-aligned rectangle that fits inside a polygon. */
export function largestInscribedRect(points: DesignRoomPoint[]): DesignRect | null {
  if (!points || points.length < 3) return null;
  const xsRaw = points.map((p) => p.x);
  const ysRaw = points.map((p) => p.y);
  const minX = Math.min(...xsRaw);
  const maxX = Math.max(...xsRaw);
  const minY = Math.min(...ysRaw);
  const maxY = Math.max(...ysRaw);
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  if (spanX < 0.5 || spanY < 0.5) return null;
  const cols = Math.min(160, Math.max(16, Math.ceil(spanX / 0.25)));
  const rows = Math.min(160, Math.max(16, Math.ceil(spanY / 0.25)));
  const xs = Array.from({ length: cols + 1 }, (_, i) => minX + (spanX * i) / cols);
  const ys = Array.from({ length: rows + 1 }, (_, j) => minY + (spanY * j) / rows);
  const cellOk: boolean[][] = [];
  for (let r = 0; r < rows; r++) {
    const row: boolean[] = [];
    for (let c = 0; c < cols; c++) {
      const ok =
        pointInPolygon(xs[c], ys[r], points) &&
        pointInPolygon(xs[c + 1], ys[r], points) &&
        pointInPolygon(xs[c], ys[r + 1], points) &&
        pointInPolygon(xs[c + 1], ys[r + 1], points);
      row.push(ok);
    }
    cellOk.push(row);
  }
  let best = { area: 0, c0: 0, c1: 0, r0: 0, r1: 0 };
  const heights = new Array(cols).fill(0);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      heights[c] = cellOk[r][c] ? heights[c] + 1 : 0;
    }
    const stack: number[] = [];
    for (let c = 0; c <= cols; c++) {
      const h = c === cols ? 0 : heights[c];
      while (stack.length > 0 && heights[stack[stack.length - 1]] > h) {
        const top = stack.pop()!;
        const height = heights[top];
        const left = stack.length === 0 ? 0 : stack[stack.length - 1] + 1;
        const widthCells = c - left;
        const area = widthCells * height;
        if (area > best.area) {
          best = { area, c0: left, c1: c - 1, r0: r - height + 1, r1: r };
        }
      }
      stack.push(c);
    }
  }
  if (best.area <= 0) return null;
  let rect: DesignRect = {
    x: xs[best.c0],
    y: ys[best.r0],
    width: xs[best.c1 + 1] - xs[best.c0],
    depth: ys[best.r1 + 1] - ys[best.r0],
  };
  // Verify and slightly shrink if a concave boundary clips the candidate.
  for (let attempt = 0; attempt < 8; attempt++) {
    if (rectInsidePolygon(rect, points)) {
      return {
        x: round2(rect.x),
        y: round2(rect.y),
        width: round2(rect.width),
        depth: round2(rect.depth),
      };
    }
    const shrinkX = rect.width * 0.06;
    const shrinkY = rect.depth * 0.06;
    rect = {
      x: rect.x + shrinkX,
      y: rect.y + shrinkY,
      width: rect.width - shrinkX * 2,
      depth: rect.depth - shrinkY * 2,
    };
    if (rect.width < 1 || rect.depth < 1) return null;
  }
  return null;
}

export function totalSpacesArea(spaces: DesignRoomSpace[]): number {
  return round2(spaces.reduce((sum, s) => sum + polygonArea(s.points), 0));
}
