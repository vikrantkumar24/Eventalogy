/**
 * Dynamic AI/template work orders (Eventalogy V2 — 31 Dec 2026).
 *
 * - Draft work orders are generated deterministically from a saved design /
 *   event plan (vendor and venue formats are separate). AI never supplies
 *   prices — vendors quote their own rates. Optional LLM enrichment is not
 *   required for the deterministic template path.
 * - Admin sends a work order: 24h response window for onboarded partners
 *   (partnerId present) or 36h for external contacts (override allowed).
 * - Vendor/partner quote, accept, decline; owner changes/revise/approve/reject
 *   with delta added to the final unpaid milestone (paid milestones untouched).
 * - Share links are login-gated tokens (GET /api/work-orders/shared/:token
 *   requires Firebase auth). There is no public unauthenticated route.
 */

import crypto from "crypto";
import { db } from "../config/firebase";
import {
  asRecord,
  cleanString,
  isAdminUser,
  platformError,
  stripUndefined,
  toFiniteNumber,
} from "./platform_v2_common";
import {
  PAYMENT_MODELS,
  getTranchesForModel,
  isValidPaymentModel,
  normalizeStoredPaymentModel,
  type ResolvedPaymentModelKey,
} from "./payment_models";
import { OutboundMessageService, type OutboxRecord } from "./outbound_message_service";

export const WORK_ORDERS_COLLECTION = "work_orders";
export const WORK_ORDER_VERSIONS_COLLECTION = "work_order_versions";
export const WORK_ORDER_CHANGES_COLLECTION = "work_order_changes";
export const WORK_ORDER_SHARES_COLLECTION = "work_order_shares";

export const DEFAULT_ONBOARDED_WINDOW_HOURS = 24;
export const DEFAULT_EXTERNAL_WINDOW_HOURS = 36;

/** Client payment is allowed only after the vendor accepts (or a change is approved). */
export const WORK_ORDER_PAYMENT_READY_STATUSES: WorkOrderStatus[] = [
  "accepted",
  "change_approved",
];

export const WORK_ORDER_AI_TIMEOUT_MS = 12000;
export const MAX_WORK_ORDER_AI_TITLE_CHARS = 140;
export const MAX_WORK_ORDER_AI_SCOPE_NOTES_CHARS = 600;
export const MAX_WORK_ORDER_AI_SCHEDULE_NOTES_CHARS = 400;

export type WorkOrderType = "vendor" | "venue";
export type WorkOrderStatus =
  | "draft"
  | "sent"
  | "accepted"
  | "declined"
  | "expired"
  | "change_pending_vendor"
  | "change_pending_owner"
  | "change_approved"
  | "cancelled";

export const WORK_ORDER_STATUSES: WorkOrderStatus[] = [
  "draft",
  "sent",
  "accepted",
  "declined",
  "expired",
  "change_pending_vendor",
  "change_pending_owner",
  "change_approved",
  "cancelled",
];

export interface WorkOrderScopeItem {
  itemName: string;
  specification?: string;
  unit: string;
  quantity: number;
  rateType?: string;
  rate: number;
  amount: number;
  notes?: string;
}

export interface WorkOrderMilestone {
  key: string;
  label: string;
  ratio: number;
  amount: number;
  status: string;
  paidAt?: string;
}

export interface WorkOrderPaymentSchedule {
  model: string;
  total: number;
  milestones: WorkOrderMilestone[];
  creditAdjustments: Array<Record<string, any>>;
}

