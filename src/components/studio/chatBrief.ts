import type { PlannerHelpUpdates } from "@/components/wedding3d/api";
import {
  EVENT_TYPE_OPTIONS,
  LAYOUT_OPTIONS,
  type EventTypeId,
} from "@/components/wedding3d/presets";
import type { CreatePlanInput } from "@/components/wedding3d/types";

export type OutlineShape = "rect" | "l_shape" | "custom";
export type VenueKind = "indoor" | "open_ground";
export type PlanDensity = "essential" | "celebration" | "corporate";

export type BriefStep =
  | "eventType"
  | "title"
  | "date"
  | "city"
  | "guests"
  | "eventValue"
  | "layout"
  | "venueType"
  | "dimensions"
  | "ceiling"
  | "shape"
  | "partners"
  | "mustHaves"
  | "photos"
  | "review";

export const BRIEF_STEP_ORDER: BriefStep[] = [
  "eventType",
  "title",
  "date",
  "city",
  "guests",
  "eventValue",
  "layout",
  "partners",
  "venueType",
  "dimensions",
  "ceiling",
  "shape",
  "mustHaves",
  "photos",
  "review",
];

/** Steps shown in the progress bar (everything except review). */
export const BRIEF_PROGRESS_STEPS: BriefStep[] = BRIEF_STEP_ORDER.filter((s) => s !== "review");

export const STEP_LABELS: Record<BriefStep, string> = {
  eventType: "Event",
  title: "Title",
  date: "Date",
  city: "City",
  guests: "Guests",
  eventValue: "Budget",
  layout: "Seating",
  venueType: "Venue",
  dimensions: "Size",
  ceiling: "Ceiling",
  shape: "Outline",
  partners: "Venues & vendors",
  mustHaves: "Must-haves",
  photos: "Photos",
  review: "Review",
};

export const CITY_SUGGESTIONS = [
  "Mumbai",
  "Delhi NCR",
  "Bengaluru",
  "Hyderabad",
  "Chennai",
  "Kolkata",
  "Pune",
  "Jaipur",
  "Ahmedabad",
  "Lucknow",
  "Indore",
  "Chandigarh",
  "Goa",
  "Udaipur",
];

const CITY_ALIASES: Array<[RegExp, string]> = [
  [/\bnew delhi\b|\bdelhi ncr\b|\bncr\b|\bdelhi\b|\bgurugram\b|\bgurgaon\b|\bnoida\b|\bfaridabad\b/, "Delhi NCR"],
  [/\bbengaluru\b|\bbangalore\b|\bblr\b/, "Bengaluru"],
  [/\bmumbai\b|\bbombay\b|\bnavi mumbai\b|\bthane\b/, "Mumbai"],
  [/\bhyderabad\b|\bsecunderabad\b/, "Hyderabad"],
  [/\bchennai\b|\bmadras\b/, "Chennai"],
  [/\bkolkata\b|\bcalcutta\b/, "Kolkata"],
  [/\bpune\b/, "Pune"],
  [/\bjaipur\b/, "Jaipur"],
  [/\bahmedabad\b/, "Ahmedabad"],
  [/\blucknow\b/, "Lucknow"],
  [/\bindore\b/, "Indore"],
  [/\bchandigarh\b/, "Chandigarh"],
  [/\bgoa\b/, "Goa"],
  [/\budaipur\b/, "Udaipur"],
  [/\bjodhpur\b/, "Jodhpur"],
  [/\bsurat\b/, "Surat"],
  [/\bnagpur\b/, "Nagpur"],
  [/\bkochi\b|\bcochin\b/, "Kochi"],
  [/\bcoimbatore\b/, "Coimbatore"],
  [/\bbhopal\b/, "Bhopal"],
  [/\bpatna\b/, "Patna"],
  [/\braipur\b/, "Raipur"],
  [/\bdehradun\b/, "Dehradun"],
  [/\bvisakhapatnam\b|\bvizag\b/, "Visakhapatnam"],
  [/\bbhubaneswar\b/, "Bhubaneswar"],
  [/\bguwahati\b/, "Guwahati"],
  [/\bamritsar\b/, "Amritsar"],
  [/\bvaranasi\b/, "Varanasi"],
  [/\bagra\b/, "Agra"],
];

export const BUDGET_PRESETS: Array<{ id: string; label: string; value: number; hint: string }> = [
  { id: "under2l", label: "Under ₹2L", value: 150000, hint: "2D plan only" },
  { id: "2to5l", label: "₹2L – ₹5L", value: 350000, hint: "2D + optional 3D" },
  { id: "above5l", label: "Above ₹5L", value: 800000, hint: "2D + 3D included" },
];

