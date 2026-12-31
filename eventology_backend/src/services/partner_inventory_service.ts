/**
 * Partner inventory CRUD + CSV/XLSX templates and import (VL-01 §7).
 *
 * Every imported row must include unit, quantity, a valid rate and at least
 * one photo (photoUrl); otherwise a per-row validation error is returned.
 */

import * as XLSX from "xlsx";
import { db } from "../config/firebase";
import {
  PlatformApiError,
  asRecord,
  cleanString,
  cleanStringArray,
  normalizeHeaderKey,
  platformError,
  stripUndefined,
  toFiniteNumber,
} from "./platform_v2_common";

export const PARTNER_INVENTORY_COLLECTION = "partner_inventory";

export const INVENTORY_COLUMNS = [
  "categoryId",
  "itemName",
  "specification",
  "unit",
  "quantity",
  "rateType",
  "rentalRate",
  "oneTimeRate",
  "rateCover",
  "extraCharge",
  "manpowerIncluded",
  "manpowerCharge",
  "transportIncludedKm",
  "transportCharge",
  "setupTime",
  "strikeTime",
  "stagesIncluded",
  "photoUrl",
  "licenseRef",
  "notes",
] as const;

export const INVENTORY_RATE_TYPES = ["rental", "one_time", "both"] as const;
export type InventoryRateType = (typeof INVENTORY_RATE_TYPES)[number];

export interface InventoryItem {
  itemId: string;
  partnerId: string;
  categoryId: string;
  itemName: string;
  specification: string;
  unit: string;
  quantity: number;
  rateType: InventoryRateType;
  rentalRate: number;
  oneTimeRate: number;
  rateCover: string;
  extraCharge: number;
  manpowerIncluded: boolean;
  manpowerCharge: number;
  transportIncludedKm: number;
  transportCharge: number;
  setupTime: string;
  strikeTime: string;
  stagesIncluded: string[];
  photoUrl: string;
  licenseRef: string;
  notes: string;
  source?: string;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: any;
}

export interface InventoryFieldError {
  field: string;
  message: string;
}

function parseBoolean(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const v = value.trim().toLowerCase();
    if (["true", "yes", "y", "1"].includes(v)) return true;
    if (["false", "no", "n", "0", ""].includes(v)) return false;
  }
  return fallback;
}

function parseStages(value: unknown): string[] {
  if (Array.isArray(value)) return cleanStringArray(value, 50);
  if (typeof value === "string") {
    return cleanStringArray(value.split(/[|;]/).flatMap((part) => part.split(/\s*,\s*/)), 50);
  }
  return [];
}

function normalizeRateType(value: unknown): string {
  const v = cleanString(value, 30).toLowerCase().replace(/[\s-]+/g, "_");
  if (v === "onetime" || v === "one_time" || v === "one-time") return "one_time";
  if (v === "rent" || v === "rental") return "rental";
  if (v === "both") return "both";
  return v;
}

/**
 * Normalises and validates one inventory row. Used by both manual create/update
 * and CSV/XLSX import.
 */
