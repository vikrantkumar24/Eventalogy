"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Box,
  Briefcase,
  Cake,
  CalendarDays,
  Check,
  Gem,
  GraduationCap,
  ImagePlus,
  Loader2,
  Music,
  Pencil,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Trees,
  Users,
  X,
} from "lucide-react";
import {
  generateDesign,
  plannerHelp,
  uploadVenuePhoto,
  type PlannerHelpContext,
  type PlannerHelpResponse,
} from "@/components/wedding3d/api";
import { getIdTokenSafe } from "@/components/wedding3d/firebaseAuth";
import {
  EVENT_PRESETS,
  EVENT_TYPE_OPTIONS,
  LAYOUT_OPTIONS,
  type EventTypeId,
} from "@/components/wedding3d/presets";
import type { DesignPlan } from "@/components/wedding3d/types";
import {
  BUDGET_PRESETS,
  BRIEF_PROGRESS_STEPS,
  BRIEF_STEP_ORDER,
  CITY_SUGGESTIONS,
  MUST_HAVE_OPTIONS,
  SERVICE_OPTIONS,
  STEP_LABELS,
  applyBriefText,
  buildCreatePlanInput,
  defaultNotch,
  eventTypeLabel,
  formatDateLabel,
  isStepSatisfied,
  mergeHelpUpdates,
  nextStepAfter,
  normalizeBriefDraft,
  parseDateText,
  placeholderForStep,
  questionForStep,
  retryPrompt,
  shortLayoutLabel,
  suggestDensity,
  suggestLayout,
  suggestMustHaves,
  usableAreaForDraft,
  validNumber,
  validateDraft,
  type BriefDraft,
  type BriefStep,
  type OutlineShape,
  type PlanDensity,
  type VenueKind,
} from "./chatBrief";
import PartnerStepPanel from "./PartnerStepPanel";
import PlanAdvisorPanel, { type ResolvedAdvisorAction } from "./PlanAdvisorPanel";
import PlanCanvas from "./PlanCanvas";
import { useStudioSession } from "./StudioSession";
import {
  fetchPlanAdvisor,
  fetchPlanningFee,
  formatInr,
  formatShortInr,
  isPlanAdvisorUnavailable,
  rememberPlanEventValue,
  rememberPlanPartners,
  type AdvisorSuggestion,
  type PlanAdvisor,
  type PlanningFeeInfo,
} from "./studioApi";
import { joinStudioPath, studioHref, useStudioBase } from "./studioPaths";
import { enrichPlanForBrief } from "./starterPlan";

interface ChatItem {
  id: string;
  role: "assistant" | "user";
  text: string;
}

interface PhotoItem {
  file: File;
  url: string;
}

interface QuickChip {
  id: string;
  label: string;
  hint?: string;
  icon?: React.ReactNode;
  primary?: boolean;
  onClick: () => void;
}

interface PlanOption {
  key: string;
  label: string;
  blurb: string;
  design: DesignPlan;
}

const MAX_VENUE_PHOTOS = 8;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

const FIELD =
  "w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3 py-2 text-xs text-[#f4eee2] outline-none placeholder:text-[#6c6151] focus:border-[#c9a24f] disabled:cursor-not-allowed disabled:opacity-50";
const LABEL = "mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[#9c8e79]";

const TITLE_SUGGESTIONS: Record<EventTypeId, string[]> = {
  wedding: ["Our Wedding", "Sangeet & Wedding", "Reception Night"],
  corporate_conference: ["Annual Summit", "Product Launch", "Leadership Workshop"],
  birthday: ["Birthday Celebration", "Birthday Party"],
  concert_festival: ["Live Music Festival", "Arena Concert Night"],
  campus_event: ["Campus Fest", "Convocation 2026"],
};

const GUEST_SUGGESTIONS: Record<EventTypeId, number[]> = {
  wedding: [80, 180, 300],
  corporate_conference: [60, 140, 240],
  birthday: [40, 80, 120],
  concert_festival: [300, 500, 1000],
  campus_event: [150, 300, 500],
};

const CEILING_OPTIONS = [5, 6, 7.5, 9];

function eventTypeIcon(id: EventTypeId) {
  if (id === "wedding") return Trees;
  if (id === "corporate_conference") return Briefcase;
  if (id === "birthday") return Cake;
  if (id === "concert_festival") return Music;
  return GraduationCap;
}