export interface WorkOrderRecord {
  workOrderId: string;
  ownerId: string;
  eventId?: string | null;
  designId?: string | null;
  type: WorkOrderType;
  partnerId?: string | null;
  entityId?: string | null;
  externalContact?: {
    name?: string;
    phone?: string;
    whatsapp?: string;
    email?: string;
    city?: string;
  } | null;
  title: string;
  status: WorkOrderStatus;
  version: number;
  scopeItems: WorkOrderScopeItem[];
  /** Concise professional scope summary (deterministic base, optionally AI-enriched). */
  scopeNotes?: string;
  /** Concise schedule notes (deterministic base, optionally AI-enriched). */
  scheduleNotes?: string;
  /** True when an LLM supplied title/notes for this draft (never quantities/rates/prices). */
  aiEnriched?: boolean;
  schedule: Record<string, any>;
  venueDetails?: Record<string, any> | null;
  vendorRequirements?: Record<string, any> | null;
  subtotal: number;
  taxes: number;
  quotedTotal: number;
  acceptedQuoteTotal: number;
  paymentSchedule: WorkOrderPaymentSchedule;
  responseWindowHours: number;
  responseDueAt?: string | null;
  pendingChangeId?: string | null;
  latestShareToken?: string | null;
  vendorQuote?: Record<string, any> | null;
  backupRecommendations?: Array<Record<string, any>>;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

export interface WorkOrderChangeRecord {
  changeId: string;
  workOrderId: string;
  description: string;
  requestedBy: string;
  deltaItems: WorkOrderScopeItem[];
  updatedScopeItems?: WorkOrderScopeItem[] | null;
  status: "pending_vendor" | "pending_owner" | "approved" | "rejected";
  vendorRevision?: {
    scopeItems: WorkOrderScopeItem[];
    revisedTotal: number;
    notes?: string;
    revisedBy: string;
    revisedAt: string;
  } | null;
  delta?: number;
  previousAcceptedTotal?: number;
  approvedAt?: string;
  approvedBy?: string;
  rejectedAt?: string;
  rejectedBy?: string;
  rejectReason?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

function nowIso(): string {
  return new Date().toISOString();
}

function roundMoney(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function mapDocs(snap: any): Array<{ id: string; data: Record<string, any> }> {
  const docs = Array.isArray(snap?.docs) ? snap.docs : [];
  return docs.map((d: any) => ({
    id: String(d.id || ""),
    data: asRecord(typeof d.data === "function" ? d.data() : d.data),
  }));
}

function appBaseUrl(): string {
  // Work-order share pages live on the website (Firebase login + view-only order),
  // not inside the partner app shell.
  return (
    cleanString(process.env.WORK_ORDER_PUBLIC_URL, 500) ||
    cleanString(process.env.EVENTOLOGY_WEB_URL, 500) ||
    cleanString(process.env.EVENTOLOGY_APP_URL, 500) ||
    "https://eventalogy.com"
  ).replace(/\/+$/, "");
}

// ── Scope items & payment schedules ──────────────────────────────────────────

export function normalizeScopeItems(
  rawItems: unknown,
  options: { requireItems?: boolean; fieldName?: string } = {}
): WorkOrderScopeItem[] {
  const fieldName = options.fieldName || "scopeItems";
  if (!Array.isArray(rawItems)) {
    if (options.requireItems) {
      throw platformError(`${fieldName} must be a non-empty array.`, 400, "INVALID_SCOPE_ITEMS");
    }
    return [];
  }
  if (options.requireItems && rawItems.length === 0) {
    throw platformError(`${fieldName} must be a non-empty array.`, 400, "INVALID_SCOPE_ITEMS");
  }
  return rawItems.map((raw, index) => {
    const item = asRecord(raw);
    const itemName = cleanString(item.itemName ?? item.name ?? item.description, 240);
    if (!itemName) {
      throw platformError(`${fieldName}[${index}].itemName is required.`, 400, "INVALID_SCOPE_ITEMS");
    }
    const quantity = toFiniteNumber(item.quantity);
    if (quantity === undefined || quantity <= 0) {
      throw platformError(
        `${fieldName}[${index}].quantity must be a number greater than 0.`,
        400,
        "INVALID_SCOPE_ITEMS"
      );
    }
    const rateNum = toFiniteNumber(item.rate ?? item.unitRate ?? item.price);
    const rate = rateNum !== undefined && rateNum >= 0 ? rateNum : 0;
    if (rateNum !== undefined && rateNum < 0) {
      throw platformError(`${fieldName}[${index}].rate cannot be negative.`, 400, "INVALID_SCOPE_ITEMS");
    }
    const amountNum = toFiniteNumber(item.amount);
    const amount =
      amountNum !== undefined && amountNum >= 0 ? roundMoney(amountNum) : roundMoney(quantity * rate);
    const rateTypeRaw = cleanString(item.rateType, 30).toLowerCase();
    const rateType =
      rateTypeRaw === "one_time" || rateTypeRaw === "one-time" || rateTypeRaw === "onetime"
        ? "one_time"
        : rateTypeRaw === "both"
        ? "both"
        : "rental";
    const out: WorkOrderScopeItem = {
      itemName,
      unit: cleanString(item.unit, 60) || "unit",
      quantity,
      rateType,
      rate: roundMoney(rate),
      amount,
    };
    const specification = cleanString(item.specification, 1000);
    if (specification) out.specification = specification;
    const notes = cleanString(item.notes, 1000);
    if (notes) out.notes = notes;
    return out;
  });
}

function sumScopeAmounts(items: WorkOrderScopeItem[]): number {
  return roundMoney(items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0));
}

export function buildPaymentSchedule(
  modelInput: unknown,
  total = 0
): WorkOrderPaymentSchedule {
  const normalized = normalizeStoredPaymentModel(modelInput);
  const model: ResolvedPaymentModelKey =
    normalized && normalized !== "legacy_25_50_25" ? normalized : "30_50_20";
  const tranches = getTranchesForModel(model);
  const safeTotal = roundMoney(Math.max(0, Number(total) || 0));
  let allocated = 0;
  const milestones: WorkOrderMilestone[] = tranches.map((t, index) => {
    const isLast = index === tranches.length - 1;
    const amount = isLast
      ? roundMoney(Math.max(0, safeTotal - allocated))
      : roundMoney(safeTotal * t.ratio);
    allocated = roundMoney(allocated + amount);
    return {
      key: t.key,
      label: t.label,
      ratio: t.ratio,
      amount,
      status: "pending",
    };
  });
  return { model, total: safeTotal, milestones, creditAdjustments: [] };
}

/** Recompute unpaid milestone amounts for a new accepted total (paid milestones untouched). */
export function recalculateScheduleForTotal(
  schedule: WorkOrderPaymentSchedule | undefined | null,
  newTotal: number,
  fallbackModel: unknown = "30_50_20"
): WorkOrderPaymentSchedule {
  const total = roundMoney(Math.max(0, Number(newTotal) || 0));
  const base = schedule && Array.isArray(schedule.milestones)
    ? schedule
    : buildPaymentSchedule(fallbackModel, 0);
  const milestones: WorkOrderMilestone[] = base.milestones.map((m) => ({ ...m }));
  const paidSum = milestones
    .filter((m) => m.status === "paid")
    .reduce((sum, m) => sum + (Number(m.amount) || 0), 0);
  const unpaid = milestones.filter((m) => m.status !== "paid");
  if (unpaid.length > 0) {
    const remaining = roundMoney(Math.max(0, total - paidSum));
    const ratioSum = unpaid.reduce((sum, m) => sum + (Number(m.ratio) || 0), 0);
    let allocated = 0;
    unpaid.forEach((m, idx) => {
      const isLast = idx === unpaid.length - 1;
      if (isLast) {
        m.amount = roundMoney(Math.max(0, remaining - allocated));
      } else if (ratioSum > 0) {
        m.amount = roundMoney(remaining * ((Number(m.ratio) || 0) / ratioSum));
      } else {
        m.amount = roundMoney(remaining / unpaid.length);
      }
      allocated = roundMoney(allocated + m.amount);
    });
  }
  return {
    model: base.model || "30_50_20",
    total,
    milestones,
    creditAdjustments: Array.isArray(base.creditAdjustments) ? [...base.creditAdjustments] : [],
  };
}

/**
 * Apply an approved change delta to the final unpaid milestone. If the last
 * milestone is already paid, the next (last remaining) unpaid milestone absorbs
 * the delta; paid milestones are never modified. If every milestone is paid:
 *   - positive delta appends a new unpaid adjustment milestone
 *   - negative delta records a credit adjustment
 */
export function applyDeltaToSchedule(
  schedule: WorkOrderPaymentSchedule | undefined | null,
  deltaInput: number,
  changeId: string,
  newTotal?: number
): WorkOrderPaymentSchedule {
  const delta = roundMoney(Number(deltaInput) || 0);
  const base = schedule && Array.isArray(schedule.milestones)
    ? schedule
    : buildPaymentSchedule("30_50_20", 0);
  const milestones: WorkOrderMilestone[] = base.milestones.map((m) => ({ ...m }));
  const creditAdjustments = Array.isArray(base.creditAdjustments)
    ? base.creditAdjustments.map((c) => ({ ...c }))
    : [];
  const unpaid = milestones.filter((m) => m.status !== "paid");

  if (unpaid.length > 0) {
    // The final unpaid milestone (if the final milestone is paid, this picks the
    // last remaining unpaid one — never touches a paid milestone).
    const target = unpaid[unpaid.length - 1];
    target.amount = roundMoney(Math.max(0, (Number(target.amount) || 0) + delta));
  } else if (delta > 0) {
    milestones.push({
      key: `adjustment_${changeId}`,
      label: "Approved change adjustment",
      ratio: 0,
      amount: delta,
      status: "pending",
    });
  } else if (delta < 0) {
    creditAdjustments.push({
      id: `credit_${changeId}`,
      changeId,
      amount: delta,
      note: "Credit for approved reduction after all milestones were paid.",
    });
  }

  const previousTotal = Number(base.total) || 0;
  const total =
    newTotal !== undefined && Number.isFinite(Number(newTotal))
      ? roundMoney(Number(newTotal))
      : roundMoney(previousTotal + delta);

  return {
    model: base.model || "30_50_20",
    total,
    milestones,
    creditAdjustments,
  };
}

// ── Message templates (AI-style generated text; deterministic templates) ────

export function buildWorkOrderMessage(
  kind:
    | "work_order_sent"
    | "change_requested"
    | "change_revised"
    | "change_approved"
    | "change_rejected"
    | "quote_accepted"
    | "work_order_declined",
  wo: WorkOrderRecord,
  options: { sharePath?: string; change?: WorkOrderChangeRecord | any; appUrl?: string } = {}
): { subject: string; body: string } {
  const baseUrl = (options.appUrl || appBaseUrl()).replace(/\/+$/, "");
  const link = options.sharePath
    ? `${baseUrl}${options.sharePath.startsWith("/") ? "" : "/"}${options.sharePath}`
    : `${baseUrl}/work-orders/${wo.workOrderId}`;
  const scopeLines = (wo.scopeItems || [])
    .slice(0, 8)
    .map((i) => `• ${i.itemName} — ${i.quantity} ${i.unit}${i.rate ? ` @ ₹${i.rate}` : ""}`);
  const scopeText = scopeLines.length ? `\nScope:\n${scopeLines.join("\n")}` : "";
  const deadline = wo.responseDueAt ? `\nPlease respond by ${wo.responseDueAt}.` : "";

  switch (kind) {
    case "work_order_sent":
      return {
        subject: `New Eventalogy work order ${wo.workOrderId}: ${wo.title}`,
        body:
          `Hello${wo.externalContact?.name ? ` ${wo.externalContact.name}` : ""}, ` +
          `Eventalogy has issued work order ${wo.workOrderId} for "${wo.title}".${scopeText}\n` +
          `Open the work order (login required): ${link}${deadline}\n` +
          `Please add your rates and accept or decline within the response window.`,
      };
    case "change_requested":
      return {
        subject: `Change requested on work order ${wo.workOrderId}`,
        body:
          `A change was requested on work order ${wo.workOrderId} ("${wo.title}"): ` +
          `${options.change?.description || "Scope update"}.${scopeText}\n` +
          `Please review and submit your revised quote in Eventalogy: ${link}`,
      };
    case "change_revised":
      return {
        subject: `Revised quote for change on work order ${wo.workOrderId}`,
        body:
          `The partner submitted a revised quote of ₹${options.change?.vendorRevision?.revisedTotal ?? 0} ` +
          `for work order ${wo.workOrderId}. Review and approve/reject in Eventalogy: ${link}`,
      };
    case "change_approved":
      return {
        subject: `Change approved on work order ${wo.workOrderId}`,
        body:
          `The owner approved the change on work order ${wo.workOrderId} ("${wo.title}"). ` +
          `Updated accepted total: ₹${wo.acceptedQuoteTotal}. Change delta: ₹${options.change?.delta ?? 0}.${scopeText}\n` +
          `View the updated work order: ${link}`,
      };
    case "change_rejected":
      return {
        subject: `Change not approved on work order ${wo.workOrderId}`,
        body:
          `The owner did not approve the requested change on work order ${wo.workOrderId}. ` +
          `Nothing further is confirmed and the existing accepted scope/total stays unchanged. View: ${link}`,
      };
    case "quote_accepted":
      return {
        subject: `Work order ${wo.workOrderId} accepted`,
        body:
          `Work order ${wo.workOrderId} ("${wo.title}") was accepted at ₹${wo.acceptedQuoteTotal}.${scopeText}\n` +
          `View: ${link}`,
      };
    case "work_order_declined":
    default:
      return {
        subject: `Work order ${wo.workOrderId} declined`,
        body:
          `Work order ${wo.workOrderId} ("${wo.title}") was declined` +
          `${wo.declineReason ? `: ${wo.declineReason}` : ""}. View: ${link}`,
      };
  }
}

// ── Optional AI copy enrichment (never changes quantities/rates/prices) ─────

export interface WorkOrderAiEnrichment {
  title?: string;
  scopeNotes?: string;
  scheduleNotes?: string;
}

function hasWorkOrderAiKey(): boolean {
  return Boolean(
    (process.env.OPENROUTER_API_KEY || "").trim() || (process.env.GEMINI_API_KEY || "").trim()
  );
}

function collapseNote(value: unknown, maxChars: number): string {
  if (typeof value !== "string") return "";
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.slice(0, maxChars);
}

export function buildDeterministicScopeNotes(
  type: WorkOrderType,
  scopeItems: WorkOrderScopeItem[]
): string {
  const items = (scopeItems || []).slice(0, 12).map((item) => {
    const spec = item.specification ? ` (${item.specification})` : "";
    return `${item.quantity} ${item.unit} ${item.itemName}${spec}`;
  });
  const intro = type === "vendor" ? "Vendor scope" : "Venue scope";
  const body = items.length ? items.join("; ") : "scope to be confirmed with the partner";
  const tail =
    type === "vendor"
      ? " Rates to be quoted by the vendor; quantities are fixed from the saved plan."
      : " Venue facilities and timings to be confirmed by the venue.";
  return collapseNote(`${intro}: ${body}.${tail}`, MAX_WORK_ORDER_AI_SCOPE_NOTES_CHARS);
}

export function buildDeterministicScheduleNotes(schedule: Record<string, any>): string {
  const s = asRecord(schedule);
  const bits: string[] = [];
  const eventDate = cleanString(s.eventDate, 100);
  if (eventDate) bits.push(`Event date: ${eventDate}.`);
  const timings: string[] = [];
  const timingFields: Array<[string, string]> = [
    ["loadIn", "load-in"],
    ["setup", "setup"],
    ["show", "show"],
    ["strike", "strike"],
  ];
  for (const [key, label] of timingFields) {
    const value = cleanString(s[key], 100);
    if (value) timings.push(`${label} ${value}`);
  }
  if (timings.length > 0) bits.push(`Schedule: ${timings.join(", ")}.`);
  if (bits.length === 0) {
    bits.push("Event date and timings to be confirmed with the partner.");
  } else {
    bits.push("Exact timings to be confirmed with the partner.");
  }
  return collapseNote(bits.join(" "), MAX_WORK_ORDER_AI_SCHEDULE_NOTES_CHARS);
}

function parseLooseJson(text: string): any | null {
  const cleaned = String(text || "")
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/i, "")
    .trim();
  const candidates = [cleaned];
  const firstObj = cleaned.indexOf("{");
  const lastObj = cleaned.lastIndexOf("}");
  if (firstObj >= 0 && lastObj > firstObj) candidates.push(cleaned.slice(firstObj, lastObj + 1));
  const firstArr = cleaned.indexOf("[");
  const lastArr = cleaned.lastIndexOf("]");
  if (firstArr >= 0 && lastArr > firstArr) candidates.push(cleaned.slice(firstArr, lastArr + 1));
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === "object") return parsed;
    } catch {
      // try next candidate
    }
  }
  return null;
}