export const MUST_HAVE_OPTIONS = [
  "Stage & backdrop",
  "Mandap / altar",
  "Floral decor",
  "Entry gate",
  "Dance floor",
  "DJ & sound",
  "Lighting & truss",
  "LED wall",
  "Seating & tables",
  "Catering / buffet",
  "Bar",
  "Photo booth",
  "Green rooms",
  "Generator / power",
  "Restrooms",
  "Security",
  "Weather backup (tent)",
  "Valet / parking",
];

export const SERVICE_OPTIONS = [
  "Venue",
  "Catering",
  "Decor",
  "Lighting",
  "Sound & DJ",
  "Photography",
  "Video",
  "Makeup",
  "Mehendi",
  "Live band / anchor",
  "Stage & truss",
  "Power / generator",
  "Transport",
  "Registration / invites",
];

export interface BriefDraft {
  eventType?: EventTypeId;
  title?: string;
  eventDate?: string;
  dateFlexible?: boolean;
  city?: string;
  cityUnknown?: boolean;
  guestCount?: number;
  eventValue?: number;
  budgetEstimated?: boolean;
  layoutMode?: string;
  layoutSuggested?: boolean;
  venueKind?: VenueKind;
  venueSuggested?: boolean;
  widthM?: number;
  lengthM?: number;
  dimensionsSuggested?: boolean;
  ceilingHeightM?: number;
  openSky?: boolean;
  shape?: OutlineShape;
  notch?: { widthM: number; depthM: number };
  mustHaves?: string[];
  services?: string[];
  mustHavesDone?: boolean;
  mustHavesSuggested?: boolean;
  selectedPartnerIds?: string[];
  selectedPartnerNames?: string[];
  partnersReviewed?: boolean;
  photosDone?: boolean;
  density?: PlanDensity;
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
  if (next.city !== undefined) {
    const trimmed = next.city.trim().slice(0, 80);
    next.city = trimmed || undefined;
  }
  if (next.eventDate) {
    next.dateFlexible = false;
  }
  if (next.venueKind === "open_ground") {
    next.openSky = true;
  } else if (next.venueKind === "indoor") {
    next.openSky = false;
  }
  if (next.shape === "l_shape") {
    const w = validNumber(next.widthM, 3, 500) ? next.widthM : 28;
    const l = validNumber(next.lengthM, 3, 500) ? next.lengthM : 18;
    if (!next.notch || !(Number(next.notch.widthM) > 0) || !(Number(next.notch.depthM) > 0)) {
      next.notch = defaultNotch(w, l);
    }
  }
  if (!Array.isArray(next.mustHaves)) next.mustHaves = [];
  if (!Array.isArray(next.services)) next.services = [];
  if (!Array.isArray(next.selectedPartnerIds)) next.selectedPartnerIds = [];
  if (!Array.isArray(next.selectedPartnerNames)) next.selectedPartnerNames = [];
  return next;
}

export function isStepSatisfied(step: BriefStep, draft: BriefDraft): boolean {
  switch (step) {
    case "eventType":
      return EVENT_TYPE_OPTIONS.some((option) => option.id === draft.eventType);
    case "title":
      return Boolean(draft.title && draft.title.trim());
    case "date":
      return Boolean(draft.eventDate) || draft.dateFlexible === true;
    case "city":
      return Boolean(draft.city && draft.city.trim()) || draft.cityUnknown === true;
    case "guests":
      return validNumber(draft.guestCount, 1, 100000);
    case "eventValue":
      return validNumber(draft.eventValue, 1000, 1000000000);
    case "layout":
      return LAYOUT_OPTIONS.some((option) => option.value === draft.layoutMode);
    case "venueType":
      return draft.venueKind === "indoor" || draft.venueKind === "open_ground";
    case "dimensions":
      return validNumber(draft.widthM, 3, 500) && validNumber(draft.lengthM, 3, 500);
    case "ceiling":
      return (
        draft.openSky === true ||
        (draft.openSky === false && validNumber(draft.ceilingHeightM, 0.1, 100))
      );
    case "shape":
      return draft.shape === "rect" || draft.shape === "l_shape" || draft.shape === "custom";
    case "partners":
      return draft.partnersReviewed === true;
    case "mustHaves":
      return draft.mustHavesDone === true;
    case "photos":
      return draft.photosDone === true;
    case "review":
      return true;
  }
}

