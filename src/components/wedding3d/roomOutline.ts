import type { DesignRect, RoomOutlinePoint, RoomSpace } from "./types";

const EPS = 1e-6;

export function polygonArea(points: RoomOutlinePoint[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

export function spaceCentroid(points: RoomOutlinePoint[]): { x: number; y: number } {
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
    return {
      x: points.reduce((s, p) => s + p.x, 0) / points.length,
      y: points.reduce((s, p) => s + p.y, 0) / points.length,
    };
  }
  return { x: cx / (3 * area2), y: cy / (3 * area2) };
}

function orient(a: RoomOutlinePoint, b: RoomOutlinePoint, c: RoomOutlinePoint): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function pointOnSegment(p: RoomOutlinePoint, a: RoomOutlinePoint, b: RoomOutlinePoint): boolean {
  if (Math.abs(orient(a, b, p)) > 1e-5) return false;
  return (p.x - a.x) * (p.x - b.x) + (p.y - a.y) * (p.y - b.y) <= 1e-5;
}

export function pointInPolygon(x: number, y: number, points: RoomOutlinePoint[]): boolean {
  if (points.length < 3) return false;
  const p = { x, y };
  for (let i = 0; i < points.length; i++) {
    if (pointOnSegment(p, points[i], points[(i + 1) % points.length])) return true;
  }
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i];
    const b = points[j];
    const crosses = a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x;
    if (crosses) inside = !inside;
  }
  return inside;
}

function strictlyInside(x: number, y: number, points: RoomOutlinePoint[]): boolean {
  if (!pointInPolygon(x, y, points)) return false;
  for (let i = 0; i < points.length; i++) {
    if (pointOnSegment({ x, y }, points[i], points[(i + 1) % points.length])) return false;
  }
  return true;
}

function segmentsIntersect(a: RoomOutlinePoint, b: RoomOutlinePoint, c: RoomOutlinePoint, d: RoomOutlinePoint): boolean {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  if (
    ((o1 > EPS && o2 < -EPS) || (o1 < -EPS && o2 > EPS)) &&
    ((o3 > EPS && o4 < -EPS) || (o3 < -EPS && o4 > EPS))
  ) {
    return true;
  }
  if (Math.abs(o1) <= EPS && pointOnSegment(c, a, b)) return true;
  if (Math.abs(o2) <= EPS && pointOnSegment(d, a, b)) return true;
  if (Math.abs(o3) <= EPS && pointOnSegment(a, c, d)) return true;
  if (Math.abs(o4) <= EPS && pointOnSegment(b, c, d)) return true;
  return false;
}

function segmentsProperCross(a: RoomOutlinePoint, b: RoomOutlinePoint, c: RoomOutlinePoint, d: RoomOutlinePoint): boolean {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  return (
    ((o1 > EPS && o2 < -EPS) || (o1 < -EPS && o2 > EPS)) &&
    ((o3 > EPS && o4 < -EPS) || (o3 < -EPS && o4 > EPS))
  );
}

export function polygonSelfIntersects(points: RoomOutlinePoint[]): boolean {
  const n = points.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    for (let j = i + 1; j < n; j++) {
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      if (segmentsIntersect(a, b, points[j], points[(j + 1) % n])) return true;
    }
  }
  return false;
}

