import type { DesignObject, DesignPlan, Layer } from "./types";
import { footprintOfObject } from "./validation";
import { polygonArea, spaceCentroid } from "./roomOutline";

const LAYER_COLOR: Record<Layer, string> = {
  stage: "#7c5cc4",
  seating: "#d9771c",
  foh: "#0e7490",
  circulation: "#2563eb",
  decor: "#c2457c",
  catering: "#b7791f",
  equipment: "#2f7d4f",
  power: "#b91c1c",
  rigging: "#7a5a45",
  annotation: "#64748b",
};

const LAYER_LABEL: Record<Layer, string> = {
  stage: "Stage",
  seating: "Seating",
  foh: "FOH",
  circulation: "Circulation",
  decor: "Decor",
  catering: "Catering",
  equipment: "Equipment",
  power: "Power",
  rigging: "Rigging",
  annotation: "Annotation",
};

const INK = "#2a241c";
const MUTED = "#6f6555";
const PAPER = "#fbf8f1";
const GRID = "#e8dfd0";

function esc(value: string): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function n(value: number): string {
  return (Math.round(value * 100) / 100).toString();
}

function layerColor(layer: Layer): string {
  return LAYER_COLOR[layer] || "#64748b";
}

function clip(value: string, maxChars: number): string {
  const clean = String(value || "").replace(/\s+/g, " ").trim();
  return clean.length > maxChars ? `${clean.slice(0, Math.max(1, maxChars - 1))}…` : clean;
}

function planDate(plan: DesignPlan): string {
  const raw = plan.updatedAt || plan.createdAt || "";
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return "Undated";
  return date.toISOString().slice(0, 10);
}

function roomSummary(plan: DesignPlan): string {
  const room = plan.room;
  const area = plan.room.areaM2;
  if (room.shape === "custom" && Array.isArray(room.spaces) && room.spaces.length > 0) {
    return `Custom outline · ${room.spaces.length} space${room.spaces.length === 1 ? "" : "s"} · ${n(area)} m² (bounding ${n(room.widthM)} × ${n(room.lengthM)} m)`;
  }
  if (room.shape === "l_shape" && room.notch) {
    return `L-shape ${n(room.widthM)} × ${n(room.lengthM)} m (cut-out ${n(room.notch.widthM)} × ${n(room.notch.depthM)} m) · ${n(area)} m²`;
  }
  return `${n(room.widthM)} × ${n(room.lengthM)} m · ${n(area)} m²`;
}

interface SheetMeta {
  drawingNo: string;
  sheet: string;
  scaleNote?: string;
}

/**
 * Engineering-style sheet frame: outer + inner border, header strip,
 * bottom-left disclaimer/metadata and a bottom-right gridded title block.
 */
