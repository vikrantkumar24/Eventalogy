"use client";

import { forwardRef, useCallback, useId, useImperativeHandle, useMemo, useRef, useState } from "react";
import type { DesignObject, DesignPlan, Layer } from "@/components/wedding3d/types";
import { snapToGrid, validatePlacement } from "@/components/wedding3d/validation";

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
}

const LAYER_COLOR: Record<Layer, string> = {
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
  const pad = Math.max(W, L) * 0.06;
  const unit = Math.max(W, L);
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

  const customSpaces =
    plan.room.shape === "custom" && Array.isArray(plan.room.spaces) ? plan.room.spaces : [];
  const notch = plan.room.shape === "l_shape" ? plan.room.notch : undefined;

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

  return (
    <div className={className || "h-full w-full"}>
      <svg
        ref={svgRef}
        viewBox={`${-pad} ${-pad} ${W + pad * 2} ${L + pad * 2}`}
        preserveAspectRatio="xMidYMid meet"
        className={`block h-full w-full touch-none select-none ${interactive ? "cursor-default" : ""}`}
        role="img"
        aria-label={`${plan.eventTitle || "Event"} 2D floor plan`}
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
          x={-pad}
          y={-pad}
          width={W + pad * 2}
          height={L + pad * 2}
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
                fontSize={fontSize * 0.82}
                fill="#93c5fd"
              >
                {truncateLabel(aisle.label || "Aisle", 22)}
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
                fontSize={fontSize * 0.78}
                fontWeight={700}
                fill="#fca5a5"
              >
                {truncateLabel(exit.label || "Exit", 16)}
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
                {obj.width > 0.55 && obj.depth > 0.4 && (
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

        {/* Compass / stage direction hint */}
        <g pointerEvents="none">
          <text
            x={W / 2}
            y={-pad * 0.35}
            textAnchor="middle"
            fontSize={fontSize * 0.9}
            fontWeight={700}
            letterSpacing={1.5}
            fill="#8f7f66"
          >
            NORTH · STAGE SIDE
          </text>
          <text
            x={W / 2}
            y={L + pad * 0.62}
            textAnchor="middle"
            fontSize={fontSize * 0.82}
            fill="#7a6c58"
          >
            {W}m × {L}m · {plan.room.openSky ? "Open sky" : `Ceiling ${plan.room.ceilingHeightM ?? "—"}m`}
          </text>
        </g>
      </svg>
    </div>
  );
});

export default PlanCanvas;