/** Next step after `step`, skipping fields that are already filled. */
export function nextStepAfter(step: BriefStep, draft: BriefDraft): BriefStep {
  const index = BRIEF_STEP_ORDER.indexOf(step);
  for (let i = index + 1; i < BRIEF_STEP_ORDER.length; i += 1) {
    const candidate = BRIEF_STEP_ORDER[i];
    if (candidate === "review") return "review";
    if (!isStepSatisfied(candidate, draft)) return candidate;
  }
  return "review";
}

/* ------------------------------------------------------------------ */
/* Smart suggestions                                                   */
/* ------------------------------------------------------------------ */

export function suggestLayout(eventType: EventTypeId | undefined, guestCount?: number): string {
  switch (eventType) {
    case "corporate_conference":
      return guestCount && guestCount <= 60 ? "classroom" : "theatre";
    case "birthday":
      return guestCount && guestCount >= 120 ? "cocktail" : "banquet";
    case "concert_festival":
      return "standing";
    case "campus_event":
      return guestCount && guestCount > 260 ? "standing" : "theatre";
    case "wedding":
    default:
      return "banquet";
  }
}

export function suggestDimensions(
  eventType: EventTypeId | undefined,
  guestCount: number | undefined,
  layoutMode: string | undefined,
  openSky: boolean
): { widthM: number; lengthM: number } {
  const guests = Math.max(20, guestCount || (eventType === "concert_festival" ? 400 : 150));
  const perGuest: Record<string, number> = {
    banquet: 2.1,
    cabaret: 1.7,
    cocktail: 1.1,
    theatre: 0.85,
    classroom: 1.5,
    standing: eventType === "concert_festival" ? 0.75 : 0.9,
  };
  const base = perGuest[layoutMode || "banquet"] || 1.6;
  const extra = openSky ? 1.35 : 1.25;
  const area = Math.max(80, guests * base * extra);
  const ratio = openSky ? 1.4 : 1.45;
  const width = Math.max(12, Math.min(120, Math.sqrt(area * ratio)));
  const length = Math.max(10, Math.min(120, area / width));
  const round = (n: number) => Math.round(n * 2) / 2;
  return { widthM: round(width), lengthM: round(length) };
}

export function suggestEventValue(
  eventType: EventTypeId | undefined,
  guestCount: number | undefined
): number {
  const guests = Math.max(20, guestCount || 120);
  switch (eventType) {
    case "corporate_conference":
      return Math.max(150000, Math.round((guests * 2200) / 50000) * 50000);
    case "birthday":
      return Math.max(80000, Math.round((guests * 1400) / 25000) * 25000);
    case "concert_festival":
      return Math.max(200000, Math.round((guests * 1100) / 50000) * 50000);
    case "campus_event":
      return Math.max(150000, Math.round((guests * 900) / 50000) * 50000);
    case "wedding":
    default:
      return Math.max(250000, Math.round((guests * 3200) / 50000) * 50000);
  }
}

export function suggestVenue(
  eventType: EventTypeId | undefined,
  guestCount: number | undefined
): VenueKind {
  if (eventType === "wedding") return (guestCount || 0) >= 150 ? "open_ground" : "indoor";
  if (eventType === "concert_festival") return "open_ground";
  if (eventType === "campus_event") return (guestCount || 0) >= 300 ? "open_ground" : "indoor";
  return "indoor";
}

export function suggestMustHaves(draft: BriefDraft): string[] {
  const open = draft.openSky === true || draft.venueKind === "open_ground";
  switch (draft.eventType) {
    case "corporate_conference":
      return [
        "Stage & backdrop",
        "LED wall",
        "Seating & tables",
        "Sound & DJ",
        "Lighting & truss",
        "Catering / buffet",
        "Green rooms",
      ];
    case "birthday":
      return [
        "Entry gate",
        "Floral decor",
        "Dance floor",
        "DJ & sound",
        "Lighting & truss",
        "Catering / buffet",
        "Photo booth",
        "Seating & tables",
      ];
    case "concert_festival":
      return [
        "Stage & backdrop",
        "Lighting & truss",
        "DJ & sound",
        "LED wall",
        "Generator / power",
        "Security",
        "Catering / buffet",
        ...(open ? ["Restrooms", "Weather backup (tent)"] : ["Green rooms"]),
      ];
    case "campus_event":
      return [
        "Stage & backdrop",
        "Seating & tables",
        "Sound & DJ",
        "Lighting & truss",
        "Catering / buffet",
        "Generator / power",
        "Security",
      ];
    case "wedding":
    default:
      return [
        "Stage & backdrop",
        "Mandap / altar",
        "Floral decor",
        "Entry gate",
        "Seating & tables",
        "Catering / buffet",
        "Lighting & truss",
        "DJ & sound",
        ...(open ? ["Generator / power", "Restrooms", "Weather backup (tent)"] : ["Dance floor"]),
      ];
  }
}