function sheetFrame(
  width: number,
  height: number,
  title: string,
  subtitle: string,
  plan: DesignPlan,
  meta: SheetMeta
): { prefix: string; suffix: string } {
  const tbX = width - 660;
  const tbY = height - 104;
  const tbW = 636;
  const tbH = 80;
  const row1 = tbY;
  const row2 = tbY + 34;
  const row3 = tbY + 57;
  const c1 = tbX;
  const c2 = tbX + 290;
  const c3 = tbX + 514;
  const w1 = 290;
  const w2 = 224;
  const w3 = 122;
  const ceiling = plan.room.openSky ? "Open sky (no ceiling limit)" : `Ceiling ${n(plan.room.ceilingHeightM ?? 0)} m`;
  const cell = (
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    value: string,
    options: { color?: string; size?: number } = {}
  ) => {
    const roomy = h >= 30;
    const labelSize = roomy ? 6.6 : 5.6;
    const valueSize = options.size ?? (roomy ? 9 : 7.6);
    const labelY = y + (roomy ? 11 : 8);
    const valueY = y + h - (roomy ? 9 : 5);
    return `
    <rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="none" stroke="${INK}" stroke-width="0.8"/>
    <text x="${n(x + 7)}" y="${n(labelY)}" font-family="Arial, Helvetica, sans-serif" font-size="${labelSize}" font-weight="700" letter-spacing="0.8" fill="${MUTED}">${esc(label)}</text>
    <text x="${n(x + 7)}" y="${n(valueY)}" font-family="Arial, Helvetica, sans-serif" font-size="${valueSize}" font-weight="700" fill="${options.color ?? INK}">${esc(clip(value, Math.floor((w - 14) / (valueSize * 0.54))))}</text>`;
  };
  const prefix = `
  <rect x="0" y="0" width="${width}" height="${height}" fill="${PAPER}"/>
  <rect x="14" y="14" width="${width - 28}" height="${height - 28}" fill="none" stroke="${INK}" stroke-width="1.8"/>
  <rect x="22" y="22" width="${width - 44}" height="${height - 44}" fill="none" stroke="#c9bda9" stroke-width="0.8"/>
  <text x="44" y="55" font-family="Georgia, 'Times New Roman', serif" font-size="22" font-weight="700" fill="${INK}">${esc(title)}</text>
  <text x="44" y="75" font-family="Arial, Helvetica, sans-serif" font-size="10.5" fill="${MUTED}">${esc(subtitle)}</text>
  <text x="${width - 44}" y="51" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="12" font-weight="700" letter-spacing="2" fill="${INK}">EVENTALOGY</text>
  <text x="${width - 44}" y="67" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="9" fill="${MUTED}">3D Event Studio · Engineering drawing</text>
  <text x="${width - 44}" y="82" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="8.5" font-weight="700" letter-spacing="0.6" fill="${INK}">DWG ${esc(meta.drawingNo)} · ${esc(meta.sheet)}</text>
  <line x1="44" y1="92" x2="${width - 44}" y2="92" stroke="${INK}" stroke-width="1"/>
  <line x1="44" y1="${tbY}" x2="${width - 44}" y2="${tbY}" stroke="${INK}" stroke-width="1"/>
  <g>
    <rect x="${tbX}" y="${tbY}" width="${tbW}" height="${tbH}" fill="#f5efe2" stroke="${INK}" stroke-width="1.2"/>
    <line x1="${c2}" y1="${row1}" x2="${c2}" y2="${tbY + tbH}" stroke="${INK}" stroke-width="0.8"/>
    <line x1="${c3}" y1="${row1}" x2="${c3}" y2="${tbY + tbH}" stroke="${INK}" stroke-width="0.8"/>
    <line x1="${tbX}" y1="${row2}" x2="${tbX + tbW}" y2="${row2}" stroke="${INK}" stroke-width="0.8"/>
    <line x1="${tbX}" y1="${row3}" x2="${tbX + tbW}" y2="${row3}" stroke="${INK}" stroke-width="0.8"/>
    ${cell(c1, row1, w1, 34, "PROJECT", plan.eventTitle || "Event plan")}
    ${cell(c2, row1, w2, 34, "DRAWING", title)}
    ${cell(c3, row1, w3, 34, "DRAWING NO.", meta.drawingNo)}
    ${cell(c1, row2, w1, 23, "ROOM", roomSummary(plan), { size: 8.2 })}
    ${cell(c2, row2, w2, 23, "SCALE / UNITS", meta.scaleNote || "NTS · dimensions in metres", { size: 8.2 })}
    ${cell(c3, row2, w3, 23, "REVISION", `v${plan.version} / r${plan.revision}`, { size: 8.4 })}
    ${cell(c1, row3, w1, 23, "STATUS", "PRELIMINARY — VERIFY ON SITE", { color: "#8b2f2f", size: 8.4 })}
    ${cell(c2, row3, w2, 23, "CEILING / CAPACITY", `${ceiling} · ${plan.seatedCapacity}/${plan.guestCount} seats`, { size: 8.2 })}
    ${cell(c3, row3, w3, 23, "DATE / SHEET", `${planDate(plan)} · ${meta.sheet}`, { size: 7.6 })}
  </g>
  <text x="44" y="${tbY + 15}" font-family="Arial, Helvetica, sans-serif" font-size="9.5" font-weight="700" fill="${INK}">${esc(clip(`${plan.eventTitle || "Event plan"} · ${plan.eventTypeLabel || plan.eventType} · ${plan.layoutMode} layout`, 64))}</text>
  <text x="44" y="${tbY + 30}" font-family="Arial, Helvetica, sans-serif" font-size="8.5" fill="${MUTED}">${esc(`Room ${roomSummary(plan)} · ${ceiling}`)}</text>
  <text x="44" y="${tbY + 43}" font-family="Arial, Helvetica, sans-serif" font-size="8.5" fill="${MUTED}">${esc(`${plan.guestCount} guests · ${plan.seatedCapacity} seats planned · ${plan.objects.length} objects · ${plan.exits.length} exits · v${plan.version} r${plan.revision}`)}</text>
  <text x="44" y="${tbY + 62}" font-family="Arial, Helvetica, sans-serif" font-size="8" font-weight="700" fill="#8b2f2f">Preliminary planning drawing only — verify dimensions, exits, clearances and structure on site before use.</text>
  <text x="44" y="${tbY + 75}" font-family="Arial, Helvetica, sans-serif" font-size="8" fill="${MUTED}">Not a construction, fabrication or fire-safety drawing. Drawings derive from the saved 3D layout geometry.</text>`;
  const suffix = `</svg>`;
  return { prefix, suffix };
}

function exportSvg(width: number, height: number, body: string, prefix: string, suffix: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">${prefix}${body}${suffix}`;
}

function dimLine(x1: number, y1: number, x2: number, y2: number, label: string): string {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const horizontal = Math.abs(x2 - x1) >= Math.abs(y2 - y1);
  const tx = horizontal ? mx : mx - 8;
  const ty = horizontal ? my - 7 : my;
  const tick = 5;
  return `
  <line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${MUTED}" stroke-width="1"/>
  <line x1="${n(x1)}" y1="${n(y1 - tick)}" x2="${n(x1)}" y2="${n(y1 + tick)}" stroke="${MUTED}" stroke-width="1"/>
  <line x1="${n(x2)}" y1="${n(y2 - tick)}" x2="${n(x2)}" y2="${n(y2 + tick)}" stroke="${MUTED}" stroke-width="1"/>
  <text x="${n(tx)}" y="${n(ty)}" text-anchor="${horizontal ? "middle" : "end"}" ${horizontal ? "" : `transform="rotate(-90 ${n(tx)} ${n(ty)})"`} font-family="Arial, Helvetica, sans-serif" font-size="11" font-weight="700" fill="${INK}">${esc(label)}</text>`;
}

function layerCounts(plan: DesignPlan): Array<{ layer: Layer; count: number }> {
  const counts = new Map<Layer, number>();
  for (const obj of plan.objects) counts.set(obj.layer, (counts.get(obj.layer) || 0) + 1);
  return Array.from(counts.entries())
    .map(([layer, count]) => ({ layer, count }))
    .sort((a, b) => b.count - a.count);
}

