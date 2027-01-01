"use client";

import { forwardRef, useCallback, useId, useImperativeHandle, useMemo, useRef, useState } from "react";
import type { DesignObject, DesignPlan, Layer } from "@/components/wedding3d/types";
import {
  planStats,
  snapToGrid,
  validatePlacement,
  validatePlanClearances,
} from "@/components/wedding3d/validation";

export interface PlanCanvasHandle {
  clientToWorld: (clientX: number, clientY: number) => { x: number; y: number } | null;
}

export interface CanvasDragPreview {
  objectId: string;
  x: number;
  y: number;
  valid: boolean;
  message: string;
}

export interface CanvasDropGhost {
  label: string;
  x: number;
  y: number;
  width: number;
  depth: number;
  valid: boolean;
  message?: string;
}

interface PlanCanvasProps {
  plan: DesignPlan;
  selectedId?: string | null;
  interactive?: boolean;
  onSelectObject?: (id: string | null) => void;
  onMovePreview?: (info: CanvasDragPreview | null) => void;
  onCommitMove?: (objectId: string, x: number, y: number) => void;
  dropGhost?: CanvasDropGhost | null;
  className?: string;
  showLegend?: boolean;
}

export const LAYER_COLOR: Record<Layer, string> = {
  stage: "#a78bfa",
  seating: "#fb923c",
  foh: "#22d3ee",
  circulation: "#60a5fa",
  decor: "#f472b6",
  catering: "#fbbf24",
  equipment: "#34d399",
  power: "#f87171",
  rigging: "#c4a484",
  annotation: "#94a3b8",
};

export const LAYER_LABEL: Record<Layer, string> = {
  stage: "Stage",
  seating: "Seating",
  foh: "Entry / FOH",
  circulation: "Circulation",
  decor: "Decor / Structure",
  catering: "Catering",
  equipment: "AV / Equipment",
  power: "Power",
  rigging: "Rigging",
  annotation: "Notes",
};

interface DragState {
  objectId: string;
  pointerId: number;
  offsetX: number;
  offsetY: number;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  valid: boolean;
  message: string;
  moved: boolean;
}

function layerColor(layer: Layer): string {
  return LAYER_COLOR[layer] || "#94a3b8";
}

function truncateLabel(label: string, maxChars: number): string {
  const clean = String(label || "").replace(/\s+/g, " ").trim();
  return clean.length > maxChars ? `${clean.slice(0, Math.max(1, maxChars - 1))}…` : clean;
}

/** Effective object type: catalog components map to their backend geometry kind. */
function objectType(obj: DesignObject): string {
  const raw = String(obj.type || "");
  if (obj.metadata?.catalogComponentId || raw.startsWith("catalog_")) {
    const kind = String(obj.metadata?.catalogKind || raw.replace(/^catalog_/, "")).toLowerCase();
    return kind || "box";
  }
  return raw;
}

function isStageLike(obj: DesignObject): boolean {
  const t = objectType(obj);
  if (/extension|ramp|step|backdrop|riser/.test(t)) return false;
  return (
    t === "stage" ||
    t.startsWith("stage_") ||
    t === "mandap" ||
    t === "podium" ||
    t === "runway"
  );
}

function isTentLike(obj: DesignObject): boolean {
  return /tent|shamiana|pagoda|marquee|hangar|canopy/.test(objectType(obj));
}

function isTrussLike(obj: DesignObject): boolean {
  return /truss|lighting_bar|goalpost|roof/.test(objectType(obj));
}

function isTableLike(obj: DesignObject): boolean {
  const t = objectType(obj);
  return /table/.test(t) && !/backdrop|cake|gift/.test(t);
}

