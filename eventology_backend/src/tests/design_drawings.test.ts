/**
 * Phase 5D tests for polished engineering drawings: title blocks, dimensions,
 * elevations and isometric views in SVG / PNG / PDF / DXF.
 */

import sharp from "sharp";
import { DesignPlan } from "../services/design/design_types";
import { normalizeCustomSpaces } from "../services/design/design_room_geometry";
import { generateDesignPlan } from "../services/design/design_planner";
import {
  renderDesignDxf,
  renderDesignPdf,
  renderDesignPng,
} from "../services/design/design_exporters";
import { renderDesignSvg2d, renderDesignSvg3d } from "../services/design/design_renderer";

describe("Engineering drawings polish (Phase 5D)", () => {
  const basePlan = generateDesignPlan({
    eventTitle: "Engineering Drawings QA",
    eventType: "wedding",
    guestCount: 80,
    layoutMode: "banquet",
    room: { widthM: 22, lengthM: 16, ceilingHeightM: 5.5 },
  });

  it("2D SVG includes sheet border, engineering dimensions, isometric inset and gridded title block", () => {
    const svg = renderDesignSvg2d(basePlan);
    expect(svg).toContain("DWG A-101");
    expect(svg).toContain("TOP FLOOR PLAN");
    expect(svg).toContain("ISOMETRIC PREVIEW");
    expect(svg).toContain('data-iso-preview="true"');
    expect(svg).toContain("EVENTALOGY · PRELIMINARY DRAWING");
    expect(svg).toContain("PROJECT");
    expect(svg).toContain("STATUS");
    expect(svg).toContain("Scale bar");
    expect(svg).toContain("Room width 22m");
    expect(svg).toContain("Room length 16m");
    expect(svg).toContain("PRELIMINARY");
    expect(renderDesignSvg2d(basePlan)).toBe(svg);
  });

  it("standalone isometric SVG has engineering border and drawing number", () => {
    const svg3d = renderDesignSvg3d(basePlan);
    expect(svg3d).toContain("DWG A-301");
    expect(svg3d).toContain("PRELIMINARY");
    expect(svg3d).toContain("MAIN STAGE");
  });

  it("PNG export stays valid and rasterises the expanded engineering sheet", async () => {
    const png = await renderDesignPng(basePlan);
    expect(png.subarray(1, 4).toString("ascii")).toBe("PNG");
    const meta = await sharp(png).metadata();
    expect(meta.width).toBe(2200);
    expect(meta.height).toBeGreaterThan(1200);
  });

  it("PDF pack includes floorplan and views sheets with elevation/isometric content", async () => {
    const pdf = await renderDesignPdf(basePlan);
    expect(pdf.subarray(0, 4).toString("ascii")).toBe("%PDF");
    expect(pdf.length).toBeGreaterThan(20_000);
    // PDFKit writes page objects in clear text.
    const text = pdf.toString("latin1");
    expect((text.match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBe(5);
  });

  it("keeps the engineering sheet layout valid for a small room", () => {
    const small = generateDesignPlan({
      eventTitle: "Small room QA",
      eventType: "birthday_party",
      guestCount: 10,
      room: { widthM: 4, lengthM: 4, ceilingHeightM: 3.2 },
    });
    const svg = renderDesignSvg2d(small);
    expect(svg).toContain("DWG A-101");
    expect(svg).not.toMatch(/width="-"/);
    expect(svg).toContain("data-iso-preview");
  });

  it("DXF includes dimensions, isometric wireframe, title block and supporting layers", () => {
    const dxf = renderDesignDxf(basePlan);
    expect(dxf).toContain("AC1009");
    expect(dxf).toContain("OVERALL WIDTH 22 m");
    expect(dxf).toContain("OVERALL LENGTH 16 m");
    expect(dxf).toContain("ISOMETRIC VIEW");
    expect(dxf).toContain("DWG A-101");
    expect(dxf).toContain("TOP FLOOR PLAN");
    expect(dxf).toContain("PRELIMINARY");
    expect(dxf).toContain("\r\nISO\r\n");
    expect(dxf).toContain("\r\nDIM\r\n");
    expect(dxf).toContain("\r\nTITLE\r\n");
    expect(dxf.trimEnd().endsWith("EOF")).toBe(true);
  });

  it("custom multi-space outline renders into the engineering sheet and isometric inset", () => {
    const spaces = normalizeCustomSpaces(
      [
        { label: "Main hall", kind: "indoor", points: [{ x: 0, y: 0 }, { x: 12, y: 0 }, { x: 12, y: 12 }, { x: 0, y: 12 }] },
        { label: "Garden lawn", kind: "outdoor", points: [{ x: 13, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 12 }, { x: 13, y: 12 }] },
      ],
      20,
      12
    );
    const plan: DesignPlan = {
      ...basePlan,
      room: { ...basePlan.room, widthM: 20, lengthM: 12, shape: "custom", spaces, areaM2: 228 },
    };
    const svg = renderDesignSvg2d(plan);
    expect(svg).toContain("Main hall");
    expect(svg).toContain("Garden lawn (outdoor)");
    expect(svg).toContain('data-iso-preview="true"');
    const dxf = renderDesignDxf(plan);
    expect(dxf).toContain("Custom outline (2 spaces)");
    expect(dxf).toContain("ISOMETRIC VIEW");
  });
});