export function validateInventoryRow(
  raw: Record<string, any>,
  options: { requirePhoto?: boolean } = {}
): { data: Record<string, any>; errors: InventoryFieldError[] } {
  const input = asRecord(raw);
  const errors: InventoryFieldError[] = [];

  const categoryId = cleanString(input.categoryId, 120);
  if (!categoryId) errors.push({ field: "categoryId", message: "categoryId is required." });

  const itemName = cleanString(input.itemName, 240);
  if (!itemName) errors.push({ field: "itemName", message: "itemName is required." });

  const unit = cleanString(input.unit, 60);
  if (!unit) errors.push({ field: "unit", message: "unit is required." });

  const quantity = toFiniteNumber(input.quantity);
  if (quantity === undefined || quantity <= 0) {
    errors.push({ field: "quantity", message: "quantity must be a number greater than 0." });
  }

  let rateType = normalizeRateType(input.rateType);
  const rentalRate = toFiniteNumber(input.rentalRate) ?? 0;
  const oneTimeRate = toFiniteNumber(input.oneTimeRate) ?? 0;
  if (!rateType) {
    if (oneTimeRate > 0 && rentalRate <= 0) rateType = "one_time";
    else rateType = "rental";
  }
  if (!(INVENTORY_RATE_TYPES as readonly string[]).includes(rateType)) {
    errors.push({
      field: "rateType",
      message: "rateType must be one of rental, one_time, both.",
    });
  }
  if (rentalRate < 0) errors.push({ field: "rentalRate", message: "rentalRate cannot be negative." });
  if (oneTimeRate < 0) errors.push({ field: "oneTimeRate", message: "oneTimeRate cannot be negative." });

  if (rateType === "rental" || rateType === "both") {
    if (!(rentalRate > 0)) {
      errors.push({ field: "rentalRate", message: "rentalRate is required and must be greater than 0." });
    }
  }
  if (rateType === "one_time" || rateType === "both") {
    if (!(oneTimeRate > 0)) {
      errors.push({ field: "oneTimeRate", message: "oneTimeRate is required and must be greater than 0." });
    }
  }

  const photoUrl = cleanString(input.photoUrl, 2000);
  if (options.requirePhoto && !photoUrl) {
    errors.push({ field: "photoUrl", message: "At least one photo is required (photoUrl)." });
  } else if (photoUrl && !/^https?:\/\//i.test(photoUrl)) {
    errors.push({ field: "photoUrl", message: "photoUrl must be an http(s) URL." });
  }

  const numericOptional = (field: string): number => {
    const n = toFiniteNumber(input[field]);
    if (n === undefined) return 0;
    if (n < 0) {
      errors.push({ field, message: `${field} cannot be negative.` });
      return 0;
    }
    return n;
  };

  const data: Record<string, any> = {
    categoryId,
    itemName,
    specification: cleanString(input.specification, 1000),
    unit,
    quantity: quantity !== undefined && quantity > 0 ? quantity : 0,
    rateType: (INVENTORY_RATE_TYPES as readonly string[]).includes(rateType)
      ? (rateType as InventoryRateType)
      : "rental",
    rentalRate: rentalRate > 0 ? rentalRate : 0,
    oneTimeRate: oneTimeRate > 0 ? oneTimeRate : 0,
    rateCover: cleanString(input.rateCover, 500),
    extraCharge: numericOptional("extraCharge"),
    manpowerIncluded: parseBoolean(input.manpowerIncluded, false),
    manpowerCharge: numericOptional("manpowerCharge"),
    transportIncludedKm: numericOptional("transportIncludedKm"),
    transportCharge: numericOptional("transportCharge"),
    setupTime: cleanString(input.setupTime, 120),
    strikeTime: cleanString(input.strikeTime, 120),
    stagesIncluded: parseStages(input.stagesIncluded),
    photoUrl,
    licenseRef: cleanString(input.licenseRef, 200),
    notes: cleanString(input.notes, 2000),
  };

  return { data, errors };
}

// ── CSV / XLSX parsing ────────────────────────────────────────────────────────