function isAllowedPhoto(file: File): boolean {
  const type = (file.type || "").toLowerCase();
  if (["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(type)) return true;
  return /\.(jpe?g|png|webp)$/i.test(file.name || "");
}

function parseInputNumber(raw: string): number | undefined {
  if (raw.trim() === "") return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

function welcomeMessages(): ChatItem[] {
  return [{ id: "welcome", role: "assistant", text: questionForStep("eventType", {}) }];
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function densityLabel(density: PlanDensity | undefined): string {
  if (density === "celebration") return "Celebration (detailed decor & buffers)";
  if (density === "corporate") return "Corporate (stage, AV & circulation)";
  return "Essential (core layout)";
}

const LAYOUT_ALTERNATIVES: Record<string, [string, string]> = {
  banquet: ["cabaret", "banquet"],
  cabaret: ["banquet", "cocktail"],
  cocktail: ["cabaret", "banquet"],
  theatre: ["classroom", "theatre"],
  classroom: ["theatre", "classroom"],
  standing: ["theatre", "standing"],
};

function planSignature(plan: DesignPlan): string {
  const objects = (plan.objects || [])
    .map(
      (o) =>
        `${o.type}@${Math.round(o.x * 10)},${Math.round(o.y * 10)},${Math.round(o.width * 10)}x${Math.round(
          o.depth * 10
        )},${Math.round((o.rotation || 0) / 45)}`
    )
    .sort()
    .join("|");
  return `${plan.room?.widthM}x${plan.room?.lengthM}:${plan.layoutMode}:${objects}`;
}

export default function ChatPlanner() {
  const { user } = useStudioSession();
  const base = useStudioBase();

  const [step, setStep] = useState<BriefStep>("eventType");
  const [draft, setDraft] = useState<BriefDraft>({});
  const [messages, setMessages] = useState<ChatItem[]>(() => welcomeMessages());
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [photoItems, setPhotoItems] = useState<PhotoItem[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [dateInput, setDateInput] = useState("");
  const [mustHaveSel, setMustHaveSel] = useState<string[]>([]);
  const [serviceSel, setServiceSel] = useState<string[]>([]);
  const [customMustHave, setCustomMustHave] = useState("");

  const [fee, setFee] = useState<PlanningFeeInfo | null>(null);
  const [feeLoading, setFeeLoading] = useState(false);
  const [want3d, setWant3d] = useState(false);
  const [options, setOptions] = useState<PlanOption[]>([]);
  const [optionsBusy, setOptionsBusy] = useState(false);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [selectedOptionKey, setSelectedOptionKey] = useState<string | null>(null);
  const [openingKey, setOpeningKey] = useState<string | null>(null);

  const [advisor, setAdvisor] = useState<PlanAdvisor | null>(null);
  const [advisorLoading, setAdvisorLoading] = useState(false);
  const [advisorError, setAdvisorError] = useState<string | null>(null);
  const [advisorUnavailable, setAdvisorUnavailable] = useState(false);
  const [advisorTick, setAdvisorTick] = useState(0);
  const [applyingAdvisorId, setApplyingAdvisorId] = useState<string | null>(null);

  const msgIdRef = useRef(0);
  const messagesRef = useRef(messages);
  const photoItemsRef = useRef(photoItems);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  messagesRef.current = messages;
  photoItemsRef.current = photoItems;

  const nextMessageId = useCallback(() => {
    msgIdRef.current += 1;
    return `msg-${Date.now()}-${msgIdRef.current}`;
  }, []);

  const appendMessage = useCallback(
    (role: "assistant" | "user", text: string) => {
      setMessages((prev) => [...prev, { id: nextMessageId(), role, text }]);
    },
    [nextMessageId]
  );

  useEffect(() => {
    return () => {
      for (const item of photoItemsRef.current) URL.revokeObjectURL(item.url);
    };
  }, []);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    element.scrollTop = element.scrollHeight;
  }, [messages, step, thinking, photoItems.length, submitError, options.length]);

  const clearPlanOptions = useCallback(() => {
    setOptions([]);
    setSelectedOptionKey(null);
    setOptionsError(null);
  }, []);

  const updateDraft = useCallback(
    (next: BriefDraft) => {
      setDraft(next);
      clearPlanOptions();
    },
    [clearPlanOptions]
  );

  const goToNextStep = useCallback(
    (fromStep: BriefStep, nextDraft: BriefDraft, note?: string) => {
      const next = nextStepAfter(fromStep, nextDraft);
      setStep(next);
      if (next === "mustHaves") {
        setMustHaveSel(nextDraft.mustHaves || []);
        setServiceSel(nextDraft.services || []);
      }
      const prompt = questionForStep(next, nextDraft);
      appendMessage("assistant", note ? `${note}\n\n${prompt}` : prompt);
    },
    [appendMessage]
  );

  const submitPatch = (
    fromStep: BriefStep,
    patch: Partial<BriefDraft>,
    userText: string,
    note?: string
  ) => {
    appendMessage("user", userText);
    const next = normalizeBriefDraft({
      ...draft,
      ...patch,
      mustHaves: patch.mustHaves ?? draft.mustHaves,
      services: patch.services ?? draft.services,
    });
    updateDraft(next);
    setSubmitError(null);
    setInput("");
    goToNextStep(fromStep, next, note);
  };

  const chooseEventType = (id: EventTypeId, label: string) =>
    submitPatch("eventType", { eventType: id }, label);
  const chooseTitle = (title: string) => submitPatch("title", { title }, title);
  const chooseGuests = (count: number) =>
    submitPatch("guests", { guestCount: count }, `${count} guests`);
  const chooseBudget = (value: number, label: string, estimated = false) =>
    submitPatch(
      "eventValue",
      { eventValue: value, budgetEstimated: estimated },
      estimated ? `${label} — estimated at ${formatShortInr(value)}` : `${label} (${formatShortInr(value)} total budget)`
    );
  const chooseLayout = (value: string, label: string, suggested = false) =>
    submitPatch("layout", { layoutMode: value, layoutSuggested: suggested }, label.replace(" — ", " · "));
  const chooseVenueKind = (kind: VenueKind, label: string, suggested = false) => {
    const patch: Partial<BriefDraft> =
      kind === "open_ground"
        ? { venueKind: kind, openSky: true, venueSuggested: suggested }
        : {
            venueKind: kind,
            openSky: false,
            venueSuggested: suggested,
            ceilingHeightM: draft.ceilingHeightM ?? (suggested ? 6 : draft.ceilingHeightM),
          };
    submitPatch("venueType", patch, label);
  };
  const chooseDimensions = (widthM: number, lengthM: number, suggested = false) =>
    submitPatch(
      "dimensions",
      { widthM, lengthM, dimensionsSuggested: suggested },
      suggested ? `Estimate ${widthM} × ${lengthM} m` : `${widthM} × ${lengthM} m`
    );
  const chooseCeiling = (openSky: boolean, ceilingHeightM?: number) => {
    const patch: Partial<BriefDraft> = openSky
      ? { openSky: true, venueKind: "open_ground" }
      : { openSky: false, ceilingHeightM, venueKind: draft.venueKind ?? "indoor" };
    const text = openSky ? "Open-sky venue" : `Indoor · ${ceilingHeightM}m ceiling`;
    submitPatch("ceiling", patch, text);
  };
  const chooseShape = (shape: OutlineShape, label: string) =>
    submitPatch("shape", { shape }, label);
  const chooseDate = (iso: string) => {
    const parsed = parseDateText(iso);
    if (!parsed?.eventDate) return;
    submitPatch("date", { eventDate: parsed.eventDate, dateFlexible: false }, formatDateLabel(parsed.eventDate));
  };
  const chooseFlexibleDate = () =>
    submitPatch("date", { dateFlexible: true, eventDate: undefined }, "Date is flexible");
  const chooseCity = (city: string) =>
    submitPatch("city", { city, cityUnknown: false }, city);
  const chooseCityUnknown = () =>
    submitPatch("city", { cityUnknown: true, city: undefined }, "Not sure about the city yet");

  const finishPhotos = (userText: string) => {
    appendMessage("user", userText);
    const next = normalizeBriefDraft({ ...draft, photosDone: true });
    setDraft(next);
    setStep("review");
    setSubmitError(null);
    appendMessage("assistant", questionForStep("review", next));
  };

  const finishPartners = (skipped: boolean) => {
    appendMessage("user", skipped ? "Skipped partner picks for now" : "Saved selected partners");
    const next = normalizeBriefDraft({ ...draft, partnersReviewed: true });
    updateDraft(next);
    goToNextStep("partners", next);
  };

  const togglePartner = (partner: { id: string; name: string }) => {
    const ids = draft.selectedPartnerIds || [];
    const names = draft.selectedPartnerNames || [];
    const exists = ids.includes(partner.id);
    const nextIds = exists ? ids.filter((id) => id !== partner.id) : [...ids, partner.id];
    const nextNames = exists ? names.filter((name) => name !== partner.name) : [...names, partner.name];
    setDraft((prev) => normalizeBriefDraft({ ...prev, selectedPartnerIds: nextIds, selectedPartnerNames: nextNames }));
  };

  const finishMustHaves = (must: string[], services: string[], suggested: boolean, userText: string) => {
    appendMessage("user", userText);
    const next = normalizeBriefDraft({
      ...draft,
      mustHaves: must,
      services,
      mustHavesDone: true,
      mustHavesSuggested: suggested,
    });
    updateDraft(next);
    goToNextStep("mustHaves", next);
  };

  const applySuggestedMustHaves = () => {
    const suggested = suggestMustHaves(draft);
    const services = draft.services && draft.services.length > 0 ? draft.services : suggestServices(draft);
    setMustHaveSel(suggested);
    setServiceSel(services);
    finishMustHaves(
      suggested,
      services,
      true,
      `Suggest must-haves for me (${suggested.length} picked)`
    );
  };

  const suggestServices = (d: BriefDraft): string[] => {
    const base = d.eventType === "wedding" ? ["Venue", "Catering", "Decor", "Lighting", "Photography"] : ["Venue", "Catering", "Sound & DJ", "Lighting"];
    return d.eventType === "concert_festival" ? ["Stage & truss", "Sound & DJ", "Lighting", "Power / generator"] : base;
  };

  const resetChat = () => {
    for (const item of photoItemsRef.current) URL.revokeObjectURL(item.url);
    photoItemsRef.current = [];
    setPhotoItems([]);
    setPhotoError(null);
    setDraft({});
    setStep("eventType");
    setMessages(welcomeMessages());
    setInput("");
    setThinking(false);
    setSubmitting(false);
    setSubmitError(null);
    setDateInput("");
    setMustHaveSel([]);
    setServiceSel([]);
    setCustomMustHave("");
    setFee(null);
    setWant3d(false);
    clearPlanOptions();
    setOptionsBusy(false);
    setOpeningKey(null);
    msgIdRef.current = 0;
  };

  const addPhotoFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setPhotoError(null);
    const remaining = Math.max(0, MAX_VENUE_PHOTOS - photoItemsRef.current.length);
    const accepted: PhotoItem[] = [];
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
    const next = [...photoItemsRef.current, ...accepted].slice(0, MAX_VENUE_PHOTOS);
    photoItemsRef.current = next;
    setPhotoItems(next);
    if (photoInputRef.current) photoInputRef.current.value = "";
    if (step === "photos") {
      appendMessage(
        "assistant",
        `Added ${accepted.length} reference photo${accepted.length === 1 ? "" : "s"}. Add more any time, or press Continue when ready.`
      );
    }
  };

  const removePhotoAt = (index: number) => {
    const target = photoItemsRef.current[index];
    if (target) URL.revokeObjectURL(target.url);
    const next = photoItemsRef.current.filter((_, i) => i !== index);
    photoItemsRef.current = next;
    setPhotoItems(next);
    setPhotoError(null);
  };

  const askBackendHelp = async (
    text: string,
    effectiveDraft: BriefDraft
  ): Promise<PlannerHelpResponse | null> => {
    if (!user) return null;
    try {
      const token = await getIdTokenSafe(user);
      const current: PlannerHelpContext = {
        eventType: effectiveDraft.eventType,
        title: effectiveDraft.title?.trim() || undefined,
        guestCount: effectiveDraft.guestCount,
        layoutMode: effectiveDraft.layoutMode,
        widthM: effectiveDraft.widthM,
        lengthM: effectiveDraft.lengthM,
        ...(effectiveDraft.openSky === true
          ? { openSky: true }
          : effectiveDraft.openSky === false
            ? { openSky: false, ceilingHeightM: effectiveDraft.ceilingHeightM }
            : {}),
        eventDate: effectiveDraft.eventDate,
        dateFlexible: effectiveDraft.dateFlexible,
        city: effectiveDraft.cityUnknown ? undefined : effectiveDraft.city,
        eventValue: effectiveDraft.eventValue,
        venueKind: effectiveDraft.venueKind,
        mustHaves: effectiveDraft.mustHaves,
        services: effectiveDraft.services,
      };
      const history = messagesRef.current
        .slice(-6)
        .map((message) => ({ role: message.role, content: message.text }));
      return await plannerHelp(token, { message: text, history, current });
    } catch {
      return null;
    }
  };

  const handleSend = async (event?: React.FormEvent) => {
    event?.preventDefault();
    const text = input.trim();
    if (!text || thinking || submitting || step === "review" || step === "partners") return;
    setInput("");
    appendMessage("user", text);
    setSubmitError(null);

    if (step === "photos") {
      if (/^(skip|no|none|continue|done|next|ok(?:ay)?)\b/i.test(text)) {
        finishPhotos(text);
      } else {
        appendMessage("assistant", retryPrompt("photos", draft));
      }
      return;
    }

    if (step === "mustHaves") {
      const lower = text.toLowerCase();
      if (/^(skip|none|continue|done|next|ok(?:ay)?)\b/i.test(lower)) {
        finishMustHaves(mustHaveSel, serviceSel, false, text);
        return;
      }
      if (/\b(suggest|not sure|unsure|don'?t know|dont know)\b/.test(lower)) {
        applySuggestedMustHaves();
        return;
      }
      const additions = text
        .split(/[,;]+/)
        .map((part) => part.trim())
        .filter(Boolean)
        .slice(0, 8);
      const nextMust = Array.from(new Set([...mustHaveSel, ...additions.map((a) => a.slice(0, 60))]));
      setMustHaveSel(nextMust);
      appendMessage(
        "assistant",
        `Added ${additions.map((a) => `“${a.slice(0, 60)}”`).join(", ")}. Pick more chips, or press Continue.`
      );
      return;
    }

    const result = applyBriefText(step, text, draft);
    if (result.changed) {
      updateDraft(result.draft);
      if (result.resolvedCurrent) {
        const nextStep = nextStepAfter(step, result.draft);
        setStep(nextStep);
        if (nextStep === "mustHaves") {
          setMustHaveSel(result.draft.mustHaves || []);
          setServiceSel(result.draft.services || []);
        }
        appendMessage("assistant", questionForStep(nextStep, result.draft));
        return;
      }
      if (step === "ceiling" || step === "venueType") {
        appendMessage("assistant", questionForStep(step, result.draft));
        return;
      }
    }

    const effectiveDraft = result.changed ? result.draft : draft;
    if (user) {
      setThinking(true);
      try {
        const res = await askBackendHelp(text, effectiveDraft);
        if (res) {
          const merged = mergeHelpUpdates(effectiveDraft, res.updates, step);
          if (merged.changed) {
            updateDraft(merged.draft);
          }
          if (merged.changed && isStepSatisfied(step, merged.draft)) {
            const nextStep = nextStepAfter(step, merged.draft);
            setStep(nextStep);
            const reply = res.reply?.trim();
            const prompt = questionForStep(nextStep, merged.draft);
            appendMessage(
              "assistant",
              res.mode === "llm" && reply ? `${reply}\n\n${prompt}` : prompt
            );
            return;
          }
          if (res.mode === "llm" && res.reply?.trim()) {
            appendMessage(
              "assistant",
              `${res.reply.trim()}\n\n${questionForStep(step, merged.draft)}`
            );
            return;
          }
        }
      } finally {
        setThinking(false);
      }
    }

    appendMessage("assistant", retryPrompt(step, effectiveDraft));
  };

  const patchDraft = (patch: Partial<BriefDraft>) => {
    setDraft((prev) => {
      const next: BriefDraft = { ...prev, ...patch };
      if (patch.shape === "l_shape" && !next.notch) {
        const widthM = validNumber(next.widthM, 3, 500) ? next.widthM : 28;
        const lengthM = validNumber(next.lengthM, 3, 500) ? next.lengthM : 18;
        next.notch = defaultNotch(widthM, lengthM);
      }
      if (patch.openSky === true) {
        next.venueKind = "open_ground";
      } else if (patch.openSky === false) {
        next.venueKind = next.venueKind === "open_ground" ? "indoor" : next.venueKind ?? "indoor";
      }
      return next;
    });
    clearPlanOptions();
    setSubmitError(null);
  };

  const toggleOpenSky = (checked: boolean) => {
    patchDraft(
      checked
        ? { openSky: true }
        : { openSky: false, ceilingHeightM: draft.ceilingHeightM ?? 6 }
    );
  };

  const jumpToStep = (target: BriefStep) => {
    clearPlanOptions();
    setSubmitError(null);
    setStep(target);
    if (target === "mustHaves") {
      setMustHaveSel(draft.mustHaves || []);
      setServiceSel(draft.services || []);
    }
    if (target === "date") setDateInput(draft.eventDate || "");
    appendMessage("assistant", `Let's update that — ${questionForStep(target, draft)}`);
  };

  /* ---------------- Planning fee for the review step ---------------- */

  useEffect(() => {
    if (step !== "review" || !user || !validNumber(draft.eventValue, 1000, 1000000000)) return;
    let cancelled = false;
    setFeeLoading(true);
    (async () => {
      try {
        const token = await getIdTokenSafe(user);
        const info = await fetchPlanningFee(token, Number(draft.eventValue));
        if (cancelled) return;
        setFee(info);
        setWant3d(info.threeDMode === "included");
      } finally {
        if (!cancelled) setFeeLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [step, user, draft.eventValue]);

  /* ---------------- Generate 2–3 plan options ---------------- */

  const generateOptions = async (overrideDraft?: BriefDraft) => {
    if (optionsBusy || submitting) return;
    const source = overrideDraft ?? draft;
    const normalized = normalizeBriefDraft({
      ...source,
      partnersReviewed: source.partnersReviewed ?? true,
      mustHavesDone: source.mustHavesDone ?? true,
      photosDone: source.photosDone ?? true,
    });
    const problem = validateDraft(normalized);
    if (problem) {
      setDraft(normalized);
      setSubmitError(problem);
      return;
    }
    if (!user) {
      setSubmitError("Sign in again to create a plan.");
      return;
    }
    setOptionsBusy(true);
    setSubmitError(null);
    setOptionsError(null);
    setOptions([]);
    setSelectedOptionKey(null);
    try {
      const token = await getIdTokenSafe(user);
      const baseLayout = normalized.layoutMode || "banquet";
      const [altSocial, altCompact] = LAYOUT_ALTERNATIVES[baseLayout] || [baseLayout, baseLayout];
      const baseDensity = normalized.density || suggestDensity(normalized);
      const specs = [
        {
          key: "as-briefed",
          label: "Option 1 · As briefed",
          blurb: `Your chosen ${shortLayoutLabel(baseLayout)} layout with balanced circulation and safe clearances.`,
          layoutMode: baseLayout,
          density: baseDensity,
          variant: "balanced",
          suffix: "Option 1",
        },
        {
          key: "social",
          label: "Option 2 · Open & social",
          blurb: `More open floor with ${shortLayoutLabel(altSocial)} seating and extra circulation space for guests.`,
          layoutMode: altSocial,
          density: "celebration" as PlanDensity,
          variant: "social",
          suffix: "Option 2 · Social",
        },
        {
          key: "compact",
          label: "Option 3 · Compact & efficient",
          blurb: `Tighter ${shortLayoutLabel(altCompact)} arrangement focused on core essentials and clear service lanes.`,
          layoutMode: altCompact,
          density: "essential" as PlanDensity,
          variant: "compact",
          suffix: "Option 3 · Compact",
        },
      ];
      const results = await Promise.allSettled(
        specs.map(async (spec) => {
          const input = buildCreatePlanInput(
            {
              ...normalized,
              layoutMode: spec.layoutMode,
              density: spec.density,
              eventValue:
                normalized.eventValue !== undefined
                  ? Math.max(1000, Math.round(normalized.eventValue / 500) * 500)
                  : undefined,
            },
            spec.suffix
          );
          let created: DesignPlan;
          try {
            created = await generateDesign(token, input);
          } catch (error) {
            // Some backend builds validate strictly; retry with only the classic fields.
            const status = (error as { status?: number } | null)?.status;
            if (status === 400 || status === 422) {
              const {
                eventDate: _eventDate,
                dateFlexible: _dateFlexible,
                city: _city,
                eventValue: _eventValue,
                mustHaves: _mustHaves,
                services: _services,
                venueKind: _venueKind,
                density: _density,
                partnerIds: _partnerIds,
                variant: _variant,
                ...standardInput
              } = input;
              created = await generateDesign(token, standardInput);
            } else {
              throw error;
            }
          }
          let finalPlan = created;
          try {
            finalPlan = await enrichPlanForBrief(token, created, {
              ...normalized,
              layoutMode: spec.layoutMode,
              density: spec.density,
            });
          } catch {
            finalPlan = created;
          }
          return { spec, plan: finalPlan };
        })
      );
      const fulfilled = results.filter(
        (r): r is PromiseFulfilledResult<{ spec: (typeof specs)[number]; plan: DesignPlan }> =>
          r.status === "fulfilled" && Boolean(r.value.plan?.designId)
      );
      if (fulfilled.length === 0) {
        const firstRejected = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
        throw new Error(
          firstRejected?.reason instanceof Error
            ? firstRejected.reason.message
            : "Could not generate plan options. Try again."
        );
      }
      const seen = new Set<string>();
      const nextOptions: PlanOption[] = [];
      for (const item of fulfilled) {
        const sig = planSignature(item.value.plan);
        if (seen.has(sig)) continue;
        seen.add(sig);
        nextOptions.push({
          key: item.value.spec.key,
          label: item.value.spec.label,
          blurb: item.value.spec.blurb,
          design: item.value.plan,
        });
      }
      setOptions(nextOptions);
      setSelectedOptionKey(nextOptions[0]?.key ?? null);
      if (nextOptions.length === 1) {
        appendMessage(
          "assistant",
          "I generated one distinct floor plan option for this brief — review the card below and open it to fine-tune in the 2D workspace."
        );
      } else {
        appendMessage(
          "assistant",
          `I generated ${nextOptions.length} floor plan options below. Pick the one you like best, then open it in the 2D workspace.`
        );
      }
    } catch (error) {
      setOptionsError(
        error instanceof Error ? error.message : "Could not generate plan options. Try again."
      );
    } finally {
      setOptionsBusy(false);
    }
  };

  /** Apply a safe advisor action to the draft on click, then regenerate options. */
  const applyAdvisorSuggestion = async (
    suggestion: AdvisorSuggestion,
    resolved: ResolvedAdvisorAction
  ) => {
    if (optionsBusy || submitting || applyingAdvisorId) return;
    const patch: Partial<BriefDraft> = {};
    let summary = "";
    if (resolved.kind === "resize_room") {
      patch.widthM = resolved.widthM;
      patch.lengthM = resolved.lengthM;
      patch.dimensionsSuggested = false;
      summary = `room set to ${resolved.widthM} × ${resolved.lengthM} m`;
    } else if (resolved.kind === "change_layout") {
      if (!LAYOUT_OPTIONS.some((option) => option.value === resolved.layoutMode)) {
        setSubmitError(`Layout “${resolved.layoutMode}” is not available in the planner.`);
        return;
      }
      patch.layoutMode = resolved.layoutMode;
      patch.layoutSuggested = false;
      summary = `layout set to ${shortLayoutLabel(resolved.layoutMode)}`;
    } else {
      patch.guestCount = Math.round(resolved.guestCount);
      summary = `guest count set to ${Math.round(resolved.guestCount)}`;
    }
    let next = normalizeBriefDraft({
      ...draft,
      ...patch,
      partnersReviewed: draft.partnersReviewed ?? true,
      mustHavesDone: draft.mustHavesDone ?? true,
      photosDone: draft.photosDone ?? true,
    });
    if (
      next.shape === "l_shape" &&
      validNumber(next.widthM, 3, 500) &&
      validNumber(next.lengthM, 3, 500)
    ) {
      const nw = Number(next.notch?.widthM);
      const nd = Number(next.notch?.depthM);
      if (
        !(nw > 0 && nd > 0) ||
        nw >= next.widthM - 3 ||
        nd >= next.lengthM - 3
      ) {
        next = { ...next, notch: defaultNotch(next.widthM, next.lengthM) };
      }
    }
    setApplyingAdvisorId(suggestion.id);
    setSubmitError(null);
    setDraft(next);
    setStep("review");
    appendMessage(
      "assistant",
      `Applied “${suggestion.title}” — ${summary}. Regenerating floor plan options…`
    );
    try {
      await generateOptions(next);
    } finally {
      setApplyingAdvisorId(null);
    }
  };

  const selectedOption = options.find((option) => option.key === selectedOptionKey) || null;
  const threeDAllowed =
    fee?.threeDMode === "included" || (fee?.threeDMode === "optional" && want3d);

  /* ---------------- Plan Advisor review for the selected option ---------------- */

  const advisorDesignId = selectedOption?.design.designId || null;
  const advisorEventValue = validNumber(draft.eventValue, 1000, 1000000000)
    ? Number(draft.eventValue)
    : undefined;

  useEffect(() => {
    if (!advisorDesignId || !user) {
      setAdvisor(null);
      setAdvisorError(null);
      setAdvisorLoading(false);
      return;
    }
    let cancelled = false;
    setAdvisorLoading(true);
    setAdvisorError(null);
    setAdvisor((prev) => (prev && prev.designId === advisorDesignId ? prev : null));
    (async () => {
      try {
        const token = await getIdTokenSafe(user);
        const result = await fetchPlanAdvisor(token, advisorDesignId, advisorEventValue);
        if (cancelled) return;
        setAdvisor(result);
        setAdvisorUnavailable(false);
      } catch (error) {
        if (cancelled) return;
        if (isPlanAdvisorUnavailable(error)) {
          setAdvisor(null);
          setAdvisorUnavailable(true);
        } else {
          setAdvisorError(
            error instanceof Error ? error.message : "Could not load the plan review."
          );
        }
      } finally {
        if (!cancelled) setAdvisorLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [advisorDesignId, advisorEventValue, user, advisorTick]);

  const openSelectedPlan = async (mode: "2d" | "3d") => {
    if (!user || !selectedOption || !selectedOption.design.designId) return;
    const designId = selectedOption.design.designId;
    const eventValue = draft.eventValue;
    setOpeningKey(mode);
    setSubmitError(null);
    try {
      const token = await getIdTokenSafe(user);
      for (const item of photoItemsRef.current) {
        try {
          await uploadVenuePhoto(token, designId, item.file);
        } catch {
          // Reference photos are optional; continue even if one upload fails.
        }
      }
      if (eventValue) rememberPlanEventValue(designId, eventValue);
      const selectedPartnerIds = draft.selectedPartnerIds || [];
      const selectedPartnerNames = draft.selectedPartnerNames || [];
      if (selectedPartnerIds.length > 0) {
        rememberPlanPartners(
          designId,
          selectedPartnerIds.map((id, index) => ({
            id,
            name: selectedPartnerNames[index] || "Partner",
            type: /venue/i.test(id) ? "venue" : "vendor",
          }))
        );
      }
      const valueParam = eventValue ? `&eventValue=${Math.round(eventValue)}` : "";
      if (mode === "3d") {
        window.location.assign(
          studioHref(`/3d?designId=${encodeURIComponent(designId)}${valueParam}`)
        );
      } else {
        window.location.assign(
          studioHref(`/workspace?designId=${encodeURIComponent(designId)}${valueParam}&tier=${fee?.tier ?? ""}&threeD=${fee?.threeDMode ?? "optional"}`)
        );
      }
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "Could not open this plan.");
      setOpeningKey(null);
    }
  };

  /* ---------------- Derived UI data ---------------- */

  const summaryPills: string[] = [];
  if (draft.eventType) summaryPills.push(eventTypeLabel(draft.eventType));
  if (draft.title?.trim()) summaryPills.push(`“${draft.title.trim()}”`);
  if (draft.eventDate) summaryPills.push(formatDateLabel(draft.eventDate));
  else if (draft.dateFlexible) summaryPills.push("Flexible date");
  if (draft.city) summaryPills.push(draft.city);
  else if (draft.cityUnknown) summaryPills.push("City: not sure");
  if (draft.guestCount) summaryPills.push(`${draft.guestCount} guests`);
  if (draft.eventValue) {
    summaryPills.push(`Budget ${formatShortInr(draft.eventValue)}${draft.budgetEstimated ? " (est.)" : ""}`);
  }
  if (draft.layoutMode) summaryPills.push(shortLayoutLabel(draft.layoutMode));
  if (draft.venueKind) summaryPills.push(draft.venueKind === "open_ground" ? "Open ground" : "Indoor");
  if (draft.widthM && draft.lengthM) summaryPills.push(`${draft.widthM} × ${draft.lengthM} m`);
  if (draft.mustHaves && draft.mustHaves.length > 0) {
    summaryPills.push(`${draft.mustHaves.length} must-have${draft.mustHaves.length === 1 ? "" : "s"}`);
  }
  if (draft.selectedPartnerIds && draft.selectedPartnerIds.length > 0) {
    summaryPills.push(`${draft.selectedPartnerIds.length} partner${draft.selectedPartnerIds.length === 1 ? "" : "s"} picked`);
  }
  if (photoItems.length > 0) {
    summaryPills.push(`${photoItems.length} photo${photoItems.length === 1 ? "" : "s"}`);
  }

  const quickChips: QuickChip[] = (() => {
    if (step === "eventType") {
      return EVENT_TYPE_OPTIONS.map((option) => {
        const Icon = eventTypeIcon(option.id);
        return {
          id: option.id,
          label: option.label,
          hint: option.hint,
          icon: <Icon className="h-3.5 w-3.5" />,
          onClick: () => chooseEventType(option.id, option.label),
        };
      });
    }
    if (step === "title") {
      const activeType: EventTypeId = draft.eventType || "wedding";
      return (TITLE_SUGGESTIONS[activeType] || ["Our Event"]).map((title) => ({
        id: title,
        label: title,
        onClick: () => chooseTitle(title),
      }));
    }
    if (step === "date") {
      return [
        {
          id: "flexible",
          label: "Flexible — help me pick later",
          onClick: chooseFlexibleDate,
        },
      ];
    }
    if (step === "city") {
      return [
        ...CITY_SUGGESTIONS.map((city) => ({
          id: city,
          label: city,
          onClick: () => chooseCity(city),
        })),
        {
          id: "not-sure",
          label: "Not sure yet — skip",
          onClick: chooseCityUnknown,
        },
      ];
    }
    if (step === "guests") {
      const activeType: EventTypeId = draft.eventType || "wedding";
      return (GUEST_SUGGESTIONS[activeType] || [100]).map((count) => ({
        id: String(count),
        label: `${count} guests`,
        onClick: () => chooseGuests(count),
      }));
    }
    if (step === "eventValue") {
      return [
        ...BUDGET_PRESETS.map((preset) => ({
          id: preset.id,
          label: preset.label,
          hint: preset.hint,
          onClick: () => chooseBudget(preset.value, preset.label),
        })),
        {
          id: "estimate",
          label: "Not sure — suggest for me",
          onClick: () => {
            const estimated = suggestEventValueForDraft(draft);
            chooseBudget(estimated, "Suggested budget", true);
          },
        },
      ];
    }
    if (step === "layout") {
      return [
        ...LAYOUT_OPTIONS.map((option) => ({
          id: option.value,
          label: option.label.replace(" — ", " · "),
          onClick: () => chooseLayout(option.value, option.label),
        })),
        {
          id: "suggest-layout",
          label: "Not sure — suggest for me",
          onClick: () => {
            const value = suggestLayout(draft.eventType, draft.guestCount);
            const label = LAYOUT_OPTIONS.find((o) => o.value === value)?.label || value;
            chooseLayout(value, `${label} (suggested)`, true);
          },
        },
      ];
    }
    if (step === "venueType") {
      const suggested = draft.eventType === "concert_festival" || draft.eventType === "campus_event" || draft.eventType === "wedding"
        ? "open_ground"
        : "indoor";
      return [
        {
          id: "indoor",
          label: "Indoor venue",
          hint: "Banquet hall, hotel, convention centre or auditorium",
          onClick: () => chooseVenueKind("indoor", "Indoor venue"),
        },
        {
          id: "open-ground",
          label: "Open ground / lawn",
          hint: "Outdoor lawn, farm, open ground or terrace",
          onClick: () => chooseVenueKind("open_ground", "Open ground / lawn"),
        },
        {
          id: "suggest-venue",
          label: "Not sure — suggest for me",
          hint: "Picks a sensible default from your event type and guest count",
          onClick: () =>
            chooseVenueKind(
              suggested,
              suggested === "open_ground" ? "Suggested: open ground / lawn" : "Suggested: indoor venue",
              true
            ),
        },
      ];
    }
    if (step === "dimensions") {
      const activeType = draft.eventType;
      const fromPresets = EVENT_PRESETS.filter((preset) => preset.eventType === activeType).slice(0, 3);
      const pairs = fromPresets.length
        ? fromPresets.map((preset) => ({
            widthM: preset.input.widthM,
            lengthM: preset.input.lengthM,
          }))
        : [
            { widthM: 24, lengthM: 16 },
            { widthM: 28, lengthM: 18 },
            { widthM: 18, lengthM: 12 },
            { widthM: 32, lengthM: 22 },
          ];
      const seen = new Set<string>();
      const chips: QuickChip[] = pairs
        .filter((pair) => {
          const key = `${pair.widthM}x${pair.lengthM}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .map((pair) => ({
          id: `${pair.widthM}x${pair.lengthM}`,
          label: `${pair.widthM} × ${pair.lengthM} m`,
          onClick: () => chooseDimensions(pair.widthM, pair.lengthM),
        }));
      chips.push({
        id: "estimate-dims",
        label: "Not sure — estimate from guests",
        onClick: () => {
          const estimate = suggestDimensionsForDraft(draft);
          chooseDimensions(estimate.widthM, estimate.lengthM, true);
        },
      });
      return chips;
    }
    if (step === "ceiling") {
      return [
        ...CEILING_OPTIONS.map((height) => ({
          id: `indoor-${height}`,
          label: `Indoor · ${height}m ceiling`,
          onClick: () => chooseCeiling(false, height),
        })),
        {
          id: "open-sky",
          label: "Open-sky venue",
          onClick: () => chooseCeiling(true),
        },
      ];
    }
    if (step === "shape") {
      return [
        {
          id: "rect",
          label: "Rectangle",
          hint: "Standard rectangular hall, lawn or terrace.",
          onClick: () => chooseShape("rect", "Rectangle"),
        },
        {
          id: "l_shape",
          label: "L-shaped room",
          hint: "Rectangle with a corner cut-out.",
          onClick: () => chooseShape("l_shape", "L-shaped room"),
        },
        {
          id: "custom",
          label: "Custom outline",
          hint: "Dot-to-dot walls, multiple halls or outdoor areas.",
          onClick: () => chooseShape("custom", "Custom outline"),
        },
      ];
    }
    if (step === "photos") {
      if (photoItems.length > 0) {
        const label = `Continue with ${photoItems.length} photo${photoItems.length === 1 ? "" : "s"}`;
        return [
          {
            id: "continue-photos",
            label,
            primary: true,
            onClick: () => finishPhotos(label),
          },
        ];
      }
      return [
        {
          id: "skip-photos",
          label: "Skip photos — continue",
          onClick: () => finishPhotos("Skip photos"),
        },
      ];
    }
    return [];
  })();

  const progressIndex = step === "review" ? BRIEF_PROGRESS_STEPS.length : BRIEF_PROGRESS_STEPS.indexOf(step);
  const completedCount = BRIEF_PROGRESS_STEPS.filter((s) => isStepSatisfied(s, draft)).length;
  const draftProblem = step === "review" ? validateDraft(draft) : null;
  const usableArea = usableAreaForDraft(draft);
  const activeTypeForSummary: EventTypeId = draft.eventType || "wedding";

  return (
    <div className="min-h-screen bg-[#0c0a08] text-[#f4eee2]">
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            "radial-gradient(900px circle at 12% 8%, rgba(214,178,94,0.12), transparent 58%), radial-gradient(700px circle at 88% 90%, rgba(232,160,168,0.08), transparent 58%)",
        }}
      />
      <div className="relative mx-auto flex min-h-screen w-full max-w-5xl flex-col px-4 py-5 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2a231a] pb-4">
          <a href={joinStudioPath("/", base)} className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#2a2013] to-[#1a140d] ring-1 ring-[#4b3c23]">
              <Gem className="h-4 w-4 text-[#e4bf72]" />
            </span>
            <div className="leading-tight">
              <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#b7a583]">EVENTALOGY</p>
              <p className="text-sm font-bold text-[#f8f1e4]">Studio · Chat planner</p>
            </div>
          </a>
          <div className="flex flex-wrap items-center gap-2">
            {user?.email && (
              <span className="hidden rounded-full border border-[#332b20] bg-[#15110d] px-3 py-1.5 text-[11px] text-[#b8aa93] sm:inline-block">
                {user.email}
              </span>
            )}
            <a
              href={joinStudioPath("/party", base)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#3a3024] px-3 py-2 text-xs font-semibold text-[#c9bca6] transition hover:border-[#c9a24f] hover:text-white"
              title="Open shared Party rooms"
            >
              <Users className="h-3.5 w-3.5" /> Party
            </a>
            <a
              href={joinStudioPath("/plan?mode=form", base)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#3a3024] px-3 py-2 text-[11px] font-semibold text-[#c9bca6] transition hover:border-[#c9a24f] hover:text-white"
              title="Switch to the detailed 5-step form"
            >
              Detailed 5-step form
            </a>
            <a
              href={joinStudioPath("/", base)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#3a3024] px-3 py-2 text-xs font-semibold text-[#c9bca6] transition hover:border-[#c9a24f] hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Home
            </a>
          </div>
        </header>

        <main className="flex flex-1 flex-col py-5 sm:py-6">
          <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col overflow-hidden rounded-3xl border border-[#3b3123] bg-[#15110d]/95 shadow-2xl">
            <div className="border-b border-[#2a231a] px-4 py-3.5 sm:px-6">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="inline-flex items-center gap-2 text-[10.5px] font-bold uppercase tracking-[0.18em] text-[#d6b25e]">
                    <Sparkles className="h-3.5 w-3.5" /> Chat-first planner
                  </p>
                  <h1 className="mt-1 font-display text-xl font-extrabold tracking-tight text-[#fbf5e8] sm:text-2xl">
                    Plan with us
                  </h1>
                  <p className="mt-0.5 text-xs text-[#a99c88]">
                    Answer a few grouped questions, pick verified partners, then choose from 2–3 floor plan options.
                  </p>
                </div>
                <span
                  className="rounded-full border border-[#3a3024] bg-[#14100c] px-2.5 py-1 text-[10px] font-semibold text-[#b7a583]"
                  aria-live="polite"
                >
                  {step === "review"
                    ? `Review · ${completedCount}/${BRIEF_PROGRESS_STEPS.length} done`
                    : `${STEP_LABELS[step]} · ${completedCount}/${BRIEF_PROGRESS_STEPS.length} done`}
                </span>
              </div>

              <div className="mt-3 flex items-center gap-1" aria-label="Planner progress">
                {BRIEF_PROGRESS_STEPS.map((item, index) => (
                  <span
                    key={item}
                    title={STEP_LABELS[item]}
                    className={`h-1.5 flex-1 rounded-full transition ${
                      index < progressIndex || isStepSatisfied(item, draft)
                        ? "bg-[#7b6338]"
                        : index === progressIndex
                          ? "bg-[#d6b25e]"
                          : "bg-[#2d261d]"
                    }`}
                  />
                ))}
              </div>

              {summaryPills.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Brief summary so far">
                  {summaryPills.map((pill) => (
                    <span
                      key={pill}
                      className="rounded-full border border-[#332b20] bg-[#14100c] px-2.5 py-0.5 text-[10px] font-medium text-[#c7b89f]"
                    >
                      {pill}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div
              ref={scrollRef}
              className="max-h-[60vh] min-h-[280px] flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:max-h-[calc(100vh-390px)] sm:px-6"
            >
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex items-start gap-2 ${
                    message.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  {message.role === "assistant" && (
                    <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#4b3c23] bg-[#221a10] text-[#e4bf72]">
                      <Sparkles className="h-3.5 w-3.5" />
                    </span>
                  )}
                  <div
                    className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[12.5px] leading-relaxed ${
                      message.role === "user"
                        ? "bg-[#2a2012] text-[#f2e4c8]"
                        : "border border-[#2a241c] bg-[#17130f] text-[#d8cab4]"
                    }`}
                  >
                    {message.text}
                  </div>
                </div>
              ))}

              {thinking && (
                <div className="flex items-start gap-2">
                  <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#4b3c23] bg-[#221a10] text-[#e4bf72]">
                    <Sparkles className="h-3.5 w-3.5" />
                  </span>
                  <div className="inline-flex items-center gap-2 rounded-2xl border border-[#2a241c] bg-[#17130f] px-3.5 py-2.5 text-[12px] text-[#b7aa96]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#d6b25e]" /> Stud is typing…
                  </div>
                </div>
              )}

              {step === "partners" && (
                <PartnerStepPanel
                  city={draft.city}
                  cityUnknown={draft.cityUnknown}
                  guestCount={draft.guestCount}
                  eventValue={draft.eventValue}
                  selectedIds={draft.selectedPartnerIds || []}
                  selectedNames={draft.selectedPartnerNames || []}
                  onToggle={togglePartner}
                  onContinue={() => finishPartners(false)}
                  onSkip={() => finishPartners(true)}
                />
              )}

              {step === "mustHaves" && (
                <div className="flex justify-start">
                  <div className="w-full rounded-2xl border border-[#4a3c24] bg-[#110e0b] p-4 sm:ml-9">
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#d6b25e]">
                      Must-haves (select all that apply)
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {Array.from(new Set([...MUST_HAVE_OPTIONS, ...mustHaveSel])).map((item) => {
                        const active = mustHaveSel.includes(item);
                        return (
                          <button
                            key={item}
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              setMustHaveSel((prev) =>
                                prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
                              )
                            }
                            className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold transition ${
                              active
                                ? "border-[#d6b25e] bg-[#2a2012] text-[#f6e7c4]"
                                : "border-[#3a3024] bg-[#19140f] text-[#d0c2aa] hover:border-[#c9a24f]"
                            }`}
                          >
                            {item}
                          </button>
                        );
                      })}
                    </div>

                    <p className="mt-4 text-[10px] font-bold uppercase tracking-[0.16em] text-[#d6b25e]">
                      Services needed (optional, multi-select)
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {SERVICE_OPTIONS.map((item) => {
                        const active = serviceSel.includes(item);
                        return (
                          <button
                            key={item}
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              setServiceSel((prev) =>
                                prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
                              )
                            }
                            className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold transition ${
                              active
                                ? "border-[#8f7a4f] bg-[#241c12] text-[#f2d593]"
                                : "border-[#3a3024] bg-[#19140f] text-[#c0b29b] hover:border-[#c9a24f]"
                            }`}
                          >
                            {item}
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={customMustHave}
                        onChange={(event) => setCustomMustHave(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            const value = customMustHave.trim();
                            if (!value) return;
                            setMustHaveSel((prev) => Array.from(new Set([...prev, value.slice(0, 60)])));
                            setCustomMustHave("");
                          }
                        }}
                        maxLength={60}
                        placeholder="Add a custom must-have…"
                        className="min-w-0 flex-1 rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3 py-2 text-xs text-[#f4eee2] outline-none placeholder:text-[#6c6151] focus:border-[#c9a24f]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const value = customMustHave.trim();
                          if (!value) return;
                          setMustHaveSel((prev) => Array.from(new Set([...prev, value.slice(0, 60)])));
                          setCustomMustHave("");
                        }}
                        disabled={!customMustHave.trim()}
                        className="rounded-xl border border-[#4d3d22] bg-[#221a10] px-3 py-2 text-[11px] font-semibold text-[#e6c37c] transition hover:border-[#c9a24f] disabled:opacity-45"
                      >
                        Add
                      </button>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={applySuggestedMustHaves}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#4d3d22] bg-[#221a10] px-3.5 py-2 text-[11px] font-semibold text-[#e6c37c] transition hover:border-[#c9a24f]"
                      >
                        <Sparkles className="h-3.5 w-3.5" /> Suggest for me
                      </button>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => finishMustHaves([], [], false, "Skip must-haves for now")}
                          className="rounded-xl border border-[#3a3024] px-3.5 py-2 text-[11px] font-semibold text-[#c9bca6] transition hover:border-[#c9a24f] hover:text-white"
                        >
                          Skip
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            finishMustHaves(
                              mustHaveSel,
                              serviceSel,
                              false,
                              `${mustHaveSel.length} must-have${mustHaveSel.length === 1 ? "" : "s"} selected`
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-4 py-2 text-xs font-bold text-[#1b1308] transition hover:brightness-105"
                        >
                          Continue <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {step === "review" && (
                <div className="flex justify-start">
                  <div className="ml-0 w-full rounded-2xl border border-[#4a3c24] bg-[#110e0b] p-4 shadow-[0_18px_50px_-30px_rgba(0,0,0,0.9)] sm:ml-9">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#d6b25e]">
                          Editable plan brief
                        </p>
                        <h2 className="mt-1 text-sm font-bold text-[#f7f0e2]">
                          Check and fine-tune before generating options
                        </h2>
                      </div>
                      <span className="rounded-full border border-[#3a3024] bg-[#17120e] px-2 py-0.5 text-[9.5px] text-[#b7a583]">
                    2D options next
                      </span>
                    </div>

                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <label className="block">
                        <span className={LABEL}>Event type</span>
                        <select
                          value={activeTypeForSummary}
                          onChange={(event) =>
                            patchDraft({ eventType: event.target.value as EventTypeId })
                          }
                          disabled={submitting}
                          className={FIELD}
                        >
                          {EVENT_TYPE_OPTIONS.map((option) => (
                            <option key={option.id} value={option.id} className="bg-[#15110d]">
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block">
                        <span className={LABEL}>Plan title</span>
                        <input
                          type="text"
                          value={draft.title ?? ""}
                          maxLength={120}
                          disabled={submitting}
                          onChange={(event) => patchDraft({ title: event.target.value })}
                          placeholder="Our Wedding"
                          className={FIELD}
                        />
                      </label>

                      <div className="block">
                        <span className={LABEL}>Event date</span>
                        <div className="flex gap-2">
                          <input
                            type="date"
                            value={draft.eventDate ?? ""}
                            disabled={submitting || draft.dateFlexible === true}
                            onChange={(event) =>
                              patchDraft({ eventDate: event.target.value || undefined, dateFlexible: false })
                            }
                            className={FIELD}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              patchDraft(
                                draft.dateFlexible
                                  ? { dateFlexible: false }
                                  : { dateFlexible: true, eventDate: undefined }
                              )
                            }
                            className={`shrink-0 rounded-xl border px-3 py-2 text-[10px] font-semibold transition ${
                              draft.dateFlexible
                                ? "border-[#d6b25e] bg-[#2a2012] text-[#f6e7c4]"
                                : "border-[#3a3024] text-[#c9bca6] hover:border-[#c9a24f]"
                            }`}
                          >
                            Flexible
                          </button>
                        </div>
                      </div>

                      <label className="block">
                        <span className={LABEL}>City / location</span>
                        <input
                          type="text"
                          value={draft.city ?? ""}
                          maxLength={80}
                          disabled={submitting || draft.cityUnknown === true}
                          onChange={(event) => patchDraft({ city: event.target.value, cityUnknown: false })}
                          placeholder="Jaipur"
                          className={FIELD}
                        />
                        {draft.cityUnknown && (
                          <button
                            type="button"
                            onClick={() => patchDraft({ cityUnknown: false })}
                            className="mt-1 text-[10px] font-semibold text-[#c9a24f] underline underline-offset-2"
                          >
                            Add a city
                          </button>
                        )}
                      </label>

                      <label className="block">
                        <span className={LABEL}>Guests</span>
                        <input
                          type="number"
                          min={1}
                          max={100000}
                          value={draft.guestCount ?? ""}
                          disabled={submitting}
                          onChange={(event) =>
                            patchDraft({ guestCount: parseInputNumber(event.target.value) })
                          }
                          className={FIELD}
                        />
                      </label>

                      <label className="block">
                        <span className={LABEL}>Total event budget (₹)</span>
                        <input
                          type="number"
                          min={1000}
                          step={5000}
                          value={draft.eventValue ?? ""}
                          disabled={submitting}
                          onChange={(event) =>
                            patchDraft({
                              eventValue: parseInputNumber(event.target.value),
                              budgetEstimated: false,
                            })
                          }
                          className={FIELD}
                        />
                      </label>

                      <label className="block">
                        <span className={LABEL}>Seating style</span>
                        <select
                          value={draft.layoutMode ?? "banquet"}
                          disabled={submitting}
                          onChange={(event) => patchDraft({ layoutMode: event.target.value })}
                          className={FIELD}
                        >
                          {LAYOUT_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value} className="bg-[#15110d]">
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <div className="block">
                        <span className={LABEL}>Venue type</span>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => patchDraft({ venueKind: "indoor", openSky: false, ceilingHeightM: draft.ceilingHeightM ?? 6 })}
                            className={`rounded-xl border px-3 py-2 text-[11px] font-semibold transition ${
                              draft.venueKind !== "open_ground"
                                ? "border-[#d6b25e] bg-[#2a2012] text-[#f6e7c4]"
                                : "border-[#3a3024] text-[#c9bca6] hover:border-[#c9a24f]"
                            }`}
                          >
                            Indoor venue
                          </button>
                          <button
                            type="button"
                            onClick={() => patchDraft({ venueKind: "open_ground", openSky: true })}
                            className={`rounded-xl border px-3 py-2 text-[11px] font-semibold transition ${
                              draft.venueKind === "open_ground"
                                ? "border-[#d6b25e] bg-[#2a2012] text-[#f6e7c4]"
                                : "border-[#3a3024] text-[#c9bca6] hover:border-[#c9a24f]"
                            }`}
                          >
                            Open ground
                          </button>
                        </div>
                      </div>

                      <label className="block">
                        <span className={LABEL}>Room width (m) — left to right</span>
                        <input
                          type="number"
                          min={3}
                          max={500}
                          step={0.5}
                          value={draft.widthM ?? ""}
                          disabled={submitting}
                          onChange={(event) =>
                            patchDraft({ widthM: parseInputNumber(event.target.value) })
                          }
                          className={FIELD}
                        />
                      </label>

                      <label className="block">
                        <span className={LABEL}>Room depth (m) — stage to entrance</span>
                        <input
                          type="number"
                          min={3}
                          max={500}
                          step={0.5}
                          value={draft.lengthM ?? ""}
                          disabled={submitting}
                          onChange={(event) =>
                            patchDraft({ lengthM: parseInputNumber(event.target.value) })
                          }
                          className={FIELD}
                        />
                      </label>

                      <label className="block">
                        <span className={LABEL}>Ceiling height (m)</span>
                        <input
                          type="number"
                          min={2.2}
                          max={100}
                          step={0.1}
                          disabled={submitting || draft.openSky === true}
                          value={
                            draft.openSky === true
                              ? draft.ceilingHeightM ?? 4.6
                              : draft.ceilingHeightM ?? ""
                          }
                          onChange={(event) =>
                            patchDraft({ ceilingHeightM: parseInputNumber(event.target.value) })
                          }
                          className={FIELD}
                        />
                      </label>

                      <label className="flex items-center gap-2.5 self-end rounded-xl border border-[#332b20] bg-[#1a1510] px-3 py-2 text-xs text-[#d9cfbd]">
                        <input
                          type="checkbox"
                          checked={draft.openSky === true}
                          disabled={submitting}
                          onChange={(event) => toggleOpenSky(event.target.checked)}
                          className="h-3.5 w-3.5 accent-[#d6b25e]"
                        />
                        Open-sky / open-ground venue
                      </label>

                      <label className="block">
                        <span className={LABEL}>Room outline</span>
                        <select
                          value={draft.shape ?? "rect"}
                          disabled={submitting}
                          onChange={(event) =>
                            patchDraft({ shape: event.target.value as OutlineShape })
                          }
                          className={FIELD}
                        >
                          <option value="rect" className="bg-[#15110d]">Rectangle</option>
                          <option value="l_shape" className="bg-[#15110d]">L-shaped room</option>
                          <option value="custom" className="bg-[#15110d]">Custom outline</option>
                        </select>
                      </label>

                      <label className="block">
                        <span className={LABEL}>Plan detail level</span>
                        <select
                          value={draft.density ?? suggestDensity(draft)}
                          disabled={submitting}
                          onChange={(event) =>
                            patchDraft({ density: event.target.value as PlanDensity })
                          }
                          className={FIELD}
                        >
                          <option value="essential" className="bg-[#15110d]">
                            Essential — core layout
                          </option>
                          <option value="celebration" className="bg-[#15110d]">
                            Celebration — detailed decor &amp; buffers
                          </option>
                          <option value="corporate" className="bg-[#15110d]">
                            Corporate — stage, AV &amp; circulation
                          </option>
                        </select>
                      </label>

                      {draft.shape === "l_shape" ? (
                        <div className="grid grid-cols-2 gap-2">
                          <label className="block">
                            <span className={LABEL}>Cut-out width (m)</span>
                            <input
                              type="number"
                              min={0.5}
                              step={0.5}
                              value={draft.notch?.widthM ?? ""}
                              disabled={submitting}
                              onChange={(event) =>
                                patchDraft({
                                  notch: {
                                    widthM: Number(event.target.value),
                                    depthM: draft.notch?.depthM ?? 0,
                                  },
                                })
                              }
                              className={FIELD}
                            />
                          </label>
                          <label className="block">
                            <span className={LABEL}>Cut-out depth (m)</span>
                            <input
                              type="number"
                              min={0.5}
                              step={0.5}
                              value={draft.notch?.depthM ?? ""}
                              disabled={submitting}
                              onChange={(event) =>
                                patchDraft({
                                  notch: {
                                    widthM: draft.notch?.widthM ?? 0,
                                    depthM: Number(event.target.value),
                                  },
                                })
                              }
                              className={FIELD}
                            />
                          </label>
                        </div>
                      ) : (
                        <div className="flex items-end">
                          <p className="rounded-xl border border-[#2c251c] bg-[#14100c] px-3 py-2 text-[10.5px] leading-snug text-[#8f8069]">
                            {draft.shape === "custom"
                              ? "Starter rectangle boundary created from your room size — refine the dots later in the 2D planner or detailed form."
                              : "Standard rectangle outline."}
                            {usableArea > 0 ? ` Usable area ≈ ${Math.round(usableArea * 10) / 10} m².` : ""}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Must-haves + partners edit rows */}
                    <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                      <div className="rounded-xl border border-[#2c251c] bg-[#14100c] p-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#a4926f]">
                            Must-haves &amp; services
                          </p>
                          <button
                            type="button"
                            onClick={() => jumpToStep("mustHaves")}
                            className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#c9a24f] hover:text-[#f2d593]"
                          >
                            <Pencil className="h-3 w-3" /> Edit
                          </button>
                        </div>
                        <p className="mt-1.5 text-[11px] leading-relaxed text-[#b8aa93]">
                          {(draft.mustHaves && draft.mustHaves.length > 0
                            ? draft.mustHaves.join(", ")
                            : "None selected") + "."}
                        </p>
                        {draft.services && draft.services.length > 0 && (
                          <p className="mt-1 text-[10.5px] leading-relaxed text-[#8f8069]">
                            Services: {draft.services.join(", ")}
                          </p>
                        )}
                      </div>
                      <div className="rounded-xl border border-[#2c251c] bg-[#14100c] p-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#a4926f]">
                            Venues &amp; vendors
                          </p>
                          <button
                            type="button"
                            onClick={() => jumpToStep("partners")}
                            className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#c9a24f] hover:text-[#f2d593]"
                          >
                            <Pencil className="h-3 w-3" /> Edit
                          </button>
                        </div>
                        <p className="mt-1.5 text-[11px] leading-relaxed text-[#b8aa93]">
                          {draft.selectedPartnerNames && draft.selectedPartnerNames.length > 0
                            ? draft.selectedPartnerNames.join(", ")
                            : "No verified partners selected (optional)."}
                        </p>
                      </div>
                    </div>

                    {/* Planning fee + 3D tier */}
                    <div className="mt-3 rounded-xl border border-[#4a3c24] bg-[#16110c] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#d6b25e]">
                            Planning fee · one-time by tier
                          </p>
                          {feeLoading && !fee ? (
                            <p className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-[#b8aa93]">
                              <Loader2 className="h-3 w-3 animate-spin" /> Checking your tier…
                            </p>
                          ) : fee ? (
                            <p className="mt-1 text-[12px] font-semibold text-[#f7f0e2]">
                              {fee.tierLabel} tier · {formatInr(fee.planningFee)}{" "}
                              <span className="font-normal text-[#9c8e79]">
                                one-time{fee.source === "local" ? " (estimated)" : ""}
                              </span>
                            </p>
                          ) : (
                            <p className="mt-1 text-[11px] text-[#b8aa93]">
                              Planning fee is calculated from your event budget.
                            </p>
                          )}
                        </div>
                        <div className="text-right text-[10.5px] text-[#b8aa93]">
                          {fee?.threeDMode === "included" && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#2b4a36] bg-[#12241a] px-2.5 py-1 font-semibold text-[#8fe3b3]">
                              <Box className="h-3 w-3" /> 3D included
                            </span>
                          )}
                          {fee?.threeDMode === "optional" && (
                            <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#4b3c23] bg-[#1c160e] px-2.5 py-1 font-semibold text-[#f2d593]">
                              <input
                                type="checkbox"
                                checked={want3d}
                                onChange={(event) => setWant3d(event.target.checked)}
                                className="h-3 w-3 accent-[#d6b25e]"
                              />
                              Add optional 3D view
                            </label>
                          )}
                          {fee?.threeDMode === "none" && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#3a3024] bg-[#14100c] px-2.5 py-1 font-semibold text-[#b8a98f]">
                              <Box className="h-3 w-3" /> 2D plan only on this tier
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="mt-2 text-[10px] leading-relaxed text-[#8f8069]">
                        2D planning is included on every tier. 3D view: 2D only under ₹2L · optional
                        from ₹2L to ₹5L · included above ₹5L. 3D is always view-only with no exports.
                        {draft.budgetEstimated ? " Budget was estimated by Stud — edit it above for an exact fee." : ""}
                      </p>
                    </div>

                    {draftProblem && (
                      <p className="mt-3 rounded-xl border border-[#5d4a27] bg-[#1c160e] px-3 py-2 text-[10.5px] text-[#e6c27a]">
                        {draftProblem}
                      </p>
                    )}

                    {submitError && submitError !== draftProblem && (
                      <div className="mt-3 rounded-xl border border-[#6b2d34] bg-[#2a1317] px-3 py-2 text-[11px] text-[#ffb4bc]">
                        {submitError}
                      </div>
                    )}

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => void generateOptions()}
                        disabled={optionsBusy || submitting || Boolean(draftProblem)}
                        className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-5 py-2.5 text-sm font-bold text-[#1b1308] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {optionsBusy ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" /> Generating floor plan options…
                          </>
                        ) : options.length > 0 ? (
                          <>
                            <RefreshCw className="h-4 w-4" /> Regenerate 2D options
                          </>
                        ) : (
                          <>
                            Generate 2–3 floor plan options <ArrowRight className="h-4 w-4" />
                          </>
                        )}
                      </button>
                      <a
                        href={joinStudioPath("/plan?mode=form", base)}
                        className="text-[10.5px] font-semibold text-[#c9a24f] underline decoration-[#8c6f36] underline-offset-2 hover:text-[#f2d593]"
                      >
                        Prefer the detailed 5-step form?
                      </a>
                    </div>

                    {optionsError && (
                      <div className="mt-3 rounded-xl border border-[#6b2d34] bg-[#2a1317] px-3 py-2 text-[11px] text-[#ffb4bc]">
                        {optionsError}
                      </div>
                    )}

                    {options.length > 0 && (
                      <div className="mt-4 border-t border-[#2a231a] pt-4">
                        <div className="flex flex-wrap items-end justify-between gap-2">
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#d6b25e]">
                              Pick your 2D floor plan
                            </p>
                            <p className="mt-1 text-[11px] text-[#9c8e79]">
                              {options.length} option{options.length === 1 ? "" : "s"} generated. The
                              selected plan opens in the editable 2D workspace; 3D opens from the
                              same saved plan.
                            </p>
                          </div>
                        </div>
                        <div className="mt-3 grid gap-3 md:grid-cols-3">
                          {options.map((option) => {
                            const selected = option.key === selectedOptionKey;
                            const design = option.design;
                            const errorCount = design.validation?.errorCount ?? 0;
                            const warningCount = design.validation?.warningCount ?? 0;
                            return (
                              <button
                                key={option.key}
                                type="button"
                                onClick={() => setSelectedOptionKey(option.key)}
                                aria-pressed={selected}
                                className={`flex flex-col overflow-hidden rounded-2xl border text-left transition ${
                                  selected
                                    ? "border-[#d6b25e] bg-[#1c160e] shadow-[0_0_0_1px_rgba(214,178,94,0.35)]"
                                    : "border-[#2f281f] bg-[#120f0c] hover:border-[#6b5736]"
                                }`}
                              >
                                <div className="h-36 w-full bg-[#0d0b09] p-1.5">
                                  <PlanCanvas plan={design} interactive={false} showLegend={false} className="h-full w-full" />
                                </div>
                                <div className="flex flex-1 flex-col p-3">
                                  <div className="flex items-start justify-between gap-2">
                                    <p className="text-[11.5px] font-bold text-[#f7f0e2]">{option.label}</p>
                                    <span
                                      className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                                        selected
                                          ? "border-[#d6b25e] bg-[#d6b25e] text-[#1b1308]"
                                          : "border-[#4a3c2b] text-transparent"
                                      }`}
                                    >
                                      <Check className="h-2.5 w-2.5" />
                                    </span>
                                  </div>
                                  <p className="mt-1 text-[10px] leading-relaxed text-[#9c8e79]">
                                    {option.blurb}
                                  </p>
                                  <div className="mt-2 flex flex-wrap gap-1.5 text-[9.5px] text-[#b8aa93]">
                                    <span className="rounded-full border border-[#332b20] bg-[#14100c] px-2 py-0.5">
                                      {design.objects?.length ?? 0} items
                                    </span>
                                    <span className="rounded-full border border-[#332b20] bg-[#14100c] px-2 py-0.5">
                                      {design.seatedCapacity ?? 0} seats
                                    </span>
                                    <span className="rounded-full border border-[#332b20] bg-[#14100c] px-2 py-0.5">
                                      {shortLayoutLabel(design.layoutMode)}
                                    </span>
                                    {errorCount > 0 && (
                                      <span className="rounded-full border border-[#6b2d34] bg-[#2a1317] px-2 py-0.5 text-[#ffb4bc]">
                                        {errorCount} issue{errorCount === 1 ? "" : "s"}
                                      </span>
                                    )}
                                    {warningCount > 0 && (
                                      <span className="rounded-full border border-[#5d4a27] bg-[#221a10] px-2 py-0.5 text-[#e6c27a]">
                                        {warningCount} check{warningCount === 1 ? "" : "s"}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>

                        {selectedOption && (
                          <PlanAdvisorPanel
                            advisor={advisor && advisor.designId === selectedOption.design.designId ? advisor : null}
                            loading={advisorLoading}
                            error={advisorError}
                            unavailable={advisorUnavailable}
                            onRefresh={() => setAdvisorTick((tick) => tick + 1)}
                            onApplySuggestion={(suggestion, resolved) =>
                              void applyAdvisorSuggestion(suggestion, resolved)
                            }
                            applyingId={applyingAdvisorId ?? (optionsBusy ? "busy" : null)}
                            className="mt-4"
                          />
                        )}

                        {selectedOption && (
                          <div className="mt-4 rounded-2xl border border-[#3b3123] bg-[#120f0c] p-3.5">
                            <p className="text-[11px] text-[#b8aa93]">
                              Selected:{" "}
                              <span className="font-semibold text-[#f7f0e2]">{selectedOption.label}</span>
                              {fee ? (
                                <>
                                  {" "}· Planning fee {formatInr(fee.planningFee)} ({fee.tierLabel}, one-time)
                                </>
                              ) : null}
                              {fee?.threeDMode === "none"
                                ? " · 2D only on this tier"
                                : fee?.threeDMode === "included"
                                  ? " · 3D view included"
                                  : threeDAllowed
                                    ? " · optional 3D view added"
                                    : " · 3D view not added"}
                            </p>
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void openSelectedPlan("2d")}
                                disabled={openingKey !== null}
                                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-5 py-2.5 text-sm font-bold text-[#1b1308] transition hover:brightness-105 disabled:opacity-60"
                              >
                                {openingKey === "2d" ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <Pencil className="h-4 w-4" />
                                )}
                                Open selected 2D workspace
                              </button>
                              {fee && fee.threeDMode !== "none" && threeDAllowed && (
                                <button
                                  type="button"
                                  onClick={() => void openSelectedPlan("3d")}
                                  disabled={openingKey !== null}
                                  className="inline-flex items-center gap-2 rounded-xl border border-[#4a3c24] bg-[#1c160e] px-4 py-2.5 text-xs font-bold text-[#f1d189] transition hover:border-[#d6b25e] disabled:opacity-60"
                                >
                                  {openingKey === "3d" ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Box className="h-3.5 w-3.5" />
                                  )}
                                  Open 3D view (view-only)
                                </button>
                              )}
                            </div>
                            {fee?.threeDMode === "optional" && !threeDAllowed && (
                              <p className="mt-2 text-[10px] text-[#8f8069]">
                                Optional 3D is off for this plan. Tick “Add optional 3D view” above
                                to enable it.
                              </p>
                            )}
                            {fee?.threeDMode === "none" && (
                              <p className="mt-2 text-[10px] text-[#8f8069]">
                                3D view is not included for event values under ₹2L — your 2D plan and
                                all 2D exports are included.
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div />
            </div>

            {step !== "review" && step !== "partners" ? (
              <div className="border-t border-[#2a231a] bg-[#120f0c] p-3 sm:p-4">
                {step === "date" && (
                  <div className="mb-3 flex flex-wrap items-end gap-2 rounded-xl border border-[#2f281f] bg-[#15110d] p-2.5">
                    <label className="min-w-[160px] flex-1">
                      <span className={LABEL}>Pick a date</span>
                      <input
                        type="date"
                        value={dateInput}
                        min={toIsoDate(new Date())}
                        onChange={(event) => setDateInput(event.target.value)}
                        className={FIELD}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={!dateInput}
                      onClick={() => chooseDate(dateInput)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-4 py-2.5 text-xs font-bold text-[#1b1308] transition hover:brightness-105 disabled:opacity-45"
                    >
                      <CalendarDays className="h-3.5 w-3.5" /> Use this date
                    </button>
                  </div>
                )}

                <div className="mb-3 flex flex-wrap gap-1.5">
                  {step === "photos" && (
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      disabled={thinking || submitting || photoItems.length >= MAX_VENUE_PHOTOS}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#4d3d22] bg-[#221a10] px-3 py-1.5 text-[11px] font-semibold text-[#e6c37c] transition hover:border-[#c9a24f] disabled:opacity-45"
                    >
                      <ImagePlus className="h-3.5 w-3.5" /> Add reference photos
                    </button>
                  )}
                  {quickChips.map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={chip.onClick}
                      disabled={thinking || submitting}
                      title={chip.hint}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition disabled:opacity-45 ${
                        chip.primary
                          ? "border-[#d6b25e] bg-[#2a2012] text-[#f6e7c4] hover:border-[#e4bf72]"
                          : "border-[#3a3024] bg-[#19140f] text-[#d0c2aa] hover:border-[#c9a24f] hover:text-white"
                      }`}
                    >
                      {chip.icon}
                      {chip.label}
                    </button>
                  ))}
                </div>

                {step === "photos" && photoError && (
                  <p className="mb-2 text-[11px] text-[#ffb4bc]">{photoError}</p>
                )}

                {step === "photos" && photoItems.length > 0 && (
                  <div className="mb-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
                    {photoItems.map((item, index) => (
                      <div
                        key={`${item.file.name}-${index}`}
                        className="relative overflow-hidden rounded-lg border border-[#3a3024] bg-[#0f0c09]"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={item.url} alt={item.file.name} className="h-14 w-full object-cover" />
                        <button
                          type="button"
                          onClick={() => removePhotoAt(index)}
                          aria-label={`Remove ${item.file.name}`}
                          className="absolute right-0.5 top-0.5 rounded-full bg-black/70 p-0.5 text-white hover:bg-black"
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={handleSend} className="flex items-end gap-2">
                  <input
                    type="text"
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    disabled={thinking || submitting}
                    maxLength={600}
                    placeholder={placeholderForStep(step)}
                    aria-label="Message Stud"
                    className="min-w-0 flex-1 rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3.5 py-2.5 text-xs text-[#f4eee2] outline-none placeholder:text-[#6d6150] focus:border-[#c9a24f] disabled:opacity-50"
                  />
                  <button
                    type="submit"
                    disabled={!input.trim() || thinking || submitting}
                    aria-label="Send message to Stud"
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#4d3d22] bg-[#221a10] text-[#e6c37c] transition hover:border-[#c9a24f] disabled:opacity-40"
                  >
                    {thinking ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                  </button>
                </form>
                <p className="mt-2 text-[10px] leading-snug text-[#7d705e]">
                  Stud uses your answers and the Eventalogy planner helper when available. Steps
                  already answered are skipped automatically. Nothing is saved until you generate
                  plan options.
                </p>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2a231a] bg-[#120f0c] px-4 py-3 text-[11px] text-[#8f8069]">
                <span>
                  {step === "review"
                    ? "Edit any field above, or restart the chat."
                    : "Select suggested partners, add your own contacts, or continue."}
                </span>
                <button
                  type="button"
                  onClick={resetChat}
                  disabled={submitting || optionsBusy}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#3a3024] px-3 py-1.5 text-[11px] font-semibold text-[#d0c2aa] transition hover:border-[#c9a24f] disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Start over
                </button>
              </div>
            )}
          </div>

          <input
            ref={photoInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            onChange={(event) => addPhotoFiles(event.target.files)}
          />

          <p className="mx-auto mt-4 max-w-3xl px-2 text-center text-[10.5px] leading-relaxed text-[#7d705e]">
            Preliminary planning visual only — verify dimensions, exits and safety on site. 2D
            workspace is editable; 3D view is view-only with no exports. Prefer steps? Use the{" "}
            <a
              href={joinStudioPath("/plan?mode=form", base)}
              className="font-semibold text-[#c9a24f] underline decoration-[#8c6f36] underline-offset-2 hover:text-[#f2d593]"
            >
              detailed 5-step form
            </a>
            .
          </p>
        </main>
      </div>
    </div>
  );
}

function suggestEventValueForDraft(d: BriefDraft): number {
  const guests = Math.max(20, d.guestCount || 120);
  const eventType = d.eventType;
  if (eventType === "corporate_conference") return Math.max(150000, Math.round((guests * 2200) / 50000) * 50000);
  if (eventType === "birthday") return Math.max(80000, Math.round((guests * 1400) / 25000) * 25000);
  if (eventType === "concert_festival") return Math.max(200000, Math.round((guests * 1100) / 50000) * 50000);
  if (eventType === "campus_event") return Math.max(150000, Math.round((guests * 900) / 50000) * 50000);
  return Math.max(250000, Math.round((guests * 3200) / 50000) * 50000);
}

function suggestDimensionsForDraft(d: BriefDraft): { widthM: number; lengthM: number } {
  const guests = Math.max(20, d.guestCount || 150);
  const perGuest: Record<string, number> = {
    banquet: 2.1,
    cabaret: 1.7,
    cocktail: 1.1,
    theatre: 0.85,
    classroom: 1.5,
    standing: 0.8,
  };
  const base = perGuest[d.layoutMode || "banquet"] || 1.6;
  const openSky = d.openSky === true || d.venueKind === "open_ground";
  const area = Math.max(80, guests * base * (openSky ? 1.35 : 1.25));
  const ratio = openSky ? 1.4 : 1.45;
  const width = Math.max(12, Math.min(120, Math.sqrt(area * ratio)));
  const length = Math.max(10, Math.min(120, area / width));
  const round = (n: number) => Math.round(n * 2) / 2;
  return { widthM: round(width), lengthM: round(length) };
}
