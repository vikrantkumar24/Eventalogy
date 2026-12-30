/**
 * Deterministic renderers for EventDesignState.
 *
 * Everything is projected from the saved layout. No AI image generation here:
 * 2D SVG and 3D isometric SVG are exact visualisations of the plan geometry.
 */

import { DesignBomLine, DesignObject, DesignPlan, DesignRoomSpace } from "./design_types";
import { calculateSeatedCapacity } from "./design_planner";
import { polygonCentroid } from "./design_room_geometry";

const LAYER_COLORS: Record<string, { fill: string; stroke: string; label: string }> = {
  stage: { fill: "#c9b8ec", stroke: "#5e35b1", label: "Stage" },
  seating: { fill: "#ffd9a8", stroke: "#e65100", label: "Seating" },
  foh: { fill: "#b2ebf2", stroke: "#00838f", label: "FOH" },
  circulation: { fill: "#e3f2fd", stroke: "#1565c0", label: "Circulation" },
  decor: { fill: "#f8bbd0", stroke: "#ad1457", label: "Décor" },
  catering: { fill: "#fff9c4", stroke: "#f9a825", label: "Catering" },
  equipment: { fill: "#c8e6c9", stroke: "#2e7d32", label: "Equipment" },
  power: { fill: "#ffcdd2", stroke: "#c62828", label: "Power" },
  rigging: { fill: "#d7ccc8", stroke: "#4e342e", label: "Rigging" },
  annotation: { fill: "#eceff1", stroke: "#546e7a", label: "Annotation" },
};

const HEIGHT_COLORS: Record<string, string> = {
  stage: "#7e57c2",
  seating: "#fb8c00",
  foh: "#26c6da",
  circulation: "#90caf9",
  decor: "#ec407a",
  catering: "#fdd835",
  equipment: "#66bb6a",
  power: "#ef5350",
  rigging: "#8d6e63",
  annotation: "#b0bec5",
};

function esc(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function n(v: number): string {
  return (Math.round(v * 100) / 100).toString();
}

function wrapText(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    if (!line) {
      line = w;
    } else if ((line + " " + w).length <= maxChars) {
      line += " " + w;
    } else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const cut = lines.slice(0, maxLines);
    cut[maxLines - 1] = cut[maxLines - 1].slice(0, Math.max(0, maxChars - 3)) + "...";
    return cut;
  }
  return lines;
}

function shortTableLabel(obj: DesignObject): string {
  const m = /^table-(\d+)$/.exec(obj.id);
  const seats = obj.metadata?.seats;
  if (m) return `T${Number(m[1])}${seats ? ` (${seats})` : ""}`;
  return obj.label.slice(0, 18);
}

function shortRowLabel(obj: DesignObject): string {
  const row = obj.metadata?.rowLabel;
  const seats = obj.metadata?.seats;
  if (row) {
    const sideTag = obj.label.includes(" L ") ? "L" : obj.label.includes(" R ") ? "R" : "";
    return `Row ${row}${sideTag}${seats ? ` · ${seats}` : ""}`;
  }
  return obj.label.slice(0, 20);
}

function planDate(plan: DesignPlan): string {
  const raw = (plan as any).updatedAt || (plan as any).createdAt || "";
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return "Undated";
  return date.toISOString().slice(0, 10);
}

function engineeringRoomSummary(plan: DesignPlan): string {
  const room = plan.room;
  const spaces =
    room.shape === "custom" && Array.isArray(room.spaces) && room.spaces.length > 0 ? room.spaces : [];
  if (spaces.length > 0) {
    return `Custom outline · ${spaces.length} space${spaces.length === 1 ? "" : "s"} · ${n(room.areaM2)} m2 floor area (bounding box ${n(room.widthM)} x ${n(room.lengthM)} m)`;
  }
  if (room.shape === "l_shape" && room.notch) {
    return `L-shape ${n(room.widthM)} x ${n(room.lengthM)} m (cut-out ${n(room.notch.widthM)} x ${n(room.notch.depthM)} m) · ${n(room.areaM2)} m2`;
  }
  return `${n(room.widthM)} x ${n(room.lengthM)} m · ${n(room.areaM2)} m2`;
}

function svgEngineeringTitleBlock(
  plan: DesignPlan,
  x: number,
  y: number,
  w: number,
  h: number,
  drawingNo: string,
  drawingTitle: string
): string {
  const lines: string[] = [];
  const compactHeader = w < 360;
  lines.push(
    `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="6" fill="#ffffff" stroke="#263238" stroke-width="1.4"/>`
  );
  lines.push(
    `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="24" rx="6" fill="#263238"/>`,
    `<rect x="${n(x)}" y="${n(y + 12)}" width="${n(w)}" height="12" fill="#263238"/>`,
    `<text x="${n(x + 10)}" y="${n(y + 16)}" class="small" font-size="${compactHeader ? 8.5 : 10}" font-weight="700" fill="#ffffff" letter-spacing="${compactHeader ? 0.3 : 0.8}">${compactHeader ? "EVENTALOGY" : "EVENTALOGY · PRELIMINARY DRAWING"}</text>`,
    `<text x="${n(x + w - 10)}" y="${n(y + 16)}" class="small" font-size="${compactHeader ? 8.5 : 10}" text-anchor="end" font-weight="700" fill="#ffffff">DWG ${esc(drawingNo)}</text>`
  );
  const ceiling = plan.room.openSky
    ? "Open ground / no ceiling limit"
    : `Ceiling ${n(plan.room.ceilingHeightM ?? 0)}m`;
  const rows: Array<[string, string, string?]> = [
    ["PROJECT", plan.eventTitle || `${plan.eventTypeLabel} - Event plan`],
    ["DRAWING", `${drawingNo} · ${drawingTitle}`],
    ["ROOM", engineeringRoomSummary(plan)],
    [
      "INFO / REVISION",
      `${plan.guestCount} guests · ${plan.seatedCapacity} seats planned · ${ceiling} · v${plan.version} / r${plan.revision} · ${planDate(plan)}`,
    ],
    ["STATUS", "PRELIMINARY - verify dimensions, exits, clearances and structure on site before use."],
  ];
  const rowH = (h - 24) / rows.length;
  const maxChars = Math.max(18, Math.floor((w - 20) / 5.3));
  rows.forEach(([label, value], index) => {
    const ry = y + 24 + index * rowH;
    if (index > 0) {
      lines.push(
        `<line x1="${n(x)}" y1="${n(ry)}" x2="${n(x + w)}" y2="${n(ry)}" stroke="#cfd8dc" stroke-width="0.8"/>`
      );
    }
    const labelY = ry + Math.min(13, rowH * 0.3);
    const valueY = ry + Math.min(27, rowH * 0.58);
    lines.push(
      `<text x="${n(x + 10)}" y="${n(labelY)}" class="small" font-size="8" font-weight="700" fill="#607d8b" letter-spacing="0.6">${esc(label)}</text>`
    );
    const wrapped = wrapText(value, maxChars, 2);
    wrapped.forEach((ln, li) => {
      lines.push(
        `<text x="${n(x + 10)}" y="${n(valueY + li * 11)}" font-size="9.5" font-weight="${index === 4 ? 700 : 500}" fill="${index === 4 ? "#b71c1c" : "#263238"}">${esc(ln)}</text>`
      );
    });
  });
  return lines.join("\n");
}