/**
 * Validate and normalize LLM copy output. Only title/scopeNotes/scheduleNotes
 * are accepted; quantities, rates, prices or any other keys are ignored.
 */
export function parseWorkOrderAiEnrichment(
  text: string,
  candidateCount: number
): Map<number, WorkOrderAiEnrichment> {
  const out = new Map<number, WorkOrderAiEnrichment>();
  if (!Number.isFinite(candidateCount) || candidateCount <= 0) return out;
  const parsed = parseLooseJson(text);
  if (!parsed) return out;

  let entries: any[] = [];
  if (Array.isArray(parsed)) entries = parsed;
  else if (Array.isArray(parsed.workOrders)) entries = parsed.workOrders;
  else if (Array.isArray(parsed.items)) entries = parsed.items;
  else if (Array.isArray(parsed.results)) entries = parsed.results;
  else if (parsed.title || parsed.scopeNotes || parsed.scheduleNotes) entries = [parsed];

  for (let i = 0; i < entries.length; i++) {
    const raw = entries[i];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const indexRaw = raw.index !== undefined ? Number(raw.index) : i;
    if (!Number.isInteger(indexRaw) || indexRaw < 0 || indexRaw >= candidateCount) continue;
    const title = collapseNote(
      raw.title ?? raw.workOrderTitle,
      MAX_WORK_ORDER_AI_TITLE_CHARS
    );
    const scopeNotes = collapseNote(
      raw.scopeNotes ?? raw.scope_notes ?? raw.scope,
      MAX_WORK_ORDER_AI_SCOPE_NOTES_CHARS
    );
    const scheduleNotes = collapseNote(
      raw.scheduleNotes ?? raw.schedule_notes ?? raw.schedule,
      MAX_WORK_ORDER_AI_SCHEDULE_NOTES_CHARS
    );
    if (!title && !scopeNotes && !scheduleNotes) continue;
    const existing = out.get(indexRaw) || {};
    out.set(indexRaw, {
      ...existing,
      ...(title ? { title } : {}),
      ...(scopeNotes ? { scopeNotes } : {}),
      ...(scheduleNotes ? { scheduleNotes } : {}),
    });
  }
  return out;
}

interface WorkOrderAiCandidateInput {
  type: WorkOrderType;
  candidateName: string;
  scopeItems: WorkOrderScopeItem[];
}

async function generateWorkOrderAiEnrichment(input: {
  design: Record<string, any> | null;
  event: Record<string, any> | null;
  eventTitle: string;
  schedule: Record<string, any>;
  candidates: WorkOrderAiCandidateInput[];
}): Promise<Map<number, WorkOrderAiEnrichment>> {
  if (!hasWorkOrderAiKey() || input.candidates.length === 0) return new Map();
  try {
    // Lazy require keeps non-AI runs free of LLM provider imports.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { getLLMProvider } = require("../llm/provider");
    const llm = getLLMProvider({ role: "chat", temperature: 0.2, maxTokens: 900 });
    const design = asRecord(input.design);
    const event = asRecord(input.event);
    const objects = Array.isArray(design.objects) ? design.objects : [];
    const objectGroups = new Map<string, number>();
    for (const raw of objects) {
      const obj = asRecord(raw);
      const label = cleanString(obj.label || obj.type, 120);
      if (label) objectGroups.set(label, (objectGroups.get(label) || 0) + 1);
    }
    const bom = Array.isArray(design.bom) ? design.bom : [];
    const room = asRecord(design.room);
    const payload = {
      eventTitle: input.eventTitle,
      design: input.design
        ? {
            title: cleanString(design.eventTitle || design.title, 200) || null,
            eventType: cleanString(design.eventType, 120) || null,
            guestCount: Number.isFinite(Number(design.guestCount))
              ? Number(design.guestCount)
              : null,
            style: asRecord(design.style),
            room: {
              lengthM: Number(room.lengthM) || null,
              widthM: Number(room.widthM) || null,
              ceilingHeightM: Number(room.ceilingHeightM) || null,
              openSky: room.openSky === true,
            },
            objects: Array.from(objectGroups.entries())
              .slice(0, 30)
              .map(([label, count]) => ({ label, count })),
            bom: bom.slice(0, 30).map((raw: any) => {
              const line = asRecord(raw);
              return {
                label: cleanString(line.label || line.itemType, 160),
                quantity: Number(line.quantity) || 0,
                unit: cleanString(line.unit, 40) || "unit",
              };
            }),
          }
        : null,
      event: input.event
        ? {
            title: cleanString(event.title || event.name, 200) || null,
            eventDate: cleanString(event.eventDate || event.date, 100) || null,
            city: cleanString(event.city, 120) || null,
            guestCount: Number.isFinite(Number(event.guestCount))
              ? Number(event.guestCount)
              : null,
          }
        : null,
      schedule: input.schedule,
      candidates: input.candidates.map((candidate, index) => ({
        index,
        type: candidate.type,
        name: candidate.candidateName || null,
        scopeItems: candidate.scopeItems.slice(0, 30).map((item) => ({
          itemName: item.itemName,
          specification: item.specification || null,
          unit: item.unit,
          quantity: item.quantity,
        })),
      })),
    };
    const systemPrompt = [
      "You write concise, professional work-order copy for event vendors and venues in India.",
      "Return strict JSON only, no markdown fences or extra prose, in this exact shape:",
      '{"workOrders":[{"index":0,"title":"...","scopeNotes":"...","scheduleNotes":"..."}]}',
      "Include one entry per candidate index using its candidate type, name and scope items.",
      "NEVER invent, change or mention quantities, rates, prices, taxes, discounts or contacts; do not quote prices.",
      "Limits: title <= 120 characters, scopeNotes <= 500 characters, scheduleNotes <= 300 characters. Plain professional English.",
    ].join("\n");
    const invokePromise = llm.invoke([
      { role: "system", content: systemPrompt },
      { role: "user", content: JSON.stringify(payload) },
    ]);
    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
    const timeoutPromise = new Promise((_, reject) => {
      timeoutHandle = setTimeout(
        () => reject(new Error("Work-order AI enrichment timed out")),
        WORK_ORDER_AI_TIMEOUT_MS
      );
    });
    let response: any;
    try {
      response = await Promise.race([invokePromise, timeoutPromise]);
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    }
    let text = "";
    if (typeof response?.content === "string") text = response.content;
    else if (Array.isArray(response?.content)) {
      text = response.content
        .map((part: any) =>
          typeof part === "string" ? part : typeof part?.text === "string" ? part.text : ""
        )
        .join("\n");
    }
    if (typeof response?.text === "string" && response.text.length > text.length) {
      text = response.text;
    }
    return parseWorkOrderAiEnrichment(text, input.candidates.length);
  } catch (err: any) {
    console.warn(
      "[WorkOrderService] AI enrichment unavailable; using deterministic builder:",
      err?.message || err
    );
    return new Map();
  }
}

