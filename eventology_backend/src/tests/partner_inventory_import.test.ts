/**
 * Partner inventory CSV/XLSX template, parse, validation, import and CRUD tests
 * (Platform V2 — 31 Dec 2026).
 */

import express from "express";
import http from "http";
import axios from "axios";
import * as XLSX from "xlsx";
import { createFirestoreMock } from "./helpers/firestore_mock";

const mockFs = createFirestoreMock();

jest.mock("../config/firebase", () => ({
  get db() {
    return mockFs.db;
  },
}));

let mockUser: any = { uid: "partner_user_1", role: "user" };
jest.mock("../middleware/auth", () => ({
  verifyFirebaseToken: function verifyFirebaseToken(req: any, _res: any, next: any) {
    req.user = mockUser;
    next();
  },
}));

import {
  INVENTORY_COLUMNS,
  PartnerInventoryService,
  generateInventoryTemplate,
  parseCsvToMatrix,
  parseInventoryBuffer,
  validateInventoryRow,
} from "../services/partner_inventory_service";
import { partnerRouter } from "../api/partner_routes";

const HEADER = INVENTORY_COLUMNS.join(",");

function csvRow(values: Record<string, string | number | boolean>): string {
  return INVENTORY_COLUMNS.map((col) => {
    const v = values[col] ?? "";
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(",");
}

const VALID_ROW_VALUES: Record<string, string | number | boolean> = {
  categoryId: "cat_lighting",
  itemName: "LED Par Light 200W",
  specification: "RGBW par can, DMX",
  unit: "pcs",
  quantity: 10,
  rateType: "rental",
  rentalRate: 250,
  oneTimeRate: 0,
  rateCover: "per day",
  extraCharge: 0,
  manpowerIncluded: false,
  manpowerCharge: 0,
  transportIncludedKm: 30,
  transportCharge: 500,
  setupTime: "30 min",
  strikeTime: "20 min",
  stagesIncluded: "Stage|Mandap",
  photoUrl: "https://example.com/par.jpg",
  licenseRef: "LIC-1",
  notes: 'Quoted "best" seller',
};

const VALID_CSV_ROW = csvRow(VALID_ROW_VALUES);

describe("Inventory templates & parsing", () => {
  beforeEach(() => mockFs.reset());

  it("generates valid CSV and XLSX templates with the VL-01 §7 headers", () => {
    const csv = generateInventoryTemplate("csv");
    expect(csv.contentType).toContain("text/csv");
    expect(csv.buffer.toString("utf8").trim()).toBe(INVENTORY_COLUMNS.join(","));
    const csvParsed = parseCsvToMatrix(csv.buffer.toString("utf8"));
    expect(csvParsed[0]).toEqual([...INVENTORY_COLUMNS]);

    const xlsx = generateInventoryTemplate("xlsx");
    expect(xlsx.contentType).toContain("spreadsheetml");
    expect(xlsx.buffer[0]).toBe(0x50); // PK zip magic
    expect(xlsx.buffer[1]).toBe(0x4b);
    const wb = XLSX.read(xlsx.buffer, { type: "buffer" });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" }) as any[][];
    expect(matrix[0]).toEqual([...INVENTORY_COLUMNS]);
  });

  it("parses quoted CSV fields and validates unit, quantity, rate and photo per row", () => {
    const rows = parseInventoryBuffer(Buffer.from(`${HEADER}\r\n${VALID_CSV_ROW}\r\n`, "utf8"), {
      filename: "inventory.csv",
    });
    expect(rows).toHaveLength(1);
    const { data, errors } = validateInventoryRow(rows[0], { requirePhoto: true });
    expect(errors).toEqual([]);
    expect(data).toMatchObject({
      categoryId: "cat_lighting",
      itemName: "LED Par Light 200W",
      unit: "pcs",
      quantity: 10,
      rateType: "rental",
      rentalRate: 250,
      photoUrl: "https://example.com/par.jpg",
      stagesIncluded: ["Stage", "Mandap"],
      notes: 'Quoted "best" seller',
    });
  });

  it("flags missing unit, quantity, rate and photo with row-level errors", () => {
    const badCsv = [
      HEADER,
      // missing unit, missing rate, missing photo
      csvRow({ ...VALID_ROW_VALUES, unit: "", rentalRate: 0, photoUrl: "" }),
    ].join("\n");
    const parsed = parseInventoryBuffer(Buffer.from(badCsv, "utf8"));
    expect(parsed).toHaveLength(1);
    const { errors } = validateInventoryRow(parsed[0], { requirePhoto: true });
    const fields = errors.map((e) => e.field);
    expect(fields).toEqual(expect.arrayContaining(["unit", "rentalRate", "photoUrl"]));

    // Missing quantity only
    const noQty = validateInventoryRow(
      { ...VALID_ROW_VALUES, quantity: 0 },
      { requirePhoto: true }
    );
    expect(noQty.errors.map((e) => e.field)).toEqual(["quantity"]);

    // Valid row has no errors
    const okRow = parseInventoryBuffer(Buffer.from(`${HEADER}\n${VALID_CSV_ROW}\n`, "utf8"));
    expect(validateInventoryRow(okRow[0], { requirePhoto: true }).errors).toEqual([]);

    // Missing rate only
    const noRate = validateInventoryRow(
      {
        categoryId: "cat_x",
        itemName: "Thing",
        unit: "pcs",
        quantity: 2,
        rateType: "one_time",
        oneTimeRate: 0,
        photoUrl: "https://example.com/x.jpg",
      },
      { requirePhoto: true }
    );
    expect(noRate.errors.map((e) => e.field)).toContain("oneTimeRate");

    // Missing photo only
    const noPhoto = validateInventoryRow(
      {
        categoryId: "cat_x",
        itemName: "Thing",
        unit: "pcs",
        quantity: 2,
        rateType: "rental",
        rentalRate: 100,
      },
      { requirePhoto: true }
    );
    expect(noPhoto.errors.map((e) => e.field)).toEqual(["photoUrl"]);
  });

  it("parses and validates XLSX inventories", () => {
    const headers = [...INVENTORY_COLUMNS];
    const ws = XLSX.utils.aoa_to_sheet([
      headers,
      [
        "cat_catering",
        "Chafing Dish",
        "Stainless steel 6L",
        "pcs",
        8,
        "rental",
        150,
        0,
        "per event",
        0,
        false,
        0,
        20,
        200,
        "15 min",
        "10 min",
        "Buffet|Live Counter",
        "https://example.com/chafing.jpg",
        "LIC-2",
        "ok",
      ],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Inventory");
    const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
    const rows = parseInventoryBuffer(buffer, { filename: "stock.xlsx" });
    expect(rows).toHaveLength(1);
    const { data, errors } = validateInventoryRow(rows[0], { requirePhoto: true });
    expect(errors).toEqual([]);
    expect(data).toMatchObject({
      categoryId: "cat_catering",
      itemName: "Chafing Dish",
      quantity: 8,
      rentalRate: 150,
      stagesIncluded: ["Buffet", "Live Counter"],
    });
  });
});

describe("Inventory import & CRUD service", () => {
  beforeEach(() => mockFs.reset());

  it("returns rows/errors/summary and blocks commit when any row is invalid", async () => {
    const csv = [
      HEADER,
      VALID_CSV_ROW,
      csvRow({ categoryId: "cat_lighting", itemName: "Broken Row", unit: "pcs", quantity: 2, rateType: "rental", rentalRate: 100 }),
    ].join("\n");
    const result = await PartnerInventoryService.importRows("partner_user_1", {
      buffer: Buffer.from(csv, "utf8"),
      filename: "inv.csv",
      commit: true,
    });
    expect(result.summary).toMatchObject({
      total: 2,
      valid: 1,
      invalid: 1,
      imported: 0,
      committed: false,
    });
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0].row).toBe(3); // header row 1, valid row 2, invalid row 3
    expect(result.rows[0].valid).toBe(true);
    expect(result.rows[1].valid).toBe(false);
    expect(mockFs.all("partner_inventory")).toHaveLength(0);
  });

  it("commits valid rows and supports XLSX imports", async () => {
    const csv = `${HEADER}\n${VALID_CSV_ROW}\n`;
    const committed = await PartnerInventoryService.importRows("partner_user_1", {
      buffer: Buffer.from(csv, "utf8"),
      filename: "inv.csv",
      commit: true,
    });
    expect(committed.summary).toMatchObject({ total: 1, valid: 1, invalid: 0, imported: 1, committed: true });
    const saved = mockFs.all("partner_inventory");
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      partnerId: "partner_user_1",
      itemName: "LED Par Light 200W",
      source: "import",
    });

    // XLSX import with one good row + categoryId default.
    const ws = XLSX.utils.aoa_to_sheet([
      [...INVENTORY_COLUMNS],
      [
        "",
        "Banquet Chair",
        "Gold cushion",
        "pcs",
        50,
        "both",
        40,
        120,
        "per day / one-time",
        0,
        false,
        0,
        10,
        100,
        "10 min",
        "5 min",
        "Seating",
        "https://example.com/chair.jpg",
        "",
        "",
      ],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Inventory");
    const xlsxBuf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
    const xlsxResult = await PartnerInventoryService.importRows("partner_user_1", {
      buffer: xlsxBuf,
      filename: "stock.xlsx",
      format: "xlsx",
      commit: true,
      categoryId: "cat_seating",
    });
    expect(xlsxResult.summary).toMatchObject({ total: 1, valid: 1, invalid: 0, imported: 1, committed: true });
    expect(mockFs.all("partner_inventory")).toHaveLength(2);
    expect(mockFs.all("partner_inventory").some((i: any) => i.categoryId === "cat_seating" && i.itemName === "Banquet Chair")).toBe(true);
  });

  it("creates, lists, updates and deletes inventory with ownership checks", async () => {
    const created = await PartnerInventoryService.create("partner_user_1", {
      categoryId: "cat_lighting",
      itemName: "Moving Head Beam",
      unit: "pcs",
      quantity: 4,
      rateType: "rental",
      rentalRate: 1200,
      photoUrl: "https://example.com/beam.jpg",
    });
    const itemId = created.item.itemId;
    expect(itemId).toBeTruthy();

    const list = await PartnerInventoryService.list("partner_user_1");
    expect(list).toHaveLength(1);
    expect(list[0].itemName).toBe("Moving Head Beam");

    const updated = await PartnerInventoryService.update("partner_user_1", itemId, { rentalRate: 1500 });
    expect(updated.item.rentalRate).toBe(1500);

    await expect(
      PartnerInventoryService.update("other_partner", itemId, { rentalRate: 1 })
    ).rejects.toMatchObject({ status: 403 });
    await expect(PartnerInventoryService.remove("other_partner", itemId)).rejects.toMatchObject({ status: 403 });

    // Validation failure on create -> 400 with errors
    await expect(
      PartnerInventoryService.create("partner_user_1", { categoryId: "cat_lighting", itemName: "No Rate", unit: "pcs", quantity: 1 })
    ).rejects.toMatchObject({ status: 400 });

    const removed = await PartnerInventoryService.remove("partner_user_1", itemId);
    expect(removed.deleted).toBe(true);
    expect(await PartnerInventoryService.list("partner_user_1")).toHaveLength(0);
  });
});

describe("Partner inventory HTTP routes", () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json({ limit: "10mb" }));
    app.use("/api/partner", partnerRouter);
    server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    baseUrl = `http://127.0.0.1:${(server.address() as any).port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(() => {
    mockFs.reset();
    mockUser = { uid: "partner_user_1", role: "user" };
  });

  it("downloads CSV/XLSX templates", async () => {
    const csv = await axios.get(`${baseUrl}/api/partner/inventory/template?categoryId=cat_lighting&format=csv`, {
      headers: { Authorization: "Bearer x" },
      responseType: "text",
    });
    expect(csv.status).toBe(200);
    expect(String(csv.data).split(/\r?\n/)[0]).toBe(INVENTORY_COLUMNS.join(","));

    const xlsx = await axios.get(`${baseUrl}/api/partner/inventory/template?format=xlsx`, {
      headers: { Authorization: "Bearer x" },
      responseType: "arraybuffer",
    });
    expect(xlsx.status).toBe(200);
    expect(xlsx.headers["content-type"]).toContain("spreadsheetml");
    expect(Buffer.from(xlsx.data)[0]).toBe(0x50);

    const badFormat = await axios
      .get(`${baseUrl}/api/partner/inventory/template?format=pdf`, { headers: { Authorization: "Bearer x" } })
      .catch((e) => e);
    expect(badFormat.response.status).toBe(400);
  });

  it("imports CSV via JSON base64 and lists/serves inventory CRUD", async () => {
    const csv = `${HEADER}\r\n${VALID_CSV_ROW}\r\n`;
    const preview = await axios.post(
      `${baseUrl}/api/partner/inventory/import`,
      { base64: Buffer.from(csv, "utf8").toString("base64"), filename: "inv.csv", commit: false },
      { headers: { Authorization: "Bearer x" } }
    );
    expect(preview.status).toBe(200);
    expect(preview.data.summary).toMatchObject({ total: 1, valid: 1, invalid: 0, imported: 0, committed: false });
    expect(preview.data.rows).toHaveLength(1);
    expect(preview.data.errors).toEqual([]);

    const commitRes = await axios.post(
      `${baseUrl}/api/partner/inventory/import`,
      { base64: Buffer.from(csv, "utf8").toString("base64"), filename: "inv.csv", commit: true },
      { headers: { Authorization: "Bearer x" } }
    );
    expect(commitRes.data.summary).toMatchObject({ imported: 1, committed: true });

    const list = await axios.get(`${baseUrl}/api/partner/inventory`, { headers: { Authorization: "Bearer x" } });
    expect(list.data.items).toHaveLength(1);
    const itemId = list.data.items[0].itemId;

    const put = await axios.put(
      `${baseUrl}/api/partner/inventory/${itemId}`,
      { rentalRate: 300 },
      { headers: { Authorization: "Bearer x" } }
    );
    expect(put.data.item.rentalRate).toBe(300);

    const del = await axios.delete(`${baseUrl}/api/partner/inventory/${itemId}`, {
      headers: { Authorization: "Bearer x" },
    });
    expect(del.data.deleted).toBe(true);

    const missing = await axios
      .post(`${baseUrl}/api/partner/inventory/import`, { commit: true }, { headers: { Authorization: "Bearer x" } })
      .catch((e) => e);
    expect(missing.response.status).toBe(400);
  });
});