function isoShade(hex: string, factor: number): string {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.slice(1) : "66bb6a";
  const channel = (offset: number) =>
    Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(offset, offset + 2), 16) * factor)));
  return `rgb(${channel(0)},${channel(2)},${channel(4)})`;
}

/** Isometric preview inset drawn directly into the 2D sheet (SVG/PNG). */
function buildIsoInset(plan: DesignPlan, x: number, y: number, w: number, h: number): string {
  const scene = buildDesignScene3d(plan);
  const { widthM, lengthM, ceilingHeightM, openSky } = scene.room;
  const maxZ = Math.max(openSky ? 3.5 : ceilingHeightM ?? 0, ...scene.boxes.map((b) => b.height), 1);
  const iso = (px: number, py: number, pz: number): [number, number] => [
    (px - py) * 0.866,
    (px + py) * 0.5 - pz * 0.72,
  ];
  const probes: Array<[number, number]> = [
    iso(0, 0, 0),
    iso(widthM, 0, 0),
    iso(widthM, lengthM, 0),
    iso(0, lengthM, 0),
    iso(0, 0, maxZ),
    iso(widthM, 0, maxZ),
    iso(widthM, lengthM, maxZ),
    iso(0, lengthM, maxZ),
  ];
  const minX = Math.min(...probes.map((p) => p[0]));
  const maxX = Math.max(...probes.map((p) => p[0]));
  const minY = Math.min(...probes.map((p) => p[1]));
  const maxY = Math.max(...probes.map((p) => p[1]));
  const pad = 8;
  const scale = Math.min(
    (w - pad * 2) / Math.max(0.1, maxX - minX),
    (h - pad * 2) / Math.max(0.1, maxY - minY)
  );
  const offX = x + pad + (w - pad * 2 - (maxX - minX) * scale) / 2 - minX * scale;
  const offY = y + pad + (h - pad * 2 - (maxY - minY) * scale) / 2 - minY * scale;
  const P = (px: number, py: number, pz: number): string => {
    const [ix, iy] = iso(px, py, pz);
    return `${n(offX + ix * scale)},${n(offY + iy * scale)}`;
  };
  const pts = (list: Array<[number, number, number]>) => list.map(([px, py, pz]) => P(px, py, pz)).join(" ");
  const parts: string[] = [];
  const customSpaces: DesignRoomSpace[] =
    plan.room.shape === "custom" && Array.isArray(plan.room.spaces) ? plan.room.spaces : [];
  if (customSpaces.length > 0) {
    for (const space of customSpaces) {
      const floorPts = space.points.map((p) => P(p.x, p.y, 0)).join(" ");
      parts.push(
        `<polygon points="${floorPts}" fill="${space.kind === "outdoor" ? "#eef7e8" : "#f7f3ea"}" stroke="${space.kind === "outdoor" ? "#2e7d32" : "#8f8069"}" stroke-width="1.1"${space.kind === "outdoor" ? ' stroke-dasharray="5 3"' : ""}/>`
      );
      const wallH = space.kind === "outdoor" ? 0.55 : space.ceilingHeightM ?? (openSky ? 0 : ceilingHeightM ?? 4.5);
      if (wallH > 0) {
        parts.push(
          `<polygon points="${space.points.map((p) => P(p.x, p.y, wallH)).join(" ")}" fill="none" stroke="#b0bec5" stroke-width="0.9" stroke-dasharray="4 3"/>`
        );
        for (const p of space.points) {
          parts.push(
            `<line x1="${P(p.x, p.y, 0).split(",")[0]}" y1="${P(p.x, p.y, 0).split(",")[1]}" x2="${P(p.x, p.y, wallH).split(",")[0]}" y2="${P(p.x, p.y, wallH).split(",")[1]}" stroke="#b0bec5" stroke-width="0.8" stroke-dasharray="3 3"/>`
          );
        }
      }
    }
  } else {
    parts.push(
      `<polygon points="${pts([[0, 0, 0], [widthM, 0, 0], [widthM, lengthM, 0], [0, lengthM, 0]])}" fill="#f7f3ea" stroke="#8f8069" stroke-width="1.2"/>`
    );
    if (!openSky && ceilingHeightM !== null) {
      parts.push(
        `<polyline points="${pts([[0, 0, 0], [0, 0, ceilingHeightM], [widthM, 0, ceilingHeightM], [widthM, 0, 0]])}" fill="none" stroke="#b0bec5" stroke-width="1" stroke-dasharray="4 3"/>`,
        `<polyline points="${pts([[0, 0, 0], [0, 0, ceilingHeightM], [0, lengthM, ceilingHeightM], [0, lengthM, 0]])}" fill="none" stroke="#b0bec5" stroke-width="1" stroke-dasharray="4 3"/>`
      );
    }
  }
  const boxes = [...scene.boxes].sort(
    (a, b) => a.x + a.width / 2 + a.y + a.depth / 2 - (b.x + b.width / 2 + b.y + b.depth / 2)
  );
  for (const b of boxes) {
    const x0 = b.x;
    const x1 = b.x + b.width;
    const y0 = b.y;
    const y1 = b.y + b.depth;
    const z1 = b.height;
    const c = b.color;
    parts.push(
      `<polygon points="${pts([[x0, y1, 0], [x1, y1, 0], [x1, y1, z1], [x0, y1, z1]])}" fill="${isoShade(c, 0.8)}" stroke="${isoShade(c, 0.58)}" stroke-width="0.6"/>`,
      `<polygon points="${pts([[x1, y0, 0], [x1, y1, 0], [x1, y1, z1], [x1, y0, z1]])}" fill="${isoShade(c, 0.64)}" stroke="${isoShade(c, 0.48)}" stroke-width="0.6"/>`,
      `<polygon points="${pts([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]])}" fill="${isoShade(c, 1.04)}" stroke="${isoShade(c, 0.6)}" stroke-width="0.6"/>`
    );
    if (b.type === "stage" || b.type === "foh_desk") {
      const [ix, iy] = iso((x0 + x1) / 2, (y0 + y1) / 2, z1);
      parts.push(
        `<text x="${n(offX + ix * scale)}" y="${n(offY + iy * scale - 4)}" class="tiny" font-weight="700" style="paint-order:stroke;stroke:#ffffff;stroke-width:3px;stroke-linejoin:round">${esc(b.type === "stage" ? "MAIN STAGE" : "FOH")}</text>`
      );
    }
  }
  return `<g data-iso-preview="true">${parts.join("\n")}</g>`;
}

