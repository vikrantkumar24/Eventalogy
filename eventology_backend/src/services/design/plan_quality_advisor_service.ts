/**
 * Deterministic Plan Quality Advisor (in-app reviewer / upsell advisor).
 *
 * Reviews a finished 2D event design plan against its brief (event type,
 * guest count, layout, room geometry, open ground) and optional client
 * budget/tier, then returns a 0-100 score, checks, prioritized suggestions
 * with machine-readable actions, and alternative planning briefs.
 *
 * Pure/deterministic: no LLM calls, no network, no writes. All numbers are
 * planning heuristics calibrated from the repo research standards
 * (`automation/lib/standards.mjs`, benchmark presets in
 * `automation/benchmarks/architect-benchmarks.json`) and planning-fee tiers
 * (`planning_fee_service.ts` / `stud_tier_policy.ts`).
 *
 * IMPORTANT: estimates and checks are planning guidance only — not a vendor
 * quote, fire-safety certificate, structural approval or legal occupancy
 * certification.
 */

import { DesignInputError, DesignPlan, type DesignObject } from "./design_types";
import {
  computePlanningFee,
  loadPlanningFeesConfig,
  parseEventValue,
  type ThreeDMode,
} from "../planning_fee_service";
import { DesignService } from "./design_service";

/* -------------------------------------------------------------------------- */
/* Types                                                                      */
/* -------------------------------------------------------------------------- */

export type AdvisorSeverity = "error" | "warning" | "info";
export type AdvisorSuggestionType =
  | "room"
  | "layout"
  | "budget"
  | "venue"
  | "components"
  | "upgrade";
export type AdvisorActionKind =
  | "resize_room"
  | "change_layout"
  | "reduce_guests"
  | "add_price"
  | "add_components"
  | "change_budget"
  | "upgrade_3d";
export type AdvisorPriority = "high" | "medium" | "low";

export interface AdvisorAction {
  kind: AdvisorActionKind;
  params?: Record<string, any>;
}

export interface AdvisorCheck {
  id: string;
  severity: AdvisorSeverity;
  title: string;
  message: string;
}

export interface AdvisorSuggestion {
  id: string;
  type: AdvisorSuggestionType;
  title: string;
  message: string;
  priority: AdvisorPriority;
  action?: AdvisorAction;
}

export interface AdvisorRoom {
  areaM2: number;
  requiredAreaM2: number;
  areaPerGuestM2: number;
  recommendedWidthM: number;
  recommendedLengthM: number;
  capacityStatus: "cramped" | "ok" | "spacious";
}

export interface AdvisorBudget {
  eventValue?: number;
  estimatedMin?: number;
  estimatedMax?: number;
  status: "unset" | "low" | "ok" | "premium";
  currency: "INR";
  planningFee?: number;
  tier?: string;
  threeDMode?: string;
  notes?: string[];
}

export interface AdvisorComposition {
  countsByType: Record<string, number>;
  missingEssentials: string[];
  ratios?: Record<string, number>;
}

export interface AdvisorAlternative {
  title: string;
  summary: string;
  room?: { widthM: number; lengthM: number };
  layoutMode?: string;
  estimatedBudget?: number;
  rationale: string;
}

export interface PlanQualityAdvisor {
  designId: string | null;
  score: number;
  grade: "A" | "B" | "C" | "D" | "F";
  feasible: boolean;
  summary: string;
  checks: AdvisorCheck[];
  suggestions: AdvisorSuggestion[];
  room?: AdvisorRoom;
  budget?: AdvisorBudget;
  composition?: AdvisorComposition;
  alternatives?: AdvisorAlternative[];
}

export interface AdvisorOptions {
  eventValue?: unknown;
  budget?: unknown;
  guestCount?: unknown;
  /** Optional pre-loaded `config/planning_fees` shape; defaults are used when absent. */
  feeConfig?: unknown;
  designId?: string | null;
}

/* -------------------------------------------------------------------------- */
/* Configurable, documented planning constants                                */
/* -------------------------------------------------------------------------- */

type CanonicalEventKey =
  | "wedding"
  | "corporate_conference"
  | "birthday"
  | "concert_festival"
  | "campus_event";
type LayoutKey =
  | "banquet"
  | "theatre"
  | "cabaret"
  | "classroom"
  | "cocktail"
  | "exhibition"
  | "standing";

/**
 * Planning floor area per guest (m²/person), all-in for seating/aisles/stage.
 * Bands: banquet 1.8-2.1; cabaret 1.4-1.7; theatre 0.75-1.0; classroom
 * 1.4-1.8; cocktail 0.9-1.3; standing 0.65-0.8; exhibition 0.9-1.2.
 * Open-ground venues add 20% for weather cover, ground support and wider
 * circulation. Sources: 31 Dec 2026 floor-plan research report §2.1 (cited
 * in automation/README.md); benchmark presets `expected.areaPerGuestM2`;
 * `standards.mjs` / `design_planner.ts` occupant-load factors.
 */
const LAYOUT_AREA_STANDARDS_M2: Record<LayoutKey, { min: number; recommended: number }> = {
  banquet: { min: 1.8, recommended: 2.1 },
  cabaret: { min: 1.4, recommended: 1.7 },
  theatre: { min: 0.75, recommended: 1.0 },
  classroom: { min: 1.4, recommended: 1.8 },
  cocktail: { min: 0.9, recommended: 1.3 },
  standing: { min: 0.65, recommended: 0.8 },
  exhibition: { min: 0.9, recommended: 1.2 },
};
const OPEN_SKY_AREA_FACTOR = 1.2;
/** A room is "spacious" when area/guest exceeds 2× the recommended band. */
const SPACIOUS_RATIO = 2.0;
/** Extra allowance used when recommending a right-sized smaller room. */
const RIGHT_SIZE_BUFFER = 1.2;

/** IBC-2021 planning egress profile mirrored from automation/lib/standards.mjs. */
const EGRESS = {
  codeProfile: "IBC-2021",
  label: "IBC 2021 / ADA (US) planning check (not certification)",
  mmPerPerson: 5.08,
  minDoorClearWidthM: 0.815,
  tightExitWidthM: 1.2,
  minAisleAbsoluteM: 1.0,
  recommendedAisleM: 1.2,
  leaveOneOutRatio: 0.5,
  exitCountRule: ">1000:4 | >500:3 | >=50:2 | else 1",
  source: "IBC 2021 §1005.3, §1006.2, §1010.1.1; automation/lib/standards.mjs",
};

/** Seated-capacity coverage expected by layout (standing area counts as capacity). */
const SEATED_CAPACITY_RATIO: Record<LayoutKey, number> = {
  banquet: 1,
  theatre: 1,
  classroom: 1,
  standing: 1,
  cabaret: 0.4,
  cocktail: 0.4,
  exhibition: 0.15,
};

/**
 * Grand-wedding planning ratios (weddings >= 1,000 guests). Large banquets
 * use 10-seat round tables; service counts scale with guests. Sources:
 * benchmark presets WR-400-HANGAR / FEST-5000 patterns, 31 Dec 2026 report
 * §2.5 (services) and §1.5 (life safety).
 */
const GRAND_WEDDING = {
  minGuests: 1000,
  seatsPerTable: 10,
  barsPerGuests: 750,
  buffetPerGuests: 300,
  toiletsPerGuests: 150,
  securityPerGuests: 1000,
  stageTiers: [
    { minGuests: 5000, widthM: 12, depthM: 5.5 },
    { minGuests: 2000, widthM: 10, depthM: 4.5 },
    { minGuests: 1000, widthM: 8, depthM: 4 },
  ],
};

/**
 * Realistic all-in planning budget bands in INR (venue, catering, seating,
 * basic decor) plus fixed set-up allowance. Calibrated 31 Dec 2026 as broad
 * planning ranges only — never a quote. Wedding baseline ~₹2,200–4,500 per
 * guest; production items (stage, tent, generator, toilets, etc.) are added
 * per placed object using PRODUCTION_ALLOWANCES_INR.
 */
const EVENT_BUDGET_BANDS_INR: Record<
  CanonicalEventKey,
  { perGuestMin: number; perGuestMax: number; fixedMin: number; fixedMax: number }
> = {
  wedding: { perGuestMin: 2200, perGuestMax: 4500, fixedMin: 35000, fixedMax: 90000 },
  corporate_conference: { perGuestMin: 1200, perGuestMax: 2800, fixedMin: 25000, fixedMax: 70000 },
  birthday: { perGuestMin: 900, perGuestMax: 2200, fixedMin: 12000, fixedMax: 35000 },
  concert_festival: { perGuestMin: 650, perGuestMax: 1800, fixedMin: 60000, fixedMax: 200000 },
  campus_event: { perGuestMin: 450, perGuestMax: 1200, fixedMin: 40000, fixedMax: 120000 },
};

const LAYOUT_BUDGET_FACTORS: Record<LayoutKey, number> = {
  banquet: 1.05,
  cabaret: 0.98,
  theatre: 0.88,
  classroom: 0.92,
  cocktail: 0.95,
  standing: 0.72,
  exhibition: 0.82,
};

const PRODUCTION_ALLOWANCES_INR: Record<string, { min: number; max: number }> = {
  stage: { min: 15000, max: 60000 },
  mandap: { min: 40000, max: 150000 },
  dance_floor: { min: 8000, max: 30000 },
  led_wall: { min: 12000, max: 45000 },
  tent: { min: 40000, max: 150000 },
  generator: { min: 12000, max: 35000 },
  toilets: { min: 3000, max: 9000 },
  foh: { min: 6000, max: 20000 },
  photo_booth: { min: 5000, max: 18000 },
  food_stall: { min: 5000, max: 15000 },
  exhibition_booth: { min: 3000, max: 12000 },
  green_room: { min: 8000, max: 25000 },
  security: { min: 4000, max: 12000 },
  first_aid: { min: 2500, max: 8000 },
  registration: { min: 3000, max: 10000 },
  decor: { min: 8000, max: 35000 },
  entry: { min: 10000, max: 40000 },
  truss: { min: 10000, max: 40000 },
  pa: { min: 8000, max: 30000 },
};

const OPEN_SKY_BUDGET_FACTOR = 1.1;
const SCALE_BUDGET_FACTORS = { from1000: 1.1, from3000: 1.18 };
const PREMIUM_BUDGET_RATIO = 1.15;

const LIGHTER_LAYOUT_BY_LAYOUT: Record<LayoutKey, LayoutKey | null> = {
  banquet: "cabaret",
  cabaret: "cocktail",
  classroom: "theatre",
  cocktail: "standing",
  theatre: null,
  standing: null,
  exhibition: null,
};

const EVENT_DISPLAY_LABELS: Record<CanonicalEventKey, string> = {
  wedding: "Wedding",
  corporate_conference: "Corporate conference",
  birthday: "Birthday / private party",
  concert_festival: "Concert / festival",
  campus_event: "Campus event",
};

const SCORING = {
  weights: { capacity: 30, safety: 25, composition: 20, budget: 15, tier: 10 },
  grades: { A: 90, B: 75, C: 60, D: 45 },
};

const TIER_MIN_EVENT_VALUE: Record<string, number> = {
  tier_1: 0,
  tier_2: 200000,
  tier_3: 500000,
};

