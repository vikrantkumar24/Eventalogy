"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "firebase/auth";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Box,
  Briefcase,
  Building2,
  Cake,
  Camera,
  CheckCircle2,
  Compass,
  Copy,
  Crosshair,
  FileImage,
  Footprints,
  Gem,
  GraduationCap,
  Images,
  Layers,
  Library,
  Loader2,
  LogOut,
  MessageSquare,
  Moon,
  Music,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Route,
  Sparkles,
  Square,
  Sun,
  Sunset,
  Trash2,
  Trees,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import AuthGate from "./AuthGate";
import DrawingsModal from "./DrawingsModal";
import LiveStudioTour from "./LiveStudioTour";

import NewPlanModal from "./NewPlanModal";
import StudioLeftPanel from "./StudioLeftPanel";
import StudioRightPanel from "./StudioRightPanel";
import VenuePhotosModal from "./VenuePhotosModal";
import {
  assistantDesignEdit,
  generateCustomComponent,
  generateDesign,
  getAiReview,
  getDesign,
  getEquipment,
  getPlanDetails,
  listCustomComponents,
  listDesigns,
  plannerHelp,
  requestAiPlanBrief,
  reviseDesign,
  StudioApiError,
  uploadVenuePhoto,
} from "./api";
import { interpretChatCommand } from "./assistant";
import { studioHref } from "@/components/studio/studioPaths";
import { fetchComponentCatalog } from "@/components/studio/studioApi";
import {
  Wedding3DEngine,
  type CameraPreset,
  type DragPreviewInfo,
  type EngineCallbacks,
} from "./engine";
import { getIdTokenSafe, readUserRole, signOutFromStudio, subscribeStudioAuth } from "./firebaseAuth";
import {
  computeSoundCoverage,
  findSpeakers,
  findValidSpotsNear,
  isSpeakerObject,
  ZONE_META,
  type ZoneKind,
} from "./insights";
import {
  BUILTIN_LIBRARY,
  CC0_LIBRARY,
  STAGING_LIBRARY,
  catalogToLibraryItems,
  compressReferenceImage,
  customComponentToLibraryItem,
  libraryItemToAddObject,
  mergeLibraryItems,
  publicCatalogToLibraryItems,
  searchLibrary,
} from "./library";
import { EVENT_PRESETS, EVENT_TYPE_OPTIONS, type EventTypeId } from "./presets";
import { DEFAULT_PALETTE_ID, getPalette, type DesignPaletteId } from "./palettes";
import { AmbientSoundPreview, soundProfileFor } from "./soundPreview";
import type {
  CatalogComponent,
  ChatMessage,
  CreatePlanInput,
  CustomComponent,
  DesignAiBrief,
  DesignObject,
  DesignPlan,
  LibraryItem,
  RevisionOp,
  ThemeId,
  VenuePhotoRef,
} from "./types";
import {
  findFreeSpots,
  libraryTemplate,
  planStats,
  snapToGrid,
  validatePatch,
} from "./validation";

function planKey(plan: DesignPlan): string {
  return `${plan.designId || ""}:${plan.version}:${plan.revision}:${plan.updatedAt || ""}`;
}

function errorMessage(error: unknown): string {
  if (error instanceof StudioApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong. Try again.";
}

function makeMessage(role: "user" | "assistant", text: string): ChatMessage {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    role,
    text,
    time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
  };
}

function formatAiBriefChat(brief: DesignAiBrief, skippedPieces?: string[]): string {
  const lines = [
    `AI venue brief (AI estimate — verify on site, from ${brief.sourcePhotoCount} photo${
      brief.sourcePhotoCount === 1 ? "" : "s"
    }):`,
    brief.summary,
  ];
  if (brief.venueNotes.length > 0) {
    lines.push("", "What the photos suggest:");
    for (const note of brief.venueNotes.slice(0, 4)) lines.push(`- ${note}`);
  }
  if (brief.appliedPieces && brief.appliedPieces.length > 0) {
    lines.push("", `Applied to your plan: ${brief.appliedPieces.join(", ")}.`);
  }
  if (skippedPieces && skippedPieces.length > 0) {
    lines.push(`Skipped: ${skippedPieces.slice(0, 2).join(" ")}`);
  }
  lines.push("", "Your entered dimensions stay the source of truth. Adjust anything in the Studio.");
  return lines.join("\n");
}

function greetingForPlan(plan: DesignPlan): string {
  const examples =
    plan.eventType === "corporate_conference"
      ? "“add a podium near the stage”, “make the stage feel more premium”"
      : plan.eventType === "birthday"
        ? "“decorate the stage with a balloon arch”, “add a cake table near the stage”"
        : plan.eventType === "concert_festival"
          ? "“add a line array speaker near the stage”, “add crowd barricades in front of the stage”"
          : plan.eventType === "campus_event"
            ? "“add a registration desk near the entrance”, “add a festival banner near the stage”"
            : "“add a mehendi swing on the left side”, “make the stage feel more premium”";
  const brief =
    plan.aiBrief?.mode === "vision" && plan.aiBrief.summary
      ? `AI venue brief (AI estimate — verify on site, from ${plan.aiBrief.sourcePhotoCount} photo${
          plan.aiBrief.sourcePhotoCount === 1 ? "" : "s"
        }):\n${plan.aiBrief.summary}\n\n`
      : "";
  return `Opened "${plan.eventTitle || "your event plan"}" (v${plan.version}, rev ${plan.revision}) with ${plan.objects.length} pieces for ${plan.guestCount} guests.

${brief}I can add, move, rotate or remove pieces, change the lighting mood, or review the plan. Ask naturally, like ${examples}, or “review my plan”.`;
}

function formatPlanDetails(data: any, plan: DesignPlan): string {
  const critique = data?.critique || {};
  const safety = data?.safety || {};
  const stagePlot = data?.stagePlot || {};
  const runOfShow = data?.runOfShow || {};
  const lines: string[] = [];
  const score = typeof critique.score === "number" ? `${critique.score}/100 (Grade ${critique.grade || "—"})` : "not scored";
  lines.push(`Plan check for "${plan.eventTitle || "Event plan"}": ${score}`);
  const safetyStatus = safety.status === "preliminary_pass" ? "preliminary pass" : "needs review";
  lines.push(
    `Safety screening: ${safetyStatus}${typeof safety.exitCount === "number" ? ` · ${safety.exitCount} exits recorded` : ""}${
      typeof safety.estimatedMaxTravelDistanceM === "number" ? ` · ~${safety.estimatedMaxTravelDistanceM}m max travel` : ""
    }.`
  );
  if (plan.validation && !plan.validation.passed) {
    lines.push(`Layout checks: ${plan.validation.errorCount} error(s), ${plan.validation.warningCount} warning(s).`);
  } else {
    lines.push("Layout checks: passed (no blocking errors detected).");
  }
  const findings: any[] = Array.isArray(safety.findings) ? safety.findings : [];
  const keyFindings = findings.filter((f) => f?.severity === "error" || f?.severity === "warning").slice(0, 3);
  if (keyFindings.length > 0) {
    lines.push("Things to verify:");
    for (const f of keyFindings) lines.push(`• ${f.severity === "error" ? "Must fix" : "Check"}: ${f.message}`);
  }
  const improvements: string[] = Array.isArray(critique.improvements) ? critique.improvements.slice(0, 3) : [];
  if (improvements.length > 0) {
    lines.push("Suggested improvements:");
    for (const tip of improvements) lines.push(`• ${tip}`);
  }
  if (stagePlot.stagePresent) {
    lines.push(`Stage plot: ${Array.isArray(stagePlot.zones) ? stagePlot.zones.length : 0} zones mapped; show flow has ${
      Array.isArray(runOfShow.segments) ? runOfShow.segments.length : 0
    } segments${runOfShow.totalDurationMin ? ` (~${runOfShow.totalDurationMin} min)` : ""}.`);
  }
  lines.push("This is a preliminary planning check, not a fire-safety or structural certificate.");
  return lines.join("\n");
}

function formatAiReview(data: any, plan: DesignPlan): string {
  const review = data?.review ?? data ?? {};
  const lines: string[] = [];
  lines.push(`AI design review for "${plan.eventTitle || "Event plan"}" (${review.mode === "llm" ? "AI-assisted" : "deterministic checklist"}):`);
  const themeIdeas: string[] = Array.isArray(review.themeIdeas) ? review.themeIdeas.slice(0, 3) : [];
  const suggestions: string[] = Array.isArray(review.layoutSuggestions) ? review.layoutSuggestions.slice(0, 4) : [];
  const risks: string[] = Array.isArray(review.riskNotes) ? review.riskNotes.slice(0, 3) : [];
  if (themeIdeas.length > 0) {
    lines.push("Theme ideas:");
    for (const idea of themeIdeas) lines.push(`• ${idea}`);
  }
  if (suggestions.length > 0) {
    lines.push("Layout suggestions:");
    for (const tip of suggestions) lines.push(`• ${tip}`);
  }
  if (risks.length > 0) {
    lines.push("Risk notes:");
    for (const note of risks) lines.push(`• ${note}`);
  }
  if (themeIdeas.length + suggestions.length + risks.length === 0) {
    lines.push("The review service returned no extra notes right now. Try “review my plan” for the deterministic plan check.");
  }
  lines.push("Suggestions do not change the plan automatically — ask me to apply any change you want.");
  return lines.join("\n");
}

const THEME_OPTIONS: Array<{ id: ThemeId; label: string; icon: typeof Sun }> = [
  { id: "day", label: "Day", icon: Sun },
  { id: "reception", label: "Reception", icon: Sunset },
  { id: "night", label: "Night", icon: Moon },
];

const CAMERA_OPTIONS: Array<{ id: CameraPreset; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "stage", label: "Stage" },
  { id: "audience", label: "Audience" },
  { id: "top", label: "Top" },
  { id: "entrance", label: "Entrance" },
];

function HoldButton({
  label,
  onHold,
  children,
}: {
  label: string;
  onHold: (pressed: boolean) => void;
  children: React.ReactNode;
}) {
  const [pressed, setPressed] = useState(false);
  const heldRef = useRef(false);
  const start = (event: React.PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    heldRef.current = true;
    setPressed(true);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // ignore capture errors
    }
    onHold(true);
  };
  const end = () => {
    if (!heldRef.current) return;
    heldRef.current = false;
    setPressed(false);
    onHold(false);
  };
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onPointerDown={start}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onContextMenu={(event) => event.preventDefault()}
      className={`flex h-12 min-w-[62px] select-none flex-col items-center justify-center gap-0.5 rounded-xl border text-[10px] font-bold transition ${
        pressed
          ? "border-[#e2bd6c] bg-[#d6b25e] text-[#1a1308]"
          : "border-[#3a3024] bg-[#1a1510] text-[#e7d6b8] hover:border-[#c9a24f]"
      }`}
    >
      {children}
    </button>
  );
}

