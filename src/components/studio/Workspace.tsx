"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Box,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Gem,
  GripVertical,
  Layers,
  Library,
  Loader2,
  Lock,
  LogOut,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Search,
  Send,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Unlock,
  Users,
} from "lucide-react";
import {
  assistantDesignEdit,
  getDesign,
  getEquipment,
  listCustomComponents,
  listDesigns,
  reviseDesign,
  StudioApiError,
} from "@/components/wedding3d/api";
import {
  downloadFloorPlanSvg,
  BACKEND_EXPORTS,
  fetchBackendExport,
  triggerBlobDownload,
  type BackendExportFormat,
} from "@/components/wedding3d/exports";
import { getIdTokenSafe } from "@/components/wedding3d/firebaseAuth";
import {
  BUILTIN_LIBRARY,
  CC0_LIBRARY,
  LIBRARY_CATEGORIES,
  STAGING_LIBRARY,
  catalogToLibraryItems,
  customComponentToLibraryItem,
  libraryItemToAddObject,
  mergeLibraryItems,
  publicCatalogToLibraryItems,
  searchLibrary,
} from "@/components/wedding3d/library";
import type {
  ChatMessage,
  CustomComponent,
  DesignObject,
  DesignPlan,
  LibraryItem,
  RevisionOp,
} from "@/components/wedding3d/types";
import {
  findFreeSpots,
  libraryTemplate,
  nearestValidPlacement,
  planStats,
  snapToGrid,
  validatePatch,
  validatePlacement,
} from "@/components/wedding3d/validation";
import PlanAdvisorPanel from "./PlanAdvisorPanel";
import PlanCanvas, {
  type CanvasDragPreview,
  type CanvasDropGhost,
  type PlanCanvasHandle,
} from "./PlanCanvas";
import ShareDialog from "./ShareDialog";
import { useStudioSession } from "./StudioSession";
import { joinStudioPath, studioHref, useStudioBase } from "./studioPaths";
import {
  fetchComponentCatalog,
  fetchPlanAdvisor,
  fetchPlanningFee,
  formatInr,
  getRememberedEventValue,
  isPlanAdvisorUnavailable,
  localTierForEventValue,
  type PlanAdvisor,
  type PlanningFeeInfo,
  type ThreeDMode,
} from "./studioApi";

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
  return `Opened "${plan.eventTitle || "your event plan"}" (v${plan.version}, rev ${plan.revision}) with ${plan.objects.length} pieces for ${plan.guestCount} guests.

I can add, move, rotate or remove pieces, or review the plan. Ask naturally, like ${examples}, or “review my plan”.`;
}

function NumberField({
  label,
  value,
  step = 0.25,
  disabled,
  onCommit,
}: {
  label: string;
  value: number;
  step?: number;
  disabled?: boolean;
  onCommit: (value: number) => void;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => {
    setText(String(Number.isFinite(value) ? Math.round(value * 100) / 100 : value));
  }, [value]);
  const commit = () => {
    const parsed = Number(text);
    if (Number.isFinite(parsed) && Math.abs(parsed - value) > 0.0001) {
      onCommit(parsed);
    } else {
      setText(String(value));
    }
  };
  return (
    <label className="block">
      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[#9c8e79]">
        {label}
      </span>
      <input
        type="number"
        step={step}
        value={text}
        disabled={disabled}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
            (event.currentTarget as HTMLInputElement).blur();
          }
        }}
        className="w-full rounded-lg border border-[#3a3024] bg-[#0f0c09] px-2.5 py-2 text-xs text-[#f4eee2] outline-none focus:border-[#c9a24f] disabled:cursor-not-allowed disabled:opacity-45"
      />
    </label>
  );
}

