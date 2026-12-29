"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Box,
  Braces,
  Camera,
  ChevronDown,
  Download,
  FileCode2,
  FileImage,
  FileText,
  Loader2,
} from "lucide-react";
import { BACKEND_EXPORTS, planExportBase, type BackendExportFormat } from "./exports";
import type { DesignPlan } from "./types";

interface ExportMenuProps {
  plan: DesignPlan | null;
  disabled: boolean;
  busyAction: string | null;
  error: string | null;
  includeOverlays: boolean;
  onIncludeOverlaysChange: (value: boolean) => void;
  onExportFloorPlanSvg: () => Promise<boolean>;
  onExportBackend: (format: BackendExportFormat) => Promise<boolean>;
  onExportStyledGlb: () => Promise<boolean>;
  onExport3dView: () => Promise<boolean>;
}

function iconFor(format: BackendExportFormat, className = "h-3.5 w-3.5") {
  if (format === "png") return <FileImage className={className} />;
  if (format === "pdf") return <FileText className={className} />;
  if (format === "dxf") return <FileCode2 className={className} />;
  if (format === "glb") return <Box className={className} />;
  return <Braces className={className} />;
}

function ExportRow({
  label,
  note,
  busy,
  disabled,
  onClick,
  icon,
}: {
  label: string;
  note: string;
  busy: boolean;
  disabled: boolean;
  onClick: () => void;
  icon: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={`Download ${label}`}
      title={note}
      disabled={disabled || busy}
      onClick={onClick}
      className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-[#211a12] disabled:cursor-not-allowed disabled:opacity-45"
    >
      <span className="mt-0.5 shrink-0 text-[#d6b25e]">
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11.5px] font-bold text-[#efe3cf]">{label}</span>
        <span className="mt-0.5 block text-[10px] leading-snug text-[#8d7f6b]">{note}</span>
      </span>
    </button>
  );
}

export default function ExportMenu({
  plan,
  disabled,
  busyAction,
  error,
  includeOverlays,
  onIncludeOverlaysChange,
  onExportFloorPlanSvg,
  onExportBackend,
  onExportStyledGlb,
  onExport3dView,
}: ExportMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!plan) return null;

  const anyBusy = busyAction !== null;
  const rowDisabled = disabled || anyBusy;

  const run = async (task: () => Promise<boolean>) => {
    const ok = await task();
    if (ok) setOpen(false);
  };

  const drawingsExports = BACKEND_EXPORTS.filter((item) =>
    ["png", "pdf", "dxf"].includes(item.format)
  );
  const modelExports = BACKEND_EXPORTS.filter((item) => ["glb", "json"].includes(item.format));

  return (
    <div ref={containerRef} className="relative hidden md:block">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        disabled={disabled && !open}
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Export drawings, models and 3D view"
        className="inline-flex items-center gap-1.5 rounded-xl border border-[#3a3024] bg-[#17120e] px-3 py-2 text-xs font-semibold text-[#d8cab4] transition hover:border-[#c9a24f] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Download className="h-3.5 w-3.5 text-[#d6b25e]" />
        Export
        <ChevronDown className={`h-3 w-3 transition ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Export plan"
          className="absolute right-0 top-[calc(100%+8px)] z-[80] max-h-[calc(100vh-70px)] w-[318px] overflow-y-auto rounded-2xl border border-[#4a3c29] bg-[#14100c] p-2 text-[#f4eee2] shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2 px-2 pb-1.5 pt-1">
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#c7a85f]">
              Export plan
            </span>
            <span className="truncate text-[9.5px] text-[#8d7f6b]">
              {planExportBase(plan)}
            </span>
          </div>

          <p className="px-2 pb-1 text-[9.5px] font-bold uppercase tracking-[0.12em] text-[#7f725f]">
            Planning drawings
          </p>
          <ExportRow
            label="Floor plan SVG"
            note="Top plan generated locally from the current layout"
            busy={busyAction === "svg"}
            disabled={rowDisabled}
            onClick={() => void run(onExportFloorPlanSvg)}
            icon={<FileImage className="h-3.5 w-3.5" />}
          />
          {drawingsExports.map((item) => (
            <ExportRow
              key={item.format}
              label={item.label}
              note={item.note}
              busy={busyAction === item.format}
              disabled={rowDisabled}
              onClick={() => void run(() => onExportBackend(item.format))}
              icon={iconFor(item.format)}
            />
          ))}

          <div className="mx-2 my-1.5 border-t border-[#2c241b]" />
          <p className="px-2 pb-1 text-[9.5px] font-bold uppercase tracking-[0.12em] text-[#7f725f]">
            3D models &amp; data
          </p>
          {modelExports.map((item) => (
            <ExportRow
              key={item.format}
              label={item.label}
              note={item.note}
              busy={busyAction === item.format}
              disabled={rowDisabled}
              onClick={() => void run(() => onExportBackend(item.format))}
              icon={iconFor(item.format)}
            />
          ))}
          <ExportRow
            label="Styled planning model (GLB)"
            note="Current palette and scene materials, built in your browser (larger file)"
            busy={busyAction === "styled-glb"}
            disabled={rowDisabled}
            onClick={() => void run(onExportStyledGlb)}
            icon={<Box className="h-3.5 w-3.5" />}
          />

          <div className="mx-2 my-1.5 border-t border-[#2c241b]" />
          <p className="px-2 pb-1 text-[9.5px] font-bold uppercase tracking-[0.12em] text-[#7f725f]">
            Current 3D view
          </p>
          <label className="mx-1 flex cursor-pointer items-start gap-2 rounded-xl border border-[#2e261d] bg-[#18130e] px-2.5 py-2 text-[10px] leading-snug text-[#b6a68e]">
            <input
              type="checkbox"
              checked={includeOverlays}
              onChange={(event) => onIncludeOverlaysChange(event.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 accent-[#d6b25e]"
            />
            <span>
              Include overlays in 3D capture
              <span className="mt-0.5 block text-[9.5px] text-[#7d705f]">
                Zones, guest flow and sound map. Selection outlines and UI are always hidden.
              </span>
            </span>
          </label>
          <ExportRow
            label="3D view (PNG)"
            note="Captures the current camera without UI chrome"
            busy={busyAction === "3d-view"}
            disabled={rowDisabled}
            onClick={() => void run(onExport3dView)}
            icon={<Camera className="h-3.5 w-3.5" />}
          />

          {error && (
            <div className="mt-2 flex items-start gap-1.5 rounded-xl border border-[#6b2d34] bg-[#2a1317] px-2.5 py-2 text-[10px] leading-snug text-[#ffb9c0]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <p className="mt-2 border-t border-[#2c241b] px-2 pt-2 text-[9px] leading-relaxed text-[#7d705f]">
            PNG, PDF and DXF are preliminary planning drawings, not construction or fire-safety
            documents. The backend GLB is a simple coloured planning model; the styled planning model (GLB)
            keeps the current palette and materials. Verify files in standard viewers.
          </p>
        </div>
      )}
    </div>
  );
}