/** Exact 2D floorplan SVG built from the saved design geometry. */
export function renderDesignSvg2d(plan: DesignPlan): string {
  const { lengthM, widthM } = plan.room;
  const scale = Math.max(8, Math.min(48, 980 / Math.max(widthM, 1), 660 / Math.max(lengthM, 1)));
  const padL = 64;
  const padT = 92;
  const legendW = 286;
  const padB = 104;
  const drawW = Math.round(widthM * scale);
  const drawH = Math.round(lengthM * scale);
  const svgW = Math.round(padL + drawW + 24 + legendW + 24);
  const bandTop = Math.round(padT + drawH + 64);
  const isoPanelH = 270;
  const contentWidthTotal = svgW - padL - 24;
  const isoPanelW = Math.max(200, Math.min(640, Math.round(contentWidthTotal * 0.58)));
  const svgH = Math.round(bandTop + isoPanelH + 52);
  const X = (m: number) => padL + m * scale;
  const Y = (m: number) => padT + m * scale;

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" role="img" aria-label="Preliminary 2D event layout plan">`
  );
  parts.push(
    `<rect width="${svgW}" height="${svgH}" fill="#f7f6f2"/>`,
    `<rect x="6" y="6" width="${svgW - 12}" height="${svgH - 12}" fill="none" stroke="#263238" stroke-width="2"/>`,
    `<rect x="12" y="12" width="${svgW - 24}" height="${svgH - 24}" fill="none" stroke="#b0bec5" stroke-width="0.8"/>`,
    `<style>text{font-family:Inter,Segoe UI,Arial,sans-serif}.small{font-size:11px;fill:#5f6368}.label{font-size:11px;font-weight:600;fill:#263238;text-anchor:middle}.tiny{font-size:9.5px;fill:#455a64;text-anchor:middle}.h1{font-size:21px;font-weight:700;fill:#1f2937}.h2{font-size:12px;font-weight:700;fill:#37474f;letter-spacing:.4px}</style>`
  );
  // Header
  const ceilingSummary = plan.room.openSky
    ? "Ceiling: open ground / open sky (no ceiling limit)"
    : `Ceiling ${n(plan.room.ceilingHeightM ?? 0)}m (preliminary)`;
  parts.push(`<text x="${padL}" y="34" class="h1">${esc(plan.eventTitle || `${plan.eventTypeLabel} — Preliminary Space Plan`)}</text>`);
  const customSpaces: DesignRoomSpace[] =
    plan.room.shape === "custom" && Array.isArray(plan.room.spaces) ? plan.room.spaces : [];
  const roomDesc =
    customSpaces.length > 0
      ? `Custom outline (${customSpaces.length} space${customSpaces.length === 1 ? "" : "s"}, ${n(plan.room.areaM2)} m²) - bounding box ${n(widthM)}m × ${n(lengthM)}m`
      : `Room ${n(widthM)}m × ${n(lengthM)}m (${n(plan.room.areaM2)} m²)`;
  parts.push(
    `<text x="${padL}" y="55" class="small">${esc(plan.eventTypeLabel)} · ${esc(plan.layoutMode)} layout · ${plan.guestCount} guests · Seated capacity ${plan.seatedCapacity} · ${esc(roomDesc)} · ${esc(ceilingSummary)}</text>`
  );
  parts.push(
    `<text x="${padL}" y="72" class="small">Version ${plan.version} · Revision ${plan.revision} · ${esc(plan.generatedBy)} · ${esc(plan.venueName ?? "Custom / unassigned space")}</text>`
  );

  // Floor + grid
  const gridStep = scale >= 24 ? 1 : 2;
  if (customSpaces.length > 0) {
    parts.push(`<defs><clipPath id="roomClip">`);
    for (const space of customSpaces) {
      const pts = space.points.map((p) => `${n(X(p.x))},${n(Y(p.y))}`).join(" ");
      parts.push(`<polygon points="${pts}"/>`);
    }
    parts.push(`</clipPath></defs>`);
    parts.push(`<rect x="${X(0)}" y="${Y(0)}" width="${drawW}" height="${drawH}" fill="#ffffff"/>`);
    for (const space of customSpaces) {
      const pts = space.points.map((p) => `${n(X(p.x))},${n(Y(p.y))}`).join(" ");
      parts.push(
        `<polygon points="${pts}" fill="${space.kind === "outdoor" ? "#f1f8e9" : "#ffffff"}" stroke="none"/>`
      );
    }
    parts.push(`<g stroke="#eceff1" stroke-width="1" clip-path="url(#roomClip)">`);
    for (let gx = gridStep; gx < widthM; gx += gridStep) {
      parts.push(`<line x1="${n(X(gx))}" y1="${n(Y(0))}" x2="${n(X(gx))}" y2="${n(Y(lengthM))}"/>`);
    }
    for (let gy = gridStep; gy < lengthM; gy += gridStep) {
      parts.push(`<line x1="${n(X(0))}" y1="${n(Y(gy))}" x2="${n(X(widthM))}" y2="${n(Y(gy))}"/>`);
    }
    parts.push(`</g>`);
    for (const space of customSpaces) {
      const pts = space.points.map((p) => `${n(X(p.x))},${n(Y(p.y))}`).join(" ");
      parts.push(
        `<polygon points="${pts}" fill="none" stroke="${space.kind === "outdoor" ? "#2e7d32" : "#263238"}" stroke-width="3"${space.kind === "outdoor" ? ' stroke-dasharray="9 5"' : ""}/>`
      );
      const c = polygonCentroid(space.points);
      parts.push(
        `<text x="${n(X(c.x))}" y="${n(Y(c.y))}" class="tiny" fill="${space.kind === "outdoor" ? "#2e7d32" : "#455a64"}" style="paint-order:stroke;stroke:#ffffff;stroke-width:3px;stroke-linejoin:round">${esc(space.label)}${space.kind === "outdoor" ? " (outdoor)" : ""}</text>`
      );
    }
  } else {
    parts.push(`<rect x="${X(0)}" y="${Y(0)}" width="${drawW}" height="${drawH}" fill="#ffffff" stroke="#263238" stroke-width="3"/>`);
    parts.push(`<g stroke="#eceff1" stroke-width="1">`);
    for (let gx = gridStep; gx < widthM; gx += gridStep) {
      parts.push(`<line x1="${n(X(gx))}" y1="${n(Y(0))}" x2="${n(X(gx))}" y2="${n(Y(lengthM))}"/>`);
    }
    for (let gy = gridStep; gy < lengthM; gy += gridStep) {
      parts.push(`<line x1="${n(X(0))}" y1="${n(Y(gy))}" x2="${n(X(widthM))}" y2="${n(Y(gy))}"/>`);
    }
    parts.push(`</g>`);
  }

  // Dimension lines
  parts.push(
    `<g stroke="#37474f" stroke-width="1.2" fill="none">`,
    `<line x1="${X(0)}" y1="${Y(lengthM) + 28}" x2="${X(widthM)}" y2="${Y(lengthM) + 28}"/>`,
    `<line x1="${X(0)}" y1="${Y(lengthM) + 22}" x2="${X(0)}" y2="${Y(lengthM) + 34}"/>`,
    `<line x1="${X(widthM)}" y1="${Y(lengthM) + 22}" x2="${X(widthM)}" y2="${Y(lengthM) + 34}"/>`,
    `<line x1="${X(0) - 28}" y1="${Y(0)}" x2="${X(0) - 28}" y2="${Y(lengthM)}"/>`,
    `<line x1="${X(0) - 34}" y1="${Y(0)}" x2="${X(0) - 22}" y2="${Y(0)}"/>`,
    `<line x1="${X(0) - 34}" y1="${Y(lengthM)}" x2="${X(0) - 22}" y2="${Y(lengthM)}"/>`,
    `</g>`,
    `<text x="${n((X(0) + X(widthM)) / 2)}" y="${n(Y(lengthM) + 46)}" class="small" text-anchor="middle">Room width ${n(widthM)}m</text>`,
    `<text x="${n(X(0) - 40)}" y="${n((Y(0) + Y(lengthM)) / 2)}" class="small" text-anchor="middle" transform="rotate(-90 ${n(X(0) - 40)} ${n((Y(0) + Y(lengthM)) / 2)})">Room length ${n(lengthM)}m</text>`
  );

  // Aisles
  for (const aisle of plan.aisles) {
    parts.push(
      `<rect x="${n(X(aisle.x))}" y="${n(Y(aisle.y))}" width="${n(aisle.width * scale)}" height="${n(aisle.depth * scale)}" fill="#e3f2fd" fill-opacity="0.72" stroke="#64b5f6" stroke-width="1" stroke-dasharray="6 4"/>`
    );
    if (aisle.width * scale > 44 && aisle.depth * scale > 20 && aisle.type !== "perimeter_aisle") {
      const cx = X(aisle.x + aisle.width / 2);
      const cy = Y(aisle.y + aisle.depth / 2);
      const rot = aisle.depth > aisle.width * 3 ? ` transform="rotate(-90 ${n(cx)} ${n(cy)})"` : "";
      parts.push(`<text x="${n(cx)}" y="${n(cy + 3)}" class="tiny"${rot}>${esc(aisle.label)} (${n(aisle.widthM)}m)</text>`);
    }
  }

  // Exit clearance zones + doors
  for (const ex of plan.exits) {
    const cz = ex.clearanceZone;
    parts.push(
      `<rect x="${n(X(cz.x))}" y="${n(Y(cz.y))}" width="${n(cz.width * scale)}" height="${n(cz.depth * scale)}" fill="#ffcdd2" fill-opacity="0.65" stroke="#e53935" stroke-width="1.2" stroke-dasharray="4 3"/>`
    );
    let x1 = 0, y1 = 0, x2 = 0, y2 = 0, lx = 0, ly = 0, anchor = "middle";
    if (ex.wall === "north" || ex.wall === "south") {
      const cx = Math.max(0, Math.min(widthM, ex.positionM));
      const half = Math.min(ex.widthM, widthM) / 2;
      const a = Math.max(0, cx - half);
      const b = Math.min(widthM, cx + half);
      const yy = ex.wall === "north" ? 0 : lengthM;
      x1 = X(a); x2 = X(b); y1 = y2 = Y(yy);
      lx = X((a + b) / 2);
      ly = Y(yy) + (ex.wall === "north" ? -7 : 16);
    } else {
      const cy = Math.max(0, Math.min(lengthM, ex.positionM));
      const half = Math.min(ex.widthM, lengthM) / 2;
      const a = Math.max(0, cy - half);
      const b = Math.min(lengthM, cy + half);
      const xx = ex.wall === "west" ? 0 : widthM;
      x1 = x2 = X(xx); y1 = Y(a); y2 = Y(b);
      lx = X(xx) + (ex.wall === "west" ? 38 : -38);
      ly = Y((a + b) / 2);
      if (ex.wall === "west") anchor = "start"; else anchor = "end";
    }
    parts.push(`<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="#2e7d32" stroke-width="7" stroke-linecap="butt"/>`);
    parts.push(`<text x="${n(lx)}" y="${n(ly)}" class="small" font-weight="700" text-anchor="${anchor}" fill="#1b5e20">${esc(ex.label)} · ${n(ex.widthM)}m${ex.source === "assumed" ? " (assumed)" : ""}</text>`);
  }

  // Objects by layer order
  const layerOrder = ["stage", "catering", "foh", "seating", "equipment", "decor", "power", "rigging", "circulation", "annotation"];
  const sorted = [...plan.objects].sort((a, b) => layerOrder.indexOf(a.layer) - layerOrder.indexOf(b.layer));
  for (const obj of sorted) {
    const c = LAYER_COLORS[obj.layer] ?? LAYER_COLORS.equipment;
    const cx = X(obj.x);
    const cy = Y(obj.y);
    const w = obj.width * scale;
    const h = obj.depth * scale;
    const rot = obj.rotation ? ` transform="rotate(${n(obj.rotation)} ${n(cx)} ${n(cy)})"` : "";
    if (obj.shape === "circle") {
      parts.push(`<g${rot}><ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(w / 2)}" ry="${n(h / 2)}" fill="${c.fill}" stroke="${c.stroke}" stroke-width="2"/>`);
      if (w > 26) parts.push(`<text x="${n(cx)}" y="${n(cy + 3.5)}" class="tiny">${esc(shortTableLabel(obj))}</text>`);
      parts.push(`</g>`);
    } else {
      parts.push(
        `<g${rot}><rect x="${n(cx - w / 2)}" y="${n(cy - h / 2)}" width="${n(w)}" height="${n(h)}" rx="4" fill="${c.fill}" stroke="${c.stroke}" stroke-width="2"/>`
      );
      if (obj.type === "stage") {
        const stageText = w > 120 ? "MAIN STAGE" : "STAGE";
        parts.push(`<text x="${n(cx)}" y="${n(cy - 2)}" class="label">${stageText}</text>`);
        parts.push(`<text x="${n(cx)}" y="${n(cy + 13)}" class="tiny">${n(obj.width)}m × ${n(obj.depth)}m · 0.6m deck</text>`);
      } else if (obj.type === "chair_row") {
        if (w > 38 && h > 12) {
          parts.push(`<text x="${n(cx)}" y="${n(cy + 3)}" class="tiny">${esc(shortRowLabel(obj))}</text>`);
        }
      } else if (w > 48 && h > 20) {
        parts.push(`<text x="${n(cx)}" y="${n(cy + 3)}" class="label">${esc(obj.label.slice(0, 22))}</text>`);
      }
      parts.push(`</g>`);
    }
    if (obj.locked) {
      parts.push(
        `<rect x="${n(cx + w / 2 - 10)}" y="${n(cy - h / 2 + 2)}" width="8" height="7" rx="1.5" fill="#37474f"/><path d="M ${n(cx + w / 2 - 8)} ${n(cy - h / 2 + 2)} v-3 a3 3 0 0 1 6 0 v3" fill="none" stroke="#37474f" stroke-width="1.4"/>`
      );
    }
  }

  // North arrow
  parts.push(
    `<g transform="translate(${n(X(widthM) - 26)}, ${n(Y(0) + 28)})"><circle r="17" fill="#ffffff" stroke="#37474f"/><path d="M 0 -12 L 6 6 L 0 2 L -6 6 Z" fill="#37474f"/><text y="27" text-anchor="middle" class="tiny">N / STAGE SIDE</text></g>`
  );
  // Scale bar
  const barM = widthM >= 30 ? 10 : widthM >= 15 ? 5 : widthM >= 8 ? 2 : 1;
  parts.push(
    `<g transform="translate(${n(padL)}, ${n(svgH - 28)})"><rect x="0" y="0" width="${n(barM * scale)}" height="4" fill="#263238"/><text x="${n(barM * scale + 8)}" y="5" class="small">Scale bar: ${barM}m · 1m = ${n(scale)}px</text></g>`
  );

  // Legend / sidebar
  const lx = padL + drawW + 24;
  let ly = padT;
  parts.push(`<rect x="${lx}" y="${ly}" width="${legendW}" height="${drawH}" rx="10" fill="#ffffff" stroke="#cfd8dc"/>`);
  let y = ly + 26;
  parts.push(`<text x="${lx + 16}" y="${y}" class="h2">PLAN SUMMARY</text>`);
  y += 22;
  const summary = [
    `Guests requested: ${plan.guestCount}`,
    `Seated capacity: ${plan.seatedCapacity} / ${plan.guestCount}`,
    `Objects: ${plan.objects.length} · Exits: ${plan.exits.length}`,
    `Validation: ${plan.validation.passed ? "PASSED (preliminary)" : `${plan.validation.errorCount} error(s), ${plan.validation.warningCount} warning(s)`}`,
    `Review required: ${plan.requiresReview ? "YES" : "No"}`,
    `Downstream stale: ${plan.downstreamStale ? plan.staleArtifacts.join(", ") || "yes" : "No"}`,
  ];
  for (const line of summary) {
    const wrapped = wrapText(line, 38, 2);
    for (const w of wrapped) {
      parts.push(`<text x="${lx + 16}" y="${y}" class="small">${esc(w)}</text>`);
      y += 15;
    }
  }
  y += 8;
  parts.push(`<text x="${lx + 16}" y="${y}" class="h2">LAYERS</text>`);
  y += 18;
  const counts = new Map<string, number>();
  for (const o of plan.objects) counts.set(o.layer, (counts.get(o.layer) ?? 0) + 1);
  for (const [layer, count] of counts) {
    const c = LAYER_COLORS[layer] ?? LAYER_COLORS.equipment;
    parts.push(`<rect x="${lx + 16}" y="${y - 9}" width="11" height="11" rx="2" fill="${c.fill}" stroke="${c.stroke}"/>`);
    parts.push(`<text x="${lx + 34}" y="${y}" class="small">${esc(c.label)} (${count})</text>`);
    y += 17;
  }

  // BOM
  if (plan.bom.length > 0 && y < ly + drawH - 120) {
    y += 6;
    parts.push(`<text x="${lx + 16}" y="${y}" class="h2">BOM (LINKED TO LAYOUT)</text>`);
    y += 17;
    const priced = plan.bom.reduce((sum, b) => sum + (b.lineTotalPaise ?? 0), 0);
    const unpriced = plan.bom.filter((b) => b.unitPricePaise === null).length;
    for (const line of plan.bom.slice(0, 7)) {
      const price =
        line.unitPricePaise !== null
          ? `INR ${(line.unitPricePaise / 100).toLocaleString("en-IN")}/unit`
          : "not priced";
      const text = `${line.quantity} × ${line.label} (${line.unit}) — ${price}`;
      for (const w of wrapText(text, 38, 2)) {
        parts.push(`<text x="${lx + 16}" y="${y}" class="small">${esc(w)}</text>`);
        y += 14;
      }
      y += 2;
    }
    if (plan.bom.length > 7) {
      parts.push(`<text x="${lx + 16}" y="${y}" class="small">+ ${plan.bom.length - 7} more BOM line(s)</text>`);
      y += 15;
    }
    parts.push(`<text x="${lx + 16}" y="${y}" class="small" font-weight="700">Priced total: INR ${(priced / 100).toLocaleString("en-IN")}${unpriced ? ` · ${unpriced} unpriced line(s)` : ""}</text>`);
    y += 17;
  }

  // Issues + assumptions
  const issueText = plan.validation.issues.slice(0, 8).map((i) => `${i.severity === "error" ? "ERROR" : "WARN"}: ${i.message}`);
  if (issueText.length > 0 && y < ly + drawH - 60) {
    y += 4;
    parts.push(`<text x="${lx + 16}" y="${y}" class="h2">CHECKS</text>`);
    y += 16;
    for (const line of issueText) {
      for (const w of wrapText(line, 39, 2)) {
        parts.push(`<text x="${lx + 16}" y="${y}" class="small" fill="${line.startsWith("ERROR") ? "#b71c1c" : "#8a5a00"}">${esc(w)}</text>`);
        y += 13;
      }
      y += 2;
      if (y > ly + drawH - 18) break;
    }
  }

  // Engineering bottom band: isometric preview inset + gridded title block
  const contentRight = svgW - 24;
  const isoX = padL;
  const titleX = padL + isoPanelW + 12;
  const titleW = contentRight - titleX;
  parts.push(
    `<rect x="${n(isoX)}" y="${n(bandTop)}" width="${n(isoPanelW)}" height="${n(isoPanelH)}" rx="8" fill="#ffffff" stroke="#cfd8dc"/>`,
    `<text x="${n(isoX + 14)}" y="${n(bandTop + 20)}" class="h2">ISOMETRIC PREVIEW</text>`,
    `<text x="${n(isoX + isoPanelW - 14)}" y="${n(bandTop + 20)}" class="small" text-anchor="end" fill="#78909c">Projected from saved layout — not perspective</text>`,
    buildIsoInset(plan, isoX + 8, bandTop + 26, isoPanelW - 16, isoPanelH - 32),
    svgEngineeringTitleBlock(plan, titleX, bandTop, titleW, isoPanelH, "A-101", "TOP FLOOR PLAN")
  );

  // Footer disclaimer band
  const disclaimerLines = wrapText(
    `PRELIMINARY — ${plan.disclaimer}`,
    Math.floor((svgW - 2 * padL - 24) / 5.8),
    2
  );
  const footerY = bandTop + isoPanelH + 12;
  parts.push(
    `<rect x="${padL}" y="${footerY}" width="${svgW - 2 * padL}" height="34" rx="6" fill="#fff8e1" stroke="#ffe082"/>`
  );
  let dy = footerY + 14;
  for (const line of disclaimerLines) {
    parts.push(`<text x="${padL + 10}" y="${dy}" class="small" fill="#6d4c00">${esc(line)}</text>`);
    dy += 12;
  }
  parts.push(`</svg>`);
  return parts.join("\n");
}