/** Minimal RFC-4180 CSV parser (quotes, escaped quotes, CRLF/LF, embedded newlines). */
export function parseCsvToMatrix(text: string): string[][] {
  const input = String(text || "").replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r") {
      if (input[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      rows.push(row);
      row = [];
    } else if (ch === "\n") {
      row.push(field);
      field = "";
      rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  // Drop fully empty trailing rows.
  return rows.filter((r) => r.some((cell) => String(cell ?? "").trim() !== ""));
}

export function parseInventoryBuffer(
  buffer: Buffer,
  options: { format?: "csv" | "xlsx"; filename?: string } = {}
): Array<Record<string, any>> {
  const filename = String(options.filename || "").toLowerCase();
  const isZip = buffer.length >= 2 && buffer[0] === 0x50 && buffer[1] === 0x4b;
  const format =
    options.format ||
    (isZip || filename.endsWith(".xlsx") || filename.endsWith(".xls") ? "xlsx" : "csv");

  let matrix: any[][];
  if (format === "xlsx") {
    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.read(buffer, { type: "buffer" });
    } catch (err: any) {
      throw platformError(`Could not read XLSX file: ${err?.message || "invalid file"}`, 400, "INVALID_XLSX");
    }
    const sheetName = workbook.SheetNames?.[0];
    const sheet = sheetName ? workbook.Sheets[sheetName] : undefined;
    if (!sheet) throw platformError("XLSX file has no sheets.", 400, "INVALID_XLSX");
    matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: true }) as any[][];
  } else {
    matrix = parseCsvToMatrix(buffer.toString("utf8"));
  }

  if (!matrix || matrix.length === 0) return [];
  const headerRow = (matrix[0] || []).map((h) => normalizeHeaderKey(String(h ?? "")));
  const canonicalByNorm = new Map<string, string>();
  for (const col of INVENTORY_COLUMNS) {
    canonicalByNorm.set(normalizeHeaderKey(col), col);
  }
  const aliases: Record<string, string> = {
    category: "categoryId",
    categoryid: "categoryId",
    item: "itemName",
    name: "itemName",
    itemname: "itemName",
    spec: "specification",
    qty: "quantity",
    ratetype: "rateType",
    rentalrate: "rentalRate",
    onetimerate: "oneTimeRate",
    onetime: "oneTimeRate",
    ratecover: "rateCover",
    extracharge: "extraCharge",
    manpowerincluded: "manpowerIncluded",
    manpowercharge: "manpowerCharge",
    transportincludedkm: "transportIncludedKm",
    transportcharge: "transportCharge",
    setuptime: "setupTime",
    striketime: "strikeTime",
    stages: "stagesIncluded",
    stagesincluded: "stagesIncluded",
    photourl: "photoUrl",
    photo: "photoUrl",
    image: "photoUrl",
    licenceref: "licenseRef",
    licenseref: "licenseRef",
    notes: "notes",
  };

  const columnMap: Array<string | null> = headerRow.map((norm) => {
    if (canonicalByNorm.has(norm)) return canonicalByNorm.get(norm)!;
    if (aliases[norm]) return aliases[norm];
    return null;
  });

  const out: Array<Record<string, any>> = [];
  for (let r = 1; r < matrix.length; r++) {
    const row = matrix[r] || [];
    if (!row.some((cell) => String(cell ?? "").trim() !== "")) continue;
    const record: Record<string, any> = {};
    for (let c = 0; c < columnMap.length; c++) {
      const field = columnMap[c];
      if (!field) continue;
      record[field] = row[c] ?? "";
    }
    // Track the spreadsheet/data row number (header is row 1).
    record.__row = r + 1;
    out.push(record);
  }
  return out;
}

export function generateInventoryTemplate(
  format: "csv" | "xlsx" = "csv",
  _categoryId?: string
): { buffer: Buffer; contentType: string; filename: string } {
  const headers = [...INVENTORY_COLUMNS];
  if (format === "xlsx") {
    const ws = XLSX.utils.aoa_to_sheet([headers]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Inventory");
    const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
    return {
      buffer: Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer),
      contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      filename: "inventory_template.xlsx",
    };
  }
  const csv = headers.join(",") + "\r\n";
  return {
    buffer: Buffer.from(csv, "utf8"),
    contentType: "text/csv; charset=utf-8",
    filename: "inventory_template.csv",
  };
}

// ── Inventory service ─────────────────────────────────────────────────────────

function mapDocs(snap: any): Array<{ id: string; data: Record<string, any> }> {
  const docs = Array.isArray(snap?.docs) ? snap.docs : [];
  return docs.map((d: any) => ({
    id: String(d.id || ""),
    data: asRecord(typeof d.data === "function" ? d.data() : d.data),
  }));
}

export class PartnerInventoryService {
  static async list(partnerId: string, options: { categoryId?: string } = {}): Promise<InventoryItem[]> {
    const snap = await db
      .collection(PARTNER_INVENTORY_COLLECTION)
      .where("partnerId", "==", partnerId)
      .limit(500)
      .get();
    return mapDocs(snap)
      .map(({ id, data }) => ({ ...data, itemId: String(data.itemId || id) } as InventoryItem))
      .filter((item) => !options.categoryId || item.categoryId === options.categoryId)
      .sort(
        (a, b) =>
          String(a.categoryId || "").localeCompare(String(b.categoryId || "")) ||
          String(a.itemName || "").localeCompare(String(b.itemName || ""))
      );
  }

  static async create(
    partnerId: string,
    body: Record<string, any>
  ): Promise<{ item: InventoryItem }> {
    const { data, errors } = validateInventoryRow(body, { requirePhoto: false });
    if (errors.length > 0) {
      throw new PlatformApiError(
        `Inventory validation failed: ${errors.map((e) => e.message).join(" ")}`,
        400,
        "INVENTORY_VALIDATION_FAILED",
        { errors }
      );
    }
    const ref = db.collection(PARTNER_INVENTORY_COLLECTION).doc();
    const now = new Date().toISOString();
    const item: InventoryItem = {
      ...data,
      itemId: String(ref.id),
      partnerId,
      source: cleanString(asRecord(body).source, 40) || "manual",
      createdAt: now,
      updatedAt: now,
    } as InventoryItem;
    await ref.set(stripUndefined(item));
    return { item };
  }

