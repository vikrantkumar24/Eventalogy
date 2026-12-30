"use client";

import { useEffect, useRef, useState } from "react";
import {
  Briefcase,
  Building2,
  Cake,
  CheckCircle2,
  ChevronRight,
  GraduationCap,
  ImagePlus,
  Loader2,
  MapPin,
  MessageCircle,
  Music,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Trees,
  Undo2,
  X,
} from "lucide-react";
import type { PlannerHelpContext, PlannerHelpResponse, PlannerHelpUpdates } from "./api";
import {
  EVENT_PRESETS,
  EVENT_TYPE_OPTIONS,
  LAYOUT_OPTIONS,
  type EventTypeId,
} from "./presets";
import {
  polygonArea,
  spaceCentroid,
  validateOutlineSpaces,
} from "./roomOutline";
import type { CreatePlanInput, RoomOutlinePoint, RoomSpace } from "./types";

function eventTypeIcon(id: EventTypeId) {
  if (id === "wedding") return Trees;
  if (id === "corporate_conference") return Briefcase;
  if (id === "birthday") return Cake;
  if (id === "concert_festival") return Music;
  return GraduationCap;
}

interface NewPlanModalProps {
  open: boolean;
  canClose: boolean;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onCreate: (input: CreatePlanInput, venuePhotos: File[]) => void;
  onPlannerHelp: (payload: {
    message: string;
    history: Array<{ role: "user" | "assistant"; content: string }>;
    current: PlannerHelpContext;
  }) => Promise<PlannerHelpResponse>;
}

const MAX_VENUE_PHOTOS = 8;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const AI_PHOTO_LIMIT = 4;
const STEP_TITLES = [
  "Event type & title",
  "Guests & layout style",
  "Room dimensions",
  "Room outline",
  "Photos & review",
];
const STEP_HINTS = [
  "What are we planning and what should we call this plan?",
  "How many guests do you expect and how should they be seated?",
  "Enter the room size. These numbers stay the source of truth — photos never change them.",
  "Choose a rectangle, an L-shaped room, or draw a custom dot-to-dot outline with multiple halls or outdoor boundaries.",
  "Add venue or reference photos for an optional AI brief, then create your plan.",
];

const MINI_BTN =
  "inline-flex items-center gap-1 rounded-lg border border-[#3a3024] bg-[#1a1510] px-2 py-1 text-[10.5px] font-semibold text-[#d0c2aa] transition hover:border-[#c9a24f] disabled:cursor-not-allowed disabled:opacity-40";

