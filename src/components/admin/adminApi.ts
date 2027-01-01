"use client";

import { getStudioAuth } from "@/components/wedding3d/firebaseAuth";

/* ------------------------------------------------------------------ */
/* Request helper (same-origin proxy at /api/studio/*)                 */
/* Auth token is read from Firebase on each call and never stored or   */
/* printed in the UI.                                                  */
/* ------------------------------------------------------------------ */

export class AdminApiError extends Error {
  status: number;
  code?: string;
  fieldErrors?: Array<{ field: string; message: string }>;

  constructor(
    message: string,
    status: number,
    code?: string,
    fieldErrors?: Array<{ field: string; message: string }>
  ) {
    super(message);
    this.name = "AdminApiError";
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

function friendlyStatus(status: number, fallback?: string): string {
  if (status === 401) return "Your session expired. Sign in again.";
  if (status === 403) return fallback || "Admin access required.";
  if (status === 404) return fallback || "This item was not found.";
  if (status === 409) {
    return fallback || "This change conflicts with the current state. Refresh and try again.";
  }
  if (status === 413) return "The request is too large.";
  if (status === 429) return "Too many requests in a short time. Wait a few seconds and try again.";
  return fallback || "The request could not be completed.";
}

async function getAdminIdToken(): Promise<string> {
  const user = getStudioAuth().currentUser;
  if (!user) {
    throw new AdminApiError("Sign in is required.", 401, "AUTH_REQUIRED");
  }
  try {
    return await user.getIdToken();
  } catch {
    throw new AdminApiError("Your session expired. Sign in again.", 401, "TOKEN_FAILED");
  }
}

async function adminFetch<T>(
  path: string,
  options: { method?: string; body?: unknown } = {}
): Promise<T> {
  const { method = "GET", body } = options;
  const token = await getAdminIdToken();

  const headers: Record<string, string> = {
    Accept: "application/json",
    Authorization: `Bearer ${token}`,
  };
  if (body !== undefined) headers["Content-Type"] = "application/json";

  let response: Response;
  try {
    response = await fetch(`/api/studio/${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new AdminApiError(
      "Could not reach Eventalogy. Check your connection and try again.",
      0,
      "NETWORK"
    );
  }

  const text = await response.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    const fallback =
      (typeof data?.error === "string" && data.error) ||
      (typeof data?.message === "string" && data.message) ||
      undefined;
    const fieldErrors = Array.isArray(data?.errors)
      ? data.errors
          .filter((item: any) => item && typeof item === "object" && (item.field || item.message))
          .map((item: any) => ({
            field: String(item.field ?? ""),
            message: String(item.message ?? ""),
          }))
      : [];
    throw new AdminApiError(
      friendlyStatus(response.status, fallback),
      response.status,
      typeof data?.code === "string" ? data.code : undefined,
      fieldErrors.length > 0 ? fieldErrors : undefined
    );
  }

  return data as T;
}

function qs(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

/* ------------------------------------------------------------------ */
/* Admin access check                                                  */
/* ------------------------------------------------------------------ */

/** Calls an admin-only endpoint. Throws AdminApiError(403) for non-admins. */
export async function verifyAdminAccess(): Promise<void> {
  await adminFetch<any>("admin/notifications/outbox");
}

/* ------------------------------------------------------------------ */
/* Partners                                                            */
/* ------------------------------------------------------------------ */

export interface AdminPartner {
  partnerId: string;
  partnerType: string;
  status: string;
  approvalStatus?: string;
  businessName?: string;
  displayName?: string;
  ownerName?: string;
  email?: string;
  phonePrimary?: string;
  whatsapp?: string;
  city?: string;
  state?: string;
  gstin?: string;
  website?: string;
  verified?: boolean;
  digilocker?: Record<string, any> | null;
  rejectionReason?: string | null;
  submittedAt?: string;
  approvedAt?: string;
  rejectedAt?: string;
  updatedAt?: string;
  createdAt?: string;
  raw: Record<string, any>;
}

function normalizePartner(raw: any, fallbackId = ""): AdminPartner {
  const source = raw && typeof raw === "object" ? (raw as Record<string, any>) : {};
  const str = (value: unknown) => (value === undefined || value === null ? undefined : String(value));
  return {
    partnerId: String(source.partnerId ?? source.id ?? fallbackId ?? ""),
    partnerType: String(source.partnerType ?? "vendor").toLowerCase(),
    status: String(source.status ?? source.approvalStatus ?? "draft").toLowerCase(),
    approvalStatus: str(source.approvalStatus)?.toLowerCase(),
    businessName: str(source.businessName),
    displayName: str(source.displayName),
    ownerName: str(source.ownerName),
    email: str(source.email),
    phonePrimary: str(source.phonePrimary),
    whatsapp: str(source.whatsapp),
    city: str(source.city),
    state: str(source.state),
    gstin: str(source.gstin),
    website: str(source.website),
    verified: source.verified === true,
    digilocker:
      source.digilocker && typeof source.digilocker === "object" && !Array.isArray(source.digilocker)
        ? (source.digilocker as Record<string, any>)
        : null,
    rejectionReason: source.rejectionReason ? String(source.rejectionReason) : null,
    submittedAt: str(source.submittedAt),
    approvedAt: str(source.approvedAt),
    rejectedAt: str(source.rejectedAt),
    updatedAt: str(source.updatedAt),
    createdAt: str(source.createdAt),
    raw: source,
  };
}

export function partnerDisplayName(partner: AdminPartner): string {
  return (
    partner.businessName ||
    partner.displayName ||
    partner.ownerName ||
    partner.email ||
    partner.partnerId ||
    "Partner"
  );
}

export async function listAdminPartners(status?: string): Promise<AdminPartner[]> {
  const data = await adminFetch<any>(`admin/partners${qs({ status })}`);
  const raw = Array.isArray(data?.partners) ? data.partners : Array.isArray(data) ? data : [];
  return raw
    .filter((item: any) => item && typeof item === "object")
    .map((item: any) => normalizePartner(item));
}

export interface AdminPartnerDetail {
  partner: AdminPartner;
  documents: Record<string, any>[];
  inventory: Record<string, any>[];
  catalogDoc: Record<string, any> | null;
}

export async function getAdminPartner(partnerId: string): Promise<AdminPartnerDetail> {
  const data = await adminFetch<any>(`admin/partners/${encodeURIComponent(partnerId)}`);
  return {
    partner: normalizePartner(data?.partner, partnerId),
    documents: Array.isArray(data?.documents)
      ? data.documents.filter((d: any) => d && typeof d === "object")
      : [],
    inventory: Array.isArray(data?.inventory)
      ? data.inventory.filter((i: any) => i && typeof i === "object")
      : [],
    catalogDoc:
      data?.catalogDoc && typeof data.catalogDoc === "object" ? (data.catalogDoc as Record<string, any>) : null,
  };
}

export async function approveAdminPartner(partnerId: string): Promise<{
  partner: AdminPartner | null;
  alreadyApproved: boolean;
  catalogDocId?: string;
  catalogType?: string;
}> {
  const data = await adminFetch<any>(`admin/partners/${encodeURIComponent(partnerId)}/approve`, {
    method: "POST",
    body: {},
  });
  return {
    partner: data?.partner ? normalizePartner(data.partner, partnerId) : null,
    alreadyApproved: data?.alreadyApproved === true,
    catalogDocId: data?.catalogDocId ? String(data.catalogDocId) : undefined,
    catalogType: data?.catalogType ? String(data.catalogType) : undefined,
  };
}

export async function rejectAdminPartner(
  partnerId: string,
  reason: string
): Promise<{ partner: AdminPartner | null }> {
  const data = await adminFetch<any>(`admin/partners/${encodeURIComponent(partnerId)}/reject`, {
    method: "POST",
    body: { reason },
  });
  return {
    partner: data?.partner ? normalizePartner(data.partner, partnerId) : null,
  };
}

/* ------------------------------------------------------------------ */
/* Partner documents (admin manual verification)                       */
/* ------------------------------------------------------------------ */

export interface AdminPartnerDocumentOpenResult {
  mode: "tab" | "download";
  filename: string;
  url?: string;
}

function parseContentDispositionFilename(header: string | null): string | null {
  if (!header) return null;
  const utf8 = /filename\*\s*=\s*(?:UTF-8''|utf-8'')([^;]+)/i.exec(header);
  if (utf8?.[1]) {
    try {
      const decoded = decodeURIComponent(utf8[1].trim().replace(/^"|"$/g, ""));
      if (decoded) return decoded;
    } catch {
      // fall through to plain filename
    }
  }
  const quoted = /filename\s*=\s*"((?:[^"\\]|\\.)*)"/i.exec(header);
  if (quoted?.[1]) return quoted[1].replace(/\\(.)/g, "$1").trim();
  const plain = /filename\s*=\s*([^;]+)/i.exec(header);
  if (plain?.[1]) return plain[1].trim().replace(/^"|"$/g, "");
  return null;
}

function sanitizeDocumentFilename(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|\r\n]+/g, "_").trim();
  return cleaned || "document";
}

function guessMimeTypeFromFilename(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".bmp")) return "image/bmp";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  if (lower.endsWith(".txt")) return "text/plain";
  return "";
}

function openExternalUrlInNewTab(url: string): void {
  const link = document.createElement("a");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/**
 * Download or view a partner document through the authenticated same-origin
 * proxy. The Firebase token travels only in the Authorization header, never in
 * a URL. Binary files open inline in a new tab when they are PDFs/images;
 * everything else downloads. URL-only documents open their stored URL.
 */
export async function downloadAdminPartnerDocument(
  documentId: string,
  fallbackName = "document"
): Promise<AdminPartnerDocumentOpenResult> {
  const id = String(documentId || "").trim();
  if (!id) {
    throw new AdminApiError("This document has no ID.", 400, "INVALID_DOCUMENT_ID");
  }
  const token = await getAdminIdToken();

  let response: Response;
  try {
    response = await fetch(
      `/api/studio/partner/documents/${encodeURIComponent(id)}/download`,
      {
        method: "GET",
        headers: {
          Accept: "application/json, application/pdf, image/*, */*",
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      }
    );
  } catch {
    throw new AdminApiError(
      "Could not reach Eventalogy. Check your connection and try again.",
      0,
      "NETWORK"
    );
  }

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    let data: any = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    const fallback =
      (typeof data?.error === "string" && data.error) ||
      (typeof data?.message === "string" && data.message) ||
      undefined;
    throw new AdminApiError(
      friendlyStatus(response.status, fallback),
      response.status,
      typeof data?.code === "string" ? data.code : undefined
    );
  }

  const contentType = (response.headers.get("content-type") || "").toLowerCase();

  // URL-only document: backend replies with JSON { success, url, document }.
  if (contentType.includes("application/json")) {
    const text = await response.text();
    let data: any = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    const url = typeof data?.url === "string" ? data.url.trim() : "";
    if (/^https?:\/\//i.test(url)) {
      openExternalUrlInNewTab(url);
      const filename = sanitizeDocumentFilename(
        (typeof data?.document?.name === "string" && data.document.name) || fallbackName
      );
      return { mode: "tab", filename, url };
    }
    const message =
      (typeof data?.error === "string" && data.error) ||
      (typeof data?.message === "string" && data.message) ||
      "This document has no downloadable file or URL.";
    throw new AdminApiError(message, 502, "DOCUMENT_NO_CONTENT");
  }

  const rawBlob = await response.blob();
  if (!rawBlob || rawBlob.size === 0) {
    throw new AdminApiError("The document file is empty.", 502, "DOCUMENT_EMPTY");
  }

  const filename = sanitizeDocumentFilename(
    parseContentDispositionFilename(response.headers.get("content-disposition")) ||
      fallbackName
  );
  const headerMime = contentType.split(";")[0].trim();
  let mimeType =
    headerMime && headerMime !== "application/octet-stream"
      ? headerMime
      : rawBlob.type || "";
  if (!mimeType || mimeType === "application/octet-stream") {
    mimeType = guessMimeTypeFromFilename(filename) || "application/octet-stream";
  }
  const blob =
    rawBlob.type === mimeType ? rawBlob : new Blob([rawBlob], { type: mimeType });

  const canPreview =
    mimeType === "application/pdf" ||
    mimeType.startsWith("image/") ||
    mimeType === "text/plain";
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.rel = "noopener noreferrer";
  if (canPreview) {
    link.target = "_blank";
  } else {
    link.download = filename;
  }
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
  return { mode: canPreview ? "tab" : "download", filename };
}

/* ------------------------------------------------------------------ */
/* Partner leads                                                       */
/* ------------------------------------------------------------------ */

export const ADMIN_LEAD_STATUSES = [
  "new",
  "contacted",
  "interested",
  "onboarding",
  "onboarded",
  "not_interested",
] as const;

export interface AdminPartnerLead {
  leadId: string;
  type: string;
  name: string;
  category?: string;
  contactPerson?: string;
  phone?: string;
  whatsapp?: string;
  city?: string;
  notes?: string;
  eventId?: string;
  userId?: string;
  status: string;
  lastNote?: string;
  statusHistory: Array<Record<string, any>>;
  createdAt?: string;
  updatedAt?: string;
  raw: Record<string, any>;
}

function normalizeLead(raw: any, fallbackId = ""): AdminPartnerLead {
  const source = raw && typeof raw === "object" ? (raw as Record<string, any>) : {};
  const str = (value: unknown) => (value === undefined || value === null ? undefined : String(value));
  return {
    leadId: String(source.leadId ?? source.id ?? fallbackId ?? ""),
    type: String(source.type ?? "vendor").toLowerCase(),
    name: str(source.name ?? source.businessName) || "Contact",
    category: str(source.category ?? source.categoryId),
    contactPerson: str(source.contactPerson ?? source.contactName),
    phone: str(source.phone ?? source.primaryPhone),
    whatsapp: str(source.whatsapp),
    city: str(source.city),
    notes: str(source.notes ?? source.note),
    eventId: str(source.eventId),
    userId: str(source.userId),
    status: String(source.status ?? "new").toLowerCase(),
    lastNote: str(source.lastNote),
    statusHistory: Array.isArray(source.statusHistory)
      ? source.statusHistory.filter((entry: any) => entry && typeof entry === "object")
      : [],
    createdAt: str(source.createdAt),
    updatedAt: str(source.updatedAt),
    raw: source,
  };
}

export async function listAdminPartnerLeads(status?: string): Promise<AdminPartnerLead[]> {
  const data = await adminFetch<any>(`admin/partner-leads${qs({ status })}`);
  const raw = Array.isArray(data?.leads) ? data.leads : Array.isArray(data) ? data : [];
  return raw
    .filter((item: any) => item && typeof item === "object")
    .map((item: any) => normalizeLead(item));
}

export async function updateAdminPartnerLead(
  leadId: string,
  input: { status: string; note?: string }
): Promise<{ lead: AdminPartnerLead }> {
  const body: Record<string, unknown> = { status: input.status };
  const note = (input.note || "").trim();
  if (note) body.note = note;
  const data = await adminFetch<any>(`admin/partner-leads/${encodeURIComponent(leadId)}`, {
    method: "PATCH",
    body,
  });
  return { lead: normalizeLead(data?.lead, leadId) };
}

/* ------------------------------------------------------------------ */
/* Work orders                                                         */
/* ------------------------------------------------------------------ */

export const ADMIN_WORK_ORDER_STATUSES = [
  "draft",
  "sent",
  "accepted",
  "declined",
  "expired",
  "change_pending_vendor",
  "change_pending_owner",
  "change_approved",
  "cancelled",
] as const;

export interface AdminWorkOrder {
  id: string;
  workOrderId: string;
  title: string;
  status: string;
  type: string;
  ownerId?: string;
  partnerId?: string;
  raw: Record<string, any>;
}

export function normalizeAdminWorkOrder(raw: any, fallbackId = ""): AdminWorkOrder {
  const source = raw && typeof raw === "object" ? (raw as Record<string, any>) : {};
  const id = String(source.workOrderId ?? source.id ?? fallbackId ?? "");
  return {
    id,
    workOrderId: id,
    title: String(source.title ?? source.eventTitle ?? "Work order"),
    status: String(source.status ?? "draft").toLowerCase(),
    type: String(source.type ?? "vendor").toLowerCase(),
    ownerId: source.ownerId ? String(source.ownerId) : undefined,
    partnerId: source.partnerId ? String(source.partnerId) : undefined,
    raw: source,
  };
}

export async function listAdminWorkOrders(filters: {
  status?: string;
  type?: string;
} = {}): Promise<AdminWorkOrder[]> {
  const data = await adminFetch<any>(
    `work-orders${qs({ status: filters.status, type: filters.type })}`
  );
  const raw = Array.isArray(data?.workOrders)
    ? data.workOrders
    : Array.isArray(data?.items)
      ? data.items
      : Array.isArray(data)
        ? data
        : [];
  return raw
    .filter((item: any) => item && typeof item === "object")
    .map((item: any) => normalizeAdminWorkOrder(item));
}

export interface AdminOutboxRecord {
  outboxId: string;
  channel: string;
  to: string;
  subject?: string;
  body?: string;
  status: string;
  reason?: string;
  provider?: string;
  workOrderId?: string;
  changeId?: string;
  recipientName?: string;
  createdAt?: string;
  updatedAt?: string;
  sentAt?: string;
  raw: Record<string, any>;
}

export function normalizeOutboxRecord(raw: any): AdminOutboxRecord {
  const source = raw && typeof raw === "object" ? (raw as Record<string, any>) : {};
  const str = (value: unknown) => (value === undefined || value === null ? undefined : String(value));
  return {
    outboxId: String(source.outboxId ?? source.id ?? ""),
    channel: String(source.channel ?? "email").toLowerCase(),
    to: String(source.to ?? ""),
    subject: str(source.subject),
    body: str(source.body),
    status: String(source.status ?? "queued").toLowerCase(),
    reason: str(source.reason),
    provider: str(source.provider),
    workOrderId: str(source.workOrderId),
    changeId: str(source.changeId),
    recipientName: str(source.recipientName),
    createdAt: str(source.createdAt),
    updatedAt: str(source.updatedAt),
    sentAt: str(source.sentAt),
    raw: source,
  };
}

export async function sendAdminWorkOrder(
  workOrderId: string,
  responseWindowHours?: number
): Promise<{
  workOrder: AdminWorkOrder | null;
  share: { path: string; expiresAt: string | null } | null;
  outbox: AdminOutboxRecord[];
}> {
  const body: Record<string, unknown> = {};
  if (
    typeof responseWindowHours === "number" &&
    Number.isFinite(responseWindowHours) &&
    responseWindowHours > 0
  ) {
    body.responseWindowHours = Math.round(responseWindowHours);
  }
  const data = await adminFetch<any>(
    `admin/work-orders/${encodeURIComponent(workOrderId)}/send`,
    { method: "POST", body }
  );
  return {
    workOrder: data?.workOrder ? normalizeAdminWorkOrder(data.workOrder, workOrderId) : null,
    share:
      data?.share && typeof data.share === "object" && typeof data.share.path === "string"
        ? {
            path: data.share.path,
            expiresAt: typeof data.share.expiresAt === "string" ? data.share.expiresAt : null,
          }
        : null,
    outbox: Array.isArray(data?.outbox) ? data.outbox.map(normalizeOutboxRecord) : [],
  };
}

/* ------------------------------------------------------------------ */
/* Notification outbox                                                 */
/* ------------------------------------------------------------------ */

export interface OutboxChannels {
  whatsapp?: { enabled?: boolean; configured?: boolean };
  email?: { enabled?: boolean; configured?: boolean; from?: string };
  sms?: { enabled?: boolean; configured?: boolean; note?: string };
  [key: string]: any;
}

export async function listAdminOutbox(filters: {
  status?: string;
  workOrderId?: string;
} = {}): Promise<{ outbox: AdminOutboxRecord[]; channels: OutboxChannels | null }> {
  const data = await adminFetch<any>(
    `admin/notifications/outbox${qs({
      status: filters.status,
      workOrderId: filters.workOrderId,
    })}`
  );
  const raw = Array.isArray(data?.outbox) ? data.outbox : [];
  return {
    outbox: raw
      .filter((item: any) => item && typeof item === "object")
      .map((item: any) => normalizeOutboxRecord(item)),
    channels:
      data?.channels && typeof data.channels === "object"
        ? (data.channels as OutboxChannels)
        : null,
  };
}

/* ------------------------------------------------------------------ */
/* Planning fee tiers (sampled from configurable backend tiers)         */
/* ------------------------------------------------------------------ */

export interface PlanningFeeTier {
  eventValue: number;
  tier: string;
  tierName?: string;
  tierLabel: string;
  planningFee: number;
  threeDMode: string;
  source: string;
}

const TIER_SAMPLES = [
  { eventValue: 100000, fallbackLabel: "Tier 1 (< ₹2,00,000)" },
  { eventValue: 300000, fallbackLabel: "Tier 2 (₹2,00,000 – under ₹5,00,000)" },
  { eventValue: 700000, fallbackLabel: "Tier 3 (₹5,00,000+)" },
];

export async function fetchPlanningFeeTiers(): Promise<PlanningFeeTier[]> {
  return Promise.all(
    TIER_SAMPLES.map(async (sample) => {
      const data = await adminFetch<any>(
        `payments/planning-fee${qs({ eventValue: sample.eventValue })}`
      );
      const fee = Number(data?.planningFee);
      if (!Number.isFinite(fee)) {
        throw new AdminApiError("Planning fee response was incomplete.", 502);
      }
      return {
        eventValue: sample.eventValue,
        tier: String(data?.tier ?? ""),
        tierName: data?.tierName ? String(data.tierName) : undefined,
        tierLabel: String(data?.tierLabel ?? sample.fallbackLabel),
        planningFee: fee,
        threeDMode: String(data?.threeDMode ?? "none"),
        source: String(data?.source ?? "default"),
      };
    })
  );
}

/* ------------------------------------------------------------------ */
/* 3D design component catalog (admin CRUD)                            */
/* ------------------------------------------------------------------ */

export const ADMIN_COMPONENT_CATEGORIES = [
  "seating",
  "table",
  "stage",
  "truss",
  "lighting",
  "sound",
  "led",
  "power",
  "tent",
  "venue",
  "decor",
  "catering",
  "sanitation",
  "security",
  "av",
  "sfx",
  "photo",
  "registration",
  "barricade",
  "furniture",
  "other",
] as const;

export const ADMIN_COMPONENT_LAYERS = [
  "venue",
  "decor",
  "equipment",
  "seating",
  "catering",
  "power",
  "av",
] as const;

export const ADMIN_COMPONENT_GEOMETRY_KINDS = [
  "box",
  "cylinder",
  "round_table",
  "rect_table",
  "chair",
  "sofa",
  "stool",
  "stage",
  "riser",
  "steps",
  "ramp",
  "runway",
  "podium",
  "dance_floor",
  "truss_bar",
  "truss_tower",
  "truss_arch",
  "goalpost",
  "roof",
  "tent",
  "pagoda",
  "shamiana",
  "panel",
  "line_array",
  "speaker",
  "subwoofer",
  "microphone",
  "mixer",
  "monitor",
  "dj_console",
  "light",
  "moving_head",
  "followspot",
  "chandelier",
  "blinder",
  "led_wall",
  "screen",
  "projector",
  "generator",
  "distro",
  "cable_ramp",
  "fuel_bund",
  "toilet",
  "toilet_trailer",
  "handwash",
  "bar",
  "counter",
  "buffet",
  "food_stall",
  "arch",
  "mandap",
  "backdrop",
  "entry_gate",
  "floral",
  "centerpiece",
  "planter",
  "signage",
  "photo_booth",
  "registration_desk",
  "security_gate",
  "security_post",
  "first_aid",
  "green_room",
  "barricade",
  "cooler",
  "fan",
  "heater",
  "sfx",
  "other",
] as const;

export const COMPONENT_DEFAULT_LAYER_BY_CATEGORY: Record<string, string> = {
  seating: "seating",
  table: "seating",
  stage: "equipment",
  truss: "equipment",
  lighting: "equipment",
  sound: "av",
  led: "av",
  power: "power",
  tent: "venue",
  venue: "venue",
  decor: "decor",
  catering: "catering",
  sanitation: "venue",
  security: "venue",
  av: "av",
  sfx: "equipment",
  photo: "decor",
  registration: "venue",
  barricade: "venue",
  furniture: "seating",
  other: "decor",
};

export interface AdminComponentMaterial {
  color: string;
  metalness: number;
  roughness: number;
  opacity: number;
}

export interface AdminComponent {
  componentId: string;
  name: string;
  category: string;
  layer: string;
  geometryKind: string;
  geometryParams: Record<string, any>;
  widthM: number;
  depthM: number;
  heightM: number;
  footprintM2: number;
  material: AdminComponentMaterial;
  tags: string[];
  symbol: string;
  has3D: boolean;
  has2D: boolean;
  active: boolean;
  version: number;
  source: string;
  deactivationReason?: string;
  createdAt?: string;
  updatedAt?: string;
  raw: Record<string, any>;
}

export function normalizeAdminComponent(raw: any, fallbackId = ""): AdminComponent {
  const source = raw && typeof raw === "object" ? (raw as Record<string, any>) : {};
  const str = (value: unknown) =>
    value === undefined || value === null ? undefined : String(value);
  const geo =
    source.geometry && typeof source.geometry === "object" && !Array.isArray(source.geometry)
      ? (source.geometry as Record<string, any>)
      : {};
  const mat =
    source.material && typeof source.material === "object" && !Array.isArray(source.material)
      ? (source.material as Record<string, any>)
      : {};
  const numOr = (value: unknown, fallback: number) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };
  const category = String(source.category ?? "other").toLowerCase();
  return {
    componentId: String(source.componentId ?? source.id ?? fallbackId ?? ""),
    name: String(source.name ?? source.componentId ?? "Component"),
    category,
    layer: String(
      source.layer ?? COMPONENT_DEFAULT_LAYER_BY_CATEGORY[category] ?? "decor"
    ).toLowerCase(),
    geometryKind: String(geo.kind ?? "box").toLowerCase(),
    geometryParams:
      geo.params && typeof geo.params === "object" && !Array.isArray(geo.params)
        ? (geo.params as Record<string, any>)
        : {},
    widthM: numOr(source.widthM, 0),
    depthM: numOr(source.depthM, 0),
    heightM: numOr(source.heightM, 0),
    footprintM2: numOr(source.footprintM2, 0),
    material: {
      color: typeof mat.color === "string" ? mat.color : "#c9c2b6",
      metalness: numOr(mat.metalness, 0),
      roughness: numOr(mat.roughness, 0.7),
      opacity: numOr(mat.opacity, 1),
    },
    tags: Array.isArray(source.tags)
      ? source.tags.map((t: unknown) => String(t)).filter(Boolean)
      : [],
    symbol: String(source.symbol ?? ""),
    has3D: source.has3D !== false,
    has2D: source.has2D !== false,
    active: source.active !== false,
    version: numOr(source.version, 1),
    source: String(source.source ?? "custom"),
    deactivationReason: source.deactivationReason
      ? String(source.deactivationReason)
      : undefined,
    createdAt: str(source.createdAt),
    updatedAt: str(source.updatedAt),
    raw: source,
  };
}

export interface AdminComponentList {
  components: AdminComponent[];
  total: number;
  categories: string[];
}

export async function listAdminComponents(
  filters: {
    q?: string;
    category?: string;
    includeInactive?: boolean;
    limit?: number;
  } = {}
): Promise<AdminComponentList> {
  const data = await adminFetch<any>(
    `admin/components${qs({
      q: filters.q,
      category: filters.category,
      includeInactive: filters.includeInactive === false ? "false" : "true",
      limit: filters.limit ?? 500,
    })}`
  );
  const raw = Array.isArray(data?.components) ? data.components : Array.isArray(data) ? data : [];
  return {
    components: raw
      .filter((item: any) => item && typeof item === "object")
      .map((item: any) => normalizeAdminComponent(item)),
    total:
      typeof data?.total === "number" && Number.isFinite(data.total) ? data.total : raw.length,
    categories: Array.isArray(data?.categories)
      ? data.categories.map((c: unknown) => String(c))
      : [],
  };
}

export interface AdminComponentPayload {
  componentId?: string;
  name?: string;
  category?: string;
  layer?: string;
  widthM?: number | string;
  depthM?: number | string;
  heightM?: number | string;
  geometry?: { kind?: string; params?: Record<string, any> };
  material?: {
    color?: string;
    metalness?: number | string;
    roughness?: number | string;
    opacity?: number | string;
  };
  tags?: string[];
  symbol?: string;
  has3D?: boolean;
  has2D?: boolean;
  active?: boolean;
}

export async function createAdminComponent(
  payload: AdminComponentPayload
): Promise<AdminComponent> {
  const data = await adminFetch<any>("admin/components", { method: "POST", body: payload });
  if (!data?.component || typeof data.component !== "object") {
    throw new AdminApiError("The server did not return the created component.", 502);
  }
  return normalizeAdminComponent(data.component);
}

export async function updateAdminComponent(
  componentId: string,
  payload: AdminComponentPayload
): Promise<AdminComponent> {
  const data = await adminFetch<any>(`admin/components/${encodeURIComponent(componentId)}`, {
    method: "PATCH",
    body: payload,
  });
  if (!data?.component || typeof data.component !== "object") {
    throw new AdminApiError("The server did not return the updated component.", 502);
  }
  return normalizeAdminComponent(data.component, componentId);
}

/** Soft deactivate (DELETE) or re-activate (PATCH active:true) a component. */
export async function setAdminComponentActive(
  componentId: string,
  active: boolean,
  reason?: string
): Promise<AdminComponent> {
  if (active) {
    const data = await adminFetch<any>(`admin/components/${encodeURIComponent(componentId)}`, {
      method: "PATCH",
      body: { active: true },
    });
    if (!data?.component || typeof data.component !== "object") {
      throw new AdminApiError("The server did not return the updated component.", 502);
    }
    return normalizeAdminComponent(data.component, componentId);
  }
  const trimmed = (reason || "").trim();
  const data = await adminFetch<any>(
    `admin/components/${encodeURIComponent(componentId)}${qs({ reason: trimmed || undefined })}`,
    { method: "DELETE" }
  );
  if (!data?.component || typeof data.component !== "object") {
    throw new AdminApiError("The server did not return the deactivated component.", 502);
  }
  return normalizeAdminComponent(data.component, componentId);
}

/* ------------------------------------------------------------------ */
/* Agent feedback writeback memory                                     */
/* ------------------------------------------------------------------ */

export interface AdminAgentFeedbackItem {
  code?: string;
  title: string;
  severity: string;
  status: string;
  occurrences?: number;
  duplicateCount?: number;
  raw: Record<string, any>;
}

export interface AdminTopOpenIssue {
  code: string | null;
  title: string;
  severity: string;
  status: string;
  occurrences: number;
  reportCount: number;
  reportIds: string[];
  sources: string[];
}

export interface AdminAgentFeedbackRecord {
  feedbackId: string;
  source: string;
  reportId: string;
  generatedAt?: string;
  recordedAt?: string;
  updatedAt?: string;
  recordedBy?: string;
  summary: any;
  findings: AdminAgentFeedbackItem[];
  backlog: AdminAgentFeedbackItem[];
  links: any[];
  topOpenIssues: AdminTopOpenIssue[];
  openIssueCount: number;
  stats?: Record<string, any>;
  raw: Record<string, any>;
}

export interface AdminAgentFeedbackSummary {
  reportCount: number;
  openIssueCount: number;
  totalOpenOccurrences: number;
  topOpenIssues: AdminTopOpenIssue[];
}

export interface AdminAgentFeedbackResult {
  feedback: AdminAgentFeedbackRecord[];
  count: number;
  summary: AdminAgentFeedbackSummary;
  sources: string[];
}

const str = (value: unknown): string | undefined =>
  value === undefined || value === null ? undefined : String(value);

function normalizeFeedbackItem(raw: any): AdminAgentFeedbackItem {
  const source = raw && typeof raw === "object" ? (raw as Record<string, any>) : {};
  return {
    code: source.code !== undefined && source.code !== null ? String(source.code) : undefined,
    title: String(source.title ?? source.message ?? source.description ?? "Untitled issue"),
    severity: String(source.severity ?? "medium").toLowerCase(),
    status: String(source.status ?? "open").toLowerCase(),
    occurrences:
      typeof source.occurrences === "number" && Number.isFinite(source.occurrences)
        ? source.occurrences
        : undefined,
    duplicateCount:
      typeof source.duplicateCount === "number" && Number.isFinite(source.duplicateCount)
        ? source.duplicateCount
        : undefined,
    raw: source,
  };
}

function normalizeTopOpenIssue(raw: any): AdminTopOpenIssue {
  const source = raw && typeof raw === "object" ? (raw as Record<string, any>) : {};
  return {
    code: source.code !== undefined && source.code !== null ? String(source.code) : null,
    title: String(source.title ?? "Untitled issue"),
    severity: String(source.severity ?? "medium").toLowerCase(),
    status: String(source.status ?? "open").toLowerCase(),
    occurrences: Number(source.occurrences) || 0,
    reportCount: Number(source.reportCount) || 0,
    reportIds: Array.isArray(source.reportIds) ? source.reportIds.map(String) : [],
    sources: Array.isArray(source.sources) ? source.sources.map(String) : [],
  };
}

function normalizeAgentFeedbackRecord(raw: any): AdminAgentFeedbackRecord {
  const source = raw && typeof raw === "object" ? (raw as Record<string, any>) : {};
  return {
    feedbackId: String(source.feedbackId ?? source.id ?? ""),
    source: String(source.source ?? ""),
    reportId: String(source.reportId ?? ""),
    generatedAt: str(source.generatedAt),
    recordedAt: str(source.recordedAt),
    updatedAt: str(source.updatedAt),
    recordedBy: str(source.recordedBy),
    summary: source.summary ?? "",
    findings: Array.isArray(source.findings) ? source.findings.map(normalizeFeedbackItem) : [],
    backlog: Array.isArray(source.backlog) ? source.backlog.map(normalizeFeedbackItem) : [],
    links: Array.isArray(source.links) ? source.links : [],
    topOpenIssues: Array.isArray(source.topOpenIssues)
      ? source.topOpenIssues.map(normalizeTopOpenIssue)
      : [],
    openIssueCount: Number(source.openIssueCount) || 0,
    stats:
      source.stats && typeof source.stats === "object" ? (source.stats as Record<string, any>) : undefined,
    raw: source,
  };
}

export async function listAdminAgentFeedback(
  filters: { source?: string; reportId?: string; limit?: number } = {}
): Promise<AdminAgentFeedbackResult> {
  const data = await adminFetch<any>(
    `agent-feedback${qs({
      source: filters.source,
      reportId: filters.reportId,
      limit: filters.limit,
    })}`
  );
  const raw =
    (Array.isArray(data?.feedback) && data.feedback) ||
    (Array.isArray(data?.items) && data.items) ||
    [];
  const summaryRaw = data?.summary && typeof data.summary === "object" ? data.summary : {};
  return {
    feedback: raw
      .filter((item: any) => item && typeof item === "object")
      .map(normalizeAgentFeedbackRecord),
    count: Number(data?.count) || raw.length,
    summary: {
      reportCount: Number(summaryRaw.reportCount) || raw.length,
      openIssueCount: Number(summaryRaw.openIssueCount) || 0,
      totalOpenOccurrences: Number(summaryRaw.totalOpenOccurrences) || 0,
      topOpenIssues: Array.isArray(summaryRaw.topOpenIssues)
        ? summaryRaw.topOpenIssues.map(normalizeTopOpenIssue)
        : [],
    },
    sources: Array.isArray(data?.sources) ? data.sources.map(String) : [],
  };
}

/* ------------------------------------------------------------------ */
/* Invoices & purchase orders (admin)                                  */
/* ------------------------------------------------------------------ */

export interface AdminDocumentLineItem {
  itemName?: string;
  specification?: string;
  unit?: string;
  quantity?: number;
  rate?: number;
  amount?: number;
}

export interface AdminStatusHistoryEntry {
  status: string;
  at?: string;
  by?: string;
  note?: string;
}

export interface AdminInvoice {
  invoiceId: string;
  invoiceNumber: string;
  status: string;
  title?: string;
  workOrderId?: string;
  ownerId?: string;
  eventId?: string;
  partnerId?: string;
  clientName?: string;
  clientEmail?: string;
  subtotal?: number;
  taxes?: number;
  total?: number;
  currency?: string;
  taxStatus?: string;
  taxNote?: string;
  planningFee?: number;
  planningFeeLabel?: string;
  planningFeeNote?: string;
  notes?: string;
  dueDate?: string;
  issuedAt?: string;
  paidAt?: string;
  cancelledAt?: string;
  createdAt?: string;
  updatedAt?: string;
  lineItems: AdminDocumentLineItem[];
  statusHistory: AdminStatusHistoryEntry[];
  raw: Record<string, any>;
}

export interface AdminPurchaseOrder {
  purchaseOrderId: string;
  poNumber: string;
  status: string;
  title?: string;
  workOrderId?: string;
  ownerId?: string;
  eventId?: string;
  vendorId?: string;
  supplierName?: string;
  supplierEmail?: string;
  subtotal?: number;
  taxes?: number;
  total?: number;
  currency?: string;
  taxStatus?: string;
  taxNote?: string;
  planningFee?: number;
  planningFeeLabel?: string;
  planningFeeNote?: string;
  notes?: string;
  deliveryDate?: string;
  issuedAt?: string;
  fulfilledAt?: string;
  cancelledAt?: string;
  createdAt?: string;
  updatedAt?: string;
  lineItems: AdminDocumentLineItem[];
  statusHistory: AdminStatusHistoryEntry[];
  raw: Record<string, any>;
}

function normalizeDocLineItems(raw: any): AdminDocumentLineItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((line: any) => line && typeof line === "object")
    .map((line: any) => ({
      itemName: str(line.itemName ?? line.name),
      specification: str(line.specification ?? line.description),
      unit: str(line.unit),
      quantity: typeof line.quantity === "number" ? line.quantity : undefined,
      rate: typeof line.rate === "number" ? line.rate : undefined,
      amount: typeof line.amount === "number" ? line.amount : undefined,
    }));
}

function normalizeStatusHistory(raw: any): AdminStatusHistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry: any) => entry && typeof entry === "object")
    .map((entry: any) => ({
      status: String(entry.status ?? ""),
      at: str(entry.at),
      by: str(entry.by),
      note: str(entry.note),
    }));
}

function normalizeAdminInvoice(raw: any): AdminInvoice {
  const source = raw && typeof raw === "object" ? (raw as Record<string, any>) : {};
  const client = source.client && typeof source.client === "object" ? source.client : {};
  return {
    invoiceId: String(source.invoiceId ?? source.id ?? ""),
    invoiceNumber: String(source.invoiceNumber ?? ""),
    status: String(source.status ?? "draft").toLowerCase(),
    title: str(source.title),
    workOrderId: str(source.workOrderId),
    ownerId: str(source.ownerId),
    eventId: str(source.eventId),
    partnerId: str(source.partnerId),
    clientName: str(client.name),
    clientEmail: str(client.email),
    subtotal: typeof source.subtotal === "number" ? source.subtotal : undefined,
    taxes: typeof source.taxes === "number" ? source.taxes : undefined,
    total: typeof source.total === "number" ? source.total : undefined,
    currency: str(source.currency),
    taxStatus: str(source.taxStatus),
    taxNote: str(source.taxNote),
    planningFee:
      typeof source.planningFee?.planningFee === "number"
        ? source.planningFee.planningFee
        : undefined,
    planningFeeLabel: str(source.planningFee?.tierLabel),
    planningFeeNote: str(source.planningFeeNote),
    notes: str(source.notes),
    dueDate: str(source.dueDate),
    issuedAt: str(source.issuedAt),
    paidAt: str(source.paidAt),
    cancelledAt: str(source.cancelledAt),
    createdAt: str(source.createdAt),
    updatedAt: str(source.updatedAt),
    lineItems: normalizeDocLineItems(source.lineItems),
    statusHistory: normalizeStatusHistory(source.statusHistory),
    raw: source,
  };
}

function normalizeAdminPurchaseOrder(raw: any): AdminPurchaseOrder {
  const source = raw && typeof raw === "object" ? (raw as Record<string, any>) : {};
  const supplier = source.supplier && typeof source.supplier === "object" ? source.supplier : {};
  return {
    purchaseOrderId: String(source.purchaseOrderId ?? source.id ?? ""),
    poNumber: String(source.poNumber ?? ""),
    status: String(source.status ?? "draft").toLowerCase(),
    title: str(source.title),
    workOrderId: str(source.workOrderId),
    ownerId: str(source.ownerId),
    eventId: str(source.eventId),
    vendorId: str(source.vendorId),
    supplierName: str(supplier.name),
    supplierEmail: str(supplier.email),
    subtotal: typeof source.subtotal === "number" ? source.subtotal : undefined,
    taxes: typeof source.taxes === "number" ? source.taxes : undefined,
    total: typeof source.total === "number" ? source.total : undefined,
    currency: str(source.currency),
    taxStatus: str(source.taxStatus),
    taxNote: str(source.taxNote),
    planningFee:
      typeof source.planningFee?.planningFee === "number"
        ? source.planningFee.planningFee
        : undefined,
    planningFeeLabel: str(source.planningFee?.tierLabel),
    planningFeeNote: str(source.planningFeeNote),
    notes: str(source.notes),
    deliveryDate: str(source.deliveryDate),
    issuedAt: str(source.issuedAt),
    fulfilledAt: str(source.fulfilledAt),
    cancelledAt: str(source.cancelledAt),
    createdAt: str(source.createdAt),
    updatedAt: str(source.updatedAt),
    lineItems: normalizeDocLineItems(source.lineItems),
    statusHistory: normalizeStatusHistory(source.statusHistory),
    raw: source,
  };
}

export async function listAdminInvoices(
  filters: { status?: string; workOrderId?: string; ownerId?: string } = {}
): Promise<AdminInvoice[]> {
  const data = await adminFetch<any>(
    `invoices${qs({
      status: filters.status,
      workOrderId: filters.workOrderId,
      ownerId: filters.ownerId,
    })}`
  );
  const raw = Array.isArray(data?.invoices) ? data.invoices : Array.isArray(data) ? data : [];
  return raw
    .filter((item: any) => item && typeof item === "object")
    .map(normalizeAdminInvoice);
}

export async function listAdminPurchaseOrders(
  filters: { status?: string; workOrderId?: string; ownerId?: string } = {}
): Promise<AdminPurchaseOrder[]> {
  const data = await adminFetch<any>(
    `purchase-orders${qs({
      status: filters.status,
      workOrderId: filters.workOrderId,
      ownerId: filters.ownerId,
    })}`
  );
  const raw = Array.isArray(data?.purchaseOrders)
    ? data.purchaseOrders
    : Array.isArray(data)
      ? data
      : [];
  return raw
    .filter((item: any) => item && typeof item === "object")
    .map(normalizeAdminPurchaseOrder);
}

export async function updateAdminInvoiceStatus(
  invoiceId: string,
  status: string,
  note?: string
): Promise<{ invoice: AdminInvoice; changed: boolean }> {
  const data = await adminFetch<any>(`invoices/${encodeURIComponent(invoiceId)}`, {
    method: "PATCH",
    body: { status, ...(note ? { note } : {}) },
  });
  return {
    invoice: normalizeAdminInvoice(data?.invoice ?? {}),
    changed: data?.changed === true,
  };
}

export async function updateAdminPurchaseOrderStatus(
  purchaseOrderId: string,
  status: string,
  note?: string
): Promise<{ purchaseOrder: AdminPurchaseOrder; changed: boolean }> {
  const data = await adminFetch<any>(
    `purchase-orders/${encodeURIComponent(purchaseOrderId)}`,
    { method: "PATCH", body: { status, ...(note ? { note } : {}) } }
  );
  return {
    purchaseOrder: normalizeAdminPurchaseOrder(data?.purchaseOrder ?? {}),
    changed: data?.changed === true,
  };
}

function filenameFromDisposition(header: string | null): string {
  if (!header) return "";
  const star = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header);
  if (star && star[1]) {
    try {
      return decodeURIComponent(star[1].trim().replace(/^"|"$/g, ""));
    } catch {
      return star[1].trim();
    }
  }
  const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(header);
  return plain && plain[1] ? plain[1].trim() : "";
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  if (typeof window === "undefined") return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
}

async function adminFetchBlob(
  path: string,
  fallbackFilename: string
): Promise<{ blob: Blob; filename: string }> {
  const token = await getAdminIdToken();
  let response: Response;
  try {
    response = await fetch(`/api/studio/${path}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}`, Accept: "*/*" },
      cache: "no-store",
    });
  } catch {
    throw new AdminApiError(
      "Could not reach Eventalogy. Check your connection and try again.",
      0,
      "NETWORK"
    );
  }
  if (!response.ok) {
    let data: any = null;
    try {
      const text = await response.text();
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    throw new AdminApiError(
      friendlyStatus(
        response.status,
        (typeof data?.error === "string" && data.error) ||
          (typeof data?.message === "string" && data.message) ||
          undefined
      ),
      response.status,
      typeof data?.code === "string" ? data.code : undefined
    );
  }
  const blob = await response.blob();
  const filename =
    filenameFromDisposition(response.headers.get("content-disposition"))
      .replace(/[\\/]+/g, "_")
      .trim() || fallbackFilename;
  return { blob, filename };
}

export async function downloadAdminInvoicePdf(
  invoice: Pick<AdminInvoice, "invoiceId" | "invoiceNumber">
): Promise<string> {
  const { blob, filename } = await adminFetchBlob(
    `invoices/${encodeURIComponent(invoice.invoiceId)}/pdf?format=pdf`,
    `${invoice.invoiceNumber || invoice.invoiceId}.pdf`
  );
  triggerBlobDownload(blob, filename);
  return filename;
}

export async function downloadAdminPurchaseOrderPdf(
  po: Pick<AdminPurchaseOrder, "purchaseOrderId" | "poNumber">
): Promise<string> {
  const { blob, filename } = await adminFetchBlob(
    `purchase-orders/${encodeURIComponent(po.purchaseOrderId)}/pdf?format=pdf`,
    `${po.poNumber || po.purchaseOrderId}.pdf`
  );
  triggerBlobDownload(blob, filename);
  return filename;
}
