"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Cake,
  Gem,
  GraduationCap,
  ImagePlus,
  Loader2,
  Music,
  RotateCcw,
  Send,
  Sparkles,
  Trees,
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
import {
  BRIEF_STEP_ORDER,
  applyBriefText,
  buildCreatePlanInput,
  defaultNotch,
  eventTypeLabel,
  isStepSatisfied,
  mergeHelpUpdates,
  nextStepAfter,
  normalizeBriefDraft,
  questionForStep,
  retryPrompt,
  shortLayoutLabel,
  usableAreaForDraft,
  validNumber,
  validateDraft,
  type BriefDraft,
  type BriefStep,
  type OutlineShape,
} from "./chatBrief";
import { useStudioSession } from "./StudioSession";
import { joinStudioPath, studioHref, useStudioBase } from "./studioPaths";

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

const MAX_VENUE_PHOTOS = 8;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

const FIELD =
  "w-full rounded-xl border border-[#3d3325] bg-[#0f0c09] px-3 py-2 text-xs text-[#f4eee2] outline-none placeholder:text-[#6c6151] focus:border-[#c9a24f] disabled:cursor-not-allowed disabled:opacity-50";
const LABEL = "mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[#9c8e79]";

const STEP_LABELS: Record<BriefStep, string> = {
  eventType: "Event",
  title: "Title",
  guests: "Guests",
  layout: "Seating",
  dimensions: "Room size",
  ceiling: "Ceiling",
  shape: "Outline",
  photos: "Photos",
  review: "Review",
};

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

function placeholderForStep(step: BriefStep): string {
  switch (step) {
    case "eventType":
      return "Or type your event type…";
    case "title":
      return "Type a plan title…";
    case "guests":
      return "Type number of guests…";
    case "layout":
      return "Pick a style or type it…";
    case "dimensions":
      return "e.g. 24 × 16 m";
    case "ceiling":
      return "e.g. Indoor, 6m ceiling — or open sky";
    case "shape":
      return "Rectangle, L-shaped or custom…";
    case "photos":
      return "Or type skip to continue";
    case "review":
      return "";
  }
}

