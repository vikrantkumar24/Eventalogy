"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Cake,
  CheckCircle2,
  ChevronRight,
  Gem,
  GraduationCap,
  ImagePlus,
  Loader2,
  MessageCircle,
  Music,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Trees,
  Upload,
  X,
} from "lucide-react";
import {
  generateDesign,
  plannerHelp,
  uploadVenuePhoto,
  type PlannerHelpContext,
  type PlannerHelpResponse,
  type PlannerHelpUpdates,
} from "@/components/wedding3d/api";
import { getIdTokenSafe } from "@/components/wedding3d/firebaseAuth";
import {
  EVENT_PRESETS,
  EVENT_TYPE_OPTIONS,
  LAYOUT_OPTIONS,
  type EventTypeId,
} from "@/components/wedding3d/presets";
import {
  polygonArea,
  spaceCentroid,
  validateOutlineSpaces,
} from "@/components/wedding3d/roomOutline";
import type { CreatePlanInput, RoomOutlinePoint, RoomSpace } from "@/components/wedding3d/types";
import { useStudioSession } from "./StudioSession";
import { joinStudioPath, studioHref, useStudioBase } from "./studioPaths";

function eventTypeIcon(id: EventTypeId) {
  if (id === "wedding") return Trees;
  if (id === "corporate_conference") return Briefcase;
  if (id === "birthday") return Cake;
  if (id === "concert_festival") return Music;
  return GraduationCap;
}

const MAX_VENUE_PHOTOS = 8;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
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

const MINI_BTN =
  "inline-flex items-center gap-1 rounded-lg border border-[#3a3024] bg-[#1a1510] px-2 py-1 text-[10.5px] font-semibold text-[#d0c2aa] transition hover:border-[#c9a24f] disabled:cursor-not-allowed disabled:opacity-40";

const FIELD =
  "w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3.5 py-2.5 text-sm text-[#f4eee2] outline-none focus:border-[#c9a24f]";