/** Public thresholds snapshot returned alongside the advisor result. */
export const PLAN_QUALITY_ADVISOR_THRESHOLDS = {
  version: "plan-quality-advisor-2027-01-01",
  codeProfile: EGRESS,
  areaPerGuestM2: LAYOUT_AREA_STANDARDS_M2,
  openSkyAreaFactor: OPEN_SKY_AREA_FACTOR,
  spaciousRatio: SPACIOUS_RATIO,
  seatedCapacityRatio: SEATED_CAPACITY_RATIO,
  grandWedding: GRAND_WEDDING,
  budgetBandsInr: EVENT_BUDGET_BANDS_INR,
  layoutBudgetFactors: LAYOUT_BUDGET_FACTORS,
  openSkyBudgetFactor: OPEN_SKY_BUDGET_FACTOR,
  scaleBudgetFactors: SCALE_BUDGET_FACTORS,
  productionAllowancesInr: PRODUCTION_ALLOWANCES_INR,
  premiumBudgetRatio: PREMIUM_BUDGET_RATIO,
  note: "Budget bands are planning estimates in INR, not vendor quotes.",
  planningFeeTiers: {
    tier_1: { label: "Tier 1 (< ₹2,00,000)", defaultFee: 4999, threeDMode: "none" as ThreeDMode },
    tier_2: { label: "Tier 2 (₹2,00,000 – under ₹5,00,000)", defaultFee: 9999, threeDMode: "optional" as ThreeDMode },
    tier_3: { label: "Tier 3 (₹5,00,000+)", defaultFee: 19999, threeDMode: "included" as ThreeDMode },
  },
  scoring: SCORING,
  disclaimer:
    "Planning estimates and checks only — not a vendor quote, fire-safety certificate, structural approval or legal occupancy certification. Verify dimensions, exits, occupancy, rigging and local norms with the venue and qualified professionals.",
};

/* -------------------------------------------------------------------------- */
/* Small helpers                                                              */
/* -------------------------------------------------------------------------- */

function num(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function roundTo(value: number, digits = 2): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}
const round1 = (n: number) => roundTo(n, 1);
const round2 = (n: number) => roundTo(n, 2);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function ceilHalf(n: number): number {
  return Math.ceil((n - 1e-9) * 2) / 2;
}