export function buildTopPlanSvg(plan: DesignPlan): string {
  const width = 1200;
  const height = 860;
  const W = plan.room.widthM;
  const L = plan.room.lengthM;
  const padLeft = 95;
  const padRight = 190;
  const padTop = 126;
  const padBottom = 160;
  const availW = width - padLeft - padRight;
  const availH = height - padTop - padBottom;
  const scale = Math.min(availW / W, availH / L);
  const drawW = W * scale;
  const drawL = L * scale;
  const ox = padLeft + (availW - drawW) / 2;
  const oy = padTop + (availH - drawL) / 2;
  const px = (x: number) => ox + x * scale;
  const py = (y: number) => oy + y * scale;
  const { prefix, suffix } = sheetFrame(
    width,
    height,
    "Top Floor Plan",
    "Every object comes from the saved 3D layout in metres · north / stage is at the top",
    plan,
    { drawingNo: "A-101", sheet: "1 / 4" }
  );
  const body: string[] = [];

  // Floor outline (rectangle, L-shape notch, or custom dot-to-dot polygon spaces).
  const customSpaces =
    plan.room.shape === "custom" && Array.isArray(plan.room.spaces) ? plan.room.spaces : [];
  const notch = plan.room.shape === "l_shape" ? plan.room.notch : undefined;
  const roomPoints =
    notch && notch.widthM > 0 && notch.depthM > 0
      ? [
          [0, 0],
          [W - notch.widthM, 0],
          [W - notch.widthM, notch.depthM],
          [W, notch.depthM],
          [W, L],
          [0, L],
        ]
      : [
          [0, 0],
          [W, 0],
          [W, L],
          [0, L],
        ];
  const poly = roomPoints.map(([x, y]) => `${n(px(x))},${n(py(y))}`).join(" ");
  body.push(`<defs>
    <pattern id="grid1m" width="${n(scale)}" height="${n(scale)}" patternUnits="userSpaceOnUse">
      <path d="M ${n(scale)} 0 L 0 0 0 ${n(scale)}" fill="none" stroke="${GRID}" stroke-width="0.7"/>
    </pattern>
    <pattern id="notchHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="8" stroke="#c8bca9" stroke-width="1.2"/>
    </pattern>
    ${
      customSpaces.length > 0
        ? `<clipPath id="customRoomClip">${customSpaces
            .map(
              (space) =>
                `<polygon points="${space.points
                  .map((p) => `${n(px(p.x))},${n(py(p.y))}`)
                  .join(" ")}"/>`
            )
            .join("")}</clipPath>`
        : ""
    }
  </defs>`);
  if (customSpaces.length > 0) {
    body.push(`<rect x="${n(px(0))}" y="${n(py(0))}" width="${n(drawW)}" height="${n(drawL)}" fill="${PAPER}" stroke="none"/>`);
    for (const space of customSpaces) {
      const pts = space.points.map((p) => `${n(px(p.x))},${n(py(p.y))}`).join(" ");
      body.push(
        `<polygon points="${pts}" fill="${space.kind === "outdoor" ? "#f2f8ec" : "#fffdf8"}" stroke="none"/>`
      );
    }
    body.push(
      `<rect x="${n(px(0))}" y="${n(py(0))}" width="${n(drawW)}" height="${n(drawL)}" fill="url(#grid1m)" clip-path="url(#customRoomClip)" stroke="none"/>`
    );
    for (const space of customSpaces) {
      const pts = space.points.map((p) => `${n(px(p.x))},${n(py(p.y))}`).join(" ");
      body.push(
        `<polygon points="${pts}" fill="none" stroke="${space.kind === "outdoor" ? "#2f7d4f" : INK}" stroke-width="3"${
          space.kind === "outdoor" ? ' stroke-dasharray="8 5"' : ""
        }/>`
      );
      const c = spaceCentroid(space.points);
      body.push(
        `<text x="${n(px(c.x))}" y="${n(py(c.y))}" text-anchor="middle" font-family="Arial" font-size="10" font-weight="700" fill="${
          space.kind === "outdoor" ? "#2f7d4f" : MUTED
        }" style="paint-order:stroke;stroke:${PAPER};stroke-width:3px;stroke-linejoin:round">${esc(space.label)}${
          space.kind === "outdoor" ? " (outdoor)" : ""
        } · ${Math.round(polygonArea(space.points))} m²</text>`
      );
    }
  } else {
    body.push(`<polygon points="${poly}" fill="#fffdf8" stroke="none"/>`);
    body.push(`<polygon points="${poly}" fill="url(#grid1m)" stroke="none"/>`);
    body.push(`<polygon points="${poly}" fill="none" stroke="${INK}" stroke-width="3"/>`);
    if (notch && notch.widthM > 0 && notch.depthM > 0) {
      const nx = px(W - notch.widthM);
      const ny = py(0);
      body.push(`<rect x="${n(nx)}" y="${n(ny)}" width="${n(notch.widthM * scale)}" height="${n(notch.depthM * scale)}" fill="url(#notchHatch)" stroke="#9b8f7e" stroke-width="1" stroke-dasharray="4 3"/>`);
      body.push(`<text x="${n(nx + (notch.widthM * scale) / 2)}" y="${n(ny + (notch.depthM * scale) / 2)}" text-anchor="middle" font-family="Arial" font-size="10" fill="${MUTED}">L-shape cut-out</text>`);
    }
  }

  // Clearance zones + aisles
  for (const exit of plan.exits) {
    const z = exit.clearanceZone;
    body.push(
      `<rect x="${n(px(z.x))}" y="${n(py(z.y))}" width="${n(z.width * scale)}" height="${n(z.depth * scale)}" fill="rgba(45,180,115,0.12)" stroke="#16834e" stroke-width="1" stroke-dasharray="5 4"/>`
    );
  }
  for (const aisle of plan.aisles) {
    body.push(
      `<rect x="${n(px(aisle.x))}" y="${n(py(aisle.y))}" width="${n(aisle.width * scale)}" height="${n(aisle.depth * scale)}" fill="rgba(197,155,39,0.10)" stroke="#b08a2e" stroke-width="0.9" stroke-dasharray="4 4"/>`
    );
  }

  // Objects (sorted so big stage/decor sit on top of floor markings).
  const order: Record<string, number> = { stage: 3, foh: 3, catering: 2, equipment: 2, rigging: 2, decor: 2, seating: 1 };
  const objects = [...plan.objects].sort((a, b) => (order[a.layer] ?? 0) - (order[b.layer] ?? 0));
  for (const obj of objects) {
    if (obj.type === "standing_area") continue;
    const cx = px(obj.x);
    const cy = py(obj.y);
    const rot = obj.rotation || 0;
    const color = layerColor(obj.layer);
    if (obj.shape === "circle") {
      const rx = (obj.width / 2) * scale;
      const ry = (obj.depth / 2) * scale;
      body.push(
        `<g transform="rotate(${n(rot)} ${n(cx)} ${n(cy)})"><ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}" fill="${color}" fill-opacity="0.34" stroke="${color}" stroke-width="1.6"/></g>`
      );
    } else {
      const rw = obj.width * scale;
      const rh = obj.depth * scale;
      body.push(
        `<g transform="rotate(${n(rot)} ${n(cx)} ${n(cy)})"><rect x="${n(cx - rw / 2)}" y="${n(cy - rh / 2)}" width="${n(rw)}" height="${n(rh)}" rx="1.5" fill="${color}" fill-opacity="0.32" stroke="${color}" stroke-width="1.6"/></g>`
      );
    }
    const shortLabel = obj.label.replace(/\s*\(.*?\)\s*/g, "").trim();
    if (shortLabel && (obj.layer !== "seating" || obj.width >= 1.6) && obj.width * scale > 28) {
      body.push(
        `<text x="${n(cx)}" y="${n(cy + 3)}" text-anchor="middle" font-family="Arial" font-size="${Math.min(10, Math.max(7, obj.width * scale * 0.2))}" fill="#2a241c" style="paint-order:stroke;stroke:#fffdf8;stroke-width:3px;stroke-linejoin:round">${esc(shortLabel.slice(0, 18))}</text>`
      );
    }
  }

  // Exits on walls
  for (const exit of plan.exits) {
    const pos = exit.positionM;
    const half = exit.widthM / 2;
    let x1 = 0;
    let y1 = 0;
    let x2 = 0;
    let y2 = 0;
    if (exit.wall === "south") {
      x1 = px(Math.max(0, pos - half));
      x2 = px(Math.min(W, pos + half));
      y1 = y2 = py(L);
    } else if (exit.wall === "north") {
      x1 = px(Math.max(0, pos - half));
      x2 = px(Math.min(W, pos + half));
      y1 = y2 = py(0);
    } else if (exit.wall === "east") {
      y1 = py(Math.max(0, pos - half));
      y2 = py(Math.min(L, pos + half));
      x1 = x2 = px(W);
    } else {
      y1 = py(Math.max(0, pos - half));
      y2 = py(Math.min(L, pos + half));
      x1 = x2 = px(0);
    }
    body.push(`<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="#16834e" stroke-width="6" stroke-linecap="round"/>`);
    const tx = exit.wall === "south" ? (x1 + x2) / 2 : exit.wall === "north" ? (x1 + x2) / 2 : exit.wall === "east" ? x1 + 12 : x1 - 12;
    const ty = exit.wall === "south" ? y1 + 16 : exit.wall === "north" ? y1 - 8 : (y1 + y2) / 2;
    body.push(
      `<text x="${n(tx)}" y="${n(ty)}" text-anchor="${exit.wall === "east" ? "start" : exit.wall === "west" ? "end" : "middle"}" font-family="Arial" font-size="9" font-weight="700" fill="#14704a">EXIT · ${n(exit.widthM)} m</text>`
    );
  }

  // Engineering dimensions (overall width top + bottom, overall length left).
  body.push(dimLine(px(0), py(0) - 26, px(W), py(0) - 26, `${n(W)} m`));
  body.push(
    `<g transform="translate(${n(px(0) - 36)} ${n(py(L))}) rotate(-90)">${dimLine(0, 0, drawL, 0, `${n(L)} m`)}</g>`
  );
  body.push(dimLine(px(0), py(L) + 28, px(W), py(L) + 28, `${n(W)} m`));
  body.push(
    `<text x="${n(px(W / 2))}" y="${n(py(L) + 48)}" text-anchor="middle" font-family="Arial" font-size="9.5" fill="${MUTED}">Floor area ${n(plan.room.areaM2)} m² · ${plan.objects.length} placed objects · ${plan.aisles.length} aisles · ${plan.exits.length} exits</text>`
  );

  // North arrow + scale bar + layer legend in the right margin.
  const lx = ox + drawW + 24;
  body.push(
    `<g transform="translate(${n(lx + 14)} ${n(py(0) + 4)})">
      <circle cx="7" cy="18" r="22" fill="none" stroke="#c9bda9" stroke-width="1"/>
      <polygon points="7,4 15,24 7,20 -1,24" fill="${INK}"/>
      <text x="7" y="50" text-anchor="middle" font-family="Arial" font-size="10" font-weight="700" fill="${INK}">N</text>
    </g>`
  );
  const legendY = py(0) + 72;
  body.push(`<text x="${n(lx)}" y="${n(legendY)}" font-family="Arial" font-size="8.5" font-weight="700" letter-spacing="1" fill="${MUTED}">LAYER LEGEND</text>`);
  const counts = layerCounts(plan);
  counts.slice(0, 9).forEach((item, index) => {
    const y = legendY + 14 + index * 14;
    body.push(
      `<rect x="${n(lx)}" y="${n(y - 8)}" width="9" height="9" rx="1.5" fill="${layerColor(item.layer)}" fill-opacity="0.5" stroke="${layerColor(item.layer)}" stroke-width="1"/>` +
        `<text x="${n(lx + 15)}" y="${n(y)}" font-family="Arial" font-size="9" fill="${INK}">${esc(LAYER_LABEL[item.layer] || item.layer)} (${item.count})</text>`
    );
  });
  if (counts.length > 9) {
    body.push(`<text x="${n(lx)}" y="${n(legendY + 14 + 9 * 14)}" font-family="Arial" font-size="8.5" fill="${MUTED}">+${counts.length - 9} more layers</text>`);
  }
  const scaleBarM = [10, 5, 2, 1].find((m) => m * scale <= 132) ?? 1;
  const barY = py(L) + 6;
  body.push(
    `<g transform="translate(${n(lx)} ${n(barY)})">
      <text x="0" y="-6" font-family="Arial" font-size="8.5" font-weight="700" letter-spacing="1" fill="${MUTED}">SCALE BAR (${scaleBarM} m)</text>
      <rect x="0" y="0" width="${n(scaleBarM * scale)}" height="5" fill="${INK}"/>
      <rect x="0" y="0" width="${n((scaleBarM * scale) / 2)}" height="5" fill="${PAPER}" stroke="${INK}" stroke-width="0.8"/>
      <line x1="${n(scaleBarM * scale)}" y1="-3" x2="${n(scaleBarM * scale)}" y2="8" stroke="${INK}" stroke-width="0.8"/>
      <text x="0" y="19" font-family="Arial" font-size="8.5" fill="${MUTED}">1 m = ${n(scale)} px</text>
    </g>`
  );
  return exportSvg(width, height, body.join("\n"), prefix, suffix);
}

