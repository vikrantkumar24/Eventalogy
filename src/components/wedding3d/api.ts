import type { CatalogEquipmentItem, CreatePlanInput, CustomComponent, DesignAiBrief, DesignPlan, RevisionOp, VenuePhotoRef } from "./types";

export class StudioApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "StudioApiError";
    this.status = status;
    this.code = code;
  }
}

async function studioRequest<T>(
  token: string,
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
    ...(init.body ? { "Content-Type": "application/json" } : {}),
  };
  let response: Response;
  try {
    response = await fetch(`/api/studio/design${path}`, {
      ...init,
      headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
      cache: "no-store",
    });
  } catch {
    throw new StudioApiError("Could not reach the design service. Check your internet connection and try again.", 0);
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
      data?.error ||
      (response.status === 401
        ? "Your session expired. Sign in again."
        : response.status === 429
          ? "Too many edits in a short time. Wait a few seconds and try again."
          : "The design service could not complete that request.");
    throw new StudioApiError(String(message), response.status, data?.code);
  }
  return data as T;
}

export async function listDesigns(token: string): Promise<DesignPlan[]> {
  const data = await studioRequest<{ designs?: DesignPlan[] }>(token, "", { method: "GET" });
  return Array.isArray(data?.designs) ? data.designs : [];
}

export async function getDesign(token: string, designId: string): Promise<DesignPlan> {
  const data = await studioRequest<{ design: DesignPlan }>(token, `/${encodeURIComponent(designId)}`, { method: "GET" });
  return data.design;
}

export async function generateDesign(token: string, input: CreatePlanInput): Promise<DesignPlan> {
  const body: Record<string, unknown> = {
    eventType: input.eventType || "wedding",
    eventTitle: input.title.trim() || "Wedding Celebration",
    guestCount: Math.round(input.guestCount),
    layoutMode: input.layoutMode || "banquet",
    stageRequired: input.eventType !== "campus_event" || input.layoutMode !== "exhibition",
    ...(input.eventDate ? { eventDate: input.eventDate } : {}),
    ...(input.dateFlexible !== undefined ? { dateFlexible: input.dateFlexible } : {}),
    ...(input.city ? { city: input.city } : {}),
    ...(input.eventValue !== undefined ? { eventValue: input.eventValue } : {}),
    ...(input.mustHaves?.length ? { mustHaves: input.mustHaves } : {}),
    ...(input.services?.length ? { services: input.services } : {}),
    ...(input.venueKind ? { venueKind: input.venueKind } : {}),
    ...(input.density ? { density: input.density } : {}),
    ...(input.partnerIds?.length ? { partnerIds: input.partnerIds } : {}),
    ...(input.variant ? { variant: input.variant } : {}),
    room: {
      lengthM: input.lengthM,
      widthM: input.widthM,
      ...(input.openSky ? { openSky: true } : { ceilingHeightM: input.ceilingHeightM }),
      ...(input.shape === "l_shape" && input.notch
        ? { shape: "l_shape", notch: { widthM: input.notch.widthM, depthM: input.notch.depthM } }
        : input.shape === "custom" && Array.isArray(input.spaces) && input.spaces.length > 0
          ? {
              shape: "custom",
              spaces: input.spaces.map((space) => ({
                id: space.id,
                label: space.label,
                kind: space.kind,
                points: space.points,
                ...(space.ceilingHeightM !== undefined ? { ceilingHeightM: space.ceilingHeightM } : {}),
              })),
            }
          : {}),
    },
  };
  const data = await studioRequest<{ design: DesignPlan }>(token, "/generate", {
    method: "POST",
    body: JSON.stringify(body),
  });
  return data.design;
}

export interface PlannerHelpContext {
  eventType?: string;
  title?: string;
  guestCount?: number;
  layoutMode?: string;
  widthM?: number;
  lengthM?: number;
  ceilingHeightM?: number;
  openSky?: boolean;
  step?: number;
  eventDate?: string;
  dateFlexible?: boolean;
  city?: string;
  eventValue?: number;
  venueKind?: string;
  mustHaves?: string[];
  services?: string[];
}

export interface PlannerHelpUpdates {
  title?: string;
  eventType?: string;
  guestCount?: number;
  layoutMode?: string;
  widthM?: number;
  lengthM?: number;
  ceilingHeightM?: number;
  openSky?: boolean;
  shape?: string;
  eventDate?: string;
  dateFlexible?: boolean;
  city?: string;
  eventValue?: number;
}

export interface PlannerHelpResponse {
  success: boolean;
  mode: "llm" | "unavailable";
  reply: string;
  updates: PlannerHelpUpdates;
}

