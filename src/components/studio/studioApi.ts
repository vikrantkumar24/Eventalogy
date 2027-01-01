import { StudioApiError } from "@/components/wedding3d/api";
import type { CatalogComponent, DesignPlan, RevisionOp } from "@/components/wedding3d/types";

/* ------------------------------------------------------------------ */
/* Core request helper (same-origin proxy at /api/studio/*)            */
/* ------------------------------------------------------------------ */

function friendlyStatusMessage(status: number, fallback?: string): string {
  if (status === 401) return "Your session expired. Sign in again.";
  if (status === 403) return fallback || "You do not have permission to do that.";
  if (status === 404) return fallback || "This feature is not available on the server yet.";
  if (status === 409) return fallback || "Something changed elsewhere. Refresh and try again.";
  if (status === 501) return fallback || "This feature is not enabled on the server yet.";
  if (status === 429) return "Too many requests in a short time. Wait a few seconds and try again.";
  return fallback || "The request could not be completed.";
}

async function studioFetch<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string | null;
    allowAnonymous?: boolean;
  } = {}
): Promise<T> {
  const { method = "GET", body, token, allowAnonymous = false } = options;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (!token && !allowAnonymous) {
    throw new StudioApiError("Sign in is required.", 401);
  }
  let response: Response;
  try {
    response = await fetch(`/api/studio/${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new StudioApiError("Could not reach Eventalogy. Check your connection and try again.", 0);
  }
  const text = await response.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    const message =
      (data && typeof data.error === "string" && data.error) ||
      (data && typeof data.message === "string" && data.message) ||
      friendlyStatusMessage(response.status);
    throw new StudioApiError(String(message), response.status, data?.code);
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
/* Public 3D component catalog                                         */
/* ------------------------------------------------------------------ */

export interface PublicComponentCatalog {
  components: CatalogComponent[];
  categories: string[];
  total: number;
}

const CATALOG_MEMORY_TTL_MS = 5 * 60 * 1000;
const CATALOG_STORAGE_KEY = "eventalogy:componentCatalog:v1";
const CATALOG_STORAGE_TTL_MS = 24 * 60 * 60 * 1000;

let catalogMemoryCache: { at: number; data: PublicComponentCatalog } | null = null;
let lastCatalogSuccess: PublicComponentCatalog | null = null;
let catalogInFlight: Promise<PublicComponentCatalog> | null = null;

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function positiveDimension(value: unknown, fallback = 1): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(500, Math.max(0.05, Math.round(n * 1000) / 1000));
}

function normalizeCatalogComponent(raw: any): CatalogComponent | null {
  if (!raw || typeof raw !== "object") return null;
  const componentId = String(raw.componentId ?? raw.id ?? "").trim();
  if (!componentId) return null;
  const rawGeometry = raw.geometry && typeof raw.geometry === "object" ? raw.geometry : {};
  const kind = String(rawGeometry.kind ?? raw.kind ?? "box").trim() || "box";
  const params =
    rawGeometry.params && typeof rawGeometry.params === "object" && !Array.isArray(rawGeometry.params)
      ? (rawGeometry.params as Record<string, any>)
      : {};
  const rawMaterial = raw.material && typeof raw.material === "object" ? raw.material : {};
  const color =
    typeof rawMaterial.color === "string" && rawMaterial.color.trim()
      ? rawMaterial.color.trim()
      : "#c9c2b6";
  const circleByKind =
    kind === "round_table" || kind === "cylinder" || kind === "stool" || kind === "chandelier";
  const shape: "rect" | "circle" =
    raw.shape === "circle" || raw.shape === "rect" ? raw.shape : circleByKind ? "circle" : "rect";
  const widthM = positiveDimension(raw.widthM, 1);
  const depthM = positiveDimension(raw.depthM, widthM);
  const heightM = positiveDimension(raw.heightM, 1);
  const tags = Array.isArray(raw.tags)
    ? raw.tags.filter((tag: unknown) => typeof tag === "string" && tag.trim()).map(String)
    : [];
  const category = String(raw.category ?? "other").trim().toLowerCase() || "other";
  const versionNum = Number(raw.version);
  return {
    componentId,
    name: String(raw.name ?? componentId).trim() || componentId,
    category,
    shape,
    widthM,
    depthM,
    heightM,
    footprintM2: typeof raw.footprintM2 === "number" && Number.isFinite(raw.footprintM2)
      ? raw.footprintM2
      : undefined,
    geometry: { kind, params },
    material: {
      color,
      metalness: clampNumber(rawMaterial.metalness, 0, 1, 0),
      roughness: clampNumber(rawMaterial.roughness, 0.02, 1, 0.7),
      opacity: clampNumber(rawMaterial.opacity, 0.05, 1, 1),
    },
    tags,
    layer: typeof raw.layer === "string" ? raw.layer.trim().toLowerCase() || undefined : undefined,
    symbol: typeof raw.symbol === "string" ? raw.symbol.trim() || undefined : undefined,
    active: raw.active !== false,
    version: Number.isFinite(versionNum) ? versionNum : undefined,
  };
}

export function normalizeComponentCatalog(raw: any): PublicComponentCatalog {
  const list = Array.isArray(raw?.components)
    ? raw.components
    : Array.isArray(raw?.items)
      ? raw.items
      : Array.isArray(raw)
        ? raw
        : [];
  const seen = new Set<string>();
  const components: CatalogComponent[] = [];
  for (const item of list) {
    const normalized = normalizeCatalogComponent(item);
    if (!normalized || seen.has(normalized.componentId)) continue;
    seen.add(normalized.componentId);
    components.push(normalized);
  }
  const categories = Array.isArray(raw?.categories)
    ? raw.categories.filter((c: unknown) => typeof c === "string" && c.trim()).map(String)
    : Array.from(new Set(components.map((component) => component.category)));
  const totalRaw = Number(raw?.total);
  return {
    components,
    categories,
    total: Number.isFinite(totalRaw) && totalRaw >= components.length ? totalRaw : components.length,
  };
}

function readStoredCatalog(): PublicComponentCatalog | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CATALOG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    if (typeof parsed.at === "number" && Date.now() - parsed.at > CATALOG_STORAGE_TTL_MS) {
      return null;
    }
    const data = normalizeComponentCatalog(parsed.data ?? parsed);
    return data.components.length > 0 ? data : null;
  } catch {
    return null;
  }
}

function writeStoredCatalog(data: PublicComponentCatalog): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      CATALOG_STORAGE_KEY,
      JSON.stringify({ at: Date.now(), data })
    );
  } catch {
    // Storage may be unavailable or full — memory cache still works.
  }
}

/**
 * Public 3D component catalog (`GET /api/public/components/catalog`).
 * Cached in memory (5 min) and localStorage (24 h). Never throws: on failure
 * it falls back to the last good response, then to stale storage, then empty.
 */
export async function fetchComponentCatalog(
  options: { force?: boolean; limit?: number } = {}
): Promise<PublicComponentCatalog> {
  const limit = Math.min(500, Math.max(1, Math.round(options.limit ?? 200)));
  if (!options.force && catalogMemoryCache && Date.now() - catalogMemoryCache.at < CATALOG_MEMORY_TTL_MS) {
    return catalogMemoryCache.data;
  }
  if (catalogInFlight) return catalogInFlight;

  catalogInFlight = (async () => {
    try {
      const data = await studioFetch<any>(
        `public/components/catalog${qs({ limit })}`,
        { allowAnonymous: true }
      );
      if (data && data.success === false) {
        throw new StudioApiError(String(data.error || "Catalog unavailable."), 502);
      }
      const normalized = normalizeComponentCatalog(data);
      catalogMemoryCache = { at: Date.now(), data: normalized };
      lastCatalogSuccess = normalized;
      if (normalized.components.length > 0) writeStoredCatalog(normalized);
      return normalized;
    } catch {
      const fallback = lastCatalogSuccess ?? readStoredCatalog();
      if (fallback) {
        catalogMemoryCache = { at: Date.now() - CATALOG_MEMORY_TTL_MS, data: fallback };
        return fallback;
      }
      return { components: [], categories: [], total: 0 };
    } finally {
      catalogInFlight = null;
    }
  })();
  return catalogInFlight;
}

export function getCachedComponentCatalog(): CatalogComponent[] {
  return lastCatalogSuccess?.components ?? [];
}

/* ------------------------------------------------------------------ */
/* Partner suggestions + client-submitted leads                        */
/* ------------------------------------------------------------------ */

export interface PartnerSuggestion {
  id: string;
  type: "vendor" | "venue";
  name: string;
  categoryIds: string[];
  city: string;
  capacity?: number;
  priceFrom?: number;
  image?: string;
  verified: boolean;
}

export async function fetchPartnerSuggestions(params: {
  type: "vendor" | "venue";
  city?: string;
  categoryId?: string;
  q?: string;
  minCapacity?: number;
  maxBudget?: number;
  limit?: number;
}): Promise<PartnerSuggestion[]> {
  const data = await studioFetch<any>(
    `public/partners/suggestions${qs({
      type: params.type,
      city: params.city,
      categoryId: params.categoryId,
      q: params.q,
      minCapacity: params.minCapacity,
      maxBudget: params.maxBudget,
      limit: params.limit ?? 20,
    })}`,
    { allowAnonymous: true }
  );
  const raw = Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [];
  return raw
    .filter((item: any) => item && (item.id || item.partnerId))
    .map((item: any) => ({
      id: String(item.id ?? item.partnerId),
      type: item.type === "venue" ? "venue" : params.type,
      name: String(item.name ?? item.businessName ?? "Partner"),
      categoryIds: Array.isArray(item.categoryIds)
        ? item.categoryIds.map(String)
        : item.categoryId
          ? [String(item.categoryId)]
          : [],
      city: String(item.city ?? ""),
      capacity: typeof item.capacity === "number" ? item.capacity : undefined,
      priceFrom: typeof item.priceFrom === "number" ? item.priceFrom : undefined,
      image: typeof item.image === "string" ? item.image : undefined,
      verified: item.verified !== false,
    }));
}

export interface PartnerLeadInput {
  type: "vendor" | "venue";
  businessName: string;
  category: string;
  contactPerson: string;
  phone: string;
  city: string;
  notes?: string;
}

export interface PartnerLead extends PartnerLeadInput {
  id: string;
  status: string;
  createdAt?: string;
  adminNote?: string;
}

function normalizeLead(raw: any): PartnerLead {
  return {
    id: String(raw?.id ?? raw?.leadId ?? ""),
    type: raw?.type === "venue" ? "venue" : "vendor",
    businessName: String(raw?.businessName ?? raw?.name ?? "Contact"),
    category: String(raw?.category ?? raw?.categoryId ?? ""),
    contactPerson: String(raw?.contactPerson ?? raw?.contactName ?? ""),
    phone: String(raw?.phone ?? raw?.whatsapp ?? ""),
    city: String(raw?.city ?? ""),
    notes: raw?.notes ? String(raw.notes) : undefined,
    status: String(raw?.status ?? "submitted"),
    createdAt: raw?.createdAt ? String(raw.createdAt) : undefined,
    adminNote: raw?.adminNote ? String(raw.adminNote) : undefined,
  };
}

export async function submitPartnerLead(
  token: string,
  lead: PartnerLeadInput
): Promise<PartnerLead> {
  const data = await studioFetch<any>("partner-leads", {
    method: "POST",
    body: {
      type: lead.type,
      name: lead.businessName,
      category: lead.category || undefined,
      contactPerson: lead.contactPerson || undefined,
      phone: lead.phone,
      city: lead.city || undefined,
      notes: lead.notes || undefined,
    },
    token,
  });
  return normalizeLead(data?.lead ?? data?.item ?? data);
}

export async function listMyPartnerLeads(token: string): Promise<PartnerLead[]> {
  const data = await studioFetch<any>("partner-leads/mine", { token });
  const raw = Array.isArray(data?.items) ? data.items : Array.isArray(data?.leads) ? data.leads : Array.isArray(data) ? data : [];
  return raw.map(normalizeLead);
}

/* ------------------------------------------------------------------ */
/* Planning fee + 3D tier gating                                       */
/* ------------------------------------------------------------------ */

export type ThreeDMode = "none" | "optional" | "included";

export interface PlanningFeeInfo {
  tier: string;
  tierLabel: string;
  planningFee: number;
  threeDMode: ThreeDMode;
  source: "server" | "local";
}

export function localTierForEventValue(eventValue: number): PlanningFeeInfo {
  const value = Number.isFinite(eventValue) && eventValue > 0 ? eventValue : 0;
  if (value > 500000) {
    return {
      tier: "tier_3",
      tierLabel: "Tier 3",
      planningFee: 19999,
      threeDMode: "included",
      source: "local",
    };
  }
  if (value >= 200000) {
    return {
      tier: "tier_2",
      tierLabel: "Tier 2",
      planningFee: 9999,
      threeDMode: "optional",
      source: "local",
    };
  }
  return {
    tier: "tier_1",
    tierLabel: "Tier 1",
    planningFee: 4999,
    threeDMode: "none",
    source: "local",
  };
}

function normalizeThreeDMode(raw: unknown, eventValue: number): ThreeDMode {
  if (raw === "none" || raw === "optional" || raw === "included") return raw;
  return localTierForEventValue(eventValue).threeDMode;
}

export async function fetchPlanningFee(
  token: string | null | undefined,
  eventValue: number
): Promise<PlanningFeeInfo> {
  const fallback = localTierForEventValue(eventValue);
  if (!token) return fallback;
  try {
    const data = await studioFetch<any>(
      `payments/planning-fee${qs({ eventValue: Math.round(eventValue) })}`,
      { token }
    );
    const fee = Number(data?.planningFee);
    if (!Number.isFinite(fee)) return fallback;
    return {
      tier: String(data?.tier ?? fallback.tier),
      tierLabel: String(data?.tierLabel ?? fallback.tierLabel),
      planningFee: fee,
      threeDMode: normalizeThreeDMode(data?.threeDMode, eventValue),
      source: "server",
    };
  } catch {
    return fallback;
  }
}

export function rememberPlanEventValue(designId: string, eventValue: number): void {
  if (typeof window === "undefined" || !designId) return;
  try {
    window.localStorage.setItem(
      `eventalogy:planEventValue:${designId}`,
      String(Math.round(eventValue))
    );
  } catch {
    // storage may be blocked; query params still carry the value
  }
}

export interface RememberedPartner {
  id: string;
  name: string;
  type: "vendor" | "venue";
}

export function rememberPlanPartners(designId: string, partners: RememberedPartner[]): void {
  if (typeof window === "undefined" || !designId) return;
  try {
    window.localStorage.setItem(
      `eventalogy:planPartners:${designId}`,
      JSON.stringify(partners.slice(0, 30))
    );
  } catch {
    // Non-fatal: partners can also be added manually on the work order page.
  }
}

export function getRememberedPlanPartners(designId: string | undefined | null): RememberedPartner[] {
  if (typeof window === "undefined" || !designId) return [];
  try {
    const raw = window.localStorage.getItem(`eventalogy:planPartners:${designId}`);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((p) => p && typeof p.id === "string" && typeof p.name === "string")
      .map((p) => ({
        id: p.id,
        name: p.name,
        type: p.type === "venue" || /venue/i.test(p.id) ? "venue" : "vendor",
      }));
  } catch {
    return [];
  }
}

export function getRememberedEventValue(designId: string | undefined | null): number | null {
  if (typeof window === "undefined" || !designId) return null;
  try {
    const raw = window.localStorage.getItem(`eventalogy:planEventValue:${designId}`);
    if (!raw) return null;
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Party rooms (family co-planning)                                    */
/* ------------------------------------------------------------------ */

export interface PartyMember {
  uid: string;
  name?: string;
  email?: string;
  role: string;
  joinedAt?: string;
}

export interface PartyRoom {
  id: string;
  name: string;
  code: string;
  ownerId?: string;
  designId?: string | null;
  eventId?: string | null;
  status: string;
  locked: boolean;
  finalized: boolean;
  completed: boolean;
  planPaid?: boolean;
  maxMembers: number;
  seatLimit?: number;
  members: PartyMember[];
  createdAt?: string;
  updatedAt?: string;
}

function normalizeMember(raw: any): PartyMember {
  return {
    uid: String(raw?.uid ?? raw?.id ?? raw?.userId ?? ""),
    name: raw?.name || raw?.displayName || undefined,
    email: raw?.email || undefined,
    role: String(raw?.role ?? "viewer").toLowerCase(),
    joinedAt: raw?.joinedAt || undefined,
  };
}

export function normalizeParty(raw: any, fallbackId = ""): PartyRoom {
  const source = raw?.room ?? raw?.party ?? raw ?? {};
  const membersRaw = source.members;
  const members: PartyMember[] = Array.isArray(membersRaw)
    ? membersRaw.map(normalizeMember)
    : membersRaw && typeof membersRaw === "object"
      ? Object.entries(membersRaw).map(([uid, value]) =>
          normalizeMember({ uid, ...(value as Record<string, unknown>) })
        )
      : [];
  const status = String(source.status ?? "").toLowerCase();
  const planPaid =
    typeof source.planPaid === "boolean"
      ? source.planPaid
      : source.planPaid === "true"
        ? true
        : source.planPaid === "false"
          ? false
          : undefined;
  const seatLimitRaw = Number(source.seatLimit);
  const seatLimit =
    Number.isFinite(seatLimitRaw) && seatLimitRaw > 0 ? Math.floor(seatLimitRaw) : undefined;
  const maxMembersRaw = Number(source.maxMembers ?? source.seatLimit);
  const defaultMax = planPaid === false ? 2 : 6;
  const maxMembers = Math.max(
    1,
    Number.isFinite(maxMembersRaw) && maxMembersRaw > 0
      ? Math.floor(maxMembersRaw)
      : seatLimit ?? defaultMax
  );
  return {
    id: String(source.id ?? source.partyId ?? source.roomId ?? source._id ?? fallbackId),
    name: String(source.name ?? source.title ?? "Planning room"),
    code: String(source.code ?? source.joinCode ?? source.inviteCode ?? ""),
    ownerId: source.ownerId ? String(source.ownerId) : source.ownerUid ? String(source.ownerUid) : undefined,
    designId: source.designId ? String(source.designId) : null,
    eventId: source.eventId ? String(source.eventId) : null,
    status: status || (source.finalized || source.finalizedAt ? "finalized" : "open"),
    locked: Boolean(source.locked) || status === "locked" || status === "completed",
    finalized:
      Boolean(source.finalized || source.finalizedAt) ||
      status === "finalized" ||
      status === "locked" ||
      status === "completed",
    completed: Boolean(source.completed) || status === "completed",
    planPaid,
    maxMembers,
    seatLimit,
    members,
    createdAt: source.createdAt || undefined,
    updatedAt: source.updatedAt || undefined,
  };
}

export async function createPartyRoom(
  token: string,
  input: { name: string; designId?: string; eventId?: string }
): Promise<PartyRoom> {
  const data = await studioFetch<any>("party", { method: "POST", body: input, token });
  return normalizeParty(data);
}

export async function listMyPartyRooms(token: string): Promise<PartyRoom[]> {
  const data = await studioFetch<any>("party/mine", { token });
  const raw = Array.isArray(data?.items)
    ? data.items
    : Array.isArray(data?.rooms)
      ? data.rooms
      : Array.isArray(data?.parties)
        ? data.parties
        : Array.isArray(data)
          ? data
          : [];
  return raw.map((item: any) => normalizeParty(item));
}

export async function joinPartyRoom(token: string, code: string): Promise<PartyRoom> {
  const data = await studioFetch<any>("party/join", {
    method: "POST",
    body: { code: code.trim() },
    token,
  });
  return normalizeParty(data, "");
}

export async function getPartyRoom(token: string, id: string): Promise<PartyRoom> {
  const data = await studioFetch<any>(`party/${encodeURIComponent(id)}`, { token });
  return normalizeParty(data, id);
}

export async function updatePartyMember(
  token: string,
  id: string,
  uid: string,
  update: { role?: string; remove?: boolean }
): Promise<PartyRoom | null> {
  const data = await studioFetch<any>(
    `party/${encodeURIComponent(id)}/members/${encodeURIComponent(uid)}`,
    { method: "PATCH", body: update, token }
  );
  return data && (data.room || data.party || data.id || data.members) ? normalizeParty(data, id) : null;
}

export async function setPartyLocked(
  token: string,
  id: string,
  locked: boolean
): Promise<PartyRoom | null> {
  const data = await studioFetch<any>(`party/${encodeURIComponent(id)}/lock`, {
    method: "POST",
    body: { locked },
    token,
  });
  return data && (data.room || data.party || data.id || data.members) ? normalizeParty(data, id) : null;
}

export async function finalizeParty(token: string, id: string): Promise<PartyRoom | null> {
  const data = await studioFetch<any>(`party/${encodeURIComponent(id)}/finalize`, {
    method: "POST",
    body: {},
    token,
  });
  return data && (data.room || data.party || data.id || data.members) ? normalizeParty(data, id) : null;
}

export async function completePartyRoom(token: string, id: string): Promise<PartyRoom | null> {
  const data = await studioFetch<any>(`party/${encodeURIComponent(id)}/complete`, {
    method: "POST",
    body: {},
    token,
  });
  return data && (data.room || data.party || data.id || data.members) ? normalizeParty(data, id) : null;
}

function extractDesign(data: any): DesignPlan | null {
  const candidate = data?.design ?? data?.plan ?? data;
  if (candidate && Array.isArray(candidate.objects) && candidate.room) return candidate as DesignPlan;
  return null;
}

export async function getPartyDesign(token: string, id: string): Promise<DesignPlan | null> {
  const data = await studioFetch<any>(`party/${encodeURIComponent(id)}/design`, { token });
  return extractDesign(data);
}

export async function revisePartyDesign(
  token: string,
  id: string,
  operations: RevisionOp[],
  expectedVersion: number,
  label?: string
): Promise<DesignPlan | null> {
  const data = await studioFetch<any>(`party/${encodeURIComponent(id)}/design/revision`, {
    method: "POST",
    body: { operations, expectedVersion, label },
    token,
  });
  const design = extractDesign(data);
  if (design) return design;
  // Some responses only confirm the revision; reload the shared design.
  return getPartyDesign(token, id);
}

/* ------------------------------------------------------------------ */
/* Party chat + Stud AI                                                */
/* ------------------------------------------------------------------ */

export type PartyMessageRole = "owner" | "editor" | "viewer" | "ai";
export type PartyMessageKind = "user" | "ai";

export interface PartyMessage {
  messageId: string;
  partyId?: string;
  senderUid?: string;
  senderName: string;
  senderRole: PartyMessageRole;
  kind: PartyMessageKind;
  text: string;
  createdAt?: string;
}

export interface PartyAiResult {
  reply: string;
  userMessage: PartyMessage | null;
  aiMessage: PartyMessage | null;
  mode?: string;
}

function toIsoString(value: unknown): string | undefined {
  if (!value) return undefined;
  if (typeof value === "string") return value;
  if (typeof value === "number") {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
  }
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (typeof (obj as any).toDate === "function") {
      try {
        const date = (obj as any).toDate() as Date;
        if (date instanceof Date && !Number.isNaN(date.getTime())) return date.toISOString();
      } catch {
        // fall through to other timestamp shapes
      }
    }
    if (typeof obj._seconds === "number") {
      return new Date(obj._seconds * 1000).toISOString();
    }
    if (typeof obj.seconds === "number") {
      return new Date(obj.seconds * 1000).toISOString();
    }
  }
  return undefined;
}

function normalizePartyMessage(raw: any, index = 0): PartyMessage {
  const kind: PartyMessageKind =
    raw?.kind === "ai" || String(raw?.senderRole ?? "").toLowerCase() === "ai" ? "ai" : "user";
  const roleRaw = String(raw?.senderRole ?? (kind === "ai" ? "ai" : "viewer")).toLowerCase();
  const senderRole: PartyMessageRole =
    roleRaw === "owner" || roleRaw === "editor" || roleRaw === "viewer" || roleRaw === "ai"
      ? roleRaw
      : kind === "ai"
        ? "ai"
        : "viewer";
  return {
    messageId: String(
      raw?.messageId ?? raw?.id ?? `${raw?.senderUid ?? raw?.senderName ?? "msg"}-${raw?.createdAt ?? index}`
    ),
    partyId: raw?.partyId ? String(raw.partyId) : undefined,
    senderUid: raw?.senderUid ? String(raw.senderUid) : undefined,
    senderName:
      String(raw?.senderName ?? raw?.senderDisplayName ?? raw?.name ?? "").trim() ||
      (kind === "ai" ? "Stud AI" : "Member"),
    senderRole,
    kind,
    text: String(raw?.text ?? raw?.message ?? raw?.content ?? ""),
    createdAt: toIsoString(raw?.createdAt ?? raw?.createdAtMs ?? raw?.timestamp),
  };
}

function toPartyError(error: unknown, fallback: string): StudioApiError {
  if (error instanceof StudioApiError) {
    if (
      error.code === "PARTY_COMPLETED" ||
      (error.status === 409 && /completed/i.test(error.message || ""))
    ) {
      return new StudioApiError(
        "This event is completed — the room and chat are read-only.",
        409,
        error.code || "PARTY_COMPLETED"
      );
    }
    if (error.code === "PARTY_FULL") {
      return new StudioApiError(
        error.message || "This Party room is full for its current plan.",
        409,
        error.code
      );
    }
    if (error.status === 403 || error.code === "PARTY_FORBIDDEN") {
      return new StudioApiError(
        error.message || "Only members of this Party room can open its chat.",
        403,
        error.code || "PARTY_FORBIDDEN"
      );
    }
    return error;
  }
  return new StudioApiError(
    error instanceof Error && error.message ? error.message : fallback,
    0
  );
}

export async function listPartyMessages(token: string, id: string): Promise<PartyMessage[]> {
  try {
    const data = await studioFetch<any>(`party/${encodeURIComponent(id)}/messages`, { token });
    const raw = Array.isArray(data?.messages)
      ? data.messages
      : Array.isArray(data?.items)
        ? data.items
        : Array.isArray(data)
          ? data
          : [];
    return raw.map((item: any, index: number) => normalizePartyMessage(item, index));
  } catch (error) {
    throw toPartyError(error, "Could not load the party chat.");
  }
}

export async function sendPartyMessage(
  token: string,
  id: string,
  text: string
): Promise<PartyMessage> {
  try {
    const data = await studioFetch<any>(`party/${encodeURIComponent(id)}/messages`, {
      method: "POST",
      body: { text },
      token,
    });
    const raw =
      data?.message ??
      (Array.isArray(data?.messages) ? data.messages[data.messages.length - 1] : null) ??
      data;
    return normalizePartyMessage(raw);
  } catch (error) {
    throw toPartyError(error, "Could not send your message.");
  }
}

export async function askPartyAi(
  token: string,
  id: string,
  prompt: string
): Promise<PartyAiResult> {
  try {
    const data = await studioFetch<any>(`party/${encodeURIComponent(id)}/ai`, {
      method: "POST",
      body: { prompt },
      token,
    });
    const parsed = Array.isArray(data?.messages)
      ? data.messages.map((item: any, index: number) => normalizePartyMessage(item, index))
      : [];
    const userMessage =
      (data?.userMessage ? normalizePartyMessage(data.userMessage) : null) ??
      parsed.find((m: PartyMessage) => m.kind === "user") ??
      null;
    const messageCandidate =
      data?.aiMessage && typeof data.aiMessage === "object"
        ? data.aiMessage
        : data?.message && typeof data.message === "object"
          ? data.message
          : null;
    const aiMessage =
      (messageCandidate ? normalizePartyMessage(messageCandidate) : null) ??
      parsed.find((m: PartyMessage) => m.kind === "ai") ??
      null;
    const reply =
      (typeof data?.reply === "string" && data.reply) ||
      (typeof data?.message === "string" ? data.message : "") ||
      aiMessage?.text ||
      "";
    return {
      reply,
      userMessage,
      aiMessage,
      mode: data?.mode ? String(data.mode) : undefined,
    };
  } catch (error) {
    throw toPartyError(error, "Stud AI could not answer right now.");
  }
}

/* ------------------------------------------------------------------ */
/* Work orders                                                         */
/* ------------------------------------------------------------------ */

export interface WorkOrderQuote {
  id: string;
  vendorId?: string;
  vendorName?: string;
  amount?: number;
  status: string;
  notes?: string;
  validUntil?: string;
  raw: Record<string, any>;
}

export interface WorkOrderScopeItem {
  id: string;
  name: string;
  description?: string;
  quantity?: number;
  unit?: string;
  rateType?: string;
  rate?: number;
  amount?: number;
  vendorName?: string;
  status?: string;
  quotes: WorkOrderQuote[];
  raw: Record<string, any>;
}

export interface WorkOrderChange {
  id: string;
  title: string;
  description?: string;
  status: string;
  requestedBy?: string;
  priceDelta?: number;
  createdAt?: string;
  raw: Record<string, any>;
}

export interface WorkOrder {
  id: string;
  title: string;
  status: string;
  quotedTotal?: number;
  acceptedQuoteTotal?: number;
  paymentSchedule: any[];
  scopeItems: WorkOrderScopeItem[];
  changes: WorkOrderChange[];
  createdAt?: string;
  updatedAt?: string;
  raw: Record<string, any>;
}

function num(value: unknown): number | undefined {
  const n = typeof value === "string" ? Number(value) : (value as number);
  return typeof n === "number" && Number.isFinite(n) ? n : undefined;
}

function normalizeQuote(raw: any): WorkOrderQuote {
  return {
    id: String(raw?.id ?? raw?.quoteId ?? raw?.vendorId ?? ""),
    vendorId: raw?.vendorId ? String(raw.vendorId) : undefined,
    vendorName: raw?.vendorName || raw?.vendor || raw?.name || undefined,
    amount: num(raw?.amount ?? raw?.total ?? raw?.quotedTotal ?? raw?.price),
    status: String(raw?.status ?? "pending").toLowerCase(),
    notes: raw?.notes || raw?.message || undefined,
    validUntil: raw?.validUntil || undefined,
    raw: raw || {},
  };
}

function normalizeScopeItem(raw: any, index: number): WorkOrderScopeItem {
  const quotesRaw = Array.isArray(raw?.quotes) ? raw.quotes : Array.isArray(raw?.quotations) ? raw.quotations : [];
  const quotes = quotesRaw.map(normalizeQuote);
  if (quotes.length === 0 && (raw?.quotedAmount !== undefined || raw?.vendorName || raw?.vendorId)) {
    quotes.push(
      normalizeQuote({
        id: raw?.quoteId ?? raw?.id ?? `quote-${index}`,
        vendorId: raw?.vendorId,
        vendorName: raw?.vendorName,
        amount: raw?.quotedAmount ?? raw?.amount,
        status: raw?.quoteStatus ?? raw?.status,
      })
    );
  }
  return {
    id: String(raw?.id ?? raw?.itemId ?? raw?.scopeItemId ?? `scope-${index}`),
    name: String(
      raw?.name ?? raw?.itemName ?? raw?.label ?? raw?.title ?? raw?.itemType ?? "Scope item"
    ),
    description: raw?.description || raw?.specification || undefined,
    quantity: num(raw?.quantity ?? raw?.qty),
    unit: raw?.unit || undefined,
    rateType: raw?.rateType || undefined,
    rate: num(raw?.rate),
    amount: num(raw?.amount),
    vendorName: raw?.vendorName || raw?.vendor || undefined,
    status: raw?.status || raw?.rateType || undefined,
    quotes,
    raw: raw || {},
  };
}

function normalizeChange(raw: any, index: number): WorkOrderChange {
  const vendorRevision = raw?.vendorRevision && typeof raw.vendorRevision === "object" ? raw.vendorRevision : null;
  return {
    id: String(raw?.id ?? raw?.changeId ?? `change-${index}`),
    title: String(raw?.title ?? raw?.summary ?? raw?.description ?? "Change request"),
    description: raw?.description || raw?.details || vendorRevision?.notes || undefined,
    status: String(raw?.status ?? "pending").toLowerCase(),
    requestedBy: raw?.requestedBy || raw?.vendorName || undefined,
    priceDelta: num(
      raw?.priceDelta ??
        raw?.delta ??
        raw?.revisedTotal ??
        vendorRevision?.revisedTotal ??
        raw?.amount
    ),
    createdAt: raw?.createdAt || raw?.submittedAt || undefined,
    raw: raw || {},
  };
}

export function normalizeWorkOrder(raw: any): WorkOrder {
  const source = raw?.workOrder ?? raw ?? {};
  const scopeRaw = Array.isArray(source.scopeItems)
    ? source.scopeItems
    : Array.isArray(source.scope)
      ? source.scope
      : Array.isArray(source.items)
        ? source.items
        : [];
  const changesRaw = Array.isArray(source.changes)
    ? source.changes
    : Array.isArray(source.changeRequests)
      ? source.changeRequests
      : [];
  return {
    id: String(source.id ?? source.workOrderId ?? source.orderId ?? ""),
    title: String(source.title ?? source.eventTitle ?? source.name ?? "Work order"),
    status: String(source.status ?? "draft").toLowerCase(),
    quotedTotal: num(source.quotedTotal ?? source.total),
    acceptedQuoteTotal: num(source.acceptedQuoteTotal ?? source.acceptedTotal),
    paymentSchedule: Array.isArray(source.paymentSchedule)
      ? source.paymentSchedule
      : Array.isArray(source.paymentSchedule?.milestones)
        ? source.paymentSchedule.milestones
        : Array.isArray(source.instalments)
          ? source.instalments
          : [],
    scopeItems: scopeRaw.map(normalizeScopeItem),
    changes: changesRaw.map(normalizeChange),
    createdAt: source.createdAt || undefined,
    updatedAt: source.updatedAt || undefined,
    raw: source,
  };
}

export async function listMyWorkOrders(token: string, ownerId?: string): Promise<WorkOrder[]> {
  let data: any;
  try {
    data = await studioFetch<any>(`work-orders/mine${qs({ ownerId })}`, { token });
  } catch (error) {
    if (error instanceof StudioApiError && (error.status === 404 || error.status === 405)) {
      data = await studioFetch<any>(`work-orders${qs({ mine: 1, ownerId })}`, { token });
    } else {
      throw error;
    }
  }
  const raw = Array.isArray(data?.items)
    ? data.items
    : Array.isArray(data?.workOrders)
      ? data.workOrders
      : Array.isArray(data)
        ? data
        : [];
  const orders: WorkOrder[] = raw.map((item: any) => normalizeWorkOrder(item));
  await Promise.all(
    orders.map(async (order: WorkOrder) => {
      if (!order.id || order.changes.length > 0) return;
      try {
        const changesData = await studioFetch<any>(
          `work-orders/${encodeURIComponent(order.id)}/changes`,
          { token }
        );
        const changesRaw = Array.isArray(changesData?.changes) ? changesData.changes : [];
        order.changes = changesRaw.map(normalizeChange);
      } catch {
        // Work order still renders even if change history could not be loaded.
      }
    })
  );
  return orders;
}

function maybeWorkOrder(data: any, fallbackId: string): WorkOrder | null {
  const candidate =
    data?.workOrder ??
    data?.item ??
    data?.order ??
    (Array.isArray(data?.workOrders) ? data.workOrders[0] : null);
  if (candidate && (candidate.scopeItems || candidate.changes || candidate.status || candidate.id)) {
    const order = normalizeWorkOrder(candidate);
    if (!order.id) order.id = fallbackId;
    return order;
  }
  return null;
}

export async function approveWorkOrderChange(
  token: string,
  workOrderId: string,
  changeId: string
): Promise<WorkOrder | null> {
  const data = await studioFetch<any>(
    `work-orders/${encodeURIComponent(workOrderId)}/changes/${encodeURIComponent(changeId)}/approve`,
    { method: "POST", body: {}, token }
  );
  return maybeWorkOrder(data, workOrderId);
}

export async function rejectWorkOrderChange(
  token: string,
  workOrderId: string,
  changeId: string,
  reason?: string
): Promise<WorkOrder | null> {
  const data = await studioFetch<any>(
    `work-orders/${encodeURIComponent(workOrderId)}/changes/${encodeURIComponent(changeId)}/reject`,
    { method: "POST", body: reason ? { reason } : {}, token }
  );
  return maybeWorkOrder(data, workOrderId);
}

export async function createWorkOrderFromPlan(
  token: string,
  input: {
    designId: string;
    eventId?: string;
    eventValue?: number;
    paymentModel?: string;
    candidates?: Array<{
      type: "vendor" | "venue";
      entityId?: string;
      name: string;
      contact?: { name?: string; phone?: string; whatsapp?: string; email?: string; city?: string };
    }>;
  }
): Promise<WorkOrder | null> {
  const data = await studioFetch<any>("work-orders/from-plan", {
    method: "POST",
    body: input,
    token,
  });
  return maybeWorkOrder(data, "");
}

/* ------------------------------------------------------------------ */
/* Plan advisor (AI plan review)                                       */
/* ------------------------------------------------------------------ */

export type AdvisorSeverity = "error" | "warning" | "info";
export type AdvisorSuggestionType =
  | "room"
  | "layout"
  | "budget"
  | "venue"
  | "components"
  | "upgrade";
export type AdvisorPriority = "high" | "medium" | "low";

export interface AdvisorCheck {
  id: string;
  severity: AdvisorSeverity;
  title: string;
  message: string;
}

export interface AdvisorAction {
  kind: string;
  params?: Record<string, unknown>;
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
  areaM2?: number;
  requiredAreaM2?: number;
  recommendedWidthM?: number;
  recommendedLengthM?: number;
  capacityStatus?: string;
}

export interface AdvisorBudget {
  eventValue?: number;
  estimatedMin?: number;
  estimatedMax?: number;
  status?: string;
  currency?: string;
  planningFee?: number;
  tier?: string;
  threeDMode?: string;
  notes?: string;
}

export interface AdvisorComposition {
  countsByType: Record<string, number>;
  missingEssentials: string[];
  ratios?: Record<string, number>;
}

export interface AdvisorAlternative {
  title: string;
  summary: string;
  room?: AdvisorRoom;
  layoutMode?: string;
  estimatedBudget?: number | { min?: number; max?: number };
  rationale?: string;
}

export interface PlanAdvisor {
  designId: string;
  score: number;
  grade: string;
  feasible: boolean;
  summary: string;
  checks: AdvisorCheck[];
  suggestions: AdvisorSuggestion[];
  room?: AdvisorRoom;
  budget?: AdvisorBudget;
  composition?: AdvisorComposition;
  alternatives?: AdvisorAlternative[];
}

function textValue(value: unknown): string | undefined {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? trimmed : undefined;
  }
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return undefined;
}

function normalizeAdvisorSeverity(raw: unknown): AdvisorSeverity {
  const value = String(raw ?? "").toLowerCase();
  if (value === "error" || value === "critical" || value === "high") return "error";
  if (value === "warning" || value === "warn" || value === "medium") return "warning";
  return "info";
}

function normalizeAdvisorSuggestionType(raw: unknown): AdvisorSuggestionType {
  const value = String(raw ?? "").toLowerCase();
  if (
    value === "room" ||
    value === "layout" ||
    value === "budget" ||
    value === "venue" ||
    value === "components" ||
    value === "upgrade"
  ) {
    return value;
  }
  if (value === "component" || value === "pieces" || value === "items") return "components";
  if (value === "3d" || value === "three_d" || value === "three_d_view") return "upgrade";
  return "layout";
}

function normalizeAdvisorPriority(raw: unknown): AdvisorPriority {
  const value = String(raw ?? "").toLowerCase();
  if (value === "high" || value === "critical" || value === "urgent") return "high";
  if (value === "low" || value === "minor") return "low";
  return "medium";
}

function normalizeAdvisorAction(raw: any): AdvisorAction | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const kind = textValue(raw.kind ?? raw.type ?? raw.name);
  if (!kind) return undefined;
  const params =
    raw.params && typeof raw.params === "object" && !Array.isArray(raw.params)
      ? (raw.params as Record<string, unknown>)
      : undefined;
  return params ? { kind, params } : { kind };
}

function normalizeAdvisorRoom(raw: any): AdvisorRoom | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const room: AdvisorRoom = {
    areaM2: num(raw.areaM2 ?? raw.currentAreaM2 ?? raw.area),
    requiredAreaM2: num(raw.requiredAreaM2 ?? raw.neededAreaM2 ?? raw.requiredArea),
    recommendedWidthM: num(
      raw.recommendedWidthM ?? raw.recommendedWidth ?? raw.widthM ?? raw.width
    ),
    recommendedLengthM: num(
      raw.recommendedLengthM ?? raw.recommendedLength ?? raw.lengthM ?? raw.length
    ),
    capacityStatus: textValue(raw.capacityStatus ?? raw.status),
  };
  if (
    room.areaM2 === undefined &&
    room.requiredAreaM2 === undefined &&
    room.recommendedWidthM === undefined &&
    room.recommendedLengthM === undefined &&
    !room.capacityStatus
  ) {
    return undefined;
  }
  return room;
}

function normalizeAdvisorBudget(raw: any): AdvisorBudget | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  let notes = textValue(raw.notes ?? raw.note);
  if (!notes && Array.isArray(raw.notes)) {
    notes = raw.notes.map((item: unknown) => textValue(item)).filter(Boolean).join(" · ") || undefined;
  }
  const budget: AdvisorBudget = {
    eventValue: num(raw.eventValue ?? raw.value),
    estimatedMin: num(raw.estimatedMin ?? raw.min ?? raw.estimatedMinValue),
    estimatedMax: num(raw.estimatedMax ?? raw.max ?? raw.estimatedMaxValue),
    status: textValue(raw.status),
    currency: textValue(raw.currency) || "INR",
    planningFee: num(raw.planningFee),
    tier: textValue(raw.tier),
    threeDMode: textValue(raw.threeDMode),
    notes,
  };
  if (
    budget.eventValue === undefined &&
    budget.estimatedMin === undefined &&
    budget.estimatedMax === undefined &&
    !budget.status &&
    budget.planningFee === undefined &&
    !budget.tier &&
    !budget.threeDMode &&
    !budget.notes
  ) {
    return undefined;
  }
  return budget;
}

function normalizeAdvisorComposition(raw: any): AdvisorComposition | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const countsByType: Record<string, number> = {};
  if (raw.countsByType && typeof raw.countsByType === "object") {
    for (const [key, value] of Object.entries(raw.countsByType)) {
      const count = num(value);
      if (count !== undefined) countsByType[key] = count;
    }
  }
  const missingEssentials = Array.isArray(raw.missingEssentials)
    ? raw.missingEssentials
        .map((item: unknown) => {
          if (typeof item === "string") return item.trim();
          if (item && typeof item === "object") {
            const record = item as Record<string, unknown>;
            return textValue(record.label ?? record.name ?? record.type ?? record.id) || "";
          }
          return "";
        })
        .filter(Boolean)
    : [];
  let ratios: Record<string, number> | undefined;
  if (raw.ratios && typeof raw.ratios === "object") {
    const next: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.ratios)) {
      const ratio = num(value);
      if (ratio !== undefined) next[key] = ratio;
    }
    if (Object.keys(next).length > 0) ratios = next;
  }
  if (
    Object.keys(countsByType).length === 0 &&
    missingEssentials.length === 0 &&
    !ratios
  ) {
    return undefined;
  }
  return { countsByType, missingEssentials, ratios };
}

function normalizeAdvisorAlternative(raw: any, index: number): AdvisorAlternative | null {
  if (!raw || typeof raw !== "object") return null;
  const title = textValue(raw.title ?? raw.name ?? raw.label) || `Alternative ${index + 1}`;
  const summary = textValue(raw.summary ?? raw.description ?? raw.message) || "";
  let estimatedBudget: AdvisorAlternative["estimatedBudget"];
  if (raw.estimatedBudget !== undefined && raw.estimatedBudget !== null) {
    if (typeof raw.estimatedBudget === "object") {
      const min = num(raw.estimatedBudget.min ?? raw.estimatedBudget.estimatedMin);
      const max = num(raw.estimatedBudget.max ?? raw.estimatedBudget.estimatedMax);
      if (min !== undefined || max !== undefined) estimatedBudget = { min, max };
    } else {
      const value = num(raw.estimatedBudget);
      if (value !== undefined) estimatedBudget = value;
    }
  }
  return {
    title,
    summary,
    room: normalizeAdvisorRoom(raw.room),
    layoutMode: textValue(raw.layoutMode ?? raw.layout),
    estimatedBudget,
    rationale: textValue(raw.rationale ?? raw.reason),
  };
}

export function normalizePlanAdvisor(raw: any, fallbackDesignId = ""): PlanAdvisor {
  const source = raw?.advisor && typeof raw.advisor === "object" ? raw.advisor : raw ?? {};
  const checksRaw = Array.isArray(source.checks)
    ? source.checks
    : Array.isArray(source.issues)
      ? source.issues
      : [];
  const checks: AdvisorCheck[] = checksRaw
    .filter((item: any) => item && typeof item === "object")
    .map((item: any, index: number) => {
      const severity = normalizeAdvisorSeverity(item.severity ?? item.level);
      const title =
        textValue(item.title ?? item.label ?? item.code) ||
        (severity === "error" ? "Problem found" : severity === "warning" ? "Check warning" : "Note");
      return {
        id: textValue(item.id ?? item.code) || `check-${index + 1}`,
        severity,
        title,
        message: textValue(item.message ?? item.detail ?? item.description) || title,
      };
    });
  const suggestionsRaw = Array.isArray(source.suggestions)
    ? source.suggestions
    : Array.isArray(source.recommendations)
      ? source.recommendations
      : [];
  const suggestions: AdvisorSuggestion[] = suggestionsRaw
    .filter((item: any) => item && typeof item === "object")
    .map((item: any, index: number) => {
      const type = normalizeAdvisorSuggestionType(item.type ?? item.category);
      const title = textValue(item.title ?? item.label) || "Suggestion";
      return {
        id: textValue(item.id) || `suggestion-${index + 1}`,
        type,
        title,
        message: textValue(item.message ?? item.detail ?? item.description) || title,
        priority: normalizeAdvisorPriority(item.priority ?? item.severity),
        action: normalizeAdvisorAction(item.action),
      };
    });
  const alternativesRaw = Array.isArray(source.alternatives) ? source.alternatives : [];
  const alternatives = alternativesRaw
    .map((item: any, index: number) => normalizeAdvisorAlternative(item, index))
    .filter((item: AdvisorAlternative | null): item is AdvisorAlternative => item !== null);
  const scoreRaw = num(source.score);
  const score = Math.max(0, Math.min(100, Math.round(scoreRaw ?? 0)));
  const grade =
    textValue(source.grade) ||
    (score >= 90 ? "A" : score >= 75 ? "B" : score >= 60 ? "C" : score >= 40 ? "D" : "E");
  const feasible =
    typeof source.feasible === "boolean"
      ? source.feasible
      : source.feasible === "true"
        ? true
        : source.feasible === "false"
          ? false
          : !checks.some((check) => check.severity === "error");
  return {
    designId: textValue(source.designId) || fallbackDesignId,
    score,
    grade,
    feasible,
    summary: textValue(source.summary) || "",
    checks,
    suggestions,
    room: normalizeAdvisorRoom(source.room),
    budget: normalizeAdvisorBudget(source.budget),
    composition: normalizeAdvisorComposition(source.composition),
    alternatives: alternatives.length > 0 ? alternatives : undefined,
  };
}

export async function fetchPlanAdvisor(
  token: string,
  designId: string,
  eventValue?: number | null
): Promise<PlanAdvisor> {
  if (!designId) throw new StudioApiError("Open a saved plan first.", 400);
  const body: Record<string, unknown> = {};
  if (typeof eventValue === "number" && Number.isFinite(eventValue) && eventValue > 0) {
    body.eventValue = Math.round(eventValue);
  }
  const data = await studioFetch<any>(
    `design/${encodeURIComponent(designId)}/advisor`,
    { method: "POST", body, token }
  );
  if (data && data.success === false) {
    throw new StudioApiError(
      textValue(data.error ?? data.message) || "Plan review is not available right now.",
      501,
      textValue(data.code)
    );
  }
  const raw = data?.advisor ?? data?.review ?? data;
  if (!raw || typeof raw !== "object") {
    throw new StudioApiError("Plan review is not available on the server yet.", 501);
  }
  return normalizePlanAdvisor(raw, designId);
}

export function isPlanAdvisorUnavailable(error: unknown): boolean {
  if (!(error instanceof StudioApiError)) return false;
  return (
    error.status === 0 ||
    error.status === 404 ||
    error.status === 405 ||
    error.status === 501 ||
    error.status === 502 ||
    error.status === 503
  );
}

/* ------------------------------------------------------------------ */
/* Formatting helpers                                                  */
/* ------------------------------------------------------------------ */

export function formatInr(value: number | undefined | null): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return "—";
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

export function formatShortInr(value: number | undefined | null): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return "—";
  if (value >= 10000000) return `₹${(value / 10000000).toFixed(value % 10000000 === 0 ? 0 : 1)}Cr`;
  if (value >= 100000) return `₹${(value / 100000).toFixed(value % 100000 === 0 ? 0 : 1)}L`;
  if (value >= 1000) return `₹${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}k`;
  return `₹${Math.round(value)}`;
}