export function suggestDensity(draft: BriefDraft): PlanDensity {
  if (draft.eventType === "corporate_conference") return "corporate";
  const guests = draft.guestCount || 0;
  return guests >= 180 ? "celebration" : "essential";
}

/* ------------------------------------------------------------------ */
/* Prompts                                                             */
/* ------------------------------------------------------------------ */

export function questionForStep(step: BriefStep, draft: BriefDraft): string {
  switch (step) {
    case "eventType":
      return "Hi, I'm Stud — your Eventalogy planning assistant. What kind of event are we planning? Pick one or type it.";
    case "title":
      return `Great — a ${eventTypeLabel(draft.eventType)}. What should we call this plan?`;
    case "date":
      return "When is the event? Pick a date, or tell me it's flexible.";
    case "city":
      return `Which city${draft.eventDate ? ` for ${formatDateLabel(draft.eventDate)}` : ""} is the event in? I'll use it to find verified venues and vendors.`;
    case "guests":
      return `How many guests are you expecting${draft.title ? ` for “${draft.title}”` : ""}?`;
    case "eventValue":
      return "What's your total event budget? This sets your planning tier — 3D is optional for ₹2L–₹5L and included above ₹5L.";
    case "layout":
      return "How should guests be seated or arranged? Pick a style, or let me suggest one.";
    case "venueType":
      return "Is this an indoor venue or an open ground / lawn? Not sure? I can pick a sensible default.";
    case "dimensions":
      return "How big is the space? Share width × depth in metres (for example 24 × 16 m), or let me estimate it from your guest count.";
    case "ceiling":
      return "Got it — indoor. What's the ceiling height in metres? Pick one below if you're not sure.";
    case "shape":
      return "What's the room outline like — a rectangle, an L-shaped room, or a custom outline?";
    case "partners":
      return `Want to explore verified ${draft.city && !draft.cityUnknown ? `${draft.city} ` : ""}venues and vendors? Select any you like, add your own contacts, or skip for now.`;
    case "mustHaves":
      return "What are the must-haves for this event? Pick as many as you like, add your own, or let me suggest a set.";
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
        "Want to add any venue or reference photos? Optional — up to 8 photos, JPEG/PNG/WebP under 5 MB each.";
      return notes.length > 0 ? `${notes.join(" ")}\n\n${photosPrompt}` : photosPrompt;
    }
    case "review":
      return "Your brief is ready. Check the summary below — edit anything, pick your planning tier, then generate 2–3 floor plan options.";
  }
}

export function retryPrompt(step: BriefStep, draft: BriefDraft): string {
  switch (step) {
    case "eventType":
      return "I didn't catch the event type. Pick one below, or type wedding, corporate, birthday, concert or campus.";
    case "title":
      return "Type a short name for this plan, like “Our Wedding”.";
    case "date":
      return "Pick a date below or type one (like 14 Feb 2027), or tell me it's flexible.";
    case "city":
      return "Type a city name like Mumbai, Jaipur or Bengaluru, or pick “Not sure yet” below.";
    case "guests":
      return "Tell me the guest count as a number between 1 and 100,000, like 180.";
    case "eventValue":
      return "Share a budget in rupees, like 350000 or 3.5 lakh, or pick a range below.";
    case "layout":
      return "Choose a seating style below, or type banquet, cabaret, cocktail, theatre, classroom or standing.";
    case "venueType":
      return "Choose indoor venue or open ground below.";
    case "dimensions":
      return "Share two numbers for width × depth in metres, like 24 × 16.";
    case "ceiling":
      return "Tell me the ceiling height in metres (like 6), or pick one below.";
    case "shape":
      return "Choose rectangle, L-shaped room or custom outline below.";
    case "partners":
      return "Tap Continue when you're ready to move on.";
    case "mustHaves":
      return "Select any must-haves and press Continue, or choose “Suggest for me”.";
    case "photos":
      return "Use Add reference photos, or press Skip to continue.";
    case "review":
      return questionForStep("review", draft);
  }
}