function elevationSvg(plan: DesignPlan, mode: "front" | "side"): string {
  const width = 1200;
  const height = 860;
  const isFront = mode === "front";
  const axisLength = isFront ? plan.room.widthM : plan.room.lengthM;
  const maxObjHeight = Math.max(1.5, ...plan.objects.map((o) => o.heightM ?? 1));
  const ceilingH = plan.room.openSky ? Math.max(4.2, maxObjHeight + 0.7) : Math.max(3.2, plan.room.ceilingHeightM ?? 4.5);
  const worldH = Math.max(ceilingH, maxObjHeight);
  const padLeft = 95;
  const padRight = 110;
  const padTop = 140;
  const padBottom = 170;
  const availW = width - padLeft - padRight;
  const availH = height - padTop - padBottom;
  const scale = Math.min(availW / axisLength, availH / worldH);
  const drawW = axisLength * scale;
  const ox = padLeft + (availW - drawW) / 2;
  const floorY = padTop + availH - 12;
  const px = (v: number) => ox + v * scale;
  const py = (h: number) => floorY - h * scale;
  const { prefix, suffix } = sheetFrame(
    width,
    height,
    isFront ? "Front Elevation" : "Side Elevation",
    isFront
      ? "Looking north toward the stage · object heights from the saved layout"
      : "Looking east from the west side · object depths and heights from the saved layout",
    plan,
    {
      drawingNo: isFront ? "A-201" : "A-202",
      sheet: isFront ? "2 / 4" : "3 / 4",
      scaleNote: "NTS · heights in metres",
    }
  );
  const body: string[] = [];

  // Floor + reference height lines
  body.push(`<line x1="${n(px(0) - 16)}" y1="${n(floorY)}" x2="${n(px(axisLength) + 16)}" y2="${n(floorY)}" stroke="${INK}" stroke-width="3"/>`);
  body.push(
    `<text x="${n(px(0) - 16)}" y="${n(floorY + 16)}" font-family="Arial" font-size="9" font-weight="700" fill="${MUTED}">FFL ±0.00 m</text>`
  );
  const topTick = Math.ceil(worldH);
  for (let h = 1; h <= topTick; h++) {
    const y = py(h);
    body.push(`<line x1="${n(px(0))}" y1="${n(y)}" x2="${n(px(axisLength))}" y2="${n(y)}" stroke="#eadfce" stroke-width="0.8" stroke-dasharray="3 5"/>`);
    body.push(`<text x="${n(px(0) - 12)}" y="${n(y + 3)}" text-anchor="end" font-family="Arial" font-size="9" fill="${MUTED}">${h} m</text>`);
  }
  if (!plan.room.openSky) {
    const cy = py(ceilingH);
    body.push(`<line x1="${n(px(0) - 10)}" y1="${n(cy)}" x2="${n(px(axisLength) + 10)}" y2="${n(cy)}" stroke="#7e6d55" stroke-width="1.5" stroke-dasharray="8 5"/>`);
    body.push(`<text x="${n(px(axisLength) + 8)}" y="${n(cy - 6)}" text-anchor="end" font-family="Arial" font-size="10" fill="#7e6d55">Ceiling ${n(ceilingH)} m</text>`);
  } else {
    body.push(`<text x="${n(px(axisLength) + 8)}" y="${n(py(worldH) - 6)}" text-anchor="end" font-family="Arial" font-size="9.5" fill="#7e6d55">Open sky — no ceiling limit</text>`);
  }

  // Objects sorted so closer objects draw last (on top).
  const objects = [...plan.objects]
    .filter((o) => o.type !== "standing_area" && o.type !== "dance_floor")
    .sort((a, b) => {
      const fa = footprintOfObject(a);
      const fb = footprintOfObject(b);
      return isFront ? fa.y - fb.y : fb.x - fa.x;
    });
  for (const obj of objects) {
    const f = footprintOfObject(obj);
    const h = Math.max(0.08, obj.heightM ?? (obj.layer === "stage" ? 0.6 : obj.layer === "seating" ? 0.85 : 1));
    const start = isFront ? f.x : f.y;
    const span = isFront ? f.width : f.depth;
    const x0 = px(start);
    const w = span * scale;
    const y0 = py(h);
    const color = layerColor(obj.layer);
    body.push(
      `<rect x="${n(x0)}" y="${n(y0)}" width="${n(Math.max(2, w))}" height="${n(h * scale)}" fill="${color}" fill-opacity="${isFront ? 0.5 : 0.42}" stroke="${color}" stroke-width="1.4"/>`
    );
    if (w > 34 && h * scale > 12) {
      const shortLabel = obj.label.replace(/\s*\(.*?\)\s*/g, "").trim().slice(0, 16);
      body.push(
        `<text x="${n(x0 + w / 2)}" y="${n(y0 - 4)}" text-anchor="middle" font-family="Arial" font-size="${Math.min(10, Math.max(7, w * 0.17))}" fill="#2a241c" style="paint-order:stroke;stroke:${PAPER};stroke-width:3px;stroke-linejoin:round">${esc(shortLabel)}</text>`
      );
    }
  }

  // 1.7m human scale figure
  const fx = px(0.55);
  const fy = floorY;
  const figColor = "#5c5346";
  body.push(
    `<g stroke="${figColor}" stroke-width="1.6" fill="none" stroke-linecap="round">
      <circle cx="${n(fx)}" cy="${n(fy - 1.58 * scale)}" r="${n(Math.max(4, 0.105 * scale))}" fill="${figColor}" stroke="none"/>
      <line x1="${n(fx)}" y1="${n(fy - 1.48 * scale)}" x2="${n(fx)}" y2="${n(fy - 0.86 * scale)}"/>
      <line x1="${n(fx)}" y1="${n(fy - 1.32 * scale)}" x2="${n(fx - 0.18 * scale)}" y2="${n(fy - 0.98 * scale)}"/>
      <line x1="${n(fx)}" y1="${n(fy - 1.32 * scale)}" x2="${n(fx + 0.18 * scale)}" y2="${n(fy - 0.98 * scale)}"/>
      <line x1="${n(fx)}" y1="${n(fy - 0.86 * scale)}" x2="${n(fx - 0.14 * scale)}" y2="${n(fy)}"/>
      <line x1="${n(fx)}" y1="${n(fy - 0.86 * scale)}" x2="${n(fx + 0.14 * scale)}" y2="${n(fy)}"/>
    </g>
    <text x="${n(fx)}" y="${n(fy + 16)}" text-anchor="middle" font-family="Arial" font-size="9" fill="${MUTED}">1.7 m</text>`
  );

  // Dimension lines: span along top, overall height on right.
  body.push(dimLine(px(0), py(worldH) - 24, px(axisLength), py(worldH) - 24, `${n(axisLength)} m`));
  body.push(dimLine(px(axisLength) + 34, py(worldH), px(axisLength) + 34, py(0), `${n(worldH)} m`));
  const galleryLabel = isFront ? "Stage / audience width" : "Room depth";
  body.push(
    `<text x="${n(px(axisLength / 2))}" y="${n(floorY + 30)}" text-anchor="middle" font-family="Arial" font-size="9" fill="${MUTED}">${galleryLabel}: ${n(axisLength)} m · max object height ${n(maxObjHeight)} m · ${plan.objects.length} objects</text>`
  );
  return exportSvg(width, height, body.join("\n"), prefix, suffix);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.slice(1) : "64748b";
  return [parseInt(clean.slice(0, 2), 16), parseInt(clean.slice(2, 4), 16), parseInt(clean.slice(4, 6), 16)];
}