// ── Service ──────────────────────────────────────────────────────────────────

export class WorkOrderService {
  private static async readWorkOrder(id: string): Promise<WorkOrderRecord | null> {
    const snap = await db.collection(WORK_ORDERS_COLLECTION).doc(id).get();
    if (!snap.exists) return null;
    const data = asRecord(snap.data());
    return { ...data, workOrderId: String(data.workOrderId || snap.id || id) } as WorkOrderRecord;
  }

  private static async saveWorkOrder(wo: WorkOrderRecord): Promise<WorkOrderRecord> {
    const clean = stripUndefined(wo);
    await db.collection(WORK_ORDERS_COLLECTION).doc(wo.workOrderId).set(clean);
    return clean;
  }

  private static async appendVersion(
    wo: WorkOrderRecord,
    createdBy: string,
    label: string,
    changeId?: string
  ): Promise<void> {
    const ref = db.collection(WORK_ORDER_VERSIONS_COLLECTION).doc();
    const snapshot = stripUndefined(JSON.parse(JSON.stringify(wo)));
    await ref.set(
      stripUndefined({
        versionId: String(ref.id),
        workOrderId: wo.workOrderId,
        version: wo.version,
        label: label.slice(0, 200),
        snapshot,
        ...(changeId ? { changeId } : {}),
        createdBy,
        createdAt: nowIso(),
      })
    );
  }

  private static async partnerScopeIds(user: any): Promise<string[]> {
    const ids = new Set<string>();
    const uid = cleanString(user?.uid, 200);
    if (uid) ids.add(uid);
    if (user?.vendorId) ids.add(String(user.vendorId));
    if (uid) {
      try {
        const vendorsSnap = await db.collection("vendors").where("userId", "==", uid).limit(5).get();
        mapDocs(vendorsSnap).forEach((d) => ids.add(d.id));
      } catch {
        // ignore lookup failures
      }
      try {
        const venuesSnap = await db.collection("venues").where("userId", "==", uid).limit(5).get();
        mapDocs(venuesSnap).forEach((d) => ids.add(d.id));
      } catch {
        // ignore lookup failures
      }
    }
    return Array.from(ids);
  }

  private static async isPartnerOfWorkOrder(wo: WorkOrderRecord, user: any): Promise<boolean> {
    const partnerKey = cleanString(wo.partnerId, 200) || cleanString(wo.entityId, 200);
    if (!partnerKey) return false;
    const ids = await this.partnerScopeIds(user);
    return ids.includes(partnerKey);
  }

  private static async canAccessWorkOrder(wo: WorkOrderRecord, user: any): Promise<boolean> {
    if (isAdminUser(user)) return true;
    if (wo.ownerId && wo.ownerId === user?.uid) return true;
    return this.isPartnerOfWorkOrder(wo, user);
  }

  private static isOverdue(wo: WorkOrderRecord, nowMs = Date.now()): boolean {
    if (wo.status !== "sent") return false;
    if (!wo.responseDueAt) return false;
    const due = new Date(String(wo.responseDueAt)).getTime();
    return Number.isFinite(due) && nowMs > due;
  }

  private static async applyExpiryIfNeeded(wo: WorkOrderRecord): Promise<WorkOrderRecord> {
    if (!this.isOverdue(wo)) return wo;
    const now = nowIso();
    let backupRecommendations: Array<Record<string, any>> = [];
    try {
      // Lazy import to avoid a hard dependency cycle in lightweight unit tests.
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { VendorVerificationService } = require("./vendor_verification_service");
      backupRecommendations = await VendorVerificationService.findBackupRecommendations({
        vendorId: wo.partnerId || wo.entityId || wo.workOrderId,
        category: wo.type,
        city: wo.externalContact?.city || "",
      });
    } catch {
      backupRecommendations = [];
    }
    const updated: WorkOrderRecord = {
      ...wo,
      status: "expired",
      expiredAt: now,
      updatedAt: now,
      ...(Array.isArray(backupRecommendations) && backupRecommendations.length > 0
        ? { backupRecommendations }
        : {}),
    };
    await this.saveWorkOrder(updated);
    return updated;
  }

  static async expireWorkOrders(): Promise<{ expired: WorkOrderRecord[]; count: number }> {
    let snap: any;
    try {
      snap = await db.collection(WORK_ORDERS_COLLECTION).where("status", "==", "sent").limit(200).get();
    } catch {
      return { expired: [], count: 0 };
    }
    const expired: WorkOrderRecord[] = [];
    for (const { id, data } of mapDocs(snap)) {
      const wo = { ...data, workOrderId: String(data.workOrderId || id) } as WorkOrderRecord;
      if (this.isOverdue(wo)) {
        expired.push(await this.applyExpiryIfNeeded(wo));
      }
    }
    return { expired, count: expired.length };
  }

  // ── Generate drafts from plan ───────────────────────────────────────────────

