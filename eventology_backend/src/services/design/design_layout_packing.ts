/**
 * Deterministic rectangle packing helpers for the 2D space planner.
 *
 * All coordinates are top-left based (x grows right, y grows down) in metres.
 * No randomness and no LLM calls: the same inputs always produce the same layout.
 */

export interface PackRect {
  x: number;
  y: number;
  width: number;
  depth: number;
}

export interface PackBounds {
  x: number;
  y: number;
  width: number;
  depth: number;
}

export interface FindFreeOptions {
  bounds?: PackBounds;
  step?: number;
  /** Extra clearance required around the candidate before it touches a blocker. */
  clearance?: number;
}

export interface GridOptions {
  bounds?: PackBounds;
  step?: number;
  clearance?: number;
  gapX?: number;
  gapY?: number;
}

const EPS = 0.001;

export function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function rectsOverlap(a: PackRect, b: PackRect, eps = EPS): boolean {
  return (
    a.x < b.x + b.width - eps &&
    a.x + a.width > b.x + eps &&
    a.y < b.y + b.depth - eps &&
    a.y + a.depth > b.y + eps
  );
}

export function rectInside(rect: PackRect, bounds: PackBounds, eps = 0.001): boolean {
  return (
    rect.x >= bounds.x - eps &&
    rect.y >= bounds.y - eps &&
    rect.x + rect.width <= bounds.x + bounds.width + eps &&
    rect.y + rect.depth <= bounds.y + bounds.depth + eps
  );
}

export function inflateRect(rect: PackRect, margin: number): PackRect {
  return {
    x: round3(rect.x - margin),
    y: round3(rect.y - margin),
    width: round3(rect.width + margin * 2),
    depth: round3(rect.depth + margin * 2),
  };
}

export function clampRectToBounds(rect: PackRect, bounds: PackBounds): PackRect | null {
  const x1 = Math.max(rect.x, bounds.x);
  const y1 = Math.max(rect.y, bounds.y);
  const x2 = Math.min(rect.x + rect.width, bounds.x + bounds.width);
  const y2 = Math.min(rect.y + rect.depth, bounds.y + bounds.depth);
  if (x2 - x1 <= EPS || y2 - y1 <= EPS) return null;
  return { x: round3(x1), y: round3(y1), width: round3(x2 - x1), depth: round3(y2 - y1) };
}

/**
 * Tracks blocked rectangles (stage, aisles, exits, placed objects) and offers
 * deterministic free-space search + offset-optimised grid packing.
 */
