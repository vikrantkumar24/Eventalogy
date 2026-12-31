"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  FileText,
  Footprints,
  Gem,
  Layers,
  Link2,
  MousePointerClick,
  RotateCcw,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";

interface TourStep {
  id: string;
  target: string;
  badge: string;
  title: string;
  body: string;
  hint: string;
  image: string;
  imageAlt: string;
  placement: "right" | "bottom" | "left" | "top";
  icon: typeof Layers;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: "presets",
    target: "left-panel",
    badge: "Step 1 · Brief & Presets",
    title: "Start with your event basics",
    body: "Choose Wedding, Corporate, Concert, or Campus, pick your guest count, and drag in seating, stage, mandap, or buffet blocks — no blank-canvas guesswork.",
    hint: "Tip: Every block respects real-world spacing and collision rules.",
    image: "/studio-preview/2d-host-planner.png",
    imageAlt: "Eventalogy 2D host layout planner",
    placement: "right",
    icon: Layers,
  },
  {
    id: "drawings",
    target: "mode-switcher",
    badge: "Step 2 · 2D Drawings",
    title: "Host layout + vendor workorder drawings",
    body: "Switch freely between your editable 2D layout and production-ready drawings. Dimensioned vendor workorders unlock only after you finalize the design.",
    hint: "Source 2D/3D files stay non-exportable — share via view-only link.",
    image: "/studio-preview/2d-drawings.png",
    imageAlt: "Production workorder 2D drawings modal",
    placement: "bottom",
    icon: FileText,
  },
  {
    id: "canvas",
    target: "canvas-stage",
    badge: "Step 3 · 3D Canvas",
    title: "Inspect your whole venue in 3D",
    body: "Orbit the aerial 3D scene to check stage alignment, aisle widths, buffet placement, and lighting balance before anything gets built on ground.",
    hint: "Drag, rotate, or snap elements onto the venue grid.",
    image: "/studio-preview/3d-aerial.png",
    imageAlt: "3D aerial view of the event venue layout",
    placement: "left",
    icon: MousePointerClick,
  },
  {
    id: "walkthrough",
    target: "walkthrough-btn",
    badge: "Step 4 · Walkthrough",
    title: "Walk your event at eye level",
    body: "Step inside as a guest to test sightlines from seating rows, preview the entrance grand reveal, and feel the atmosphere with event-day lighting simulation.",
    hint: "Toggle seamlessly between Day, Sunset, and Night moods.",
    image: "/studio-preview/3d-walkthrough.png",
    imageAlt: "Eye-level 3D walkthrough perspective",
    placement: "bottom",
    icon: Footprints,
  },
  {
    id: "sound",
    target: "sound-btn",
    badge: "Step 5 · Sound & Zones",
    title: "Check speaker coverage & experience zones",
    body: "Light up sound coverage overlays and experience zones to spot dead audio corners, power paths, and crowd bottlenecks long before show day.",
    hint: "Helps audio & lighting crews quote accurately the first time.",
    image: "/studio-preview/3d-zones-sound.png",
    imageAlt: "3D speaker coverage and experience zones overlay",
    placement: "bottom",
    icon: Volume2,
  },
  {
    id: "ai-share",
    target: "right-panel",
    badge: "Step 6 · AI Assistant & Share",
    title: "Edit by chatting & share a live preview link",
    body: "Tell the AI assistant to shift seating, expand the stage, or rebalance lights in safe validated steps — then send a public view-only 3D link to family or seniors.",
    hint: "Ready to build yours? Close the tour and sign in to save plans.",
    image: "/studio-preview/3d-aerial.png",
    imageAlt: "3D Studio AI assistant and share controls",
    placement: "left",
    icon: Sparkles,
  },
];

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface StudioInteractiveTourProps {
  open: boolean;
  onClose: () => void;
}