  static async generateFromPlan(
    user: { uid: string; role?: string },
    body: Record<string, any>
  ): Promise<{ workOrders: WorkOrderRecord[] }> {
    const input = asRecord(body);
    const admin = isAdminUser(user);
    const requestedOwnerId = cleanString(input.ownerId, 200);
    const ownerId = admin && requestedOwnerId ? requestedOwnerId : user.uid;
    if (!admin && requestedOwnerId && requestedOwnerId !== user.uid) {
      throw platformError("You can only create work orders for yourself.", 403, "WORK_ORDER_FORBIDDEN");
    }

    const designId = cleanString(input.designId, 200) || null;
    const eventId = cleanString(input.eventId, 200) || null;

    let design: Record<string, any> | null = null;
    if (designId) {
      const designSnap = await db.collection("event_designs").doc(designId).get();
      if (!designSnap.exists) {
        throw platformError("Design not found.", 404, "DESIGN_NOT_FOUND");
      }
      design = asRecord(designSnap.data());
      if (!admin && design.ownerId && design.ownerId !== ownerId) {
        throw platformError("You do not have access to this design.", 403, "DESIGN_FORBIDDEN");
      }
    }

    let event: Record<string, any> | null = null;
    if (eventId) {
      try {
        const eventSnap = await db.collection("events").doc(eventId).get();
        if (eventSnap.exists) event = asRecord(eventSnap.data());
      } catch {
        event = null;
      }
    }

    const candidates: any[] = Array.isArray(input.candidates) ? input.candidates : [];
    if (candidates.length === 0) {
      throw platformError("At least one candidate is required.", 400, "CANDIDATES_REQUIRED");
    }

    // --- Deterministic scope extraction from plan items/objects ---
    const bomLines: any[] = Array.isArray(design?.bom) ? design.bom : [];
    const objects: any[] = Array.isArray(design?.objects) ? design.objects : [];

    const vendorScopeItems: WorkOrderScopeItem[] = [];
    if (bomLines.length > 0) {
      for (const line of bomLines) {
        const itemName = cleanString(line.label || line.itemType, 240);
        if (!itemName) continue;
        const quantity = toFiniteNumber(line.quantity);
        vendorScopeItems.push({
          itemName,
          specification: cleanString(line.itemType, 500) || undefined,
          unit: cleanString(line.unit, 60) || "unit",
          quantity: quantity && quantity > 0 ? quantity : 1,
          rateType: "rental",
          rate: 0,
          amount: 0,
        });
      }
    } else if (objects.length > 0) {
      const groups = new Map<string, { label: string; type: string; count: number }>();
      for (const obj of objects) {
        const type = cleanString(obj.type, 120);
        const label = cleanString(obj.label || obj.type, 240);
        if (!label) continue;
        const key = `${obj.layer || ""}|${type}|${label}`;
        const existing = groups.get(key);
        if (existing) existing.count += 1;
        else groups.set(key, { label, type, count: 1 });
      }
      for (const g of groups.values()) {
        vendorScopeItems.push({
          itemName: g.label,
          specification: g.type || undefined,
          unit: "pcs",
          quantity: g.count,
          rateType: "rental",
          rate: 0,
          amount: 0,
        });
      }
    }

    // Venue format gets venue/facility-relevant items from plan objects.
    const venueLayers = new Set(["catering", "seating", "stage", "decor"]);
    const venueScopeItems: WorkOrderScopeItem[] = [];
    if (objects.length > 0) {
      const groups = new Map<string, { label: string; layer: string; count: number }>();
      for (const obj of objects) {
        const layer = cleanString(obj.layer, 60);
        if (!venueLayers.has(layer)) continue;
        const label = cleanString(obj.label || obj.type, 240);
        if (!label) continue;
        const key = `${layer}|${label}`;
        const existing = groups.get(key);
        if (existing) existing.count += 1;
        else groups.set(key, { label, layer, count: 1 });
      }
      for (const g of groups.values()) {
        venueScopeItems.push({
          itemName: g.label,
          specification: `Layer: ${g.layer}`,
          unit: "pcs",
          quantity: g.count,
          rateType: "rental",
          rate: 0,
          amount: 0,
        });
      }
    }
    if (venueScopeItems.length === 0) {
      const title = cleanString(design?.eventTitle || event?.title || "Event", 200);
      venueScopeItems.push({
        itemName: `Venue hire — ${title}`,
        specification: "Venue space and facilities",
        unit: "venue",
        quantity: 1,
        rateType: "rental",
        rate: 0,
        amount: 0,
      });
    }

    const eventTitle = cleanString(
      design?.eventTitle || event?.title || event?.name || "Event",
      200
    );
    const scheduleInput = asRecord(input.schedule);
    const eventDate =
      cleanString(scheduleInput.eventDate, 100) ||
      cleanString(event?.eventDate || event?.date || event?.requirements?.eventDate, 100) ||
      cleanString(design?.eventsDateStr, 100) ||
      null;
    const schedule: Record<string, any> = {
      eventDate,
      loadIn: cleanString(scheduleInput.loadIn, 100) || null,
      setup: cleanString(scheduleInput.setup, 100) || null,
      show: cleanString(scheduleInput.show, 100) || null,
      strike: cleanString(scheduleInput.strike, 100) || null,
    };

    const prepared = candidates.map((rawCandidate) => {
      const c = asRecord(rawCandidate);
      const typeRaw = cleanString(c.type, 20).toLowerCase();
      if (typeRaw !== "vendor" && typeRaw !== "venue") {
        throw platformError("Each candidate.type must be 'vendor' or 'venue'.", 400, "INVALID_CANDIDATE_TYPE");
      }
      const type = typeRaw as WorkOrderType;
      const external = c.external === true;
      const entityId = cleanString(c.entityId || c.partnerId, 200);
      const partnerId = !external && entityId ? entityId : null;
      const contactInput = asRecord(c.contact);
      const candidateName = cleanString(c.name || contactInput.name, 200);
      const externalContact = {
        name: cleanString(contactInput.name, 200) || candidateName || undefined,
        phone: cleanString(contactInput.phone || c.phone, 40) || undefined,
        whatsapp: cleanString(contactInput.whatsapp, 40) || undefined,
        email: cleanString(contactInput.email, 200) || undefined,
        city: cleanString(contactInput.city, 120) || undefined,
      };
      const scopeItems = type === "vendor" ? vendorScopeItems : venueScopeItems;
      const model = isValidPaymentModel(input.paymentModel) ? input.paymentModel : "30_50_20";
      const windowHours =
        typeof input.responseWindowHours === "number" && input.responseWindowHours > 0
          ? Math.round(input.responseWindowHours)
          : partnerId
          ? DEFAULT_ONBOARDED_WINDOW_HOURS
          : DEFAULT_EXTERNAL_WINDOW_HOURS;
      const explicitTitle = cleanString(c.title, 200);
      const defaultTitle = `${type === "vendor" ? "Vendor" : "Venue"} work order — ${
        candidateName || eventTitle
      }`;
      return {
        c,
        type,
        external,
        entityId,
        partnerId,
        candidateName,
        externalContact,
        scopeItems,
        model,
        windowHours,
        explicitTitle,
        defaultTitle,
      };
    });

    // Optional LLM enrichment of title/scopeNotes/scheduleNotes. It runs once
    // for the batch and never touches scope quantities, rates or totals.
    const aiEnrichment = await generateWorkOrderAiEnrichment({
      design,
      event,
      eventTitle,
      schedule,
      candidates: prepared.map((p) => ({
        type: p.type,
        candidateName: p.candidateName,
        scopeItems: p.scopeItems,
      })),
    });

    const created: WorkOrderRecord[] = [];
    for (let index = 0; index < prepared.length; index++) {
      const p = prepared[index];
      const enrichment = aiEnrichment.get(index);
      const ref = db.collection(WORK_ORDERS_COLLECTION).doc();
      const now = nowIso();
      const enrichedTitle = cleanString(
        enrichment?.title,
        MAX_WORK_ORDER_AI_TITLE_CHARS
      );
      const title = p.explicitTitle || enrichedTitle || p.defaultTitle;
      const scopeNotes =
        cleanString(enrichment?.scopeNotes, MAX_WORK_ORDER_AI_SCOPE_NOTES_CHARS) ||
        buildDeterministicScopeNotes(p.type, p.scopeItems);
      const scheduleNotes =
        cleanString(enrichment?.scheduleNotes, MAX_WORK_ORDER_AI_SCHEDULE_NOTES_CHARS) ||
        buildDeterministicScheduleNotes(schedule);
      const aiEnriched = Boolean(
        enrichment &&
          (enrichment.title || enrichment.scopeNotes || enrichment.scheduleNotes)
      );

      const base: WorkOrderRecord = {
        workOrderId: String(ref.id),
        ownerId,
        eventId,
        designId,
        type: p.type,
        partnerId: p.partnerId,
        entityId: p.entityId || null,
        ...(p.external || !p.partnerId
          ? {
              externalContact: stripUndefined({
                ...p.externalContact,
                name: p.externalContact.name || p.candidateName || undefined,
              }),
            }
          : { externalContact: null }),
        title,
        status: "draft",
        version: 1,
        scopeItems: p.scopeItems.map((item) => ({ ...item })),
        scopeNotes,
        scheduleNotes,
        aiEnriched,
        schedule,
        ...(p.type === "venue"
          ? {
              venueDetails: stripUndefined({
                venueName: p.candidateName || p.entityId || null,
                venueId: p.entityId || null,
                city: p.externalContact.city || cleanString(event?.city || event?.location, 120) || null,
                guestCount:
                  toFiniteNumber(design?.guestCount) ?? toFiniteNumber(event?.guestCount) ?? null,
                eventDate,
                room: design?.room
                  ? {
                      lengthM: design.room.lengthM,
                      widthM: design.room.widthM,
                      ceilingHeightM: design.room.ceilingHeightM ?? null,
                      openSky: design.room.openSky === true,
                      areaM2: design.room.areaM2 ?? null,
                    }
                  : null,
              }),
              vendorRequirements: null,
            }
          : {
              venueDetails: null,
              vendorRequirements: stripUndefined({
                city: p.externalContact.city || cleanString(event?.city, 120) || null,
                eventDate,
                itemSummary: p.scopeItems
                  .slice(0, 20)
                  .map((i) => `${i.quantity} ${i.unit} ${i.itemName}`),
                schedule,
              }),
            }),
        subtotal: 0,
        taxes: 0,
        quotedTotal: 0,
        acceptedQuoteTotal: 0,
        paymentSchedule: buildPaymentSchedule(p.model, 0),
        responseWindowHours: p.windowHours,
        responseDueAt: null,
        pendingChangeId: null,
        latestShareToken: null,
        vendorQuote: null,
        createdAt: now,
        updatedAt: now,
      };
      const saved = await this.saveWorkOrder(base);
      await this.appendVersion(saved, user.uid, "Initial draft from plan");
      created.push(saved);
    }

    return { workOrders: created };
  }

  // ── Read APIs ───────────────────────────────────────────────────────────────

  static async getWorkOrder(
    user: { uid: string; role?: string },
    id: string
  ): Promise<WorkOrderRecord> {
    let wo = await this.readWorkOrder(id);
    if (!wo) throw platformError("Work order not found.", 404, "WORK_ORDER_NOT_FOUND");
    if (!(await this.canAccessWorkOrder(wo, user))) {
      throw platformError("You do not have access to this work order.", 403, "WORK_ORDER_FORBIDDEN");
    }
    wo = await this.applyExpiryIfNeeded(wo);
    return wo;
  }

  /**
   * Payment timing gate: the authenticated owner may pay for a work order only
   * after the vendor accepts it (status `accepted`) or an approved change
   * updates it (`change_approved`). Any other status -> 409 WORK_ORDER_NOT_ACCEPTED.
   */
  static async getWorkOrderForPayment(
    user: { uid: string; role?: string },
    id: string
  ): Promise<WorkOrderRecord> {
    let wo = await this.readWorkOrder(id);
    if (!wo) throw platformError("Work order not found.", 404, "WORK_ORDER_NOT_FOUND");
    if (!wo.ownerId || wo.ownerId !== user?.uid) {
      throw platformError(
        "Only the work order owner can create a payment order for this work order.",
        403,
        "WORK_ORDER_FORBIDDEN"
      );
    }
    wo = await this.applyExpiryIfNeeded(wo);
    if (!WORK_ORDER_PAYMENT_READY_STATUSES.includes(wo.status)) {
      throw platformError(
        `Payment can only be made after the vendor accepts the work order (current status: ${wo.status}).`,
        409,
        "WORK_ORDER_NOT_ACCEPTED"
      );
    }
    return wo;
  }

