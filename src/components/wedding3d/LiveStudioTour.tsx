"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Compass,
  Layers,
  MousePointerClick,
  Share2,
  Sparkles,
  X,
} from "lucide-react";

interface LiveTourStep {
  id: string;
  selector: string;
  badge: string;
  title: string;
  body: string;
  hint: string;
  placement: "right" | "left" | "bottom" | "top";
  icon: typeof Layers;
}

const ALL_LIVE_STEPS: LiveTourStep[] = [
  {
    id: "left-panel",
    selector: '[data-tour="left-panel"]',
    badge: "Library & Plans",
    title: "Your plans & drag-and-drop pieces",
    body: "Switch saved plans, start a New layout, pick a color palette, and drag stages, seating, mandap, catering, or lighting straight onto the venue floor.",
    hint: "Click any item to place it automatically, or drag to position it exactly.",
    placement: "right",
    icon: Layers,
  },
  {
    id: "canvas",
    selector: '[data-tour="canvas"]',
    badge: "3D Canvas",
    title: "Orbit, zoom & move pieces live",
    body: "Click any piece to select, drag, or rotate it right on the 3D floor. Live spacing and collision checks flag tight aisles and overlaps automatically.",
    hint: "Drag empty floor to orbit · scroll to zoom · right-drag to pan.",
    placement: "top",
    icon: MousePointerClick,
  },
  {
    id: "view-bar",
    selector: '[data-tour="view-bar"]',
    badge: "Views & Drawings",
    title: "Camera presets, Walkthrough & 2D Drawings",
    body: "Jump between viewing angles, step inside at eye level with Walkthrough, open Drawings for top/front/side plans, or attach venue reference Photos.",
    hint: "In Walkthrough: use WASD to move, drag to look, Esc to exit.",
    placement: "bottom",
    icon: Camera,
  },
  {
    id: "overlays-bar",
    selector: '[data-tour="overlays-bar"]',
    badge: "Live Overlays",
    title: "Check zones, guest flow & sound coverage",
    body: "Toggle Zones to see functional areas, Guest flow for entry-to-stage movement, and Sound map to visualize speaker coverage before show day.",
    hint: "Great for catching crowded entries or audio dead spots early.",
    placement: "bottom",
    icon: Compass,
  },
  {
    id: "right-panel",
    selector: '[data-tour="right-panel"]',
    badge: "AI & Inspector",
    title: "Edit by chatting, inspect & track budget",
    body: "Ask the AI assistant to add tables, shift lighting, or review the plan in plain words — switch tabs to edit exact measurements or view the live budget.",
    hint: "Every AI change runs through safe, validated steps you can undo.",
    placement: "left",
    icon: Sparkles,
  },
  {
    id: "top-actions",
    selector: '[data-tour="top-actions"]',
    badge: "Save & Export",
    title: "Synced automatically across 2D & 3D",
    body: "Every change saves to the same Eventalogy plan revision history. Export files, jump to Open in 2D Studio, or replay this guide anytime from Tour.",
    hint: "You're all set — enjoy designing your event!",
    placement: "bottom",
    icon: Share2,
  },
];

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface LiveStudioTourProps {
  open: boolean;
  onClose: () => void;
}

function isElementVisible(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  const r = el.getBoundingClientRect();
  const style = window.getComputedStyle(el);
  return (
    style.display !== "none" &&
    style.visibility !== "hidden" &&
    r.width > 12 &&
    r.height > 12
  );
}