/** Extra plan symbols drawn inside each object footprint (parametric, original). */
function ObjectGlyph({
  obj,
  w,
  h,
  color,
  stroke,
}: {
  obj: DesignObject;
  w: number;
  h: number;
  color: string;
  stroke: string;
}) {
  const type = objectType(obj);
  const sw = 0.8;
  const isCatalog =
    Boolean(obj.metadata?.catalogComponentId) || String(obj.type || "").startsWith("catalog_");
  if (isStageLike(obj)) {
    return (
      <g pointerEvents="none">
        <line x1={-w / 2} y1={h / 2} x2={w / 2} y2={h / 2} stroke="#f4d48c" strokeWidth={2.2} vectorEffect="non-scaling-stroke" />
        <line x1={-w / 2 + 0.15} y1={-h / 2 + 0.12} x2={w / 2 - 0.15} y2={-h / 2 + 0.12} stroke={stroke} strokeWidth={sw} opacity={0.5} vectorEffect="non-scaling-stroke" />
        <line x1={0} y1={h / 2} x2={0} y2={h / 2 - Math.min(0.5, h * 0.25)} stroke="#f4d48c" strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
      </g>
    );
  }
  if (type === "dance_floor") {
    return (
      <g pointerEvents="none" opacity={0.55}>
        <rect x={-w / 2 + 0.12} y={-h / 2 + 0.12} width={Math.max(0, w - 0.24)} height={Math.max(0, h - 0.24)} fill="none" stroke={stroke} strokeWidth={sw} strokeDasharray="3 2" vectorEffect="non-scaling-stroke" />
        <line x1={-w / 2} y1={-h / 2} x2={w / 2} y2={h / 2} stroke={stroke} strokeWidth={0.6} vectorEffect="non-scaling-stroke" />
        <line x1={-w / 2} y1={h / 2} x2={w / 2} y2={-h / 2} stroke={stroke} strokeWidth={0.6} vectorEffect="non-scaling-stroke" />
      </g>
    );
  }
  if (isTentLike(obj)) {
    return (
      <g pointerEvents="none">
        <line x1={-w / 2} y1={-h / 2} x2={w / 2} y2={h / 2} stroke={stroke} strokeWidth={sw} strokeDasharray="5 3" opacity={0.6} vectorEffect="non-scaling-stroke" />
        <line x1={w / 2} y1={-h / 2} x2={-w / 2} y2={h / 2} stroke={stroke} strokeWidth={sw} strokeDasharray="5 3" opacity={0.6} vectorEffect="non-scaling-stroke" />
        {[
          [-w / 2, -h / 2],
          [w / 2, -h / 2],
          [-w / 2, h / 2],
          [w / 2, h / 2],
        ].map(([cx, cy], i) => (
          <rect key={i} x={cx - 0.12} y={cy - 0.12} width={0.24} height={0.24} fill={stroke} opacity={0.85} />
        ))}
      </g>
    );
  }
  if (isTrussLike(obj)) {
    return (
      <g pointerEvents="none" opacity={0.8}>
        <line x1={-w / 2} y1={-h / 2} x2={w / 2} y2={h / 2} stroke={stroke} strokeWidth={sw} vectorEffect="non-scaling-stroke" />
        <line x1={-w / 2} y1={h / 2} x2={w / 2} y2={-h / 2} stroke={stroke} strokeWidth={sw} vectorEffect="non-scaling-stroke" />
        <line x1={-w / 2} y1={0} x2={w / 2} y2={0} stroke={stroke} strokeWidth={sw} opacity={0.6} vectorEffect="non-scaling-stroke" />
      </g>
    );
  }
  if (
    type === "buffet_counter" ||
    type === "bar_counter" ||
    type === "live_counter" ||
    type === "food_stall" ||
    type === "counter" ||
    type === "bar" ||
    type === "buffet" ||
    type === "registration_desk"
  ) {
    return (
      <g pointerEvents="none">
        <line x1={-w / 2 + 0.1} y1={h / 2 - 0.12} x2={w / 2 - 0.1} y2={h / 2 - 0.12} stroke="rgba(0,0,0,0.5)" strokeWidth={sw} strokeDasharray="2 1.5" vectorEffect="non-scaling-stroke" />
        <line x1={-w / 2} y1={-h / 2} x2={w / 2} y2={-h / 2} stroke={stroke} strokeWidth={sw + 0.6} vectorEffect="non-scaling-stroke" />
      </g>
    );
  }
  if (type === "barricade") {
    return (
      <g pointerEvents="none" opacity={0.7}>
        {[-0.3, -0.1, 0.1, 0.3].map((f, i) => (
          <line key={i} x1={w * f} y1={-h / 2} x2={w * f + w * 0.08} y2={h / 2} stroke={stroke} strokeWidth={sw} vectorEffect="non-scaling-stroke" />
        ))}
      </g>
    );
  }
  if (type === "sfx_zone" || type === "sfx") {
    return (
      <g pointerEvents="none">
        <rect x={-w / 2 + 0.08} y={-h / 2 + 0.08} width={Math.max(0, w - 0.16)} height={Math.max(0, h - 0.16)} fill="none" stroke={stroke} strokeWidth={sw} strokeDasharray="2 2" vectorEffect="non-scaling-stroke" />
        <circle cx={0} cy={0} r={Math.min(w, h) * 0.16} fill="none" stroke={stroke} strokeWidth={sw} vectorEffect="non-scaling-stroke" />
      </g>
    );
  }
  if (type === "walkway_carpet") {
    return (
      <line x1={0} y1={-h / 2 + 0.1} x2={0} y2={h / 2 - 0.1} stroke={stroke} strokeWidth={sw} strokeDasharray="3 2" vectorEffect="non-scaling-stroke" />
    );
  }
  if (type === "led_wall" || type === "staging_truss_led_wall" || type === "screen") {
    return (
      <g pointerEvents="none">
        <line x1={-w / 2 + 0.12} y1={-h / 2} x2={-w / 2 + 0.12} y2={h / 2} stroke="#f4d48c" strokeWidth={sw} vectorEffect="non-scaling-stroke" />
        <line x1={w / 2 - 0.12} y1={-h / 2} x2={w / 2 - 0.12} y2={h / 2} stroke="#f4d48c" strokeWidth={sw} vectorEffect="non-scaling-stroke" />
      </g>
    );
  }
  if (isTableLike(obj) && obj.shape === "circle") {
    const ringR = Math.min(w, h) * 0.34;
    return (
      <g pointerEvents="none" opacity={0.6}>
        <ellipse cx={0} cy={0} rx={ringR} ry={ringR} fill="none" stroke={stroke} strokeWidth={sw} vectorEffect="non-scaling-stroke" />
        <line x1={-ringR} y1={0} x2={ringR} y2={0} stroke={stroke} strokeWidth={0.6} vectorEffect="non-scaling-stroke" />
      </g>
    );
  }
  if (type === "banquet_straight_table" || type === "classroom_table" || type === "rect_table" || type === "table") {
    return (
      <g pointerEvents="none" opacity={0.6}>
        <line x1={-w / 2 + 0.1} y1={-h / 2 + 0.1} x2={w / 2 - 0.1} y2={-h / 2 + 0.1} stroke={stroke} strokeWidth={sw} vectorEffect="non-scaling-stroke" />
        <line x1={-w / 2 + 0.1} y1={h / 2 - 0.1} x2={w / 2 - 0.1} y2={h / 2 - 0.1} stroke={stroke} strokeWidth={sw} vectorEffect="non-scaling-stroke" />
      </g>
    );
  }
  if (/generator|distro|fuel_bund|cable_ramp/.test(type)) {
    return (
      <line x1={-w / 2} y1={-h / 2} x2={w / 2} y2={h / 2} stroke={stroke} strokeWidth={sw} strokeDasharray="2 1.5" vectorEffect="non-scaling-stroke" />
    );
  }
  if (/toilet|handwash/.test(type)) {
    return (
      <rect x={-w * 0.25} y={-h * 0.25} width={w * 0.5} height={h * 0.5} fill="none" stroke={stroke} strokeWidth={sw} vectorEffect="non-scaling-stroke" />
    );
  }
  if (/chair_row|chiavari_row|banquet_chair_row|^chair$|^stool$|^sofa$/.test(type)) {
    return (
      <g pointerEvents="none" opacity={0.65}>
        {[-0.3, -0.1, 0.1, 0.3].map((f, i) => (
          <line key={i} x1={w * f} y1={-h / 2} x2={w * f} y2={-h / 2 + h * 0.35} stroke={stroke} strokeWidth={sw} vectorEffect="non-scaling-stroke" />
        ))}
      </g>
    );
  }
  if (type === "standing_area") {
    return (
      <rect x={-w / 2 + 0.1} y={-h / 2 + 0.1} width={Math.max(0, w - 0.2)} height={Math.max(0, h - 0.2)} fill="none" stroke={stroke} strokeWidth={sw} strokeDasharray="2 2" vectorEffect="non-scaling-stroke" />
    );
  }
  if (type === "chandelier") {
    return (
      <g pointerEvents="none" opacity={0.7}>
        <circle cx={0} cy={0} r={Math.min(w, h) * 0.18} fill="none" stroke={stroke} strokeWidth={sw} vectorEffect="non-scaling-stroke" />
        <line x1={-w / 2} y1={0} x2={w / 2} y2={0} stroke={stroke} strokeWidth={0.5} vectorEffect="non-scaling-stroke" />
        <line x1={0} y1={-h / 2} x2={0} y2={h / 2} stroke={stroke} strokeWidth={0.5} vectorEffect="non-scaling-stroke" />
      </g>
    );
  }
  if (/backdrop|^panel$|^signage$/.test(type)) {
    return (
      <line x1={-w / 2} y1={0} x2={w / 2} y2={0} stroke="#f4d48c" strokeWidth={sw + 0.5} opacity={0.75} vectorEffect="non-scaling-stroke" />
    );
  }
  if (type === "arch" || type === "entry_gate" || type === "security_gate") {
    return (
      <g pointerEvents="none" opacity={0.7}>
        <line x1={-w * 0.38} y1={-h / 2} x2={-w * 0.38} y2={h / 2} stroke={stroke} strokeWidth={sw} vectorEffect="non-scaling-stroke" />
        <line x1={w * 0.38} y1={-h / 2} x2={w * 0.38} y2={h / 2} stroke={stroke} strokeWidth={sw} vectorEffect="non-scaling-stroke" />
        <line x1={-w * 0.38} y1={-h / 2} x2={w * 0.38} y2={-h / 2} stroke={stroke} strokeWidth={sw} vectorEffect="non-scaling-stroke" />
      </g>
    );
  }
  if (type === "floral" || type === "centerpiece" || type === "planter") {
    const cr = Math.min(w, h) * 0.22;
    return (
      <g pointerEvents="none" opacity={0.75}>
        <circle cx={0} cy={0} r={cr} fill="none" stroke={stroke} strokeWidth={sw} vectorEffect="non-scaling-stroke" />
        <circle cx={cr * 0.55} cy={-cr * 0.3} r={cr * 0.55} fill="none" stroke={stroke} strokeWidth={sw} vectorEffect="non-scaling-stroke" />
        <circle cx={-cr * 0.5} cy={cr * 0.25} r={cr * 0.45} fill="none" stroke={stroke} strokeWidth={sw} vectorEffect="non-scaling-stroke" />
      </g>
    );
  }
  if (type === "speaker" || type === "line_array" || type === "subwoofer" || type === "monitor") {
    return (
      <g pointerEvents="none" opacity={0.75}>
        <circle cx={0} cy={0} r={Math.min(w, h) * 0.22} fill="none" stroke={stroke} strokeWidth={sw} vectorEffect="non-scaling-stroke" />
        <line x1={-w * 0.2} y1={0} x2={w * 0.2} y2={0} stroke={stroke} strokeWidth={sw} vectorEffect="non-scaling-stroke" />
      </g>
    );
  }
  if (/^(light|moving_head|followspot|blinder)$/.test(type)) {
    return (
      <g pointerEvents="none" opacity={0.75}>
        <circle cx={0} cy={0} r={Math.min(w, h) * 0.16} fill="none" stroke="#f4d48c" strokeWidth={sw} vectorEffect="non-scaling-stroke" />
        <line x1={-w * 0.28} y1={0} x2={w * 0.28} y2={0} stroke="#f4d48c" strokeWidth={0.6} vectorEffect="non-scaling-stroke" />
        <line x1={0} y1={-h * 0.28} x2={0} y2={h * 0.28} stroke="#f4d48c" strokeWidth={0.6} vectorEffect="non-scaling-stroke" />
      </g>
    );
  }
  if (type === "steps" || type === "ramp") {
    return (
      <g pointerEvents="none" opacity={0.65}>
        {[-0.25, 0, 0.25].map((f, i) => (
          <line key={i} x1={-w / 2 + 0.08} y1={h * f} x2={w / 2 - 0.08} y2={h * f} stroke={stroke} strokeWidth={sw} vectorEffect="non-scaling-stroke" />
        ))}
      </g>
    );
  }
  if (type === "bar" || type === "counter" || type === "buffet") {
    return (
      <line x1={-w / 2 + 0.08} y1={h / 2 - 0.1} x2={w / 2 - 0.08} y2={h / 2 - 0.1} stroke={stroke} strokeWidth={sw} strokeDasharray="2 1.5" vectorEffect="non-scaling-stroke" />
    );
  }
  if (isCatalog) {
    return (
      <g pointerEvents="none" opacity={0.45}>
        <line x1={-w / 2 + 0.08} y1={-h / 2 + 0.08} x2={w / 2 - 0.08} y2={h / 2 - 0.08} stroke={stroke} strokeWidth={0.6} vectorEffect="non-scaling-stroke" />
        <line x1={-w / 2 + 0.08} y1={h / 2 - 0.08} x2={w / 2 - 0.08} y2={-h / 2 + 0.08} stroke={stroke} strokeWidth={0.6} vectorEffect="non-scaling-stroke" />
      </g>
    );
  }
  return null;
}