function OverlayToggle({
  active,
  label,
  title,
  onClick,
  children,
}: {
  active: boolean;
  label: string;
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={active}
      className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition ${
        active
          ? "bg-gradient-to-r from-[#e0bb6c] to-[#c99a41] text-[#1b1308]"
          : "text-[#cfc0a7] hover:bg-[#2a2117] hover:text-[#f7ebd5]"
      }`}
    >
      {children}
      {label}
    </button>
  );
}

export default function Wedding3DStudio({ viewOnly = false }: { viewOnly?: boolean } = {}) {
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<string>("");
  const [reloadTick, setReloadTick] = useState(0);

  const [dataLoading, setDataLoading] = useState(false);
  const [designs, setDesigns] = useState<DesignPlan[]>([]);
  const [catalog, setCatalog] = useState<LibraryItem[]>([]);
  const [publicCatalog, setPublicCatalog] = useState<LibraryItem[]>([]);
  const [catalogComponents, setCatalogComponents] = useState<CatalogComponent[]>([]);
  const [customComponents, setCustomComponents] = useState<CustomComponent[]>([]);
  const [plan, setPlan] = useState<DesignPlan | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [switchingPlan, setSwitchingPlan] = useState(false);

  const [saving, setSaving] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [theme, setTheme] = useState<ThemeId>("reception");

  const [engineReady, setEngineReady] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);

  const [librarySearch, setLibrarySearch] = useState("");
  const [libraryCategory, setLibraryCategory] = useState("all");

  const [rightTab, setRightTab] = useState<"chat" | "properties" | "budget">("chat");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [chatImages, setChatImages] = useState<
    Array<{ id: string; file: File; previewUrl: string }>
  >([]);

  const [newPlanOpen, setNewPlanOpen] = useState(false);
  const [creatingPlan, setCreatingPlan] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [draggingItemId, setDraggingItemId] = useState<string | null>(null);
  const [mobilePanel, setMobilePanel] = useState<"library" | "chat" | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; type: "success" | "error" | "info" } | null>(null);

  // Phase 2: walkthrough + insight overlays + ambient sound preview
  const [walkMode, setWalkMode] = useState(false);
  const [zonesVisible, setZonesVisible] = useState(false);
  const [flowVisible, setFlowVisible] = useState(false);
  const [soundVisible, setSoundVisible] = useState(false);
  const [soundPlaying, setSoundPlaying] = useState(false);
  const [soundVolume, setSoundVolume] = useState(80);
  const [soundMuted, setSoundMuted] = useState(false);
  const [drawingsOpen, setDrawingsOpen] = useState(false);
  const [photosOpen, setPhotosOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);

  const [welcomeEventType, setWelcomeEventType] = useState<EventTypeId>("wedding");

  // Refs mirror latest values for engine callbacks and async handlers.
  const engineRef = useRef<Wedding3DEngine | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const planRef = useRef<DesignPlan | null>(plan);
  const selectedIdRef = useRef<string | null>(selectedId);
  const savingRef = useRef(false);
  const chatBusyRef = useRef(false);
  const userRef = useRef<User | null>(user);
  const libraryRef = useRef<LibraryItem[]>([]);
  const themeRef = useRef<ThemeId>(theme);
  const draggingItemRef = useRef<LibraryItem | null>(null);
  const dragPreviewRef = useRef<DragPreviewInfo | null>(null);
  const lastPlanKeyRef = useRef("");
  const lastDesignIdRef = useRef("");
  const toastTimerRef = useRef<number | null>(null);
  const walkModeRef = useRef(false);
  const soundPreviewRef = useRef<AmbientSoundPreview | null>(null);
  const soundSpatialTimerRef = useRef<number | null>(null);
  const chatMessagesRef = useRef<ChatMessage[]>([]);
  const chatImagesRef = useRef<Array<{ id: string; file: File; previewUrl: string }>>([]);

  planRef.current = plan;
  chatMessagesRef.current = chatMessages;
  chatImagesRef.current = chatImages;
  selectedIdRef.current = selectedId;
  savingRef.current = saving;
  userRef.current = user;
  themeRef.current = theme;
  walkModeRef.current = walkMode;

  const library = useMemo(
    () =>
      mergeLibraryItems(
        BUILTIN_LIBRARY,
        STAGING_LIBRARY,
        CC0_LIBRARY,
        customComponents.map(customComponentToLibraryItem),
        catalog,
        publicCatalog
      ),
    [catalog, customComponents, publicCatalog]
  );
  libraryRef.current = library;

  // Backend 3D component catalog (public, cached). If it is offline we keep
  // the built-in library and saved plans still load.
  useEffect(() => {
    let cancelled = false;
    fetchComponentCatalog()
      .then((result) => {
        if (cancelled) return;
        setCatalogComponents(result.components);
        setPublicCatalog(publicCatalogToLibraryItems(result.components));
      })
      .catch(() => {
        // Fallback silently to the existing library.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const visibleLibrary = useMemo(() => {
    const byCategory = libraryCategory === "all" ? library : library.filter((item) => item.category === libraryCategory);
    return searchLibrary(byCategory, librarySearch);
  }, [library, libraryCategory, librarySearch]);

  const selectedObject = useMemo(
    () => plan?.objects.find((object) => object.id === selectedId) || null,
    [plan, selectedId]
  );
  const speakers = useMemo(() => (plan ? findSpeakers(plan) : []), [plan]);
  const tourStorageKey = user ? `eventalogy_live_studio_tour_seen_${user.uid}` : null;

  useEffect(() => {
    if (viewOnly || !user || !tourStorageKey || newPlanOpen || drawingsOpen || photosOpen) return;
    let alreadySeen = false;
    try {
      alreadySeen = window.localStorage.getItem(tourStorageKey) === "1";
    } catch {
      alreadySeen = false;
    }
    if (alreadySeen) return;
    const timer = window.setTimeout(() => {
      setTourOpen(true);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [viewOnly, user, tourStorageKey, newPlanOpen, drawingsOpen, photosOpen]);

  const closeLiveTour = useCallback(() => {
    setTourOpen(false);
    if (!tourStorageKey) return;
    try {
      window.localStorage.setItem(tourStorageKey, "1");
    } catch {
      // ignore storage restrictions
    }
  }, [tourStorageKey]);

  const soundProfile = useMemo(() => soundProfileFor(plan?.eventType), [plan?.eventType]);
  const soundCoverage = useMemo(
    () => (plan && soundVisible ? computeSoundCoverage(plan) : null),
    [plan, soundVisible]
  );

  const showToast = useCallback((text: string, type: "success" | "error" | "info" = "info") => {
    setToast({ id: Date.now() + Math.random(), text, type });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const appendChat = useCallback((role: "user" | "assistant", text: string) => {
    setChatMessages((prev) => [...prev.slice(-49), makeMessage(role, text)]);
  }, []);

  const stopSoundPreview = useCallback(() => {
    if (soundSpatialTimerRef.current !== null) {
      window.clearInterval(soundSpatialTimerRef.current);
      soundSpatialTimerRef.current = null;
    }
    soundPreviewRef.current?.stop();
    soundPreviewRef.current = null;
    setSoundPlaying(false);
  }, []);

  useEffect(() => {
    return () => {
      if (soundSpatialTimerRef.current !== null) window.clearInterval(soundSpatialTimerRef.current);
      soundPreviewRef.current?.stop();
      soundPreviewRef.current = null;
      for (const item of chatImagesRef.current) URL.revokeObjectURL(item.previewUrl);
    };
  }, []);

  const toggleSoundPreview = useCallback(async () => {
    if (soundPlaying) {
      stopSoundPreview();
      return;
    }
    try {
      const preview = new AmbientSoundPreview();
      await preview.start({
        eventType: planRef.current?.eventType,
        theme: themeRef.current,
        volume: soundVolume / 100,
        muted: soundMuted,
      });
      soundPreviewRef.current = preview;
      setSoundPlaying(true);
      const spatial = engineRef.current?.getAudioSpatial();
      if (spatial) preview.update(spatial);
      soundSpatialTimerRef.current = window.setInterval(() => {
        const pose = engineRef.current?.getAudioSpatial();
        if (pose) soundPreviewRef.current?.update(pose);
      }, 180);
    } catch (error) {
      stopSoundPreview();
      showToast(errorMessage(error) || "Sound preview is not available in this browser.", "error");
    }
  }, [showToast, soundMuted, soundPlaying, soundVolume, stopSoundPreview]);

  /* ------------------------------------------------------------------ */
  /* Auth                                                                */
  /* ------------------------------------------------------------------ */

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeStudioAuth(async (nextUser) => {
      if (!active) return;
      if (!nextUser) {
        setUser(null);
        setRole("");
        setAuthLoading(false);
        setPlan(null);
        planRef.current = null;
        setDesigns([]);
        setSelectedId(null);
        setCatalog([]);
        setCustomComponents([]);
        setChatMessages([]);
        setPlanError(null);
        setDataLoading(false);
        return;
      }
      const nextRole = await readUserRole(nextUser);
      if (!active) return;
      setUser(nextUser);
      setRole(nextRole);
      setAuthLoading(false);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  /* ------------------------------------------------------------------ */
  /* Load designs + catalog after sign-in                                */
  /* ------------------------------------------------------------------ */

  useEffect(() => {
    if (!user || role === "vendor") return;
    let cancelled = false;
    (async () => {
      setDataLoading(true);
      setPlanError(null);
      try {
        const token = await getIdTokenSafe(user);
        const [designsResult, equipmentResult, componentsResult] = await Promise.allSettled([
          listDesigns(token),
          getEquipment(token),
          listCustomComponents(token),
        ]);
        if (cancelled) return;
        if (designsResult.status === "rejected") {
          setPlanError(errorMessage(designsResult.reason));
          setDataLoading(false);
          return;
        }
        const list = designsResult.value;
        setDesigns(list);
        setCatalog(equipmentResult.status === "fulfilled" ? catalogToLibraryItems(equipmentResult.value) : []);
        setCustomComponents(componentsResult.status === "fulfilled" ? componentsResult.value : []);

        const params = new URLSearchParams(window.location.search);
        const wantedId = params.get("designId");
        let initial: DesignPlan | null = null;
        let warning: string | null = null;

        if (wantedId) {
          const fromList = list.find((d) => d.designId === wantedId) || null;
          if (fromList) {
            initial = fromList;
          } else {
            try {
              initial = await getDesign(token, wantedId);
            } catch {
              warning = "That plan link could not be opened, so we loaded your latest plan instead.";
            }
          }
        }
        if (!initial) {
          initial = list[0] || null;
        }
        if (cancelled) return;
        if (initial && initial.designId && !list.some((d) => d.designId === initial!.designId)) {
          setDesigns([initial, ...list]);
        }
        selectedIdRef.current = null;
        setSelectedId(null);
        planRef.current = initial;
        setPlan(initial);
        setDataLoading(false);
        if (warning) showToast(warning, "error");
        if (initial?.designId) {
          window.history.replaceState(
            null,
            "",
            studioHref(`/3d?designId=${encodeURIComponent(initial.designId)}`)
          );
        }
      } catch (error) {
        if (cancelled) return;
        setPlanError(errorMessage(error));
        setDataLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, role, reloadTick, showToast]);

  /* ------------------------------------------------------------------ */
  /* Revision saving                                                     */
  /* ------------------------------------------------------------------ */

  const applyRevision = useCallback(
    async (
      operations: RevisionOp[],
      label: string,
      options: { selectNew?: boolean; clearSelection?: boolean } = {}
    ): Promise<{ ok: boolean; error?: string; design?: DesignPlan }> => {
      const previous = planRef.current;
      const currentUser = userRef.current;
      if (viewOnly) {
        showToast("3D Studio is view-only. Edit your plan in the 2D Planner.", "info");
        if (previous) {
          engineRef.current?.setPlan(previous, {
            fitCamera: false,
            keepSelection: selectedIdRef.current,
          });
        }
        return { ok: false, error: "3D Studio is view-only." };
      }
      if (!previous?.designId || !currentUser) {
        return { ok: false, error: "Open or create an event plan first." };
      }
      if (savingRef.current) {
        return { ok: false, error: "The previous change is still saving. Try again in a moment." };
      }
      savingRef.current = true;
      setSaving(true);
      try {
        const token = await getIdTokenSafe(currentUser);
        const updated = await reviseDesign(token, previous.designId, operations, previous.version, label);
        if (updated.designId) {
          setDesigns((prev) => [updated, ...prev.filter((d) => d.designId !== updated.designId)]);
        }
        if (options.clearSelection) {
          selectedIdRef.current = null;
          setSelectedId(null);
          engineRef.current?.selectObject(null, false);
        } else if (options.selectNew) {
          const oldIds = new Set(previous.objects.map((o) => o.id));
          const added = updated.objects.find((o) => !oldIds.has(o.id));
          if (added) {
            selectedIdRef.current = added.id;
            setSelectedId(added.id);
            engineRef.current?.selectObject(added.id, false);
          }
        }
        planRef.current = updated;
        setPlan(updated);
        if ((updated.validation?.errorCount ?? 0) > 0) {
          showToast(
            `Saved · v${updated.version} rev ${updated.revision} · ${updated.validation.errorCount} layout check${
              updated.validation.errorCount === 1 ? "" : "s"
            } need attention`,
            "info"
          );
        } else {
          showToast(`Saved · v${updated.version} rev ${updated.revision}`, "success");
        }
        return { ok: true, design: updated };
      } catch (error) {
        const message = errorMessage(error);
        if (error instanceof StudioApiError && error.status === 409) {
          try {
            const token = await getIdTokenSafe(currentUser);
            const latest = await getDesign(token, previous.designId);
            planRef.current = latest;
            setPlan(latest);
            showToast("This plan changed elsewhere — loaded the latest revision. Re-apply your change.", "info");
            return { ok: false, error: message };
          } catch {
            // fall through to generic error handling
          }
        }
        // Revert any optimistic drag preview in the 3D scene.
        engineRef.current?.setPlan(previous, {
          fitCamera: false,
          keepSelection: selectedIdRef.current,
        });
        lastPlanKeyRef.current = planKey(previous);
        if (error instanceof StudioApiError && error.status === 401) {
          showToast("Your session expired. Sign in again to keep editing.", "error");
        } else {
          showToast(message, "error");
        }
        return { ok: false, error: message };
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
    },
    [showToast, viewOnly]
  );

  /* ------------------------------------------------------------------ */
  /* 3D engine lifecycle + sync                                          */
  /* ------------------------------------------------------------------ */

  const callbacksRef = useRef<EngineCallbacks>({
    onSelect: () => {},
    onDragPreview: () => {},
    onCommitMove: () => {},
    onBlocked: () => {},
    onError: () => {},
    onWalkModeChange: () => {},
  });

  callbacksRef.current.onSelect = (id: string | null) => {
    selectedIdRef.current = id;
    setSelectedId(id);
    if (id) setRightTab((prev) => (prev === "properties" ? "properties" : prev));
  };
  callbacksRef.current.onDragPreview = (info: DragPreviewInfo | null) => {
    dragPreviewRef.current = info;
  };
  callbacksRef.current.onCommitMove = (objectId: string, x: number, y: number) => {
    void applyRevision([{ op: "move", objectId, x, y }], "Move item in 3D");
  };
  callbacksRef.current.onBlocked = (message: string) => {
    showToast(message, "error");
  };
  callbacksRef.current.onError = (message: string) => {
    setEngineError(message);
    showToast(message, "error");
  };
  callbacksRef.current.onWalkModeChange = (active: boolean) => {
    walkModeRef.current = active;
    setWalkMode(active);
    if (active) {
      setMobilePanel(null);
      // Release chat/inspector inputs so WASD, arrow keys and Esc work right away.
      const focused = document.activeElement as HTMLElement | null;
      if (focused && typeof focused.blur === "function") focused.blur();
    }
  };

  useEffect(() => {
    if (!user || role === "vendor") return;
    const mount = mountRef.current;
    if (!mount) return;
    let engine: Wedding3DEngine | null = null;
    try {
      setEngineError(null);
      engine = new Wedding3DEngine(
        mount,
        {
          onSelect: (id) => callbacksRef.current.onSelect(id),
          onDragPreview: (info) => callbacksRef.current.onDragPreview(info),
          onCommitMove: (objectId, x, y) => callbacksRef.current.onCommitMove(objectId, x, y),
          onBlocked: (message) => callbacksRef.current.onBlocked(message),
          onError: (message) => callbacksRef.current.onError(message),
          onWalkModeChange: (active) => callbacksRef.current.onWalkModeChange?.(active),
        },
        themeRef.current
      );
      engineRef.current = engine;
      engine.setReadOnly(!!viewOnly);
      const current = planRef.current;
      if (current) {
        engine.setPlan(current, { fitCamera: true });
        lastPlanKeyRef.current = planKey(current);
        lastDesignIdRef.current = current.designId || "";
      } else {
        lastPlanKeyRef.current = "";
        lastDesignIdRef.current = "";
      }
      engine.setTheme(themeRef.current);
      setEngineReady(true);
    } catch (error) {
      setEngineError(
        error instanceof Error
          ? `Could not start the 3D view: ${error.message}. Your browser may have WebGL disabled.`
          : "Could not start the 3D view. Your browser may have WebGL disabled."
      );
      setEngineReady(false);
    }
    return () => {
      setEngineReady(false);
      engine?.dispose();
      if (engineRef.current === engine) engineRef.current = null;
    };
  }, [user, role, viewOnly]);

  // Apply plan revisions/new plans to the scene.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || !engineReady || !plan) return;
    const key = planKey(plan);
    if (key === lastPlanKeyRef.current) {
      lastDesignIdRef.current = plan.designId || "";
      return;
    }
    const designChanged = lastDesignIdRef.current !== (plan.designId || "");
    const keepId = selectedIdRef.current && plan.objects.some((o) => o.id === selectedIdRef.current) ? selectedIdRef.current : null;
    engine.setPlan(plan, { fitCamera: designChanged || !lastPlanKeyRef.current, keepSelection: keepId });
    lastPlanKeyRef.current = key;
    lastDesignIdRef.current = plan.designId || "";
    if (selectedIdRef.current && !keepId) {
      selectedIdRef.current = null;
      setSelectedId(null);
    }
  }, [plan, engineReady]);

  useEffect(() => {
    if (engineReady) engineRef.current?.setTheme(theme);
  }, [theme, engineReady]);

  useEffect(() => {
    if (engineReady) engineRef.current?.setZonesVisible(zonesVisible);
  }, [zonesVisible, engineReady]);

  useEffect(() => {
    if (engineReady) engineRef.current?.setFlowVisible(flowVisible);
  }, [flowVisible, engineReady]);

  useEffect(() => {
    if (engineReady) engineRef.current?.setSoundVisible(soundVisible);
  }, [soundVisible, engineReady]);

  useEffect(() => {
    if (engineReady) engineRef.current?.setCustomComponents(customComponents);
  }, [customComponents, engineReady]);

  useEffect(() => {
    if (engineReady) engineRef.current?.setCatalogComponents(catalogComponents);
  }, [catalogComponents, engineReady]);

  // New chat greeting whenever a different plan is opened.
  useEffect(() => {
    if (plan?.designId) {
      setChatMessages([makeMessage("assistant", greetingForPlan(plan))]);
      setChatInput("");
      setChatBusy(false);
      chatBusyRef.current = false;
    } else if (!plan) {
      setChatMessages([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan?.designId]);

  /* ------------------------------------------------------------------ */
  /* Plan switching / creation                                           */
  /* ------------------------------------------------------------------ */

  const handleSelectDesign = useCallback(
    async (designId: string) => {
      const currentUser = userRef.current;
      if (!currentUser || savingRef.current || switchingPlan) return;
      if (designId === planRef.current?.designId) return;
      if (engineRef.current?.isWalkthroughActive()) engineRef.current.exitWalkthrough();
      setSwitchingPlan(true);
      try {
        const token = await getIdTokenSafe(currentUser);
        const next = await getDesign(token, designId);
        selectedIdRef.current = null;
        setSelectedId(null);
        planRef.current = next;
        setPlan(next);
        setNewPlanOpen(false);
        setChatBusy(false);
        chatBusyRef.current = false;
        window.history.replaceState(
          null,
          "",
          studioHref(`/3d?designId=${encodeURIComponent(designId)}`)
        );
        showToast(`Opened "${next.eventTitle || "plan"}"`, "info");
      } catch (error) {
        showToast(errorMessage(error), "error");
      } finally {
        setSwitchingPlan(false);
      }
    },
    [switchingPlan, showToast]
  );

  const runAiBriefForPlan = useCallback(
    async (token: string, designId: string) => {
      try {
        const ai = await requestAiPlanBrief(token, designId);
        if (ai.design) {
          if (planRef.current?.designId === designId) {
            planRef.current = ai.design;
            setPlan(ai.design);
          }
          setDesigns((prev) => [
            ai.design!,
            ...prev.filter((d) => d.designId !== ai.design!.designId),
          ]);
        }
        if (ai.mode === "vision" && ai.brief) {
          if (planRef.current?.designId === designId) {
            appendChat("assistant", formatAiBriefChat(ai.brief, ai.skippedPieces));
          }
          const applied =
            ai.appliedOperations > 0
              ? ` - ${ai.appliedOperations} suggestion${ai.appliedOperations === 1 ? "" : "s"} applied`
              : "";
          showToast(`AI venue brief ready (AI estimate)${applied}`, "success");
        } else if (planRef.current?.designId === designId) {
          appendChat(
            "assistant",
            `AI venue brief unavailable: ${ai.reason || "no changes were made"}. Your plan is unchanged.`
          );
        }
      } catch (error) {
        if (planRef.current?.designId === designId) {
          appendChat(
            "assistant",
            `AI venue brief unavailable: ${errorMessage(error)}. Your plan is unchanged.`
          );
        }
        showToast(`AI venue brief skipped - ${errorMessage(error)}`, "info");
      }
    },
    [appendChat, showToast]
  );

  const handleCreatePlan = useCallback(
    async (input: CreatePlanInput, venuePhotos: File[] = []) => {
      if (viewOnly) {
        showToast("3D Studio is view-only. Create and edit plans in the 2D Planner.", "info");
        return;
      }
      const currentUser = userRef.current;
      if (!currentUser || creatingPlan) return;
      if (engineRef.current?.isWalkthroughActive()) engineRef.current.exitWalkthrough();
      setCreatingPlan(true);
      setCreateError(null);
      try {
        const token = await getIdTokenSafe(currentUser);
        const created = await generateDesign(token, input);
        let finalPlan = created;
        let uploadedPhotos = 0;
        let failedPhotos = 0;
        if (venuePhotos.length > 0 && created.designId) {
          let latestPhotos: VenuePhotoRef[] = created.room?.venuePhotos || [];
          for (const file of venuePhotos) {
            try {
              const uploaded = await uploadVenuePhoto(token, created.designId, file);
              latestPhotos = uploaded.venuePhotos;
              uploadedPhotos++;
            } catch {
              failedPhotos++;
            }
          }
          if (uploadedPhotos > 0) {
            finalPlan = {
              ...created,
              room: { ...created.room, venuePhotos: latestPhotos },
            };
          }
        }
        setDesigns((prev) => [finalPlan, ...prev.filter((d) => d.designId !== finalPlan.designId)]);
        selectedIdRef.current = null;
        setSelectedId(null);
        planRef.current = finalPlan;
        setPlan(finalPlan);
        if (uploadedPhotos > 0 && created.designId) {
          void runAiBriefForPlan(token, created.designId);
        }
        setNewPlanOpen(false);
        setTheme("reception");
        setRightTab("chat");
        setMobilePanel(null);
        if (finalPlan.designId) {
          window.history.replaceState(
            null,
            "",
            studioHref(`/3d?designId=${encodeURIComponent(finalPlan.designId)}`)
          );
        }
        const photoNote =
          uploadedPhotos > 0
            ? ` · ${uploadedPhotos} venue photo${uploadedPhotos === 1 ? "" : "s"} attached`
            : failedPhotos > 0
              ? ` · ${failedPhotos} photo${failedPhotos === 1 ? "" : "s"} could not upload`
              : "";
        showToast(
          `3D venue ready · ${finalPlan.objects.length} pieces placed safely${photoNote}`,
          failedPhotos > 0 ? "info" : "success"
        );
      } catch (error) {
        setCreateError(errorMessage(error));
      } finally {
        setCreatingPlan(false);
      }
    },
    [creatingPlan, runAiBriefForPlan, showToast, viewOnly]
  );

  const getStudioToken = useCallback(async () => {
    const currentUser = userRef.current;
    if (!currentUser) throw new Error("Sign in again to continue.");
    return getIdTokenSafe(currentUser);
  }, []);

  const handlePlannerHelp = useCallback(
    async (payload: Parameters<typeof plannerHelp>[1]) => {
      const token = await getStudioToken();
      return plannerHelp(token, payload);
    },
    [getStudioToken]
  );

  const applyVenuePhotos = useCallback((venuePhotos: VenuePhotoRef[]) => {
    const current = planRef.current;
    if (!current) return;
    const next = { ...current, room: { ...current.room, venuePhotos } };
    planRef.current = next;
    setPlan(next);
    setDesigns((prev) => prev.map((d) => (d.designId === next.designId ? next : d)));
  }, []);

  const selectPalette = useCallback(
    (paletteId: DesignPaletteId) => {
      const current = planRef.current;
      if (!current?.designId) return;
      const activePalette = current.style?.paletteId || DEFAULT_PALETTE_ID;
      if (activePalette === paletteId) return;
      const palette = getPalette(paletteId);
      void applyRevision(
        [{ op: "set_style", style: { paletteId, mood: themeRef.current } }],
        `Style palette: ${palette.label}`
      );
    },
    [applyRevision]
  );

  /* ------------------------------------------------------------------ */
  /* Selection edit actions                                              */
  /* ------------------------------------------------------------------ */

  const patchSelected = useCallback(
    async (patch: Partial<Pick<DesignObject, "x" | "y" | "width" | "depth" | "heightM" | "rotation" | "label">>) => {
      const current = planRef.current;
      const id = selectedIdRef.current;
      if (!current || !id) return;
      const obj = current.objects.find((o) => o.id === id);
      if (!obj) return;
      const normalized: typeof patch = { ...patch };
      if (normalized.rotation !== undefined) {
        normalized.rotation = snapToGrid(((normalized.rotation % 360) + 360) % 360, 1);
      }
      if (normalized.width !== undefined) normalized.width = snapToGrid(normalized.width, 0.05);
      if (normalized.depth !== undefined) normalized.depth = snapToGrid(normalized.depth, 0.05);
      if (normalized.heightM !== undefined) normalized.heightM = Math.max(0.05, Math.round(normalized.heightM * 100) / 100);
      if (normalized.x !== undefined) normalized.x = snapToGrid(normalized.x);
      if (normalized.y !== undefined) normalized.y = snapToGrid(normalized.y);
      const check = validatePatch(current, id, normalized);
      if (!check.ok) {
        showToast(check.message, "error");
        return;
      }
      await applyRevision([{ op: "update", objectId: id, patch: normalized }], `Edit ${obj.label}`);
    },
    [applyRevision, showToast]
  );

  const rotateSelected = useCallback(
    (delta: number) => {
      const current = planRef.current;
      const id = selectedIdRef.current;
      if (!current || !id) return;
      const obj = current.objects.find((o) => o.id === id);
      if (!obj) return;
      const rotation = (((obj.rotation || 0) + delta) % 360 + 360) % 360;
      void patchSelected({ rotation });
    },
    [patchSelected]
  );

  const deleteSelected = useCallback(async () => {
    const current = planRef.current;
    const id = selectedIdRef.current;
    if (!current || !id) return;
    const obj = current.objects.find((o) => o.id === id);
    if (!obj) return;
    if (obj.locked) {
      showToast(`"${obj.label}" is locked. Unlock it in Properties first.`, "error");
      return;
    }
    await applyRevision([{ op: "remove", objectId: id }], `Remove ${obj.label}`, { clearSelection: true });
  }, [applyRevision, showToast]);

  const duplicateSelected = useCallback(async () => {
    const current = planRef.current;
    const id = selectedIdRef.current;
    if (!current || !id) return;
    const obj = current.objects.find((o) => o.id === id);
    if (!obj) return;
    if (current.objects.length >= 450) {
      showToast("This plan is already very large. Remove some items before duplicating.", "error");
      return;
    }
    const template: DesignObject = {
      ...obj,
      id: "__duplicate__",
      label: `${obj.label} copy`,
      locked: false,
      equipmentId: undefined,
      metadata: undefined,
      source: "user",
    };
    const spots = findFreeSpots(current, template, 1, { zone: "any" });
    if (spots.length === 0) {
      showToast("No free floor space found for a copy with safe spacing.", "error");
      return;
    }
    const spot = spots[0];
    const label = `${obj.label} copy`;
    await applyRevision(
      [
        {
          op: "add",
          object: {
            type: obj.type,
            label,
            layer: obj.layer,
            shape: obj.shape,
            x: spot.x,
            y: spot.y,
            width: obj.width,
            depth: obj.depth,
            heightM: obj.heightM,
            rotation: obj.rotation,
            metadata: obj.metadata,
          },
        },
      ],
      `Duplicate ${obj.label}`,
      { selectNew: true }
    );
  }, [applyRevision, showToast]);

  const toggleLockSelected = useCallback(async () => {
    const current = planRef.current;
    const id = selectedIdRef.current;
    if (!current || !id) return;
    const obj = current.objects.find((o) => o.id === id);
    if (!obj) return;
    await applyRevision(
      [{ op: "lock", objectId: id, locked: !obj.locked }],
      `${obj.locked ? "Unlock" : "Lock"} ${obj.label}`
    );
  }, [applyRevision]);

  const focusSelected = useCallback(() => {
    const id = selectedIdRef.current;
    if (id) engineRef.current?.focusObject(id);
  }, []);

  const toggleWalkthrough = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || !planRef.current) return;
    if (engine.isWalkthroughActive()) engine.exitWalkthrough();
    else engine.enterWalkthrough();
  }, []);

  const addSpeakerPair = useCallback(async (): Promise<boolean> => {
    const current = planRef.current;
    if (!current) return false;
    if (savingRef.current) {
      showToast("A change is still saving. Try again in a moment.", "info");
      return false;
    }
    const stage = current.objects.find((o) => o.type === "stage");
    const frontY = stage ? stage.y + stage.depth / 2 + 2.2 : current.room.lengthM * 0.36;
    const targetLeft = {
      x: stage ? Math.max(1.2, stage.x - stage.width / 2 - 1.1) : current.room.widthM * 0.25,
      y: Math.min(current.room.lengthM - 1.6, frontY),
    };
    const targetRight = {
      x: stage ? Math.min(current.room.widthM - 1.2, stage.x + stage.width / 2 + 1.1) : current.room.widthM * 0.75,
      y: targetLeft.y,
    };
    const template: DesignObject = {
      id: "__speaker__",
      type: "speaker_stack",
      label: "Speaker Stack",
      layer: "equipment",
      shape: "rect",
      x: 0,
      y: 0,
      width: 0.75,
      depth: 0.75,
      heightM: 2.2,
      source: "user",
    };
    const leftSpot = findValidSpotsNear(current, template, targetLeft, 1)[0];
    if (!leftSpot) {
      showToast("No clear space near the stage for the left speaker. Clear a spot and try again.", "error");
      return false;
    }
    const afterLeft: DesignPlan = { ...current, objects: [...current.objects, leftSpot] };
    const rightSpot = findValidSpotsNear(afterLeft, template, targetRight, 1)[0];
    if (!rightSpot) {
      showToast("No clear space near the stage for the right speaker. Clear a spot and try again.", "error");
      return false;
    }
    const existing = current.objects.filter(isSpeakerObject).length;
    const suffix = existing > 0 ? ` ${Math.floor(existing / 2) + 1}` : "";
    const result = await applyRevision(
      [
        {
          op: "add",
          object: {
            type: "speaker_stack",
            label: `Speaker Stack (Left${suffix})`,
            layer: "equipment",
            shape: "rect",
            x: leftSpot.x,
            y: leftSpot.y,
            width: 0.75,
            depth: 0.75,
            heightM: 2.2,
            rotation: 0,
          },
        },
        {
          op: "add",
          object: {
            type: "speaker_stack",
            label: `Speaker Stack (Right${suffix})`,
            layer: "equipment",
            shape: "rect",
            x: rightSpot.x,
            y: rightSpot.y,
            width: 0.75,
            depth: 0.75,
            heightM: 2.2,
            rotation: 0,
          },
        },
      ],
      "Add speaker pair"
    );
    if (result.ok) {
      setSoundVisible(true);
      showToast("Speaker pair added — sound coverage updated.", "success");
      return true;
    }
    return false;
  }, [applyRevision, showToast]);

  /* ------------------------------------------------------------------ */
  /* Library add + drag/drop                                             */
  /* ------------------------------------------------------------------ */

  const addLibraryItem = useCallback(
    async (item: LibraryItem, at?: { x: number; y: number }) => {
      const current = planRef.current;
      if (!current) {
        showToast("Create an event plan first.", "error");
        return;
      }
      let x = at?.x;
      let y = at?.y;
      if (x === undefined || y === undefined) {
        const spots = findFreeSpots(current, libraryTemplate(item), 1, { zone: "any" });
        if (spots.length === 0) {
          showToast(
            `No safe floor space for "${item.name}" (${item.width}m × ${item.depth}m). Clear some space or choose a smaller piece.`,
            "error"
          );
          return;
        }
        x = spots[0].x;
        y = spots[0].y;
      }
      const sameType = current.objects.filter((o) => o.type === item.type).length;
      const label = sameType === 0 ? item.name : `${item.name} #${sameType + 1}`;
      await applyRevision(
        [{ op: "add", object: { ...libraryItemToAddObject(item, x, y), label } }],
        `Add ${item.name}`,
        { selectNew: true }
      );
    },
    [applyRevision, showToast]
  );

  const handleLibraryDragStart = useCallback((event: React.DragEvent, item: LibraryItem) => {
    if (savingRef.current) {
      event.preventDefault();
      return;
    }
    if (walkModeRef.current) {
      event.preventDefault();
      showToast("Exit walkthrough to drag pieces onto the floor.", "info");
      return;
    }
    draggingItemRef.current = item;
    setDraggingItemId(item.id);
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData("application/x-eventalogy-library", item.id);
    event.dataTransfer.setData("text/plain", item.name);
  }, []);

  const handleLibraryDragEnd = useCallback(() => {
    draggingItemRef.current = null;
    setDraggingItemId(null);
    engineRef.current?.clearDropPreview();
  }, []);

  const handleCanvasDragOver = useCallback((event: React.DragEvent) => {
    const item = draggingItemRef.current;
    if (!item || !engineRef.current || !planRef.current || walkModeRef.current) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    engineRef.current.previewDrop(item, event.clientX, event.clientY);
  }, []);

  const handleCanvasDrop = useCallback(
    (event: React.DragEvent) => {
      const item = draggingItemRef.current;
      if (!item || !engineRef.current) return;
      if (walkModeRef.current) {
        event.preventDefault();
        draggingItemRef.current = null;
        setDraggingItemId(null);
        engineRef.current.clearDropPreview();
        showToast("Exit walkthrough to place pieces on the floor.", "info");
        return;
      }
      event.preventDefault();
      const preview = engineRef.current.getDropPreview();
      engineRef.current.clearDropPreview();
      draggingItemRef.current = null;
      setDraggingItemId(null);
      if (!preview) {
        showToast("Drop inside the venue floor to place the item.", "error");
        return;
      }
      if (!preview.valid) {
        showToast(preview.message || "That spot is blocked. Pick a clear area.", "error");
        return;
      }
      void addLibraryItem(item, { x: preview.x, y: preview.y });
    },
    [addLibraryItem, showToast]
  );

  /* ------------------------------------------------------------------ */
  /* Chat reference images for custom components                         */
  /* ------------------------------------------------------------------ */

  const addChatImages = useCallback(
    (files: File[]) => {
      if (!files.length) return;
      const current = chatImagesRef.current;
      const remaining = Math.max(0, 3 - current.length);
      const allowed = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
      const accepted: Array<{ id: string; file: File; previewUrl: string }> = [];
      for (const file of files) {
        if (accepted.length >= remaining) break;
        const type = (file.type || "").toLowerCase();
        if (!allowed.includes(type) && !/\.(jpe?g|png|webp)$/i.test(file.name || "")) {
          showToast("Only JPEG, PNG or WebP reference images are allowed.", "error");
          continue;
        }
        if (file.size > 5 * 1024 * 1024) {
          showToast("Each reference image must be 5 MB or smaller.", "error");
          continue;
        }
        accepted.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          previewUrl: URL.createObjectURL(file),
        });
      }
      if (files.length > remaining) {
        showToast("You can attach up to 3 reference images per custom component request.", "info");
      }
      if (accepted.length > 0) {
        setChatImages((prev) => [...prev, ...accepted].slice(0, 3));
      }
    },
    [showToast]
  );

  const removeChatImage = useCallback((id: string) => {
    setChatImages((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  }, []);

  const clearChatImages = useCallback(() => {
    setChatImages((prev) => {
      for (const item of prev) URL.revokeObjectURL(item.previewUrl);
      return [];
    });
  }, []);

  /* ------------------------------------------------------------------ */
  /* Chat assistant                                                      */
  /* ------------------------------------------------------------------ */

  const handleSendChat = useCallback(
    async (override?: string) => {
      const text = (override ?? chatInput).trim();
      const attachments = override === undefined ? chatImagesRef.current : [];
      if (!text && attachments.length === 0) return;
      const current = planRef.current;
      const currentUser = userRef.current;
      if (!current?.designId || !currentUser) {
        appendChat("assistant", "Create or open an event plan first, then I can edit it.");
        return;
      }
      if (chatBusyRef.current) return;
      if (savingRef.current) {
        showToast("A change is still saving. Send that again in a second.", "info");
        return;
      }
      chatBusyRef.current = true;
      setChatBusy(true);
      if (override === undefined) setChatInput("");
      const displayText =
        attachments.length > 0
          ? `${text || "Create a custom component from these reference images."}\n[${attachments.length} reference image${attachments.length === 1 ? "" : "s"} attached]`
          : text;
      appendChat("user", displayText);
      try {
        if (attachments.length > 0) {
          try {
            const token = await getIdTokenSafe(currentUser);
            const dataUrls = await Promise.all(
              attachments.map((item) => compressReferenceImage(item.file))
            );
            const res = await generateCustomComponent(token, {
              prompt: text || "Create a custom event component from these reference images.",
              images: dataUrls,
            });
            if (res.mode === "vision" && res.component) {
              const component = res.component;
              setCustomComponents((prev) => [
                component,
                ...prev.filter((item) => item.componentId !== component.componentId),
              ]);
              const componentItem = customComponentToLibraryItem(component);
              const latestPlan = planRef.current;
              let placedNote = "Saved to your Custom library.";
              if (latestPlan && latestPlan.designId) {
                const spots = findFreeSpots(latestPlan, libraryTemplate(componentItem), 1, {
                  zone: "any",
                });
                if (spots.length > 0) {
                  const sameType = latestPlan.objects.filter((o) => o.type === componentItem.type).length;
                  const label =
                    sameType === 0 ? componentItem.name : `${componentItem.name} #${sameType + 1}`;
                  const saved = await applyRevision(
                    [
                      {
                        op: "add",
                        object: {
                          ...libraryItemToAddObject(componentItem, spots[0].x, spots[0].y),
                          label,
                        },
                      },
                    ],
                    `Add custom component: ${component.name}`,
                    { selectNew: true }
                  );
                  placedNote = saved.ok
                    ? "Saved to your Custom library and placed in the plan."
                    : `Saved to your Custom library, but it could not be placed automatically (${
                        saved.error || "no safe spot"
                      }). Add it from the Custom library.`;
                } else {
                  placedNote =
                    "Saved to your Custom library. No safe free floor space to auto-place it - add it from the Custom library.";
                }
              }
              appendChat(
                "assistant",
                `${res.reply}\n\n${placedNote}\nPlanning-only visual: move or resize it in Properties; no price was added to the Budget.`
              );
              clearChatImages();
              showToast(`Custom component "${component.name}" ready`, "success");
            } else {
              appendChat(
                "assistant",
                res.reply || "The component designer could not create that right now."
              );
            }
          } catch (componentError) {
            if (componentError instanceof StudioApiError && componentError.status === 401) {
              appendChat("assistant", "Your session expired. Refresh the page and sign in again.");
            } else if (componentError instanceof StudioApiError && componentError.status === 429) {
              appendChat(
                "assistant",
                "Daily AI test limit reached. Try again tomorrow or raise DESIGN_AI_DAILY_LIMIT."
              );
            } else {
              appendChat(
                "assistant",
                `Could not create that custom component: ${errorMessage(componentError)}`
              );
            }
          }
          return;
        }
        const result = interpretChatCommand(text, current, libraryRef.current, selectedIdRef.current);
        if (result.fallback) {
          // Unrecognised free-form request: ask the backend LLM assistant to propose
          // and safely apply edits through the same revision rules.
          try {
            const token = await getIdTokenSafe(currentUser);
            const history = chatMessagesRef.current.slice(-8).map((m) => ({ role: m.role, content: m.text }));
            const ai = await assistantDesignEdit(
              token,
              current.designId,
              text,
              history,
              selectedIdRef.current || undefined
            );
            if (ai.mode === "llm") {
              if (ai.design) {
                const next = ai.design;
                setDesigns((prev) => [next, ...prev.filter((d) => d.designId !== next.designId)]);
                planRef.current = next;
                const keep =
                  selectedIdRef.current && next.objects.some((o) => o.id === selectedIdRef.current)
                    ? selectedIdRef.current
                    : null;
                selectedIdRef.current = keep;
                setSelectedId(keep);
                setPlan(next);
                showToast(`AI edit saved · v${next.version} rev ${next.revision}`, "success");
              }
              appendChat("assistant", ai.reply);
            } else {
              appendChat("assistant", ai.reply || result.reply);
            }
          } catch (aiError) {
            if (aiError instanceof StudioApiError && aiError.status === 409) {
              try {
                const token = await getIdTokenSafe(currentUser);
                const latest = await getDesign(token, current.designId);
                planRef.current = latest;
                setPlan(latest);
              } catch {
                // ignore reload failure
              }
              appendChat(
                "assistant",
                "This plan changed elsewhere while I was thinking. I loaded the latest version — send that message again."
              );
            } else if (aiError instanceof StudioApiError && (aiError.status === 404 || aiError.status === 405)) {
              appendChat(
                "assistant",
                "The AI assistant is not available on the backend yet. I can still handle simple commands like “add 2 round tables near the stage”, “add a floral arch near the stage” or “review my plan”."
              );
            } else if (aiError instanceof StudioApiError && aiError.status === 429) {
              appendChat("assistant", "The AI assistant is handling a lot of requests right now. Wait a few seconds and try again.");
            } else {
              appendChat(
                "assistant",
                `The AI assistant couldn't complete that (${errorMessage(aiError)}). Try a simpler command like “add 2 round tables near the stage”.`
              );
            }
          }
        } else if (result.kind === "ops" && result.ops && result.ops.length > 0) {
          const saved = await applyRevision(result.ops, result.label || "Assistant change");
          if (saved.ok) {
            let reply = result.reply;
            const errors = saved.design?.validation?.errorCount ?? 0;
            if (errors > 0) {
              reply += `\n\nNote: the plan still has ${errors} layout check${errors === 1 ? "" : "s"} that need attention — open Properties to review them.`;
            }
            appendChat("assistant", reply);
          } else {
            appendChat("assistant", `I couldn't save that change: ${saved.error || "unknown error"}. Nothing in the plan was changed.`);
          }
        } else if (result.kind === "theme" && result.theme) {
          setTheme(result.theme);
          appendChat("assistant", result.reply);
        } else if (result.kind === "style" && result.paletteId) {
          const palette = getPalette(result.paletteId);
          const currentPalette = current.style?.paletteId || DEFAULT_PALETTE_ID;
          if (currentPalette === result.paletteId) {
            appendChat("assistant", `This plan already uses the ${palette.label} palette.`);
          } else {
            const saved = await applyRevision(
              [{ op: "set_style", style: { paletteId: result.paletteId, mood: themeRef.current } }],
              `Style palette: ${palette.label}`
            );
            if (saved.ok) {
              appendChat("assistant", result.reply);
            } else {
              appendChat(
                "assistant",
                `I couldn't save that style change: ${saved.error || "unknown error"}. Nothing in the plan was changed.`
              );
            }
          }
        } else if (result.kind === "review") {
          const token = await getIdTokenSafe(currentUser);
          if (result.reviewMode === "ai") {
            const data = await getAiReview(token, current.designId);
            appendChat("assistant", formatAiReview(data, current));
          } else {
            const data = await getPlanDetails(token, current.designId);
            appendChat("assistant", formatPlanDetails(data, current));
          }
        } else if (result.kind === "drawings") {
          setDrawingsOpen(true);
          appendChat("assistant", result.reply);
        } else if (result.kind === "add_speakers") {
          const added = await addSpeakerPair();
          appendChat(
            "assistant",
            added
              ? "Added a left + right speaker pair near the stage and switched on the sound coverage map. Use “Ambient preview” in the Sound coverage panel to hear a synthesised preview."
              : "I couldn't place a speaker pair — there may be no clear floor space near the stage. Clear a spot and try again."
          );
        } else if (result.kind === "walk") {
          if (result.walkOn) {
            if (engineRef.current && !engineRef.current.isWalkthroughActive()) {
              engineRef.current.enterWalkthrough();
            }
          } else {
            engineRef.current?.exitWalkthrough();
          }
          appendChat("assistant", result.reply);
        } else if (result.kind === "overlay") {
          if (result.overlay === "all-off") {
            setZonesVisible(false);
            setFlowVisible(false);
            setSoundVisible(false);
          } else if (result.overlay === "sound") {
            setSoundVisible(true);
          } else if (result.overlay === "flow") {
            setFlowVisible(true);
          } else if (result.overlay === "zones") {
            setZonesVisible(true);
          }
          appendChat("assistant", result.reply);
        } else {
          appendChat("assistant", result.reply);
        }
      } catch (error) {
        if (error instanceof StudioApiError && error.status === 401) {
          appendChat("assistant", "Your session expired. Refresh the page and sign in again.");
        } else {
          appendChat("assistant", `Something went wrong: ${errorMessage(error)}`);
        }
      } finally {
        chatBusyRef.current = false;
        setChatBusy(false);
      }
    },
    [
      addSpeakerPair,
      applyRevision,
      appendChat,
      chatInput,
      clearChatImages,
      showToast,
    ]
  );

  /* ------------------------------------------------------------------ */
  /* Keyboard shortcuts + close                                          */
  /* ------------------------------------------------------------------ */

  const deleteRef = useRef(deleteSelected);
  const rotateRef = useRef(rotateSelected);
  deleteRef.current = deleteSelected;
  rotateRef.current = rotateSelected;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (walkModeRef.current) {
        if (event.key === "Escape") engineRef.current?.exitWalkthrough();
        return;
      }
      if (newPlanOpen) return;
      if (event.key === "Escape" && mobilePanel) {
        setMobilePanel(null);
        return;
      }
      const selected = selectedIdRef.current;
      if (!viewOnly && (event.key === "r" || event.key === "R") && selected) {
        event.preventDefault();
        rotateRef.current(event.shiftKey ? -45 : 45);
      } else if (!viewOnly && (event.key === "Delete" || event.key === "Backspace") && selected) {
        event.preventDefault();
        void deleteRef.current();
      } else if (event.key === "f" || event.key === "F") {
        event.preventDefault();
        if (selected) engineRef.current?.focusObject(selected);
        else engineRef.current?.setCameraPreset("overview");
      } else if (event.key === "Escape" && selected) {
        selectedIdRef.current = null;
        setSelectedId(null);
        engineRef.current?.selectObject(null, true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobilePanel, newPlanOpen, viewOnly]);

  const handleClose = useCallback(() => {
    try {
      window.close();
    } catch {
      // ignore
    }
    window.setTimeout(() => {
      if (!document.hidden) window.location.href = "/app";
    }, 300);
  }, []);

  const handleSignOut = useCallback(async () => {
    try {
      await signOutFromStudio();
    } catch {
      showToast("Could not sign out. Try refreshing the page.", "error");
    }
  }, [showToast]);

  /* ------------------------------------------------------------------ */
  /* Render                                                              */
  /* ------------------------------------------------------------------ */

  if (authLoading) {
    return (
      <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 bg-[#0c0a08] text-[#e9dcc4]">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[#4c3e27] bg-[#1a150f]">
          <Gem className="h-6 w-6 animate-pulse text-[#d6b25e]" />
        </div>
        <p className="text-sm font-semibold text-[#d6c7ad]">Opening Eventalogy 3D Event Studio…</p>
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  if (role === "vendor") {
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0c0a08] px-4 text-[#f4eee2]">
        <div className="w-full max-w-md rounded-3xl border border-[#3b3123] bg-[#15110d] p-7 text-center shadow-2xl">
          <div className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[#493c28] bg-[#1f1912] text-[#d6b25e]">
            <Building2 className="h-6 w-6" />
          </div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#f8f1e4]">3D Event Studio is for clients &amp; admins</h1>
          <p className="mt-2.5 text-sm leading-relaxed text-[#a99c88]">
            Vendor and venue accounts manage onboarding, availability, enquiries and bookings in the
            Eventalogy Partner app. The web 2D/3D studios are for clients, hosts and admins.
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <a
              href="https://app.eventalogy.com"
              className="rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-4 py-2.5 text-sm font-bold text-[#1b1308]"
            >
              Open Eventalogy Partner app
            </a>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#3d3325] px-4 py-2.5 text-sm font-semibold text-[#d6c9b4] transition hover:border-[#c9a24f]"
            >
              <LogOut className="h-4 w-4" /> Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const plannerLink = plan?.designId
    ? studioHref(`/workspace?designId=${encodeURIComponent(plan.designId)}`)
    : studioHref("/workspace");
  const stats = plan ? planStats(plan) : null;
  const showWelcome = !plan && !dataLoading && !planError;
  const loadingOverlay = dataLoading || switchingPlan;

  return (
    <div className="fixed inset-0 z-[90] flex flex-col overflow-hidden bg-[#0c0a08] font-outfit text-[#f4eee2]">
      {/* Top bar */}
      <header className="relative z-40 flex h-[52px] shrink-0 items-center justify-between gap-2 border-b border-[#2a231a] bg-[#100d0a] px-2.5 sm:px-3.5">
        <div className="flex min-w-0 items-center gap-2">
          {!viewOnly && (
            <button
              type="button"
              onClick={() => setMobilePanel((p) => (p === "library" ? null : "library"))}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#3a3024] text-[#d6b25e] xl:hidden"
              aria-label="Open component library"
            >
              <Library className="h-4 w-4" />
            </button>
          )}
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#2a2013] to-[#1a140d] ring-1 ring-[#4b3c23]">
              <Gem className="h-4 w-4 text-[#e4bf72]" />
            </span>
            <div className="leading-tight">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#b7a583]">EVENTALOGY</p>
              <p className="text-[12px] font-bold text-[#f8f1e4] sm:text-[13px]">3D Event Studio</p>
            </div>
          </div>
          {plan && (
            <span className="ml-2 hidden max-w-[220px] truncate rounded-full border border-[#3a3024] bg-[#17120e] px-2.5 py-1 text-[11px] font-semibold text-[#b8a98f] xl:inline-block" title={plan.eventTitle || "Event plan"}>
              {plan.eventTitle || "Event plan"}
            </span>
          )}
          {viewOnly && (
            <span className="ml-1 rounded-full border border-[#4a3c24] bg-[#1c160e] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[#e6c37c]">
              View-only
            </span>
          )}
        </div>

        <div data-tour="top-actions" className="flex items-center gap-1.5 sm:gap-2">
          {!viewOnly && (
            <button
              type="button"
              onClick={() => setTourOpen(true)}
            title="Start guided Studio tour"
            className="hidden items-center gap-1.5 rounded-xl border border-[#4d3d22] bg-[#1e1710] px-2.5 py-2 text-xs font-semibold text-[#f1d189] transition hover:border-[#d6b25e] hover:text-white sm:inline-flex"
          >
              <Compass className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Tour</span>
            </button>
          )}
          <span
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold sm:inline-flex ${
              saving
                ? "border-[#5d4a27] bg-[#221a10] text-[#e6c27a]"
                : plan
                  ? "border-[#2b4a36] bg-[#12241a] text-[#8fe3b3]"
                  : "border-[#3a3024] bg-[#17120e] text-[#948570]"
            }`}
          >
            {saving ? (
              <>
                <Loader2 className="h-3 w-3 animate-spin" /> Saving…
              </>
            ) : plan ? (
              <>
                <CheckCircle2 className="h-3 w-3" /> Saved · v{plan.version} r{plan.revision}
              </>
            ) : (
              "No plan open"
            )}
          </span>
          {plan && !viewOnly && (
            <button
              type="button"
              onClick={() => setPhotosOpen(true)}
              title="Venue photos (references only — not measurements)"
              className="hidden items-center gap-1.5 rounded-xl border border-[#3a3024] bg-[#17120e] px-3 py-2 text-xs font-semibold text-[#d8cab4] transition hover:border-[#c9a24f] hover:text-white md:inline-flex"
            >
              <Images className="h-3.5 w-3.5 text-[#d6b25e]" />
              Photos{(plan.room?.venuePhotos?.length || 0) > 0 ? ` (${plan.room.venuePhotos!.length})` : ""}
            </button>
          )}
          <a
            href={plannerLink}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#3a3024] bg-[#17120e] px-3 py-2 text-xs font-semibold text-[#d8cab4] transition hover:border-[#c9a24f] hover:text-white"
          >
            Back to 2D Planner
          </a>
          {!viewOnly && (
            <button
              type="button"
              onClick={handleClose}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#5a4424] bg-[#22190e] px-3 py-2 text-xs font-bold text-[#f1d189] transition hover:border-[#d6b25e] hover:bg-[#2c2012]"
              title="Close 3D Studio"
            >
              <X className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Close 3D Studio</span>
              <span className="sm:hidden">Close</span>
            </button>
          )}
          {!viewOnly && (
            <button
              type="button"
              onClick={() => setMobilePanel((p) => (p === "chat" ? null : "chat"))}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#3a3024] text-[#d6b25e] xl:hidden"
              aria-label="Open design chat"
            >
              <MessageSquare className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            className="hidden h-9 w-9 items-center justify-center rounded-xl border border-[#3a3024] text-[#a7977f] transition hover:border-[#c9a24f] hover:text-white sm:inline-flex"
            title={`Sign out${user.email ? ` (${user.email})` : ""}`}
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        {/* Mobile panel backdrop */}
        {!viewOnly && mobilePanel && (
          <button
            type="button"
            aria-label="Close panel"
            onClick={() => setMobilePanel(null)}
            className="absolute inset-0 z-20 bg-black/65 backdrop-blur-[2px] xl:hidden"
          />
        )}

        {/* Left sidebar (editing controls hidden in view-only 3D) */}
        {!viewOnly && (
          <aside
            data-tour="left-panel"
            className={`${
              mobilePanel === "library" ? "absolute inset-y-0 left-0 z-30 flex w-[88vw] max-w-[320px] shadow-2xl" : "hidden"
            } shrink-0 border-r border-[#2a231a] xl:static xl:z-auto xl:flex xl:w-[300px] xl:shadow-none 2xl:w-[318px]`}
          >
            <div className="min-h-0 w-full">
              <StudioLeftPanel
                plan={plan}
                designs={designs.filter((d) => d.designId)}
                library={visibleLibrary}
                search={librarySearch}
                onSearchChange={setLibrarySearch}
                category={libraryCategory}
                onCategoryChange={setLibraryCategory}
                onSelectDesign={(id) => {
                  setMobilePanel(null);
                  void handleSelectDesign(id);
                }}
                onNewPlan={() => {
                  if (engineRef.current?.isWalkthroughActive()) engineRef.current.exitWalkthrough();
                  setCreateError(null);
                  setNewPlanOpen(true);
                  setMobilePanel(null);
                }}
                onAddItem={(item) => {
                  setMobilePanel(null);
                  void addLibraryItem(item);
                }}
                onDragStart={handleLibraryDragStart}
                onDragEnd={handleLibraryDragEnd}
                paletteId={plan?.style?.paletteId || DEFAULT_PALETTE_ID}
                onSelectPalette={selectPalette}
                saving={saving || creatingPlan || switchingPlan}
              />
            </div>
          </aside>
        )}


        {/* Center 3D canvas + HUD */}
        <main
          data-tour="canvas"
          className="relative min-w-0 flex-1 overflow-hidden bg-[#0b0907]"
          onDragOver={handleCanvasDragOver}
          onDrop={handleCanvasDrop}
        >
          <div ref={mountRef} className="absolute inset-0 z-0" />

          {/* HUD overlay: planning mode */}
          {plan && engineReady && !engineError && !walkMode && (
            <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-2.5 sm:p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-col items-start gap-1.5">
                  {/* Camera presets + Walkthrough */}
                  <div
                    data-tour="view-bar"
                    className="pointer-events-auto flex max-w-full flex-wrap items-center gap-1 rounded-2xl border border-[#3a3024]/80 bg-[#120f0c]/80 p-1 shadow-lg backdrop-blur"
                  >
                    <span className="hidden items-center gap-1 px-2 text-[10px] font-bold uppercase tracking-wider text-[#8f8069] 2xl:inline-flex">
                      <Camera className="h-3.5 w-3.5 text-[#d6b25e]" /> View
                    </span>
                    {CAMERA_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => engineRef.current?.setCameraPreset(opt.id)}
                        className="rounded-xl px-2 py-1.5 text-[11px] font-semibold text-[#cfc0a7] transition hover:bg-[#2a2117] hover:text-[#f7ebd5]"
                      >
                        {opt.label}
                      </button>
                    ))}
                    <span className="mx-0.5 hidden h-5 w-px bg-[#3a3024] sm:block" />
                    <button
                      type="button"
                      onClick={toggleWalkthrough}
                      title="Enter eye-level walkthrough (WASD move, drag to look, Esc exit)"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#5a4626] bg-[#261d10] px-2 py-1.5 text-[11px] font-bold text-[#f0d28c] transition hover:border-[#d6b25e] hover:bg-[#302413]"
                    >
                      <Footprints className="h-3.5 w-3.5" /> Walkthrough
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrawingsOpen(true)}
                      title="Open 2D drawings: top plan, front elevation and side elevation"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#3a3024] bg-[#17120e] px-2 py-1.5 text-[11px] font-semibold text-[#d8cab4] transition hover:border-[#c9a24f] hover:text-white"
                    >
                      <FileImage className="h-3.5 w-3.5 text-[#d6b25e]" /> Drawings
                    </button>
                    {!viewOnly && (
                      <button
                        type="button"
                        onClick={() => setPhotosOpen(true)}
                        title="Venue photos (references only — not measurements)"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#3a3024] bg-[#17120e] px-2 py-1.5 text-[11px] font-semibold text-[#d8cab4] transition hover:border-[#c9a24f] hover:text-white"
                      >
                        <Images className="h-3.5 w-3.5 text-[#d6b25e]" /> Photos
                        {(plan?.room?.venuePhotos?.length || 0) > 0 ? ` (${plan!.room.venuePhotos!.length})` : ""}
                      </button>
                    )}
                  </div>

                  {/* Overlay toggles */}
                  <div
                    data-tour="overlays-bar"
                    className="pointer-events-auto flex flex-wrap items-center gap-1 rounded-2xl border border-[#3a3024]/80 bg-[#120f0c]/80 p-1 shadow-lg backdrop-blur"
                  >
                    <span className="hidden items-center gap-1 px-2 text-[10px] font-bold uppercase tracking-wider text-[#8f8069] sm:inline-flex">
                      <Layers className="h-3.5 w-3.5 text-[#d6b25e]" /> Overlays
                    </span>
                    <OverlayToggle
                      active={zonesVisible}
                      title="Show stage, seating, catering, production and decor zones"
                      label="Zones"
                      onClick={() => setZonesVisible((v) => !v)}
                    >
                      <Layers className="h-3.5 w-3.5" />
                    </OverlayToggle>
                    <OverlayToggle
                      active={flowVisible}
                      title="Show guest flow from entrances through aisles to the stage"
                      label="Guest flow"
                      onClick={() => setFlowVisible((v) => !v)}
                    >
                      <Route className="h-3.5 w-3.5" />
                    </OverlayToggle>
                    <OverlayToggle
                      active={soundVisible}
                      title="Show speaker coverage heatmap and sound preview"
                      label="Sound map"
                      onClick={() => setSoundVisible((v) => !v)}
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </OverlayToggle>
                  </div>

                  {/* Insight panel */}
                  {(zonesVisible || flowVisible || soundVisible) && (
                    <div className="pointer-events-auto w-[272px] max-w-[78vw] rounded-2xl border border-[#3a3024]/85 bg-[#120f0c]/90 p-3 text-[11px] leading-snug text-[#c3b49d] shadow-xl backdrop-blur">
                      {soundVisible && (
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-bold text-[#f1dfbb]">
                              <Volume2 className="h-3.5 w-3.5 text-[#7dd3fc]" /> Sound coverage
                            </span>
                            {speakers.length > 0 && (
                              <span className="text-[10px] text-[#9a8b75]">
                                {speakers.length} speaker{speakers.length === 1 ? "" : "s"}
                              </span>
                            )}
                          </div>
                          {speakers.length === 0 ? (
                            <>
                              <p className="mt-1.5 text-[#a99b85]">
                                {viewOnly
                                  ? "No speakers in this plan yet. Add speakers in the 2D Planner to see coverage here."
                                  : "No speakers in this plan yet. Add a left + right pair near the stage to see coverage and try the event-aware ambient preview."}
                              </p>
                              {!viewOnly && (
                                <button
                                  type="button"
                                  onClick={() => void addSpeakerPair()}
                                  disabled={saving}
                                  className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-3 py-1.5 text-[11px] font-bold text-[#1b1308] transition hover:brightness-105 disabled:opacity-50"
                                >
                                  <Plus className="h-3.5 w-3.5" /> Add L/R speaker pair
                                </button>
                              )}
                            </>
                          ) : (
                            <>
                              <p className="mt-1 text-[10px] text-[#9d8f79]">
                                Good coverage over{" "}
                                <b className="text-[#f2e3c6]">{Math.round(soundCoverage?.goodPercent ?? 0)}%</b>{" "}
                                of the floor · peak{" "}
                                {Math.round(Math.min(1, soundCoverage?.peak ?? 0) * 100)}%
                              </p>
                              <div
                                className="mt-2 h-2 rounded-full"
                                style={{
                                  background:
                                    "linear-gradient(90deg,#3b82f6,#2dd4bf,#a3e635,#facc15,#fb923c,#f43f5e)",
                                }}
                              />
                              <div className="mt-0.5 flex justify-between text-[9px] uppercase tracking-wide text-[#827562]">
                                <span>Quiet</span>
                                <span>Strong</span>
                              </div>
                              <p className="mt-1.5 text-[10px] leading-snug text-[#8fb3d1]" title={soundProfile.description}>
                                Preview: <b className="font-semibold text-[#cfe9ff]">{soundProfile.label}</b>
                              </p>
                              <div className="mt-2 flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void toggleSoundPreview()}
                                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#3f5468] bg-[#17232e] px-2.5 py-1.5 text-[11px] font-bold text-[#cfe9ff] transition hover:border-[#7dd3fc]"
                                >
                                  {soundPlaying ? (
                                    <>
                                      <Square className="h-3 w-3" /> Stop preview
                                    </>
                                  ) : (
                                    <>
                                      <Play className="h-3 w-3" /> Ambient preview
                                    </>
                                  )}
                                </button>
                                {!viewOnly && (
                                  <button
                                    type="button"
                                    onClick={() => void addSpeakerPair()}
                                    disabled={saving}
                                    title="Add another left/right speaker pair"
                                    className="inline-flex items-center gap-1 rounded-xl border border-[#3a3024] px-2 py-1.5 text-[11px] font-semibold text-[#d9ccb7] transition hover:border-[#c9a24f] disabled:opacity-50"
                                  >
                                    <Plus className="h-3 w-3" /> Pair
                                  </button>
                                )}
                              </div>
                              {soundPlaying && (
                                <div className="mt-1.5 flex items-center gap-1.5 rounded-xl border border-[#2c3c4c] bg-[#111c26] px-2 py-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = !soundMuted;
                                      setSoundMuted(next);
                                      soundPreviewRef.current?.setMuted(next);
                                    }}
                                    aria-label={soundMuted ? "Unmute sound preview" : "Mute sound preview"}
                                    title={soundMuted ? "Unmute sound preview" : "Mute sound preview"}
                                    className="text-[#bfe2ff] transition hover:text-white"
                                  >
                                    {soundMuted ? (
                                      <VolumeX className="h-3.5 w-3.5" />
                                    ) : (
                                      <Volume2 className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                  <input
                                    type="range"
                                    min={0}
                                    max={100}
                                    value={soundMuted ? 0 : soundVolume}
                                    aria-label="Sound preview volume"
                                    onChange={(event) => {
                                      const next = Number(event.target.value);
                                      if (soundMuted && next > 0) {
                                        setSoundMuted(false);
                                        soundPreviewRef.current?.setMuted(false);
                                      }
                                      setSoundVolume(next);
                                      soundPreviewRef.current?.setVolume(next / 100);
                                    }}
                                    className="h-1 flex-1 cursor-pointer accent-[#7dd3fc]"
                                  />
                                  <span className="w-8 text-right text-[9px] tabular-nums text-[#8fa9c4]">
                                    {soundMuted ? "Muted" : `${soundVolume}%`}
                                  </span>
                                </div>
                              )}
                              <p className="mt-1.5 text-[9px] leading-snug text-[#746856]">
                                Relative planning preview — not a calibrated acoustic simulation. Event-aware
                                procedural audio is synthesised in your browser.
                              </p>
                            </>
                          )}
                        </div>
                      )}

                      {flowVisible && (
                        <div className={soundVisible ? "mt-2.5 border-t border-[#2c241b] pt-2.5" : ""}>
                          <span className="inline-flex items-center gap-1.5 font-bold text-[#f1dfbb]">
                            <Route className="h-3.5 w-3.5 text-[#ffc857]" /> Guest flow
                          </span>
                          <p className="mt-1 text-[10px] text-[#9d8f79]">
                            Entrances → rear and side aisles → stage front. Amber arrows show the main route;
                            cyan shows secondary exits.
                          </p>
                        </div>
                      )}

                      {zonesVisible && (
                        <div
                          className={soundVisible || flowVisible ? "mt-2.5 border-t border-[#2c241b] pt-2.5" : ""}
                        >
                          <span className="inline-flex items-center gap-1.5 font-bold text-[#f1dfbb]">
                            <Layers className="h-3.5 w-3.5 text-[#86efac]" /> Zones
                          </span>
                          <div className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-1">
                            {(Object.keys(ZONE_META) as ZoneKind[]).map((kind) => (
                              <span
                                key={kind}
                                className="inline-flex items-center gap-1.5 text-[10px] text-[#b6a88f]"
                              >
                                <span
                                  className="h-2 w-2 rounded-sm"
                                  style={{ backgroundColor: ZONE_META[kind].color }}
                                />
                                {ZONE_META[kind].label}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Theme switch */}
                <div className="pointer-events-auto flex items-center gap-1 rounded-2xl border border-[#3a3024]/80 bg-[#120f0c]/80 p-1 shadow-lg backdrop-blur">
                  {THEME_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = theme === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setTheme(opt.id)}
                        title={`Switch 3D lighting to ${opt.label}`}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition ${
                          active
                            ? "bg-gradient-to-r from-[#e0bb6c] to-[#c99a41] text-[#1b1308]"
                            : "text-[#cfc0a7] hover:bg-[#2a2117] hover:text-[#f7ebd5]"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                {/* Selection toolbar */}
                {selectedObject && (
                  <div className="pointer-events-auto mx-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-[#5b4826]/80 bg-[#120f0c]/90 px-2 py-1.5 shadow-xl backdrop-blur">
                    <span className="max-w-[180px] truncate px-1.5 text-[11px] font-bold text-[#f4e8d2]" title={selectedObject.label}>
                      {selectedObject.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => rotateSelected(-45)}
                      disabled={!!selectedObject.locked || saving}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#3a3024] text-[#dfd2bd] transition hover:border-[#c9a24f] disabled:opacity-35"
                      title="Rotate 45° left"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => rotateSelected(45)}
                      disabled={!!selectedObject.locked || saving}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#3a3024] text-[#dfd2bd] transition hover:border-[#c9a24f] disabled:opacity-35"
                      title="Rotate 45° right"
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={focusSelected}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#3a3024] text-[#dfd2bd] transition hover:border-[#c9a24f]"
                      title="Focus camera (F)"
                    >
                      <Crosshair className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void duplicateSelected()}
                      disabled={saving}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#3a3024] text-[#dfd2bd] transition hover:border-[#c9a24f] disabled:opacity-35"
                      title="Duplicate"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRightTab("properties")}
                      className="hidden items-center rounded-lg border border-[#3a3024] px-2.5 py-1.5 text-[11px] font-semibold text-[#dfd2bd] transition hover:border-[#c9a24f] sm:inline-flex"
                    >
                      Edit numbers
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteSelected()}
                      disabled={saving || !!selectedObject.locked}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#5c2a30] bg-[#261416] text-[#ffb2b9] transition hover:border-[#ff7c88] disabled:opacity-35"
                      title="Delete (Del)"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.selectObject(null, true)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#9d8e78] transition hover:bg-[#2a2117] hover:text-white"
                      title="Deselect (Esc)"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {/* Stats / help footer */}
                <div className="flex items-end justify-between gap-2">
                  <div className="pointer-events-auto flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-[#3a3024]/75 bg-[#120f0c]/80 px-3 py-2 text-[10px] text-[#b2a38c] shadow-lg backdrop-blur sm:text-[11px]">
                    {stats && (
                      <>
                        <span>
                          <b className="text-[#f0e2ca]">{stats.tables}</b> tables
                        </span>
                        <span>
                          <b className="text-[#f0e2ca]">{stats.seats}</b> seats / {stats.guests} guests
                        </span>
                        <span className={stats.errors > 0 ? "text-[#ffb48a]" : "text-[#8fe3b3]"}>
                          {stats.errors > 0 ? `${stats.errors} layout check${stats.errors === 1 ? "" : "s"}` : "Layout clear"}
                        </span>
                      </>
                    )}
                    <span className="hidden text-[#7e715e] md:inline">Preliminary 3D planning visual</span>
                  </div>
                  {viewOnly ? (
                    <div className="pointer-events-none hidden rounded-2xl border border-[#3a3024]/75 bg-[#120f0c]/75 px-3 py-2 text-[10px] text-[#9b8c76] shadow-lg backdrop-blur xl:block">
                      View-only 3D · orbit · zoom · walkthrough · edit in the 2D Planner
                    </div>
                  ) : (
                    <div className="pointer-events-none hidden rounded-2xl border border-[#3a3024]/75 bg-[#120f0c]/75 px-3 py-2 text-[10px] text-[#9b8c76] shadow-lg backdrop-blur xl:block">
                      Drag item to move · <kbd className="rounded bg-[#2a2117] px-1">R</kbd> rotate ·{" "}
                      <kbd className="rounded bg-[#2a2117] px-1">Del</kbd> remove · <kbd className="rounded bg-[#2a2117] px-1">F</kbd> focus
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* HUD overlay: walkthrough mode */}
          {plan && engineReady && !engineError && walkMode && (
            <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-2.5 sm:p-3.5">
              <div className="flex justify-center">
                <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-2 rounded-2xl border border-[#5a4626]/85 bg-[#120f0c]/88 px-3.5 py-2 text-[11px] text-[#e4d4b8] shadow-xl backdrop-blur">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#f4e3bd]">
                    <Footprints className="h-4 w-4 text-[#d6b25e]" /> Walkthrough · eye height 1.65m
                  </span>
                  <span className="hidden text-[10px] text-[#a4937a] sm:inline">
                    W A S D move · drag to look · ← → turn · Esc exit
                  </span>
                  <button
                    type="button"
                    onClick={toggleWalkthrough}
                    className="rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-3 py-1.5 text-[11px] font-bold text-[#1b1308] transition hover:brightness-105"
                  >
                    Exit walkthrough
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-end justify-between gap-2">
                <div className="pointer-events-auto flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-[#3a3024]/75 bg-[#120f0c]/80 px-3 py-2 text-[10px] text-[#b2a38c] shadow-lg backdrop-blur sm:text-[11px]">
                  {stats && (
                    <>
                      <span>
                        <b className="text-[#f0e2ca]">{stats.tables}</b> tables
                      </span>
                      <span>
                        <b className="text-[#f0e2ca]">{stats.seats}</b> seats / {stats.guests} guests
                      </span>
                      <span className={stats.errors > 0 ? "text-[#ffb48a]" : "text-[#8fe3b3]"}>
                        {stats.errors > 0
                          ? `${stats.errors} layout check${stats.errors === 1 ? "" : "s"}`
                          : "Layout clear"}
                      </span>
                    </>
                  )}
                  <span className="hidden text-[#7e715e] md:inline">Walk mode</span>
                </div>

                <div className="pointer-events-auto rounded-2xl border border-[#3a3024]/85 bg-[#120f0c]/88 p-2 shadow-xl backdrop-blur">
                  <div className="grid grid-cols-3 gap-1.5">
                    <HoldButton
                      label="Turn left"
                      onHold={(pressed) => engineRef.current?.setWalkButton("turnLeft", pressed)}
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>Turn L</span>
                    </HoldButton>
                    <HoldButton
                      label="Move forward"
                      onHold={(pressed) => engineRef.current?.setWalkButton("forward", pressed)}
                    >
                      <ArrowUp className="h-4 w-4" />
                      <span>Forward</span>
                    </HoldButton>
                    <HoldButton
                      label="Turn right"
                      onHold={(pressed) => engineRef.current?.setWalkButton("turnRight", pressed)}
                    >
                      <RotateCw className="h-4 w-4" />
                      <span>Turn R</span>
                    </HoldButton>
                    <HoldButton
                      label="Step left"
                      onHold={(pressed) => engineRef.current?.setWalkButton("left", pressed)}
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>Left</span>
                    </HoldButton>
                    <HoldButton
                      label="Move back"
                      onHold={(pressed) => engineRef.current?.setWalkButton("back", pressed)}
                    >
                      <ArrowDown className="h-4 w-4" />
                      <span>Back</span>
                    </HoldButton>
                    <HoldButton
                      label="Step right"
                      onHold={(pressed) => engineRef.current?.setWalkButton("right", pressed)}
                    >
                      <ArrowRight className="h-4 w-4" />
                      <span>Right</span>
                    </HoldButton>
                  </div>
                  <p className="mt-1.5 text-center text-[10px] text-[#8f816c]">
                    Hold to move · drag the view to look around
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Drag hint */}
          {draggingItemId && (
            <div className="pointer-events-none absolute left-1/2 top-3 z-30 -translate-x-1/2 rounded-full border border-[#5d4a27] bg-[#17120e]/95 px-4 py-2 text-xs font-semibold text-[#f0d698] shadow-xl">
              Drop on the floor to place {draggingItemRef.current?.name || "item"} · green ghost = safe, red = blocked
            </div>
          )}

          {/* Engine error */}
          {engineError && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0c0a08]/92 p-6">
              <div className="max-w-md rounded-3xl border border-[#5c2a30] bg-[#1d1113] p-6 text-center">
                <AlertTriangle className="mx-auto mb-3 h-7 w-7 text-[#ffb48a]" />
                <h2 className="text-lg font-bold text-[#f9ecdf]">3D view unavailable</h2>
                <p className="mt-2 text-sm leading-relaxed text-[#c6b5aa]">{engineError}</p>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-4 py-2.5 text-sm font-bold text-[#1b1308]"
                >
                  <RefreshCw className="h-4 w-4" /> Reload 3D Studio
                </button>
              </div>
            </div>
          )}

          {/* Loading overlay */}
          {loadingOverlay && !engineError && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0c0a08]/72 backdrop-blur-[2px]">
              <div className="flex items-center gap-3 rounded-2xl border border-[#3a3024] bg-[#15110d] px-5 py-4 text-sm font-semibold text-[#e9dcc4] shadow-2xl">
                <Loader2 className="h-5 w-5 animate-spin text-[#d6b25e]" />
                {switchingPlan ? "Opening plan…" : "Loading your event plans…"}
              </div>
            </div>
          )}

          {/* Load error */}
          {planError && !plan && !dataLoading && (
            <div className="absolute inset-0 z-20 flex items-center justify-center p-6">
              <div className="max-w-md rounded-3xl border border-[#5c2a30] bg-[#1b1113]/95 p-6 text-center">
                <AlertTriangle className="mx-auto mb-3 h-7 w-7 text-[#ffb48a]" />
                <h2 className="text-lg font-bold text-[#f9ecdf]">Could not load your plans</h2>
                <p className="mt-2 text-sm leading-relaxed text-[#c9b9ad]">{planError}</p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setReloadTick((n) => n + 1)}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-4 py-2.5 text-sm font-bold text-[#1b1308]"
                  >
                    <RefreshCw className="h-4 w-4" /> Try again
                  </button>
                  {!viewOnly && (
                    <button
                      type="button"
                      onClick={() => setNewPlanOpen(true)}
                      className="rounded-xl border border-[#4a3c2b] px-4 py-2.5 text-sm font-semibold text-[#e2d4bd]"
                    >
                      Start a new plan anyway
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* View-only empty state */}
          {showWelcome && !engineError && viewOnly && (
            <div className="absolute inset-0 z-20 flex items-center justify-center overflow-y-auto p-4">
              <div className="w-full max-w-md rounded-3xl border border-[#3b3123] bg-[#14100c]/95 p-6 text-center shadow-2xl backdrop-blur sm:p-8">
                <Box className="mx-auto mb-4 h-7 w-7 text-[#e4bf72]" />
                <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#fbf5e8]">
                  3D view is view-only
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-[#ac9f8b]">
                  Open a plan from the 2D Planner to view its 3D venue here. All editing,
                  exports and sharing happen in the 2D Planner.
                </p>
                <a
                  href={studioHref("/workspace")}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-4 py-2.5 text-sm font-bold text-[#1b1308]"
                >
                  <ArrowLeft className="h-4 w-4" /> Go to 2D Planner
                </a>
              </div>
            </div>
          )}

          {/* Welcome / empty state */}
          {showWelcome && !engineError && !viewOnly && (
            <div className="absolute inset-0 z-20 flex items-center justify-center overflow-y-auto p-4">
              <div className="w-full max-w-2xl rounded-3xl border border-[#3b3123] bg-[#14100c]/95 p-6 text-center shadow-2xl backdrop-blur sm:p-8">
                <div className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[#4b3c23] bg-[#20180f]">
                  <Sparkles className="h-6 w-6 text-[#e4bf72]" />
                </div>
                <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#fbf5e8] sm:text-3xl">
                  Design your event in 3D
                </h1>
                <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-[#ac9f8b]">
                  Choose a wedding, corporate, birthday, concert or campus layout, then drag pieces around in 3D or ask the AI assistant for changes. Everything saves to your Eventalogy plans.
                </p>

                {!creatingPlan && (
                  <div className="mt-5 flex flex-wrap justify-center gap-1.5">
                    {EVENT_TYPE_OPTIONS.map((option) => {
                      const typeActive = welcomeEventType === option.id;
                      const TypeIcon =
                        option.id === "wedding"
                          ? Trees
                          : option.id === "corporate_conference"
                            ? Briefcase
                            : option.id === "birthday"
                              ? Cake
                              : option.id === "concert_festival"
                                ? Music
                                : GraduationCap;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          title={option.hint}
                          onClick={() => setWelcomeEventType(option.id)}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                            typeActive
                              ? "bg-[#d6b25e] text-[#1a1308]"
                              : "border border-[#3a3024] bg-[#1a1510] text-[#cfc0a7] hover:border-[#c9a24f]"
                          }`}
                        >
                          <TypeIcon className="h-3.5 w-3.5" /> {option.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {creatingPlan ? (
                  <div className="mt-7 flex flex-col items-center gap-2.5 rounded-2xl border border-[#3a3024] bg-[#19140f] px-5 py-7">
                    <Loader2 className="h-6 w-6 animate-spin text-[#d6b25e]" />
                    <p className="text-sm font-semibold text-[#f0e2ca]">Building your 3D venue?</p>
                    <p className="text-xs text-[#9a8c77]">Placing the stage, furniture and exits safely.</p>
                  </div>
                ) : (
                  <div className="mt-6 grid gap-2.5 text-left sm:grid-cols-3">
                    {EVENT_PRESETS.filter((p) => p.eventType === welcomeEventType).map((preset) => {
                      const Icon = preset.input.openSky
                        ? Trees
                        : preset.eventType === "corporate_conference"
                          ? Briefcase
                          : preset.eventType === "birthday"
                            ? Cake
                            : preset.eventType === "concert_festival"
                              ? Music
                              : preset.eventType === "campus_event"
                                ? GraduationCap
                                : Building2;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => void handleCreatePlan(preset.input)}
                          className="group rounded-2xl border border-[#342b20] bg-[#1a1510] p-4 text-left transition hover:border-[#d6b25e] hover:bg-[#221b13]"
                        >
                          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#2a2116] text-[#e2bf76] transition group-hover:bg-[#d6b25e] group-hover:text-[#1a1308]">
                            <Icon className="h-4 w-4" />
                          </span>
                          <span className="mt-3 block text-sm font-bold text-[#f7f0e2]">{preset.name}</span>
                          <span className="mt-1 block text-[11px] leading-snug text-[#a6967f]">{preset.blurb}</span>
                          <span className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-bold text-[#e2bf76]">
                            Open in 3D <ArrowRight className="h-3 w-3 transition group-hover:translate-x-0.5" />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {createError && (
                  <div className="mt-4 rounded-xl border border-[#6b2d34] bg-[#2a1317] px-3.5 py-2.5 text-xs text-[#ffb4bc]">
                    {createError}
                  </div>
                )}

                {!creatingPlan && (
                  <div className="mt-5 flex flex-col items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCreateError(null);
                        setNewPlanOpen(true);
                      }}
                      className="rounded-xl border border-[#4a3c2b] px-4 py-2.5 text-xs font-semibold text-[#e5d7c0] transition hover:border-[#c9a24f]"
                    >
                      Customise event type, venue size &amp; guests
                    </button>
                    <p className="text-[10px] leading-snug text-[#7f7260]">
                      Preliminary planning visual only — verify dimensions, exits, rigging and safety on site.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Onboarding button when plan exists but engine still starting */}
          {!plan && !dataLoading && !planError && !engineReady && !engineError && (
            <div className="absolute inset-0 z-10 flex items-center justify-center text-xs text-[#8c7e69]">
              Starting 3D renderer…
            </div>
          )}
        </main>

        {/* Right sidebar */}
        {viewOnly ? (
          <aside className="hidden shrink-0 border-l border-[#2a231a] bg-[#120f0c] xl:flex xl:w-[300px] 2xl:w-[320px]">
            <div className="flex h-full w-full flex-col gap-4 overflow-y-auto p-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#a4926f]">
                  View-only 3D preview
                </p>
                <h2 className="mt-1 text-base font-bold text-[#f8f1e4]">
                  {plan?.eventTitle || "Event plan"}
                </h2>
                {plan && (
                  <p className="mt-1 text-[11px] text-[#9d917e]">
                    {plan.eventTypeLabel || plan.eventType} · {plan.layoutMode} · v{plan.version} r{plan.revision}
                  </p>
                )}
              </div>
              {stats && (
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl border border-[#2f281f] bg-[#15110d] p-3">
                    <p className="text-[10px] uppercase tracking-wide text-[#7f7260]">Pieces</p>
                    <p className="mt-1 font-bold text-[#f1e4cc]">{stats.objects}</p>
                  </div>
                  <div className="rounded-xl border border-[#2f281f] bg-[#15110d] p-3">
                    <p className="text-[10px] uppercase tracking-wide text-[#7f7260]">Seats / guests</p>
                    <p className="mt-1 font-bold text-[#f1e4cc]">
                      {stats.seats} / {stats.guests}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#2f281f] bg-[#15110d] p-3">
                    <p className="text-[10px] uppercase tracking-wide text-[#7f7260]">Room</p>
                    <p className="mt-1 font-bold text-[#f1e4cc]">
                      {plan?.room.widthM}m × {plan?.room.lengthM}m
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#2f281f] bg-[#15110d] p-3">
                    <p className="text-[10px] uppercase tracking-wide text-[#7f7260]">Layout checks</p>
                    <p className={`mt-1 font-bold ${(stats.errors || 0) > 0 ? "text-[#ffb48a]" : "text-[#8fe3b3]"}`}>
                      {stats.errors > 0 ? stats.errors : "Clear"}
                    </p>
                  </div>
                </div>
              )}
              <div className="rounded-2xl border border-[#2f281f] bg-[#110e0b] p-3 text-[11px] leading-relaxed text-[#9d917e]">
                Orbit, zoom, walkthrough, camera views, overlays and drawings work here.
                Editing, uploads, exports and sharing are disabled in 3D — use the 2D Planner.
              </div>
              <a
                href={plannerLink}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#4a3c24] bg-[#1c160e] px-3 py-2.5 text-xs font-bold text-[#f1d189] transition hover:border-[#d6b25e]"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to 2D Planner
              </a>
            </div>
          </aside>
        ) : (
          <aside
            data-tour="right-panel"
            className={`${
              mobilePanel === "chat" ? "absolute inset-y-0 right-0 z-30 flex w-[92vw] max-w-[370px] shadow-2xl" : "hidden"
            } shrink-0 border-l border-[#2a231a] xl:static xl:z-auto xl:flex xl:w-[345px] xl:shadow-none 2xl:w-[365px]`}
          >
            <div className="min-h-0 w-full">
              <StudioRightPanel
                tab={rightTab}
                onTabChange={setRightTab}
                plan={plan}
                selected={selectedObject}
                chatMessages={chatMessages}
                chatBusy={chatBusy}
                chatInput={chatInput}
                onChatInputChange={setChatInput}
                onSendChat={(text) => void handleSendChat(text)}
                chatImages={chatImages.map((item) => ({
                  id: item.id,
                  name: item.file.name,
                  previewUrl: item.previewUrl,
                }))}
                onAddChatImages={addChatImages}
                onRemoveChatImage={removeChatImage}
                saving={saving || creatingPlan || switchingPlan}
                onPatchSelected={(patch) => void patchSelected(patch)}
                onRotateSelected={rotateSelected}
                onDuplicateSelected={() => void duplicateSelected()}
                onDeleteSelected={() => void deleteSelected()}
                onToggleLock={() => void toggleLockSelected()}
                onFocusSelected={focusSelected}
              />
            </div>
          </aside>
        )}

      </div>

      {/* 2D drawings generated from the same plan geometry (view-only, no export controls) */}
      <DrawingsModal
        open={drawingsOpen}
        plan={plan}
        onClose={() => setDrawingsOpen(false)}
      />
      {!viewOnly && (
        <>
          <VenuePhotosModal
            open={photosOpen}
            plan={plan}
            getToken={getStudioToken}
            onClose={() => setPhotosOpen(false)}
            onPhotosChanged={applyVenuePhotos}
          />

          {/* New plan modal */}
          <NewPlanModal
            open={newPlanOpen}
            canClose={!!plan || designs.length > 0}
            busy={creatingPlan}
            error={createError}
            onClose={() => {
              if (!creatingPlan) setNewPlanOpen(false);
            }}
            onCreate={(input, venuePhotos) => void handleCreatePlan(input, venuePhotos)}
            onPlannerHelp={handlePlannerHelp}
          />
        </>
      )}

      {/* Real-UI guided spotlight tour (auto-starts once after sign-in/sign-up) */}
      <LiveStudioTour open={tourOpen && !viewOnly} onClose={closeLiveTour} />

      {/* Toast */}
      {toast && (
        <div
          className={`pointer-events-none fixed left-1/2 top-[62px] z-[95] flex max-w-[92vw] -translate-x-1/2 items-start gap-2 rounded-2xl border px-4 py-2.5 text-xs font-semibold shadow-2xl ${
            toast.type === "success"
              ? "border-[#2c5740] bg-[#10251a] text-[#a8efc6]"
              : toast.type === "error"
                ? "border-[#6b2d34] bg-[#2a1317] text-[#ffb9c0]"
                : "border-[#5c4a29] bg-[#211a10] text-[#f0d79e]"
          }`}
          role="status"
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          ) : toast.type === "error" ? (
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          ) : (
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}