export async function plannerHelp(
  token: string,
  payload: {
    message: string;
    history: Array<{ role: "user" | "assistant"; content: string }>;
    current: PlannerHelpContext;
  }
): Promise<PlannerHelpResponse> {
  return studioRequest<PlannerHelpResponse>(token, "/planner-help", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export interface AiBriefResponse {
  success: boolean;
  mode: "vision" | "unavailable";
  reason?: string;
  brief?: DesignAiBrief;
  design: DesignPlan;
  appliedOperations: number;
  skippedPieces?: string[];
}

export async function requestAiPlanBrief(token: string, designId: string): Promise<AiBriefResponse> {
  return studioRequest<AiBriefResponse>(token, `/${encodeURIComponent(designId)}/ai-brief`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function reviseDesign(
  token: string,
  designId: string,
  operations: RevisionOp[],
  expectedVersion: number,
  label?: string
): Promise<DesignPlan> {
  const data = await studioRequest<{ design: DesignPlan }>(
    token,
    `/${encodeURIComponent(designId)}/revision`,
    {
      method: "POST",
      body: JSON.stringify({ operations, expectedVersion, label }),
    }
  );
  return data.design;
}

export async function getEquipment(token: string): Promise<CatalogEquipmentItem[]> {
  try {
    const data = await studioRequest<{ items?: CatalogEquipmentItem[] }>(token, "/equipment", { method: "GET" });
    return Array.isArray(data?.items) ? data.items : [];
  } catch {
    return [];
  }
}

function venuePhotoMime(file: File): string {
  const type = (file.type || "").toLowerCase();
  if (["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(type)) {
    return type === "image/jpg" ? "image/jpeg" : type;
  }
  const name = (file.name || "").toLowerCase();
  if (name.endsWith(".png")) return "image/png";
  if (name.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

export async function uploadVenuePhoto(
  token: string,
  designId: string,
  file: File
): Promise<{ photo: VenuePhotoRef; venuePhotos: VenuePhotoRef[] }> {
  const response = await fetch(
    `/api/studio/design/${encodeURIComponent(designId)}/photos?name=${encodeURIComponent(file.name || "Venue photo")}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": venuePhotoMime(file),
        Accept: "application/json",
      },
      body: file,
      cache: "no-store",
    }
  );
  const text = await response.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    throw new StudioApiError(
      data?.error || "Could not upload this venue photo. Try a JPEG, PNG or WebP under 5 MB.",
      response.status,
      data?.code
    );
  }
  return {
    photo: data.photo as VenuePhotoRef,
    venuePhotos: Array.isArray(data.venuePhotos) ? data.venuePhotos : [],
  };
}

export async function deleteVenuePhoto(
  token: string,
  designId: string,
  photoId: string
): Promise<VenuePhotoRef[]> {
  const data = await studioRequest<{ venuePhotos?: VenuePhotoRef[] }>(
    token,
    `/${encodeURIComponent(designId)}/photos/${encodeURIComponent(photoId)}`,
    { method: "DELETE" }
  );
  return Array.isArray(data?.venuePhotos) ? data.venuePhotos : [];
}

export async function fetchVenuePhotoBlob(
  token: string,
  designId: string,
  photoId: string
): Promise<Blob> {
  const response = await fetch(
    `/api/studio/design/${encodeURIComponent(designId)}/photos/${encodeURIComponent(photoId)}`,
    {
      method: "GET",
      headers: { Authorization: `Bearer ${token}`, Accept: "image/*" },
      cache: "no-store",
    }
  );
  if (!response.ok) {
    throw new StudioApiError("Could not load this venue photo.", response.status);
  }
  return response.blob();
}

export async function getPlanDetails(token: string, designId: string): Promise<any> {
  return studioRequest<any>(token, `/${encodeURIComponent(designId)}/plan-details`, { method: "GET" });
}

export async function getAiReview(token: string, designId: string): Promise<any> {
  return studioRequest<any>(token, `/${encodeURIComponent(designId)}/ai-review`, { method: "POST" });
}

export interface AssistantApiResult {
  success: boolean;
  mode: "llm" | "unavailable";
  reply: string;
  design?: DesignPlan | null;
  appliedOperations?: number;
  skippedOperations?: string[];
  reason?: string;
}

export async function generateCustomComponent(
  token: string,
  payload: {
    prompt: string;
    images: string[];
    widthM?: number;
    depthM?: number;
    heightM?: number;
  }
): Promise<CustomComponentResponse> {
  return studioRequest<CustomComponentResponse>(token, "/components/generate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export interface CustomComponentResponse {
  success: boolean;
  mode: "vision" | "unavailable";
  reply: string;
  reason?: string;
  component?: CustomComponent;
}

export async function listCustomComponents(token: string): Promise<CustomComponent[]> {
  const data = await studioRequest<{ components?: CustomComponent[] }>(token, "/components", {
    method: "GET",
  });
  return Array.isArray(data?.components) ? data.components : [];
}

export async function deleteCustomComponent(token: string, componentId: string): Promise<void> {
  await studioRequest<{ success: boolean }>(token, `/components/${encodeURIComponent(componentId)}`, {
    method: "DELETE",
  });
}

export interface PreviewShareResponse {
  enabled: boolean;
  token?: string;
  slug?: string;
  path?: string;
}

/** Enable or disable the public read-only preview link for a saved plan. */
export async function setDesignPreviewShare(
  token: string,
  designId: string,
  payload: { enabled: boolean; slug?: string }
): Promise<PreviewShareResponse> {
  return studioRequest<PreviewShareResponse>(
    token,
    `/${encodeURIComponent(designId)}/preview-share`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export async function assistantDesignEdit(
  token: string,
  designId: string,
  message: string,
  history: Array<{ role: "user" | "assistant"; content: string }> = [],
  selectedObjectId?: string
): Promise<AssistantApiResult> {
  return studioRequest<AssistantApiResult>(token, `/${encodeURIComponent(designId)}/assistant`, {
    method: "POST",
    body: JSON.stringify({
      message,
      history,
      ...(selectedObjectId ? { selectedObjectId } : {}),
    }),
  });
}
