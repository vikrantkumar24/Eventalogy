import type { CatalogEquipmentItem, CreatePlanInput, DesignPlan, RevisionOp } from "./types";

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
    stageRequired: true,
    room: {
      lengthM: input.lengthM,
      widthM: input.widthM,
      ...(input.openSky ? { openSky: true } : { ceilingHeightM: input.ceilingHeightM }),
    },
  };
  const data = await studioRequest<{ design: DesignPlan }>(token, "/generate", {
    method: "POST",
    body: JSON.stringify(body),
  });
  return data.design;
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
