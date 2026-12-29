import { StudioApiError } from "./api";
import { buildDrawingSet, downloadSvgFile } from "./drawings";
import type { DesignPlan } from "./types";

export type BackendExportFormat = "png" | "pdf" | "dxf" | "glb" | "json";

export interface BackendExportMeta {
  format: BackendExportFormat;
  label: string;
  shortLabel: string;
  extension: string;
  filenameSuffix: string;
  mime: string;
  note: string;
}

export const BACKEND_EXPORTS: BackendExportMeta[] = [
  {
    format: "png",
    label: "PNG floor plan",
    shortLabel: "PNG plan",
    extension: "png",
    filenameSuffix: "floor-plan",
    mime: "image/png",
    note: "Raster top-down plan from the saved layout",
  },
  {
    format: "pdf",
    label: "PDF plan pack",
    shortLabel: "PDF pack",
    extension: "pdf",
    filenameSuffix: "plan-pack",
    mime: "application/pdf",
    note: "Floor plan, BOM schedule, stage/flow and safety pages",
  },
  {
    format: "dxf",
    label: "DXF CAD",
    shortLabel: "DXF CAD",
    extension: "dxf",
    filenameSuffix: "floor-plan",
    mime: "application/dxf",
    note: "2D CAD floor plan in metres (R12 ASCII)",
  },
  {
    format: "glb",
    label: "GLB planning model",
    shortLabel: "GLB model",
    extension: "glb",
    filenameSuffix: "planning-model",
    mime: "model/gltf-binary",
    note: "Simple coloured box model from the saved plan",
  },
  {
    format: "json",
    label: "Plan JSON",
    shortLabel: "Plan JSON",
    extension: "json",
    filenameSuffix: "plan",
    mime: "application/json",
    note: "Full saved plan data for backup or handoff",
  },
];

export function backendExportMeta(format: BackendExportFormat): BackendExportMeta {
  return BACKEND_EXPORTS.find((entry) => entry.format === format) || BACKEND_EXPORTS[0];
}

export function safeSlug(value: string, fallback = "event-plan"): string {
  const slug = String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return slug || fallback;
}

export function planExportBase(plan: DesignPlan): string {
  const slug = safeSlug(plan.eventTitle || plan.eventTypeLabel || "event-plan");
  return `${slug}-v${plan.version}-r${plan.revision}`;
}

export function backendExportFilename(plan: DesignPlan, format: BackendExportFormat): string {
  const meta = backendExportMeta(format);
  return `${planExportBase(plan)}-${meta.filenameSuffix}.${meta.extension}`;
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

export function dataUrlToBlob(dataUrl: string): Blob {
  const [header, payload] = dataUrl.split(",");
  const mime = /data:([^;]+)/.exec(header || "")?.[1] || "image/png";
  const binary = atob(payload || "");
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 KB";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Local floor plan SVG (top plan) generated from the current plan geometry. */
export function downloadFloorPlanSvg(plan: DesignPlan): string {
  const drawings = buildDrawingSet(plan);
  const filename = `${planExportBase(plan)}-top-plan.svg`;
  downloadSvgFile(filename, drawings.top);
  return filename;
}

/** Converts the captured 3D canvas image to a PNG download with plan title + version/revision. */
export function download3dViewDataUrl(plan: DesignPlan, dataUrl: string): string {
  const filename = `${planExportBase(plan)}-3d-view.png`;
  triggerBlobDownload(dataUrlToBlob(dataUrl), filename);
  return filename;
}

export function downloadStyledGlbBuffer(
  plan: DesignPlan,
  buffer: ArrayBuffer
): { filename: string; bytes: number } {
  const filename = `${planExportBase(plan)}-styled-model.glb`;
  const blob = new Blob([buffer], { type: "model/gltf-binary" });
  triggerBlobDownload(blob, filename);
  return { filename, bytes: blob.size };
}

async function exportErrorMessage(response: Response): Promise<string> {
  let message = "";
  try {
    const text = await response.text();
    try {
      const data = JSON.parse(text);
      if (data && typeof data.error === "string") message = data.error;
    } catch {
      if (text && text.length < 240) message = text.trim();
    }
  } catch {
    // ignore body read errors
  }
  if (message) return message;
  if (response.status === 401) return "Your session expired. Sign in again.";
  if (response.status === 403) return "You do not have access to export this plan.";
  if (response.status === 404) return "This plan was not found. It may have been deleted.";
  if (response.status === 429) return "Too many export requests. Wait a few seconds and try again.";
  return "The design service could not export that file. Try again in a moment.";
}

export async function fetchBackendExport(
  token: string,
  plan: DesignPlan,
  format: BackendExportFormat
): Promise<{ blob: Blob; filename: string }> {
  if (!plan.designId) {
    throw new StudioApiError("Open a saved plan before exporting.", 400);
  }
  const meta = backendExportMeta(format);
  let response: Response;
  try {
    response = await fetch(
      `/api/studio/design/${encodeURIComponent(plan.designId)}/export?format=${encodeURIComponent(format)}&download=1`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "*/*",
        },
        cache: "no-store",
      }
    );
  } catch {
    throw new StudioApiError("Could not reach the export service. Check your connection and try again.", 0);
  }
  if (!response.ok) {
    throw new StudioApiError(await exportErrorMessage(response), response.status);
  }
  const raw = await response.blob();
  const blob = raw.type ? raw : new Blob([raw], { type: meta.mime });
  return { blob, filename: backendExportFilename(plan, format) };
}

export async function downloadBackendExport(
  token: string,
  plan: DesignPlan,
  format: BackendExportFormat
): Promise<string> {
  const { blob, filename } = await fetchBackendExport(token, plan, format);
  triggerBlobDownload(blob, filename);
  return filename;
}