export function placeholderForStep(step: BriefStep): string {
  switch (step) {
    case "eventType":
      return "Or type your event type…";
    case "title":
      return "Type a plan title…";
    case "date":
      return "e.g. 14 Feb 2027, or type flexible";
    case "city":
      return "e.g. Jaipur, Mumbai, Bengaluru…";
    case "guests":
      return "Type number of guests…";
    case "eventValue":
      return "e.g. 350000 or 3.5 lakh";
    case "layout":
      return "Pick a style or type it…";
    case "venueType":
      return "Indoor venue or open ground…";
    case "dimensions":
      return "e.g. 24 × 16 m";
    case "ceiling":
      return "e.g. 6m ceiling";
    case "shape":
      return "Rectangle, L-shaped or custom…";
    case "partners":
      return "Search or skip…";
    case "mustHaves":
      return "Type another must-have…";
    case "photos":
      return "Or type skip to continue";
    case "review":
      return "";
  }
}

/* ------------------------------------------------------------------ */
/* Parsing free text                                                   */
/* ------------------------------------------------------------------ */

function cleanTitle(raw: string): string | undefined {
  let value = raw
    .replace(/^\s*(?:title|name|call it|call this)\s*[:=-]\s*/i, "")
    .replace(/^\s*call (?:it|this)\s+/i, "")
    .replace(/^\s*["'“”]+|["'“”]+\s*$/g, "")
    .replace(/[.!?,;:]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (value.length > 120) value = value.slice(0, 120).trim();
  return value || undefined;
}

function detectTitle(text: string): string | undefined {
  const quoted = /(?:called|named|titled)\s+["“']([^"”']{2,120})["”']/i.exec(text);
  if (quoted) return cleanTitle(quoted[1]);
  const bare = /(?:called|named|titled)\s+([^,.;]{2,60})/i.exec(text);
  if (bare) return cleanTitle(bare[1]);
  return undefined;
}

function detectEventType(text: string): EventTypeId | undefined {
  const t = text.toLowerCase();
  if (/\bwedding\b|\bshaadi\b|\bshadi\b|\bvivah\b|\bsangeet\b|\breception\b/.test(t)) return "wedding";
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
  if (/\bexhibition\b|\bexpo\b|\bbooths?\b/.test(t)) return "exhibition";
  if (/\bcabaret\b/.test(t)) return "cabaret";
  if (/\bcocktail\b|\bhighboys?\b/.test(t)) return "cocktail";
  if (/\bclassroom\b|\btraining\b/.test(t)) return "classroom";
  if (/\btheatre\b|\btheater\b|\bchair rows?\b|\bauditorium\b|\brows?\b/.test(t)) return "theatre";
  if (/\bbanquet\b|\bround tables?\b|\bdinner\b/.test(t)) return "banquet";
  if (/\bstanding\b|\bgeneral admission\b|\bopen floor\b/.test(t)) return "standing";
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
  if (/\bopen[\s-]?sky\b|\bopen[\s-]?air\b|\boutdoors?\b|\bopen ground\b|\bopen lawn\b|\bterrace\b|\blawn\b|\bgarden\b|\bfarm\b/.test(t)) {
    return true;
  }
  if (/\bindoors?\b|\binside\b|\bclosed hall\b|\bbanquet hall\b|\bhotel\b|\bballroom\b/.test(t)) return false;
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

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9,
  september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

function isoFromParts(year: number, month: number, day: number): string | undefined {
  if (!Number.isFinite(year) || month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return undefined;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function parseDateText(raw: string): { eventDate?: string; dateFlexible?: boolean } | null {
  const text = raw.trim();
  if (!text) return null;
  if (/^(flexible|not sure|tbd|skip|later|any\s*time|anytime)\b/i.test(text) || /\bflexible\b/i.test(text)) {
    return { dateFlexible: true };
  }
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (iso) {
    const value = isoFromParts(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    return value ? { eventDate: value, dateFlexible: false } : null;
  }
  const dmY = /\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})\b/.exec(text);
  if (dmY) {
    let year = Number(dmY[3]);
    if (year < 100) year += 2000;
    const value = isoFromParts(year, Number(dmY[2]), Number(dmY[1]));
    if (value) return { eventDate: value, dateFlexible: false };
  }
  const dMonY = /\b(\d{1,2})(?:st|nd|rd|th)?\s+([a-zA-Z]{3,9})\.?,?\s*(\d{4})?\b/.exec(text);
  if (dMonY) {
    const month = MONTHS[dMonY[2].toLowerCase()];
    if (month) {
      const now = new Date();
      let year = dMonY[3] ? Number(dMonY[3]) : now.getFullYear();
      const value0 = isoFromParts(year, month, Number(dMonY[1]));
      if (value0) {
        if (!dMonY[3] && new Date(value0) < new Date(now.toDateString())) {
          year += 1;
        }
        const value = isoFromParts(year, month, Number(dMonY[1]));
        if (value) return { eventDate: value, dateFlexible: false };
      }
    }
  }
  const monDY = /\b([a-zA-Z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?\.?,?\s*(\d{4})?\b/.exec(text);
  if (monDY) {
    const month = MONTHS[monDY[1].toLowerCase()];
    if (month) {
      const now = new Date();
      let year = monDY[3] ? Number(monDY[3]) : now.getFullYear();
      const value0 = isoFromParts(year, month, Number(monDY[2]));
      if (value0) {
        if (!monDY[3] && new Date(value0) < new Date(now.toDateString())) year += 1;
        const value = isoFromParts(year, month, Number(monDY[2]));
        if (value) return { eventDate: value, dateFlexible: false };
      }
    }
  }
  return null;
}

export function formatDateLabel(iso: string | undefined): string {
  if (!iso) return "";
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function detectCity(text: string): string | undefined {
  const lower = text.toLowerCase();
  for (const [pattern, city] of CITY_ALIASES) {
    if (pattern.test(lower)) return city;
  }
  return undefined;
}

export function parseBudgetText(text: string): number | undefined {
  const t = text.toLowerCase().replace(/,/g, "").replace(/₹/g, " ").replace(/\s+/g, " ").trim();
  const cr = /(\d+(?:\.\d+)?)\s*(?:cr|crore|crores)\b/.exec(t);
  if (cr) {
    const value = Number(cr[1]) * 10000000;
    if (validNumber(value, 1000, 1000000000)) return Math.round(value);
  }
  const lakh = /(\d+(?:\.\d+)?)\s*(?:lakhs?|lacs?|lac|l)\b/.exec(t);
  if (lakh) {
    const value = Number(lakh[1]) * 100000;
    if (validNumber(value, 1000, 1000000000)) return Math.round(value);
  }
  const k = /(\d+(?:\.\d+)?)\s*k\b/.exec(t);
  if (k) {
    const value = Number(k[1]) * 1000;
    if (validNumber(value, 1000, 1000000000)) return Math.round(value);
  }
  const plain = /\d+(?:\.\d+)?/.exec(t);
  if (plain) {
    const value = Number(plain[0]);
    if (validNumber(value, 1000, 1000000000)) return Math.round(value);
  }
  return undefined;
}

function detectDimensions(text: string): { widthM: number; lengthM: number } | undefined {
  const t = text.toLowerCase();
  const pair =
    /(\d+(?:\.\d+)?)\s*(?:m|metres?|meters?|ft|feet)?\s*(?:x|×|by|\*)\s*(\d+(?:\.\d+)?)\s*(?:m|metres?|meters?|ft|feet)?/.exec(
      t
    );
  if (pair) {
    let widthM = Number(pair[1]);
    let lengthM = Number(pair[2]);
    if (/\bft\b|\bfeet\b/.test(t)) {
      widthM = Math.round((widthM * 0.3048) * 10) / 10;
      lengthM = Math.round((lengthM * 0.3048) * 10) / 10;
    }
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
    if (JSON.stringify(next[key]) === JSON.stringify(value)) return;
    next[key] = value;
    changed = true;
  };

  const suggestWord = /\b(suggest|not sure|unsure|don'?t know|dont know|decide for me|you pick|auto)\b/i.test(text);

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

  // Date
  const parsedDate = parseDateText(text);
  if (step === "date") {
    if (parsedDate) {
      if (parsedDate.dateFlexible) {
        set("dateFlexible", true);
        set("eventDate", undefined);
      } else if (parsedDate.eventDate) {
        set("eventDate", parsedDate.eventDate);
        set("dateFlexible", false);
      }
    }
  } else if (parsedDate?.eventDate && !next.eventDate && !next.dateFlexible) {
    set("eventDate", parsedDate.eventDate);
    set("dateFlexible", false);
  }

  // City
  const city = detectCity(text);
  if (step === "city") {
    if (city) {
      set("city", city);
      set("cityUnknown", false);
    } else if (/^(not sure|unsure|skip|later|don'?t know|dont know|suggest)\b/i.test(text) || suggestWord) {
      set("cityUnknown", true);
      set("city", undefined);
    } else {
      const cleaned = cleanTitle(text.replace(/^(?:city|location|in)\s*[:=-]?\s*/i, ""))?.slice(0, 60);
      if (cleaned) {
        set("city", cleaned.replace(/\b\w/g, (c) => c.toUpperCase()));
        set("cityUnknown", false);
      }
    }
  } else if (city && !next.city && !next.cityUnknown) {
    set("city", city);
  }

  const detectedGuests =
    detectGuests(text) ?? (step === "guests" ? firstNumberInRange(text, 1, 100000) : undefined);
  if (detectedGuests !== undefined && (step === "guests" || next.guestCount === undefined)) {
    set("guestCount", Math.round(detectedGuests));
  }

  // Budget / event value
  if (step === "eventValue") {
    const budget = parseBudgetText(text);
    if (budget !== undefined) {
      set("eventValue", budget);
      set("budgetEstimated", false);
    } else if (suggestWord) {
      set("eventValue", suggestEventValue(next.eventType, next.guestCount));
      set("budgetEstimated", true);
    }
  } else if (!next.eventValue && /\b(?:budget|value)\b/i.test(text)) {
    const budget = parseBudgetText(text);
    if (budget !== undefined) {
      set("eventValue", budget);
      set("budgetEstimated", false);
    }
  }

  const detectedLayout = detectLayout(text);
  if (detectedLayout && (step === "layout" || !next.layoutMode)) {
    set("layoutMode", detectedLayout);
    if (step === "layout") set("layoutSuggested", false);
  } else if (step === "layout" && suggestWord) {
    set("layoutMode", suggestLayout(next.eventType, next.guestCount));
    set("layoutSuggested", true);
  }

  // Venue type
  const sky = detectOpenSky(text);
  if (step === "venueType") {
    if (sky === true) {
      set("venueKind", "open_ground");
      set("openSky", true);
      set("venueSuggested", false);
    } else if (sky === false) {
      set("venueKind", "indoor");
      set("openSky", false);
      set("venueSuggested", false);
    } else if (suggestWord) {
      const kind = suggestVenue(next.eventType, next.guestCount);
      set("venueKind", kind);
      set("openSky", kind === "open_ground");
      set("venueSuggested", true);
      if (kind === "indoor" && next.ceilingHeightM === undefined) set("ceilingHeightM", 6);
    }
  } else if (sky !== undefined && next.venueKind === undefined) {
    set("venueKind", sky ? "open_ground" : "indoor");
    set("openSky", sky);
  }

  // Dimensions
  let dimensions = detectDimensions(text);
  if (!dimensions && step === "dimensions" && !suggestWord) dimensions = fallbackDimensions(text);
  if (step === "dimensions" && !dimensions && suggestWord) {
    const estimated = suggestDimensions(next.eventType, next.guestCount, next.layoutMode, next.openSky === true);
    dimensions = estimated;
    set("dimensionsSuggested", true);
  } else if (dimensions && step === "dimensions") {
    set("dimensionsSuggested", false);
  }
  if (
    dimensions &&
    (step === "dimensions" || (next.widthM === undefined && next.lengthM === undefined && !next.dimensionsSuggested))
  ) {
    if (dimensions.widthM !== next.widthM) set("widthM", dimensions.widthM);
    if (dimensions.lengthM !== next.lengthM) set("lengthM", dimensions.lengthM);
    if (next.shape === "l_shape") {
      next.notch = defaultNotch(dimensions.widthM, dimensions.lengthM);
      changed = true;
    }
  }

  // Ceiling
  if (step !== "title" && step !== "date" && step !== "city" && step !== "eventValue") {
    const ceiling =
      detectCeiling(text) ?? (step === "ceiling" && !suggestWord ? firstNumberInRange(text, 0.1, 100) : undefined);
    if (step === "ceiling" && ceiling === undefined && suggestWord) {
      set("openSky", false);
      if (next.venueKind === undefined) next.venueKind = "indoor";
      set("ceilingHeightM", 6);
    } else if (ceiling !== undefined && (step === "ceiling" || next.ceilingHeightM === undefined)) {
      if (next.openSky === undefined) {
        next.openSky = false;
        if (next.venueKind === undefined) next.venueKind = "indoor";
      }
      if (next.openSky !== true) set("ceilingHeightM", ceiling);
    }
  }

  if (step === "shape" || !next.shape) {
    const shape = detectShape(text) ?? (step === "shape" && suggestWord ? "rect" : undefined);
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
    date: ["eventDate", "dateFlexible"],
    city: ["city", "cityUnknown"],
    guests: ["guestCount"],
    eventValue: ["eventValue", "budgetEstimated"],
    layout: ["layoutMode"],
    venueType: ["venueKind", "openSky"],
    dimensions: ["widthM", "lengthM"],
    ceiling: ["openSky", "ceilingHeightM"],
    shape: ["shape"],
    partners: ["partnersReviewed"],
    mustHaves: ["mustHaves"],
    photos: ["photosDone"],
    review: [],
  };
  const allow = (key: keyof BriefDraft) =>
    stepKeys[step].includes(key) || next[key] === undefined;

  const set = <K extends keyof BriefDraft>(key: K, value: BriefDraft[K] | undefined) => {
    if (value === undefined || !allow(key)) return;
    if (JSON.stringify(next[key]) === JSON.stringify(value)) return;
    next[key] = value;
    changed = true;
  };

  if (typeof updates.title === "string" && updates.title.trim()) {
    set("title", cleanTitle(updates.title));
  }
  if (updates.eventType && EVENT_TYPE_OPTIONS.some((option) => option.id === updates.eventType)) {
    set("eventType", updates.eventType as EventTypeId);
  }
  if (typeof updates.city === "string" && updates.city.trim()) {
    set("city", updates.city.trim().slice(0, 80));
    set("cityUnknown", false);
  }
  if (typeof updates.eventDate === "string") {
    const parsed = parseDateText(updates.eventDate);
    if (parsed?.eventDate) {
      set("eventDate", parsed.eventDate);
      set("dateFlexible", false);
    }
  }
  if (typeof updates.dateFlexible === "boolean") set("dateFlexible", updates.dateFlexible);
  if (validNumber(updates.guestCount, 1, 100000)) {
    set("guestCount", Math.round(updates.guestCount));
  }
  if (validNumber(updates.eventValue, 1000, 1000000000)) {
    set("eventValue", Math.round(updates.eventValue));
    set("budgetEstimated", false);
  }
  if (updates.layoutMode && LAYOUT_OPTIONS.some((option) => option.value === updates.layoutMode)) {
    set("layoutMode", updates.layoutMode);
  }
  if (typeof updates.widthM === "number" && validNumber(updates.widthM, 3, 500)) set("widthM", updates.widthM);
  if (typeof updates.lengthM === "number" && validNumber(updates.lengthM, 3, 500)) set("lengthM", updates.lengthM);
  if (typeof updates.openSky === "boolean") {
    set("openSky", updates.openSky);
    set("venueKind", updates.openSky ? "open_ground" : "indoor");
  }
  if (typeof updates.ceilingHeightM === "number" && validNumber(updates.ceilingHeightM, 0.1, 100)) {
    set("ceilingHeightM", updates.ceilingHeightM);
  }
  if (typeof updates.shape === "string" && ["rect", "l_shape", "custom"].includes(updates.shape)) {
    set("shape", updates.shape as OutlineShape);
  }

  return { draft: normalizeBriefDraft(next), changed };
}

export function validateDraft(draft: BriefDraft): string | null {
  if (!draft.title || !draft.title.trim()) return "Give this plan a short title.";
  if (!EVENT_TYPE_OPTIONS.some((option) => option.id === draft.eventType)) {
    return "Choose an event type.";
  }
  if (!draft.eventDate && draft.dateFlexible !== true) return "Pick an event date or mark it flexible.";
  if (!draft.city?.trim() && draft.cityUnknown !== true) return "Add a city or mark it as not sure yet.";
  if (!validNumber(draft.guestCount, 1, 100000)) return "Guests must be between 1 and 100,000.";
  if (!validNumber(draft.eventValue, 1000, 1000000000)) {
    return "Enter an event budget of at least ₹1,000, or pick a budget range.";
  }
  if (!LAYOUT_OPTIONS.some((option) => option.value === draft.layoutMode)) {
    return "Choose a layout style.";
  }
  if (draft.venueKind !== "indoor" && draft.venueKind !== "open_ground") {
    return "Choose indoor venue or open ground.";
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
  if (draft.mustHavesDone !== true) return "Confirm your must-haves (or let Stud suggest them).";
  if (draft.partnersReviewed !== true) return "Review venue and vendor suggestions, then press Continue.";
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

export function buildCreatePlanInput(draft: BriefDraft, variantTitleSuffix?: string): CreatePlanInput {
  const widthM = Number(draft.widthM);
  const lengthM = Number(draft.lengthM);
  const shape: OutlineShape = draft.shape || "rect";
  const baseTitle = (draft.title || "Event Plan").trim();
  const title = variantTitleSuffix ? `${baseTitle} — ${variantTitleSuffix}` : baseTitle;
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
    eventDate: draft.eventDate,
    dateFlexible: draft.dateFlexible,
    city: draft.cityUnknown ? undefined : draft.city,
    eventValue: draft.eventValue,
    mustHaves: draft.mustHaves,
    services: draft.services,
    venueKind: draft.venueKind,
    density: draft.density || suggestDensity(draft),
    partnerIds: draft.selectedPartnerIds,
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