function inr(n: number): string {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

function gradeForScore(score: number): "A" | "B" | "C" | "D" | "F" {
  if (score >= SCORING.grades.A) return "A";
  if (score >= SCORING.grades.B) return "B";
  if (score >= SCORING.grades.C) return "C";
  if (score >= SCORING.grades.D) return "D";
  return "F";
}

function resolveEventType(raw: unknown): CanonicalEventKey {
  const v = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  if (["wedding", "shaadi", "marriage", "reception"].includes(v)) return "wedding";
  if (
    ["corporate_conference", "conference", "corporate", "corporate_event", "summit", "seminar"].includes(v)
  ) {
    return "corporate_conference";
  }
  if (["birthday", "birthday_party", "private_party", "party", "anniversary"].includes(v)) {
    return "birthday";
  }
  if (["concert_festival", "concert", "festival", "live_music", "music_night", "music_festival", "gig"].includes(v)) {
    return "concert_festival";
  }
  if (
    ["campus_event", "campus", "campus_programme", "campus_program", "college", "college_fest", "convocation", "school", "tech_fest", "cultural_fest", "university"].includes(v)
  ) {
    return "campus_event";
  }
  return "birthday";
}

function resolveLayoutMode(raw: unknown, eventType: CanonicalEventKey): LayoutKey {
  const v = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  if (["banquet", "rounds", "round_tables", "dinner", "gala"].includes(v)) return "banquet";
  if (["theatre", "theater", "auditorium", "rows"].includes(v)) return "theatre";
  if (["cabaret", "cabaret_rounds"].includes(v)) return "cabaret";
  if (["classroom", "class", "training", "training_tables"].includes(v)) return "classroom";
  if (["cocktail", "reception", "cocktail_standing"].includes(v)) return "cocktail";
  if (["exhibition", "expo", "booths"].includes(v)) return "exhibition";
  if (["standing", "standing_floor", "general_admission", "ga", "standing_area", "concert_standing"].includes(v)) {
    return "standing";
  }
  if (eventType === "corporate_conference" || eventType === "campus_event") return "theatre";
  if (eventType === "concert_festival") return "standing";
  return "banquet";
}

function resolveGuestCount(plan: DesignPlan, options: AdvisorOptions): number {
  const raw = options.guestCount;
  if (raw !== undefined && raw !== null && raw !== "") {
    const n = typeof raw === "number" ? raw : Number(String(raw).trim());
    if (!Number.isFinite(n) || n <= 0 || n > 1_000_000) {
      throw new DesignInputError(
        "guestCount must be a positive whole number (1–1,000,000).",
        "ADVISOR_INPUT_INVALID",
        400
      );
    }
    return Math.max(1, Math.round(n));
  }
  return Math.max(1, Math.round(num(plan.guestCount, 1)));
}

function resolveEventValue(plan: DesignPlan, options: AdvisorOptions): number | undefined {
  let raw: unknown;
  if (options.eventValue !== undefined && options.eventValue !== null && options.eventValue !== "") {
    raw = options.eventValue;
  } else if (options.budget !== undefined && options.budget !== null && options.budget !== "") {
    raw = options.budget;
  } else {
    raw = (plan as any).eventValue ?? (plan as any).budget;
  }
  if (raw === undefined || raw === null || raw === "") return undefined;
  if (typeof raw === "number" && (!Number.isFinite(raw) || raw <= 0)) {
    throw new DesignInputError(
      "eventValue/budget must be a positive amount (number or string such as ₹3,50,000).",
      "ADVISOR_INPUT_INVALID",
      400
    );
  }
  const parsed = parseEventValue(raw);
  if (parsed === undefined) {
    throw new DesignInputError(
      "eventValue/budget must be a positive amount (number or string such as ₹3,50,000).",
      "ADVISOR_INPUT_INVALID",
      400
    );
  }
  return parsed;
}

/* -------------------------------------------------------------------------- */
/* Object classification                                                      */
/* -------------------------------------------------------------------------- */

export interface AdvisorObjectClassification {
  countsByType: Record<string, number>;
  tables: DesignObject[];
  tableSeatsTotal: number;
  maxTableSeats: number;
  stageObjects: DesignObject[];
  seatsFromObjects: number;
  footprintAreaM2: number;
}

function classifyAdvisorObject(obj: DesignObject): string {
  const type = String(obj?.type ?? "").toLowerCase();
  const label = String(obj?.label ?? "").toLowerCase();
  const norm = `${type} ${label}`.replace(/[_\-./]+/g, " ").replace(/\s+/g, " ").trim();
  if (!norm) return "other";

  if (/\bmandap\b|\bmandaap\b|\bvedi\b|\baltar\b/.test(norm)) return "mandap";
  if (/\bphoto booth\b|\b360 booth\b|\bphoto backdrop\b|\bphoto moment\b|\bselfie/.test(norm)) return "photo_booth";
  if (
    type === "exhibition_booth" ||
    /\bexhibition booth\b|\bsponsor booth\b|\binterview pod\b|\bshell scheme\b/.test(norm) ||
    (/\bbooth\b/.test(norm) && !/photo|360/.test(norm))
  ) {
    return "exhibition_booth";
  }
  if (/\bdance ?floor\b|\bdance floor\b|\bdance area\b/.test(norm)) return "dance_floor";
  if (/\bfood stall\b|\bfood court\b|\bvendor stall\b|\bstall\b/.test(norm)) return "food_stall";
  if (/\bbuffet\b|\blive counter\b|\bchafing\b|\bfood counter\b|\bcatering counter\b/.test(norm)) return "buffet";
  if (type === "bar_counter" || /\bbar\b|\bbars\b|\bback bar\b/.test(norm)) return "bar";
  if (/\btoilet\b|\btoilets\b|\bwc\b|\brestroom\b|\bhandwash\b|\bsanitation\b|\burinal\b/.test(norm)) {
    return "toilets";
  }
  if (/\bgenerator\b|\bgenset\b|\bgen set\b|\bfuel tank\b|\bfuel bund\b/.test(norm)) return "generator";
  if (/\bsecurity\b|\bbouncer\b|\bwtmd\b|\bmetal detector\b|\bbag check\b|\bguard\b/.test(norm)) {
    return "security";
  }
  if (/\bgreen room\b|\bgreenroom\b|\bdressing room\b|\bartist hospitality\b|\bartist compound\b/.test(norm)) {
    return "green_room";
  }
  if (/\bregistration\b|\bcheck in\b|\bcheckin\b|\breception desk\b|\bhelp desk\b/.test(norm)) {
    return "registration";
  }
  if (/\bfirst aid\b|\bmedical\b/.test(norm)) return "first_aid";
  if (/\bfoh\b|\bfront of house\b|\bmix desk\b|\bcontrol desk\b|\bav desk\b/.test(norm)) return "foh";
  if (/\bled wall\b|\bled screen\b|\bvideo wall\b|\bprojection screen\b|\bscreen\b|\bled\b/.test(norm)) {
    return "led_wall";
  }
  if (/\btent\b|\bhangar\b|\bmarquee\b|\bcanopy\b|\bshamiana\b|\bpagoda\b/.test(norm)) return "tent";
  if (/\btruss\b|\brigging\b|\bstage roof\b|\bground support\b/.test(norm)) return "truss";
  if (/\bspeaker\b|\bsubwoofer\b|\bline array\b|\bpa\b/.test(norm)) return "pa";
  if (type === "standing_area" || /\bstanding area\b|\bstanding floor\b|\bgeneral admission\b|\bga floor\b/.test(norm)) {
    return "standing_area";
  }
  if (type === "stage" || obj?.layer === "stage" || /\bstage\b|\bdj\b|\bpodium\b|\briser\b/.test(norm)) {
    return "stage";
  }
  if (/\bentry\b|\bentrance\b|\bwelcome gate\b|\bentry gate\b|\bentry arch\b/.test(norm)) return "entry";
  if (/\bdecor\b|\bfloral\b|\bflower/.test(norm) || /\blighting\b|\bdrape/.test(norm) || /\bbackdrop\b|\barch\b|\bchandelier\b|\bcenterpiece\b/.test(norm)) {
    return "decor";
  }
  if (
    type === "round_table" ||
    type === "classroom_table" ||
    type === "banquet_table" ||
    type === "cocktail_table" ||
    /\btable\b/.test(norm)
  ) {
    if (!/buffet|bar|registration|cake|gift|photo|console|prayer/.test(norm)) return "tables";
  }
  if (
    type === "chair_row" ||
    type === "chair" ||
    /\bchair\b|\bchairs\b|\bchair row\b|\bseat\b|\bseats\b|\bseating\b|\blounge\b|\bsofa\b|\bdiwan\b|\bbench\b/.test(norm)
  ) {
    return "seating";
  }
  if (type === "power_distro" || /\bpower\b|\bdistro\b/.test(norm)) return "power";
  return "other";
}

function classifyObjects(objects: DesignObject[]): AdvisorObjectClassification {
  const countsByType: Record<string, number> = {};
  const tables: DesignObject[] = [];
  const stageObjects: DesignObject[] = [];
  let tableSeatsTotal = 0;
  let maxTableSeats = 0;
  let seatsFromObjects = 0;
  let footprintAreaM2 = 0;

  for (const obj of objects) {
    const category = classifyAdvisorObject(obj);
    countsByType[category] = (countsByType[category] ?? 0) + 1;

    const meta = obj?.metadata ?? {};
    const width = num(obj?.width);
    const depth = num(obj?.depth);
    if (meta.overhead !== true && width > 0 && depth > 0) {
      footprintAreaM2 += width * depth;
    }
    const seats = meta.seats;
    if (typeof seats === "number" && Number.isFinite(seats) && seats > 0) {
      seatsFromObjects += Math.floor(seats);
    }
    if (category === "tables") {
      tables.push(obj);
      const seatCount = typeof seats === "number" && Number.isFinite(seats) && seats > 0 ? Math.floor(seats) : 0;
      tableSeatsTotal += seatCount;
      if (seatCount > maxTableSeats) maxTableSeats = seatCount;
    }
    if (category === "stage" || category === "mandap") stageObjects.push(obj);
  }

  return {
    countsByType,
    tables,
    tableSeatsTotal,
    maxTableSeats,
    stageObjects,
    seatsFromObjects,
    footprintAreaM2: round2(footprintAreaM2),
  };
}

function countForEssential(key: string, counts: Record<string, number>): number {
  if (key === "stage") return (counts.stage ?? 0) + (counts.mandap ?? 0);
  if (key === "seating") return (counts.seating ?? 0) + (counts.tables ?? 0);
  return counts[key] ?? 0;
}

/* -------------------------------------------------------------------------- */
/* Essentials per event type / layout                                         */
/* -------------------------------------------------------------------------- */

interface EssentialReq {
  key: string;
  min: number;
  label: string;
  critical: boolean;
  priority: AdvisorPriority;
}

function buildEssentialRequirements(
  eventType: CanonicalEventKey,
  layout: LayoutKey,
  guests: number,
  openSky: boolean,
  isGrandWedding: boolean
): EssentialReq[] {
  const reqs: EssentialReq[] = [];
  const add = (
    key: string,
    min: number,
    label: string,
    critical = false,
    priority: AdvisorPriority = "medium"
  ) => {
    const n = Math.max(0, Math.ceil(min));
    if (n <= 0) return;
    const existing = reqs.find((r) => r.key === key);
    if (existing) {
      existing.min = Math.max(existing.min, n);
      existing.critical = existing.critical || critical;
      if (priority === "high") existing.priority = "high";
      return;
    }
    reqs.push({ key, min: n, label, critical, priority });
  };

  add("stage", 1, "Stage / focal area", false, "medium");
  if (layout === "banquet") add("tables", Math.ceil(guests / 10), "Banquet tables", true, "high");
  if (layout === "cabaret") add("tables", Math.ceil(guests / 6), "Cabaret tables", true, "high");
  if (layout === "classroom") add("tables", Math.ceil(guests / 4), "Classroom tables", true, "high");
  if (layout === "banquet" || layout === "cabaret" || layout === "classroom") {
    add("seating", 1, "Seating", true, "high");
  }
  if (layout === "theatre") add("seating", 1, "Theatre seating", true, "high");
  if (layout === "standing") add("standing_area", 1, "Standing area", true, "high");

  if (eventType === "wedding") {
    add(
      "buffet",
      isGrandWedding ? Math.max(2, Math.ceil(guests / GRAND_WEDDING.buffetPerGuests)) : 1,
      "Buffet / catering counters",
      false,
      "high"
    );
    if (isGrandWedding) {
      add("bar", Math.max(2, Math.ceil(guests / GRAND_WEDDING.barsPerGuests)), "Bars", false, "high");
    } else if (guests >= 100) {
      add("bar", 1, "Bar", false, "medium");
    }
    if (guests >= 100) add("dance_floor", 1, "Dance floor", false, "medium");
    if (guests >= 150) add("foh", 1, "FOH / music control", false, "medium");
    if (isGrandWedding) {
      add("mandap", 1, "Mandap / ceremony stage", false, "high");
      add("decor", 2, "Decor (floral / lighting / drapes)", false, "medium");
      add("entry", 1, "Entry / welcome gate", false, "medium");
      add("registration", 1, "Guest registration desk", false, "medium");
      add("green_room", 1, "Green room / bridal room", false, "high");
      add(
        "security",
        Math.max(1, Math.ceil(guests / GRAND_WEDDING.securityPerGuests)),
        "Security checkpoints",
        false,
        "high"
      );
    }
  } else if (eventType === "birthday") {
    if (guests >= 15) add("buffet", 1, "Buffet / catering", false, "medium");
    if (guests >= 50) add("bar", 1, "Bar", false, "medium");
    if (guests >= 30) add("dance_floor", 1, "Dance floor", false, "low");
    if (guests >= 50) add("photo_booth", 1, "Photo booth / photo moment", false, "low");
  } else if (eventType === "corporate_conference") {
    if (layout !== "exhibition") {
      add("foh", 1, "FOH / AV control desk", false, "medium");
      if (guests >= 80) add("led_wall", 1, "LED wall / projection screen", false, "medium");
    } else {
      add("exhibition_booth", Math.max(1, Math.ceil(guests / 25)), "Exhibition booths", false, "high");
      add("first_aid", 1, "First aid station", false, "high");
      add("buffet", 1, "Refreshment / buffet counter", false, "medium");
    }
    if (layout === "exhibition" || guests >= 200) add("registration", 1, "Registration desk", false, "medium");
    if (layout === "cocktail" || layout === "cabaret" || layout === "banquet") {
      add("buffet", 1, "Buffet / catering", false, "medium");
    }
  } else if (eventType === "concert_festival") {
    add("foh", 1, "FOH / sound control", false, "high");
    if (layout === "standing") add("standing_area", 1, "Standing area", true, "high");
    if (guests >= 500) {
      add("led_wall", 1, "LED wall / screens", false, "medium");
      add("bar", Math.max(2, Math.ceil(guests / 1250)), "Bars", false, "high");
    } else if (guests >= 100) {
      add("bar", 1, "Bar", false, "medium");
    }
    if (guests >= 1000) {
      add("food_stall", Math.ceil(guests / 500), "Food stalls", false, "medium");
      add("green_room", 1, "Green room / artist area", false, "medium");
    }
  } else if (eventType === "campus_event") {
    if (layout !== "exhibition") add("foh", 1, "FOH desk", false, "medium");
    if (layout === "standing") add("standing_area", 1, "Standing area", true, "high");
    if (guests >= 100) add("registration", 1, "Registration desk", false, "medium");
    if (guests >= 500) {
      add("food_stall", Math.ceil(guests / 500), "Food stalls", false, "medium");
      add("bar", Math.max(2, Math.ceil(guests / 750)), "Bars", false, "medium");
    }
    if (layout === "exhibition") {
      add("exhibition_booth", Math.max(1, Math.ceil(guests / 25)), "Exhibition booths", false, "high");
      add("buffet", 1, "Refreshment counter", false, "medium");
    }
  }

  // Generic exhibition essentials for other event types.
  if (layout === "exhibition" && eventType !== "corporate_conference" && eventType !== "campus_event") {
    add("exhibition_booth", Math.max(1, Math.ceil(guests / 25)), "Exhibition booths", false, "medium");
    add("buffet", 1, "Refreshment counter", false, "medium");
  }

  // Site, safety and weather services.
  if (layout === "exhibition") add("first_aid", 1, "First aid station", false, "high");
  if (isGrandWedding) {
    add("toilets", Math.ceil(guests / GRAND_WEDDING.toiletsPerGuests), "Toilets", false, "high");
  } else if (eventType === "concert_festival" && guests >= 500) {
    add("toilets", Math.ceil(guests / 250), "Toilets", false, "high");
  } else if (eventType === "campus_event" && guests >= 1000) {
    add("toilets", Math.ceil(guests / 250), "Toilets", false, "high");
  } else if (eventType === "wedding" && (openSky || guests >= 300)) {
    add("toilets", Math.max(1, Math.ceil(guests / 150)), "Toilets", false, "high");
  } else if (openSky && guests >= 100) {
    add("toilets", 1, "Toilets", false, "medium");
  }

  if (openSky && guests >= 100) {
    if (["wedding", "birthday", "campus_event", "concert_festival"].includes(eventType)) {
      add("tent", 1, "Tent / canopy / weather cover", false, "high");
    }
    add("generator", guests >= 1000 ? 2 : 1, "Generator / power backup", false, "high");
  } else if (guests >= 1000) {
    add("generator", 2, "Generator / power backup", false, "high");
  }
  if (guests >= 500) add("first_aid", 1, "First aid station", false, "high");

  return reqs;
}

/* -------------------------------------------------------------------------- */
/* Room geometry & budget estimate helpers                                   */
/* -------------------------------------------------------------------------- */

function computeDimsForArea(
  areaM2: number,
  currentWidthM: number,
  currentLengthM: number
): { widthM: number; lengthM: number } {
  const rawRatio = currentWidthM > 0 && currentLengthM > 0 ? currentLengthM / currentWidthM : 1.3;
  const ratio = clamp(rawRatio, 1.0, 1.6);
  const width = Math.max(4, ceilHalf(Math.sqrt(Math.max(1, areaM2) / ratio)));
  const length = Math.max(width, ceilHalf(Math.max(1, areaM2) / width));
  return { widthM: round1(width), lengthM: round1(length) };
}

function budgetScaleFactor(guests: number): number {
  if (guests >= 3000) return SCALE_BUDGET_FACTORS.from3000;
  if (guests >= 1000) return SCALE_BUDGET_FACTORS.from1000;
  return 1;
}

function estimateBudgetRange(
  eventType: CanonicalEventKey,
  layout: LayoutKey,
  guests: number,
  openSky: boolean,
  counts: Record<string, number>
): { min: number; max: number } {
  const band = EVENT_BUDGET_BANDS_INR[eventType];
  const layoutFactor = LAYOUT_BUDGET_FACTORS[layout];
  const openFactor = openSky ? OPEN_SKY_BUDGET_FACTOR : 1;
  const scaleFactor = budgetScaleFactor(guests);
  let prodMin = 0;
  let prodMax = 0;
  for (const [key, allowance] of Object.entries(PRODUCTION_ALLOWANCES_INR)) {
    const count = counts[key] ?? 0;
    if (count > 0) {
      prodMin += allowance.min * count;
      prodMax += allowance.max * count;
    }
  }
  const rawMin =
    band.fixedMin * openFactor +
    guests * band.perGuestMin * layoutFactor * openFactor * scaleFactor +
    prodMin;
  const rawMax =
    band.fixedMax * openFactor +
    guests * band.perGuestMax * layoutFactor * openFactor * scaleFactor +
    prodMax;
  const min = Math.round(rawMin / 500) * 500;
  const max = Math.max(min, Math.round(rawMax / 500) * 500);
  return { min, max };
}

function scaleCounts(counts: Record<string, number>, ratio: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(counts)) {
    if (value <= 0) continue;
    out[key] = ratio >= 1 ? value : Math.max(1, Math.round(value * ratio));
  }
  return out;
}