function isAllowedPhoto(file: File): boolean {
  const type = (file.type || "").toLowerCase();
  if (["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(type)) return true;
  return /\.(jpe?g|png|webp)$/i.test(file.name || "");
}

const DEFAULT_INPUT: CreatePlanInput = {
  title: "Our Wedding",
  guestCount: 180,
  widthM: 28,
  lengthM: 18,
  ceilingHeightM: 7.5,
  openSky: false,
  layoutMode: "banquet",
  eventType: "wedding",
  shape: "rect",
};

function helpUpdateSummary(updates: PlannerHelpUpdates): string[] {
  const lines: string[] = [];
  if (updates.title) lines.push(`Title: ${updates.title}`);
  if (updates.eventType) {
    const label = EVENT_TYPE_OPTIONS.find((o) => o.id === updates.eventType)?.label;
    lines.push(`Event type: ${label || updates.eventType}`);
  }
  if (updates.guestCount !== undefined) lines.push(`Guests: ${updates.guestCount}`);
  if (updates.layoutMode) {
    const label = LAYOUT_OPTIONS.find((o) => o.value === updates.layoutMode)?.label;
    lines.push(`Layout: ${(label || updates.layoutMode).split(" — ")[0]}`);
  }
  if (updates.widthM !== undefined || updates.lengthM !== undefined) {
    lines.push(`Room: ${updates.widthM ?? "?"}m × ${updates.lengthM ?? "?"}m`);
  }
  if (updates.ceilingHeightM !== undefined) lines.push(`Ceiling: ${updates.ceilingHeightM}m`);
  if (updates.openSky !== undefined) lines.push(updates.openSky ? "Open sky" : "Indoor");
  return lines;
}

export default function NewPlanModal({
  open,
  canClose,
  busy,
  error,
  onClose,
  onCreate,
  onPlannerHelp,
}: NewPlanModalProps) {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<CreatePlanInput>(DEFAULT_INPUT);
  const [presetId, setPresetId] = useState<string>("palace");
  const [customSpaces, setCustomSpaces] = useState<RoomSpace[]>([]);
  const [activeSpaceIndex, setActiveSpaceIndex] = useState(0);
  const [outlineError, setOutlineError] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{ spaceIndex: number; pointIndex: number } | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [photoItems, setPhotoItems] = useState<Array<{ file: File; url: string }>>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const photoItemsRef = useRef(photoItems);

  // Optional "Help me plan" chat inside the same wizard (never a separate flow).
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpMessages, setHelpMessages] = useState<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const [helpInput, setHelpInput] = useState("");
  const [helpBusy, setHelpBusy] = useState(false);
  const [helpError, setHelpError] = useState<string | null>(null);
  const [helpUpdates, setHelpUpdates] = useState<PlannerHelpUpdates | null>(null);
  const [helpApplied, setHelpApplied] = useState(false);

  useEffect(() => {
    photoItemsRef.current = photoItems;
  }, [photoItems]);

  useEffect(() => {
    return () => {
      for (const item of photoItemsRef.current) URL.revokeObjectURL(item.url);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    for (const item of photoItemsRef.current) URL.revokeObjectURL(item.url);
    setPhotoItems([]);
    setPhotoError(null);
    setForm(DEFAULT_INPUT);
    setPresetId("palace");
    setStep(1);
    setCustomSpaces([]);
    setActiveSpaceIndex(0);
    setOutlineError(null);
    dragRef.current = null;
    setLocalError(null);
    setHelpOpen(false);
    setHelpMessages([]);
    setHelpInput("");
    setHelpBusy(false);
    setHelpError(null);
    setHelpUpdates(null);
    setHelpApplied(false);
  }, [open]);

  if (!open) return null;

  const addPhotoFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setPhotoError(null);
    const remaining = Math.max(0, MAX_VENUE_PHOTOS - photoItemsRef.current.length);
    const accepted: Array<{ file: File; url: string }> = [];
    for (const file of Array.from(fileList)) {
      if (accepted.length >= remaining) break;
      if (!isAllowedPhoto(file)) {
        setPhotoError("Only JPEG, PNG or WebP photos are allowed.");
        continue;
      }
      if (file.size > MAX_PHOTO_BYTES) {
        setPhotoError("Each photo must be 5 MB or smaller.");
        continue;
      }
      accepted.push({ file, url: URL.createObjectURL(file) });
    }
    if (accepted.length === 0) return;
    if (Array.from(fileList).length > remaining) {
      setPhotoError(`You can add up to ${MAX_VENUE_PHOTOS} venue/reference photos per plan.`);
    }
    setPhotoItems((prev) => [...prev, ...accepted].slice(0, MAX_VENUE_PHOTOS));
    if (photoInputRef.current) photoInputRef.current.value = "";
  };

  const removePhotoAt = (index: number) => {
    setPhotoItems((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((_, i) => i !== index);
    });
    setPhotoError(null);
  };

  const update = <K extends keyof CreatePlanInput>(key: K, value: CreatePlanInput[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (key === "title" || key === "guestCount" || key === "layoutMode") setPresetId("");
    setLocalError(null);
  };

  const activeType: EventTypeId = EVENT_TYPE_OPTIONS.some((o) => o.id === form.eventType)
    ? (form.eventType as EventTypeId)
    : "wedding";
  const presetsForType = EVENT_PRESETS.filter((p) => p.eventType === activeType);

  const applyPreset = (id: string) => {
    const preset = EVENT_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    setForm({ ...preset.input, shape: "rect", notch: undefined });
    setPresetId(id);
    setCustomSpaces([]);
    setActiveSpaceIndex(0);
    setOutlineError(null);
    setLocalError(null);
  };

  const selectEventType = (type: EventTypeId) => {
    if (type === activeType) return;
    setForm((prev) => ({ ...prev, eventType: type }));
    setPresetId("");
    setLocalError(null);
  };

  const snapHalf = (v: number) => Math.round(v * 2) / 2;
  const newSpaceId = () => `space-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const selectShape = (shape: "rect" | "l_shape" | "custom") => {
    setPresetId("");
    setLocalError(null);
    setOutlineError(null);
    if (shape === "custom") {
      if (customSpaces.length === 0) {
        const w = Math.max(3, Number(form.widthM) || 10);
        const l = Math.max(3, Number(form.lengthM) || 10);
        const kind = form.openSky ? "outdoor" : "indoor";
        setCustomSpaces([
          {
            id: "space-1",
            label: kind === "outdoor" ? "Outdoor area" : "Main hall",
            kind,
            points: [
              { x: 0, y: 0 },
              { x: w, y: 0 },
              { x: w, y: l },
              { x: 0, y: l },
            ],
          },
        ]);
        setActiveSpaceIndex(0);
      }
    }
    setForm((prev) => ({ ...prev, shape }));
  };

  const addCustomSpace = (kind: "indoor" | "outdoor") => {
    if (customSpaces.length >= 8) {
      setOutlineError("A custom outline can have up to 8 spaces.");
      return;
    }
    const next = [
      ...customSpaces,
      {
        id: newSpaceId(),
        label: kind === "outdoor" ? `Outdoor area ${customSpaces.length + 1}` : `Hall ${customSpaces.length + 1}`,
        kind,
        points: [] as RoomOutlinePoint[],
      },
    ];
    setCustomSpaces(next);
    setActiveSpaceIndex(next.length - 1);
    setOutlineError(null);
  };

  const removeActiveSpace = () => {
    if (customSpaces.length <= 1) return;
    const next = customSpaces.filter((_, i) => i !== activeSpaceIndex);
    setCustomSpaces(next);
    setActiveSpaceIndex(Math.max(0, Math.min(activeSpaceIndex, next.length - 1)));
    setOutlineError(null);
  };

  const moveActiveToPrimary = () => {
    if (activeSpaceIndex <= 0) return;
    const copy = [...customSpaces];
    const [item] = copy.splice(activeSpaceIndex, 1);
    copy.unshift(item);
    setCustomSpaces(copy);
    setActiveSpaceIndex(0);
    setOutlineError(null);
  };

  const updateActiveSpace = (updater: (space: RoomSpace) => RoomSpace) => {
    setCustomSpaces((prev) =>
      prev.map((space, index) => (index === activeSpaceIndex ? updater(space) : space))
    );
    setOutlineError(null);
  };

  const clientToOutlinePoint = (clientX: number, clientY: number): RoomOutlinePoint | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const W = Math.max(3, Number(form.widthM) || 10);
    const L = Math.max(3, Number(form.lengthM) || 10);
    if (rect.width <= 0 || rect.height <= 0) return null;
    const scale = Math.min(rect.width / W, rect.height / L);
    if (!Number.isFinite(scale) || scale <= 0) return null;
    const drawW = W * scale;
    const drawH = L * scale;
    const offX = (rect.width - drawW) / 2;
    const offY = (rect.height - drawH) / 2;
    const px = (clientX - rect.left - offX) / scale;
    const py = (clientY - rect.top - offY) / scale;
    if (px < -0.15 || px > W + 0.15 || py < -0.15 || py > L + 0.15) return null;
    return {
      x: snapHalf(Math.min(W, Math.max(0, px))),
      y: snapHalf(Math.min(L, Math.max(0, py))),
    };
  };

  const handleOutlinePointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if (form.shape !== "custom") return;
    const pt = clientToOutlinePoint(event.clientX, event.clientY);
    if (!pt) return;
    if (customSpaces.length === 0) {
      setCustomSpaces([
        {
          id: newSpaceId(),
          label: form.openSky ? "Outdoor area" : "Main hall",
          kind: form.openSky ? "outdoor" : "indoor",
          points: [pt],
        },
      ]);
      setActiveSpaceIndex(0);
      return;
    }
    const activeIndex = Math.min(activeSpaceIndex, customSpaces.length - 1);
    const activeSpace = customSpaces[activeIndex];
    if (!activeSpace || activeSpace.points.length >= 60) return;
    const last = activeSpace.points[activeSpace.points.length - 1];
    if (last && Math.hypot(last.x - pt.x, last.y - pt.y) < 0.25) return;
    setCustomSpaces(
      customSpaces.map((space, index) =>
        index === activeIndex ? { ...space, points: [...space.points, pt] } : space
      )
    );
    setOutlineError(null);
  };

  const handleDotPointerDown = (
    event: React.PointerEvent<SVGCircleElement>,
    spaceIndex: number,
    pointIndex: number
  ) => {
    event.stopPropagation();
    event.preventDefault();
    setActiveSpaceIndex(spaceIndex);
    dragRef.current = { spaceIndex, pointIndex };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // ignore capture errors
    }
  };

  const handleOutlinePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current) return;
    const { spaceIndex, pointIndex } = dragRef.current;
    const pt = clientToOutlinePoint(event.clientX, event.clientY);
    if (!pt) return;
    setCustomSpaces((prev) =>
      prev.map((space, si) =>
        si === spaceIndex
          ? {
              ...space,
              points: space.points.map((p, pi) => (pi === pointIndex ? pt : p)),
            }
          : space
      )
    );
    setOutlineError(null);
  };

  const handleOutlinePointerUp = () => {
    dragRef.current = null;
  };

  const validateStep = (targetStep: number): string | null => {
    const title = form.title.trim();
    const guests = Math.round(Number(form.guestCount));
    const width = Number(form.widthM);
    const length = Number(form.lengthM);
    const ceiling = Number(form.ceilingHeightM);
    if (targetStep === 1) {
      if (!title) return "Give this plan a short title.";
      if (!EVENT_TYPE_OPTIONS.some((o) => o.id === form.eventType)) return "Choose an event type.";
    }
    if (targetStep === 2) {
      if (!Number.isFinite(guests) || guests < 1 || guests > 100000) return "Guests must be between 1 and 100,000.";
      if (!LAYOUT_OPTIONS.some((o) => o.value === form.layoutMode)) return "Choose a layout style.";
    }
    if (targetStep === 3) {
      if (!Number.isFinite(width) || width < 3 || width > 500) return "Room width must be between 3m and 500m.";
      if (!Number.isFinite(length) || length < 3 || length > 500) return "Room depth must be between 3m and 500m.";
      if (!form.openSky && (!Number.isFinite(ceiling) || ceiling <= 0 || ceiling > 100)) {
        return "Enter a ceiling height above 0m (up to 100m), or tick Open ground.";
      }
    }
    if (targetStep === 4 && form.shape === "l_shape") {
      const nw = Number(form.notch?.widthM);
      const nd = Number(form.notch?.depthM);
      if (!Number.isFinite(nw) || !Number.isFinite(nd) || nw <= 0 || nd <= 0) {
        return "Enter the L-shape cut-out width and depth.";
      }
      if (nw >= width - 3 || nd >= length - 3) {
        return "The L-shape cut-out must leave at least 3m in both directions.";
      }
    }
    if (targetStep === 4 && form.shape === "custom") {
      const problem = validateOutlineSpaces(customSpaces, width, length);
      if (problem) return problem;
    }
    return null;
  };

  const goNext = () => {
    const problem = validateStep(step);
    if (problem) {
      setLocalError(problem);
      return;
    }
    setLocalError(null);
    setStep((s) => Math.min(5, s + 1));
  };

  const goBack = () => {
    setLocalError(null);
    setStep((s) => Math.max(1, s - 1));
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    for (let s = 1; s <= 5; s++) {
      const problem = validateStep(s);
      if (problem) {
        setStep(s);
        setLocalError(problem);
        return;
      }
    }
    setLocalError(null);
    const title = form.title.trim() || "Event Plan";
    const guests = Math.round(Number(form.guestCount));
    const width = Number(form.widthM);
    const length = Number(form.lengthM);
    const ceiling = Number(form.ceilingHeightM);
    const shapeValue = form.shape === "l_shape" ? "l_shape" : form.shape === "custom" ? "custom" : "rect";
    onCreate(
      {
        ...form,
        title,
        guestCount: guests,
        widthM: width,
        lengthM: length,
        ceilingHeightM: form.openSky ? 4.6 : ceiling,
        shape: shapeValue,
        ...(shapeValue === "l_shape" && form.notch
          ? {
              notch: {
                widthM: Number(form.notch.widthM),
                depthM: Number(form.notch.depthM),
              },
            }
          : {}),
        ...(shapeValue === "custom"
          ? {
              spaces: customSpaces.map((space) => ({
                id: space.id,
                label: space.label,
                kind: space.kind,
                points: space.points.map((p) => ({
                  x: Math.round(Math.min(width, Math.max(0, p.x)) * 100) / 100,
                  y: Math.round(Math.min(length, Math.max(0, p.y)) * 100) / 100,
                })),
              })),
            }
          : {}),
      },
      photoItems.map((item) => item.file)
    );
  };

  const applyHelpUpdates = () => {
    if (!helpUpdates) return;
    setForm((prev) => ({
      ...prev,
      ...(helpUpdates.title !== undefined ? { title: helpUpdates.title } : {}),
      ...(helpUpdates.eventType !== undefined ? { eventType: helpUpdates.eventType } : {}),
      ...(helpUpdates.guestCount !== undefined ? { guestCount: helpUpdates.guestCount } : {}),
      ...(helpUpdates.layoutMode !== undefined ? { layoutMode: helpUpdates.layoutMode } : {}),
      ...(helpUpdates.widthM !== undefined ? { widthM: helpUpdates.widthM } : {}),
      ...(helpUpdates.lengthM !== undefined ? { lengthM: helpUpdates.lengthM } : {}),
      ...(helpUpdates.ceilingHeightM !== undefined ? { ceilingHeightM: helpUpdates.ceilingHeightM } : {}),
      ...(helpUpdates.openSky !== undefined ? { openSky: helpUpdates.openSky } : {}),
    }));
    setPresetId("");
    setHelpUpdates(null);
    setHelpApplied(true);
    setLocalError(null);
  };

  const sendHelp = async (override?: string) => {
    const text = (override ?? helpInput).trim();
    if (!text || helpBusy || busy) return;
    setHelpBusy(true);
    setHelpError(null);
    const history = helpMessages.slice(-6).map((m) => ({ role: m.role, content: m.content }));
    setHelpMessages((prev) => [...prev.slice(-11), { role: "user", content: text }]);
    setHelpInput("");
    try {
      const current: PlannerHelpContext = {
        eventType: activeType,
        title: form.title.trim() || undefined,
        guestCount: Number(form.guestCount) || undefined,
        layoutMode: form.layoutMode,
        widthM: Number(form.widthM) || undefined,
        lengthM: Number(form.lengthM) || undefined,
        ...(form.openSky ? { openSky: true } : { openSky: false, ceilingHeightM: Number(form.ceilingHeightM) || undefined }),
        step,
      };
      const res = await onPlannerHelp({ message: text, history, current });
      setHelpMessages((prev) => [...prev.slice(-11), { role: "assistant", content: res.reply }]);
      const updates = res.updates && Object.keys(res.updates).length > 0 ? res.updates : null;
      setHelpUpdates(updates);
      setHelpApplied(false);
    } catch (err) {
      setHelpError(err instanceof Error ? err.message : "The AI helper could not reply. Try again.");
    } finally {
      setHelpBusy(false);
    }
  };

  const step1ValidType = activeType;
  const notch = form.notch || { widthM: 0, depthM: 0 };
  const customAreaTotal = customSpaces.reduce(
    (sum, space) => sum + (space.points.length >= 3 ? polygonArea(space.points) : 0),
    0
  );
  const usableArea =
    form.shape === "custom"
      ? customAreaTotal
      : Number(form.widthM) > 0 && Number(form.lengthM) > 0
        ? Math.max(
            0,
            Number(form.widthM) * Number(form.lengthM) -
              (form.shape === "l_shape" ? Math.max(0, Number(notch.widthM) || 0) * Math.max(0, Number(notch.depthM) || 0) : 0)
          )
        : 0;
  const outlineW = Math.max(3, Number(form.widthM) || 10);
  const outlineL = Math.max(3, Number(form.lengthM) || 10);
  const outlineStroke = Math.max(0.035, Math.max(outlineW, outlineL) / 420);
  const outlineDotRadius = Math.max(0.16, Math.max(outlineW, outlineL) / 85);
  const outlineFont = Math.max(0.24, Math.max(outlineW, outlineL) / 62);
  const activeSpace =
    customSpaces.length > 0
      ? customSpaces[Math.min(activeSpaceIndex, customSpaces.length - 1)]
      : null;
  const helpUpdateLines = helpUpdates ? helpUpdateSummary(helpUpdates) : [];

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-plan-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && canClose && !busy) onClose();
      }}
    >
      <div className="relative my-6 w-full max-w-2xl rounded-3xl border border-[#3b3123] bg-[#15110d] p-6 text-[#f4eee2] shadow-2xl sm:p-7">
        {canClose && (
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="absolute right-4 top-4 rounded-full p-2 text-[#a19078] transition hover:bg-[#241d15] hover:text-white disabled:opacity-40"
            aria-label="Close new plan dialog"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        <div className="flex flex-wrap items-start justify-between gap-3 pr-9">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#d6b25e]">
              <Sparkles className="h-3.5 w-3.5" /> New event plan
            </p>
            <h2 id="new-plan-title" className="mt-2 font-display text-2xl font-extrabold tracking-tight text-[#fbf5e8]">
              Step {step} of 5 — {STEP_TITLES[step - 1]}
            </h2>
            <p className="mt-1.5 text-sm text-[#a99c88]">{STEP_HINTS[step - 1]}</p>
          </div>
          <button
            type="button"
            onClick={() => setHelpOpen((v) => !v)}
            aria-expanded={helpOpen}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[11px] font-bold transition ${
              helpOpen
                ? "border-[#d6b25e] bg-[#2a2012] text-[#f6e7c4]"
                : "border-[#3a3024] bg-[#17120e] text-[#d8cab4] hover:border-[#c9a24f]"
            }`}
          >
            <MessageCircle className="h-3.5 w-3.5" /> Help me plan
          </button>
        </div>

        {/* Step progress */}
        <div className="mt-4 flex items-center gap-1.5" aria-label="Planner progress">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              disabled={busy || n > step + 1}
              onClick={() => {
                if (n <= step) setStep(n);
                else if (n === step + 1) goNext();
              }}
              title={`Step ${n}: ${STEP_TITLES[n - 1]}`}
              aria-label={`Step ${n}: ${STEP_TITLES[n - 1]}`}
              aria-current={n === step ? "step" : undefined}
              className={`h-1.5 flex-1 rounded-full transition ${
                n === step ? "bg-[#d6b25e]" : n < step ? "bg-[#7b6338]" : "bg-[#2d261d]"
              }`}
            />
          ))}
        </div>

        {/* Optional help chat — only helps fill this same wizard */}
        {helpOpen && (
          <div className="mt-4 rounded-2xl border border-[#3a3024] bg-[#110e0b] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#f1dfbb]">
                <MessageCircle className="h-3.5 w-3.5 text-[#7dd3fc]" /> Help me plan
              </p>
              <span className="text-[9.5px] text-[#8f8069]">Guides these 5 steps only — same Studio</span>
            </div>
            <p className="mt-1 text-[10px] leading-snug text-[#8f8069]">
              Ask naturally, like “Plan a 150-guest wedding in a 24m × 16m hall” or “I want a birthday party
              with standing guests”. I’ll suggest answers for the steps; nothing is saved until you create the plan.
            </p>
            {helpMessages.length > 0 && (
              <div className="mt-2.5 max-h-44 space-y-2 overflow-y-auto pr-1">
                {helpMessages.map((m, index) => (
                  <div
                    key={`${index}-${m.content.slice(0, 12)}`}
                    className={`rounded-xl px-3 py-2 text-[11px] leading-relaxed ${
                      m.role === "user"
                        ? "ml-8 bg-[#2a2012] text-[#f2e4c8]"
                        : "mr-4 border border-[#2b2a24] bg-[#171513] text-[#d7c8b0]"
                    }`}
                  >
                    {m.content}
                  </div>
                ))}
              </div>
            )}
            {helpMessages.length === 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[
                  "150-guest wedding in a 24m x 16m hall",
                  "80 guests, birthday, cocktail style",
                  "Concert for 300 in open ground",
                ].map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    disabled={helpBusy || busy}
                    onClick={() => void sendHelp(suggestion)}
                    className="rounded-full border border-[#3a3024] bg-[#19140f] px-2.5 py-1 text-[10px] text-[#c7b89f] transition hover:border-[#c9a24f] disabled:opacity-45"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
            {helpUpdates && (
              <div className="mt-2.5 rounded-xl border border-[#4a3c24] bg-[#1c160e] p-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wide text-[#d6b25e]">
                  Suggested answers
                </p>
                <ul className="mt-1 space-y-0.5 text-[10.5px] text-[#d8c9b2]">
                  {helpUpdateLines.map((line) => (
                    <li key={line}>• {line}</li>
                  ))}
                </ul>
                <button
                  type="button"
                  disabled={helpBusy || busy}
                  onClick={applyHelpUpdates}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#e0bb6c] to-[#c99a41] px-2.5 py-1 text-[10.5px] font-bold text-[#1b1308] disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Apply suggested answers
                </button>
              </div>
            )}
            {helpApplied && (
              <p className="mt-2 inline-flex items-center gap-1.5 text-[10px] font-semibold text-[#8fe3b3]">
                <CheckCircle2 className="h-3 w-3" /> Answers applied below — check the steps and adjust anything.
              </p>
            )}
            {helpError && <p className="mt-2 text-[10.5px] text-[#ffb4bc]">{helpError}</p>}
            <div className="mt-2.5 flex items-center gap-1.5">
              <input
                type="text"
                value={helpInput}
                onChange={(event) => setHelpInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void sendHelp();
                  }
                }}
                maxLength={600}
                disabled={helpBusy || busy}
                placeholder="Ask the planning helper…"
                aria-label="Message the planning helper"
                className="min-w-0 flex-1 rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3 py-2 text-xs outline-none placeholder:text-[#6d6150] focus:border-[#c9a24f] disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() => void sendHelp()}
                disabled={helpBusy || busy || !helpInput.trim()}
                aria-label="Send planning helper message"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#4d3d22] bg-[#221a10] text-[#e6c37c] transition hover:border-[#c9a24f] disabled:opacity-40"
              >
                {helpBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        )}

        <form onSubmit={submit} className="mt-5 space-y-4">
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <p className="mb-2 text-xs font-semibold text-[#c5b9a4]">Event type</p>
                <div className="flex flex-wrap gap-1.5">
                  {EVENT_TYPE_OPTIONS.map((option) => {
                    const active = activeType === option.id;
                    const TypeIcon = eventTypeIcon(option.id);
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => selectEventType(option.id)}
                        disabled={busy}
                        title={option.hint}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                          active
                            ? "bg-[#d6b25e] text-[#1a1308]"
                            : "border border-[#3a3024] bg-[#1a1510] text-[#cfc0a7] hover:border-[#c9a24f]"
                        }`}
                      >
                        <TypeIcon className="h-3.5 w-3.5" /> {option.label}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-[10.5px] text-[#8f8069]">
                  {EVENT_TYPE_OPTIONS.find((o) => o.id === step1ValidType)?.hint}
                </p>
              </div>
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-[#c5b9a4]">Plan title</span>
                <input
                  type="text"
                  value={form.title}
                  onChange={(event) => update("title", event.target.value)}
                  maxLength={120}
                  className="w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3.5 py-2.5 text-sm outline-none focus:border-[#c9a24f]"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-[#c5b9a4]">
                  Or start from a preset <span className="font-normal text-[#8f8069]">(fills all steps — optional)</span>
                </span>
                <select
                  value={presetId}
                  onChange={(event) => applyPreset(event.target.value)}
                  disabled={busy}
                  className="w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3.5 py-2.5 text-sm outline-none focus:border-[#c9a24f]"
                >
                  <option value="">Choose a preset…</option>
                  {presetsForType.map((preset) => (
                    <option key={preset.id} value={preset.id} className="bg-[#15110d]">
                      {preset.name} — {preset.badge}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-[#c5b9a4]">Guests</span>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  value={form.guestCount}
                  onChange={(event) => update("guestCount", Number(event.target.value))}
                  className="w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3.5 py-2.5 text-sm outline-none focus:border-[#c9a24f]"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-[#c5b9a4]">Seating style</span>
                <select
                  value={form.layoutMode}
                  onChange={(event) => update("layoutMode", event.target.value)}
                  className="w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3.5 py-2.5 text-sm outline-none focus:border-[#c9a24f]"
                >
                  {LAYOUT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value} className="bg-[#15110d]">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-[10.5px] leading-snug text-[#8f8069] sm:col-span-2">
                You can change the layout later in the Studio. AI does not decide your guest count or seating style.
              </p>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-[#c5b9a4]">Room width (m) — left to right</span>
                  <input
                    type="number"
                    min={3}
                    max={500}
                    step={0.5}
                    value={form.widthM}
                    onChange={(event) => update("widthM", Number(event.target.value))}
                    className="w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3.5 py-2.5 text-sm outline-none focus:border-[#c9a24f]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-semibold text-[#c5b9a4]">Room depth (m) — stage to entrance</span>
                  <input
                    type="number"
                    min={3}
                    max={500}
                    step={0.5}
                    value={form.lengthM}
                    onChange={(event) => update("lengthM", Number(event.target.value))}
                    className="w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3.5 py-2.5 text-sm outline-none focus:border-[#c9a24f]"
                  />
                </label>
                <label className={`block ${form.openSky ? "opacity-50" : ""}`}>
                  <span className="mb-1.5 block text-xs font-semibold text-[#c5b9a4]">Ceiling height (m)</span>
                  <input
                    type="number"
                    min={2.2}
                    max={100}
                    step={0.1}
                    disabled={form.openSky}
                    value={form.ceilingHeightM}
                    onChange={(event) => update("ceilingHeightM", Number(event.target.value))}
                    className="w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3.5 py-2.5 text-sm outline-none focus:border-[#c9a24f] disabled:cursor-not-allowed"
                  />
                </label>
                <label className="flex items-center gap-2.5 self-end rounded-xl border border-[#332b20] bg-[#1a1510] px-3.5 py-2.5 text-sm text-[#d9cfbd]">
                  <input
                    type="checkbox"
                    checked={form.openSky}
                    onChange={(event) => update("openSky", event.target.checked)}
                    className="h-4 w-4 accent-[#d6b25e]"
                  />
                  Open ground / open-sky venue
                </label>
              </div>
              <p className="text-[10.5px] leading-snug text-[#8f8069]">
                These dimensions are required and stay the source of truth. Photos are planning references only and
                never change these numbers.
              </p>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="grid gap-2.5 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => selectShape("rect")}
                  aria-pressed={form.shape !== "l_shape" && form.shape !== "custom"}
                  className={`rounded-2xl border p-3.5 text-left transition ${
                    form.shape !== "l_shape" && form.shape !== "custom"
                      ? "border-[#d6b25e] bg-[#251d13]"
                      : "border-[#332b20] bg-[#1a1510] hover:border-[#6b5736]"
                  }`}
                >
                  <span className="block text-sm font-bold text-[#f7f0e2]">Rectangle</span>
                  <span className="mt-1 block text-[11px] leading-snug text-[#a99c88]">
                    Standard rectangular hall, lawn or terrace.
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setForm((prev) => ({
                      ...prev,
                      shape: "l_shape",
                      notch: prev.notch || {
                        widthM: Math.max(1, Math.round(Number(prev.widthM) * 0.25 * 2) / 2),
                        depthM: Math.max(1, Math.round(Number(prev.lengthM) * 0.25 * 2) / 2),
                      },
                    }));
                    setPresetId("");
                    setLocalError(null);
                  }}
                  aria-pressed={form.shape === "l_shape"}
                  className={`rounded-2xl border p-3.5 text-left transition ${
                    form.shape === "l_shape"
                      ? "border-[#d6b25e] bg-[#251d13]"
                      : "border-[#332b20] bg-[#1a1510] hover:border-[#6b5736]"
                  }`}
                >
                  <span className="block text-sm font-bold text-[#f7f0e2]">L-shaped room</span>
                  <span className="mt-1 block text-[11px] leading-snug text-[#a99c88]">
                    A rectangular room with the north-east corner cut out.
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => selectShape("custom")}
                  aria-pressed={form.shape === "custom"}
                  className={`rounded-2xl border p-3.5 text-left transition ${
                    form.shape === "custom"
                      ? "border-[#d6b25e] bg-[#251d13]"
                      : "border-[#332b20] bg-[#1a1510] hover:border-[#6b5736]"
                  }`}
                >
                  <span className="block text-sm font-bold text-[#f7f0e2]">Custom outline</span>
                  <span className="mt-1 block text-[11px] leading-snug text-[#a99c88]">
                    Dot-to-dot straight walls, multiple halls or outdoor boundaries.
                  </span>
                </button>
              </div>
              {form.shape === "l_shape" && (
                <div className="grid gap-4 rounded-2xl border border-[#342b20] bg-[#110e0b] p-3.5 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-[#c5b9a4]">Cut-out width (m)</span>
                    <input
                      type="number"
                      min={0.5}
                      step={0.5}
                      value={form.notch?.widthM ?? ""}
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          shape: "l_shape",
                          notch: {
                            widthM: Number(event.target.value),
                            depthM: prev.notch?.depthM ?? 0,
                          },
                        }))
                      }
                      className="w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3.5 py-2.5 text-sm outline-none focus:border-[#c9a24f]"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-[#c5b9a4]">Cut-out depth (m)</span>
                    <input
                      type="number"
                      min={0.5}
                      step={0.5}
                      value={form.notch?.depthM ?? ""}
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          shape: "l_shape",
                          notch: {
                            widthM: prev.notch?.widthM ?? 0,
                            depthM: Number(event.target.value),
                          },
                        }))
                      }
                      className="w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3.5 py-2.5 text-sm outline-none focus:border-[#c9a24f]"
                    />
                  </label>
                  <p className="text-[10.5px] leading-snug text-[#8f8069] sm:col-span-2">
                    The cut-out must leave at least 3m in both directions. The initial layout stays in the main
                    rectangle; the cut-out is excluded from usable floor area.
                  </p>
                </div>
              )}
              {form.shape === "custom" && (
                <div className="space-y-3 rounded-2xl border border-[#342b20] bg-[#110e0b] p-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#e8dcc8]">Dot-to-dot room outline</p>
                      <p className="mt-0.5 text-[10.5px] leading-snug text-[#8f8069]">
                        Click inside the box to place dots — straight lines connect them in order. Drag any dot to
                        adjust. The first space is the primary hall used for auto-layout.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => addCustomSpace("indoor")}
                        disabled={busy || customSpaces.length >= 8}
                        className={MINI_BTN}
                      >
                        <Plus className="h-3 w-3" /> Indoor hall
                      </button>
                      <button
                        type="button"
                        onClick={() => addCustomSpace("outdoor")}
                        disabled={busy || customSpaces.length >= 8}
                        className={MINI_BTN}
                      >
                        <Plus className="h-3 w-3" /> Outdoor boundary
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {customSpaces.map((space, index) => {
                      const active = index === activeSpaceIndex;
                      return (
                        <button
                          key={space.id}
                          type="button"
                          onClick={() => setActiveSpaceIndex(index)}
                          aria-pressed={active}
                          className={`inline-flex max-w-full items-center gap-1.5 truncate rounded-full border px-2.5 py-1 text-[10.5px] font-semibold transition ${
                            active
                              ? space.kind === "outdoor"
                                ? "border-[#7bc99a] bg-[#183022] text-[#d7f5e3]"
                                : "border-[#d6b25e] bg-[#2a2012] text-[#f6e7c4]"
                              : "border-[#332b20] bg-[#15110d] text-[#b2a38c] hover:border-[#6b5736]"
                          }`}
                        >
                          <span className={`h-2 w-2 shrink-0 rounded-full ${space.kind === "outdoor" ? "bg-[#7bc99a]" : "bg-[#d6b25e]"}`} />
                          <span className="truncate">
                            {index === 0 ? "Primary · " : ""}
                            {space.label || `Space ${index + 1}`} ({space.points.length})
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="rounded-xl border border-[#3a3024] bg-[#0f0c09] p-2">
                    <svg
                      ref={svgRef}
                      viewBox={`0 0 ${outlineW} ${outlineL}`}
                      className="block h-auto max-h-[320px] w-full cursor-crosshair touch-none select-none rounded-lg bg-[#0f0c09]"
                      preserveAspectRatio="xMidYMid meet"
                      onPointerDown={handleOutlinePointerDown}
                      onPointerMove={handleOutlinePointerMove}
                      onPointerUp={handleOutlinePointerUp}
                      onPointerCancel={handleOutlinePointerUp}
                      role="application"
                      aria-label="Dot-to-dot room outline editor"
                    >
                      <defs>
                        <pattern id="outline-grid" width="1" height="1" patternUnits="userSpaceOnUse">
                          <path
                            d="M 1 0 L 0 0 0 1"
                            fill="none"
                            stroke="#2b241b"
                            strokeWidth={outlineStroke * 0.5}
                          />
                        </pattern>
                      </defs>
                      <rect x={0} y={0} width={outlineW} height={outlineL} fill="#14110d" />
                      <rect x={0} y={0} width={outlineW} height={outlineL} fill="url(#outline-grid)" />
                      <rect
                        x={0}
                        y={0}
                        width={outlineW}
                        height={outlineL}
                        fill="none"
                        stroke="#4a3c29"
                        strokeWidth={outlineStroke * 1.2}
                        strokeDasharray={`${outlineStroke * 6} ${outlineStroke * 4}`}
                      />
                      {customSpaces.map((space, spaceIndex) => {
                        const active = spaceIndex === activeSpaceIndex;
                        const pointsStr = space.points.map((p) => `${p.x},${p.y}`).join(" ");
                        const stroke =
                          space.kind === "outdoor"
                            ? active
                              ? "#86efac"
                              : "#4f9c6a"
                            : active
                              ? "#f0cf85"
                              : "#9a8359";
                        const fill =
                          space.kind === "outdoor"
                            ? "rgba(134,239,172,0.12)"
                            : "rgba(214,178,94,0.14)";
                        const centroid =
                          space.points.length >= 3 ? spaceCentroid(space.points) : null;
                        const outlinePoints =
                          space.points.length >= 2
                            ? [...space.points, ...(space.points.length >= 3 ? [space.points[0]] : [])]
                                .map((p) => `${p.x},${p.y}`)
                                .join(" ")
                            : "";
                        return (
                          <g key={space.id}>
                            {space.points.length >= 3 && (
                              <polygon points={pointsStr} fill={fill} stroke="none" pointerEvents="none" />
                            )}
                            {outlinePoints && (
                              <polyline
                                points={outlinePoints}
                                fill="none"
                                stroke={stroke}
                                strokeWidth={outlineStroke * (active ? 1.8 : 1.2)}
                                strokeDasharray={
                                  space.points.length >= 3
                                    ? undefined
                                    : `${outlineStroke * 4} ${outlineStroke * 3}`
                                }
                                strokeLinejoin="round"
                                pointerEvents="none"
                              />
                            )}
                            {centroid && (
                              <text
                                x={centroid.x}
                                y={centroid.y}
                                textAnchor="middle"
                                fontSize={outlineFont}
                                fontWeight={700}
                                fill={stroke}
                                pointerEvents="none"
                                style={{
                                  paintOrder: "stroke",
                                  stroke: "#0f0c09",
                                  strokeWidth: outlineFont * 0.35,
                                }}
                              >
                                {space.label}
                                {space.kind === "outdoor" ? " (outdoor)" : ""}
                              </text>
                            )}
                            {space.points.map((p, pointIndex) => (
                              <circle
                                key={`${space.id}-${pointIndex}`}
                                cx={p.x}
                                cy={p.y}
                                r={outlineDotRadius * (active ? 1 : 0.8)}
                                fill={active ? "#f4d48c" : stroke}
                                stroke="#0f0c09"
                                strokeWidth={outlineStroke * 0.8}
                                style={{ cursor: "grab" }}
                                onPointerDown={(event) =>
                                  handleDotPointerDown(event, spaceIndex, pointIndex)
                                }
                              />
                            ))}
                          </g>
                        );
                      })}
                    </svg>
                  </div>

                  {activeSpace && (
                    <div className="space-y-2 rounded-xl border border-[#302820] bg-[#15110d] p-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={activeSpace.label}
                          maxLength={60}
                          aria-label="Active space label"
                          onChange={(event) =>
                            updateActiveSpace((space) => ({ ...space, label: event.target.value }))
                          }
                          className="min-w-0 flex-1 rounded-lg border border-[#3a3024] bg-[#0f0c09] px-2.5 py-1.5 text-xs text-[#f4eee2] outline-none focus:border-[#c9a24f]"
                        />
                        <div className="flex overflow-hidden rounded-lg border border-[#3a3024]">
                          <button
                            type="button"
                            onClick={() =>
                              updateActiveSpace((space) => ({ ...space, kind: "indoor" }))
                            }
                            aria-pressed={activeSpace.kind === "indoor"}
                            className={`px-2.5 py-1.5 text-[10.5px] font-bold ${
                              activeSpace.kind === "indoor"
                                ? "bg-[#d6b25e] text-[#1a1308]"
                                : "bg-[#15110d] text-[#b8a98f]"
                            }`}
                          >
                            Indoor
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateActiveSpace((space) => ({ ...space, kind: "outdoor" }))
                            }
                            aria-pressed={activeSpace.kind === "outdoor"}
                            className={`px-2.5 py-1.5 text-[10.5px] font-bold ${
                              activeSpace.kind === "outdoor"
                                ? "bg-[#7bc99a] text-[#102015]"
                                : "bg-[#15110d] text-[#b8a98f]"
                            }`}
                          >
                            Outdoor
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveSpace((space) => ({
                              ...space,
                              points: space.points.slice(0, -1),
                            }))
                          }
                          disabled={activeSpace.points.length === 0}
                          className={MINI_BTN}
                        >
                          <Undo2 className="h-3 w-3" /> Undo dot
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveSpace((space) => ({ ...space, points: [] }))
                          }
                          disabled={activeSpace.points.length === 0}
                          className={MINI_BTN}
                        >
                          <Trash2 className="h-3 w-3" /> Clear dots
                        </button>
                        {activeSpaceIndex > 0 && (
                          <button type="button" onClick={moveActiveToPrimary} className={MINI_BTN}>
                            <MapPin className="h-3 w-3" /> Make primary
                          </button>
                        )}
                        {customSpaces.length > 1 && (
                          <button type="button" onClick={removeActiveSpace} className={MINI_BTN}>
                            Remove space
                          </button>
                        )}
                        <span className="ml-auto text-[10px] text-[#8f8069]">
                          {activeSpace.points.length >= 3
                            ? `${Math.round(polygonArea(activeSpace.points))} m²`
                            : `${activeSpace.points.length} dot${activeSpace.points.length === 1 ? "" : "s"}`}
                          {activeSpaceIndex === 0 ? " · primary (auto-layout)" : " · manual placement"}
                        </span>
                      </div>
                    </div>
                  )}
                  {outlineError && <p className="text-[10.5px] text-[#ffb4bc]">{outlineError}</p>}
                  <p className="text-[10px] leading-snug text-[#7d705f]">
                    Dots snap to 0.5m and stay inside the entered room bounds. Straight lines only (no curves).
                    Auto-layout uses the largest fitting rectangle inside the primary space; extra halls and
                    outdoor areas are for manual placement. Exits are preliminary assumed positions — verify walls,
                    openings and boundaries on site.
                  </p>
                </div>
              )}
              <p className="text-[10.5px] leading-snug text-[#8f8069]">
                Approx. usable area: <b className="text-[#d9ccb7]">{usableArea > 0 ? `${Math.round(usableArea)} m²` : "—"}</b>.
                {form.shape === "custom"
                  ? ` ${customSpaces.length} custom space${customSpaces.length === 1 ? "" : "s"}.`
                  : " Choose Custom outline for dot-to-dot walls, multiple halls and outdoor boundaries."}
              </p>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#342b20] bg-[#110e0b] p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#c7a85f]">Plan summary</p>
                <div className="mt-2 grid gap-x-4 gap-y-1 text-[11px] text-[#c9bca6] sm:grid-cols-2">
                  <span><b className="text-[#efe2ca]">Title:</b> {form.title.trim() || "Event plan"}</span>
                  <span>
                    <b className="text-[#efe2ca]">Type:</b>{" "}
                    {EVENT_TYPE_OPTIONS.find((o) => o.id === activeType)?.label || activeType}
                  </span>
                  <span><b className="text-[#efe2ca]">Guests:</b> {Math.round(Number(form.guestCount)) || "—"}</span>
                  <span>
                    <b className="text-[#efe2ca]">Layout:</b>{" "}
                    {(LAYOUT_OPTIONS.find((o) => o.value === form.layoutMode)?.label || form.layoutMode).split(" — ")[0]}
                  </span>
                  <span>
                    <b className="text-[#efe2ca]">Room:</b> {form.widthM}m × {form.lengthM}m
                    {form.shape === "l_shape"
                      ? ` (L-shape, cut-out ${notch.widthM}m × ${notch.depthM}m)`
                      : form.shape === "custom"
                        ? ` (custom outline · ${customSpaces.length} space${
                            customSpaces.length === 1 ? "" : "s"
                          } · ${Math.round(usableArea)} m²)`
                        : ""}
                  </span>
                  <span>
                    <b className="text-[#efe2ca]">Venue:</b> {form.openSky ? "Open sky / open ground" : `${form.ceilingHeightM}m ceiling`}
                  </span>
                </div>
              </div>

              <div className="rounded-2xl border border-[#342b20] bg-[#110e0b] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[#e8dcc8]">
                      Venue &amp; reference photos{" "}
                      <span className="font-normal text-[#8f8069]">(optional · {photoItems.length}/{MAX_VENUE_PHOTOS})</span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#8f8069]">
                      First {AI_PHOTO_LIMIT} photos are used for an optional AI venue brief. Photos never change your
                      entered dimensions.
                    </p>
                  </div>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    className="hidden"
                    onChange={(event) => addPhotoFiles(event.target.files)}
                  />
                  <button
                    type="button"
                    disabled={busy || photoItems.length >= MAX_VENUE_PHOTOS}
                    onClick={() => photoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#4d3d22] bg-[#221a10] px-3 py-1.5 text-[11px] font-semibold text-[#e6c37c] transition hover:border-[#c9a24f] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    {photoItems.length >= MAX_VENUE_PHOTOS ? "Limit reached" : "Add photos"}
                  </button>
                </div>
                {photoError && <p className="mt-2 text-[11px] text-[#ffb4bc]">{photoError}</p>}
                {photoItems.length > 0 && (
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {photoItems.map((item, index) => (
                      <div
                        key={`${item.file.name}-${index}`}
                        className="overflow-hidden rounded-xl border border-[#342b20] bg-[#1a1510]"
                      >
                        <div className="h-16 bg-[#0f0c09]">
                          <img src={item.url} alt={item.file.name} className="h-full w-full object-cover" />
                        </div>
                        <div className="flex items-center justify-between gap-1 px-2 py-1">
                          <span className="truncate text-[10px] text-[#b9a98f]" title={item.file.name}>
                            {index < AI_PHOTO_LIMIT ? "AI · " : ""}
                            {item.file.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => removePhotoAt(index)}
                            className="shrink-0 rounded-md p-1 text-[#9a7669] transition hover:bg-[#2a1b16] hover:text-[#ffb4a6]"
                            aria-label={`Remove ${item.file.name}`}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <p className="mt-2 text-[10px] leading-snug text-[#7d705f]">
                  AI venue brief is an estimate from photos only — verify on site. You can also add or change photos
                  later inside the Studio.
                </p>
              </div>
            </div>
          )}

          {(localError || error) && (
            <div className="rounded-xl border border-[#6b2d34] bg-[#2a1317] px-3.5 py-2.5 text-xs leading-relaxed text-[#ffb4bc]">
              {localError || error}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2.5 border-t border-[#2d261d] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] leading-snug text-[#8e816e]">
              {step === 5
                ? photoItems.length > 0
                  ? "Creates the plan, uploads photos, then runs one small AI venue brief. Your entered dimensions remain the source of truth."
                  : "Creates the plan in the main Studio. Add photos later if you want an AI brief."
                : `Step ${step} of 5 — you can go back anytime.`}
            </p>
            <div className="flex shrink-0 items-center justify-end gap-2">
              {step > 1 && (
                <button
                  type="button"
                  onClick={goBack}
                  disabled={busy}
                  className="shrink-0 whitespace-nowrap rounded-xl border border-[#3d3325] px-4 py-2.5 text-sm font-semibold text-[#d6c9b4] transition hover:border-[#6b5736] disabled:opacity-50"
                >
                  Back
                </button>
              )}
              {step < 5 ? (
                <button
                  key="wizard-next"
                  type="button"
                  onClick={(event) => {
                    event.preventDefault();
                    goNext();
                  }}
                  disabled={busy}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-5 py-2.5 text-sm font-bold text-[#1b1308] transition hover:brightness-105 disabled:opacity-60"
                >
                  Next <ChevronRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  key="wizard-create"
                  type="submit"
                  disabled={busy}
                  className="inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-5 py-2.5 text-sm font-bold text-[#1b1308] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  {busy
                    ? photoItems.length > 0
                      ? "Building plan & AI brief…"
                      : "Building 3D venue…"
                    : photoItems.length > 0
                      ? "Create plan & AI brief"
                      : "Create 3D event plan"}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