const PlanCanvas = forwardRef<PlanCanvasHandle, PlanCanvasProps>(function PlanCanvas(
  {
    plan,
    selectedId = null,
    interactive = false,
    onSelectObject,
    onMovePreview,
    onCommitMove,
    dropGhost = null,
    className,
    showLegend = true,
  },
  ref
) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const rawId = useId();
  const gridPatternId = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const [dragState, setDragState] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  dragRef.current = dragState;

  const W = Math.max(1, Number(plan.room.widthM) || 10);
  const L = Math.max(1, Number(plan.room.lengthM) || 10);
  const unit = Math.max(W, L);
  const pad = unit * 0.055;
  const leftPad = Math.max(pad, unit * 0.075);
  const topPad = Math.max(pad, unit * 0.095);
  const bottomPad = showLegend ? Math.max(pad * 1.6, unit * 0.2) : pad;
  const fontSize = unit / 62;
  const gridStep = unit > 80 ? 5 : unit > 36 ? 2 : 1;

  const clientToWorld = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      const ctm = svg.getScreenCTM();
      if (!ctm) return null;
      try {
        const point = svg.createSVGPoint();
        point.x = clientX;
        point.y = clientY;
        const mapped = point.matrixTransform(ctm.inverse());
        return { x: mapped.x, y: mapped.y };
      } catch {
        return null;
      }
    },
    []
  );

  useImperativeHandle(ref, () => ({ clientToWorld }), [clientToWorld]);

  const gridLines = useMemo(() => {
    const lines: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    for (let x = gridStep; x < W - 0.001; x += gridStep) {
      lines.push({ x1: x, y1: 0, x2: x, y2: L });
    }
    for (let y = gridStep; y < L - 0.001; y += gridStep) {
      lines.push({ x1: 0, y1: y, x2: W, y2: y });
    }
    return lines;
  }, [W, L, gridStep]);

  const legend = useMemo(() => {
    const counts = new Map<Layer, number>();
    for (const obj of plan.objects || []) {
      counts.set(obj.layer, (counts.get(obj.layer) || 0) + 1);
    }
    const order: Layer[] = [
      "stage",
      "seating",
      "catering",
      "decor",
      "equipment",
      "rigging",
      "power",
      "foh",
      "circulation",
      "annotation",
    ];
    return order
      .filter((layer) => (counts.get(layer) || 0) > 0)
      .map((layer) => ({ layer, label: LAYER_LABEL[layer], count: counts.get(layer) || 0 }));
  }, [plan.objects]);

  const clearanceIssues = useMemo(() => validatePlanClearances(plan), [plan]);
  const stats = useMemo(
    () => ({
      seats: plan.seatedCapacity || planStats(plan).seats,
      errors: (plan.validation?.errorCount ?? 0) + clearanceIssues.filter((i) => i.severity === "error").length,
      warnings:
        (plan.validation?.warningCount ?? 0) + clearanceIssues.filter((i) => i.severity === "warning").length,
    }),
    [plan, clearanceIssues]
  );

  const customSpaces =
    plan.room.shape === "custom" && Array.isArray(plan.room.spaces) ? plan.room.spaces : [];
  const notch = plan.room.shape === "l_shape" ? plan.room.notch : undefined;
  const gridStepLabel = gridStep >= 5 ? "5 m" : gridStep >= 2 ? "2 m" : "1 m";

  const handleBackgroundPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!interactive) return;
    const target = event.target as SVGElement;
    if (target.getAttribute("data-object-hit") === "1") return;
    if (onSelectObject) onSelectObject(null);
  };

  const handleObjectPointerDown = (
    event: React.PointerEvent<SVGGElement>,
    obj: DesignObject
  ) => {
    if (!interactive) return;
    event.stopPropagation();
    if (onSelectObject) onSelectObject(obj.id);
    if (obj.locked || !onCommitMove) return;
    const point = clientToWorld(event.clientX, event.clientY);
    if (!point) return;
    event.preventDefault();
    const svg = svgRef.current;
    try {
      svg?.setPointerCapture(event.pointerId);
    } catch {
      // ignore capture errors
    }
    const next: DragState = {
      objectId: obj.id,
      pointerId: event.pointerId,
      offsetX: obj.x - point.x,
      offsetY: obj.y - point.y,
      startX: obj.x,
      startY: obj.y,
      currentX: obj.x,
      currentY: obj.y,
      valid: true,
      message: "",
      moved: false,
    };
    setDragState(next);
    dragRef.current = next;
  };

  const handleSvgPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const obj = plan.objects.find((o) => o.id === drag.objectId);
    if (!obj) return;
    const point = clientToWorld(event.clientX, event.clientY);
    if (!point) return;
    event.preventDefault();
    const nextX = snapToGrid(point.x + drag.offsetX);
    const nextY = snapToGrid(point.y + drag.offsetY);
    const candidate: DesignObject = { ...obj, x: nextX, y: nextY };
    const check = validatePlacement(plan, candidate, { ignoreId: obj.id });
    const moved = drag.moved || Math.hypot(nextX - drag.startX, nextY - drag.startY) > 0.01;
    const next: DragState = {
      ...drag,
      currentX: nextX,
      currentY: nextY,
      valid: check.ok,
      message: check.message,
      moved,
    };
    dragRef.current = next;
    setDragState(next);
    onMovePreview?.({
      objectId: obj.id,
      x: nextX,
      y: nextY,
      valid: check.ok,
      message: check.message,
    });
  };

  const finishDrag = (event: React.PointerEvent<SVGSVGElement>, cancelled: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragState(null);
    try {
      svgRef.current?.releasePointerCapture(event.pointerId);
    } catch {
      // ignore
    }
    onMovePreview?.(null);
    if (!cancelled && drag.moved && drag.valid) {
      onCommitMove?.(drag.objectId, drag.currentX, drag.currentY);
    }
  };

  const legendRowHeight = fontSize * 1.35;
  const legendStartY = L + pad * 0.4 + fontSize * 3.1;
  const legendColumns = legend.length > 4 ? 2 : 1;
  const perColumn = Math.max(1, Math.ceil(legend.length / legendColumns));
  const legendWidth = Math.max(unit * 0.26, 6.5);
  const legendX = W - legendWidth - pad * 0.1;

  return (
    <div className={className || "h-full w-full"}>
      <svg
        ref={svgRef}
        viewBox={`${-leftPad} ${-topPad} ${W + leftPad + pad} ${L + topPad + bottomPad}`}
        preserveAspectRatio="xMidYMid meet"
        className={`block h-full w-full touch-none select-none ${interactive ? "cursor-default" : ""}`}
        role="img"
        aria-label={`${plan.eventTitle || "Event"} 2D floor plan with ${plan.objects.length} objects`}
        onPointerDown={handleBackgroundPointerDown}
        onPointerMove={handleSvgPointerMove}
        onPointerUp={(event) => finishDrag(event, false)}
        onPointerCancel={(event) => finishDrag(event, true)}
      >
        <defs>
          <pattern id={`grid-${gridPatternId}`} width="1" height="1" patternUnits="userSpaceOnUse">
            <path d="M 1 0 L 0 0 0 1" fill="none" stroke="#2a231a" strokeWidth="0.02" />
          </pattern>
        </defs>

        <rect
          x={-leftPad}
          y={-topPad}
          width={W + leftPad + pad}
          height={L + topPad + bottomPad}
          fill="#0d0b09"
          data-object-hit="0"
        />

        {/* Floor outline */}
        {customSpaces.length > 0 ? (
          customSpaces.map((space) => {
            const points = space.points.map((p) => `${p.x},${p.y}`).join(" ");
            const isOutdoor = space.kind === "outdoor";
            return (
              <g key={space.id}>
                {space.points.length >= 3 && (
                  <polygon
                    points={points}
                    fill={isOutdoor ? "rgba(134,239,172,0.10)" : "rgba(214,178,94,0.10)"}
                    stroke={isOutdoor ? "#4f9c6a" : "#c9a24f"}
                    strokeWidth={isOutdoor ? 1.6 : 2.4}
                    strokeDasharray={isOutdoor ? "6 4" : undefined}
                    vectorEffect="non-scaling-stroke"
                    strokeLinejoin="round"
                  />
                )}
                <polygon
                  points={points}
                  fill={`url(#grid-${gridPatternId})`}
                  opacity={0.55}
                  pointerEvents="none"
                />
              </g>
            );
          })
        ) : notch && notch.widthM > 0 && notch.depthM > 0 ? (
          <g>
            <polygon
              points={`0,0 ${W - notch.widthM},0 ${W - notch.widthM},${notch.depthM} ${W},${notch.depthM} ${W},${L} 0,${L}`}
              fill="#14110d"
              stroke="#c9a24f"
              strokeWidth={2.4}
              vectorEffect="non-scaling-stroke"
            />
            <line
              x1={W - notch.widthM}
              y1={0}
              x2={W}
              y2={notch.depthM}
              stroke="#4a3c29"
              strokeWidth={1}
              strokeDasharray="4 4"
              vectorEffect="non-scaling-stroke"
            />
          </g>
        ) : (
          <rect
            x={0}
            y={0}
            width={W}
            height={L}
            fill="#14110d"
            stroke="#c9a24f"
            strokeWidth={2.4}
            vectorEffect="non-scaling-stroke"
          />
        )}

        {/* Grid */}
        <g pointerEvents="none" opacity={0.65}>
          {gridLines.map((line, index) => (
            <line
              key={index}
              x1={line.x1}
              y1={line.y1}
              x2={line.x2}
              y2={line.y2}
              stroke="#2b241b"
              strokeWidth={0.8}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </g>

        {/* Aisles */}
        <g pointerEvents="none">
          {plan.aisles?.map((aisle) => (
            <g key={aisle.id}>
              <rect
                x={aisle.x}
                y={aisle.y}
                width={aisle.width}
                height={aisle.depth}
                fill="rgba(59,130,246,0.12)"
                stroke="#3b82f6"
                strokeWidth={1}
                strokeDasharray="4 3"
                vectorEffect="non-scaling-stroke"
              />
              <text
                x={aisle.x + aisle.width / 2}
                y={aisle.y + aisle.depth / 2}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={fontSize * 0.78}
                fill="#93c5fd"
              >
                {truncateLabel(
                  `${aisle.label || "Aisle"}${aisle.widthM ? ` · ${Math.round(aisle.widthM * 10) / 10}m` : ""}`,
                  24
                )}
              </text>
            </g>
          ))}
        </g>

        {/* Exits + clearance zones */}
        <g pointerEvents="none">
          {plan.exits?.map((exit) => (
            <g key={exit.id}>
              <rect
                x={exit.clearanceZone.x}
                y={exit.clearanceZone.y}
                width={exit.clearanceZone.width}
                height={exit.clearanceZone.depth}
                fill="rgba(248,113,113,0.10)"
                stroke="#f87171"
                strokeWidth={1}
                strokeDasharray="3 3"
                vectorEffect="non-scaling-stroke"
              />
              <text
                x={exit.clearanceZone.x + exit.clearanceZone.width / 2}
                y={exit.clearanceZone.y + exit.clearanceZone.depth / 2}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={fontSize * 0.74}
                fontWeight={700}
                fill="#fca5a5"
              >
                {truncateLabel(exit.label || "Exit", 18)}
              </text>
            </g>
          ))}
        </g>

        {/* Drop ghost */}
        {dropGhost && (
          <g pointerEvents="none">
            <rect
              x={dropGhost.x - dropGhost.width / 2}
              y={dropGhost.y - dropGhost.depth / 2}
              width={dropGhost.width}
              height={dropGhost.depth}
              fill={dropGhost.valid ? "rgba(74,222,128,0.24)" : "rgba(248,113,113,0.24)"}
              stroke={dropGhost.valid ? "#4ade80" : "#f87171"}
              strokeWidth={2}
              strokeDasharray="5 3"
              vectorEffect="non-scaling-stroke"
            />
            <text
              x={dropGhost.x}
              y={dropGhost.y}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize={fontSize * 0.85}
              fontWeight={700}
              fill={dropGhost.valid ? "#bbf7d0" : "#fecaca"}
            >
              {truncateLabel(dropGhost.label, 18)}
            </text>
          </g>
        )}

        {/* Objects */}
        <g>
          {plan.objects.map((obj) => {
            const dragging = dragState?.objectId === obj.id;
            const previewX = dragging ? dragState!.currentX : obj.x;
            const previewY = dragging ? dragState!.currentY : obj.y;
            const invalid = dragging && !dragState!.valid;
            const color = layerColor(obj.layer);
            const selected = selectedId === obj.id;
            const strokeColor = invalid ? "#f87171" : dragging ? "#4ade80" : selected ? "#f4d48c" : color;
            const fill = invalid ? "rgba(248,113,113,0.25)" : color;
            const labelSize = Math.max(0.26, Math.min(fontSize, Math.min(obj.width, obj.depth) * 0.34));
            const maxChars = Math.max(4, Math.floor((Math.max(obj.width, obj.depth) * 1.15) / (labelSize * 0.56)));
            const label = truncateLabel(obj.label, maxChars);
            const isWallThin = Math.min(obj.width, obj.depth) < 0.5;
            return (
              <g
                key={obj.id}
                data-object-id={obj.id}
                data-object-hit="1"
                transform={`translate(${previewX} ${previewY}) rotate(${obj.rotation || 0})`}
                opacity={dragging ? 0.92 : 1}
                style={{ cursor: interactive ? (obj.locked ? "pointer" : dragging ? "grabbing" : "grab") : "default" }}
                onPointerDown={(event) => handleObjectPointerDown(event, obj)}
              >
                <title>
                  {obj.label} · {Math.round(obj.width * 100) / 100}m × {Math.round(obj.depth * 100) / 100}m
                  {obj.rotation ? ` · ${Math.round(obj.rotation)}°` : ""}
                  {obj.locked ? " · locked" : ""}
                </title>
                {obj.shape === "circle" ? (
                  <ellipse
                    cx={0}
                    cy={0}
                    rx={obj.width / 2}
                    ry={obj.depth / 2}
                    fill={fill}
                    fillOpacity={0.32}
                    stroke={strokeColor}
                    strokeWidth={selected || dragging ? 2.4 : 1.3}
                    vectorEffect="non-scaling-stroke"
                  />
                ) : (
                  <rect
                    x={-obj.width / 2}
                    y={-obj.depth / 2}
                    width={obj.width}
                    height={obj.depth}
                    rx={Math.min(0.25, Math.min(obj.width, obj.depth) * 0.08)}
                    fill={fill}
                    fillOpacity={0.32}
                    stroke={strokeColor}
                    strokeWidth={selected || dragging ? 2.4 : 1.3}
                    vectorEffect="non-scaling-stroke"
                  />
                )}
                {obj.shape === "circle" && (
                  <line
                    x1={-obj.width / 2}
                    y1={0}
                    x2={obj.width / 2}
                    y2={0}
                    stroke={strokeColor}
                    strokeWidth={0.8}
                    opacity={0.55}
                    vectorEffect="non-scaling-stroke"
                  />
                )}
                <ObjectGlyph obj={obj} w={obj.width} h={obj.depth} color={fill} stroke={strokeColor} />
                {!isWallThin && obj.width > 0.55 && obj.depth > 0.4 && (
                  <text
                    x={0}
                    y={0}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontSize={labelSize}
                    fontWeight={700}
                    fill="#f8f1e4"
                    pointerEvents="none"
                    style={{ paintOrder: "stroke", stroke: "#0d0b09", strokeWidth: labelSize * 0.32 }}
                  >
                    {label}
                  </text>
                )}
                {selected && !dragging && (
                  <circle
                    cx={0}
                    cy={0}
                    r={Math.max(0.08, unit / 260)}
                    fill="#f4d48c"
                    pointerEvents="none"
                  />
                )}
              </g>
            );
          })}
        </g>

        {/* Room dimension lines + orientation */}
        <g pointerEvents="none" stroke="#8f7f66" fill="#8f7f66">
          <line x1={0} y1={-topPad * 0.46} x2={W} y2={-topPad * 0.46} strokeWidth={0.9} vectorEffect="non-scaling-stroke" markerStart="" markerEnd="" />
          <line x1={0} y1={-topPad * 0.46 - topPad * 0.12} x2={0} y2={-topPad * 0.46 + topPad * 0.12} strokeWidth={0.9} vectorEffect="non-scaling-stroke" />
          <line x1={W} y1={-topPad * 0.46 - topPad * 0.12} x2={W} y2={-topPad * 0.46 + topPad * 0.12} strokeWidth={0.9} vectorEffect="non-scaling-stroke" />
          <text
            x={W / 2}
            y={-topPad * 0.58}
            textAnchor="middle"
            fontSize={fontSize * 0.86}
            fontWeight={700}
            fill="#e6cf9c"
            stroke="none"
          >
            {Math.round(W * 10) / 10} m
          </text>
          <line x1={-leftPad * 0.5} y1={0} x2={-leftPad * 0.5} y2={L} strokeWidth={0.9} vectorEffect="non-scaling-stroke" />
          <line x1={-leftPad * 0.5 - leftPad * 0.1} y1={0} x2={-leftPad * 0.5 + leftPad * 0.1} y2={0} strokeWidth={0.9} vectorEffect="non-scaling-stroke" />
          <line x1={-leftPad * 0.5 - leftPad * 0.1} y1={L} x2={-leftPad * 0.5 + leftPad * 0.1} y2={L} strokeWidth={0.9} vectorEffect="non-scaling-stroke" />
          <text
            x={-leftPad * 0.62}
            y={L / 2}
            textAnchor="middle"
            fontSize={fontSize * 0.86}
            fontWeight={700}
            fill="#e6cf9c"
            stroke="none"
            transform={`rotate(-90 ${-leftPad * 0.62} ${L / 2})`}
          >
            {Math.round(L * 10) / 10} m
          </text>
          <text
            x={0}
            y={-topPad * 0.86}
            fontSize={fontSize * 0.74}
            fontWeight={700}
            letterSpacing={1.2}
            fill="#8f7f66"
            stroke="none"
          >
            NORTH · STAGE SIDE
          </text>
          <text
            x={W}
            y={-topPad * 0.86}
            textAnchor="end"
            fontSize={fontSize * 0.72}
            fill="#7a6c58"
            stroke="none"
          >
            {plan.room.openSky ? "Open sky" : `Ceiling ${plan.room.ceilingHeightM ?? "—"}m`} · grid {gridStepLabel}
          </text>
        </g>

        {/* Title block, legend & counts */}
        {showLegend && (
          <g pointerEvents="none">
            <line
              x1={-leftPad * 0.55}
              y1={L + pad * 0.22}
              x2={W + pad * 0.35}
              y2={L + pad * 0.22}
              stroke="#3a3024"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
            <text
              x={0}
              y={L + pad * 0.4 + fontSize * 1.15}
              fontSize={fontSize * 1.02}
              fontWeight={800}
              fill="#f4eee2"
            >
              {truncateLabel(plan.eventTitle || "Event plan", 44)}
            </text>
            <text
              x={0}
              y={L + pad * 0.4 + fontSize * 2.35}
              fontSize={fontSize * 0.76}
              fill="#a99c88"
            >
              {W}m × {L}m · {plan.layoutMode} · {plan.guestCount} guests · {stats.seats} seats ·{" "}
              {plan.objects.length} items · v{plan.version}
            </text>
            <text
              x={0}
              y={L + pad * 0.4 + fontSize * 3.35}
              fontSize={fontSize * 0.7}
              fill={stats.errors > 0 ? "#fca5a5" : stats.warnings > 0 ? "#e6c27a" : "#8fe3b3"}
            >
              {stats.errors > 0
                ? `${stats.errors} layout issue${stats.errors === 1 ? "" : "s"} need attention`
                : stats.warnings > 0
                  ? `${stats.warnings} clearance check${stats.warnings === 1 ? "" : "s"} to review`
                  : "No layout issues detected · preliminary plan, verify on site"}
            </text>

            <text
              x={legendX}
              y={L + pad * 0.4 + fontSize * 1.05}
              fontSize={fontSize * 0.68}
              fontWeight={700}
              letterSpacing={0.8}
              fill="#8f7f66"
            >
              LEGEND · ITEM COUNTS
            </text>
            {legend.map((entry, index) => {
              const col = Math.floor(index / perColumn);
              const row = index % perColumn;
              const lx = legendX + col * (legendWidth / legendColumns);
              const ly = legendStartY + row * legendRowHeight;
              return (
                <g key={entry.layer}>
                  <rect
                    x={lx}
                    y={ly - fontSize * 0.62}
                    width={fontSize * 0.7}
                    height={fontSize * 0.7}
                    rx={fontSize * 0.14}
                    fill={layerColor(entry.layer)}
                    opacity={0.85}
                  />
                  <text x={lx + fontSize * 1.0} y={ly} fontSize={fontSize * 0.74} fill="#c7b89f">
                    {entry.label} ({entry.count})
                  </text>
                </g>
              );
            })}
            {legend.length === 0 && (
              <text x={legendX} y={legendStartY} fontSize={fontSize * 0.74} fill="#8f8069">
                No items yet
              </text>
            )}
          </g>
        )}
      </svg>
    </div>
  );
});

export default PlanCanvas;