function maxAffordableGuests(
  eventType: CanonicalEventKey,
  layout: LayoutKey,
  openSky: boolean,
  counts: Record<string, number>,
  budget: number,
  guestCap: number
): number {
  const fine = (g: number) => {
    if (g <= 0) return true;
    const scaled = g >= guestCap ? counts : scaleCounts(counts, g / Math.max(1, guestCap));
    return estimateBudgetRange(eventType, layout, g, openSky, scaled).min <= budget;
  };
  if (!fine(0)) return 0;
  let lo = 0;
  let hi = Math.max(0, guestCap - 1);
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (fine(mid)) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/* -------------------------------------------------------------------------- */
/* Main pure analysis                                                         */
/* -------------------------------------------------------------------------- */

export function buildPlanQualityAdvice(
  plan: DesignPlan,
  options: AdvisorOptions = {}
): PlanQualityAdvisor {
  if (!plan || typeof plan !== "object") {
    throw new DesignInputError("A design plan is required for advisor review.", "ADVISOR_INPUT_INVALID", 400);
  }

  const eventType = resolveEventType(plan.eventType);
  const layout = resolveLayoutMode(plan.layoutMode, eventType);
  const guests = resolveGuestCount(plan, options);
  const eventValue = resolveEventValue(plan, options);
  const room = plan.room ?? ({} as DesignPlan["room"]);
  const openSky = room.openSky === true;
  const isGrandWedding = eventType === "wedding" && guests >= GRAND_WEDDING.minGuests;
  const displayLabel = EVENT_DISPLAY_LABELS[eventType] ?? String(plan.eventTypeLabel ?? eventType);

  const checks: AdvisorCheck[] = [];
  const suggestions: AdvisorSuggestion[] = [];
  const pushCheck = (check: AdvisorCheck) => checks.push(check);
  const pushSuggestion = (s: AdvisorSuggestion) => suggestions.push(s);

  /* ------------------------------ Room / capacity ------------------------- */

  const widthM = num(room.widthM);
  const lengthM = num(room.lengthM);
  const areaM2 =
    num(room.areaM2) > 0 ? round1(num(room.areaM2)) : round1(Math.max(0, widthM * lengthM));

  const band = LAYOUT_AREA_STANDARDS_M2[layout];
  const openAreaFactor = openSky ? OPEN_SKY_AREA_FACTOR : 1;
  const effectiveMin = round2(band.min * openAreaFactor);
  const effectiveRec = round2(band.recommended * openAreaFactor);
  const areaPerGuestM2 = guests > 0 ? round2(areaM2 / guests) : 0;
  const requiredAreaM2 = round1(guests * effectiveMin);
  const recommendedAreaM2 = round1(guests * effectiveRec);

  let capacityStatus: "cramped" | "ok" | "spacious";
  if (areaPerGuestM2 < effectiveMin - 0.005) capacityStatus = "cramped";
  else if (areaPerGuestM2 > effectiveRec * SPACIOUS_RATIO + 1e-9) capacityStatus = "spacious";
  else capacityStatus = "ok";

  let recommendedWidthM = round1(widthM);
  let recommendedLengthM = round1(lengthM);
  if (capacityStatus === "cramped") {
    const dims = computeDimsForArea(recommendedAreaM2, widthM, lengthM);
    recommendedWidthM = dims.widthM;
    recommendedLengthM = dims.lengthM;
  } else if (capacityStatus === "spacious") {
    const targetAreaM2 = guests * effectiveRec * RIGHT_SIZE_BUFFER;
    const dims = computeDimsForArea(targetAreaM2, widthM, lengthM);
    recommendedWidthM = dims.widthM;
    recommendedLengthM = dims.lengthM;
  } else if (widthM <= 0 || lengthM <= 0) {
    const dims = computeDimsForArea(guests * effectiveRec, widthM, lengthM);
    recommendedWidthM = dims.widthM;
    recommendedLengthM = dims.lengthM;
  }

  const advisorRoom: AdvisorRoom = {
    areaM2,
    requiredAreaM2,
    areaPerGuestM2,
    recommendedWidthM,
    recommendedLengthM,
    capacityStatus,
  };

  const lighterSpaceLayout = LIGHTER_LAYOUT_BY_LAYOUT[layout];
  const maxGuestsInCurrentRoom = Math.max(0, Math.floor(areaM2 / Math.max(0.01, effectiveMin)));

  if (capacityStatus === "cramped") {
    pushCheck({
      id: "ROOM_TOO_SMALL",
      severity: "error",
      title: "Room is too small for this guest count",
      message:
        `The ${round1(areaM2)} m² ${layout} room gives ${areaPerGuestM2} m² per guest for ${guests} guests; ` +
        `the planning minimum is ${effectiveMin} m²/guest (recommended ${effectiveRec} m²/guest` +
        `${openSky ? ", open-ground factor included" : ""}). About ${requiredAreaM2} m² is required, ` +
        `${recommendedAreaM2} m² recommended.`,
    });
    pushSuggestion({
      id: "resize_room",
      type: "room",
      title: `Resize to at least ${recommendedWidthM}m × ${recommendedLengthM}m`,
      message:
        `For ${guests} guests in ${layout} layout${openSky ? " on open ground" : ""}, plan a room of about ` +
        `${recommendedWidthM}m × ${recommendedLengthM}m (${recommendedAreaM2} m²) so seating, stage, ` +
        `catering and aisles fit at ${effectiveRec} m²/guest.`,
      priority: "high",
      action: {
        kind: "resize_room",
        params: {
          currentWidthM: round1(widthM),
          currentLengthM: round1(lengthM),
          currentAreaM2: areaM2,
          recommendedWidthM,
          recommendedLengthM,
          recommendedAreaM2,
          requiredAreaM2,
          guestCount: guests,
          layoutMode: layout,
          openSky,
        },
      },
    });
    pushSuggestion({
      id: "bigger_venue",
      type: "venue",
      title: "Or book a bigger venue",
      message:
        `Search for a venue with at least ${requiredAreaM2} m² of usable ${layout} floor ` +
        `(about ${recommendedWidthM}m × ${recommendedLengthM}m) and verify exits, ceiling height and load-in.`,
      priority: "high",
      action: {
        kind: "resize_room",
        params: {
          recommendedWidthM,
          recommendedLengthM,
          minAreaM2: recommendedAreaM2,
          moveVenue: true,
          guestCount: guests,
          layoutMode: layout,
        },
      },
    });
    if (maxGuestsInCurrentRoom < guests) {
      pushSuggestion({
        id: "reduce_guests_for_room",
        type: "layout",
        title: `Or cut guests to about ${Math.max(1, maxGuestsInCurrentRoom)}`,
        message:
          `At ${effectiveMin} m²/guest this room fits about ${Math.max(1, maxGuestsInCurrentRoom)} guests in ` +
          `${layout} layout. Keep the room and reduce the guest list, or move to a larger venue.`,
        priority: "high",
        action: {
          kind: "reduce_guests",
          params: {
            fromGuests: guests,
            toGuests: Math.max(1, maxGuestsInCurrentRoom),
            layoutMode: layout,
            areaPerGuestM2: effectiveMin,
          },
        },
      });
    }
    if (lighterSpaceLayout) {
      const altMin = round2(LAYOUT_AREA_STANDARDS_M2[lighterSpaceLayout].min * openAreaFactor);
      if (altMin < effectiveMin && areaM2 / altMin >= guests) {
        pushSuggestion({
          id: "change_layout_for_space",
          type: "layout",
          title: `Or switch to ${lighterSpaceLayout} layout`,
          message:
            `${lighterSpaceLayout} needs only ${altMin} m²/guest, so this ${round1(areaM2)} m² room can hold ` +
            `all ${guests} guests in ${lighterSpaceLayout} layout. Confirm the programme works with less seating.`,
          priority: "high",
          action: {
            kind: "change_layout",
            params: {
              fromLayout: layout,
              toLayout: lighterSpaceLayout,
              guestCount: guests,
              areaPerGuestM2: altMin,
            },
          },
        });
      }
    }
  } else if (capacityStatus === "spacious") {
    const targetAreaM2 = round1(guests * effectiveRec * RIGHT_SIZE_BUFFER);
    const spareAreaM2 = round1(Math.max(0, areaM2 - targetAreaM2));
    pushCheck({
      id: "ROOM_TOO_LARGE",
      severity: "info",
      title: "Room is much larger than needed",
      message:
        `The room gives ${areaPerGuestM2} m² per guest for ${guests} guests — ` +
        `${round1(areaPerGuestM2 / Math.max(0.01, effectiveRec))}× the recommended ${effectiveRec} m²/guest ` +
        `for ${layout}. A room near ${recommendedWidthM}m × ${recommendedLengthM}m (${targetAreaM2} m²) is enough; ` +
        `the spare ${spareAreaM2} m² can be right-sized or used deliberately.`,
    });
    pushSuggestion({
      id: "downsize_room",
      type: "room",
      title: `Right-size the room to about ${recommendedWidthM}m × ${recommendedLengthM}m`,
      message:
        `Downsizing from ${round1(areaM2)} m² to about ${targetAreaM2} m² saves venue cost or lets you spend ` +
        `the budget on decor, food or guest experience. The current room is not wrong — it is just oversized.`,
      priority: "medium",
      action: {
        kind: "resize_room",
        params: {
          currentWidthM: round1(widthM),
          currentLengthM: round1(lengthM),
          currentAreaM2: areaM2,
          recommendedWidthM,
          recommendedLengthM,
          targetAreaM2,
          guestCount: guests,
          layoutMode: layout,
          downsize: true,
        },
      },
    });
    pushSuggestion({
      id: "upsell_spacious",
      type: "upgrade",
      title: "Use the spare space for a premium experience",
      message:
        `With about ${spareAreaM2} m² spare, add a lounge, photo booth, larger stage/dance floor or layered ` +
        `decor instead of leaving the floor empty.`,
      priority: "medium",
      action: {
        kind: "add_components",
        params: {
          components: ["lounge", "photo_booth", "premium_decor"],
          spareAreaM2,
          guestCount: guests,
        },
      },
    });
  } else {
    pushCheck({
      id: "ROOM_CAPACITY_OK",
      severity: "info",
      title: "Room size fits the guest count",
      message:
        `The ${round1(areaM2)} m² room gives ${areaPerGuestM2} m² per guest for ${guests} guests, within the ` +
        `${effectiveMin}–${effectiveRec} m²/guest planning band for ${layout}${openSky ? " (open ground, +20% applied)" : ""}.`,
    });
  }

  /* --------------------------- Composition / classifier -------------------- */

  const objects = Array.isArray(plan.objects) ? plan.objects : [];
  const classification = classifyObjects(objects);
  const counts = classification.countsByType;
  const aisleList = Array.isArray(plan.aisles) ? plan.aisles : [];
  const exits = Array.isArray(plan.exits) ? plan.exits : [];
  const footprintRatio =
    areaM2 > 0 ? round2(classification.footprintAreaM2 / areaM2) : 0;

  /* ------------------------------ Seating capacity ------------------------- */

  const reportedSeated = Number(plan.seatedCapacity);
  const providedCapacity = Math.max(
    Number.isFinite(reportedSeated) && reportedSeated > 0 ? reportedSeated : 0,
    classification.seatsFromObjects
  );
  const seatingCoverage = SEATED_CAPACITY_RATIO[layout];
  const requiredSeatedCapacity = Math.ceil(guests * seatingCoverage);
  const seatingShortfall = Math.max(0, requiredSeatedCapacity - providedCapacity);
  let seatingPoints = SCORING.weights.capacity - 24;
  if (seatingShortfall > 0) {
    pushCheck({
      id: "SEATING_CAPACITY_LOW",
      severity: "error",
      title: "Seating capacity is below the plan requirement",
      message:
        `The plan provides capacity for ${providedCapacity} of ${guests} guests; ${layout} layout needs at least ` +
        `${requiredSeatedCapacity} seats/standing places (${Math.round(seatingCoverage * 100)}% coverage). ` +
        `${seatingShortfall} more place(s) are needed.`,
    });
    const seatsPerTable = layout === "banquet" ? 10 : 6;
    const addTables = Math.max(1, Math.ceil(seatingShortfall / seatsPerTable));
    pushSuggestion({
      id: "add_seating",
      type: "components",
      title: layout === "standing" ? "Expand the standing area" : `Add ${addTables} table(s) / more seating`,
      message:
        `Add seating or standing capacity for ${seatingShortfall} more guests` +
        `${layout === "standing" ? " inside the standing area" : ` (about ${addTables} table(s) plus chairs)`}.`,
      priority: "high",
      action: {
        kind: "add_components",
        params: {
          component: layout === "standing" ? "standing_area" : "tables",
          addCount: addTables,
          seatsShortfall: seatingShortfall,
          requiredCapacity: requiredSeatedCapacity,
          providedCapacity,
        },
      },
    });
    const seatRatio = requiredSeatedCapacity > 0 ? providedCapacity / requiredSeatedCapacity : 1;
    seatingPoints = Math.round(6 * clamp(seatRatio, 0, 1));
  }

  /* ------------------------------ Validation & safety ---------------------- */

  let safetyPoints = SCORING.weights.safety;
  const validation = (plan as any).validation;
  const validationIssues = Array.isArray(validation?.issues) ? validation.issues : [];
  const validationErrors = validationIssues.filter((i: any) => i?.severity === "error");
  const validationWarnings = validationIssues.filter((i: any) => i?.severity === "warning");
  const reportedErrorCount = Math.max(0, Math.floor(num(validation?.errorCount)));
  const errorCount = Math.max(validationErrors.length, reportedErrorCount);
  const warningCount = validationWarnings.length;

  if (!validation || !Array.isArray(validation.issues)) {
    pushCheck({
      id: "VALIDATION_MISSING",
      severity: "warning",
      title: "Plan has no validation report attached",
      message: "Re-run the deterministic layout validator so collisions, clearances and exits are recorded on the plan.",
    });
    safetyPoints -= 3;
  } else if (errorCount > 0) {
    const first = validationErrors.slice(0, 3).map((i: any) => `${i.code || "ERROR"} — ${i.message || "issue"}`);
    const summary = first.join("; ") + (errorCount > 3 ? `; +${errorCount - 3} more` : "");
    pushCheck({
      id: "VALIDATION_ERRORS",
      severity: "error",
      title: "Layout validator reports errors",
      message: `The plan has ${errorCount} validator error(s): ${summary || "see plan validation"}.`,
    });
    pushSuggestion({
      id: "fix_validation_errors",
      type: "layout",
      title: "Fix the layout validation errors",
      message:
        `Resolve ${errorCount} geometry/capacity error(s) first` +
        `${validationErrors.length ? ` (${Array.from(new Set(validationErrors.map((i: any) => i.code))).slice(0, 4).join(", ")})` : ""}` +
        `, then re-check the plan.`,
      priority: "high",
      action: {
        kind: "change_layout",
        params: {
          issueCodes: Array.from(new Set(validationErrors.map((i: any) => i.code))),
          errorCount,
        },
      },
    });
    safetyPoints -= Math.min(16, errorCount * 8);
  } else if (warningCount > 0) {
    const codes = Array.from(new Set(validationWarnings.map((i: any) => i.code))).slice(0, 4);
    pushCheck({
      id: "VALIDATION_WARNINGS",
      severity: "warning",
      title: "Layout validator has warnings",
      message: `The plan has ${warningCount} validator warning(s): ${codes.join(", ") || "see plan validation"}. Review before confirming with the venue.`,
    });
    safetyPoints -= Math.min(6, warningCount * 1.5);
  }

  // Egress checks (guest-based occupant load; IBC 2021 planning check).
  const occupantLoad = guests;
  const requiredTotalExitWidthM = round2((occupantLoad * EGRESS.mmPerPerson) / 1000);
  const requiredExitCount =
    occupantLoad > 1000 ? 4 : occupantLoad > 500 ? 3 : occupantLoad >= 50 ? 2 : 1;
  const leaveOneOutRequiredM = round2(requiredTotalExitWidthM * EGRESS.leaveOneOutRatio);
  const exitWidths = exits.map((ex: any) => num(ex?.widthM ?? ex?.clearWidthM));
  const totalExitWidthM = round2(exitWidths.reduce((a, b) => a + b, 0));
  const widestExitM = exitWidths.length ? Math.max(...exitWidths) : 0;
  const leaveOneOutWidthM = round2(Math.max(0, totalExitWidthM - widestExitM));
  const exitCountShortfall = Math.max(0, requiredExitCount - exits.length);
  const exitWidthShortfall = Math.max(0, round2(requiredTotalExitWidthM - totalExitWidthM));
  const leaveOneOutShortfall = Math.max(0, round2(leaveOneOutRequiredM - leaveOneOutWidthM));
  const narrowExits = exits.filter((ex: any) => num(ex?.widthM ?? ex?.clearWidthM) < EGRESS.minDoorClearWidthM);
  const tightExits = exits.filter((ex: any) => {
    const w = num(ex?.widthM ?? ex?.clearWidthM);
    return w >= EGRESS.minDoorClearWidthM && w < EGRESS.tightExitWidthM;
  });
  const hasEgressIssue =
    exitCountShortfall > 0 || exitWidthShortfall > 0 || leaveOneOutShortfall > 0 || narrowExits.length > 0;

  if (exitCountShortfall > 0) {
    pushCheck({
      id: "EGRESS_EXIT_COUNT_LOW",
      severity: "error",
      title: "Too few exits for the occupant load",
      message:
        `The plan records ${exits.length} exit(s); ${requiredExitCount} independent exit(s) are required for ` +
        `${occupantLoad} guests (${EGRESS.label}).`,
    });
    safetyPoints -= 6;
  }
  if (exitWidthShortfall > 0) {
    pushCheck({
      id: "EGRESS_WIDTH_LOW",
      severity: "error",
      title: "Total exit width is below the egress requirement",
      message:
        `Total exit clear width is ${totalExitWidthM}m; at least ${requiredTotalExitWidthM}m is required for ` +
        `${occupantLoad} guests × ${EGRESS.mmPerPerson} mm/person (${EGRESS.label}). ` +
        `${exitWidthShortfall}m more clear width is needed.`,
    });
    safetyPoints -= 8;
  }
  if (leaveOneOutShortfall > 0 && exits.length > 0) {
    pushCheck({
      id: "EGRESS_LEAVE_ONE_OUT_LOW",
      severity: requiredExitCount >= 2 ? "error" : "warning",
      title: "Losing the widest exit leaves too little egress width",
      message:
        `After losing the widest exit (${widestExitM}m), remaining width is ${leaveOneOutWidthM}m; ` +
        `${leaveOneOutRequiredM}m (50% of ${requiredTotalExitWidthM}m) is required.`,
    });
    safetyPoints -= requiredExitCount >= 2 ? 5 : 2;
  }
  if (narrowExits.length > 0) {
    pushCheck({
      id: "EGRESS_EXIT_TOO_NARROW",
      severity: "error",
      title: "An exit is narrower than the minimum clear width",
      message:
        `${narrowExits.length} exit(s) are narrower than ${EGRESS.minDoorClearWidthM}m: ` +
        `${narrowExits.map((e: any) => `${e?.label || e?.id || "Exit"} ${round2(num(e?.widthM ?? e?.clearWidthM))}m`).join(", ")}.`,
    });
    safetyPoints -= 4;
  } else if (tightExits.length > 0) {
    pushCheck({
      id: "EGRESS_EXIT_WIDTH_TIGHT",
      severity: "warning",
      title: "Exit widths are tight for an assembly event",
      message:
        `${tightExits.length} exit(s) are under ${EGRESS.tightExitWidthM}m (e.g. ` +
        `${tightExits.map((e: any) => `${e?.label || e?.id || "Exit"} ${round2(num(e?.widthM ?? e?.clearWidthM))}m`).join(", ")}). ` +
        `Confirm clear widths with the venue; 1.5m+ is preferred where the crowd is large.`,
    });
    safetyPoints -= 1.5;
  }
  if (hasEgressIssue || tightExits.length > 0) {
    const addExits = Math.max(0, requiredExitCount - exits.length);
    const addWidthM = Math.max(0, round2(requiredTotalExitWidthM - totalExitWidthM));
    pushSuggestion({
      id: "fix_egress",
      type: "layout",
      title:
        addExits > 0
          ? `Add ${addExits} more exit(s) and widen exits`
          : "Add or widen exits to meet egress width",
      message:
        `Provide ${requiredExitCount} independent exits of at least ${EGRESS.minDoorClearWidthM}m clear width ` +
        `totalling ${requiredTotalExitWidthM}m (and at least ${leaveOneOutRequiredM}m remaining after losing any one exit). ` +
        `Keep each 1.0m exit clearance zone free of furniture; confirm real doors with the venue.`,
      priority: "high",
      action: {
        kind: "add_components",
        params: {
          component: "exits",
          addExits,
          addWidthM,
          requiredExitCount,
          requiredTotalExitWidthM,
          leaveOneOutRequiredM,
          minExitWidthM: EGRESS.minDoorClearWidthM,
          currentExitCount: exits.length,
          currentTotalExitWidthM: totalExitWidthM,
        },
      },
    });
  }

  // Aisle checks.
  const aisleWidths = aisleList
    .map((a: any) => num(a?.widthM ?? Math.min(num(a?.width), num(a?.depth))))
    .filter((n: number) => Number.isFinite(n) && n > 0);
  const minAisleWidthM = aisleWidths.length ? Math.min(...aisleWidths) : 0;
  if (aisleList.length === 0 && guests >= 50) {
    pushCheck({
      id: "AISLES_MISSING",
      severity: "warning",
      title: "No circulation aisles are defined",
      message: "Add main and cross aisles so guests can move between seating, buffet and exits without squeezing past chairs.",
    });
    safetyPoints -= 3;
    pushSuggestion({
      id: "add_aisles",
      type: "layout",
      title: "Add guest aisles",
      message: `Include a centre/entry aisle and cross aisle(s) at least ${EGRESS.recommendedAisleM}m wide.`,
      priority: "medium",
      action: {
        kind: "change_layout",
        params: { addAisles: ["cross_aisle", "side_aisle"], minAisleWidthM: EGRESS.recommendedAisleM },
      },
    });
  } else if (aisleList.length > 0 && minAisleWidthM < EGRESS.minAisleAbsoluteM - 0.001) {
    pushCheck({
      id: "AISLE_TOO_NARROW",
      severity: "error",
      title: "An aisle is narrower than the 1.0m planning minimum",
      message: `The narrowest aisle is ${round2(minAisleWidthM)}m; at least ${EGRESS.minAisleAbsoluteM}m is required and ${EGRESS.recommendedAisleM}m is recommended.`,
    });
    safetyPoints -= 3;
    pushSuggestion({
      id: "widen_aisles",
      type: "layout",
      title: "Widen the aisles",
      message: `Widen all guest aisles to at least ${EGRESS.recommendedAisleM}m (minimum ${EGRESS.minAisleAbsoluteM}m).`,
      priority: "high",
      action: {
        kind: "change_layout",
        params: { minAisleWidthM: EGRESS.recommendedAisleM },
      },
    });
  } else if (aisleList.length > 0 && minAisleWidthM < EGRESS.recommendedAisleM - 0.001) {
    pushCheck({
      id: "AISLE_BELOW_RECOMMENDED",
      severity: "warning",
      title: "Narrow aisle detected",
      message: `The narrowest aisle is ${round2(minAisleWidthM)}m; it meets the ${EGRESS.minAisleAbsoluteM}m minimum but ${EGRESS.recommendedAisleM}m is recommended.`,
    });
    safetyPoints -= 1.5;
  }

  if (footprintRatio > 0.85) {
    pushCheck({
      id: "FLOOR_DENSITY_HIGH",
      severity: "warning",
      title: "Objects cover most of the floor",
      message:
        `Placed objects cover ${Math.round(footprintRatio * 100)}% of the room floor. Leave clear circulation and exit ` +
        `zones; remove or resize non-essential items.`,
    });
    safetyPoints -= 2;
    pushSuggestion({
      id: "reduce_density",
      type: "components",
      title: "Remove or resize items to free circulation space",
      message: "Keep at least 15% of the floor clear for movement, service and exit access.",
      priority: "medium",
      action: {
        kind: "change_layout",
        params: { footprintRatio, targetMaxFootprintRatio: 0.85 },
      },
    });
  }
  safetyPoints = Math.round(clamp(safetyPoints, 0, SCORING.weights.safety));

  /* ------------------------------ Composition checks ------------------------ */

  const essentials = buildEssentialRequirements(eventType, layout, guests, openSky, isGrandWedding);
  const missingEssentials: string[] = [];
  let missingDeduction = 0;
  for (const req of essentials) {
    const have = countForEssential(req.key, counts);
    if (have >= req.min) continue;
    missingEssentials.push(req.key);
    const needed = req.min - have;
    missingDeduction += req.critical ? 4 : 2;
    const missing = have <= 0;
    pushCheck({
      id: `ESSENTIAL_${req.key.toUpperCase()}`,
      severity: req.critical && missing ? "error" : "warning",
      title: missing ? `${req.label} missing` : `${req.label} below the plan target`,
      message:
        `${missing ? "No" : `Only ${have}`} ${req.label.toLowerCase()} found; ` +
        `this ${displayLabel} plan (${guests} guests, ${layout}${openSky ? ", open ground" : ""}) needs at least ` +
        `${req.min}${missing ? "" : ` (${needed} more)`}.`,
    });
    const reqPriority: AdvisorPriority = req.priority === "low" && missingEssentials.length > 4 ? "low" : req.priority;
    pushSuggestion({
      id: `add_${req.key}`,
      type: "components",
      title: missing ? `Add ${req.label.toLowerCase()}` : `Add ${needed} more ${req.label.toLowerCase()}`,
      message:
        `Place at least ${req.min} ${req.label.toLowerCase()} in the plan` +
        `${missing ? "" : ` (currently ${have})`} and include them in the BOM.`,
      priority: reqPriority,
      action: {
        kind: "add_components",
        params: {
          component: req.key,
          addCount: needed,
          requiredCount: req.min,
          currentCount: have,
          guestCount: guests,
        },
      },
    });
  }

  // Grand wedding rules (>= 1,000 guests).
  if (isGrandWedding) {
    const tablesCount = (counts.tables ?? 0);
    const requiredTables10 = Math.ceil(guests / GRAND_WEDDING.seatsPerTable);
    const tenSeatTables = classification.tables.filter((t) => num(t?.metadata?.seats) >= GRAND_WEDDING.seatsPerTable).length;
    if (layout === "banquet" && tenSeatTables < requiredTables10) {
      pushCheck({
        id: "GRAND_WEDDING_TABLES",
        severity: "warning",
        title: "Grand wedding banquet should use 10-seat tables",
        message:
          `Grand wedding banquet: ${tablesCount} table(s) placed with up to ${classification.maxTableSeats || 0} seat(s) each; ` +
          `plan about ${requiredTables10} tables at ${GRAND_WEDDING.seatsPerTable} seats for ${guests} guests. ` +
          `Ten-seat tables reduce table count and aisle clutter.`,
      });
      missingDeduction += 2;
      pushSuggestion({
        id: "grand_wedding_10_seat_tables",
        type: "layout",
        title: `Re-plan banquet seating with ${GRAND_WEDDING.seatsPerTable}-seat tables`,
        message:
          `Use about ${requiredTables10} round tables of ${GRAND_WEDDING.seatsPerTable} seats (plus cross aisles and ` +
          `buffet/bars around the perimeter) instead of a larger number of smaller tables.`,
        priority: "medium",
        action: {
          kind: "change_layout",
          params: {
            layoutMode: "banquet",
            tables: requiredTables10,
            seatsPerTable: GRAND_WEDDING.seatsPerTable,
            guestCount: guests,
          },
        },
      });
    }

    const stageTier =
      GRAND_WEDDING.stageTiers.find((t) => guests >= t.minGuests) ??
      GRAND_WEDDING.stageTiers[GRAND_WEDDING.stageTiers.length - 1];
    if (classification.stageObjects.length > 0) {
      const largest = classification.stageObjects.reduce((best, obj) =>
        num(obj.width) * num(obj.depth) > num(best.width) * num(best.depth) ? obj : best
      );
      const stageW = round2(num(largest.width));
      const stageD = round2(num(largest.depth));
      if (stageW < stageTier.widthM - 0.01 || stageD < stageTier.depthM - 0.01) {
        pushCheck({
          id: "GRAND_WEDDING_STAGE",
          severity: "warning",
          title: "Stage is small for a grand wedding",
          message:
            `Largest stage is ${stageW}m × ${stageD}m; for ${guests} guests plan at least ` +
            `${stageTier.widthM}m × ${stageTier.depthM}m so the mandap/ceremony, backdrop and family seating fit.`,
        });
        missingDeduction += 1;
        pushSuggestion({
          id: "grand_wedding_stage",
          type: "components",
          title: `Enlarge the stage to at least ${stageTier.widthM}m × ${stageTier.depthM}m`,
          message: "Scale the stage/mandap to the guest count and keep clear access steps and wings.",
          priority: "medium",
          action: {
            kind: "add_components",
            params: {
              component: "stage",
              resizeTo: { widthM: stageTier.widthM, depthM: stageTier.depthM },
              current: { widthM: stageW, depthM: stageD },
            },
          },
        });
      }
    }

    const crossAisles = aisleList.filter((a: any) => String(a?.type ?? "").includes("cross")).length;
    if (crossAisles < 1) {
      pushCheck({
        id: "GRAND_WEDDING_CROSS_AISLES",
        severity: "warning",
        title: "Add cross aisles for the grand banquet",
        message: "Large banquets need at least one cross aisle (plus side/perimeter aisles) so guests and service staff can move without crossing tables.",
      });
      missingDeduction += 1;
      pushSuggestion({
        id: "grand_wedding_cross_aisles",
        type: "layout",
        title: "Add cross aisles",
        message: `Include at least one cross aisle at ${EGRESS.recommendedAisleM}m+ width through the table block.`,
        priority: "medium",
        action: {
          kind: "change_layout",
          params: { addAisles: ["cross_aisle"], minAisleWidthM: EGRESS.recommendedAisleM },
        },
      });
    }

    pushCheck({
      id: "GRAND_WEDDING_EGRESS",
      severity: "info",
      title: "Grand wedding egress budget",
      message:
        `For ${guests} guests, total exit clear width must be at least ${requiredTotalExitWidthM}m ` +
        `(${guests} × ${EGRESS.mmPerPerson} mm/person, ${EGRESS.codeProfile}), with at least ${requiredExitCount} exits and ` +
        `${leaveOneOutRequiredM}m remaining after losing any one exit. Plan=${exits.length} exit(s), ${totalExitWidthM}m total.`,
    });
  }

  const compositionPoints = Math.round(
    clamp(SCORING.weights.composition - missingDeduction, 0, SCORING.weights.composition)
  );

  const ratios: Record<string, number> = {
    seatingCapacityPerGuest: round2(providedCapacity / Math.max(1, guests)),
    tablesPer100Guests: round2(((counts.tables ?? 0) / Math.max(1, guests)) * 100),
    toiletsPer100Guests: round2(((counts.toilets ?? 0) / Math.max(1, guests)) * 100),
    barsPer100Guests: round2(((counts.bar ?? 0) / Math.max(1, guests)) * 100),
    buffetPer100Guests: round2(((counts.buffet ?? 0) / Math.max(1, guests)) * 100),
    objectFootprintRatio: footprintRatio,
  };
  if (classification.tables.length > 0) {
    ratios.avgSeatsPerTable = round2(classification.tableSeatsTotal / classification.tables.length);
  }

  /* ------------------------------ Budget & planning fee --------------------- */

  const estimate = estimateBudgetRange(eventType, layout, guests, openSky, counts);
  const budgetNotes: string[] = [
    "Planning estimate only — not a vendor quote. Covers venue, catering, seating and basic decor plus placed production items; excludes the planning fee.",
  ];
  const feeInput = eventValue ?? estimate.min;
  const fee = computePlanningFee(feeInput, options.feeConfig);
  let budgetStatus: "unset" | "low" | "ok" | "premium";
  if (eventValue === undefined) budgetStatus = "unset";
  else if (eventValue < estimate.min) budgetStatus = "low";
  else if (eventValue >= estimate.max * PREMIUM_BUDGET_RATIO) budgetStatus = "premium";
  else budgetStatus = "ok";

  let budgetPoints =
    budgetStatus === "unset"
      ? 10
      : budgetStatus === "low"
        ? eventValue! >= estimate.min * 0.8
          ? 8
          : 4
        : 15;

  const advisorBudget: AdvisorBudget = {
    ...(eventValue !== undefined ? { eventValue } : {}),
    estimatedMin: estimate.min,
    estimatedMax: estimate.max,
    status: budgetStatus,
    currency: "INR",
    planningFee: fee.planningFee,
    tier: fee.tier,
    threeDMode: fee.threeDMode,
    notes: budgetNotes,
  };

  if (budgetStatus === "unset") {
    budgetNotes.push(
      `No confirmed budget supplied. Planning fee tier (${fee.tierName}: ${inr(fee.planningFee)}, 3D ${fee.threeDMode}) is shown from the estimated minimum ${inr(estimate.min)}; confirm the event value for the actual fee.`
    );
    pushCheck({
      id: "BUDGET_UNSET",
      severity: "info",
      title: "Budget not provided — planning estimate shown",
      message:
        `Estimated planning range is ${inr(estimate.min)}–${inr(estimate.max)} for ${guests} guests (${layout}${openSky ? ", open ground" : ""}). ` +
        `At the estimated minimum that sits in ${fee.tierName} (planning fee ${inr(fee.planningFee)}, 3D ${fee.threeDMode}). ` +
        `Estimate only — not a quote.`,
    });
    pushSuggestion({
      id: "set_budget",
      type: "budget",
      title: "Set a realistic budget and confirm the tier",
      message:
        `Use ${inr(estimate.min)}–${inr(estimate.max)} as a starting range for ${guests} guests. ` +
        `${fee.tierName} has a flat planning fee of ${inr(fee.planningFee)} (3D mode: ${fee.threeDMode}); update the event value to confirm the tier.`,
      priority: "medium",
      action: {
        kind: "change_budget",
        params: {
          suggestedMinimum: estimate.min,
          suggestedMaximum: estimate.max,
          tier: fee.tier,
          planningFee: fee.planningFee,
          threeDMode: fee.threeDMode,
          currency: "INR",
        },
      },
    });
  } else if (budgetStatus === "low") {
    const gap = Math.max(0, estimate.min - eventValue!);
    budgetNotes.push(
      `Budget ${inr(eventValue!)} is below the realistic minimum ${inr(estimate.min)} (shortfall about ${inr(gap)}).`
    );
    pushCheck({
      id: "BUDGET_LOW",
      severity: "warning",
      title: "Budget is below the realistic range for this plan",
      message:
        `Event value ${inr(eventValue!)} is below the estimated minimum ${inr(estimate.min)} for ${guests} guests ` +
        `(${layout}${openSky ? ", open ground" : ""}). Shortfall is about ${inr(gap)}. ` +
        `Planning estimate only — not a quote.`,
    });
    pushSuggestion({
      id: "raise_budget",
      type: "budget",
      title: `Raise the budget to at least ${inr(estimate.min)}`,
      message:
        `A realistic minimum for this scope is about ${inr(estimate.min)} (typical upper planning range ${inr(estimate.max)}). ` +
        `Either increase the budget or scale the guest count / services to fit ${inr(eventValue!)}.`,
      priority: "high",
      action: {
        kind: "change_budget",
        params: {
          currentBudget: eventValue,
          suggestedMinimum: estimate.min,
          suggestedMaximum: estimate.max,
          gap,
          currency: "INR",
        },
      },
    });

    // Budget-fit scaled-down plan: lower guest count with the lightest feasible layout.
    const budgetLayout = LIGHTER_LAYOUT_BY_LAYOUT[layout] ?? layout;
    const affordableRaw = maxAffordableGuests(eventType, budgetLayout, openSky, counts, eventValue!, guests);
    const lighterMin = LAYOUT_AREA_STANDARDS_M2[budgetLayout].min * openAreaFactor;
    const roomCap = Math.max(0, Math.floor(areaM2 / Math.max(0.01, lighterMin)));
    const affordableGuests = Math.min(affordableRaw, roomCap, guests - 1);
    if (affordableGuests >= 1) {
      pushSuggestion({
        id: "scale_down_guests",
        type: "layout",
        title: `Or scale down to about ${affordableGuests} guests (${budgetLayout})`,
        message:
          `Within ${inr(eventValue!)} the plan fits about ${affordableGuests} guests using ${budgetLayout} layout ` +
          `and fewer production items. Trim optional decor, photo booth, extra bars or buffet counters first.`,
        priority: "high",
        action: {
          kind: "reduce_guests",
          params: {
            fromGuests: guests,
            toGuests: affordableGuests,
            layoutMode: budgetLayout,
            estimatedBudget: eventValue,
            currentLayout: layout,
          },
        },
      });
    } else {
      pushSuggestion({
        id: "scale_down_scope",
        type: "components",
        title: "Or cut production items and simplify the plan",
        message:
          `At ${inr(eventValue!)} even a small ${budgetLayout} plan is tight after fixed costs. Trim stage/tent/` +
          `lighting extras, reduce guest count or raise the budget to at least ${inr(estimate.min)}.`,
        priority: "high",
        action: {
          kind: "add_components",
          params: { remove: ["optional_decor", "extra_bar", "photo_booth"], targetBudget: eventValue },
        },
      });
    }
    pushSuggestion({
      id: "simplify_services",
      type: "components",
      title: "Trim optional services to fit the budget",
      message: "Keep core guest comfort (seating, water, clean toilets, safe exits) and simplify decor, stage and entertainment extras.",
      priority: "medium",
      action: {
        kind: "add_components",
        params: { remove: ["optional_decor", "photo_booth", "extra_bar"], targetBudget: eventValue },
      },
    });
  } else if (budgetStatus === "premium") {
    budgetNotes.push(
      `Budget ${inr(eventValue!)} is above the typical planning range (up to ${inr(estimate.max)}) — room for premium upgrades.`
    );
    pushCheck({
      id: "BUDGET_PREMIUM",
      severity: "info",
      title: "Budget allows premium upgrades",
      message:
        `Event value ${inr(eventValue!)} is above the typical planning range of ${inr(estimate.min)}–${inr(estimate.max)} ` +
        `for ${guests} guests. Consider upgrading decor, stage production, guest experience or the 3D preview.`,
    });
    pushSuggestion({
      id: "premium_upgrade",
      type: "upgrade",
      title: "Add a premium decor and stage upgrade",
      message:
        `With ${inr(eventValue!)} confirmed, upgrade the focal stage backdrop, entrance decor, lighting and guest ` +
        `lounge to match the budget level (${fee.tierName}).`,
      priority: "medium",
      action: {
        kind: "add_components",
        params: {
          components: ["premium_stage", "premium_decor", "feature_lighting", "guest_lounge"],
          tier: fee.tier,
          eventValue,
        },
      },
    });
  } else {
    budgetNotes.push(
      `Budget ${inr(eventValue!)} sits within the planning range ${inr(estimate.min)}–${inr(estimate.max)}.`
    );
    pushCheck({
      id: "BUDGET_OK",
      severity: "info",
      title: "Budget is in the planning range",
      message: `Event value ${inr(eventValue!)} sits within the estimated planning range of ${inr(estimate.min)}–${inr(estimate.max)} for ${guests} guests.`,
    });
  }

  /* ------------------------------ Tier / 3D gating -------------------------- */

  const tier = fee.tier;
  let tierPoints = tier === "tier_3" ? 10 : tier === "tier_2" ? 9 : 7;
  const tier3DDescription =
    tier === "tier_1"
      ? "Tier 1: 2D plan only (3D preview not included)"
      : tier === "tier_2"
        ? "Tier 2: 3D preview is an optional add-on"
        : "Tier 3: 3D walkthrough is included";

  let tierMessage =
    `${fee.tierName} ${tier3DDescription}. Event value ${inr(eventValue ?? estimate.min)}` +
    `${eventValue === undefined ? " (estimated minimum)" : ""}; flat planning fee ${inr(fee.planningFee)} ` +
    `(currency ${fee.currency}), 3D mode "${fee.threeDMode}". Planning fee is billed separately; vendors receive 100% of their accepted quote.`;
  pushCheck({
    id: "PLANNING_FEE_TIER",
    severity: "info",
    title: "Planning fee tier and 3D mode",
    message: tierMessage,
  });

  const requiredTier: "tier_1" | "tier_2" | "tier_3" =
    estimate.min >= 500000 ? "tier_3" : estimate.min >= 200000 ? "tier_2" : "tier_1";
  const tierRank: Record<string, number> = { tier_1: 1, tier_2: 2, tier_3: 3 };
  const tierMismatch = tierRank[tier] < tierRank[requiredTier];
  if (tierMismatch) {
    const minEventValue = TIER_MIN_EVENT_VALUE[requiredTier] ?? 200000;
    const requiredThreeDMode: ThreeDMode =
      requiredTier === "tier_3" ? "included" : requiredTier === "tier_2" ? "optional" : "none";
    tierPoints = Math.max(0, tierPoints - 4);
    pushCheck({
      id: "TIER_MISMATCH",
      severity: "warning",
      title: "Plan scale sits above the current budget tier",
      message:
        `Plan scale (${guests} guests; estimated minimum ${inr(estimate.min)}) fits ${requiredTier.replace("_", " ")} ` +
        `but the supplied event value ${inr(eventValue ?? estimate.min)} falls in ${fee.tierName} ("${fee.threeDMode}" 3D). ` +
        `Confirm the real event value (${inr(minEventValue)}+ for ${requiredTier.replace("_", " ")}) or scale the plan down.`,
    });
    pushSuggestion({
      id: "upgrade_tier",
      type: "upgrade",
      title: `Upgrade to ${requiredTier.replace("_", " ").replace(/^t/, "T")} for this plan scale`,
      message:
        `At an event value of ${inr(minEventValue)} or more, ${requiredTier.replace("_", " ")} applies ` +
        `(3D mode "${requiredThreeDMode}"). This matches the ${guests}-guest plan's estimated minimum of ${inr(estimate.min)}.`,
      priority: "medium",
      action: {
        kind: "upgrade_3d",
        params: {
          requiredTier,
          minEventValue,
          requiredThreeDMode,
          currentTier: tier,
          currentThreeDMode: fee.threeDMode,
          reason: "plan_scale_exceeds_tier",
        },
      },
    });
  }

  if (budgetStatus !== "low") {
    if (tier === "tier_2") {
      pushSuggestion({
        id: "upgrade_3d",
        type: "upgrade",
        title: "Add the optional 3D walkthrough",
        message:
          `${fee.tierName} includes an optional 3D preview — use it to check stage sightlines, decor and guest flow ` +
          `before locking the layout.`,
        priority: budgetStatus === "premium" || capacityStatus === "spacious" ? "medium" : "low",
        action: {
          kind: "upgrade_3d",
          params: {
            tier,
            threeDMode: fee.threeDMode,
            optional: true,
            included: false,
            planningFee: fee.planningFee,
          },
        },
      });
    } else if (tier === "tier_3") {
      pushSuggestion({
        id: "upgrade_3d",
        type: "upgrade",
        title: "Use the included 3D walkthrough",
        message:
          `${fee.tierName} includes the 3D walkthrough at no extra fee — review the stage, decor and guest flow in 3D ` +
          `before sharing the plan with vendors.`,
        priority: budgetStatus === "premium" || capacityStatus === "spacious" ? "medium" : "low",
        action: {
          kind: "upgrade_3d",
          params: {
            tier,
            threeDMode: fee.threeDMode,
            optional: false,
            included: true,
            planningFee: fee.planningFee,
          },
        },
      });
    } else if (budgetStatus === "premium" || capacityStatus === "spacious") {
      pushSuggestion({
        id: "upsell_tier_2",
        type: "upgrade",
        title: "Upgrade to Tier 2 to unlock the 3D preview",
        message:
          `Tier 1 is 2D only. At an event value of ₹2,00,000+ (Tier 2), the flat planning fee is ${inr(9999)} ` +
          `and the optional 3D walkthrough becomes available.`,
        priority: "low",
        action: {
          kind: "upgrade_3d",
          params: {
            requiredTier: "tier_2",
            minEventValue: 200000,
            threeDMode: "optional",
            currentTier: tier,
            currentThreeDMode: fee.threeDMode,
          },
        },
      });
    }
  }

  /* ------------------------------ Alternatives ------------------------------ */

  const alternatives: AdvisorAlternative[] = [];
  const currentRoom = { widthM: round1(widthM), lengthM: round1(lengthM) };

  if (capacityStatus === "cramped") {
    alternatives.push({
      title: `Bigger room for all ${guests} guests`,
      summary:
        `Move the ${guests}-guest ${layout} plan into about ${recommendedWidthM}m × ${recommendedLengthM}m ` +
        `(${recommendedAreaM2} m²) so seating, stage, catering and aisles fit at ${effectiveRec} m²/guest.`,
      room: { widthM: recommendedWidthM, lengthM: recommendedLengthM },
      layoutMode: layout,
      estimatedBudget: estimate.min,
      rationale: `Keeps the full guest list and programme; the current room only gives ${areaPerGuestM2} m²/guest against a ${effectiveMin} m²/guest minimum.`,
    });
  } else if (capacityStatus === "spacious") {
    const targetAreaM2 = round1(guests * effectiveRec * RIGHT_SIZE_BUFFER);
    alternatives.push({
      title: `Right-sized room for ${guests} guests`,
      summary:
        `A room near ${recommendedWidthM}m × ${recommendedLengthM}m (${targetAreaM2} m²) is enough for ` +
        `${layout}; spend the saved venue budget on food, decor or guest experience.`,
      room: { widthM: recommendedWidthM, lengthM: recommendedLengthM },
      layoutMode: layout,
      estimatedBudget: estimate.min,
      rationale: `Current room gives ${areaPerGuestM2} m²/guest, over ${SPACIOUS_RATIO}× the recommended ${effectiveRec} m²/guest; right-sizing cuts wasted area.`,
    });
  } else {
    alternatives.push({
      title: `Space-fit check for ${guests} guests`,
      summary:
        `The current ${currentRoom.widthM}m × ${currentRoom.lengthM}m room is in range for ${guests} guests ` +
        `at ${layout} (${areaPerGuestM2} m²/guest). Keep it and focus on composition and budget.`,
      room: currentRoom,
      layoutMode: layout,
      estimatedBudget: estimate.min,
      rationale: `Area per guest is within the ${effectiveMin}–${effectiveRec} m²/guest planning band.`,
    });
  }

  if (budgetStatus === "low" && eventValue !== undefined) {
    const budgetLayout = LIGHTER_LAYOUT_BY_LAYOUT[layout] ?? layout;
    const affordableRaw = maxAffordableGuests(eventType, budgetLayout, openSky, counts, eventValue, guests);
    const lighterMin = LAYOUT_AREA_STANDARDS_M2[budgetLayout].min * openAreaFactor;
    const roomCap = Math.max(0, Math.floor(areaM2 / Math.max(0.01, lighterMin)));
    const affordableGuests = Math.min(affordableRaw, roomCap, guests - 1);
    const altGuests = Math.max(1, affordableGuests);
    const altCounts = scaleCounts(counts, altGuests / Math.max(1, guests));
    const altEstimate = estimateBudgetRange(eventType, budgetLayout, altGuests, openSky, altCounts);
    alternatives.push({
      title:
        affordableGuests >= 1
          ? `Budget-fit plan: ${altGuests} guests in ${budgetLayout}`
          : `Budget-fit: raise budget or cut production`,
      summary:
        affordableGuests >= 1
          ? `Within ${inr(eventValue)}, run ${altGuests} guests in ${budgetLayout} layout with trimmed production ` +
            `items (estimated minimum ${inr(altEstimate.min)}).`
          : `${inr(eventValue)} does not cover a viable ${budgetLayout} event after fixed costs; raise the budget to at ` +
            `least ${inr(estimate.min)} or remove stage/tent/lighting extras.`,
      room: currentRoom,
      layoutMode: budgetLayout,
      estimatedBudget: eventValue,
      rationale:
        affordableGuests >= 1
          ? "Fits the confirmed budget by reducing guests and switching to a lighter layout instead of over-promising."
          : "Fixed venue and production costs exceed the budget even for a small event.",
    });
  } else if (capacityStatus === "cramped" && maxGuestsInCurrentRoom >= 1) {
    const reducedGuests = Math.max(1, Math.min(guests - 1, maxGuestsInCurrentRoom));
    const altCounts = scaleCounts(counts, reducedGuests / Math.max(1, guests));
    const altEst = estimateBudgetRange(eventType, layout, reducedGuests, openSky, altCounts);
    alternatives.push({
      title: `Fewer guests in the current room (${reducedGuests})`,
      summary:
        `Keep the ${currentRoom.widthM}m × ${currentRoom.lengthM}m room and invite up to ${reducedGuests} guests in ` +
        `${layout} layout (estimated minimum ${inr(altEst.min)}).`,
      room: currentRoom,
      layoutMode: layout,
      estimatedBudget: altEst.min,
      rationale: `At ${effectiveMin} m²/guest the current room holds about ${maxGuestsInCurrentRoom} guests without moving venues.`,
    });
    if (lighterSpaceLayout) {
      const altMin = round2(LAYOUT_AREA_STANDARDS_M2[lighterSpaceLayout].min * openAreaFactor);
      const altCounts2 = scaleCounts(counts, 0.9);
      const altEst2 = estimateBudgetRange(eventType, lighterSpaceLayout, guests, openSky, altCounts2);
      alternatives.push({
        title: `Lighter layout: ${guests} guests in ${lighterSpaceLayout}`,
        summary:
          `${lighterSpaceLayout} layout needs ${altMin} m²/guest, so the same room can fit all ${guests} guests ` +
          `without moving venue (estimated minimum ${inr(altEst2.min)}).`,
        room: currentRoom,
        layoutMode: lighterSpaceLayout,
        estimatedBudget: altEst2.min,
        rationale: `Same guest count in the same room by reducing the footprint per guest from ${effectiveMin} to ${altMin} m²/guest.`,
      });
    }
  } else {
    const altLayout = LIGHTER_LAYOUT_BY_LAYOUT[layout];
    if (altLayout) {
      const altMin = round2(LAYOUT_AREA_STANDARDS_M2[altLayout].min * openAreaFactor);
      const altEst = estimateBudgetRange(eventType, altLayout, guests, openSky, counts);
      alternatives.push({
        title: `Lighter layout option: ${altLayout} for ${guests} guests`,
        summary:
          `${altLayout} layout reduces the footprint to ${altMin} m²/guest (recommended ` +
          `${round2(LAYOUT_AREA_STANDARDS_M2[altLayout].recommended * openAreaFactor)}) and may lower costs ` +
          `(estimated minimum ${inr(altEst.min)}).`,
        room: currentRoom,
        layoutMode: altLayout,
        estimatedBudget: altEst.min,
        rationale: `Alternative layout keeps ${guests} guests and the current room while reducing floor area and production load per guest.`,
      });
    } else {
      const altEst = estimateBudgetRange(eventType, layout, guests, openSky, counts);
      alternatives.push({
        title:
          budgetStatus === "premium"
            ? `Premium experience brief for ${guests} guests`
            : `Structured ${layout} brief for ${guests} guests`,
        summary:
          budgetStatus === "premium"
            ? `Keep ${layout} in the current room and add premium stage, decor, lighting and guest lounge touches ` +
              `(planning range ${inr(altEst.min)}–${inr(altEst.max)}).`
            : `Keep ${layout} in the current room, tighten the service plan and confirm the budget range ` +
              `(${inr(altEst.min)}–${inr(altEst.max)}).`,
        room: currentRoom,
        layoutMode: layout,
        estimatedBudget: budgetStatus === "premium" ? eventValue : altEst.min,
        rationale:
          budgetStatus === "premium"
            ? "Uses the available budget for upgrades instead of changing the room or layout."
            : "The layout already matches the guest count and room; the next step is budget and composition polish.",
      });
    }
    // Always provide a second concrete brief when budget is premium (upgrade room/layout).
    if (alternatives.length < 2) {
      const altEst = estimateBudgetRange(eventType, layout, guests, openSky, counts);
      alternatives.push({
        title: `Premium upgrade brief for ${guests} guests`,
        summary:
          `Keep the room and ${layout} layout, add premium decor, lounge and 3D review within ` +
          `${inr(eventValue ?? altEst.min)}.`,
        room: currentRoom,
        layoutMode: layout,
        estimatedBudget: eventValue ?? altEst.max,
        rationale: "Spends the available headroom on guest experience and production value without changing capacity.",
      });
    }
  }
  if (alternatives.length < 2) {
    const altEst = estimateBudgetRange(eventType, layout, guests, openSky, counts);
    alternatives.push({
      title: `Same-scope brief for ${guests} guests`,
      summary:
        `Keep ${layout} in the current room and complete the missing zones; planning range ${inr(altEst.min)}–${inr(altEst.max)}.`,
      room: currentRoom,
      layoutMode: layout,
      estimatedBudget: altEst.min,
      rationale: "Preserves the confirmed brief while closing the gaps listed in checks.",
    });
  }

  /* ------------------------------ Scoring & summary ------------------------- */

  let roomPoints: number;
  if (capacityStatus === "cramped") {
    roomPoints = Math.round(5 * clamp(areaPerGuestM2 / Math.max(0.01, effectiveMin), 0, 1));
  } else if (capacityStatus === "spacious") {
    roomPoints = 22;
  } else if (areaPerGuestM2 >= effectiveRec) {
    roomPoints = 24;
  } else {
    const frac = clamp((areaPerGuestM2 - effectiveMin) / Math.max(0.01, effectiveRec - effectiveMin), 0, 1);
    roomPoints = Math.round(18 + 6 * frac);
  }
  const capacityPoints = roomPoints + seatingPoints;

  const rawScore = capacityPoints + safetyPoints + compositionPoints + budgetPoints + tierPoints;
  const score = Math.round(clamp(rawScore, 0, 100));
  const grade = gradeForScore(score);
  const errorChecks = checks.filter((c) => c.severity === "error");
  const warningChecks = checks.filter((c) => c.severity === "warning");
  const feasible = errorChecks.length === 0;

  const sortedSuggestions = suggestions
    .map((s, index) => ({ s, index }))
    .sort((a, b) => {
      const rank: Record<AdvisorPriority, number> = { high: 0, medium: 1, low: 2 };
      return rank[a.s.priority] - rank[b.s.priority] || a.index - b.index;
    })
    .map((x) => x.s);
  const dedupedSuggestions = sortedSuggestions.filter(
    (s, i) => sortedSuggestions.findIndex((x) => x.id === s.id) === i
  );

  const highPriority = dedupedSuggestions.filter((s) => s.priority === "high").length;
  let summary: string;
  if (feasible) {
    const gaps = missingEssentials.length;
    summary =
      `Plan scores ${score}/100 (${grade}) and passes the blocking checks` +
      `${gaps > 0 ? ` with ${gaps} composition gap(s)` : ""}. ` +
      `${dedupedSuggestions.length > 0 ? `${dedupedSuggestions.length} suggestion(s), ${highPriority} high priority.` : "No changes needed."}`;
  } else {
    const reasons: string[] = [];
    if (capacityStatus === "cramped") reasons.push("the room is too small for the guest count");
    if (seatingShortfall > 0) reasons.push("seating capacity is short");
    if (hasEgressIssue) reasons.push("egress exits/width fall short");
    if (errorCount > 0) reasons.push("layout validation has errors");
    if (reasons.length === 0) reasons.push("error checks need review");
    summary = `Plan scores ${score}/100 (${grade}) and is not feasible as drawn: ${reasons.join(", ")}. ${highPriority} high-priority fix(es) listed.`;
  }

  return {
    designId: options.designId ?? (plan as any).designId ?? null,
    score,
    grade,
    feasible,
    summary,
    checks,
    suggestions: dedupedSuggestions,
    room: advisorRoom,
    budget: advisorBudget,
    composition: {
      countsByType: counts,
      missingEssentials,
      ratios,
    },
    alternatives,
  };
}

/* -------------------------------------------------------------------------- */
/* Saved-design service (owner check + planning fee config)                   */
/* -------------------------------------------------------------------------- */

export class PlanQualityAdvisorService {
  /**
   * Review a saved design. Owner (or admin) only. Loads admin planning-fee
   * config (falls back to defaults) and returns the deterministic advice plus
   * the threshold snapshot used.
   */
  static async adviseDesign(
    designId: string,
    user: { uid?: string; role?: string } | null | undefined,
    input: { eventValue?: unknown; budget?: unknown; guestCount?: unknown } = {}
  ): Promise<{ advisor: PlanQualityAdvisor; thresholds: typeof PLAN_QUALITY_ADVISOR_THRESHOLDS }> {
    const id = typeof designId === "string" ? designId.trim() : "";
    if (!id) {
      throw new DesignInputError("designId is required.", "DESIGN_ID_REQUIRED", 400);
    }
    const design = await DesignService.getDesign(id);
    if (!design) {
      throw new DesignInputError("Design not found.", "DESIGN_NOT_FOUND", 404);
    }
    if (design.ownerId !== user?.uid && user?.role !== "admin") {
      throw new DesignInputError("You do not have access to this design.", "DESIGN_FORBIDDEN", 403);
    }
    const feeConfig = await loadPlanningFeesConfig();
    const advisor = buildPlanQualityAdvice(design, {
      eventValue: input?.eventValue,
      budget: input?.budget,
      guestCount: input?.guestCount,
      feeConfig,
      designId: design.designId,
    });
    return { advisor, thresholds: PLAN_QUALITY_ADVISOR_THRESHOLDS };
  }
}