export default function StudioInteractiveTour({
  open,
  onClose,
}: StudioInteractiveTourProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [tourActive, setTourActive] = useState(true);
  const [rect, setRect] = useState<RectBox | null>(null);
  const [viewport, setViewport] = useState({ w: 1280, h: 800 });

  const rootRef = useRef<HTMLDivElement | null>(null);
  const targetRefs = useRef<Record<string, HTMLElement | null>>({});

  const step = TOUR_STEPS[stepIdx];
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === TOUR_STEPS.length - 1;

  const setTargetRef = useCallback(
    (key: string) => (el: HTMLElement | null) => {
      targetRefs.current[key] = el;
    },
    []
  );

  const measureTarget = useCallback(() => {
    if (!open || !tourActive) {
      setRect(null);
      return;
    }
    const container = rootRef.current;
    const el = targetRefs.current[step.target];
    if (!container || !el) {
      setRect(null);
      return;
    }
    const cRect = container.getBoundingClientRect();
    const tRect = el.getBoundingClientRect();
    const pad = 6;
    setViewport({ w: cRect.width, h: cRect.height });
    setRect({
      top: Math.max(4, tRect.top - cRect.top - pad),
      left: Math.max(4, tRect.left - cRect.left - pad),
      width: Math.min(cRect.width - 8, tRect.width + pad * 2),
      height: Math.min(cRect.height - 8, tRect.height + pad * 2),
    });
  }, [open, tourActive, step.target]);

  useLayoutEffect(() => {
    if (!open) return;
    setStepIdx(0);
    setTourActive(true);
  }, [open]);

  useLayoutEffect(() => {
    measureTarget();
    const raf = requestAnimationFrame(measureTarget);
    const timer = setTimeout(measureTarget, 120);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [measureTarget, stepIdx, open, tourActive]);

  useEffect(() => {
    if (!open) return;
    const onResize = () => measureTarget();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (!tourActive) return;
      if (e.key === "ArrowRight") setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
      if (e.key === "ArrowLeft") setStepIdx((i) => Math.max(0, i - 1));
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, tourActive, measureTarget, onClose]);

  if (!open) return null;

  const jumpTo = (idx: number) => {
    setStepIdx(idx);
  };

  const restartTour = () => {
    setStepIdx(0);
    setTourActive(true);
  };

  // Compute safe floating tooltip position on desktop (>= 768px)
  const isMobile = viewport.w < 768;
  const cardW = 340;
  const cardEstH = 228;
  let tooltipStyle: React.CSSProperties = {};
  if (!isMobile && rect) {
    let top = rect.top;
    let left = rect.left;
    if (step.placement === "right") {
      left = rect.left + rect.width + 18;
      top = Math.min(viewport.h - cardEstH - 16, Math.max(16, rect.top));
      if (left + cardW > viewport.w - 16) {
        left = Math.max(16, rect.left - cardW - 18);
      }
    } else if (step.placement === "left") {
      left = rect.left - cardW - 18;
      top = Math.min(viewport.h - cardEstH - 16, Math.max(16, rect.top));
      if (left < 16) {
        left = Math.min(viewport.w - cardW - 16, rect.left + rect.width + 18);
      }
    } else {
      // bottom
      top = rect.top + rect.height + 16;
      left = Math.min(
        viewport.w - cardW - 16,
        Math.max(16, rect.left + rect.width / 2 - cardW / 2)
      );
      if (top + cardEstH > viewport.h - 16) {
        top = Math.max(16, rect.top - cardEstH - 16);
      }
    }
    tooltipStyle = {
      top,
      left,
      width: cardW,
    };
  }

  const ActiveIcon = step.icon;

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label="Interactive 3D Studio Guided Tour"
      className="fixed inset-0 z-[120] flex flex-col overflow-hidden bg-[#0c0a08] text-[#f4eee2]"
    >
      {/* Top Studio Toolbar (Real Interactive Elements) */}
      <div className="relative z-10 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[#2e261c] bg-[#14100c] px-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#e2bd6c] to-[#996515] text-[#171107]">
            <Gem className="h-4 w-4" />
          </span>
          <div className="hidden min-w-0 sm:block">
            <p className="truncate text-xs font-bold text-[#f7f0e2]">Eventalogy 3D Studio</p>
            <p className="truncate text-[10px] text-[#9d917e]">Interactive preview tour</p>
          </div>
        </div>

        {/* Center Highlightable Controls */}
        <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            ref={setTargetRef("mode-switcher")}
            type="button"
            onClick={() => jumpTo(1)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold transition ${
              stepIdx === 1
                ? "border-[#dfbd72] bg-[#dfbd72] text-[#171107]"
                : "border-[#3b3123] bg-[#1b150e] text-[#dfd4c0] hover:border-[#c9a24f]"
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">2D Drawings</span>
            <span className="sm:hidden">2D</span>
          </button>

          <button
            ref={setTargetRef("walkthrough-btn")}
            type="button"
            onClick={() => jumpTo(3)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold transition ${
              stepIdx === 3
                ? "border-[#dfbd72] bg-[#dfbd72] text-[#171107]"
                : "border-[#3b3123] bg-[#1b150e] text-[#dfd4c0] hover:border-[#c9a24f]"
            }`}
          >
            <Footprints className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Walkthrough</span>
            <span className="sm:hidden">Walk</span>
          </button>

          <button
            ref={setTargetRef("sound-btn")}
            type="button"
            onClick={() => jumpTo(4)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold transition ${
              stepIdx === 4
                ? "border-[#dfbd72] bg-[#dfbd72] text-[#171107]"
                : "border-[#3b3123] bg-[#1b150e] text-[#dfd4c0] hover:border-[#c9a24f]"
            }`}
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sound &amp; Zones</span>
            <span className="sm:hidden">Sound</span>
          </button>
        </div>

        {/* Right Actions */}
        <div className="flex shrink-0 items-center gap-2">
          {!tourActive && (
            <button
              type="button"
              onClick={restartTour}
              className="hidden items-center gap-1 rounded-full border border-[#5d4a27] bg-[#1f1912] px-3 py-1.5 text-[11px] font-bold text-[#f1d184] hover:border-[#dfbd72] sm:inline-flex"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Restart tour</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-full border border-[#3b3123] bg-[#1b150e] px-3 py-1.5 text-[11px] font-bold text-[#efe6d6] transition hover:border-[#dfbd72] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sign in</span>
          </button>
        </div>
      </div>

      {/* Main Studio Workspace Chrome */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Left Panel: Presets & Objects (Desktop) */}
        <aside
          ref={setTargetRef("left-panel")}
          onClick={() => jumpTo(0)}
          className="hidden w-56 shrink-0 cursor-pointer flex-col border-r border-[#2e261c] bg-[#120e0b] p-3.5 transition hover:bg-[#17120e] md:flex lg:w-64"
        >
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#a4926f]">
            Event Presets
          </p>
          <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-[11px]">
            {["Wedding", "Corporate", "Concert", "Campus"].map((preset, i) => (
              <span
                key={preset}
                className={`rounded-lg border px-2.5 py-2 text-center font-semibold ${
                  i === 0
                    ? "border-[#c9a24f] bg-[#241b11] text-[#f1d184]"
                    : "border-[#2e261c] bg-[#18130e] text-[#b7ab97]"
                }`}
              >
                {preset}
              </span>
            ))}
          </div>

          <p className="mt-5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#a4926f]">
            Drag-and-drop pieces
          </p>
          <ul className="mt-2.5 space-y-2 text-xs text-[#d9cfbd]">
            {[
              "Main Stage & Mandap",
              "Round Banquet Seating",
              "Buffet & Welcome Bar",
              "Truss Lights & Speakers",
              "Entry Arch & Photo Wall",
            ].map((item) => (
              <li
                key={item}
                className="flex items-center justify-between rounded-xl border border-[#2a2219] bg-[#18130e] px-3 py-2"
              >
                <span className="truncate">{item}</span>
                <span className="text-[10px] font-bold text-[#dfbd72]">+</span>
              </li>
            ))}
          </ul>

          <div className="mt-auto rounded-xl border border-[#3b3123] bg-[#1a140e] p-3 text-[11px] text-[#b7ab97]">
            <p className="font-bold text-[#f1d184]">Live spacing checks</p>
            <p className="mt-0.5 leading-snug">
              Aisles, exits, and clearances flag automatically as you move items.
            </p>
          </div>
        </aside>

        {/* Center 2D / 3D Viewport */}
        <main
          ref={setTargetRef("canvas-stage")}
          onClick={() => jumpTo(2)}
          className="relative flex min-w-0 flex-1 cursor-pointer items-center justify-center overflow-hidden bg-[#080604]"
        >
          {/* Real studio visual smoothly swapping per tour stop */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={step.image}
            src={step.image}
            alt={step.imageAlt}
            className="h-full w-full object-contain transition-opacity duration-300"
          />

          {/* Subtle viewport label */}
          <div className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/65 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#f1d184] backdrop-blur">
            <Compass className="h-3 w-3" />
            <span>{step.badge}</span>
          </div>

          {/* Mobile step selector strip when freely exploring */}
          {!tourActive && (
            <div className="absolute bottom-3 left-3 right-3 flex items-center justify-center gap-1.5 overflow-x-auto rounded-2xl border border-[#493c28] bg-[#14100c]/95 p-2 backdrop-blur">
              {TOUR_STEPS.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    jumpTo(i);
                  }}
                  className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${
                    i === stepIdx
                      ? "bg-[#dfbd72] text-[#171107]"
                      : "border border-[#3b3123] text-[#c5b9a4]"
                  }`}
                >
                  {i + 1}. {s.badge.split("·")[1]?.trim()}
                </button>
              ))}
            </div>
          )}
        </main>

        {/* Right Panel: AI Assistant & Share Link (Desktop) */}
        <aside
          ref={setTargetRef("right-panel")}
          onClick={() => jumpTo(5)}
          className="hidden w-60 shrink-0 cursor-pointer flex-col border-l border-[#2e261c] bg-[#120e0b] p-3.5 transition hover:bg-[#17120e] md:flex lg:w-64"
        >
          <div className="flex items-center justify-between">
            <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#dfbd72]">
              <Sparkles className="h-3.5 w-3.5" />
              AI Assistant
            </p>
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
              Guided
            </span>
          </div>

          <div className="mt-3 space-y-2.5 text-[11px]">
            <div className="ml-auto max-w-[90%] rounded-xl rounded-br-sm bg-[#2a2117] px-3 py-2 text-[#f7f0e2]">
              Add 4 more round tables near the garden side &amp; warm up stage lights.
            </div>
            <div className="max-w-[95%] rounded-xl rounded-bl-sm border border-[#3b3123] bg-[#18130e] px-3 py-2 text-[#c5b9a4]">
              Done — added 4 tables with 1.8m clearance and shifted stage wash to warm gold.
            </div>
          </div>

          <div className="mt-auto space-y-2.5 border-t border-[#2e261c] pt-3.5">
            <div className="flex items-center gap-2 rounded-xl border border-[#4a3e2d] bg-[#1a140e] px-3 py-2 text-xs font-semibold text-[#f1d184]">
              <Link2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Share 3D preview link</span>
            </div>
            <p className="text-[10px] leading-snug text-[#8b7d67]">
              Read-only public link for family &amp; seniors. Editable 2D/3D files remain protected.
            </p>
          </div>
        </aside>
      </div>

      {/* ================= SPOTLIGHT CUTOUT OVERLAY ================= */}
      {tourActive && (
        <div className="pointer-events-none absolute inset-0 z-30">
          {rect && !isMobile ? (
            <div
              className="absolute rounded-2xl border-2 border-[#f1d184] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                top: rect.top,
                left: rect.left,
                width: rect.width,
                height: rect.height,
                boxShadow:
                  "0 0 0 9999px rgba(8, 6, 4, 0.72), 0 0 28px rgba(241, 209, 132, 0.45)",
              }}
            >
              <span className="absolute -right-2 -top-2 flex h-4 w-4">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#f1d184] opacity-75" />
                <span className="relative inline-flex h-4 w-4 rounded-full bg-[#dfbd72]" />
              </span>
            </div>
          ) : (
            <div className="absolute inset-0 bg-black/45" />
          )}

          {/* Animated Guided Coachmark Tooltip */}
          <div
            style={isMobile ? undefined : tooltipStyle}
            className={`pointer-events-auto z-40 rounded-2xl border border-[#c9a24f]/70 bg-[#17130f]/98 p-5 text-[#f4eee2] shadow-[0_24px_70px_-15px_rgba(0,0,0,0.95)] backdrop-blur-xl transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isMobile ? "fixed inset-x-3 bottom-3 max-w-none" : "absolute"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#5d4a27] bg-[#241b11] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#f1d184]">
                <ActiveIcon className="h-3 w-3" />
                <span>{step.badge}</span>
              </div>
              <span className="shrink-0 font-mono text-[11px] font-bold text-[#a4926f]">
                {stepIdx + 1} / {TOUR_STEPS.length}
              </span>
            </div>

            <h3 className="mt-3 font-display text-lg font-extrabold leading-snug text-[#f7f0e2]">
              {step.title}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#cfc3ae]">{step.body}</p>
            <p className="mt-2.5 rounded-lg border border-[#2e261c] bg-[#0f0c09] px-2.5 py-1.5 text-[11px] text-[#dfbd72]">
              {step.hint}
            </p>

            {/* Step progress dots */}
            <div className="mt-4 flex items-center gap-1.5">
              {TOUR_STEPS.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Go to step ${idx + 1}: ${s.title}`}
                  onClick={() => setStepIdx(idx)}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === stepIdx ? "w-6 bg-[#dfbd72]" : "w-1.5 bg-[#493c28] hover:bg-[#8c6f36]"
                  }`}
                />
              ))}
            </div>

            {/* Navigation buttons */}
            <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#2e261c] pt-3.5">
              <button
                type="button"
                onClick={() => setTourActive(false)}
                className="text-[11px] font-semibold text-[#9d917e] transition hover:text-white"
              >
                Explore freely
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
                    onClick={() => setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1))}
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
                    <span>Sign in to start</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
