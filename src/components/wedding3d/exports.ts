import { StudioApiError } from "./api";
import { buildDrawingSet, downloadSvgFile } from "./drawings";
import type { DesignPlan } from "./types";

export type BackendExportFormat = "png" | "pdf" | "dxf" | "glb" | "blender" | "json";

export interface BackendExportMeta {
  format: BackendExportFormat;
  label: string;
  shortLabel: string;
  extension: string;
  filenameSuffix: string;
  mime: string;
  note: string;
  /** 3D exports are tier-gated by the backend (403 TIER_3D_NOT_AVAILABLE on Tier 1). */
  threeD?: boolean;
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
    note: "Simple coloured box model from the saved plan · 3D export (tier gated)",
    threeD: true,
  },
  {
    format: "blender",
    label: "Blender Python script",
    shortLabel: "Blender script",
    extension: "py",
    filenameSuffix: "blender",
    mime: "text/x-python",
    note: "Self-contained Blender (bpy) scene script · 3D export (tier gated)",
    threeD: true,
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

async function parseExportError(
  response: Response
): Promise<{ message: string; code?: string }> {
  let message = "";
  let code: string | undefined;
  try {
    const text = await response.text();
    try {
      const data = JSON.parse(text);
      if (data && typeof data.error === "string") message = data.error;
      if (data && typeof data.code === "string") code = data.code;
      if (code === "TIER_3D_NOT_AVAILABLE") {
        const tier =
          (typeof data?.tierLabel === "string" && data.tierLabel) ||
          (typeof data?.tierName === "string" && data.tierName) ||
          "";
        const base =
          message ||
          "This 3D export is not available on your current tier.";
        return {
          message: `${base}${
            tier ? ` Current tier: ${tier}.` : ""
          } 2D exports (SVG, PNG, PDF, DXF) remain available.`,
          code,
        };
      }
    } catch {
      if (text && text.length < 240) message = text.trim();
    }
  } catch {
    // ignore body read errors
  }
  if (message) return { message, code };
  if (response.status === 401) {
    return { message: "Your session expired. Sign in again.", code };
  }
  if (response.status === 403) {
    return { message: "You do not have access to export this plan.", code };
  }
  if (response.status === 404) {
    return { message: "This plan was not found. It may have been deleted.", code };
  }
  if (response.status === 429) {
    return {
      message: "Too many export requests. Wait a few seconds and try again.",
      code,
    };
  }
  return {
    message: "The design service could not export that file. Try again in a moment.",
    code,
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
    const parsed = await parseExportError(response);
    throw new StudioApiError(parsed.message, response.status, parsed.code);
  }
  const raw = await response.blob();
  const blob = raw.type ? raw : new Blob([raw], { type: meta.mime });
  const filename =
    filenameFromDisposition(response.headers.get("content-disposition"))
      .replace(/[\\/]+/g, "_")
      .trim() || backendExportFilename(plan, format);
  return { blob, filename };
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