export default function LiveStudioTour({ open, onClose }: LiveStudioTourProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<RectBox | null>(null);
  const [vp, setVp] = useState({ w: 1280, h: 800 });

  // Filter strictly to targets that are currently visible on screen
  const activeSteps = useMemo(() => {
    if (!open || typeof document === "undefined") return ALL_LIVE_STEPS;
    const found = ALL_LIVE_STEPS.filter((s) =>
      isElementVisible(document.querySelector(s.selector))
    );
    return found.length > 0 ? found : ALL_LIVE_STEPS;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, vp.w]);

  const safeIdx = Math.min(stepIdx, Math.max(0, activeSteps.length - 1));
  const step = activeSteps[safeIdx];
  const isFirst = safeIdx === 0;
  const isLast = safeIdx === activeSteps.length - 1;

  const measure = useCallback(() => {
    if (!open || typeof document === "undefined") {
      setRect(null);
      return;
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    setVp({ w, h });
    const el = document.querySelector(step.selector);
    if (!isElementVisible(el)) {
      setRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    const pad = 6;
    // Keep the center canvas spotlight cleanly framed instead of covering the entire viewport
    const maxW = step.id === "canvas" ? Math.min(r.width - 28, w - 40) : Math.min(r.width + pad * 2, w - 12);
    const maxH = step.id === "canvas" ? Math.min(r.height - 28, h - 40) : Math.min(r.height + pad * 2, h - 12);
    setRect({
      top: Math.max(6, step.id === "canvas" ? r.top + 14 : r.top - pad),
      left: Math.max(6, step.id === "canvas" ? r.left + 14 : r.left - pad),
      width: Math.max(40, maxW),
      height: Math.max(36, maxH),
    });
  }, [open, step.id, step.selector]);

  useLayoutEffect(() => {
    if (!open) return;
    setStepIdx(0);
  }, [open]);

  useLayoutEffect(() => {
    measure();
    const raf = requestAnimationFrame(measure);
    const timer = setTimeout(measure, 120);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [measure, safeIdx, open]);

  useEffect(() => {
    if (!open) return;
    const onResize = () => measure();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") {
        setStepIdx((i) => Math.min(activeSteps.length - 1, i + 1));
      }
      if (e.key === "ArrowLeft") {
        setStepIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, activeSteps.length, measure, onClose]);

  if (!open) return null;

  const isMobile = vp.w < 768;
  const cardW = 340;
  const cardEstH = 228;
  let tooltipStyle: React.CSSProperties = {};

  if (!isMobile && rect) {
    let top = rect.top;
    let left = rect.left;

    if (step.placement === "right") {
      left = rect.left + rect.width + 18;
      top = Math.min(vp.h - cardEstH - 18, Math.max(64, rect.top + 24));
      if (left + cardW > vp.w - 16) left = Math.max(16, rect.left - cardW - 18);
    } else if (step.placement === "left") {
      left = rect.left - cardW - 18;
      top = Math.min(vp.h - cardEstH - 18, Math.max(64, rect.top + 24));
      if (left < 16) left = Math.min(vp.w - cardW - 16, rect.left + rect.width + 18);
    } else if (step.placement === "top") {
      left = Math.min(vp.w - cardW - 18, Math.max(18, rect.left + rect.width / 2 - cardW / 2));
      top = Math.min(vp.h - cardEstH - 22, Math.max(68, rect.top + rect.height / 2 - cardEstH / 2));
    } else {
      top = rect.top + rect.height + 16;
      left = Math.min(vp.w - cardW - 18, Math.max(18, rect.left + rect.width / 2 - cardW / 2));
      if (top + cardEstH > vp.h - 16) top = Math.max(64, rect.top - cardEstH - 16);
    }

    tooltipStyle = { top, left, width: cardW };
  }

  const ActiveIcon = step.icon;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="3D Event Studio Guided Tour"
      className="pointer-events-none fixed inset-0 z-[150]"
    >
      {/* Dim backdrop with smooth glowing cutout over the REAL Studio DOM element */}
      {rect && !isMobile ? (
        <div
          className="fixed rounded-2xl border-2 border-[#f1d184] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            boxShadow:
              "0 0 0 9999px rgba(8, 6, 4, 0.72), 0 0 28px rgba(241, 209, 132, 0.48)",
          }}
        >
          <span className="absolute -right-2 -top-2 flex h-4 w-4">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#f1d184] opacity-75" />
            <span className="relative inline-flex h-4 w-4 rounded-full bg-[#dfbd72]" />
          </span>
        </div>
      ) : (
        <div className="pointer-events-auto fixed inset-0 bg-black/65" onClick={onClose} />
      )}

      {/* Animated floating tooltip card */}
      <div
        style={isMobile ? undefined : tooltipStyle}
        className={`pointer-events-auto z-[151] rounded-2xl border border-[#c9a24f]/75 bg-[#17130f]/98 p-5 text-[#f4eee2] shadow-[0_24px_70px_-15px_rgba(0,0,0,0.95)] backdrop-blur-xl transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isMobile ? "fixed inset-x-3 bottom-3" : "fixed"
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#5d4a27] bg-[#241b11] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#f1d184]">
            <ActiveIcon className="h-3 w-3" />
            <span>{step.badge}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] font-bold text-[#a4926f]">
              {safeIdx + 1} / {activeSteps.length}
            </span>
            <button
              type="button"
              aria-label="Close tour"
              onClick={onClose}
              className="rounded-full p-1 text-[#9d917e] transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <h3 className="mt-3 font-display text-lg font-extrabold leading-snug text-[#f7f0e2]">
          {step.title}
        </h3>
        <p className="mt-1.5 text-xs leading-relaxed text-[#cfc3ae]">{step.body}</p>
        <p className="mt-2.5 rounded-lg border border-[#2e261c] bg-[#0f0c09] px-2.5 py-1.5 text-[11px] text-[#dfbd72]">
          {step.hint}
        </p>

        {/* Progress dots */}
        <div className="mt-4 flex items-center gap-1.5">
          {activeSteps.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              aria-label={`Step ${idx + 1}: ${s.title}`}
              onClick={() => setStepIdx(idx)}
              className={`h-1.5 rounded-full transition-all ${
                idx === safeIdx ? "w-6 bg-[#dfbd72]" : "w-1.5 bg-[#493c28] hover:bg-[#8c6f36]"
              }`}
            />
          ))}
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#2e261c] pt-3.5">
          <button
            type="button"
            onClick={onClose}
            className="text-[11px] font-semibold text-[#9d917e] transition hover:text-white"
          >
            Skip tour
          </button>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 rounded-full border border-[#4a3e2d] bg-[#1f1912] px-3 py-1.5 text-xs font-bold text-[#efe6d6] transition hover:border-[#c9a24f]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>
            )}
            {!isLast ? (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.min(activeSteps.length - 1, i + 1))}
                className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-4 py-1.5 text-xs font-bold text-[#1b1308] transition hover:brightness-105"
              >
                <span>Next</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-4 py-1.5 text-xs font-bold text-[#1b1308] transition hover:brightness-105"
              >
                <span>Got it!</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