export class LayoutSpace {
  readonly width: number;
  readonly height: number;
  readonly blockers: PackRect[] = [];

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
  }

  private roomBounds(): PackBounds {
    return { x: 0, y: 0, width: this.width, depth: this.height };
  }

  block(rect: PackRect): void {
    this.blockers.push({
      x: round3(rect.x),
      y: round3(rect.y),
      width: round3(rect.width),
      depth: round3(rect.depth),
    });
  }

  blockMany(rects: PackRect[]): void {
    for (const rect of rects) this.block(rect);
  }

  unblock(rect: PackRect): void {
    const x = round3(rect.x);
    const y = round3(rect.y);
    const width = round3(rect.width);
    const depth = round3(rect.depth);
    const index = this.blockers.findIndex(
      (b) =>
        Math.abs(b.x - x) < 0.002 &&
        Math.abs(b.y - y) < 0.002 &&
        Math.abs(b.width - width) < 0.002 &&
        Math.abs(b.depth - depth) < 0.002
    );
    if (index >= 0) this.blockers.splice(index, 1);
  }

  isFree(rect: PackRect, options: { clearance?: number; bounds?: PackBounds } = {}): boolean {
    if (
      !Number.isFinite(rect.x) ||
      !Number.isFinite(rect.y) ||
      !Number.isFinite(rect.width) ||
      !Number.isFinite(rect.depth) ||
      rect.width <= 0 ||
      rect.depth <= 0
    ) {
      return false;
    }
    const clearance = Math.max(0, Number(options.clearance) || 0);
    const candidate = clearance > 0 ? inflateRect(rect, clearance) : rect;
    const room = this.roomBounds();
    if (!rectInside(rect, room) || !rectInside(candidate, room)) return false;
    if (options.bounds && !rectInside(rect, options.bounds)) return false;
    for (const blocker of this.blockers) {
      if (rectsOverlap(candidate, blocker)) return false;
    }
    return true;
  }

  /** First free top-left position in a deterministic row-major scan. */
  findFree(width: number, depth: number, options: FindFreeOptions = {}): PackRect | null {
    if (!(width > 0) || !(depth > 0)) return null;
    const bounds = options.bounds ?? this.roomBounds();
    if (width > bounds.width + EPS || depth > bounds.depth + EPS) return null;
    const step = options.step && options.step > 0 ? options.step : 0.25;
    const clearance = Math.max(0, Number(options.clearance) || 0);
    const maxX = round3(bounds.x + bounds.width - width);
    const maxY = round3(bounds.y + bounds.depth - depth);
    if (maxX < bounds.x - EPS || maxY < bounds.y - EPS) return null;
    const xCount = Math.floor((maxX - bounds.x + EPS) / step) + 1;
    const yCount = Math.floor((maxY - bounds.y + EPS) / step) + 1;
    for (let yi = 0; yi < yCount; yi++) {
      const y = round3(bounds.y + yi * step);
      for (let xi = 0; xi < xCount; xi++) {
        const x = round3(bounds.x + xi * step);
        const rect = { x, y, width: round3(width), depth: round3(depth) };
        if (this.isFree(rect, { clearance, bounds })) return rect;
      }
    }
    return null;
  }

  place(width: number, depth: number, options: FindFreeOptions = {}): PackRect | null {
    const rect = this.findFree(width, depth, options);
    if (rect) this.block(rect);
    return rect;
  }

  /**
   * Finds grid positions for identical items inside bounds. Tries multiple grid
   * offsets (in 0.25m / caller step increments) and keeps the offset that fits
   * the most free cells, so tables/classroom desks wrap around fixed features
   * like a dance floor instead of colliding with them.
   */
  gridFreeCells(
    itemWidth: number,
    itemDepth: number,
    options: GridOptions = {}
  ): PackRect[] {
    if (!(itemWidth > 0) || !(itemDepth > 0)) return [];
    const bounds = options.bounds ?? this.roomBounds();
    const gapX = Math.max(0, Number(options.gapX) || 0);
    const gapY = Math.max(0, Number(options.gapY) || 0);
    const cellW = itemWidth + gapX;
    const cellD = itemDepth + gapY;
    const step = options.step && options.step > 0 ? options.step : 0.25;
    const clearance = Math.max(0, Number(options.clearance) || 0);
    const oxCount = Math.max(1, Math.ceil((cellW - 1e-6) / step));
    const oyCount = Math.max(1, Math.ceil((cellD - 1e-6) / step));
    let best: PackRect[] = [];

    for (let oyi = 0; oyi < oyCount; oyi++) {
      const oy = round3(oyi * step);
      if (bounds.depth - oy + gapY < itemDepth - EPS) continue;
      const rows = Math.floor((bounds.depth - oy + gapY + 1e-6) / cellD);
      if (rows <= 0) continue;
      for (let oxi = 0; oxi < oxCount; oxi++) {
        const ox = round3(oxi * step);
        if (bounds.width - ox + gapX < itemWidth - EPS) continue;
        const cols = Math.floor((bounds.width - ox + gapX + 1e-6) / cellW);
        if (cols <= 0) continue;
        const cells: PackRect[] = [];
        for (let r = 0; r < rows; r++) {
          const y = round3(bounds.y + oy + r * cellD);
          if (y + itemDepth > bounds.y + bounds.depth + EPS) break;
          for (let c = 0; c < cols; c++) {
            const x = round3(bounds.x + ox + c * cellW);
            if (x + itemWidth > bounds.x + bounds.width + EPS) break;
            const rect = { x, y, width: round3(itemWidth), depth: round3(itemDepth) };
            if (this.isFree(rect, { clearance, bounds })) cells.push(rect);
          }
        }
        if (cells.length > best.length) best = cells;
      }
    }
    return best;
  }
}