  static async listWorkOrders(
    user: { uid: string; role?: string; vendorId?: string },
    filters: { status?: string; type?: string } = {}
  ): Promise<WorkOrderRecord[]> {
    const byId = new Map<string, WorkOrderRecord>();
    const addDocs = (snap: any) => {
      for (const { id, data } of mapDocs(snap)) {
        const wo = { ...data, workOrderId: String(data.workOrderId || id) } as WorkOrderRecord;
        if (wo.workOrderId) byId.set(wo.workOrderId, wo);
      }
    };

    if (isAdminUser(user)) {
      const col = db.collection(WORK_ORDERS_COLLECTION);
      addDocs(filters.status ? await col.where("status", "==", filters.status).limit(200).get() : await col.limit(200).get());
    } else {
      const ownerSnap = await db
        .collection(WORK_ORDERS_COLLECTION)
        .where("ownerId", "==", user.uid)
        .limit(200)
        .get();
      addDocs(ownerSnap);
      const scopeIds = await this.partnerScopeIds(user);
      for (const scopeId of scopeIds) {
        try {
          const snap = await db
            .collection(WORK_ORDERS_COLLECTION)
            .where("partnerId", "==", scopeId)
            .limit(200)
            .get();
          addDocs(snap);
        } catch {
          // ignore per-id query errors
        }
      }
    }

    const refreshed: WorkOrderRecord[] = [];
    for (const wo of byId.values()) {
      refreshed.push(await this.applyExpiryIfNeeded(wo));
    }
    return refreshed
      .filter((wo) => (filters.status ? wo.status === filters.status : true))
      .filter((wo) => (filters.type ? wo.type === filters.type : true))
      .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
  }

  static async listMine(
    user: { uid: string; role?: string },
    queryOwnerId?: string
  ): Promise<WorkOrderRecord[]> {
    const target = cleanString(queryOwnerId, 200) || user.uid;
    if (!isAdminUser(user) && target !== user.uid) {
      throw platformError("You can only list your own work orders.", 403, "WORK_ORDER_FORBIDDEN");
    }
    const snap = await db
      .collection(WORK_ORDERS_COLLECTION)
      .where("ownerId", "==", target)
      .limit(200)
      .get();
    const list: WorkOrderRecord[] = [];
    for (const { id, data } of mapDocs(snap)) {
      const wo = { ...data, workOrderId: String(data.workOrderId || id) } as WorkOrderRecord;
      list.push(await this.applyExpiryIfNeeded(wo));
    }
    return list.sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
  }

  // ── Recipient resolution & notifications ───────────────────────────────────

  private static async resolvePartnerRecipient(wo: WorkOrderRecord): Promise<{
    name?: string;
    phone?: string;
    whatsapp?: string;
    email?: string;
  }> {
    if (wo.partnerId) {
      try {
        const snap = await db.collection("partner_onboarding").doc(wo.partnerId).get();
        if (snap.exists) {
          const p = asRecord(snap.data());
          return {
            name: cleanString(p.businessName || p.displayName || p.ownerName, 200) || undefined,
            phone: cleanString(p.phonePrimary, 40) || undefined,
            whatsapp: cleanString(p.whatsapp || p.phonePrimary, 40) || undefined,
            email: cleanString(p.email, 200) || undefined,
          };
        }
      } catch {
        // fall through to catalog doc lookup
      }
      // partnerId may be a catalog vendor/venue doc id (from candidate.entityId)
      for (const col of ["vendors", "venues"]) {
        try {
          const snap = await db.collection(col).doc(wo.partnerId).get();
          if (snap.exists) {
            const d = asRecord(snap.data());
            return {
              name: cleanString(d.businessName || d.name || d.displayName, 200) || undefined,
              phone: cleanString(d.contactPhone || d.phone, 40) || undefined,
              whatsapp: cleanString(d.whatsapp || d.contactPhone || d.phone, 40) || undefined,
              email: cleanString(d.contactEmail || d.email, 200) || undefined,
            };
          }
        } catch {
          // ignore
        }
      }
    }
    const ext = asRecord(wo.externalContact);
    return {
      name: cleanString(ext.name, 200) || undefined,
      phone: cleanString(ext.phone, 40) || undefined,
      whatsapp: cleanString(ext.whatsapp || ext.phone, 40) || undefined,
      email: cleanString(ext.email, 200) || undefined,
    };
  }

  private static async resolveOwnerRecipient(ownerId: string): Promise<{
    name?: string;
    phone?: string;
    whatsapp?: string;
    email?: string;
  }> {
    try {
      const snap = await db.collection("users").doc(ownerId).get();
      if (snap.exists) {
        const u = asRecord(snap.data());
        const phone = cleanString(u.phone || u.phoneNumber, 40) || undefined;
        return {
          name: cleanString(u.displayName || u.name, 200) || undefined,
          phone,
          whatsapp: cleanString(u.whatsapp || u.phone || u.phoneNumber, 40) || undefined,
          email: cleanString(u.email, 200) || undefined,
        };
      }
    } catch {
      // ignore
    }
    return {};
  }

  // ── Admin send ──────────────────────────────────────────────────────────────

  static async sendWorkOrder(
    adminUser: { uid: string; role?: string },
    id: string,
    body: Record<string, any> = {}
  ): Promise<{
    workOrder: WorkOrderRecord;
    share: { token: string; path: string };
    outbox: OutboxRecord[];
  }> {
    if (!isAdminUser(adminUser)) {
      throw platformError("Admin access required to send work orders.", 403, "ADMIN_REQUIRED");
    }
    const existing = await this.readWorkOrder(id);
    if (!existing) throw platformError("Work order not found.", 404, "WORK_ORDER_NOT_FOUND");
    if (existing.status !== "draft") {
      throw platformError(
        `Only draft work orders can be sent (current status: ${existing.status}).`,
        409,
        "WORK_ORDER_INVALID_STATE"
      );
    }

    const input = asRecord(body);
    const overrideWindow = toFiniteNumber(input.responseWindowHours);
    const windowHours =
      overrideWindow !== undefined && overrideWindow > 0
        ? Math.round(overrideWindow)
        : existing.partnerId
        ? DEFAULT_ONBOARDED_WINDOW_HOURS
        : DEFAULT_EXTERNAL_WINDOW_HOURS;
    const nowMs = Date.now();
    const now = new Date(nowMs).toISOString();
    const dueAt = new Date(nowMs + windowHours * 60 * 60 * 1000).toISOString();

    const share = await this.createShareToken(adminUser, id);
    // Persist pending status/share token before composing messages.
    let updated: WorkOrderRecord = {
      ...existing,
      status: "sent",
      responseWindowHours: windowHours,
      responseDueAt: dueAt,
      sentAt: now,
      sentBy: adminUser.uid,
      latestShareToken: share.token,
      updatedAt: now,
    };
    updated = await this.saveWorkOrder(updated);

    const recipient = await this.resolvePartnerRecipient(updated);
    const message = buildWorkOrderMessage("work_order_sent", updated, {
      sharePath: share.path,
    });
    const outbox = await OutboundMessageService.sendWorkOrderNotification({
      workOrderId: id,
      recipient,
      subject: message.subject,
      body: message.body,
    });
    return { workOrder: updated, share, outbox };
  }

  // ── Vendor quote / accept / decline ─────────────────────────────────────────

  private static async loadForPartnerAction(
    user: { uid: string; role?: string; vendorId?: string },
    id: string
  ): Promise<WorkOrderRecord> {
    let wo = await this.readWorkOrder(id);
    if (!wo) throw platformError("Work order not found.", 404, "WORK_ORDER_NOT_FOUND");
    const allowed = isAdminUser(user) || (await this.isPartnerOfWorkOrder(wo, user));
    if (!allowed) {
      throw platformError("Only the assigned partner or an admin can act on this work order.", 403, "WORK_ORDER_FORBIDDEN");
    }
    wo = await this.applyExpiryIfNeeded(wo);
    if (wo.status === "expired") {
      throw platformError("Work order response window has expired.", 409, "WORK_ORDER_EXPIRED");
    }
    return wo;
  }

  static async quoteWorkOrder(
    user: { uid: string; role?: string; vendorId?: string },
    id: string,
    body: Record<string, any>
  ): Promise<{ workOrder: WorkOrderRecord }> {
    const wo = await this.loadForPartnerAction(user, id);
    if (wo.status !== "sent") {
      throw platformError(
        `Cannot quote a work order with status '${wo.status}'. Only sent work orders can be quoted.`,
        409,
        "WORK_ORDER_INVALID_STATE"
      );
    }
    const input = asRecord(body);
    const rawItems = input.scopeItems ?? input.items;
    const scopeItems = normalizeScopeItems(rawItems, { requireItems: true, fieldName: "scopeItems" });
    const subtotal = sumScopeAmounts(scopeItems);
    const taxes = Math.max(0, toFiniteNumber(input.taxes) ?? 0);
    const quotedTotal = roundMoney(subtotal + taxes);
    const now = nowIso();
    const notes = cleanString(input.notes, 2000);
    const updated: WorkOrderRecord = {
      ...wo,
      scopeItems,
      subtotal,
      taxes,
      quotedTotal,
      vendorQuote: {
        scopeItems,
        subtotal,
        taxes,
        quotedTotal,
        ...(notes ? { notes } : {}),
        quotedBy: user.uid,
        quotedAt: now,
      },
      updatedAt: now,
    };
    return { workOrder: await this.saveWorkOrder(updated) };
  }

