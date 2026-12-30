import type { DesignObject, DesignPlan, Layer } from "./types";
import { footprintOfObject } from "./validation";
import { spaceCentroid } from "./roomOutline";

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

function metadataHeader(plan: DesignPlan): string[] {
  return [
    `v${plan.version} / r${plan.revision}`,
    `${plan.guestCount} guests`,
    `${plan.seatedCapacity} seats planned`,
    plan.room.openSky ? "Open sky" : `Ceiling ${n(plan.room.ceilingHeightM ?? 0)} m`,
  ];
}

function sheetFrame(
  width: number,
  height: number,
  title: string,
  subtitle: string,
  plan: DesignPlan
): { prefix: string; suffix: string } {
  const meta = metadataHeader(plan);
  const prefix = `
  <rect x="0" y="0" width="${width}" height="${height}" fill="${PAPER}"/>
  <rect x="18" y="18" width="${width - 36}" height="${height - 36}" fill="none" stroke="${INK}" stroke-width="1.6"/>
  <rect x="24" y="24" width="${width - 48}" height="${height - 48}" fill="none" stroke="#c9bda9" stroke-width="0.8"/>
  <text x="46" y="58" font-family="Georgia, 'Times New Roman', serif" font-size="22" font-weight="700" fill="${INK}">${esc(title)}</text>
  <text x="46" y="78" font-family="Arial, Helvetica, sans-serif" font-size="11" fill="${MUTED}">${esc(subtitle)}</text>
  <text x="${width - 46}" y="58" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="12" font-weight="700" letter-spacing="2" fill="${INK}">EVENTALOGY</text>
  <text x="${width - 46}" y="77" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="10" fill="${MUTED}">3D Event Studio · 2D drawing</text>
  <line x1="46" y1="92" x2="${width - 46}" y2="92" stroke="${INK}" stroke-width="1"/>
  <line x1="46" y1="${height - 88}" x2="${width - 46}" y2="${height - 88}" stroke="${INK}" stroke-width="1"/>
  <text x="46" y="${height - 64}" font-family="Arial, Helvetica, sans-serif" font-size="11" font-weight="700" fill="${INK}">${esc(plan.eventTitle || "Event plan")} · ${esc(plan.eventTypeLabel || "Event")} · ${esc(plan.layoutMode)}</text>
  <text x="46" y="${height - 47}" font-family="Arial, Helvetica, sans-serif" font-size="10" fill="${MUTED}">${esc(meta.join(" · "))} · Room ${n(plan.room.widthM)} m × ${n(plan.room.lengthM)} m</text>
  <text x="46" y="${height - 31}" font-family="Arial, Helvetica, sans-serif" font-size="9" fill="#8b2f2f">Preliminary planning drawing only — verify dimensions, exits, clearances and structure on site before use.</text>`;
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
  return `
  <line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${MUTED}" stroke-width="1"/>
  <line x1="${n(x1)}" y1="${n(y1 - 5)}" x2="${n(x1)}" y2="${n(y1 + 5)}" stroke="${MUTED}" stroke-width="1"/>
  <line x1="${n(x2)}" y1="${n(y2 - 5)}" x2="${n(x2)}" y2="${n(y2 + 5)}" stroke="${MUTED}" stroke-width="1"/>
  <text x="${n(tx)}" y="${n(ty)}" text-anchor="${horizontal ? "middle" : "end"}" ${horizontal ? "" : `transform="rotate(-90 ${n(tx)} ${n(ty)})"`} font-family="Arial, Helvetica, sans-serif" font-size="11" font-weight="700" fill="${INK}">${esc(label)}</text>`;
}

export function buildTopPlanSvg(plan: DesignPlan): string {
  const width = 1200;
  const height = 820;
  const W = plan.room.widthM;
  const L = plan.room.lengthM;
  const padLeft = 95;
  const padRight = 70;
  const padTop = 130;
  const padBottom = 130;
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
    plan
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
        }</text>`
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
      `<text x="${n(tx)}" y="${n(ty)}" text-anchor="${exit.wall === "east" ? "start" : exit.wall === "west" ? "end" : "middle"}" font-family="Arial" font-size="9" font-weight="700" fill="#14704a">EXIT</text>`
    );
  }

  // Dimensions
  body.push(dimLine(px(0), py(0) - 26, px(W), py(0) - 26, `${n(W)} m`));
  body.push(
    `<g transform="translate(${n(px(0) - 34)} ${n(py(L))}) rotate(-90)">${dimLine(0, 0, drawL, 0, `${n(L)} m`)}</g>`
  );

  // North arrow + legend on the right of the top area
  body.push(
    `<g transform="translate(${n(ox + drawW + 22)} ${n(py(0) + 4)})">
      <polygon points="0,22 7,0 14,22 7,17" fill="${INK}"/>
      <text x="7" y="36" text-anchor="middle" font-family="Arial" font-size="10" font-weight="700" fill="${INK}">N</text>
    </g>`
  );
  return exportSvg(width, height, body.join("\n"), prefix, suffix);
}

function elevationSvg(plan: DesignPlan, mode: "front" | "side"): string {
  const width = 1200;
  const height = 760;
  const isFront = mode === "front";
  const axisLength = isFront ? plan.room.widthM : plan.room.lengthM;
  const maxObjHeight = Math.max(1.5, ...plan.objects.map((o) => o.heightM ?? 1));
  const ceilingH = plan.room.openSky ? Math.max(4.2, maxObjHeight + 0.7) : Math.max(3.2, plan.room.ceilingHeightM ?? 4.5);
  const worldH = Math.max(ceilingH, maxObjHeight);
  const padLeft = 95;
  const padRight = 70;
  const padTop = 130;
  const padBottom = 130;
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
    plan
  );
  const body: string[] = [];

  // Floor + reference height lines
  body.push(`<line x1="${n(px(0) - 16)}" y1="${n(floorY)}" x2="${n(px(axisLength) + 16)}" y2="${n(floorY)}" stroke="${INK}" stroke-width="3"/>`);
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
  const fx = px(isFront ? 0.55 : 0.55);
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

  // Dimension line along the top
  body.push(dimLine(px(0), py(worldH) - 24, px(axisLength), py(worldH) - 24, `${n(axisLength)} m`));
  return exportSvg(width, height, body.join("\n"), prefix, suffix);
}

export interface DrawingSet {
  top: string;
  front: string;
  side: string;
}

export function buildDrawingSet(plan: DesignPlan): DrawingSet {
  return {
    top: buildTopPlanSvg(plan),
    front: elevationSvg(plan, "front"),
    side: elevationSvg(plan, "side"),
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
