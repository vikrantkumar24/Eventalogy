import type { DesignPlan } from "./types";

export interface BudgetLineView {
  key: string;
  label: string;
  itemType: string;
  quantity: number;
  unit: string;
  unitPricePaise: number | null;
  lineTotalPaise: number | null;
  pricingStatus: string;
  isPriced: boolean;
}

export interface BudgetSummary {
  lines: BudgetLineView[];
  pricedLines: BudgetLineView[];
  unpricedLines: BudgetLineView[];
  pricedTotalPaise: number;
  pricedCount: number;
  unpricedCount: number;
  missingCatalogPriceCount: number;
  solverEstimateCount: number;
}

export function computeBudgetSummary(plan: DesignPlan | null): BudgetSummary {
  const rows = Array.isArray(plan?.bom) ? plan.bom : [];
  const lines: BudgetLineView[] = rows.map((b, index) => {
    const unitPricePaise =
      typeof b.unitPricePaise === "number" && Number.isFinite(b.unitPricePaise) ? b.unitPricePaise : null;
    const isPriced = unitPricePaise !== null;
    const lineTotalPaise = isPriced
      ? typeof b.lineTotalPaise === "number" && Number.isFinite(b.lineTotalPaise)
        ? b.lineTotalPaise
        : unitPricePaise * Math.max(0, Number(b.quantity) || 0)
      : null;
    return {
      key: `${b.itemType}|${b.label}|${b.equipmentId || index}`,
      label: b.label || b.itemType || "Item",
      itemType: b.itemType || "item",
      quantity: Number(b.quantity) || 0,
      unit: b.unit || "unit",
      unitPricePaise,
      lineTotalPaise,
      pricingStatus: b.pricingStatus || (isPriced ? "catalog_priced" : "missing_catalog_price"),
      isPriced,
    };
  });
  const pricedLines = lines.filter((l) => l.isPriced);
  const unpricedLines = lines.filter((l) => !l.isPriced);
  return {
    lines,
    pricedLines,
    unpricedLines,
    pricedTotalPaise: pricedLines.reduce((sum, l) => sum + (l.lineTotalPaise ?? 0), 0),
    pricedCount: pricedLines.length,
    unpricedCount: unpricedLines.length,
    missingCatalogPriceCount: unpricedLines.filter((l) => l.pricingStatus === "missing_catalog_price").length,
    solverEstimateCount: unpricedLines.filter((l) => l.pricingStatus === "solver_estimate_not_priced").length,
  };
}

export function formatInrFromPaise(paise: number | null | undefined): string {
  if (paise === null || paise === undefined || !Number.isFinite(paise)) return "Unpriced";
  const rupees = paise / 100;
  return `₹${Math.round(rupees).toLocaleString("en-IN")}`;
}

export function formatQuantity(line: BudgetLineView): string {
  const qty = Number.isFinite(line.quantity) ? line.quantity : 0;
  const rounded = qty % 1 === 0 ? String(qty) : qty.toFixed(2).replace(/\.?0+$/, "");
  return `${rounded} ${line.unit}`;
}

export function budgetSummaryReply(plan: DesignPlan | null): string {
  const summary = computeBudgetSummary(plan);
  if (summary.lines.length === 0) {
    return "There are no BOM lines in this plan yet. Verified catalog equipment you add will appear in the Budget tab with its real catalog price.";
  }
  const pricedText =
    summary.pricedCount > 0
      ? `${formatInrFromPaise(summary.pricedTotalPaise)} across ${summary.pricedCount} priced catalog line${summary.pricedCount === 1 ? "" : "s"}`
      : "no priced catalog lines yet";
  const unpricedText =
    summary.unpricedCount > 0
      ? `${summary.unpricedCount} item${summary.unpricedCount === 1 ? "" : "s"} still need a confirmed quote`
      : "no unpriced items";
  return `Preliminary BOM budget: ${pricedText}. ${unpricedText}. Open the Budget tab for the line-by-line breakdown. These are catalog prices from the saved plan — not a quotation.`;
}

export function unpricedItemsReply(plan: DesignPlan | null): string {
  const summary = computeBudgetSummary(plan);
  if (summary.lines.length === 0) return "There are no BOM lines in this plan yet.";
  if (summary.unpricedCount === 0) {
    return "All BOM lines in this plan are linked to catalog prices. Open the Budget tab to see the priced breakdown.";
  }
  const names = summary.unpricedLines.slice(0, 5).map((l) => `${l.label} (${formatQuantity(l)})`);
  const more = summary.unpricedCount > 5 ? ` and ${summary.unpricedCount - 5} more` : "";
  return `${summary.unpricedCount} item${summary.unpricedCount === 1 ? "" : "s"} need a confirmed quote: ${names.join(", ")}${more}. They are listed with the unpriced badge in the Budget tab — never counted as ₹0.`;
}