  static async acceptWorkOrder(
    user: { uid: string; role?: string; vendorId?: string },
    id: string,
    body: Record<string, any> = {}
  ): Promise<{ workOrder: WorkOrderRecord }> {
    const wo = await this.loadForPartnerAction(user, id);
    if (wo.status !== "sent") {
      throw platformError(
        `Cannot accept a work order with status '${wo.status}'. Only sent work orders can be accepted.`,
        409,
        "WORK_ORDER_INVALID_STATE"
      );
    }
    const input = asRecord(body);
    let scopeItems = wo.scopeItems || [];
    let subtotal = Number(wo.subtotal) || 0;
    let taxes = Number(wo.taxes) || 0;

    if (input.items !== undefined || input.scopeItems !== undefined) {
      scopeItems = normalizeScopeItems(input.scopeItems ?? input.items, {
        requireItems: true,
        fieldName: "scopeItems",
      });
      subtotal = sumScopeAmounts(scopeItems);
      if (input.taxes !== undefined) taxes = Math.max(0, toFiniteNumber(input.taxes) ?? 0);
    }
    const quotedTotalInput = toFiniteNumber(input.quotedTotal);
    let acceptedTotal: number;
    if (quotedTotalInput !== undefined) {
      if (quotedTotalInput <= 0) {
        throw platformError("quotedTotal must be greater than 0.", 400, "INVALID_QUOTED_TOTAL");
      }
      acceptedTotal = roundMoney(quotedTotalInput);
      if (scopeItems.length > 0 && subtotal === 0) {
        subtotal = roundMoney(Math.max(0, acceptedTotal - taxes));
      }
    } else if (Number(wo.quotedTotal) > 0) {
      acceptedTotal = roundMoney(Number(wo.quotedTotal));
    } else {
      throw platformError(
        "A vendor quote (quotedTotal) is required before accepting the work order.",
        400,
        "QUOTE_REQUIRED"
      );
    }

    const now = nowIso();
    const paymentSchedule = recalculateScheduleForTotal(
      wo.paymentSchedule,
      acceptedTotal,
      wo.paymentSchedule?.model || "30_50_20"
    );
    const notes = cleanString(input.notes, 2000);
    const updated: WorkOrderRecord = {
      ...wo,
      scopeItems,
      subtotal: roundMoney(subtotal),
      taxes: roundMoney(taxes),
      quotedTotal: acceptedTotal,
      acceptedQuoteTotal: acceptedTotal,
      paymentSchedule,
      status: "accepted",
      acceptedAt: now,
      acceptedBy: user.uid,
      ...(notes ? { acceptanceNotes: notes } : {}),
      updatedAt: now,
    };
    return { workOrder: await this.saveWorkOrder(updated) };
  }

  static async declineWorkOrder(
    user: { uid: string; role?: string; vendorId?: string },
    id: string,
    body: Record<string, any> = {}
  ): Promise<{ workOrder: WorkOrderRecord }> {
    const wo = await this.loadForPartnerAction(user, id);
    if (wo.status !== "sent") {
      throw platformError(
        `Cannot decline a work order with status '${wo.status}'. Only sent work orders can be declined.`,
        409,
        "WORK_ORDER_INVALID_STATE"
      );
    }
    const reason = cleanString(asRecord(body).reason, 1000);
    const now = nowIso();
    const updated: WorkOrderRecord = {
      ...wo,
      status: "declined",
      declineReason: reason || "Declined by partner",
      declinedAt: now,
      declinedBy: user.uid,
      updatedAt: now,
    };
    return { workOrder: await this.saveWorkOrder(updated) };
  }

  // ── Changes / add-ons ───────────────────────────────────────────────────────

  static async createChange(
    user: { uid: string; role?: string },
    id: string,
    body: Record<string, any>
  ): Promise<{ change: WorkOrderChangeRecord; workOrder: WorkOrderRecord; outbox: OutboxRecord[] }> {
    let wo = await this.readWorkOrder(id);
    if (!wo) throw platformError("Work order not found.", 404, "WORK_ORDER_NOT_FOUND");
    if (wo.ownerId !== user.uid && !isAdminUser(user)) {
      throw platformError("Only the work order owner can request changes.", 403, "WORK_ORDER_FORBIDDEN");
    }
    wo = await this.applyExpiryIfNeeded(wo);
    if (!["accepted", "change_approved"].includes(wo.status)) {
      throw platformError(
        `Changes can only be requested after the work order is accepted (current status: ${wo.status}).`,
        409,
        "WORK_ORDER_INVALID_STATE"
      );
    }
    const input = asRecord(body);
    const description = cleanString(input.description, 2000);
    if (!description) {
      throw platformError("Change description is required.", 400, "CHANGE_DESCRIPTION_REQUIRED");
    }
    const deltaItems = normalizeScopeItems(input.deltaItems ?? [], { requireItems: false });
    const updatedScopeItems =
      input.updatedScopeItems !== undefined
        ? normalizeScopeItems(input.updatedScopeItems, { requireItems: true, fieldName: "updatedScopeItems" })
        : null;
    const now = nowIso();
    const changeRef = db.collection(WORK_ORDER_CHANGES_COLLECTION).doc();
    const change: WorkOrderChangeRecord = {
      changeId: String(changeRef.id),
      workOrderId: id,
      description,
      requestedBy: cleanString(input.requestedBy, 200) || user.uid,
      requestedByUid: user.uid,
      deltaItems,
      updatedScopeItems,
      status: "pending_vendor",
      vendorRevision: null,
      createdAt: now,
      updatedAt: now,
    };
    await changeRef.set(stripUndefined(change));

    const updated = await this.saveWorkOrder({
      ...wo,
      status: "change_pending_vendor",
      pendingChangeId: change.changeId,
      updatedAt: now,
    });

    const recipient = await this.resolvePartnerRecipient(updated);
    const message = buildWorkOrderMessage("change_requested", updated, { change });
    const outbox = await OutboundMessageService.sendWorkOrderNotification({
      workOrderId: id,
      changeId: change.changeId,
      recipient,
      subject: message.subject,
      body: message.body,
    });
    return { change, workOrder: updated, outbox };
  }

  private static async readChange(id: string, changeId: string): Promise<WorkOrderChangeRecord> {
    const snap = await db.collection(WORK_ORDER_CHANGES_COLLECTION).doc(changeId).get();
    if (!snap.exists) throw platformError("Change request not found.", 404, "CHANGE_NOT_FOUND");
    const data = asRecord(snap.data());
    if (data.workOrderId && data.workOrderId !== id) {
      throw platformError("Change request does not belong to this work order.", 404, "CHANGE_NOT_FOUND");
    }
    return { ...data, changeId: String(data.changeId || changeId) } as WorkOrderChangeRecord;
  }

  static async reviseChange(
    user: { uid: string; role?: string; vendorId?: string },
    id: string,
    changeId: string,
    body: Record<string, any>
  ): Promise<{ change: WorkOrderChangeRecord; workOrder: WorkOrderRecord; outbox: OutboxRecord[] }> {
    const wo = await this.readWorkOrder(id);
    if (!wo) throw platformError("Work order not found.", 404, "WORK_ORDER_NOT_FOUND");
    const allowed = isAdminUser(user) || (await this.isPartnerOfWorkOrder(wo, user));
    if (!allowed) {
      throw platformError("Only the assigned partner can revise a change quote.", 403, "WORK_ORDER_FORBIDDEN");
    }
    const change = await this.readChange(id, changeId);
    if (change.status !== "pending_vendor") {
      throw platformError(
        `Change is not awaiting a vendor revision (status: ${change.status}).`,
        409,
        "CHANGE_INVALID_STATE"
      );
    }
    const input = asRecord(body);
    const scopeItems = normalizeScopeItems(input.scopeItems ?? input.items, {
      requireItems: true,
      fieldName: "scopeItems",
    });
    const computedSubtotal = sumScopeAmounts(scopeItems);
    const revisedTotalInput = toFiniteNumber(input.revisedTotal ?? input.total);
    const revisedTotal =
      revisedTotalInput !== undefined ? roundMoney(revisedTotalInput) : computedSubtotal;
    if (revisedTotal < 0) {
      throw platformError("revisedTotal cannot be negative.", 400, "INVALID_REVISED_TOTAL");
    }
    const now = nowIso();
    const notes = cleanString(input.notes, 2000);
    const revision = {
      scopeItems,
      revisedTotal,
      ...(notes ? { notes } : {}),
      revisedBy: user.uid,
      revisedAt: now,
    };
    const updatedChange: WorkOrderChangeRecord = {
      ...change,
      vendorRevision: revision,
      status: "pending_owner",
      updatedAt: now,
    };
    await db
      .collection(WORK_ORDER_CHANGES_COLLECTION)
      .doc(changeId)
      .set(stripUndefined(updatedChange));

    const updatedWo = await this.saveWorkOrder({
      ...wo,
      status: "change_pending_owner",
      pendingChangeId: changeId,
      updatedAt: now,
    });

    const ownerRecipient = await this.resolveOwnerRecipient(wo.ownerId);
    const message = buildWorkOrderMessage("change_revised", updatedWo, { change: updatedChange });
    const outbox = await OutboundMessageService.sendWorkOrderNotification({
      workOrderId: id,
      changeId,
      recipient: ownerRecipient,
      subject: message.subject,
      body: message.body,
    });
    return { change: updatedChange, workOrder: updatedWo, outbox };
  }