function shadeHex(hex: string, factor: number): string {
  const [r, g, b] = hexToRgb(hex);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v * factor)));
  return `rgb(${ch(r)},${ch(g)},${ch(b)})`;
}

/** Isometric 3D preview built from the saved plan geometry (frontend SVG). */
export function buildIsometricSvg(plan: DesignPlan): string {
  const width = 1200;
  const height = 860;
  const { prefix, suffix } = sheetFrame(
    width,
    height,
    "Isometric View",
    "3D isometric preview projected from the saved layout · heights and footprints in metres",
    plan,
    { drawingNo: "A-301", sheet: "4 / 4", scaleNote: "Isometric · dimensions in metres" }
  );
  const W = plan.room.widthM;
  const L = plan.room.lengthM;
  const maxObjZ = Math.max(1, ...plan.objects.map((o) => o.heightM ?? 1));
  const ceilingZ = plan.room.openSky ? 4.2 : Math.max(3.2, plan.room.ceilingHeightM ?? 4.5);
  const maxZ = Math.max(ceilingZ, maxObjZ);
  const iso = (x: number, y: number, z: number): [number, number] => [
    (x - y) * 0.866,
    (x + y) * 0.5 - z * 0.72,
  ];
  const areaX = 90;
  const areaY = 126;
  const areaW = 880;
  const areaH = 576;
  const probes: Array<[number, number]> = [
    iso(0, 0, 0),
    iso(W, 0, 0),
    iso(W, L, 0),
    iso(0, L, 0),
    iso(0, 0, maxZ),
    iso(W, 0, maxZ),
    iso(W, L, maxZ),
    iso(0, L, maxZ),
  ];
  const minX = Math.min(...probes.map((p) => p[0]));
  const maxX = Math.max(...probes.map((p) => p[0]));
  const minY = Math.min(...probes.map((p) => p[1]));
  const maxY = Math.max(...probes.map((p) => p[1]));
  const scale = Math.min(areaW / Math.max(0.1, maxX - minX), areaH / Math.max(0.1, maxY - minY));
  const offX = areaX + (areaW - (maxX - minX) * scale) / 2 - minX * scale;
  const offY = areaY + (areaH - (maxY - minY) * scale) / 2 - minY * scale;
  const P = (x: number, y: number, z: number): [number, number] => {
    const [ix, iy] = iso(x, y, z);
    return [offX + ix * scale, offY + iy * scale];
  };
  const pts = (list: Array<[number, number, number]>) =>
    list.map(([x, y, z]) => `${n(P(x, y, z)[0])},${n(P(x, y, z)[1])}`).join(" ");
  const body: string[] = [];

  body.push(`<rect x="${n(areaX - 8)}" y="${n(areaY - 8)}" width="${n(areaW + 16)}" height="${n(areaH + 16)}" rx="6" fill="#fffdf8" stroke="#d8cdbc" stroke-width="0.8"/>`);

  const customSpaces =
    plan.room.shape === "custom" && Array.isArray(plan.room.spaces) ? plan.room.spaces : [];
  if (customSpaces.length > 0) {
    for (const space of customSpaces) {
      const floorPts = space.points.map((p) => `${n(P(p.x, p.y, 0)[0])},${n(P(p.x, p.y, 0)[1])}`).join(" ");
      body.push(
        `<polygon points="${floorPts}" fill="${space.kind === "outdoor" ? "#eef7e8" : "#f7f3ea"}" stroke="${space.kind === "outdoor" ? "#2f7d4f" : "#8f8069"}" stroke-width="1.3"${space.kind === "outdoor" ? ' stroke-dasharray="6 4"' : ""}/>`
      );
      const wallH = space.kind === "outdoor" ? 0.6 : space.ceilingHeightM ?? (plan.room.openSky ? 0 : ceilingZ);
      if (wallH > 0) {
        const topPts = space.points.map((p) => `${n(P(p.x, p.y, wallH)[0])},${n(P(p.x, p.y, wallH)[1])}`).join(" ");
        body.push(`<polygon points="${topPts}" fill="none" stroke="#9b8f7e" stroke-width="1" stroke-dasharray="5 4"/>`);
        for (const p of space.points) {
          const a = P(p.x, p.y, 0);
          const b = P(p.x, p.y, wallH);
          body.push(`<line x1="${n(a[0])}" y1="${n(a[1])}" x2="${n(b[0])}" y2="${n(b[1])}" stroke="#b3a692" stroke-width="0.9" stroke-dasharray="4 4"/>`);
        }
      }
    }
  } else {
    const notch = plan.room.shape === "l_shape" ? plan.room.notch : undefined;
    const roomPts: Array<[number, number]> =
      notch && notch.widthM > 0 && notch.depthM > 0
        ? [
            [0, 0],
            [W - notch.widthM, 0],
            [W - notch.widthM, notch.depthM],
            [W, notch.depthM],
            [W, L],
            [0, L],
          ]
        : [
            [0, 0],
            [W, 0],
            [W, L],
            [0, L],
          ];
    const floorPts = roomPts.map(([x, y]) => `${n(P(x, y, 0)[0])},${n(P(x, y, 0)[1])}`).join(" ");
    body.push(`<polygon points="${floorPts}" fill="#f7f3ea" stroke="#8f8069" stroke-width="1.4"/>`);
    const gridStep = Math.max(1, Math.round(Math.max(W, L) / 12));
    for (let gx = gridStep; gx < W; gx += gridStep) {
      const a = P(gx, 0, 0);
      const b = P(gx, L, 0);
      body.push(`<line x1="${n(a[0])}" y1="${n(a[1])}" x2="${n(b[0])}" y2="${n(b[1])}" stroke="#e4dacb" stroke-width="0.7"/>`);
    }
    for (let gy = gridStep; gy < L; gy += gridStep) {
      const a = P(0, gy, 0);
      const b = P(W, gy, 0);
      body.push(`<line x1="${n(a[0])}" y1="${n(a[1])}" x2="${n(b[0])}" y2="${n(b[1])}" stroke="#e4dacb" stroke-width="0.7"/>`);
    }
    if (!plan.room.openSky) {
      const wallH = ceilingZ;
      body.push(
        `<polyline points="${pts([[0, 0, 0], [0, 0, wallH], [W, 0, wallH], [W, 0, 0]])}" fill="none" stroke="#9b8f7e" stroke-width="1.2" stroke-dasharray="5 4"/>`
      );
      body.push(
        `<polyline points="${pts([[0, 0, 0], [0, 0, wallH], [0, L, wallH], [0, L, 0]])}" fill="none" stroke="#9b8f7e" stroke-width="1.2" stroke-dasharray="5 4"/>`
      );
    }
  }

  interface IsoBox {
    id: string;
    label: string;
    type: string;
    layer: Layer;
    x: number;
    y: number;
    w: number;
    d: number;
    h: number;
    color: string;
  }
  const boxes: IsoBox[] = [];
  for (const obj of plan.objects) {
    const f = footprintOfObject(obj);
    const h = Math.max(0.05, obj.heightM ?? (obj.layer === "stage" ? 0.6 : obj.layer === "seating" ? 0.85 : 1));
    boxes.push({
      id: obj.id,
      label: obj.label,
      type: obj.type,
      layer: obj.layer,
      x: f.x,
      y: f.y,
      w: f.width,
      d: f.depth,
      h,
      color: layerColor(obj.layer),
    });
  }
  boxes.sort((a, b) => a.x + a.w / 2 + a.y + a.d / 2 - (b.x + b.w / 2 + b.y + b.d / 2));
  for (const b of boxes) {
    const x0 = b.x;
    const x1 = b.x + b.w;
    const y0 = b.y;
    const y1 = b.y + b.d;
    const z1 = b.h;
    body.push(`<g>`);
    body.push(
      `<polygon points="${pts([[x0, y1, 0], [x1, y1, 0], [x1, y1, z1], [x0, y1, z1]])}" fill="${shadeHex(b.color, 0.72)}" stroke="${shadeHex(b.color, 0.5)}" stroke-width="0.7"/>`
    );
    body.push(
      `<polygon points="${pts([[x1, y0, 0], [x1, y1, 0], [x1, y1, z1], [x1, y0, z1]])}" fill="${shadeHex(b.color, 0.58)}" stroke="${shadeHex(b.color, 0.42)}" stroke-width="0.7"/>`
    );
    body.push(
      `<polygon points="${pts([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]])}" fill="${shadeHex(b.color, 1.06)}" stroke="${shadeHex(b.color, 0.55)}" stroke-width="0.7"/>`
    );
    if (b.type === "stage" || b.type === "foh_desk" || b.type === "foh") {
      const [tx, ty] = P((x0 + x1) / 2, (y0 + y1) / 2, z1);
      body.push(
        `<text x="${n(tx)}" y="${n(ty - 5)}" text-anchor="middle" font-family="Arial" font-size="8.5" font-weight="700" fill="${INK}" style="paint-order:stroke;stroke:${PAPER};stroke-width:3px;stroke-linejoin:round">${esc(b.type === "stage" ? "MAIN STAGE" : "FOH")}</text>`
      );
    }
    body.push(`</g>`);
  }

  // Dimension callouts on the projected floor axes.
  const dimLabel = (x: number, y: number, text: string, anchor = "middle") =>
    `<text x="${n(x)}" y="${n(y)}" text-anchor="${anchor}" font-family="Arial" font-size="9" font-weight="700" fill="${MUTED}" style="paint-order:stroke;stroke:${PAPER};stroke-width:3px;stroke-linejoin:round">${esc(text)}</text>`;
  const wMid = P(W / 2, 0, 0);
  const lMid = P(0, L / 2, 0);
  body.push(dimLabel(wMid[0], wMid[1] + 16, `W ${n(W)} m`));
  body.push(dimLabel(lMid[0] - 12, lMid[1] + 12, `L ${n(L)} m`));
  const apex = P(0, 0, maxZ);
  body.push(dimLabel(apex[0] - 8, apex[1] - 6, `H ${n(maxZ)} m`, "end"));

  // Legend in right column
  const lx = 1002;
  const ly = 132;
  body.push(`<rect x="${lx}" y="${ly}" width="152" height="${Math.min(300, 70 + layerCounts(plan).length * 17)}" rx="6" fill="#fffdf8" stroke="#d8cdbc" stroke-width="0.8"/>`);
  body.push(`<text x="${lx + 12}" y="${ly + 20}" font-family="Arial" font-size="8.5" font-weight="700" letter-spacing="1" fill="${MUTED}">LAYER LEGEND</text>`);
  layerCounts(plan)
    .slice(0, 9)
    .forEach((item, index) => {
      const y = ly + 38 + index * 17;
      body.push(`<rect x="${lx + 12}" y="${y - 9}" width="10" height="10" rx="2" fill="${layerColor(item.layer)}" fill-opacity="0.55" stroke="${layerColor(item.layer)}" stroke-width="1"/>`);
      body.push(`<text x="${lx + 29}" y="${y}" font-family="Arial" font-size="9.5" fill="${INK}">${esc(LAYER_LABEL[item.layer] || item.layer)} (${item.count})</text>`);
    });
  body.push(
    `<text x="${lx + 12}" y="${ly + Math.min(300, 70 + layerCounts(plan).length * 17) + 20}" font-family="Arial" font-size="8" fill="${MUTED}">Isometric projection (not perspective).</text>`
  );
  body.push(
    `<text x="${lx + 12}" y="${ly + Math.min(300, 70 + layerCounts(plan).length * 17) + 33}" font-family="Arial" font-size="8" fill="${MUTED}">Heights: floor 0.00 m · max ${n(maxZ)} m.</text>`
  );
  body.push(
    `<text x="${lx + 12}" y="${ly + Math.min(300, 70 + layerCounts(plan).length * 17) + 46}" font-family="Arial" font-size="8" fill="${MUTED}">Verify against site dimensions.</text>`
  );
  return exportSvg(width, height, body.join("\n"), prefix, suffix);
}

export interface DrawingSet {
  top: string;
  front: string;
  side: string;
  iso: string;
}

export function buildDrawingSet(plan: DesignPlan): DrawingSet {
  return {
    top: buildTopPlanSvg(plan),
    front: elevationSvg(plan, "front"),
    side: elevationSvg(plan, "side"),
    iso: buildIsometricSvg(plan),
  };
}

export function downloadSvgFile(filename: string, svg: string): void {
  if (typeof window === "undefined") return;
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