function isAllowedPhoto(file: File): boolean {
  const type = (file.type || "").toLowerCase();
  if (["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(type)) return true;
  return /\.(jpe?g|png|webp)$/i.test(file.name || "");
}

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

export default function PlanWizard() {
  const { user } = useStudioSession();
  const base = useStudioBase();

  const [step, setStep] = useState(1);
  const [form, setForm] = useState<CreatePlanInput>(DEFAULT_INPUT);
  const [presetId, setPresetId] = useState<string>("palace");
  const [customSpaces, setCustomSpaces] = useState<RoomSpace[]>([]);
  const [activeSpaceIndex, setActiveSpaceIndex] = useState(0);
  const [outlineError, setOutlineError] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{ spaceIndex: number; pointIndex: number } | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [photoItems, setPhotoItems] = useState<Array<{ file: File; url: string }>>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const photoItemsRef = useRef(photoItems);

  // Optional "Help me plan" chat inside the same wizard.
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

  const buildInput = (): CreatePlanInput => {
    const title = form.title.trim() || "Event Plan";
    const guests = Math.round(Number(form.guestCount));
    const width = Number(form.widthM);
    const length = Number(form.lengthM);
    const ceiling = Number(form.ceilingHeightM);
    const shapeValue = form.shape === "l_shape" ? "l_shape" : form.shape === "custom" ? "custom" : "rect";
    return {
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
    };
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    if (step < 5) {
      goNext();
      return;
    }
    for (let s = 1; s <= 5; s++) {
      const problem = validateStep(s);
      if (problem) {
        setStep(s);
        setLocalError(problem);
        return;
      }
    }
    if (!user) {
      setSubmitError("Sign in again to create a plan.");
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const token = await getIdTokenSafe(user);
      const created = await generateDesign(token, buildInput());
      if (!created.designId) {
        throw new Error("The plan was created but no design id was returned.");
      }
      for (const item of photoItemsRef.current) {
        try {
          await uploadVenuePhoto(token, created.designId, item.file);
        } catch {
          // Photo upload is optional; continue even if one fails.
        }
      }
      window.location.assign(
        studioHref(`/workspace?designId=${encodeURIComponent(created.designId)}`)
      );
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Could not create this plan. Try again.");
      setSubmitting(false);
    }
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
    if (!text || helpBusy || submitting || !user) return;
    setHelpBusy(true);
    setHelpError(null);
    const history = helpMessages.slice(-6).map((m) => ({ role: m.role, content: m.content }));
    setHelpMessages((prev) => [...prev.slice(-11), { role: "user", content: text }]);
    setHelpInput("");
    try {
      const token = await getIdTokenSafe(user);
      const current: PlannerHelpContext = {
        eventType: activeType,
        title: form.title.trim() || undefined,
        guestCount: Number(form.guestCount) || undefined,
        layoutMode: form.layoutMode,
        widthM: Number(form.widthM) || undefined,
        lengthM: Number(form.lengthM) || undefined,
        ...(form.openSky
          ? { openSky: true }
          : { openSky: false, ceilingHeightM: Number(form.ceilingHeightM) || undefined }),
        step,
      };
      const res: PlannerHelpResponse = await plannerHelp(token, {
        message: text,
        history,
        current,
      });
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
              (form.shape === "l_shape"
                ? Math.max(0, Number(notch.widthM) || 0) * Math.max(0, Number(notch.depthM) || 0)
                : 0)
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
  const canGoNext = step < 5;

  const summaryRows = useMemo(
    () => [
      { label: "Event type", value: EVENT_TYPE_OPTIONS.find((o) => o.id === activeType)?.label || form.eventType },
      { label: "Title", value: form.title.trim() || "—" },
      { label: "Guests", value: String(form.guestCount) },
      { label: "Seating style", value: LAYOUT_OPTIONS.find((o) => o.value === form.layoutMode)?.label || form.layoutMode },
      {
        label: "Room",
        value: `${form.widthM}m × ${form.lengthM}m · ${
          form.openSky ? "Open sky" : `Ceiling ${form.ceilingHeightM}m`
        }`,
      },
      {
        label: "Outline",
        value:
          form.shape === "l_shape"
            ? `L-shape (cut-out ${notch.widthM}m × ${notch.depthM}m)`
            : form.shape === "custom"
              ? `Custom (${customSpaces.length} space${customSpaces.length === 1 ? "" : "s"})`
              : "Rectangle",
      },
      { label: "Usable area", value: `${Math.round(usableArea * 10) / 10} m²` },
    ],
    [activeType, form, notch, customSpaces.length, usableArea]
  );

  return (
    <div className="min-h-screen bg-[#0c0a08] text-[#f4eee2]">
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            "radial-gradient(900px circle at 12% 8%, rgba(214,178,94,0.12), transparent 58%), radial-gradient(700px circle at 88% 90%, rgba(232,160,168,0.08), transparent 58%)",
        }}
      />
      <div className="relative mx-auto flex min-h-screen w-full max-w-6xl flex-col px-4 py-5 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2a231a] pb-4">
          <a href={joinStudioPath("/", base)} className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#2a2013] to-[#1a140d] ring-1 ring-[#4b3c23]">
              <Gem className="h-4 w-4 text-[#e4bf72]" />
            </span>
            <div className="leading-tight">
              <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#b7a583]">EVENTALOGY</p>
              <p className="text-sm font-bold text-[#f8f1e4]">Studio · New plan</p>
            </div>
          </a>
          <div className="flex items-center gap-2">
            {user?.email && (
              <span className="hidden rounded-full border border-[#332b20] bg-[#15110d] px-3 py-1.5 text-[11px] text-[#b8aa93] sm:inline-block">
                {user.email}
              </span>
            )}
            <a
              href={joinStudioPath("/plan", base)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#3a3024] px-3 py-2 text-[11px] font-semibold text-[#c9bca6] transition hover:border-[#c9a24f] hover:text-white"
              title="Switch to the chat-first planner with Stud"
            >
              <MessageCircle className="h-3.5 w-3.5" /> Chat planner
            </a>
            <a
              href={joinStudioPath("/", base)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#3a3024] px-3 py-2 text-xs font-semibold text-[#c9bca6] transition hover:border-[#c9a24f] hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Home
            </a>
          </div>
        </header>

        <main className="grid flex-1 gap-5 py-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section className="rounded-3xl border border-[#3b3123] bg-[#15110d]/95 p-5 shadow-2xl sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#d6b25e]">
                  <Sparkles className="h-3.5 w-3.5" /> New event plan
                </p>
                <h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-[#fbf5e8] sm:text-3xl">
                  Step {step} of 5 — {STEP_TITLES[step - 1]}
                </h1>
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
            <div className="mt-5 grid grid-cols-5 gap-1.5" aria-label="Planner progress">
              {STEP_TITLES.map((title, index) => {
                const n = index + 1;
                const state = n === step ? "current" : n < step ? "done" : "upcoming";
                return (
                  <button
                    key={title}
                    type="button"
                    disabled={submitting || n > step + 1}
                    onClick={() => {
                      if (n <= step) setStep(n);
                      else if (n === step + 1) goNext();
                    }}
                    title={`Step ${n}: ${title}`}
                    className={`rounded-xl border px-2 py-2 text-left transition ${
                      state === "current"
                        ? "border-[#d6b25e] bg-[#251d13]"
                        : state === "done"
                          ? "border-[#4b3c23] bg-[#1a1510]"
                          : "border-[#2c251c] bg-[#120f0c] opacity-70"
                    }`}
                  >
                    <span
                      className={`block text-[10px] font-bold ${
                        state === "current" ? "text-[#e6c37c]" : "text-[#8f8069]"
                      }`}
                    >
                      {state === "done" ? "✓ Step" : "Step"} {n}
                    </span>
                    <span className="mt-0.5 hidden truncate text-[10px] text-[#b8aa93] sm:block">{title}</span>
                  </button>
                );
              })}
            </div>

            {helpOpen && (
              <div className="mt-4 rounded-2xl border border-[#3a3024] bg-[#110e0b] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#f1dfbb]">
                    <MessageCircle className="h-3.5 w-3.5 text-[#7dd3fc]" /> Help me plan
                  </p>
                  <span className="text-[9.5px] text-[#8f8069]">Guides these 5 steps only</span>
                </div>
                <p className="mt-1 text-[10px] leading-snug text-[#8f8069]">
                  Ask naturally, like “Plan a 150-guest wedding in a 24m × 16m hall”. Suggestions never save
                  anything until you create the plan.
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
                        disabled={helpBusy || submitting}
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
                      disabled={helpBusy || submitting}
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
                    disabled={helpBusy || submitting}
                    placeholder="Ask the planning helper…"
                    aria-label="Message the planning helper"
                    className="min-w-0 flex-1 rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3 py-2 text-xs text-[#f4eee2] outline-none placeholder:text-[#6d6150] focus:border-[#c9a24f] disabled:opacity-50"
                  />
                  <button
                    type="button"
                    onClick={() => void sendHelp()}
                    disabled={helpBusy || submitting || !helpInput.trim()}
                    aria-label="Send planning helper message"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#4d3d22] bg-[#221a10] text-[#e6c37c] transition hover:border-[#c9a24f] disabled:opacity-40"
                  >
                    {helpBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
            )}

            <form onSubmit={submit} className="mt-5 space-y-5">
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
                            disabled={submitting}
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
                      {EVENT_TYPE_OPTIONS.find((o) => o.id === activeType)?.hint}
                    </p>
                  </div>
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-[#c5b9a4]">Plan title</span>
                    <input
                      type="text"
                      value={form.title}
                      onChange={(event) => update("title", event.target.value)}
                      maxLength={120}
                      className={FIELD}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-[#c5b9a4]">
                      Or start from a preset{" "}
                      <span className="font-normal text-[#8f8069]">(fills all steps — optional)</span>
                    </span>
                    <select
                      value={presetId}
                      onChange={(event) => applyPreset(event.target.value)}
                      disabled={submitting}
                      className={FIELD}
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
                      className={FIELD}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold text-[#c5b9a4]">Seating style</span>
                    <select
                      value={form.layoutMode}
                      onChange={(event) => update("layoutMode", event.target.value)}
                      className={FIELD}
                    >
                      {LAYOUT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value} className="bg-[#15110d]">
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="text-[10.5px] leading-snug text-[#8f8069] sm:col-span-2">
                    You can change the layout later in the 2D planner. AI does not decide your guest count or
                    seating style.
                  </p>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="mb-1.5 block text-xs font-semibold text-[#c5b9a4]">
                        Room width (m) — left to right
                      </span>
                      <input
                        type="number"
                        min={3}
                        max={500}
                        step={0.5}
                        value={form.widthM}
                        onChange={(event) => update("widthM", Number(event.target.value))}
                        className={FIELD}
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1.5 block text-xs font-semibold text-[#c5b9a4]">
                        Room depth (m) — stage to entrance
                      </span>
                      <input
                        type="number"
                        min={3}
                        max={500}
                        step={0.5}
                        value={form.lengthM}
                        onChange={(event) => update("lengthM", Number(event.target.value))}
                        className={FIELD}
                      />
                    </label>
                    <label className={`block ${form.openSky ? "opacity-50" : ""}`}>
                      <span className="mb-1.5 block text-xs font-semibold text-[#c5b9a4]">
                        Ceiling height (m)
                      </span>
                      <input
                        type="number"
                        min={2.2}
                        max={100}
                        step={0.1}
                        disabled={form.openSky}
                        value={form.ceilingHeightM}
                        onChange={(event) => update("ceilingHeightM", Number(event.target.value))}
                        className={`${FIELD} disabled:cursor-not-allowed`}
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
                    These dimensions are required and stay the source of truth. Photos are planning references
                    only and never change these numbers.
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
                          className={FIELD}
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
                          className={FIELD}
                        />
                      </label>
                      <p className="text-[10.5px] leading-snug text-[#8f8069] sm:col-span-2">
                        The cut-out must leave at least 3m in both directions. The initial layout stays in the
                        main rectangle; the cut-out is excluded from usable floor area.
                      </p>
                    </div>
                  )}

                  {form.shape === "custom" && (
                    <div className="space-y-3 rounded-2xl border border-[#342b20] bg-[#110e0b] p-3.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#e8dcc8]">Dot-to-dot room outline</p>
                          <p className="mt-0.5 text-[10.5px] leading-snug text-[#8f8069]">
                            Click inside the box to place dots — straight lines connect them in order. Drag any
                            dot to adjust. The first space is the primary hall used for auto-layout.
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => addCustomSpace("indoor")}
                            disabled={submitting || customSpaces.length >= 8}
                            className={MINI_BTN}
                          >
                            <Plus className="h-3 w-3" /> Indoor hall
                          </button>
                          <button
                            type="button"
                            onClick={() => addCustomSpace("outdoor")}
                            disabled={submitting || customSpaces.length >= 8}
                            className={MINI_BTN}
                          >
                            <Plus className="h-3 w-3" /> Outdoor boundary
                          </button>
                          {activeSpace && activeSpaceIndex > 0 && (
                            <button type="button" onClick={moveActiveToPrimary} className={MINI_BTN}>
                              Make primary
                            </button>
                          )}
                          {customSpaces.length > 1 && (
                            <button type="button" onClick={removeActiveSpace} className={MINI_BTN}>
                              <Trash2 className="h-3 w-3" /> Remove space
                            </button>
                          )}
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
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${
                                  space.kind === "outdoor" ? "bg-[#7bc99a]" : "bg-[#d6b25e]"
                                }`}
                              />
                              <span className="truncate">
                                {index === 0 ? "Primary · " : ""}
                                {space.label || `Space ${index + 1}`} ({space.points.length})
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {activeSpace && (
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={activeSpace.label}
                            maxLength={40}
                            onChange={(event) =>
                              updateActiveSpace((space) => ({ ...space, label: event.target.value }))
                            }
                            aria-label="Space label"
                            className="min-w-0 flex-1 rounded-lg border border-[#3d3325] bg-[#0f0c09] px-2.5 py-1.5 text-[11px] text-[#f4eee2] outline-none focus:border-[#c9a24f]"
                          />
                          <select
                            value={activeSpace.kind}
                            onChange={(event) =>
                              updateActiveSpace((space) => ({
                                ...space,
                                kind: event.target.value === "outdoor" ? "outdoor" : "indoor",
                              }))
                            }
                            aria-label="Space kind"
                            className="rounded-lg border border-[#3d3325] bg-[#0f0c09] px-2.5 py-1.5 text-[11px] text-[#f4eee2] outline-none focus:border-[#c9a24f]"
                          >
                            <option value="indoor">Indoor</option>
                            <option value="outdoor">Outdoor</option>
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              updateActiveSpace((space) => ({ ...space, points: space.points.slice(0, -1) }))
                            }
                            disabled={activeSpace.points.length === 0}
                            className={MINI_BTN}
                          >
                            Undo dot
                          </button>
                          <button
                            type="button"
                            onClick={() => updateActiveSpace((space) => ({ ...space, points: [] }))}
                            disabled={activeSpace.points.length === 0}
                            className={MINI_BTN}
                          >
                            Clear dots
                          </button>
                        </div>
                      )}

                      <div className="rounded-xl border border-[#3a3024] bg-[#0f0c09] p-2">
                        <svg
                          ref={svgRef}
                          viewBox={`0 0 ${outlineW} ${outlineL}`}
                          className="block h-auto max-h-[340px] w-full cursor-crosshair touch-none select-none rounded-lg bg-[#0f0c09]"
                          preserveAspectRatio="xMidYMid meet"
                          onPointerDown={handleOutlinePointerDown}
                          onPointerMove={handleOutlinePointerMove}
                          onPointerUp={handleOutlinePointerUp}
                          onPointerCancel={handleOutlinePointerUp}
                          role="application"
                          aria-label="Dot-to-dot room outline editor"
                        >
                          <defs>
                            <pattern id="wizard-outline-grid" width="1" height="1" patternUnits="userSpaceOnUse">
                              <path
                                d="M 1 0 L 0 0 0 1"
                                fill="none"
                                stroke="#2b241b"
                                strokeWidth={outlineStroke * 0.5}
                              />
                            </pattern>
                          </defs>
                          <rect x={0} y={0} width={outlineW} height={outlineL} fill="#14110d" />
                          <rect x={0} y={0} width={outlineW} height={outlineL} fill="url(#wizard-outline-grid)" />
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
                            const centroid = space.points.length >= 3 ? spaceCentroid(space.points) : null;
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
                      {outlineError && <p className="text-[11px] text-[#ffb4bc]">{outlineError}</p>}
                      <p className="text-[10.5px] leading-snug text-[#8f8069]">
                        A space needs at least 3 dots. Usable area: {Math.round(customAreaTotal * 10) / 10} m²
                        {activeSpace ? ` · editing "${activeSpace.label || "space"}"` : ""}.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {step === 5 && (
                <div className="space-y-5">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#c5b9a4]">Venue / reference photos (optional)</p>
                        <p className="mt-0.5 text-[10.5px] text-[#8f8069]">
                          Up to {MAX_VENUE_PHOTOS} photos, 5 MB each (JPEG, PNG or WebP). They never change your
                          room dimensions.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => photoInputRef.current?.click()}
                        disabled={submitting || photoItems.length >= MAX_VENUE_PHOTOS}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#4d3d22] bg-[#221a10] px-3 py-2 text-xs font-semibold text-[#e6c37c] transition hover:border-[#c9a24f] disabled:opacity-50"
                      >
                        <ImagePlus className="h-3.5 w-3.5" /> Add photos
                      </button>
                      <input
                        ref={photoInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        className="hidden"
                        onChange={(event) => addPhotoFiles(event.target.files)}
                      />
                    </div>
                    {photoError && <p className="mt-2 text-[11px] text-[#ffb4bc]">{photoError}</p>}
                    {photoItems.length > 0 ? (
                      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {photoItems.map((item, index) => (
                          <div
                            key={`${item.file.name}-${index}`}
                            className="group relative overflow-hidden rounded-xl border border-[#3a3024] bg-[#0f0c09]"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={item.url}
                              alt={item.file.name}
                              className="h-24 w-full object-cover"
                            />
                            <p className="truncate px-2 py-1 text-[9.5px] text-[#b8aa93]">{item.file.name}</p>
                            <button
                              type="button"
                              onClick={() => removePhotoAt(index)}
                              aria-label={`Remove ${item.file.name}`}
                              className="absolute right-1.5 top-1.5 rounded-full bg-black/70 p-1 text-white opacity-90 transition hover:bg-black"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="mt-3 flex items-center gap-2 rounded-xl border border-dashed border-[#3a3024] bg-[#110e0b] px-4 py-5 text-xs text-[#8f8069]">
                        <Upload className="h-4 w-4" /> No photos added — you can skip this and add them later.
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-[#342b20] bg-[#110e0b] p-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#d6b25e]">Review your plan</p>
                    <dl className="mt-3 grid gap-x-6 gap-y-2 text-xs sm:grid-cols-2">
                      {summaryRows.map((row) => (
                        <div key={row.label} className="flex items-baseline justify-between gap-3 border-b border-[#221c14] pb-1.5">
                          <dt className="text-[#8f8069]">{row.label}</dt>
                          <dd className="text-right font-semibold text-[#e8dcc8]">{row.value}</dd>
                        </div>
                      ))}
                    </dl>
                    <p className="mt-3 text-[10.5px] leading-snug text-[#8f8069]">
                      Creating the plan builds your initial layout on the backend and opens the editable 2D
                      planner workspace.
                    </p>
                  </div>

                  {submitError && (
                    <div className="rounded-xl border border-[#6b2d34] bg-[#2a1317] px-3.5 py-2.5 text-xs text-[#ffb4bc]">
                      {submitError}
                    </div>
                  )}
                </div>
              )}

              {localError && (
                <div className="rounded-xl border border-[#6b2d34] bg-[#2a1317] px-3.5 py-2.5 text-xs text-[#ffb4bc]">
                  {localError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2a231a] pt-4">
                <button
                  type="button"
                  onClick={goBack}
                  disabled={step === 1 || submitting}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#3a3024] px-4 py-2.5 text-sm font-semibold text-[#d8cab4] transition hover:border-[#c9a24f] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowLeft className="h-4 w-4" /> Back
                </button>
                {canGoNext ? (
                  <button
                    type="button"
                    onClick={goNext}
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-5 py-2.5 text-sm font-bold text-[#1b1308] transition hover:brightness-105"
                  >
                    Continue <ChevronRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-5 py-2.5 text-sm font-bold text-[#1b1308] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Creating plan…
                      </>
                    ) : (
                      <>
                        Create plan &amp; open 2D planner <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                )}
              </div>
            </form>
          </section>

          <aside className="space-y-4">
            <div className="rounded-2xl border border-[#2f281f] bg-[#120f0c] p-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#a4926f]">
                Plan summary
              </p>
              <dl className="mt-3 space-y-2 text-xs">
                {summaryRows.map((row) => (
                  <div key={row.label}>
                    <dt className="text-[10px] uppercase tracking-wide text-[#7f7260]">{row.label}</dt>
                    <dd className="mt-0.5 font-semibold text-[#e8dcc8]">{row.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="rounded-2xl border border-[#2f281f] bg-[#120f0c] p-4 text-[11px] leading-relaxed text-[#8f8069]">
              <p className="font-bold text-[#c9bca6]">What happens next?</p>
              <ul className="mt-2 space-y-1.5">
                <li>• Your plan opens in the editable 2D planner canvas.</li>
                <li>• Drag pieces from the library and edit them in Properties.</li>
                <li>• Use the Assistant tab for AI edits, and open the 3D view when ready.</li>
                <li>• Exports and shareable preview links live in the 2D planner.</li>
              </ul>
            </div>
          </aside>
        </main>
      </div>
    </div>
  );
}
