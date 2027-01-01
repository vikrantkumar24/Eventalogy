import { StudioApiError } from "@/components/wedding3d/api";
import { qs, studioFetch } from "./studioApi";

/* ------------------------------------------------------------------ */
/* Shared helpers                                                      */
/* ------------------------------------------------------------------ */

function friendlyStatus(status: number, fallback?: string): string {
  if (status === 401) return "Your session expired. Sign in again.";
  if (status === 403) return fallback || "You do not have permission to do that.";
  if (status === 404) return fallback || "This item was not found.";
  if (status === 409) return fallback || "This change conflicts with the current state. Refresh and try again.";
  if (status === 429) return "Too many requests in a short time. Wait a few seconds and try again.";
  return fallback || "The request could not be completed.";
}

export function errMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function filenameFromContentDisposition(header: string | null): string {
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
  if (plain && plain[1]) return plain[1].trim();
  return "";
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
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

async function fetchProxyBlob(
  token: string,
  path: string,
  fallbackFilename: string
): Promise<{ blob: Blob; filename: string }> {
  let response: Response;
  try {
    response = await fetch(`/api/studio/${path}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "*/*",
      },
      cache: "no-store",
    });
  } catch {
    throw new StudioApiError(
      "Could not reach Eventalogy. Check your connection and try again.",
      0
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
    const message =
      (data && typeof data.error === "string" && data.error) ||
      friendlyStatus(response.status, data?.message);
    throw new StudioApiError(String(message), response.status, data?.code);
  }
  const blob = await response.blob();
  const filename =
    filenameFromContentDisposition(response.headers.get("content-disposition")) ||
    fallbackFilename;
  return { blob, filename };
}

/* ------------------------------------------------------------------ */
/* Tier capabilities (public GET)                                      */
/* ------------------------------------------------------------------ */

export type ThreeDMode = "none" | "optional" | "included";

export interface TierCapabilities {
  tier: string;
  tierName: string;
  tierLabel: string;
  eventValue: number | null;
  planningFee: number;
  currency: string;
  threeDMode: ThreeDMode;
  canUse2D: boolean;
  canUse3D: false | "optional" | true;
  thresholds: { tier2MinInr: number; tier3MinInr: number };
  planningFeeBilledSeparately: boolean;
  source: string;
  notes: string[];
}

export async function fetchTierCapabilities(
  eventValue: number | string
): Promise<TierCapabilities> {
  const data = await studioFetch<any>(
    `design/tier-capabilities${qs({ eventValue: String(eventValue).trim() })}`,
    { allowAnonymous: true }
  );
  if (data && data.success === false) {
    throw new StudioApiError(
      String(data.error || "Could not resolve tier capabilities."),
      400,
      data.code
    );
  }
  return {
    tier: String(data?.tier ?? ""),
    tierName: String(data?.tierName ?? ""),
    tierLabel: String(data?.tierLabel ?? ""),
    eventValue: typeof data?.eventValue === "number" ? data.eventValue : null,
    planningFee: Number(data?.planningFee) || 0,
    currency: String(data?.currency ?? "INR"),
    threeDMode: (data?.threeDMode === "optional" || data?.threeDMode === "included"
      ? data.threeDMode
      : "none") as ThreeDMode,
    canUse2D: data?.canUse2D !== false,
    canUse3D:
      data?.canUse3D === true || data?.canUse3D === "optional" ? data.canUse3D : false,
    thresholds: {
      tier2MinInr: Number(data?.thresholds?.tier2MinInr) || 200000,
      tier3MinInr: Number(data?.thresholds?.tier3MinInr) || 500000,
    },
    planningFeeBilledSeparately: data?.planningFeeBilledSeparately !== false,
    source: String(data?.source ?? "default"),
    notes: Array.isArray(data?.notes) ? data.notes.map(String) : [],
  };
}

/* ------------------------------------------------------------------ */
/* Weather intelligence (public GET)                                   */
/* ------------------------------------------------------------------ */

export interface WeatherForecast {
  city: string;
  resolvedCity: string | null;
  coordinates: {
    latitude: number;
    longitude: number;
    name?: string;
    admin1?: string;
    country?: string;
    source: string;
  } | null;
  date: string;
  eventType: string;
  openSky: boolean;
  source: "open-meteo" | "seasonal_fallback" | string;
  live: boolean;
  fallbackReason?: string;
  fromCache: boolean;
  forecastRange: { startDate: string; endDate: string };
  daily: {
    date: string;
    tempMinC: number;
    tempMaxC: number;
    precipitationProbability: number;
    windSpeedKph: number;
    weatherCode: number;
    weatherDescription: string;
  };
  risk: {
    level: "low" | "medium" | "high" | string;
    exposure: "outdoor" | "indoor" | string;
    summary: string;
    factors: Array<{ type: string; level: string; value: number; message: string }>;
  };
  advice: {
    tent?: string;
    rainBackup?: string;
    wind?: string;
    heat?: string;
    cold?: string;
    general?: string[];
  };
  planningAdvice: string[];
  disclaimer: string;
}

export async function fetchWeatherForecast(input: {
  city: string;
  date?: string;
  eventType?: string;
  openSky?: boolean;
}): Promise<WeatherForecast> {
  const data = await studioFetch<any>(
    `weather/forecast${qs({
      city: input.city.trim(),
      date: input.date || undefined,
      eventType: input.eventType || undefined,
      openSky: input.openSky === undefined ? undefined : input.openSky ? "true" : "false",
    })}`,
    { allowAnonymous: true }
  );
  if (!data?.forecast) {
    throw new StudioApiError(
      String(data?.error || "Weather forecast was not returned by the server."),
      502,
      data?.code
    );
  }
  return data.forecast as WeatherForecast;
}

/* ------------------------------------------------------------------ */
/* Saved events + legal & licensing                                    */
/* ------------------------------------------------------------------ */

export interface EventOption {
  eventId: string;
  title: string;
  status?: string;
  guestCount?: number;
  eventType?: string;
  eventDate?: string;
  venueId?: string;
  workflowId?: string;
}

export async function listMyEvents(token: string): Promise<EventOption[]> {
  const data = await studioFetch<any>("design/events", { token });
  const raw = Array.isArray(data?.events) ? data.events : [];
  return raw
    .filter((item: any) => item && typeof item === "object" && (item.eventId || item.id))
    .map((item: any) => ({
      eventId: String(item.eventId ?? item.id),
      title: String(item.title ?? item.eventTitle ?? "Event"),
      status: item.status ? String(item.status) : undefined,
      guestCount:
        typeof item.guestCount === "number" && Number.isFinite(item.guestCount)
          ? item.guestCount
          : undefined,
      eventType: item.eventType ? String(item.eventType) : undefined,
      eventDate: item.eventDate ? String(item.eventDate) : undefined,
      venueId: item.venueId ? String(item.venueId) : undefined,
      workflowId: item.workflowId ? String(item.workflowId) : undefined,
    }));
}

export type LegalItemStatus = "pending" | "submitted" | "approved" | "rejected" | "expired";

export interface LegalItem {
  itemId: string;
  eventId?: string;
  designId?: string;
  ownerId?: string;
  requirementKey?: string;
  title: string;
  category?: string;
  requirement: "required" | "advisory" | string;
  reason?: string;
  authority?: string;
  authorityNotes?: string;
  leadTimeDays?: number;
  dueDate?: string | null;
  expiresAt?: string | null;
  status: LegalItemStatus | string;
  referenceNumber?: string | null;
  documentUrl?: string | null;
  notes?: string;
  rejectionReason?: string | null;
  statusHistory?: Array<{ status: string; at: string; by?: string; note?: string }>;
  jurisdiction?: { city?: string; state?: string; country?: string };
  source?: string;
  order?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface LegalSummary {
  total: number;
  required: number;
  advisory: number;
  requiredApproved: number;
  allRequiredApproved: boolean;
  byStatus: Record<string, number>;
  overdue: number;
  nextDueDate: string | null;
}

export const LEGAL_STATUS_TRANSITIONS: Record<string, string[]> = {
  pending: ["submitted", "approved", "rejected", "expired"],
  submitted: ["approved", "rejected", "expired"],
  approved: ["expired"],
  rejected: ["submitted", "pending"],
  expired: ["submitted", "pending"],
};

export async function listLegalItems(
  token: string,
  filters: { eventId?: string; designId?: string; status?: string }
): Promise<{ items: LegalItem[]; summary: LegalSummary; disclaimer: string }> {
  const data = await studioFetch<any>(
    `legal-items${qs({
      eventId: filters.eventId,
      designId: filters.designId,
      status: filters.status,
    })}`,
    { token }
  );
  const items: LegalItem[] = Array.isArray(data?.items) ? data.items : [];
  const s = data?.summary || {};
  const summary: LegalSummary = {
    total: Number(s.total) || items.length,
    required: Number(s.required) || 0,
    advisory: Number(s.advisory) || 0,
    requiredApproved: Number(s.requiredApproved) || 0,
    allRequiredApproved: s.allRequiredApproved === true,
    byStatus: s.byStatus && typeof s.byStatus === "object" ? s.byStatus : {},
    overdue: Number(s.overdue) || 0,
    nextDueDate: s.nextDueDate || null,
  };
  return { items, summary, disclaimer: String(data?.disclaimer || "") };
}

export async function generateLegalChecklist(
  token: string,
  input: {
    eventId?: string;
    designId?: string;
    eventType: string;
    guestCount: number | string;
    eventDate?: string;
    city?: string;
    state?: string;
    venueKind?: string;
    hasCatering?: boolean;
    hasSecurity?: boolean;
    hasDrone?: boolean;
    hasFireworks?: boolean;
    hasLiquor?: boolean;
    hasMusic?: boolean;
    hasVehicles?: boolean;
    hasTemporaryStructure?: boolean;
    hasOpenFlame?: boolean;
    hasVip?: boolean;
  }
): Promise<{
  items: LegalItem[];
  summary: LegalSummary;
  disclaimer: string;
  generation?: { created: number; updated: number; total: number };
}> {
  const data = await studioFetch<any>("legal-items/generate", {
    method: "POST",
    body: input,
    token,
  });
  const items: LegalItem[] = Array.isArray(data?.items) ? data.items : [];
  return {
    items,
    summary: data?.summary || {
      total: items.length,
      required: 0,
      advisory: 0,
      requiredApproved: 0,
      allRequiredApproved: false,
      byStatus: {},
      overdue: 0,
      nextDueDate: null,
    },
    disclaimer: String(data?.disclaimer || ""),
    generation: data?.generation,
  };
}

export async function createLegalItem(
  token: string,
  input: {
    eventId?: string;
    designId?: string;
    title: string;
    requirement?: "required" | "advisory";
    authority?: string;
    notes?: string;
    dueDate?: string;
    leadTimeDays?: number;
    referenceNumber?: string;
  }
): Promise<{ item: LegalItem; disclaimer: string }> {
  const data = await studioFetch<any>("legal-items", {
    method: "POST",
    body: input,
    token,
  });
  return {
    item: data?.item as LegalItem,
    disclaimer: String(data?.disclaimer || ""),
  };
}

export async function updateLegalItemStatus(
  token: string,
  itemId: string,
  input: {
    status: string;
    note?: string;
    rejectionReason?: string;
    referenceNumber?: string;
    expiresAt?: string;
  }
): Promise<LegalItem> {
  const data = await studioFetch<any>(
    `legal-items/${encodeURIComponent(itemId)}/status`,
    { method: "PATCH", body: input, token }
  );
  return data?.item as LegalItem;
}

export async function updateLegalItem(
  token: string,
  itemId: string,
  patch: Record<string, unknown>
): Promise<LegalItem> {
  const data = await studioFetch<any>(`legal-items/${encodeURIComponent(itemId)}`, {
    method: "PATCH",
    body: patch,
    token,
  });
  return data?.item as LegalItem;
}

/* ------------------------------------------------------------------ */
/* Post-event closure                                                  */
/* ------------------------------------------------------------------ */

export interface ClosureChecklistItem {
  key: string;
  title: string;
  description?: string;
  required?: boolean;
  status: string;
  note?: string;
  waiveReason?: string;
  completedAt?: string | null;
  updatedAt?: string;
  updatedBy?: string;
}

export interface ClosureFinancials {
  source?: string;
  currency?: string;
  totalContracted?: number;
  totalPaid?: number;
  totalOutstanding?: number;
  creditsTotal?: number;
  creditRefundDue?: number;
  balanceStatus?: string;
  workOrderCount?: number;
  workOrders?: any[];
  payoutsInitiated?: boolean;
  [key: string]: any;
}

export interface ClosureRecord {
  closureId?: string;
  eventId: string;
  workOrderId?: string | null;
  designId?: string | null;
  ownerId?: string;
  status: string;
  checklist: ClosureChecklistItem[];
  financials: ClosureFinancials;
  damageRecords: Array<{
    description: string;
    amount: number;
    vendorId?: string;
    workOrderId?: string;
    notes?: string;
  }>;
  vendorRatings: Array<{ vendorId: string; vendorName?: string; rating: number; notes?: string }>;
  feedback: {
    rating?: number;
    nps?: number;
    comment?: string;
    wouldRecommend?: boolean;
    submittedBy?: string;
  } | null;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
  closedAt?: string | null;
  closedBy?: string | null;
}

export interface ClosureReport {
  reportId?: string;
  generatedAt?: string;
  status?: string;
  checklist?: {
    items: ClosureChecklistItem[];
    summary?: {
      total: number;
      required: number;
      completed: number;
      waived?: number;
      inProgress?: number;
      pending?: number;
      readyToClose?: boolean;
      incompleteRequiredKeys?: string[];
    };
  };
  financials?: ClosureFinancials;
  damage?: { count: number; totalAmount: number; records: any[] };
  vendorRatings?: { count: number; averageRating: number | null; ratings: any[] };
  feedback?: ClosureRecord["feedback"];
  notes?: string;
  nextActions?: string[];
  payoutNotice?: string;
}

export async function getEventClosure(
  token: string,
  eventId: string
): Promise<{ closure: ClosureRecord; report: ClosureReport }> {
  const data = await studioFetch<any>(
    `events/${encodeURIComponent(eventId)}/closure`,
    { token }
  );
  return { closure: data?.closure as ClosureRecord, report: data?.report as ClosureReport };
}

export async function createEventClosure(
  token: string,
  eventId: string,
  body: Record<string, unknown> = {}
): Promise<{ closure: ClosureRecord; report: ClosureReport; created?: boolean }> {
  const data = await studioFetch<any>(
    `events/${encodeURIComponent(eventId)}/closure`,
    { method: "POST", body, token }
  );
  return {
    closure: data?.closure as ClosureRecord,
    report: data?.report as ClosureReport,
    created: data?.created,
  };
}

export async function updateEventClosure(
  token: string,
  eventId: string,
  body: Record<string, unknown>
): Promise<{
  closure: ClosureRecord;
  report: ClosureReport;
  alreadyClosed?: boolean;
}> {
  const data = await studioFetch<any>(
    `events/${encodeURIComponent(eventId)}/closure`,
    { method: "PATCH", body, token }
  );
  return {
    closure: data?.closure as ClosureRecord,
    report: data?.report as ClosureReport,
    alreadyClosed: data?.alreadyClosed === true,
  };
}

/* ------------------------------------------------------------------ */
/* Marketing / analytics                                               */
/* ------------------------------------------------------------------ */

export interface MarketingContentPlan {
  eventType: string;
  displayEventType: string;
  city: string;
  services: string[];
  positioning: string;
  contentPillars: string[];
  postIdeas: Array<{
    id: string;
    format: string;
    title: string;
    idea: string;
    caption: string;
    hashtags: string[];
    cta: string;
  }>;
  captions: string[];
  seoKeywords: string[];
  ctas: string[];
  competitorAngles: string[];
  channels: string[];
  hashtags: string[];
  planVersion: string;
  disclaimer: string;
}

export async function fetchMarketingContentPlan(input: {
  eventType: string;
  city?: string;
  services?: string;
}): Promise<MarketingContentPlan> {
  const data = await studioFetch<any>(
    `marketing/content-plan${qs({
      eventType: input.eventType.trim(),
      city: input.city?.trim() || undefined,
      services: input.services?.trim() || undefined,
    })}`,
    { allowAnonymous: true }
  );
  if (!data?.plan) {
    throw new StudioApiError(
      String(data?.error || "Marketing content plan was not returned."),
      502,
      data?.code
    );
  }
  return data.plan as MarketingContentPlan;
}

export interface MarketingAnalyticsSummary {
  generatedAt?: string;
  counts: Record<string, number>;
  conversion: Record<string, number | null>;
  funnel: Array<{ stage: string; label?: string; count: number }>;
  funnelNotes: string[];
  dataPolicy: string;
  countErrors?: string[];
}

export async function fetchMarketingAnalyticsSummary(
  token: string
): Promise<MarketingAnalyticsSummary> {
  const data = await studioFetch<any>("marketing/analytics-summary", { token });
  const summary = data?.summary;
  if (!summary) {
    throw new StudioApiError(
      String(data?.error || "Analytics summary was not returned."),
      502,
      data?.code
    );
  }
  return {
    generatedAt: summary.generatedAt,
    counts: summary.counts && typeof summary.counts === "object" ? summary.counts : {},
    conversion: summary.conversion && typeof summary.conversion === "object" ? summary.conversion : {},
    funnel: Array.isArray(summary.funnel) ? summary.funnel : [],
    funnelNotes: Array.isArray(summary.funnelNotes) ? summary.funnelNotes.map(String) : [],
    dataPolicy: String(summary.dataPolicy || ""),
    countErrors: Array.isArray(summary.countErrors) ? summary.countErrors.map(String) : [],
  };
}

/* ------------------------------------------------------------------ */
/* Hospitality / guest & artist manager                                */
/* ------------------------------------------------------------------ */

export interface GuestGroup {
  groupId?: string;
  name?: string;
  group?: string;
  count?: number | null;
  room?: string;
  pickup?: string;
  notes?: string;
}

export interface ArtistEntry {
  artistId?: string;
  name: string;
  role?: string;
  rider?: string;
  riderStatus?: string;
  travel?: string;
  travelStatus?: string;
  stay?: string;
  stayStatus?: string;
  room?: string;
  checkInStatus?: string;
  notes?: string;
}

export interface HospitalityChecklistItem {
  key: string;
  title: string;
  description?: string;
  required?: boolean;
  status: string;
  note?: string;
  waiveReason?: string;
  completedAt?: string | null;
}

export interface HospitalityRecord {
  hospitalityId?: string;
  eventId: string;
  ownerId?: string;
  designId?: string | null;
  workOrderId?: string | null;
  guestGroups: GuestGroup[];
  artists: ArtistEntry[];
  checklist: HospitalityChecklistItem[];
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface HospitalitySummary {
  eventId?: string;
  guests?: {
    groupCount: number;
    totalGuests: number;
    groupsWithCount: number;
    groupsWithoutCount: number;
    groupsWithRoom: number;
    groupsWithPickup: number;
  };
  artists?: {
    total: number;
    withRoom: number;
    rider: Record<string, number>;
    travel: Record<string, number>;
    stay: Record<string, number>;
    checkIn: Record<string, number>;
    checkInPending: number;
    checkInCompleted: number;
  };
  checklist?: {
    total: number;
    completed: number;
    inProgress: number;
    pending: number;
    waived: number;
    ready: boolean;
    incompleteKeys: string[];
  };
  roomAllocation?: {
    roomCount: number;
    guestRooms: number;
    artistRooms: number;
    unassignedGroups: number;
    unassignedArtists: number;
    unassignedGuests: number;
    rooms: Array<{
      room: string;
      guestGroups: number;
      guestCount: number;
      artists: number;
      artistNames: string[];
      totalOccupants: number;
    }>;
  };
  discipline?: { sensitiveIdNumbersStored: boolean; note: string };
  disclaimer?: string;
}

export async function getEventHospitality(
  token: string,
  eventId: string
): Promise<{ hospitality: HospitalityRecord; summary: HospitalitySummary; disclaimer: string }> {
  const data = await studioFetch<any>(
    `events/${encodeURIComponent(eventId)}/hospitality`,
    { token }
  );
  return {
    hospitality: data?.hospitality as HospitalityRecord,
    summary: (data?.summary || {}) as HospitalitySummary,
    disclaimer: String(data?.disclaimer || ""),
  };
}

export async function createEventHospitality(
  token: string,
  eventId: string,
  body: Record<string, unknown> = {}
): Promise<{
  hospitality: HospitalityRecord;
  summary: HospitalitySummary;
  disclaimer: string;
  created?: boolean;
}> {
  const data = await studioFetch<any>(
    `events/${encodeURIComponent(eventId)}/hospitality`,
    { method: "POST", body, token }
  );
  return {
    hospitality: data?.hospitality as HospitalityRecord,
    summary: (data?.summary || {}) as HospitalitySummary,
    disclaimer: String(data?.disclaimer || ""),
    created: data?.created === true,
  };
}

export async function updateEventHospitality(
  token: string,
  eventId: string,
  body: Record<string, unknown>
): Promise<{
  hospitality: HospitalityRecord;
  summary: HospitalitySummary;
  disclaimer: string;
}> {
  const data = await studioFetch<any>(
    `events/${encodeURIComponent(eventId)}/hospitality`,
    { method: "PATCH", body, token }
  );
  return {
    hospitality: data?.hospitality as HospitalityRecord,
    summary: (data?.summary || {}) as HospitalitySummary,
    disclaimer: String(data?.disclaimer || ""),
  };
}

/* ------------------------------------------------------------------ */
/* Spatial engineering                                                 */
/* ------------------------------------------------------------------ */

export interface SpatialEngineering {
  designId: string;
  analysisVersion?: string;
  planningAid?: boolean;
  disclaimer: string;
  inputs: {
    designVersion?: number;
    designRevision?: number;
    eventType?: string;
    guestCount?: number;
    venueName?: string | null;
    room?: {
      lengthM?: number;
      widthM?: number;
      ceilingHeightM?: number | null;
      areaM2?: number;
      shape?: string;
      openSkyFromPlan?: boolean;
    };
    windSpeedKph?: number;
    windSpeedSource?: string;
    openSky?: boolean;
    openSkySource?: string;
  };
  structures: {
    stage?: StructureCategorySummary;
    truss?: StructureCategorySummary;
    tent?: StructureCategorySummary;
    totals?: {
      structureCount: number;
      totalFootprintAreaM2: number;
      totalLinearLengthM: number;
      maxHeightM: number;
      estimatedMassKg: number;
    };
  };
  massEstimate?: {
    totalStructureMassKg?: number;
    riggingPayloadEstimateKg?: number;
    combinedEstimatedMassKg?: number;
    assumptions?: string[];
  };
  wind: {
    applicable?: boolean;
    reason?: string;
    status: string;
    windSpeedKph?: number;
    windSpeedSource?: string;
    overallSafe?: boolean | null;
    designWindSpeedMs?: number | null;
    dynamicWindPressureNPerM2?: number | null;
    structuresAudited?: number;
    unsafeStructuresCount?: number;
    totalRequiredBallastKg?: number;
    totalBallastDeficitKg?: number;
    structures?: Array<{
      structureId?: string;
      structureName?: string;
      category?: string;
      actualSafetyFactor?: number;
      requiredSafetyFactor?: number;
      isSafe?: boolean;
      requiredBallastKg?: number;
      ballastDeficitKg?: number;
      riskLevel?: string;
    }>;
    upliftGuidance?: string[];
    ballastGuidance?: string[];
    recommendedActions?: string[];
    note?: string;
  };
  heightClearance: {
    openSky?: boolean;
    status: string;
    ceilingHeightM?: number | null;
    maxObjectHeightM?: number;
    maxObjectTopM?: number;
    headroomM?: number | null;
    exceedsCeiling?: boolean;
    tightCount?: number;
    exceedCount?: number;
    checks?: Array<{
      objectId?: string;
      label?: string;
      heightM?: number;
      elevationM?: number;
      topM?: number;
      ceilingHeightM?: number;
      marginM?: number;
      status?: string;
      heightSource?: string;
    }>;
    note?: string;
  };
  holds: {
    required: boolean;
    categories?: string[];
    flags: Array<{
      code: string;
      category?: string;
      severity?: string;
      message: string;
    }>;
    reviewPath?: Record<string, any>;
  };
  missingEngineeringData?: string[];
  assumptions?: string[];
  bom?: {
    totalLines?: number;
    placedCounts?: Record<string, number>;
    note?: string;
  };
  exports?: {
    dxf?: { format?: string; filename?: string; endpoint?: string; description?: string };
    blender?: {
      format?: string;
      filename?: string;
      blendFilename?: string;
      endpoint?: string;
      runCommand?: string;
      description?: string;
    };
    note?: string;
  };
  nextSteps?: string[];
}

export interface StructureCategorySummary {
  count?: number;
  totalFootprintAreaM2?: number;
  totalLinearLengthM?: number;
  maxHeightM?: number;
  estimatedMassKg?: number;
  items?: Array<{
    id?: string;
    label?: string;
    type?: string;
    widthM?: number;
    depthM?: number;
    heightM?: number;
    heightSource?: string;
    estimatedMassKg?: number;
    massSource?: string;
    exposedAreaM2?: number;
    currentBallastKg?: number;
    ballastSource?: string;
    appliedTopPayloadKg?: number;
  }>;
}

export async function fetchSpatialEngineering(
  token: string,
  designId: string,
  options: { windSpeedKph?: string | number; openSky?: boolean | "auto" } = {}
): Promise<SpatialEngineering> {
  const wind =
    options.windSpeedKph !== undefined && String(options.windSpeedKph).trim() !== ""
      ? String(options.windSpeedKph).trim()
      : undefined;
  const openSky =
    options.openSky === true ? "true" : options.openSky === false ? "false" : undefined;
  const data = await studioFetch<any>(
    `design/${encodeURIComponent(designId)}/spatial-engineering${qs({
      windSpeedKph: wind,
      openSky,
    })}`,
    { token }
  );
  if (!data?.spatialEngineering) {
    throw new StudioApiError(
      String(data?.error || "Spatial engineering result was not returned."),
      502,
      data?.code
    );
  }
  return data.spatialEngineering as SpatialEngineering;
}

export async function downloadDesignExport(
  token: string,
  designId: string,
  format: "dxf" | "blender"
): Promise<string> {
  const fallback =
    format === "dxf" ? `design-${designId}.dxf` : `design-${designId}-blender.py`;
  const { blob, filename } = await fetchProxyBlob(
    token,
    `design/${encodeURIComponent(designId)}/export?format=${encodeURIComponent(format)}&download=1`,
    fallback
  );
  triggerBlobDownload(blob, filename);
  return filename;
}

/* ------------------------------------------------------------------ */
/* Invoices & purchase orders                                          */
/* ------------------------------------------------------------------ */

export type InvoiceStatus = "draft" | "issued" | "paid" | "cancelled";
export type PurchaseOrderStatus = "draft" | "issued" | "fulfilled" | "cancelled";

export const INVOICE_TRANSITIONS: Record<InvoiceStatus, InvoiceStatus[]> = {
  draft: ["issued", "cancelled"],
  issued: ["paid", "cancelled"],
  paid: [],
  cancelled: [],
};

export const PURCHASE_ORDER_TRANSITIONS: Record<PurchaseOrderStatus, PurchaseOrderStatus[]> = {
  draft: ["issued", "cancelled"],
  issued: ["fulfilled", "cancelled"],
  fulfilled: [],
  cancelled: [],
};

export interface DocumentLineItem {
  itemName?: string;
  specification?: string;
  unit?: string;
  quantity?: number;
  rate?: number;
  amount?: number;
  source?: string;
}

export interface InvoiceRecord {
  invoiceId: string;
  invoiceNumber: string;
  documentType?: string;
  status: InvoiceStatus | string;
  workOrderId?: string;
  ownerId?: string;
  eventId?: string;
  designId?: string;
  partnerId?: string;
  workOrderType?: string;
  title?: string;
  client?: { uid?: string; name?: string; email?: string; phone?: string };
  lineItems?: DocumentLineItem[];
  subtotal?: number;
  taxes?: number;
  total?: number;
  currency?: string;
  taxStatus?: string;
  taxNote?: string;
  paymentSchedule?: any;
  planningFee?: {
    tier?: string;
    tierLabel?: string;
    planningFee?: number;
    threeDMode?: string;
    billedSeparately?: boolean;
  };
  planningFeeNote?: string;
  notes?: string;
  dueDate?: string | null;
  issuedAt?: string | null;
  paidAt?: string | null;
  cancelledAt?: string | null;
  statusHistory?: Array<{ status: string; at: string; by?: string; note?: string }>;
  createdAt?: string;
  updatedAt?: string;
}

export interface PurchaseOrderRecord {
  purchaseOrderId: string;
  poNumber: string;
  documentType?: string;
  status: PurchaseOrderStatus | string;
  workOrderId?: string;
  ownerId?: string;
  eventId?: string;
  designId?: string;
  vendorId?: string;
  workOrderType?: string;
  title?: string;
  supplier?: {
    name?: string;
    partnerId?: string;
    entityId?: string;
    email?: string;
    phone?: string;
    city?: string;
  };
  lineItems?: DocumentLineItem[];
  subtotal?: number;
  taxes?: number;
  total?: number;
  currency?: string;
  taxStatus?: string;
  taxNote?: string;
  paymentSchedule?: any;
  planningFee?: {
    tier?: string;
    tierLabel?: string;
    planningFee?: number;
    threeDMode?: string;
    billedSeparately?: boolean;
  };
  planningFeeNote?: string;
  notes?: string;
  deliveryDate?: string | null;
  issuedAt?: string | null;
  fulfilledAt?: string | null;
  cancelledAt?: string | null;
  statusHistory?: Array<{ status: string; at: string; by?: string; note?: string }>;
  createdAt?: string;
  updatedAt?: string;
}

export async function listInvoices(
  token: string,
  filters: { status?: string; workOrderId?: string; ownerId?: string } = {}
): Promise<InvoiceRecord[]> {
  const data = await studioFetch<any>(
    `invoices${qs({
      status: filters.status,
      workOrderId: filters.workOrderId,
      ownerId: filters.ownerId,
    })}`,
    { token }
  );
  return Array.isArray(data?.invoices) ? data.invoices : [];
}

export async function createInvoice(
  token: string,
  input: {
    workOrderId: string;
    eventValue?: number;
    dueDate?: string;
    notes?: string;
    clientName?: string;
    clientEmail?: string;
    clientPhone?: string;
  }
): Promise<InvoiceRecord> {
  const data = await studioFetch<any>("invoices", {
    method: "POST",
    body: input,
    token,
  });
  return data?.invoice as InvoiceRecord;
}

export async function updateInvoiceStatus(
  token: string,
  invoiceId: string,
  status: string,
  note?: string
): Promise<{ invoice: InvoiceRecord; changed: boolean }> {
  const data = await studioFetch<any>(`invoices/${encodeURIComponent(invoiceId)}`, {
    method: "PATCH",
    body: { status, ...(note ? { note } : {}) },
    token,
  });
  return { invoice: data?.invoice as InvoiceRecord, changed: data?.changed === true };
}

export async function listPurchaseOrders(
  token: string,
  filters: { status?: string; workOrderId?: string; ownerId?: string } = {}
): Promise<PurchaseOrderRecord[]> {
  const data = await studioFetch<any>(
    `purchase-orders${qs({
      status: filters.status,
      workOrderId: filters.workOrderId,
      ownerId: filters.ownerId,
    })}`,
    { token }
  );
  return Array.isArray(data?.purchaseOrders) ? data.purchaseOrders : [];
}

export async function createPurchaseOrder(
  token: string,
  input: {
    workOrderId: string;
    eventValue?: number;
    deliveryDate?: string;
    notes?: string;
  }
): Promise<PurchaseOrderRecord> {
  const data = await studioFetch<any>("purchase-orders", {
    method: "POST",
    body: input,
    token,
  });
  return data?.purchaseOrder as PurchaseOrderRecord;
}

export async function updatePurchaseOrderStatus(
  token: string,
  purchaseOrderId: string,
  status: string,
  note?: string
): Promise<{ purchaseOrder: PurchaseOrderRecord; changed: boolean }> {
  const data = await studioFetch<any>(
    `purchase-orders/${encodeURIComponent(purchaseOrderId)}`,
    { method: "PATCH", body: { status, ...(note ? { note } : {}) }, token }
  );
  return {
    purchaseOrder: data?.purchaseOrder as PurchaseOrderRecord,
    changed: data?.changed === true,
  };
}

export async function downloadInvoicePdf(
  token: string,
  invoice: Pick<InvoiceRecord, "invoiceId" | "invoiceNumber">
): Promise<string> {
  const { blob, filename } = await fetchProxyBlob(
    token,
    `invoices/${encodeURIComponent(invoice.invoiceId)}/pdf?format=pdf`,
    `${invoice.invoiceNumber || invoice.invoiceId}.pdf`
  );
  triggerBlobDownload(blob, filename);
  return filename;
}

export async function downloadPurchaseOrderPdf(
  token: string,
  po: Pick<PurchaseOrderRecord, "purchaseOrderId" | "poNumber">
): Promise<string> {
  const { blob, filename } = await fetchProxyBlob(
    token,
    `purchase-orders/${encodeURIComponent(po.purchaseOrderId)}/pdf?format=pdf`,
    `${po.poNumber || po.purchaseOrderId}.pdf`
  );
  triggerBlobDownload(blob, filename);
  return filename;
}