export interface DesignScene3dBox {
  id: string;
  label: string;
  type: string;
  layer: string;
  x: number;
  y: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  color: string;
  rotation: number;
  locked: boolean;
}

export interface DesignScene3d {
  schemaVersion: "EVENT-DESIGN-3D-2026-V1";
  designVersion: number;
  designRevision: number;
  units: "m";
  origin: "top_left";
  room: {
    lengthM: number;
    widthM: number;
    ceilingHeightM: number | null;
    openSky: boolean;
    areaM2: number;
    spaces?: DesignRoomSpace[];
  };
  cameraPresets: Array<{ id: string; label: string; position: [number, number, number]; target: [number, number, number] }>;
  boxes: DesignScene3dBox[];
  disclaimer: string;
}

export function buildDesignScene3d(plan: DesignPlan): DesignScene3d {
  const { lengthM, widthM, ceilingHeightM, openSky, areaM2 } = plan.room;
  const referenceHeight = openSky ? 6 : (ceilingHeightM ?? 4.5);
  const boxes: DesignScene3dBox[] = plan.objects.map((o) => ({
    id: o.id,
    label: o.label,
    type: o.type,
    layer: o.layer,
    x: Math.round((o.x - o.width / 2) * 1000) / 1000,
    y: Math.round((o.y - o.depth / 2) * 1000) / 1000,
    z: 0,
    width: o.width,
    depth: o.depth,
    height: o.heightM ?? (o.layer === "stage" ? 0.6 : o.layer === "seating" ? 0.85 : 1.0),
    color: HEIGHT_COLORS[o.layer] ?? HEIGHT_COLORS.equipment,
    rotation: o.rotation ?? 0,
    locked: o.locked === true,
  }));
  return {
    schemaVersion: "EVENT-DESIGN-3D-2026-V1",
    designVersion: plan.version,
    designRevision: plan.revision,
    units: "m",
    origin: "top_left",
    room: {
      lengthM,
      widthM,
      ceilingHeightM,
      openSky,
      areaM2,
      ...(plan.room.shape === "custom" && Array.isArray(plan.room.spaces) && plan.room.spaces.length > 0
        ? { spaces: plan.room.spaces }
        : {}),
    },
    cameraPresets: [
      { id: "overview", label: "Overview", position: [widthM * 0.9, -(lengthM * 0.7), Math.max(6, referenceHeight * 2.1)], target: [widthM / 2, lengthM / 2, 0.8] },
      { id: "front", label: "Stage Front", position: [widthM / 2, lengthM * 1.45, Math.max(4, referenceHeight * 1.4)], target: [widthM / 2, 1.2, 0.6] },
      { id: "audience", label: "Audience View", position: [widthM / 2, -lengthM * 0.25, Math.max(3.2, referenceHeight * 1.1)], target: [widthM / 2, lengthM * 0.45, 0.8] },
    ],
    boxes,
    disclaimer: plan.disclaimer,
  };
}

