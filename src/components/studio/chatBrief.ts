import type { PlannerHelpUpdates } from "@/components/wedding3d/api";
import {
  EVENT_TYPE_OPTIONS,
  LAYOUT_OPTIONS,
  type EventTypeId,
} from "@/components/wedding3d/presets";
import type { CreatePlanInput } from "@/components/wedding3d/types";

export type OutlineShape = "rect" | "l_shape" | "custom";

export type BriefStep =
  | "eventType"
  | "title"
  | "guests"
  | "layout"
  | "dimensions"
  | "ceiling"
  | "shape"
  | "photos"
  | "review";

export const BRIEF_STEP_ORDER: BriefStep[] = [
  "eventType",
  "title",
  "guests",
  "layout",
  "dimensions",
  "ceiling",
  "shape",
  "photos",
  "review",
];

export interface BriefDraft {
  eventType?: EventTypeId;
  title?: string;
  guestCount?: number;
  layoutMode?: string;
  widthM?: number;
  lengthM?: number;
  ceilingHeightM?: number;
  openSky?: boolean;
  shape?: OutlineShape;
  notch?: { widthM: number; depthM: number };
}

export function validNumber(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

export function eventTypeLabel(id: EventTypeId | string | undefined): string {
  return EVENT_TYPE_OPTIONS.find((option) => option.id === id)?.label || "Event";
}

export function layoutLabel(value: string | undefined): string {
  return LAYOUT_OPTIONS.find((option) => option.value === value)?.label || "Seating style";
}

export function shortLayoutLabel(value: string | undefined): string {
  const label = layoutLabel(value);
  return label.split(" — ")[0];
}

export function defaultNotch(widthM: number, lengthM: number): { widthM: number; depthM: number } {
  const cut = (span: number) => {
    const preferred = Math.round(span * 0.25 * 2) / 2;
    return Math.max(1, preferred);
  };
  return { widthM: cut(widthM || 28), depthM: cut(lengthM || 18) };
}

export function normalizeBriefDraft(draft: BriefDraft): BriefDraft {
  const next: BriefDraft = { ...draft };
  if (next.title !== undefined) {
    const trimmed = next.title.trim().slice(0, 120);
    next.title = trimmed || undefined;
  }
  if (next.shape === "l_shape") {
    const w = validNumber(next.widthM, 3, 500) ? next.widthM : 28;
    const l = validNumber(next.lengthM, 3, 500) ? next.lengthM : 18;
    if (!next.notch || !(Number(next.notch.widthM) > 0) || !(Number(next.notch.depthM) > 0)) {
      next.notch = defaultNotch(w, l);
    }
  }
  return next;
}

export function isStepSatisfied(step: BriefStep, draft: BriefDraft): boolean {
  switch (step) {
    case "eventType":
      return EVENT_TYPE_OPTIONS.some((option) => option.id === draft.eventType);
    case "title":
      return Boolean(draft.title && draft.title.trim());
    case "guests":
      return validNumber(draft.guestCount, 1, 100000);
    case "layout":
      return LAYOUT_OPTIONS.some((option) => option.value === draft.layoutMode);
    case "dimensions":
      return validNumber(draft.widthM, 3, 500) && validNumber(draft.lengthM, 3, 500);
    case "ceiling":
      return (
        draft.openSky === true ||
        (draft.openSky === false && validNumber(draft.ceilingHeightM, 0.1, 100))
      );
    case "shape":
      return draft.shape === "rect" || draft.shape === "l_shape" || draft.shape === "custom";
    case "photos":
      return false;
    case "review":
      return true;
  }
}

/** Next step after `step`, skipping fields that a free-text brief already filled. */
export function nextStepAfter(step: BriefStep, draft: BriefDraft): BriefStep {
  const index = BRIEF_STEP_ORDER.indexOf(step);
  for (let i = index + 1; i < BRIEF_STEP_ORDER.length; i += 1) {
    const candidate = BRIEF_STEP_ORDER[i];
    if (candidate === "photos" || candidate === "review") return candidate;
    if (!isStepSatisfied(candidate, draft)) return candidate;
  }
  return "review";
}

export function questionForStep(step: BriefStep, draft: BriefDraft): string {
  switch (step) {
    case "eventType":
      return "Hi, I'm Stud — your Eventalogy planning assistant. What kind of event are we planning?";
    case "title":
      return `Great — a ${eventTypeLabel(draft.eventType)}. What should we call this plan?`;
    case "guests":
      return `How many guests are you expecting${draft.title ? ` for “${draft.title}”` : ""}?`;
    case "layout":
      return "How should guests be seated or arranged?";
    case "dimensions":
      return "How big is the room? Share width × depth in metres — for example 24 × 16 m.";
    case "ceiling":
      if (draft.openSky === false) {
        return "Got it — indoor. What's the ceiling height in metres?";
      }
      return "Is this an indoor room or an open-sky venue? If indoor, include the ceiling height too.";
    case "shape":
      return "What's the room outline like — a rectangle, an L-shaped room, or a custom outline?";
    case "photos": {
      const notes: string[] = [];
      if (draft.shape === "l_shape" && draft.notch) {
        notes.push(
          `L-shape it is — I'll use a ${draft.notch.widthM}m × ${draft.notch.depthM}m corner cut-out (editable in the summary).`
        );
      }
      if (draft.shape === "custom") {
        notes.push(
          "Custom outline selected — I'll start with a rectangle boundary from your room size, ready to refine later."
        );
      }
      const photosPrompt =
        "Want to add any venue or reference photos? This is optional — up to 8 photos, JPEG/PNG/WebP under 5 MB each.";
      return notes.length > 0 ? `${notes.join(" ")}\n\n${photosPrompt}` : photosPrompt;
    }
    case "review":
      return 'Your brief is ready. Check the editable summary card below — tweak anything and press "Create 2D plan" to open your 2D Workspace.';
  }
}

export function retryPrompt(step: BriefStep, draft: BriefDraft): string {
  switch (step) {
    case "eventType":
      return "I didn't catch the event type. Pick one below, or type wedding, corporate, birthday, concert or campus.";
    case "title":
      return "Type a short name for this plan, like “Our Wedding”.";
    case "guests":
      return "Tell me the guest count as a number, like 150.";
    case "layout":
      return "Choose a seating style below, or type banquet, cabaret, cocktail, theatre, classroom or standing.";
    case "dimensions":
      return "Share two numbers for width × depth in metres, like 24 × 16.";
    case "ceiling":
      return "Tell me the ceiling height in metres (like 6m), or choose open-sky below.";
    case "shape":
      return "Choose rectangle, L-shaped room or custom outline below.";
    case "photos":
      return "Use Add reference photos, or press Skip to continue.";
    case "review":
      return questionForStep("review", draft);
  }
}

function cleanTitle(raw: string): string | undefined {
  let value = raw
    .replace(/^\s*(?:title|name|call it|call this)\s*[:=-]\s*/i, "")
    .replace(/^\s*call (?:it|this)\s+/i, "")
    .replace(/^\s*["“'‘]+|["”'’]+\s*$/g, "")
    .replace(/[.!?,;:]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (value.length > 120) value = value.slice(0, 120).trim();
  return value || undefined;
}

function detectTitle(text: string): string | undefined {
  const quoted = /(?:called|named|titled)\s+["“'‘]([^"”'’]{2,120})["”'’]/i.exec(text);
  if (quoted) return cleanTitle(quoted[1]);
  const bare = /(?:called|named|titled)\s+([^,.;]{2,60})/i.exec(text);
  if (bare) return cleanTitle(bare[1]);
  return undefined;
}

function detectEventType(text: string): EventTypeId | undefined {
  const t = text.toLowerCase();
  if (/\bwedding\b|\bshaadi\b|\bshadi\b|\bvivah\b/.test(t)) return "wedding";
  if (/\bcorporate\b|\bconference\b|\bsummit\b|\bproduct launch\b|\bworkshop\b|\bbusiness\b|\bcompany\b/.test(t)) {
    return "corporate_conference";
  }
  if (/\bbirthday\b/.test(t)) return "birthday";
  if (/\bconcert\b|\bfestival\b|\bgig\b|\bmusic\b/.test(t)) return "concert_festival";
  if (/\bcampus\b|\bcollege\b|\bconvocation\b|\buniversity\b|\bschool\b/.test(t)) return "campus_event";
  return undefined;
}

function detectLayout(text: string): string | undefined {
  const t = text.toLowerCase();
  if (/\bcabaret\b/.test(t)) return "cabaret";
  if (/\bcocktail\b|\bhighboys?\b/.test(t)) return "cocktail";
  if (/\bclassroom\b/.test(t)) return "classroom";
  if (/\btheatre\b|\btheater\b|\bchair rows?\b|\bauditorium\b/.test(t)) return "theatre";
  if (/\bbanquet\b|\bround tables?\b/.test(t)) return "banquet";
  if (/\bstanding\b|\bgeneral admission\b/.test(t)) return "standing";
  return undefined;
}

function detectShape(text: string): OutlineShape | undefined {
  const t = text.toLowerCase();
  if (/\bcustom\b|\bdot[\s-]?to[\s-]?dot\b|\bpolygon\b|\birregular\b|\bmultiple (?:halls?|spaces?)\b/.test(t)) {
    return "custom";
  }
  if (/\bl[\s-]?shap(?:e|ed)?\b/.test(t)) return "l_shape";
  if (/\brect(?:angle|angular)?\b/.test(t)) return "rect";
  return undefined;
}

function detectOpenSky(text: string): boolean | undefined {
  const t = text.toLowerCase();
  if (/\bopen[\s-]?sky\b|\bopen[\s-]?air\b|\boutdoors?\b|\bopen ground\b|\bopen lawn\b|\bterrace\b|\blawn\b|\bgarden\b/.test(t)) {
    return true;
  }
  if (/\bindoors?\b|\binside\b|\bclosed hall\b|\bbanquet hall\b/.test(t)) return false;
  return undefined;
}

function firstNumberInRange(text: string, min: number, max: number): number | undefined {
  const matches = text.match(/\d+(?:\.\d+)?/g);
  if (!matches) return undefined;
  for (const match of matches) {
    const value = Number(match);
    if (Number.isFinite(value) && value >= min && value <= max) return value;
  }
  return undefined;
}

function detectGuests(text: string): number | undefined {
  const t = text.toLowerCase();
  const forward =
    /(\d[\d,]*)\s*[- ]?\s*(?:guests?|people|pax|attendees?|persons?|seats?|standing)\b/.exec(t) ||
    /(?:guests?|people|pax|attendees?|persons?|seats?)\s*(?:of|is|are|:|=)?\s*(\d[\d,]*)/.exec(t);
  if (!forward) return undefined;
  const value = Number(forward[1].replace(/,/g, ""));
  return validNumber(value, 1, 100000) ? value : undefined;
}

function detectDimensions(text: string): { widthM: number; lengthM: number } | undefined {
  const t = text.toLowerCase();
  const pair =
    /(\d+(?:\.\d+)?)\s*(?:m|metres?|meters?)?\s*(?:x|×|by|\*)\s*(\d+(?:\.\d+)?)\s*(?:m|metres?|meters?)?/.exec(
      t
    );
  if (pair) {
    const widthM = Number(pair[1]);
    const lengthM = Number(pair[2]);
    if (validNumber(widthM, 3, 500) && validNumber(lengthM, 3, 500)) {
      return { widthM, lengthM };
    }
  }
  const widthMatch = /(?:width|wide)\s*(?:of|is|:|=)?\s*(\d+(?:\.\d+)?)\s*(?:m|metres?|meters?)?/.exec(t);
  const lengthMatch = /(?:length|long|depth|deep)\s*(?:of|is|:|=)?\s*(\d+(?:\.\d+)?)\s*(?:m|metres?|meters?)?/.exec(t);
  if (widthMatch && lengthMatch) {
    const widthM = Number(widthMatch[1]);
    const lengthM = Number(lengthMatch[1]);
    if (validNumber(widthM, 3, 500) && validNumber(lengthM, 3, 500)) {
      return { widthM, lengthM };
    }
  }
  return undefined;
}

function fallbackDimensions(text: string): { widthM: number; lengthM: number } | undefined {
  const nums = (text.match(/\d+(?:\.\d+)?/g) || [])
    .map((entry) => Number(entry))
    .filter((value) => validNumber(value, 3, 500));
  if (nums.length >= 2) return { widthM: nums[0], lengthM: nums[1] };
  return undefined;
}

function detectCeiling(text: string): number | undefined {
  const t = text.toLowerCase();
  const patterns = [
    /(\d+(?:\.\d+)?)\s*(?:m|metres?|meters?)?\s*(?:ceiling|high|height)/,
    /(?:ceiling|height)\s*(?:of|is|:|=)?\s*(\d+(?:\.\d+)?)\s*(?:m|metres?|meters?)?/,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(t);
    if (!match) continue;
    const value = Number(match[1]);
    if (validNumber(value, 0.1, 100)) return value;
  }
  return undefined;
}

export interface ApplyTextResult {
  draft: BriefDraft;
  changed: boolean;
  resolvedCurrent: boolean;
}

export function applyBriefText(step: BriefStep, rawText: string, current: BriefDraft): ApplyTextResult {
  const text = rawText.replace(/\s+/g, " ").trim();
  if (!text) return { draft: current, changed: false, resolvedCurrent: false };
  const next: BriefDraft = { ...current };
  let changed = false;

  const set = <K extends keyof BriefDraft>(key: K, value: BriefDraft[K] | undefined) => {
    if (value === undefined) return;
    if (next[key] === value) return;
    next[key] = value;
    changed = true;
  };

  if (step === "title") {
    const title = cleanTitle(text);
    if (title) set("title", title);
  } else if (!next.title) {
    const title = detectTitle(text);
    if (title) set("title", title);
  }

  const detectedType = detectEventType(text);
  if (detectedType && (step === "eventType" || !next.eventType)) {
    set("eventType", detectedType);
  }

  const detectedGuests =
    detectGuests(text) ?? (step === "guests" ? firstNumberInRange(text, 1, 100000) : undefined);
  if (detectedGuests !== undefined && (step === "guests" || next.guestCount === undefined)) {
    set("guestCount", Math.round(detectedGuests));
  }

  const detectedLayout = detectLayout(text);
  if (detectedLayout && (step === "layout" || !next.layoutMode)) {
    set("layoutMode", detectedLayout);
  }

  let dimensions = detectDimensions(text);
  if (!dimensions && step === "dimensions") dimensions = fallbackDimensions(text);
  if (
    dimensions &&
    (step === "dimensions" || (next.widthM === undefined && next.lengthM === undefined))
  ) {
    if (dimensions.widthM !== next.widthM) set("widthM", dimensions.widthM);
    if (dimensions.lengthM !== next.lengthM) set("lengthM", dimensions.lengthM);
    if (next.shape === "l_shape") {
      next.notch = defaultNotch(dimensions.widthM, dimensions.lengthM);
      changed = true;
    }
  }

  if (step !== "title") {
    const sky = detectOpenSky(text);
    const ceiling =
      detectCeiling(text) ?? (step === "ceiling" ? firstNumberInRange(text, 0.1, 100) : undefined);
    if (sky !== undefined && (step === "ceiling" || next.openSky === undefined)) {
      set("openSky", sky);
    }
    if (ceiling !== undefined && (step === "ceiling" || next.ceilingHeightM === undefined)) {
      if (next.openSky === undefined) set("openSky", false);
      if (next.openSky !== true) set("ceilingHeightM", ceiling);
    }
  }

  if (step === "shape" || !next.shape) {
    const shape = detectShape(text);
    if (shape) {
      set("shape", shape);
      if (shape === "l_shape" && !next.notch) {
        next.notch = defaultNotch(next.widthM ?? 28, next.lengthM ?? 18);
        changed = true;
      }
    }
  }

  const normalized = normalizeBriefDraft(next);
  const draftChanged = changed || JSON.stringify(normalized) !== JSON.stringify(current);
  const resolvedCurrent = isStepSatisfied(step, normalized);
  return { draft: normalized, changed: draftChanged, resolvedCurrent };
}

export function mergeHelpUpdates(
  draft: BriefDraft,
  updates: PlannerHelpUpdates | null | undefined,
  step: BriefStep
): { draft: BriefDraft; changed: boolean } {
  if (!updates) return { draft, changed: false };
  const next: BriefDraft = { ...draft };
  let changed = false;

  const stepKeys: Record<BriefStep, string[]> = {
    eventType: ["eventType"],
    title: ["title"],
    guests: ["guestCount"],
    layout: ["layoutMode"],
    dimensions: ["widthM", "lengthM"],
    ceiling: ["openSky", "ceilingHeightM"],
    shape: ["shape"],
    photos: [],
    review: [],
  };
  const allow = (key: keyof BriefDraft) =>
    stepKeys[step].includes(key) || next[key] === undefined;

  const set = <K extends keyof BriefDraft>(key: K, value: BriefDraft[K] | undefined) => {
    if (value === undefined || !allow(key)) return;
    if (next[key] === value) return;
    next[key] = value;
    changed = true;
  };

  if (typeof updates.title === "string" && updates.title.trim()) {
    set("title", cleanTitle(updates.title));
  }
  if (updates.eventType && EVENT_TYPE_OPTIONS.some((option) => option.id === updates.eventType)) {
    set("eventType", updates.eventType as EventTypeId);
  }
  if (validNumber(updates.guestCount, 1, 100000)) {
    set("guestCount", Math.round(updates.guestCount));
  }
  if (updates.layoutMode && LAYOUT_OPTIONS.some((option) => option.value === updates.layoutMode)) {
    set("layoutMode", updates.layoutMode);
  }
  if (validNumber(updates.widthM, 3, 500)) set("widthM", updates.widthM);
  if (validNumber(updates.lengthM, 3, 500)) set("lengthM", updates.lengthM);
  if (typeof updates.openSky === "boolean") set("openSky", updates.openSky);
  if (validNumber(updates.ceilingHeightM, 0.1, 100)) {
    set("ceilingHeightM", updates.ceilingHeightM);
  }

  return { draft: normalizeBriefDraft(next), changed };
}

export function validateDraft(draft: BriefDraft): string | null {
  if (!draft.title || !draft.title.trim()) return "Give this plan a short title.";
  if (!EVENT_TYPE_OPTIONS.some((option) => option.id === draft.eventType)) {
    return "Choose an event type.";
  }
  if (!validNumber(draft.guestCount, 1, 100000)) return "Guests must be between 1 and 100,000.";
  if (!LAYOUT_OPTIONS.some((option) => option.value === draft.layoutMode)) {
    return "Choose a layout style.";
  }
  if (!validNumber(draft.widthM, 3, 500)) return "Room width must be between 3m and 500m.";
  if (!validNumber(draft.lengthM, 3, 500)) return "Room depth must be between 3m and 500m.";
  if (draft.openSky !== true) {
    if (draft.openSky === undefined) return "Choose indoor or open-sky.";
    if (!validNumber(draft.ceilingHeightM, 0.1, 100)) {
      return "Enter a ceiling height above 0m (up to 100m), or tick Open-sky venue.";
    }
  }
  if (draft.shape !== "rect" && draft.shape !== "l_shape" && draft.shape !== "custom") {
    return "Choose a room outline.";
  }
  if (draft.shape === "l_shape") {
    const widthM = draft.widthM as number;
    const lengthM = draft.lengthM as number;
    const nw = Number(draft.notch?.widthM);
    const nd = Number(draft.notch?.depthM);
    if (!Number.isFinite(nw) || !Number.isFinite(nd) || nw <= 0 || nd <= 0) {
      return "Enter the L-shape cut-out width and depth.";
    }
    if (nw >= widthM - 3 || nd >= lengthM - 3) {
      return "The L-shape cut-out must leave at least 3m in both directions.";
    }
  }
  return null;
}

export function starterCustomSpaces(draft: BriefDraft): NonNullable<CreatePlanInput["spaces"]> {
  const widthM = validNumber(draft.widthM, 3, 500) ? draft.widthM : 10;
  const lengthM = validNumber(draft.lengthM, 3, 500) ? draft.lengthM : 10;
  const kind = draft.openSky ? "outdoor" : "indoor";
  return [
    {
      id: "space-1",
      label: kind === "outdoor" ? "Outdoor area" : "Main hall",
      kind,
      points: [
        { x: 0, y: 0 },
        { x: Math.round(widthM * 100) / 100, y: 0 },
        { x: Math.round(widthM * 100) / 100, y: Math.round(lengthM * 100) / 100 },
        { x: 0, y: Math.round(lengthM * 100) / 100 },
      ],
    },
  ];
}

export function buildCreatePlanInput(draft: BriefDraft): CreatePlanInput {
  const widthM = Number(draft.widthM);
  const lengthM = Number(draft.lengthM);
  const shape: OutlineShape = draft.shape || "rect";
  const title = (draft.title || "Event Plan").trim();
  const guestCount = Math.round(Number(draft.guestCount));
  const ceilingHeightM = draft.openSky ? 4.6 : Number(draft.ceilingHeightM);
  return {
    title,
    guestCount,
    widthM,
    lengthM,
    ceilingHeightM,
    openSky: Boolean(draft.openSky),
    layoutMode: draft.layoutMode || "banquet",
    eventType: draft.eventType || "wedding",
    shape,
    ...(shape === "l_shape" && draft.notch
      ? {
          notch: {
            widthM: Number(draft.notch.widthM),
            depthM: Number(draft.notch.depthM),
          },
        }
      : {}),
    ...(shape === "custom" ? { spaces: starterCustomSpaces(draft) } : {}),
  };
}

export function usableAreaForDraft(draft: BriefDraft): number {
  const widthM = Number(draft.widthM);
  const lengthM = Number(draft.lengthM);
  if (!Number.isFinite(widthM) || !Number.isFinite(lengthM) || widthM <= 0 || lengthM <= 0) {
    return 0;
  }
  if (draft.shape === "l_shape") {
    const cut = Math.max(0, Number(draft.notch?.widthM) || 0) * Math.max(0, Number(draft.notch?.depthM) || 0);
    return Math.max(0, widthM * lengthM - cut);
  }
  return widthM * lengthM;
}