function polygonsOverlapInterior(a: RoomOutlinePoint[], b: RoomOutlinePoint[]): boolean {
  for (const p of a) if (strictlyInside(p.x, p.y, b)) return true;
  for (const p of b) if (strictlyInside(p.x, p.y, a)) return true;
  for (let i = 0; i < a.length; i++) {
    const a1 = a[i];
    const a2 = a[(i + 1) % a.length];
    const mid = { x: (a1.x + a2.x) / 2, y: (a1.y + a2.y) / 2 };
    if (strictlyInside(mid.x, mid.y, b)) return true;
    for (let j = 0; j < b.length; j++) {
      if (segmentsProperCross(a1, a2, b[j], b[(j + 1) % b.length])) return true;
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

export function rectInsidePolygon(rect: DesignRect, points: RoomOutlinePoint[]): boolean {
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
  for (const p of points) {
    if (p.x > x0 + 1e-4 && p.x < x1 - 1e-4 && p.y > y0 + 1e-4 && p.y < y1 - 1e-4) return false;
  }
  const edges: Array<[RoomOutlinePoint, RoomOutlinePoint]> = [
    [{ x: x0, y: y0 }, { x: x1, y: y0 }],
    [{ x: x1, y: y0 }, { x: x1, y: y1 }],
    [{ x: x1, y: y1 }, { x: x0, y: y1 }],
    [{ x: x0, y: y1 }, { x: x0, y: y0 }],
  ];
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    for (const [r1, r2] of edges) {
      if (segmentsProperCross(a, b, r1, r2)) return false;
    }
  }
  return true;
}

/** Client-side validation for the dot-to-dot outline editor. Returns first error or null. */
export function validateOutlineSpaces(
  spaces: RoomSpace[],
  widthM: number,
  lengthM: number
): string | null {
  if (!spaces || spaces.length === 0) return "Add at least one space with 3 or more dots.";
  if (spaces.length > 8) return "A custom outline can have up to 8 spaces.";
  const rounded: RoomSpace[] = [];
  for (let idx = 0; idx < spaces.length; idx++) {
    const space = spaces[idx];
    if (space.points.length < 3) {
      return `"${space.label || `Space ${idx + 1}`}" needs at least 3 dots connected as straight lines.`;
    }
    const points: RoomOutlinePoint[] = [];
    for (const raw of space.points) {
      const x = Number(raw.x);
      const y = Number(raw.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return `Space ${idx + 1} has an invalid dot.`;
      if (x < -0.01 || x > widthM + 0.01 || y < -0.01 || y > lengthM + 0.01) {
        return `Space ${idx + 1} has a dot outside the ${widthM}m × ${lengthM}m room bounds.`;
      }
      const pt = {
        x: Math.round(Math.min(widthM, Math.max(0, x)) * 100) / 100,
        y: Math.round(Math.min(lengthM, Math.max(0, y)) * 100) / 100,
      };
      const prev = points[points.length - 1];
      if (prev && Math.abs(prev.x - pt.x) < 0.001 && Math.abs(prev.y - pt.y) < 0.001) continue;
      points.push(pt);
    }
    if (points.length > 1) {
      const first = points[0];
      const last = points[points.length - 1];
      if (Math.abs(first.x - last.x) < 0.001 && Math.abs(first.y - last.y) < 0.001) points.pop();
    }
    if (points.length < 3) return `"${space.label || `Space ${idx + 1}`}" needs at least 3 dots.`;
    if (points.length > 60) return `"${space.label || `Space ${idx + 1}`}" has too many dots (max 60).`;
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      if (Math.hypot(b.x - a.x, b.y - a.y) < 0.25) {
        return `"${space.label || `Space ${idx + 1}`}" has two dots too close together (min 0.25m apart).`;
      }
    }
    if (polygonSelfIntersects(points)) {
      return `"${space.label || `Space ${idx + 1}`}" outline crosses itself. Move dots so lines do not cross.`;
    }
    if (polygonArea(points) < 1) {
      return `"${space.label || `Space ${idx + 1}`}" is too small (min 1 m²).`;
    }
    rounded.push({ ...space, points });
  }
  for (let i = 0; i < rounded.length; i++) {
    for (let j = i + 1; j < rounded.length; j++) {
      if (polygonsOverlapInterior(rounded[i].points, rounded[j].points)) {
        return `"${rounded[i].label}" and "${rounded[j].label}" overlap. Separate them or share a boundary line.`;
      }
    }
  }
  return null;
}