/** Deterministic isometric 3D snapshot SVG from the same layout. */
export function renderDesignSvg3d(plan: DesignPlan): string {
  const scene = buildDesignScene3d(plan);
  const { widthM, lengthM, ceilingHeightM, openSky } = scene.room;
  const maxZ = Math.max(openSky ? 3.5 : ceilingHeightM ?? 0, ...scene.boxes.map((b) => b.height), 1);
  const iso = (x: number, y: number, z: number): [number, number] => [((x - y) * 0.866), ((x + y) * 0.5 - z * 0.72)];
  const viewW = 1120, viewH = 760, padX = 120, padTop = 100, padBottom = 150;
  const probes: Array<[number, number]> = [
    iso(0, 0, 0), iso(widthM, 0, 0), iso(widthM, lengthM, 0), iso(0, lengthM, 0),
    iso(0, 0, maxZ), iso(widthM, 0, maxZ), iso(widthM, lengthM, maxZ), iso(0, lengthM, maxZ),
  ];
  const minX = Math.min(...probes.map((p) => p[0])), maxX = Math.max(...probes.map((p) => p[0]));
  const minY = Math.min(...probes.map((p) => p[1])), maxY = Math.max(...probes.map((p) => p[1]));
  const scale = Math.min((viewW - 2 * padX) / Math.max(0.1, maxX - minX), (viewH - padTop - padBottom) / Math.max(0.1, maxY - minY));
  const offX = (viewW - (maxX - minX) * scale) / 2 - minX * scale;
  const offY = padTop + ((viewH - padTop - padBottom) - (maxY - minY) * scale) / 2 - minY * scale;
  const P = (x: number, y: number, z: number) => {
    const [ix, iy] = iso(x, y, z);
    return `${n(offX + ix * scale)},${n(offY + iy * scale)}`;
  };
  const pts = (list: Array<[number, number, number]>) => list.map(([x, y, z]) => P(x, y, z)).join(" ");

  const parts: string[] = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${viewW}" height="${viewH}" viewBox="0 0 ${viewW} ${viewH}" role="img" aria-label="Preliminary 3D isometric event visualization">`);
  parts.push(`<rect width="${viewW}" height="${viewH}" fill="#f2f4f7"/>`);
  parts.push(`<rect x="6" y="6" width="${viewW - 12}" height="${viewH - 12}" fill="none" stroke="#263238" stroke-width="2"/>`);
  parts.push(`<style>text{font-family:Inter,Segoe UI,Arial,sans-serif}.h1{font-size:21px;font-weight:700;fill:#1f2937}.small{font-size:11px;fill:#546e7a}.lbl{font-size:11px;font-weight:600;fill:#263238;text-anchor:middle}</style>`);
  parts.push(`<g><rect x="${viewW - 256}" y="18" width="232" height="62" rx="6" fill="#ffffff" stroke="#cfd8dc"/><text x="${viewW - 244}" y="35" class="small" font-weight="700">DWG A-301 · ISOMETRIC</text><text x="${viewW - 244}" y="50" class="small">v${plan.version} / r${plan.revision} · ${planDate(plan)}</text><text x="${viewW - 244}" y="65" class="small" fill="#b71c1c">PRELIMINARY — VERIFY ON SITE</text></g>`);
  parts.push(`<text x="48" y="38" class="h1">${esc(plan.eventTitle || `${plan.eventTypeLabel} — Preliminary 3D Snapshot`)}</text>`);
  const headerHeight = openSky
    ? "open ground — no ceiling limit"
    : `room height ${n(ceilingHeightM ?? 0)}m (ceiling ${plan.room.ceilingHeightM === 3.5 ? "assumed" : "declared"})`;
  parts.push(`<text x="48" y="58" class="small">${esc(plan.eventTypeLabel)} · ${esc(plan.layoutMode)} · Room ${n(widthM)}m × ${n(lengthM)}m · ${esc(headerHeight)} · Version ${plan.version} / Revision ${plan.revision} · ${plan.objects.length} objects</text>`);
  parts.push(`<text x="48" y="75" class="small">Isometric preview generated from the saved 2D floorplan geometry. Elevations marked preliminary — not fabrication or rigging drawings.</text>`);

  // Floor slab (thin extrusion) — polygon spaces for custom outlines.
  const customSpaces: DesignRoomSpace[] =
    plan.room.shape === "custom" && Array.isArray(plan.room.spaces) ? plan.room.spaces : [];
  if (customSpaces.length > 0) {
    for (const space of customSpaces) {
      const floorPts = space.points.map((p) => P(p.x, p.y, 0)).join(" ");
      parts.push(
        `<polygon points="${floorPts}" fill="${space.kind === "outdoor" ? "#e8f5e9" : "#e8edf2"}" stroke="${space.kind === "outdoor" ? "#2e7d32" : "#90a4ae"}" stroke-width="1.5"${space.kind === "outdoor" ? ' stroke-dasharray="6 3"' : ""}/>`
      );
      const wallH = space.kind === "outdoor" ? 0.55 : (space.ceilingHeightM ?? ceilingHeightM ?? 4.5);
      const topPts = space.points.map((p) => P(p.x, p.y, wallH)).join(" ");
      parts.push(
        `<polygon points="${topPts}" fill="none" stroke="#b0bec5" stroke-width="1.1" stroke-dasharray="5 4"/>`
      );
      for (const p of space.points) {
        const a = P(p.x, p.y, 0).split(",");
        const b = P(p.x, p.y, wallH).split(",");
        parts.push(
          `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#b0bec5" stroke-width="1" stroke-dasharray="4 4"/>`
        );
      }
    }
  } else {
    const floorH = 0.08;
    const floorColor = "#e8edf2", floorSide = "#cfd8dc";
    parts.push(`<polygon points="${pts([[0, lengthM, 0], [widthM, lengthM, 0], [widthM, lengthM, floorH], [0, lengthM, floorH]])}" fill="${floorSide}"/>`);
    parts.push(`<polygon points="${pts([[widthM, 0, 0], [widthM, lengthM, 0], [widthM, lengthM, floorH], [widthM, 0, floorH]])}" fill="${floorSide}"/>`);
    parts.push(`<polygon points="${pts([[0, 0, 0], [widthM, 0, 0], [widthM, lengthM, 0], [0, lengthM, 0]])}" fill="${floorColor}" stroke="#90a4ae" stroke-width="1.5"/>`);
    // 5m floor lines
    const step = Math.max(1, Math.round(Math.max(widthM, lengthM) / 12));
    for (let gx = step; gx < widthM; gx += step) {
      parts.push(`<line x1="${P(gx, 0, 0).split(",")[0]}" y1="${P(gx, 0, 0).split(",")[1]}" x2="${P(gx, lengthM, 0).split(",")[0]}" y2="${P(gx, lengthM, 0).split(",")[1]}" stroke="#cfd8dc" stroke-width="1"/>`);
    }
    for (let gy = step; gy < lengthM; gy += step) {
      parts.push(`<line x1="${P(0, gy, 0).split(",")[0]}" y1="${P(0, gy, 0).split(",")[1]}" x2="${P(widthM, gy, 0).split(",")[0]}" y2="${P(widthM, gy, 0).split(",")[1]}" stroke="#cfd8dc" stroke-width="1"/>`);
    }
    // Back wall outlines only for indoor rooms (open ground has no ceiling/wall height cap)
    if (!openSky && ceilingHeightM !== null) {
      parts.push(`<polyline points="${pts([[0, 0, 0], [0, 0, ceilingHeightM], [widthM, 0, ceilingHeightM], [widthM, 0, 0]])}" fill="none" stroke="#b0bec5" stroke-width="1.4" stroke-dasharray="5 4"/>`);
      parts.push(`<polyline points="${pts([[0, 0, 0], [0, 0, ceilingHeightM], [0, lengthM, ceilingHeightM], [0, lengthM, 0]])}" fill="none" stroke="#b0bec5" stroke-width="1.4" stroke-dasharray="5 4"/>`);
    }
  }

  // Boxes sorted back-to-front
  const boxes = [...scene.boxes].sort((a, b) => (a.x + a.width / 2 + a.y + a.depth / 2) - (b.x + b.width / 2 + b.y + b.depth / 2));
  const shade = (hex: string, factor: number) => {
    const r = Math.round(parseInt(hex.slice(1, 3), 16) * factor);
    const g = Math.round(parseInt(hex.slice(3, 5), 16) * factor);
    const b = Math.round(parseInt(hex.slice(5, 7), 16) * factor);
    return `rgb(${Math.min(255, r)},${Math.min(255, g)},${Math.min(255, b)})`;
  };
  for (const bx of boxes) {
    const x0 = bx.x, y0 = bx.y, z0 = bx.z, x1 = bx.x + bx.width, y1 = bx.y + bx.depth, z1 = bx.z + bx.height;
    const c = bx.color;
    // Skip drawing tiny slivers? Keep all honest geometry.
    parts.push(`<g data-object-id="${esc(bx.id)}">`);
    // side y1 (left/front-facing)
    parts.push(`<polygon points="${pts([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]])}" fill="${shade(c, 0.78)}" stroke="${shade(c, 0.55)}" stroke-width="1"/>`);
    // side x1 (right-facing)
    parts.push(`<polygon points="${pts([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]])}" fill="${shade(c, 0.62)}" stroke="${shade(c, 0.45)}" stroke-width="1"/>`);
    // top
    parts.push(`<polygon points="${pts([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]])}" fill="${shade(c, 1.04)}" stroke="${shade(c, 0.6)}" stroke-width="1"/>`);
    parts.push(`</g>`);
    if (bx.type === "stage" || bx.type === "foh_desk") {
      const [tx, ty] = iso((x0 + x1) / 2, (y0 + y1) / 2, z1);
      parts.push(`<text x="${n(offX + tx * scale)}" y="${n(offY + ty * scale - 8)}" class="lbl">${esc(bx.type === "stage" ? "MAIN STAGE" : "FOH")}</text>`);
    }
  }

  // Footer legend
  const legendY = viewH - 86;
  parts.push(`<rect x="48" y="${legendY}" width="${viewW - 96}" height="58" rx="8" fill="#ffffff" stroke="#cfd8dc"/>`);
  const counts = new Map<string, number>();
  for (const b of scene.boxes) counts.set(b.layer, (counts.get(b.layer) ?? 0) + 1);
  let lx = 64;
  for (const [layer, count] of counts) {
    parts.push(`<rect x="${lx}" y="${legendY + 14}" width="11" height="11" rx="2" fill="${HEIGHT_COLORS[layer] ?? HEIGHT_COLORS.equipment}" stroke="#546e7a"/>`);
    parts.push(`<text x="${lx + 16}" y="${legendY + 24}" class="small">${esc((LAYER_COLORS[layer] ?? LAYER_COLORS.equipment).label)} (${count})</text>`);
    lx += 105 + Math.max(0, (LAYER_COLORS[layer]?.label ?? "Equipment").length - 7) * 7;
  }
  parts.push(`<text x="64" y="${legendY + 45}" class="small" fill="#b71c1c">PRELIMINARY 3D PREVIEW — ${esc(plan.disclaimer)}</text>`);
  parts.push(`</svg>`);
  return parts.join("\n");
}

export function designBomSummary(bom: DesignBomLine[]): {
  lineCount: number;
  pricedTotalPaise: number;
  unpricedLines: number;
} {
  return {
    lineCount: bom.length,
    pricedTotalPaise: bom.reduce((s, b) => s + (b.lineTotalPaise ?? 0), 0),
    unpricedLines: bom.filter((b) => b.unitPricePaise === null).length,
  };
}

export function designPlanTotalSeats(plan: DesignPlan): number {
  return calculateSeatedCapacity(plan.objects);
}