export default function Workspace() {
  const { user, signOut } = useStudioSession();
  const base = useStudioBase();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [plan, setPlan] = useState<DesignPlan | null>(null);
  const [designs, setDesigns] = useState<DesignPlan[]>([]);
  const [catalog, setCatalog] = useState<LibraryItem[]>([]);
  const [publicCatalog, setPublicCatalog] = useState<LibraryItem[]>([]);
  const [customComponents, setCustomComponents] = useState<CustomComponent[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ id: number; text: string; type: "success" | "error" | "info" } | null>(null);

  const [librarySearch, setLibrarySearch] = useState("");
  const [libraryCategory, setLibraryCategory] = useState("all");
  const [dragItemId, setDragItemId] = useState<string | null>(null);
  const [dropGhost, setDropGhost] = useState<CanvasDropGhost | null>(null);
  const [movePreview, setMovePreview] = useState<CanvasDragPreview | null>(null);

  const [rightTab, setRightTab] = useState<"chat" | "properties">("chat");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);

  const [shareOpen, setShareOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportBusy, setExportBusy] = useState<string | null>(null);

  const [planEventValue, setPlanEventValue] = useState<number | null>(null);
  const [planningFee, setPlanningFee] = useState<PlanningFeeInfo | null>(null);
  const [threeDOptIn, setThreeDOptIn] = useState(false);

  const [advisorOpen, setAdvisorOpen] = useState(false);
  const [advisor, setAdvisor] = useState<PlanAdvisor | null>(null);
  const [advisorLoading, setAdvisorLoading] = useState(false);
  const [advisorError, setAdvisorError] = useState<string | null>(null);
  const [advisorUnavailable, setAdvisorUnavailable] = useState(false);
  const [advisorTick, setAdvisorTick] = useState(0);

  const planRef = useRef<DesignPlan | null>(plan);
  const selectedIdRef = useRef<string | null>(selectedId);
  const userRef = useRef(user);
  const savingRef = useRef(false);
  const libraryRef = useRef<LibraryItem[]>([]);
  const draggingItemRef = useRef<LibraryItem | null>(null);
  const canvasRef = useRef<PlanCanvasHandle | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const chatBusyRef = useRef(false);
  const chatMessagesRef = useRef<ChatMessage[]>([]);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  planRef.current = plan;
  selectedIdRef.current = selectedId;
  userRef.current = user;
  chatMessagesRef.current = chatMessages;

  const showToast = useCallback((text: string, type: "success" | "error" | "info" = "info") => {
    const id = Date.now() + Math.random();
    setToast({ id, text, type });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(
      () => setToast(null),
      type === "error" ? 8000 : 4200
    );
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Resolve the event value for the open plan (URL param or remembered from the chat planner).
  useEffect(() => {
    if (!plan?.designId) return;
    const params = new URLSearchParams(window.location.search);
    const fromUrl = Number(params.get("eventValue"));
    const resolved =
      Number.isFinite(fromUrl) && fromUrl > 0 ? fromUrl : getRememberedEventValue(plan.designId);
    setPlanEventValue(resolved);
    setPlanningFee(null);
    try {
      const optIn = window.localStorage.getItem(`eventalogy:plan3dOptIn:${plan.designId}`);
      setThreeDOptIn(optIn === "1");
    } catch {
      setThreeDOptIn(false);
    }
  }, [plan?.designId]);

  useEffect(() => {
    if (!user || !planEventValue || !plan?.designId) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await getIdTokenSafe(user);
        const info = await fetchPlanningFee(token, planEventValue);
        if (cancelled) return;
        setPlanningFee(info);
        if (info.threeDMode === "included") {
          setThreeDOptIn(true);
        } else if (info.threeDMode === "none") {
          setThreeDOptIn(false);
        } else {
          try {
            const stored = window.localStorage.getItem(`eventalogy:plan3dOptIn:${plan.designId}`);
            setThreeDOptIn(stored === "1");
          } catch {
            setThreeDOptIn(false);
          }
        }
      } catch {
        // tier lookup is best-effort; fall back to the local tier table
        if (!cancelled) setPlanningFee(localTierForEventValue(planEventValue));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, planEventValue, plan?.designId]);

  // Plan Advisor review: loaded on demand, refreshed after every saved revision.
  const advisorDesignId = plan?.designId || null;
  const advisorPlanVersion = plan?.version;
  const advisorPlanRevision = plan?.revision;

  useEffect(() => {
    if (!advisorOpen || !advisorDesignId || !user) return;
    let cancelled = false;
    setAdvisorLoading(true);
    setAdvisorError(null);
    (async () => {
      try {
        const token = await getIdTokenSafe(user);
        const result = await fetchPlanAdvisor(
          token,
          advisorDesignId,
          planEventValue ?? undefined
        );
        if (cancelled) return;
        setAdvisor(result);
      } catch (error) {
        if (cancelled) return;
        if (isPlanAdvisorUnavailable(error)) {
          setAdvisor(null);
          setAdvisorUnavailable(true);
          setAdvisorOpen(false);
        } else {
          setAdvisorError(errorMessage(error));
        }
      } finally {
        if (!cancelled) setAdvisorLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    advisorOpen,
    advisorDesignId,
    advisorPlanVersion,
    advisorPlanRevision,
    planEventValue,
    advisorTick,
    user,
  ]);

  const toggleThreeDOptIn = useCallback(
    (checked: boolean) => {
      setThreeDOptIn(checked);
      if (!plan?.designId) return;
      try {
        window.localStorage.setItem(`eventalogy:plan3dOptIn:${plan.designId}`, checked ? "1" : "0");
      } catch {
        // ignore storage errors
      }
    },
    [plan?.designId]
  );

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

  // Backend 3D catalog components (public endpoint, cached). Failures keep the
  // existing built-in library silently.
  useEffect(() => {
    let cancelled = false;
    fetchComponentCatalog()
      .then((result) => {
        if (cancelled) return;
        setPublicCatalog(publicCatalogToLibraryItems(result.components));
      })
      .catch(() => {
        // Offline or unavailable: keep the built-in library.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const visibleLibrary = useMemo(() => {
    const byCategory =
      libraryCategory === "all" ? library : library.filter((item) => item.category === libraryCategory);
    return searchLibrary(byCategory, librarySearch);
  }, [library, libraryCategory, librarySearch]);

  const selectedObject = useMemo(
    () => plan?.objects.find((object) => object.id === selectedId) || null,
    [plan, selectedId]
  );

  /* ------------------------------------------------------------------ */
  /* Load plans + library                                               */
  /* ------------------------------------------------------------------ */

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const token = await getIdTokenSafe(user);
        const [designsResult, equipmentResult, componentsResult] = await Promise.allSettled([
          listDesigns(token),
          getEquipment(token),
          listCustomComponents(token),
        ]);
        if (cancelled) return;
        if (designsResult.status === "rejected") {
          setLoadError(errorMessage(designsResult.reason));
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
          if (fromList) initial = fromList;
          else {
            try {
              initial = await getDesign(token, wantedId);
            } catch {
              warning = "That plan link could not be opened, so we loaded your latest plan instead.";
            }
          }
        }
        if (!initial) initial = list[0] || null;
        if (cancelled) return;
        if (initial && initial.designId && !list.some((d) => d.designId === initial!.designId)) {
          setDesigns([initial, ...list]);
        }
        selectedIdRef.current = null;
        setSelectedId(null);
        planRef.current = initial;
        setPlan(initial);
        if (warning) showToast(warning, "error");
        if (initial?.designId) {
          window.history.replaceState(
            null,
            "",
            studioHref(`/workspace?designId=${encodeURIComponent(initial.designId)}`)
          );
        }
      } catch (error) {
        if (!cancelled) setLoadError(errorMessage(error));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, reloadTick, showToast]);

  const selectDesign = useCallback(
    async (designId: string) => {
      const currentUser = userRef.current;
      if (!currentUser || savingRef.current || designId === planRef.current?.designId) return;
      try {
        const token = await getIdTokenSafe(currentUser);
        const next = await getDesign(token, designId);
        selectedIdRef.current = null;
        setSelectedId(null);
        planRef.current = next;
        setPlan(next);
        setChatBusy(false);
        chatBusyRef.current = false;
        window.history.replaceState(
          null,
          "",
          studioHref(`/workspace?designId=${encodeURIComponent(designId)}`)
        );
        showToast(`Opened "${next.eventTitle || "plan"}"`, "info");
      } catch (error) {
        showToast(errorMessage(error), "error");
      }
    },
    [showToast]
  );

  /* ------------------------------------------------------------------ */
  /* Save revisions                                                     */
  /* ------------------------------------------------------------------ */

  const applyRevision = useCallback(
    async (
      operations: RevisionOp[],
      label: string,
      options: { selectNew?: boolean; clearSelection?: boolean } = {}
    ): Promise<{ ok: boolean; error?: string; design?: DesignPlan }> => {
      const previous = planRef.current;
      const currentUser = userRef.current;
      if (!previous?.designId || !currentUser) {
        return { ok: false, error: "Open or create an event plan first." };
      }
      if (savingRef.current) {
        showToast("The previous change is still saving. Try again in a moment.", "info");
        return { ok: false, error: "A change is still saving." };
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
        } else if (options.selectNew) {
          const oldIds = new Set(previous.objects.map((o) => o.id));
          const added = updated.objects.find((o) => !oldIds.has(o.id));
          if (added) {
            selectedIdRef.current = added.id;
            setSelectedId(added.id);
          }
        }
        planRef.current = updated;
        setPlan(updated);
        const errors = updated.validation?.errorCount ?? 0;
        showToast(
          errors > 0
            ? `Saved · v${updated.version} rev ${updated.revision} · ${errors} layout check${
                errors === 1 ? "" : "s"
              } need attention`
            : `Saved · v${updated.version} rev ${updated.revision}`,
          errors > 0 ? "info" : "success"
        );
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
            // fall through
          }
        }
        showToast(message, "error");
        return { ok: false, error: message };
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
    },
    [showToast]
  );

  const patchSelected = useCallback(
    async (
      patch: Partial<Pick<DesignObject, "x" | "y" | "width" | "depth" | "heightM" | "rotation" | "label">>
    ) => {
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
      if (normalized.heightM !== undefined) {
        normalized.heightM = Math.max(0.05, Math.round(normalized.heightM * 100) / 100);
      }
      if (normalized.x !== undefined) normalized.x = snapToGrid(normalized.x);
      if (normalized.y !== undefined) normalized.y = snapToGrid(normalized.y);
      if (normalized.label !== undefined) {
        const label = normalized.label.trim();
        if (!label) {
          showToast("Label cannot be empty.", "error");
          return;
        }
        normalized.label = label.slice(0, 80);
      }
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
      const rotation = ((((obj.rotation || 0) + delta) % 360) + 360) % 360;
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
    await applyRevision(
      [
        {
          op: "add",
          object: {
            type: obj.type,
            label: `${obj.label} copy`,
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

  const handleMoveObject = useCallback(
    (objectId: string, x: number, y: number) => {
      const current = planRef.current;
      const obj = current?.objects.find((o) => o.id === objectId);
      if (!current || !obj) return;
      if (Math.abs(obj.x - x) < 0.001 && Math.abs(obj.y - y) < 0.001) return;
      void applyRevision([{ op: "move", objectId, x, y }], `Move ${obj.label}`);
    },
    [applyRevision]
  );

  /* ------------------------------------------------------------------ */
  /* Library drag/drop + click-to-add                                   */
  /* ------------------------------------------------------------------ */

  const addLibraryItem = useCallback(
    async (item: LibraryItem, at?: { x: number; y: number }) => {
      const current = planRef.current;
      if (!current) {
        showToast("Create an event plan first.", "error");
        return;
      }
      if (savingRef.current) {
        showToast("The previous change is still saving. Try again in a moment.", "info");
        return;
      }
      const template = libraryTemplate(item);
      let x = at?.x;
      let y = at?.y;
      if (x === undefined || y === undefined) {
        const spots = findFreeSpots(current, template, 1, { zone: "any" });
        if (spots.length === 0) {
          showToast(
            `No safe floor space for "${item.name}" (${item.width}m × ${item.depth}m). Clear some space or choose a smaller piece.`,
            "error"
          );
          return;
        }
        x = spots[0].x;
        y = spots[0].y;
      } else {
        const check = validatePlacement(current, { ...template, x, y });
        if (!check.ok) {
          showToast(check.message, "error");
          return;
        }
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
    draggingItemRef.current = item;
    setDragItemId(item.id);
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData("application/x-eventalogy-library", item.id);
    event.dataTransfer.setData("text/plain", item.name);
  }, []);

  const handleLibraryDragEnd = useCallback(() => {
    draggingItemRef.current = null;
    setDragItemId(null);
    setDropGhost(null);
  }, []);

  const handleCanvasDragOver = useCallback((event: React.DragEvent) => {
    const item = draggingItemRef.current;
    const currentPlan = planRef.current;
    if (!item || !currentPlan) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    const point = canvasRef.current?.clientToWorld(event.clientX, event.clientY);
    if (!point) {
      setDropGhost(null);
      return;
    }
    const result = nearestValidPlacement(currentPlan, libraryTemplate(item), point.x, point.y);
    setDropGhost({
      label: item.name,
      x: result.x,
      y: result.y,
      width: item.width,
      depth: item.depth,
      valid: result.ok,
      message: result.message,
    });
  }, []);

  const handleCanvasDrop = useCallback(
    (event: React.DragEvent) => {
      const item = draggingItemRef.current;
      if (!item) return;
      event.preventDefault();
      const currentPlan = planRef.current;
      draggingItemRef.current = null;
      setDragItemId(null);
      setDropGhost(null);
      if (!currentPlan) return;
      const point = canvasRef.current?.clientToWorld(event.clientX, event.clientY);
      if (!point) {
        showToast("Drop inside the venue floor to place the item.", "error");
        return;
      }
      const result = nearestValidPlacement(currentPlan, libraryTemplate(item), point.x, point.y);
      if (!result.ok) {
        showToast(result.message || "That spot is blocked. Pick a clear area.", "error");
        return;
      }
      void addLibraryItem(item, { x: result.x, y: result.y });
    },
    [addLibraryItem, showToast]
  );

  /* ------------------------------------------------------------------ */
  /* AI Assistant chat                                                  */
  /* ------------------------------------------------------------------ */

  const appendChat = useCallback((role: "user" | "assistant", text: string) => {
    const message = makeMessage(role, text);
    setChatMessages((prev) => {
      const next = [...prev, message];
      chatMessagesRef.current = next;
      return next;
    });
  }, []);

  useEffect(() => {
    if (plan?.designId) {
      const greeting = makeMessage("assistant", greetingForPlan(plan));
      setChatMessages([greeting]);
      chatMessagesRef.current = [greeting];
      setChatInput("");
      setChatBusy(false);
      chatBusyRef.current = false;
    } else if (!plan) {
      setChatMessages([]);
      chatMessagesRef.current = [];
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan?.designId]);

  useEffect(() => {
    if (rightTab === "chat") {
      chatEndRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
    }
  }, [chatMessages, chatBusy, rightTab]);

  const handleSendChat = useCallback(
    async (override?: string) => {
      const text = (override ?? chatInput).trim();
      if (!text) return;
      const current = planRef.current;
      const currentUser = userRef.current;
      if (!current?.designId || !currentUser) {
        appendChat("assistant", "Create or open an event plan first, then I can help edit it.");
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
      const history = chatMessagesRef.current.slice(-8).map((m) => ({ role: m.role, content: m.text }));
      appendChat("user", text);
      try {
        const token = await getIdTokenSafe(currentUser);
        const ai = await assistantDesignEdit(
          token,
          current.designId,
          text,
          history,
          selectedIdRef.current || undefined
        );
        if (ai.mode === "llm") {
          if (ai.design) {
            const next = {
              ...ai.design,
              designId: ai.design.designId || current.designId,
            };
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
          appendChat(
            "assistant",
            ai.reply ||
              "The AI assistant is not available right now. You can still add pieces from the library and edit them in Properties."
          );
        }
      } catch (error) {
        if (error instanceof StudioApiError && error.status === 409) {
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
        } else if (error instanceof StudioApiError && (error.status === 404 || error.status === 405)) {
          appendChat(
            "assistant",
            "The AI assistant is not available on the backend right now. Try the component library and Properties tab to edit your plan."
          );
        } else if (error instanceof StudioApiError && error.status === 401) {
          appendChat("assistant", "Your session expired. Refresh the page and sign in again.");
        } else if (error instanceof StudioApiError && error.status === 429) {
          appendChat("assistant", "The AI assistant is handling a lot of requests right now. Wait a few seconds and try again.");
        } else {
          appendChat("assistant", `The AI assistant couldn't complete that (${errorMessage(error)}).`);
        }
      } finally {
        chatBusyRef.current = false;
        setChatBusy(false);
      }
    },
    [appendChat, chatInput, showToast]
  );

  const chatSuggestions = useMemo(
    () =>
      plan?.eventType === "corporate_conference"
        ? ["add a podium near the stage", "make the stage feel more premium", "review my plan"]
        : plan?.eventType === "birthday"
          ? ["add a balloon arch near the stage", "add a cake table near the stage", "review my plan"]
          : ["add 2 round tables near the stage", "make the stage feel more premium", "review my plan"],
    [plan?.eventType]
  );

  /* ------------------------------------------------------------------ */
  /* Exports (owner, 2D workspace only)                                 */
  /* ------------------------------------------------------------------ */

  const runExport = useCallback(
    async (key: string, task: () => Promise<string>) => {
      if (exportBusy) return;
      setExportBusy(key);
      setExportOpen(false);
      try {
        const message = await task();
        showToast(message || "Export downloaded", "success");
      } catch (error) {
        showToast(errorMessage(error), "error");
      } finally {
        setExportBusy(null);
      }
    },
    [exportBusy, showToast]
  );

  const handleLocalSvgExport = useCallback(() => {
    void runExport("svg", async () => {
      const current = planRef.current;
      if (!current) throw new Error("Open a plan first.");
      const filename = downloadFloorPlanSvg(current);
      return `Downloaded ${filename}`;
    });
  }, [runExport]);

  const handleBackendExport = useCallback(
    (format: BackendExportFormat) => {
      void runExport(format, async () => {
        const current = planRef.current;
        const currentUser = userRef.current;
        if (!current?.designId || !currentUser) throw new Error("Open a saved plan first.");
        const token = await getIdTokenSafe(currentUser);
        const { blob, filename } = await fetchBackendExport(token, current, format);
        triggerBlobDownload(blob, filename);
        return `Downloaded ${filename}`;
      });
    },
    [runExport]
  );

  const selectObject = useCallback((id: string | null) => {
    selectedIdRef.current = id;
    setSelectedId(id);
  }, []);

  /* ------------------------------------------------------------------ */
  /* Render                                                             */
  /* ------------------------------------------------------------------ */

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0c0a08] text-[#e9dcc4]">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[#4c3e27] bg-[#1a150f]">
          <Gem className="h-6 w-6 animate-pulse text-[#d6b25e]" />
        </div>
        <Loader2 className="h-4 w-4 animate-spin text-[#d6b25e]" />
        <p className="text-sm font-semibold text-[#d6c7ad]">Loading your 2D planner…</p>
      </div>
    );
  }

  if (loadError && !plan) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0c0a08] px-4 text-[#f4eee2]">
        <div className="w-full max-w-md rounded-3xl border border-[#5c2a30] bg-[#1b1113] p-7 text-center">
          <AlertTriangle className="mx-auto mb-3 h-7 w-7 text-[#ffb48a]" />
          <h1 className="text-lg font-bold text-[#f9ecdf]">Could not load your plans</h1>
          <p className="mt-2 text-sm text-[#c9b9ad]">{loadError}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => setReloadTick((n) => n + 1)}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-4 py-2.5 text-sm font-bold text-[#1b1308]"
            >
              <RefreshCw className="h-4 w-4" /> Try again
            </button>
            <a
              href={joinStudioPath("/", base)}
              className="rounded-xl border border-[#4a3c2b] px-4 py-2.5 text-sm font-semibold text-[#e2d4bd]"
            >
              Studio home
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (!plan) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0c0a08] px-4 text-[#f4eee2]">
        <div className="w-full max-w-md rounded-3xl border border-[#3b3123] bg-[#14100c] p-8 text-center">
          <Gem className="mx-auto mb-3 h-7 w-7 text-[#d6b25e]" />
          <h1 className="font-display text-2xl font-extrabold text-[#fbf5e8]">No plan open</h1>
          <p className="mt-2 text-sm text-[#a99c88]">
            Start with a new plan, then arrange it here on the editable 2D canvas.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <a
              href={joinStudioPath("/plan", base)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-5 py-2.5 text-sm font-bold text-[#1b1308]"
            >
              <Plus className="h-4 w-4" /> Plan with us
            </a>
            <a
              href={joinStudioPath("/", base)}
              className="rounded-xl border border-[#4a3c2b] px-4 py-2.5 text-sm font-semibold text-[#e2d4bd]"
            >
              Studio home
            </a>
          </div>
        </div>
      </div>
    );
  }

  const stats = planStats(plan);
  const validationIssues = plan.validation?.issues || [];
  const output3dHref = joinStudioPath(
    `/3d?designId=${encodeURIComponent(plan.designId || "")}${
      planEventValue ? `&eventValue=${Math.round(planEventValue)}` : ""
    }`,
    base
  );
  const hasKnownEventValue = planEventValue !== null;
  const threeDMode: ThreeDMode =
    planningFee?.threeDMode ?? (hasKnownEventValue ? "none" : "optional");
  const threeDReady = !hasKnownEventValue || planningFee !== null;
  const show3DLink =
    threeDReady &&
    (threeDMode === "included" ||
      (threeDMode === "optional" && (!hasKnownEventValue || threeDOptIn)));
  const show3DOptionalToggle = threeDReady && threeDMode === "optional" && hasKnownEventValue;

  return (
    <div className="flex min-h-screen flex-col bg-[#0c0a08] font-outfit text-[#f4eee2] lg:h-screen lg:overflow-hidden">
      {/* Top bar */}
      <header className="relative z-40 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#2a231a] bg-[#100d0a] px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <a
            href={joinStudioPath("/", base)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#3a3024] text-[#d6b25e] transition hover:border-[#c9a24f]"
            title="Studio home"
            aria-label="Back to Studio home"
          >
            <ArrowLeft className="h-4 w-4" />
          </a>
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#2a2013] to-[#1a140d] ring-1 ring-[#4b3c23]">
            <Gem className="h-4 w-4 text-[#e4bf72]" />
          </span>
          <div className="leading-tight">
            <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#b7a583]">EVENTALOGY</p>
            <p className="text-[12px] font-bold text-[#f8f1e4] sm:text-[13px]">2D Planner</p>
          </div>
          {designs.length > 1 && (
            <select
              value={plan.designId || ""}
              onChange={(event) => void selectDesign(event.target.value)}
              disabled={saving}
              aria-label="Switch plan"
              className="ml-1 hidden max-w-[190px] rounded-lg border border-[#332b20] bg-[#15110d] px-2 py-1.5 text-[11px] text-[#cfc0a7] outline-none focus:border-[#c9a24f] md:block"
            >
              {designs.map((design) => (
                <option key={design.designId} value={design.designId}>
                  {design.eventTitle || "Untitled plan"}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="hidden max-w-[200px] truncate rounded-full border border-[#3a3024] bg-[#17120e] px-2.5 py-1 text-[11px] font-semibold text-[#b8a98f] lg:inline-block" title={plan.eventTitle || "Event plan"}>
            {plan.eventTitle || "Event plan"}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
              saving
                ? "border-[#5d4a27] bg-[#221a10] text-[#e6c27a]"
                : "border-[#2b4a36] bg-[#12241a] text-[#8fe3b3]"
            }`}
          >
            {saving ? (
              <>
                <Loader2 className="h-3 w-3 animate-spin" /> Saving…
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3 w-3" /> Saved · v{plan.version} r{plan.revision}
              </>
            )}
          </span>

          {!advisorUnavailable && (
            <button
              type="button"
              onClick={() => setAdvisorOpen((open) => !open)}
              aria-expanded={advisorOpen}
              aria-controls="workspace-plan-advisor"
              title="Review room size, budget, layout and pieces for this plan"
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                advisorOpen
                  ? "border-[#d6b25e] bg-[#2a2012] text-[#f2d593]"
                  : "border-[#4a3c24] bg-[#1c160e] text-[#f1d189] hover:border-[#d6b25e]"
              }`}
            >
              {advisorLoading && advisorOpen ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              Plan review
              <ChevronDown
                className={`h-3 w-3 transition-transform ${advisorOpen ? "rotate-180" : ""}`}
              />
            </button>
          )}

          {/* Owner-only exports */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setExportOpen((v) => !v)}
              disabled={!!exportBusy}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#3a3024] bg-[#17120e] px-3 py-2 text-xs font-semibold text-[#d8cab4] transition hover:border-[#c9a24f] hover:text-white disabled:opacity-50"
            >
              {exportBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5 text-[#d6b25e]" />}
              Export
              <ChevronDown className="h-3 w-3" />
            </button>
            {exportOpen && (
              <>
                <button
                  type="button"
                  aria-label="Close export menu"
                  className="fixed inset-0 z-10 cursor-default"
                  onClick={() => setExportOpen(false)}
                />
                <div className="absolute right-0 top-full z-20 mt-1 w-64 rounded-2xl border border-[#3a3024] bg-[#15110d] p-2 shadow-2xl">
                  <p className="px-2.5 pb-1.5 pt-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#a4926f]">
                    Owner exports
                  </p>
                  <button
                    type="button"
                    onClick={handleLocalSvgExport}
                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs text-[#e2d4bd] transition hover:bg-[#221b14]"
                  >
                    <Download className="h-3.5 w-3.5 text-[#d6b25e]" />
                    <span>
                      <span className="block font-semibold">Floor plan SVG</span>
                      <span className="block text-[10px] text-[#8f8069]">Top plan drawing (local)</span>
                    </span>
                  </button>
                  {BACKEND_EXPORTS.map((item) => (
                    <button
                      key={item.format}
                      type="button"
                      onClick={() => handleBackendExport(item.format)}
                      className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs text-[#e2d4bd] transition hover:bg-[#221b14]"
                    >
                      <Download className="h-3.5 w-3.5 shrink-0 text-[#d6b25e]" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 font-semibold">
                          {item.label}
                          {item.threeD && (
                            <span className="rounded-full border border-[#5d4a27] bg-[#221a10] px-1.5 py-0.5 text-[9px] font-bold text-[#e6c27a]">
                              3D
                            </span>
                          )}
                        </span>
                        <span className="block text-[10px] text-[#8f8069]">{item.note}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShareOpen(true)}
            disabled={!plan.designId}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#4a3c24] bg-[#1c160e] px-3 py-2 text-xs font-bold text-[#f1d189] transition hover:border-[#d6b25e] disabled:opacity-50"
          >
            <Share2 className="h-3.5 w-3.5" /> Share
          </button>

          <a
            href={joinStudioPath(
              `/party${plan.designId ? `?designId=${encodeURIComponent(plan.designId)}` : ""}`,
              base
            )}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#3a3024] bg-[#17120e] px-3 py-2 text-xs font-semibold text-[#d8cab4] transition hover:border-[#c9a24f] hover:text-white"
            title="Co-plan with family or friends in a Party room"
          >
            <Users className="h-3.5 w-3.5 text-[#d6b25e]" /> Party
          </a>

          {show3DOptionalToggle && (
            <label
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#3a3024] bg-[#17120e] px-2.5 py-2 text-[11px] font-semibold text-[#d8cab4]"
              title={`Optional 3D view for this plan${
                planningFee ? ` · planning fee ${formatInr(planningFee.planningFee)} (${planningFee.tierLabel})` : ""
              }`}
            >
              <input
                type="checkbox"
                checked={threeDOptIn}
                onChange={(event) => toggleThreeDOptIn(event.target.checked)}
                className="h-3 w-3 accent-[#d6b25e]"
              />
              3D
            </label>
          )}

          {show3DLink ? (
            <a
              href={output3dHref}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#3a3024] bg-[#17120e] px-3 py-2 text-xs font-semibold text-[#d8cab4] transition hover:border-[#c9a24f] hover:text-white"
            >
              <Box className="h-3.5 w-3.5 text-[#d6b25e]" /> Open 3D Studio
              {threeDMode === "included" && (
                <span className="rounded-full border border-[#2b4a36] bg-[#12241a] px-1.5 text-[9px] font-bold text-[#8fe3b3]">
                  INCLUDED
                </span>
              )}
              {threeDMode === "optional" && hasKnownEventValue && (
                <span className="rounded-full border border-[#4b3c23] bg-[#1c160e] px-1.5 text-[9px] font-bold text-[#f2d593]">
                  OPTIONAL
                </span>
              )}
            </a>
          ) : hasKnownEventValue && threeDReady && threeDMode === "none" ? (
            <span
              className="hidden rounded-xl border border-[#332b20] bg-[#14100c] px-2.5 py-2 text-[10.5px] font-semibold text-[#8f8069] sm:inline-block"
              title="3D view is not included for event values under ₹2L. 2D planning and exports are included."
            >
              2D plan only
            </span>
          ) : null}

          <button
            type="button"
            onClick={() => void signOut()}
            title={user?.email ? `Sign out (${user.email})` : "Sign out"}
            aria-label="Sign out"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#3a3024] text-[#a7977f] transition hover:border-[#c9a24f] hover:text-white"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {advisorOpen && plan.designId && (
        <section
          id="workspace-plan-advisor"
          className="max-h-[44vh] shrink-0 overflow-y-auto border-b border-[#2a231a] bg-[#0f0c09] px-3 py-3 sm:px-4"
        >
          <div className="mx-auto w-full max-w-5xl">
            <PlanAdvisorPanel
              advisor={advisor && advisor.designId === plan.designId ? advisor : null}
              loading={advisorLoading}
              error={advisorError}
              unavailable={advisorUnavailable}
              onRefresh={() => setAdvisorTick((tick) => tick + 1)}
              renderApplyControl={(resolved) => {
                if (resolved.kind !== "resize_room") return null;
                const w = Math.round(resolved.widthM * 10) / 10;
                const l = Math.round(resolved.lengthM * 10) / 10;
                const label = `Regenerate in planner with recommended size ${w}×${l} m`;
                return (
                  <a
                    href={joinStudioPath("/plan", base)}
                    className="inline-flex max-w-full items-start gap-1.5 rounded-lg border border-[#4b3c23] bg-[#221a10] px-2.5 py-1.5 text-left text-[10px] font-bold leading-snug text-[#f2d593] transition hover:border-[#d6b25e] hover:bg-[#2a2012]"
                    title="Room size is set when generating plans in the planner"
                  >
                    <ExternalLink className="mt-0.5 h-3 w-3 shrink-0" />
                    <span>{label}</span>
                  </a>
                );
              }}
            />
          </div>
        </section>
      )}

      <div className="flex min-h-0 flex-1 flex-col overflow-auto lg:flex-row lg:overflow-hidden">
        {/* Left sidebar: component library */}
        <aside className="flex max-h-[300px] w-full shrink-0 flex-col border-b border-[#2a231a] bg-[#120f0c] lg:max-h-none lg:h-full lg:w-[286px] lg:border-b-0 lg:border-r">
          <div className="shrink-0 border-b border-[#2a231a] p-3">
            <div className="flex items-center gap-2">
              <Library className="h-4 w-4 text-[#d6b25e]" />
              <p className="text-xs font-bold text-[#f1e4cc]">Component library</p>
              <span className="ml-auto text-[10px] text-[#8f8069]">{visibleLibrary.length} items</span>
            </div>
            <div className="relative mt-2.5">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8b7d67]" />
              <input
                type="text"
                value={librarySearch}
                onChange={(event) => setLibrarySearch(event.target.value)}
                placeholder="Search pieces…"
                aria-label="Search component library"
                className="w-full rounded-xl border border-[#332b20] bg-[#0f0c09] py-2 pl-8 pr-2.5 text-xs text-[#f4eee2] outline-none placeholder:text-[#6d6150] focus:border-[#c9a24f]"
              />
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              {LIBRARY_CATEGORIES.map((category) => {
                const active = libraryCategory === category.id;
                return (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => setLibraryCategory(category.id)}
                    className={`rounded-full px-2.5 py-1 text-[10px] font-semibold transition ${
                      active
                        ? "bg-[#d6b25e] text-[#1a1308]"
                        : "border border-[#332b20] bg-[#17120e] text-[#b8aa93] hover:border-[#c9a24f]"
                    }`}
                  >
                    {category.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {visibleLibrary.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-[#8f8069]">
                No library pieces match your search.
              </p>
            ) : (
              <div className="space-y-1.5">
                {visibleLibrary.map((item) => (
                  <div
                    key={item.id}
                    draggable={!saving}
                    onDragStart={(event) => handleLibraryDragStart(event, item)}
                    onDragEnd={handleLibraryDragEnd}
                    className={`group flex cursor-grab items-center gap-2 rounded-xl border px-2.5 py-2 transition active:cursor-grabbing ${
                      dragItemId === item.id
                        ? "border-[#d6b25e] bg-[#241c12]"
                        : "border-[#2c251c] bg-[#15110d] hover:border-[#6b5736] hover:bg-[#1a1510]"
                    }`}
                    title={`${item.name} · ${item.width}m × ${item.depth}m · drag to canvas`}
                  >
                    <GripVertical className="h-3.5 w-3.5 shrink-0 text-[#6f6352]" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11.5px] font-semibold text-[#eadcc4]">{item.name}</p>
                      <p className="text-[9.5px] text-[#8f8069]">
                        {item.category} · {item.width}m × {item.depth}m × {item.height}m
                        {item.metadata?.catalogComponentId ? " · 3D catalog" : ""}
                        {item.metadata?.planningOnly ? " · planning only" : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void addLibraryItem(item)}
                      disabled={saving}
                      title={`Add ${item.name} to a free spot`}
                      aria-label={`Add ${item.name}`}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#3a3024] bg-[#1a1510] text-[#d6b25e] transition hover:border-[#c9a24f] hover:bg-[#241c12] disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="hidden shrink-0 border-t border-[#2a231a] px-3 py-2 text-[10px] leading-snug text-[#7d705e] lg:block">
            Drag a piece onto the plan, or press + to place it in the best free spot.
          </div>
        </aside>

        {/* Centre: 2D canvas */}
        <main
          className="relative flex min-h-[420px] min-w-0 flex-1 flex-col bg-[#0b0907] lg:min-h-0"
          onDragOver={handleCanvasDragOver}
          onDrop={handleCanvasDrop}
        >
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#221c14] px-3 py-2 text-[11px] text-[#a99b85]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#e8dcc8]">
                <Layers className="h-3.5 w-3.5 text-[#d6b25e]" /> Floor plan
              </span>
              <span>
                {plan.room.widthM}m × {plan.room.lengthM}m · {plan.room.openSky ? "open sky" : `ceiling ${plan.room.ceilingHeightM ?? "—"}m`}
              </span>
              <span className="text-[#8f8069]">
                {plan.guestCount} guests · {stats.seats} seats · {stats.objects} pieces
              </span>
            </div>
            {validationIssues.length > 0 ? (
              <span className="text-[#ffb48a]">
                {validationIssues.length} layout check{validationIssues.length === 1 ? "" : "s"}
              </span>
            ) : (
              <span className="text-[#8fe3b3]">Layout clear</span>
            )}
          </div>

          <div className="relative min-h-0 flex-1 p-2.5 sm:p-3.5">
            <div className="h-full min-h-[360px] w-full overflow-hidden rounded-2xl border border-[#2f281f] bg-[#0d0b09]">
              <PlanCanvas
                ref={canvasRef}
                plan={plan}
                selectedId={selectedId}
                interactive
                onSelectObject={selectObject}
                onMovePreview={setMovePreview}
                onCommitMove={handleMoveObject}
                dropGhost={dropGhost}
              />
            </div>

            {(dropGhost || movePreview || dragItemId) && (
              <div className="pointer-events-none absolute left-1/2 top-4 z-20 -translate-x-1/2 rounded-full border px-4 py-2 text-xs font-semibold shadow-xl backdrop-blur">
                {dragItemId && !dropGhost ? (
                  <span className="border-[#5d4a27] bg-[#17120e]/95 text-[#f0d698]">
                    Drop on the floor to place {draggingItemRef.current?.name || "piece"}
                  </span>
                ) : movePreview ? (
                  <span
                    className={
                      movePreview.valid
                        ? "text-[#bbf7d0]"
                        : "text-[#fecaca]"
                    }
                  >
                    {movePreview.valid
                      ? `Move to ${movePreview.x.toFixed(2)}m, ${movePreview.y.toFixed(2)}m`
                      : movePreview.message}
                  </span>
                ) : dropGhost ? (
                  <span className={dropGhost.valid ? "text-[#bbf7d0]" : "text-[#fecaca]"}>
                    {dropGhost.valid
                      ? `${dropGhost.label} → ${dropGhost.x.toFixed(2)}m, ${dropGhost.y.toFixed(2)}m`
                      : dropGhost.message || "Blocked spot"}
                  </span>
                ) : null}
              </div>
            )}

            {saving && (
              <div className="pointer-events-none absolute bottom-5 left-1/2 z-20 -translate-x-1/2 rounded-full border border-[#5d4a27] bg-[#17120e]/95 px-4 py-1.5 text-[11px] font-semibold text-[#f0d698]">
                Saving change…
              </div>
            )}
          </div>
        </main>

        {/* Right sidebar: Assistant + Properties */}
        <aside className="flex w-full shrink-0 flex-col border-t border-[#2a231a] bg-[#120f0c] lg:h-full lg:w-[352px] lg:border-l lg:border-t-0">
          <div className="flex shrink-0 items-center gap-1 border-b border-[#2a231a] p-2">
            <button
              type="button"
              onClick={() => setRightTab("chat")}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                rightTab === "chat"
                  ? "bg-gradient-to-r from-[#e0bb6c] to-[#c99a41] text-[#1b1308]"
                  : "border border-[#3a3024] text-[#cfc0a7] hover:border-[#c9a24f] hover:text-white"
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" /> Assistant
            </button>
            <button
              type="button"
              onClick={() => setRightTab("properties")}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                rightTab === "properties"
                  ? "bg-gradient-to-r from-[#e0bb6c] to-[#c99a41] text-[#1b1308]"
                  : "border border-[#3a3024] text-[#cfc0a7] hover:border-[#c9a24f] hover:text-white"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" /> Properties
              {selectedObject && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />}
            </button>
          </div>

          {rightTab === "chat" ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
                {chatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[92%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-[11.5px] leading-relaxed ${
                        msg.role === "user"
                          ? "bg-[#2a2012] text-[#f2e4c8]"
                          : "border border-[#2a241c] bg-[#17130f] text-[#d8cab4]"
                      }`}
                    >
                      {msg.text}
                      <span className="mt-1 block text-right text-[9px] text-[#7f7260]">{msg.time}</span>
                    </div>
                  </div>
                ))}
                {chatBusy && (
                  <div className="flex items-center gap-2 rounded-2xl border border-[#2a241c] bg-[#17130f] px-3 py-2 text-[11px] text-[#a99b85]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#d6b25e]" /> Assistant is editing…
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>
              <div className="shrink-0 border-t border-[#2a231a] p-3">
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {chatSuggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      disabled={chatBusy || saving || !plan}
                      onClick={() => void handleSendChat(suggestion)}
                      className="rounded-full border border-[#332b20] bg-[#17120e] px-2.5 py-1 text-[10px] font-medium text-[#c5b69f] transition hover:border-[#c9a24f] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
                <div className="flex items-end gap-1.5">
                  <textarea
                    value={chatInput}
                    onChange={(event) => setChatInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        void handleSendChat();
                      }
                    }}
                    rows={2}
                    maxLength={800}
                    disabled={chatBusy || saving}
                    placeholder="Ask the assistant to edit your plan…"
                    aria-label="Message the design assistant"
                    className="max-h-28 min-h-[42px] flex-1 resize-none rounded-xl border border-[#332b20] bg-[#0f0c09] px-3 py-2 text-xs leading-relaxed text-[#f4eee2] outline-none placeholder:text-[#6c6050] focus:border-[#c9a24f] disabled:opacity-50"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSendChat()}
                    disabled={chatBusy || saving || !chatInput.trim()}
                    aria-label="Send message"
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#e0bb6c] to-[#c99a41] text-[#1b1308] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {chatBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  </button>
                </div>
                <p className="mt-1.5 text-[9.5px] text-[#7d705e]">
                  AI changes use the same safe validation and revision history as manual edits.
                </p>
              </div>
            </div>
          ) : (
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
              {selectedObject ? (
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#a4926f]">
                        Selected piece
                      </p>
                      <p className="mt-0.5 truncate text-sm font-bold text-[#f7f0e2]">
                        {selectedObject.label}
                      </p>
                    </div>
                    {selectedObject.locked && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#5d4a27] bg-[#221a10] px-2 py-0.5 text-[10px] font-semibold text-[#e6c27a]">
                        <Lock className="h-3 w-3" /> Locked
                      </span>
                    )}
                  </div>

                  <label className="block">
                    <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[#9c8e79]">
                      Label
                    </span>
                    <input
                      type="text"
                      key={`${selectedObject.id}-${selectedObject.label}`}
                      defaultValue={selectedObject.label}
                      disabled={!!selectedObject.locked || saving}
                      maxLength={80}
                      onBlur={(event) => {
                        const next = event.target.value.trim();
                        if (next && next !== selectedObject.label) void patchSelected({ label: next });
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          (event.currentTarget as HTMLInputElement).blur();
                        }
                      }}
                      className="w-full rounded-lg border border-[#3a3024] bg-[#0f0c09] px-2.5 py-2 text-xs text-[#f4eee2] outline-none focus:border-[#c9a24f] disabled:opacity-45"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-2.5">
                    <NumberField
                      label="X (m)"
                      value={selectedObject.x}
                      disabled={!!selectedObject.locked || saving}
                      onCommit={(value) => void patchSelected({ x: value })}
                    />
                    <NumberField
                      label="Y (m)"
                      value={selectedObject.y}
                      disabled={!!selectedObject.locked || saving}
                      onCommit={(value) => void patchSelected({ y: value })}
                    />
                    <NumberField
                      label="Width (m)"
                      value={selectedObject.width}
                      step={0.05}
                      disabled={!!selectedObject.locked || saving}
                      onCommit={(value) => void patchSelected({ width: value })}
                    />
                    <NumberField
                      label="Depth (m)"
                      value={selectedObject.depth}
                      step={0.05}
                      disabled={!!selectedObject.locked || saving}
                      onCommit={(value) => void patchSelected({ depth: value })}
                    />
                    <NumberField
                      label="Height (m)"
                      value={selectedObject.heightM ?? 0}
                      step={0.1}
                      disabled={!!selectedObject.locked || saving}
                      onCommit={(value) => void patchSelected({ heightM: value })}
                    />
                    <NumberField
                      label="Rotation (°)"
                      value={selectedObject.rotation || 0}
                      step={5}
                      disabled={!!selectedObject.locked || saving}
                      onCommit={(value) => void patchSelected({ rotation: value })}
                    />
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={!!selectedObject.locked || saving}
                      onClick={() => rotateSelected(-45)}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#3a3024] bg-[#1e1812] px-2.5 py-2 text-[11px] font-semibold text-[#d9ccb7] transition hover:border-[#c9a24f] disabled:opacity-40"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> -45°
                    </button>
                    <button
                      type="button"
                      disabled={!!selectedObject.locked || saving}
                      onClick={() => rotateSelected(45)}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#3a3024] bg-[#1e1812] px-2.5 py-2 text-[11px] font-semibold text-[#d9ccb7] transition hover:border-[#c9a24f] disabled:opacity-40"
                    >
                      <RotateCw className="h-3.5 w-3.5" /> +45°
                    </button>
                    <button
                      type="button"
                      disabled={!!selectedObject.locked || saving}
                      onClick={() => rotateSelected(90)}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#3a3024] bg-[#1e1812] px-2.5 py-2 text-[11px] font-semibold text-[#d9ccb7] transition hover:border-[#c9a24f] disabled:opacity-40"
                    >
                      <RotateCw className="h-3.5 w-3.5" /> 90°
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => void toggleLockSelected()}
                      disabled={saving}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#3a3024] bg-[#1c1610] px-3 py-2.5 text-xs font-semibold text-[#dfd3c0] transition hover:border-[#c9a24f] disabled:opacity-50"
                    >
                      {selectedObject.locked ? (
                        <>
                          <Unlock className="h-3.5 w-3.5" /> Unlock
                        </>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5" /> Lock
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void duplicateSelected()}
                      disabled={saving}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#3a3024] bg-[#1c1610] px-3 py-2.5 text-xs font-semibold text-[#dfd3c0] transition hover:border-[#c9a24f] disabled:opacity-50"
                    >
                      <Copy className="h-3.5 w-3.5" /> Duplicate
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteSelected()}
                      disabled={saving || !!selectedObject.locked}
                      className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#5a2f35] bg-[#1d1113] px-3 py-2.5 text-xs font-bold text-[#ffb9c0] transition hover:border-[#a14a54] disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove piece
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-[#3a3024] bg-[#110e0b] p-4 text-xs leading-relaxed text-[#9d917e]">
                  Select a piece on the 2D canvas to edit its position, size, rotation
                  and label here.
                </div>
              )}

              <div className="rounded-2xl border border-[#2f281f] bg-[#110e0b] p-3">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#a4926f]">
                  Plan summary
                </p>
                <dl className="mt-2.5 space-y-1.5 text-[11px]">
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#8f8069]">Event</dt>
                    <dd className="text-right font-semibold text-[#e2d4bd]">
                      {plan.eventTypeLabel || plan.eventType}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#8f8069]">Layout</dt>
                    <dd className="text-right font-semibold text-[#e2d4bd]">{plan.layoutMode}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#8f8069]">Guests / seats</dt>
                    <dd className="text-right font-semibold text-[#e2d4bd]">
                      {plan.guestCount} / {stats.seats}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#8f8069]">Pieces</dt>
                    <dd className="text-right font-semibold text-[#e2d4bd]">{plan.objects.length}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#8f8069]">Exits / aisles</dt>
                    <dd className="text-right font-semibold text-[#e2d4bd]">
                      {plan.exits.length} / {plan.aisles.length}
                    </dd>
                  </div>
                </dl>
              </div>

              {validationIssues.length > 0 && (
                <div className="rounded-2xl border border-[#4a3424] bg-[#17110d] p-3">
                  <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#e0b97a]">
                    <AlertTriangle className="h-3.5 w-3.5" /> Layout checks
                  </p>
                  <ul className="mt-2 space-y-1.5 text-[11px] leading-snug">
                    {validationIssues.slice(0, 6).map((issue, index) => (
                      <li
                        key={`${issue.code}-${index}`}
                        className={issue.severity === "error" ? "text-[#ffb4a0]" : "text-[#e0c99a]"}
                      >
                        • {issue.message}
                      </li>
                    ))}
                  </ul>
                  {validationIssues.length > 6 && (
                    <p className="mt-1.5 text-[10px] text-[#8f8069]">
                      +{validationIssues.length - 6} more checks in the saved plan.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      {shareOpen && plan && <ShareDialog plan={plan} onClose={() => setShareOpen(false)} />}

      {toast && (
        <div
          className={`pointer-events-none fixed left-1/2 top-[66px] z-[110] flex max-w-[92vw] -translate-x-1/2 items-start gap-2 rounded-2xl border px-4 py-2.5 text-xs font-semibold shadow-2xl ${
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
          <span className="min-w-0 break-words">{toast.text}</span>
        </div>
      )}
    </div>
  );
}