function welcomeMessages(): ChatItem[] {
  return [{ id: "welcome", role: "assistant", text: questionForStep("eventType", {}) }];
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
  }, [messages, step, thinking, photoItems.length, submitError]);

  const goToNextStep = useCallback(
    (fromStep: BriefStep, nextDraft: BriefDraft, note?: string) => {
      const next = nextStepAfter(fromStep, nextDraft);
      setStep(next);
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
    const next = normalizeBriefDraft({ ...draft, ...patch });
    setDraft(next);
    setSubmitError(null);
    setInput("");
    goToNextStep(fromStep, next, note);
  };

  const chooseEventType = (id: EventTypeId, label: string) =>
    submitPatch("eventType", { eventType: id }, label);
  const chooseTitle = (title: string) => submitPatch("title", { title }, title);
  const chooseGuests = (count: number) =>
    submitPatch("guests", { guestCount: count }, `${count} guests`);
  const chooseLayout = (value: string, label: string) =>
    submitPatch("layout", { layoutMode: value }, label.replace(" — ", " · "));
  const chooseDimensions = (widthM: number, lengthM: number) =>
    submitPatch("dimensions", { widthM, lengthM }, `${widthM} × ${lengthM} m`);
  const chooseCeiling = (openSky: boolean, ceilingHeightM?: number) => {
    const patch: Partial<BriefDraft> = openSky
      ? { openSky: true }
      : { openSky: false, ceilingHeightM };
    const text = openSky ? "Open-sky venue" : `Indoor · ${ceilingHeightM}m ceiling`;
    submitPatch("ceiling", patch, text);
  };
  const chooseShape = (shape: OutlineShape, label: string) =>
    submitPatch("shape", { shape }, label);

  const finishPhotos = (userText: string) => {
    appendMessage("user", userText);
    setStep("review");
    setSubmitError(null);
    appendMessage("assistant", questionForStep("review", draft));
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
    if (!text || thinking || submitting || step === "review") return;
    setInput("");
    appendMessage("user", text);
    setSubmitError(null);

    if (step === "photos") {
      if (/^(skip|no|none|continue|done|next|ok(?:ay)?)\b/i.test(text)) {
        setStep("review");
        appendMessage("assistant", questionForStep("review", draft));
      } else {
        appendMessage("assistant", retryPrompt("photos", draft));
      }
      return;
    }

    const result = applyBriefText(step, text, draft);
    if (result.changed) {
      setDraft(result.draft);
      if (result.resolvedCurrent) {
        const nextStep = nextStepAfter(step, result.draft);
        setStep(nextStep);
        appendMessage("assistant", questionForStep(nextStep, result.draft));
        return;
      }
      if (step === "ceiling") {
        appendMessage("assistant", questionForStep("ceiling", result.draft));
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
            setDraft(merged.draft);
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
      return next;
    });
    setSubmitError(null);
  };

  const toggleOpenSky = (checked: boolean) => {
    patchDraft(
      checked
        ? { openSky: true }
        : { openSky: false, ceilingHeightM: draft.ceilingHeightM ?? 6 }
    );
  };

  const createPlan = async () => {
    if (submitting) return;
    const normalized = normalizeBriefDraft(draft);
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
    setSubmitting(true);
    setSubmitError(null);
    try {
      const token = await getIdTokenSafe(user);
      const input = buildCreatePlanInput(normalized);
      const created = await generateDesign(token, input);
      if (!created.designId) {
        throw new Error("The plan was created but no design id was returned.");
      }
      for (const item of photoItemsRef.current) {
        try {
          await uploadVenuePhoto(token, created.designId, item.file);
        } catch {
          // Reference photos are optional; continue even if one upload fails.
        }
      }
      window.location.assign(
        studioHref(`/workspace?designId=${encodeURIComponent(created.designId)}`)
      );
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : "Could not create this plan. Try again."
      );
      setSubmitting(false);
    }
  };

  const summaryPills: string[] = [];
  if (draft.eventType) summaryPills.push(eventTypeLabel(draft.eventType));
  if (draft.title?.trim()) summaryPills.push(`“${draft.title.trim()}”`);
  if (draft.guestCount) summaryPills.push(`${draft.guestCount} guests`);
  if (draft.layoutMode) summaryPills.push(shortLayoutLabel(draft.layoutMode));
  if (draft.widthM && draft.lengthM) summaryPills.push(`${draft.widthM} × ${draft.lengthM} m`);
  if (draft.widthM && draft.lengthM && draft.openSky !== undefined) {
    summaryPills.push(draft.openSky ? "Open sky" : `Ceiling ${draft.ceilingHeightM ?? "—"}m`);
  }
  if (draft.shape) {
    summaryPills.push(
      draft.shape === "rect" ? "Rectangle" : draft.shape === "l_shape" ? "L-shaped" : "Custom outline"
    );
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
    if (step === "guests") {
      const activeType: EventTypeId = draft.eventType || "wedding";
      return (GUEST_SUGGESTIONS[activeType] || [100]).map((count) => ({
        id: String(count),
        label: `${count} guests`,
        onClick: () => chooseGuests(count),
      }));
    }
    if (step === "layout") {
      return LAYOUT_OPTIONS.map((option) => ({
        id: option.value,
        label: option.label.replace(" — ", " · "),
        onClick: () => chooseLayout(option.value, option.label),
      }));
    }
    if (step === "dimensions") {
      const activeType = draft.eventType;
      const fromPresets = EVENT_PRESETS.filter(
        (preset) => preset.eventType === activeType
      ).slice(0, 3);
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
      return pairs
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
    }
    if (step === "ceiling") {
      return [
        {
          id: "indoor-7.5",
          label: "Indoor · 7.5m ceiling",
          onClick: () => chooseCeiling(false, 7.5),
        },
        {
          id: "indoor-5",
          label: "Indoor · 5m ceiling",
          onClick: () => chooseCeiling(false, 5),
        },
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

  const progressIndex = step === "review" ? 8 : BRIEF_STEP_ORDER.indexOf(step);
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
                    Chat with Stud, check your brief, then open the 2D planner.
                  </p>
                </div>
                <span className="rounded-full border border-[#3a3024] bg-[#14100c] px-2.5 py-1 text-[10px] font-semibold text-[#b7a583]">
                  {step === "review" ? "Review" : `Step ${progressIndex + 1} of 8`}
                </span>
              </div>

              <div className="mt-3 flex items-center gap-1" aria-label="Planner progress">
                {BRIEF_STEP_ORDER.slice(0, -1).map((item, index) => (
                  <span
                    key={item}
                    title={STEP_LABELS[item]}
                    className={`h-1.5 flex-1 rounded-full transition ${
                      index < progressIndex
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

              {step === "review" && (
                <div className="flex justify-start">
                  <div className="ml-0 w-full rounded-2xl border border-[#4a3c24] bg-[#110e0b] p-4 shadow-[0_18px_50px_-30px_rgba(0,0,0,0.9)] sm:ml-9">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#d6b25e]">
                          Editable plan brief
                        </p>
                        <h2 className="mt-1 text-sm font-bold text-[#f7f0e2]">
                          Check and fine-tune before creating
                        </h2>
                      </div>
                      <span className="rounded-full border border-[#3a3024] bg-[#17120e] px-2 py-0.5 text-[9.5px] text-[#b7a583]">
                        2D next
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
                        Open-sky venue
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

                      <div className="sm:col-span-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className={LABEL}>Reference photos (optional)</p>
                            <p className="text-[10px] text-[#8f8069]">
                              {photoItems.length}/{MAX_VENUE_PHOTOS} added · JPEG, PNG or WebP under 5 MB.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => photoInputRef.current?.click()}
                            disabled={submitting || photoItems.length >= MAX_VENUE_PHOTOS}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#4d3d22] bg-[#221a10] px-3 py-1.5 text-[11px] font-semibold text-[#e6c37c] transition hover:border-[#c9a24f] disabled:opacity-50"
                          >
                            <ImagePlus className="h-3.5 w-3.5" /> Add photos
                          </button>
                        </div>
                        {photoError && <p className="mt-1.5 text-[10.5px] text-[#ffb4bc]">{photoError}</p>}
                        {photoItems.length > 0 ? (
                          <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
                            {photoItems.map((item, index) => (
                              <div
                                key={`${item.file.name}-${index}`}
                                className="group relative overflow-hidden rounded-xl border border-[#3a3024] bg-[#0f0c09]"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={item.url}
                                  alt={item.file.name}
                                  className="h-16 w-full object-cover"
                                />
                                <button
                                  type="button"
                                  onClick={() => removePhotoAt(index)}
                                  aria-label={`Remove ${item.file.name}`}
                                  className="absolute right-1 top-1 rounded-full bg-black/70 p-0.5 text-white transition hover:bg-black"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="mt-2 rounded-xl border border-dashed border-[#3a3024] bg-[#0f0c09] px-3 py-2.5 text-[11px] text-[#8f8069]">
                            No photos added — optional. You can skip and add them later.
                          </p>
                        )}
                      </div>
                    </div>

                    {usableArea > 0 && draft.shape === "l_shape" && (
                      <p className="mt-2 text-[10px] text-[#8f8069]">
                        Usable area ≈ {Math.round(usableArea * 10) / 10} m².
                      </p>
                    )}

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
                        onClick={() => void createPlan()}
                        disabled={submitting}
                        className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#e2bd6c] to-[#c99a41] px-5 py-2.5 text-sm font-bold text-[#1b1308] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {submitting ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" /> Creating plan…
                          </>
                        ) : (
                          <>
                            Create 2D plan <ArrowRight className="h-4 w-4" />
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
                  </div>
                </div>
              )}

              <div />
            </div>

            {step !== "review" ? (
              <div className="border-t border-[#2a231a] bg-[#120f0c] p-3 sm:p-4">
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
                  Stud uses your answers and the Eventalogy planner helper when available. Nothing is saved
                  until you press Create 2D plan.
                </p>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2a231a] bg-[#120f0c] px-4 py-3 text-[11px] text-[#8f8069]">
                <span>Edit the brief card above anytime, or restart the chat.</span>
                <button
                  type="button"
                  onClick={resetChat}
                  disabled={submitting}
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
            Preliminary planning visual only — verify dimensions, exits and safety on site. Prefer steps? Use
            the{" "}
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