  static async update(
    partnerId: string,
    itemId: string,
    body: Record<string, any>
  ): Promise<{ item: InventoryItem }> {
    const ref = db.collection(PARTNER_INVENTORY_COLLECTION).doc(itemId);
    const snap = await ref.get();
    if (!snap.exists) throw platformError("Inventory item not found.", 404, "INVENTORY_NOT_FOUND");
    const existing = asRecord(snap.data());
    if (existing.partnerId !== partnerId) {
      throw platformError("You do not have access to this inventory item.", 403, "INVENTORY_FORBIDDEN");
    }
    const merged = { ...existing, ...asRecord(body) };
    const { data, errors } = validateInventoryRow(merged, { requirePhoto: false });
    if (errors.length > 0) {
      throw new PlatformApiError(
        `Inventory validation failed: ${errors.map((e) => e.message).join(" ")}`,
        400,
        "INVENTORY_VALIDATION_FAILED",
        { errors }
      );
    }
    const now = new Date().toISOString();
    const item: InventoryItem = {
      ...existing,
      ...data,
      itemId,
      partnerId,
      createdAt: existing.createdAt || now,
      updatedAt: now,
    } as InventoryItem;
    await ref.set(stripUndefined(item));
    return { item };
  }

  static async remove(partnerId: string, itemId: string): Promise<{ deleted: true; itemId: string }> {
    const ref = db.collection(PARTNER_INVENTORY_COLLECTION).doc(itemId);
    const snap = await ref.get();
    if (!snap.exists) throw platformError("Inventory item not found.", 404, "INVENTORY_NOT_FOUND");
    const existing = asRecord(snap.data());
    if (existing.partnerId !== partnerId) {
      throw platformError("You do not have access to this inventory item.", 403, "INVENTORY_FORBIDDEN");
    }
    await ref.delete();
    return { deleted: true, itemId };
  }

  static async importRows(
    partnerId: string,
    input: {
      buffer: Buffer;
      filename?: string;
      format?: "csv" | "xlsx";
      commit?: boolean;
      categoryId?: string;
    }
  ): Promise<{
    rows: Array<{
      row: number;
      data: Record<string, any>;
      valid: boolean;
      errors: InventoryFieldError[];
    }>;
    errors: Array<{ row: number; field: string; message: string }>;
    summary: { total: number; valid: number; invalid: number; imported: number; committed: boolean };
  }> {
    const parsed = parseInventoryBuffer(input.buffer, {
      filename: input.filename,
      format: input.format,
    });
    const defaultCategoryId = cleanString(input.categoryId, 120);
    const rows: Array<{
      row: number;
      data: Record<string, any>;
      valid: boolean;
      errors: InventoryFieldError[];
    }> = [];
    const errors: Array<{ row: number; field: string; message: string }> = [];

    parsed.forEach((raw, index) => {
      const rowNumber = Number(raw.__row) || index + 2;
      const { __row: _ignored, ...clean } = raw;
      if (!clean.categoryId && defaultCategoryId) clean.categoryId = defaultCategoryId;
      const { data, errors: rowErrors } = validateInventoryRow(clean, { requirePhoto: true });
      rows.push({ row: rowNumber, data, valid: rowErrors.length === 0, errors: rowErrors });
      for (const err of rowErrors) {
        errors.push({ row: rowNumber, field: err.field, message: err.message });
      }
    });

    const validRows = rows.filter((r) => r.valid);
    const invalid = rows.length - validRows.length;
    let imported = 0;
    let committed = false;
    if (input.commit === true && invalid === 0 && validRows.length > 0) {
      const now = new Date().toISOString();
      for (const row of validRows) {
        const ref = db.collection(PARTNER_INVENTORY_COLLECTION).doc();
        const item = {
          ...row.data,
          itemId: String(ref.id),
          partnerId,
          source: "import",
          createdAt: now,
          updatedAt: now,
        };
        await ref.set(stripUndefined(item));
        imported++;
      }
      committed = true;
    } else if (input.commit === true && rows.length === 0) {
      committed = true;
    }

    return {
      rows,
      errors,
      summary: {
        total: rows.length,
        valid: validRows.length,
        invalid,
        imported,
        committed,
      },
    };
  }
}
