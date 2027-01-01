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

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "AdminApiError";
    this.status = status;
    this.code = code;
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
    throw new AdminApiError(
      friendlyStatus(response.status, fallback),
      response.status,
      typeof data?.code === "string" ? data.code : undefined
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