  static async approveChange(
    user: { uid: string; role?: string },
    id: string,
    changeId: string
  ): Promise<{
    change: WorkOrderChangeRecord;
    workOrder: WorkOrderRecord;
    delta: number;
    version: number;
    outbox: OutboxRecord[];
  }> {
    const wo = await this.readWorkOrder(id);
    if (!wo) throw platformError("Work order not found.", 404, "WORK_ORDER_NOT_FOUND");
    if (wo.ownerId !== user.uid && !isAdminUser(user)) {
      throw platformError("Only the work order owner can approve a change.", 403, "WORK_ORDER_FORBIDDEN");
    }
    const change = await this.readChange(id, changeId);
    if (change.status !== "pending_owner" || !change.vendorRevision) {
      throw platformError(
        `Change is not awaiting owner approval (status: ${change.status}).`,
        409,
        "CHANGE_INVALID_STATE"
      );
    }
    const now = nowIso();
    const previousTotal = roundMoney(
      Number(wo.acceptedQuoteTotal !== undefined ? wo.acceptedQuoteTotal : wo.quotedTotal) || 0
    );
    const revision = change.vendorRevision;
    const revisedTotal = roundMoney(Number(revision.revisedTotal) || 0);
    const delta = roundMoney(revisedTotal - previousTotal);
    const newVersion = (Number(wo.version) || 1) + 1;

    const newScopeItems = revision.scopeItems;
    const itemsSubtotal = sumScopeAmounts(newScopeItems);
    const newSubtotal = itemsSubtotal > 0 ? itemsSubtotal : revisedTotal;
    const newTaxes = roundMoney(Math.max(0, revisedTotal - newSubtotal));
    const paymentSchedule = applyDeltaToSchedule(
      wo.paymentSchedule,
      delta,
      changeId,
      revisedTotal
    );

    const updatedWo = await this.saveWorkOrder({
      ...wo,
      scopeItems: newScopeItems,
      subtotal: newSubtotal,
      taxes: newTaxes,
      quotedTotal: revisedTotal,
      acceptedQuoteTotal: revisedTotal,
      paymentSchedule,
      status: "change_approved",
      version: newVersion,
      pendingChangeId: null,
      lastChangeId: changeId,
      updatedAt: now,
    });

    const updatedChange: WorkOrderChangeRecord = {
      ...change,
      status: "approved",
      delta,
      previousAcceptedTotal: previousTotal,
      revisedTotal,
      approvedAt: now,
      approvedBy: user.uid,
      updatedAt: now,
    };
    await db
      .collection(WORK_ORDER_CHANGES_COLLECTION)
      .doc(changeId)
      .set(stripUndefined(updatedChange));

    await this.appendVersion(updatedWo, user.uid, `Change approved: ${change.description}`, changeId);

    const recipient = await this.resolvePartnerRecipient(updatedWo);
    const message = buildWorkOrderMessage("change_approved", updatedWo, { change: updatedChange });
    const outbox = await OutboundMessageService.sendWorkOrderNotification({
      workOrderId: id,
      changeId,
      recipient,
      subject: message.subject,
      body: message.body,
    });

    return {
      change: updatedChange,
      workOrder: updatedWo,
      delta,
      version: newVersion,
      outbox,
    };
  }

  static async rejectChange(
    user: { uid: string; role?: string },
    id: string,
    changeId: string,
    body: Record<string, any> = {}
  ): Promise<{ change: WorkOrderChangeRecord; workOrder: WorkOrderRecord; outbox: OutboxRecord[] }> {
    const wo = await this.readWorkOrder(id);
    if (!wo) throw platformError("Work order not found.", 404, "WORK_ORDER_NOT_FOUND");
    if (wo.ownerId !== user.uid && !isAdminUser(user)) {
      throw platformError("Only the work order owner can reject a change.", 403, "WORK_ORDER_FORBIDDEN");
    }
    const change = await this.readChange(id, changeId);
    if (!["pending_vendor", "pending_owner"].includes(change.status)) {
      throw platformError(
        `Change cannot be rejected in status '${change.status}'.`,
        409,
        "CHANGE_INVALID_STATE"
      );
    }
    const now = nowIso();
    const reason = cleanString(asRecord(body).reason, 1000);
    const updatedChange: WorkOrderChangeRecord = {
      ...change,
      status: "rejected",
      rejectedAt: now,
      rejectedBy: user.uid,
      ...(reason ? { rejectReason: reason } : {}),
      updatedAt: now,
    };
    await db
      .collection(WORK_ORDER_CHANGES_COLLECTION)
      .doc(changeId)
      .set(stripUndefined(updatedChange));

    const restoredStatus: WorkOrderStatus =
      Number(wo.acceptedQuoteTotal) > 0 ? "accepted" : "sent";
    const updatedWo = await this.saveWorkOrder({
      ...wo,
      status: restoredStatus,
      pendingChangeId: null,
      updatedAt: now,
    });

    const recipient = await this.resolvePartnerRecipient(updatedWo);
    const message = buildWorkOrderMessage("change_rejected", updatedWo, { change: updatedChange });
    const outbox = await OutboundMessageService.sendWorkOrderNotification({
      workOrderId: id,
      changeId,
      recipient,
      subject: message.subject,
      body: message.body,
    });
    return { change: updatedChange, workOrder: updatedWo, outbox };
  }

  static async listChanges(
    user: { uid: string; role?: string; vendorId?: string },
    id: string
  ): Promise<WorkOrderChangeRecord[]> {
    const wo = await this.readWorkOrder(id);
    if (!wo) throw platformError("Work order not found.", 404, "WORK_ORDER_NOT_FOUND");
    if (!(await this.canAccessWorkOrder(wo, user))) {
      throw platformError("You do not have access to this work order.", 403, "WORK_ORDER_FORBIDDEN");
    }
    const snap = await db
      .collection(WORK_ORDER_CHANGES_COLLECTION)
      .where("workOrderId", "==", id)
      .limit(200)
      .get();
    return mapDocs(snap)
      .map(({ id: docId, data }) => ({
        ...data,
        changeId: String(data.changeId || docId),
      } as WorkOrderChangeRecord))
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  }

  // ── Login-gated share link ──────────────────────────────────────────────────

  static async createShareToken(
    user: { uid: string; role?: string },
    id: string,
    options: { expiresInHours?: number } = {}
  ): Promise<{ token: string; path: string; expiresAt: string | null }> {
    const wo = await this.readWorkOrder(id);
    if (!wo) throw platformError("Work order not found.", 404, "WORK_ORDER_NOT_FOUND");
    if (wo.ownerId !== user.uid && !isAdminUser(user)) {
      throw platformError("Only the work order owner or an admin can create a share link.", 403, "WORK_ORDER_FORBIDDEN");
    }
    const token = crypto.randomBytes(24).toString("base64url");
    const now = nowIso();
    const expiresAt =
      options.expiresInHours && options.expiresInHours > 0
        ? new Date(Date.now() + options.expiresInHours * 60 * 60 * 1000).toISOString()
        : null;
    await db
      .collection(WORK_ORDER_SHARES_COLLECTION)
      .doc(token)
      .set(
        stripUndefined({
          token,
          workOrderId: id,
          createdBy: user.uid,
          createdAt: now,
          expiresAt,
        })
      );
    return { token, path: `/work-order/${token}`, expiresAt };
  }

  /**
   * Resolve a shared work order. Callers MUST authenticate the request (route
   * uses verifyFirebaseToken) — this service never exposes a public path.
   */
  static async getSharedWorkOrder(tokenInput: string): Promise<{ workOrder: WorkOrderRecord }> {
    const token = cleanString(tokenInput, 300);
    if (!token) throw platformError("Share token is required.", 400, "SHARE_TOKEN_REQUIRED");
    const shareSnap = await db.collection(WORK_ORDER_SHARES_COLLECTION).doc(token).get();
    if (!shareSnap.exists) {
      throw platformError("Share link is invalid or expired.", 404, "WORK_ORDER_SHARE_NOT_FOUND");
    }
    const share = asRecord(shareSnap.data());
    if (share.expiresAt) {
      const exp = new Date(String(share.expiresAt)).getTime();
      if (Number.isFinite(exp) && Date.now() > exp) {
        throw platformError("Share link is invalid or expired.", 404, "WORK_ORDER_SHARE_NOT_FOUND");
      }
    }
    let wo = await this.readWorkOrder(String(share.workOrderId || ""));
    if (!wo) throw platformError("Work order not found.", 404, "WORK_ORDER_NOT_FOUND");
    wo = await this.applyExpiryIfNeeded(wo);
    return { workOrder: wo };
  }
}

export const WORK_ORDER_PAYMENT_MODELS = PAYMENT_MODELS.map((m) => m.id);
