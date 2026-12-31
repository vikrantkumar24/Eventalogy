"use client";

import { useEffect, useMemo, useState } from "react";
import { FileImage, X } from "lucide-react";
import { buildDrawingSet } from "./drawings";
import type { DesignPlan } from "./types";

type DrawingTab = "top" | "front" | "side" | "iso";

const TABS: Array<{ id: DrawingTab; label: string; hint: string }> = [
  { id: "top", label: "Top Plan", hint: "Floor plan in metres with dimensions, exits, aisles and clearance zones" },
  { id: "front", label: "Front Elevation", hint: "Looking north toward the stage — widths, heights and ceiling line" },
  { id: "side", label: "Side Elevation", hint: "Looking east — depths, heights and ceiling line along the room" },
  { id: "iso", label: "Isometric", hint: "3D isometric preview from the saved layout — heights in metres" },
];

/**
 * Multi-angle drawing viewer used in the read-only 3D studio.
 * Intentionally has no export/download controls — owner exports live in the 2D planner.
 */
export default function DrawingsModal({
  open,
  plan,
  onClose,
}: {
  open: boolean;
  plan: DesignPlan | null;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<DrawingTab>("top");
  const drawings = useMemo(() => (plan && open ? buildDrawingSet(plan) : null), [plan, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !plan || !drawings) return null;

  const current = drawings[tab];
  const activeTab = TABS.find((t) => t.id === tab) || TABS[0];

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center overflow-y-auto bg-black/75 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawings-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[94vh] w-full max-w-6xl flex-col rounded-3xl border border-[#3b3123] bg-[#14100c] text-[#f4eee2] shadow-2xl">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#2d251b] px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#d6b25e]">
              <FileImage className="h-3.5 w-3.5" /> 2D Drawings · from this layout
            </p>
            <h2 id="drawings-title" className="mt-1 truncate font-display text-lg font-extrabold tracking-tight text-[#fbf5e8] sm:text-xl">
              {plan.eventTitle || "Event plan"} — multi-angle drawings
            </h2>
            <p className="mt-0.5 text-[11px] text-[#9c8e79]">
              {activeTab.label}: {activeTab.hint}. View-only drawings generated live from the saved plan geometry.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close 2D drawings"
            className="rounded-full p-2 text-[#a19078] transition hover:bg-[#241d15] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-[#2d251b] px-4 py-2.5 sm:px-5">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                tab === item.id
                  ? "bg-gradient-to-r from-[#e0bb6c] to-[#c99a41] text-[#1b1308]"
                  : "border border-[#3a3024] text-[#cfc0a7] hover:border-[#c9a24f] hover:text-white"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-auto bg-[#0d0b09] p-3 sm:p-4">
          <div className="min-w-[760px] overflow-hidden rounded-2xl border border-[#3a3024] bg-[#fbf8f1] shadow-inner [&_svg]:block [&_svg]:h-auto [&_svg]:w-full">
            <div dangerouslySetInnerHTML={{ __html: current }} />
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#2d251b] px-4 py-3 text-[10px] leading-snug text-[#8c7f6c] sm:px-5">
          <span>
            Preliminary planning drawings — not construction, fabrication or fire-safety drawings. Verify on
            site with qualified professionals. Exports are available only to the plan owner in the 2D planner.
          </span>
        </div>
      </div>
    </div>
  );
}
