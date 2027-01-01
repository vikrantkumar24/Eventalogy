/**
 * Client checkout + invoice helpers for Eventalogy packages.
 *
 * Amounts follow the backend contract:
 * - `packagePrice` and instalment milestones are in rupees (INR).
 * - `planningFee` is a separate one-time client fee (never deducted from vendor payouts).
 * - Planning fee tiers come from the backend planning-fee service (admin-configurable).
 */

export type PaymentModelKey = "30_50_20" | "80_20" | "50_50" | "full_100";
export type ThreeDMode = "none" | "optional" | "included";

export const DEFAULT_PAYMENT_MODEL: PaymentModelKey = "30_50_20";
export const PAYMENT_MODEL_ORDER: PaymentModelKey[] = ["30_50_20", "80_20", "50_50", "full_100"];

export function isPaymentModelKey(value: unknown): value is PaymentModelKey {
  return (
    value === "30_50_20" ||
    value === "80_20" ||
    value === "50_50" ||
    value === "full_100"
  );
}

export interface CheckoutPackage {
  id: string;
  name: string;
  description: string;
  summary?: string;
  price: number;
  discount: number;
  effectivePrice: number;
  servicesCount: number;
  inclusions?: string[];
  official?: boolean;
  planningFee?: number;
  planningTier?: string;
  threeDMode?: ThreeDMode;
}

export interface PaymentTrancheOption {
  key: string;
  ratio: number;
  percent: number;
  label: string;
  stage?: string;
}

export interface PaymentModelOption {
  id: string;
  label: string;
  description: string;
  tranches: PaymentTrancheOption[];
}

export interface PaymentModelsInfo {
  defaultPaymentModel: string;
  models: PaymentModelOption[];
  isTestMode: boolean;
  gatewayMode?: string;
}

export interface QuoteMilestone {
  key: string;
  label: string;
  ratio: number;
  percent: number;
  amount: number;
  status: string;
}

export interface CheckoutQuote {
  package: CheckoutPackage;
  packagePrice: number;
  currency: string;
  planningFee: number;
  planningTier: string;
  planningTierLabel?: string;
  threeDMode: ThreeDMode;
  eventValue: number | null;
  paymentModel: string;
  paymentSchedule: {
    model: string;
    total: number;
    milestones: QuoteMilestone[];
    note?: string;
  };
  totalPayable: number;
  planningFeeBilledSeparately: boolean;
}

export interface InvoiceMilestone {
  key: string;
  label: string;
  percent: number;
  amount: number;
  status: string;
  paidNow?: boolean;
}

export interface InvoiceClientDetails {
  name: string;
  email: string;
  phone?: string;
  address?: string;
}

export type InvoiceStatus = "pending" | "paid" | "verify_failed";

export interface CheckoutInvoice {
  invoiceNumber: string;
  orderId: string;
  paymentId: string;
  createdAt: string;
  client: InvoiceClientDetails;
  packageId: string;
  packageName: string;
  packageDescription?: string;
  packagePrice: number;
  eventValue?: number | null;
  planningFee: number;
  planningTier: string;
  planningTierLabel?: string;
  threeDMode: ThreeDMode;
  paymentModel: string;
  milestones: InvoiceMilestone[];
  payableNow: number;
  payableNowMilestoneKey?: string;
  payableNowMilestoneLabel?: string;
  totalPayable: number;
  currency: string;
  status: InvoiceStatus;
  statusMessage?: string;
  razorpayPaymentId?: string;
  verifiedAt?: string;
  isExisting?: boolean;
  isTestMode?: boolean;
  taxConfigured?: boolean;
  taxStatus?: string;
  taxNote?: string;
  taxAmount?: number | null;
}

export interface ExtractedTaxInfo {
  taxConfigured: boolean;
  taxStatus: string;
  taxNote: string;
  taxAmount: number | null;
}

/** Separate one-time planning-fee payment order (billed apart from package instalments). */
export interface PlanningFeeOrderRecord {
  orderId: string;
  paymentId: string;
  invoiceNumber: string;
  createdAt: string;
  amount: number;
  currency: string;
  eventValue?: number | null;
  tier: string;
  tierName?: string;
  tierLabel?: string;
  threeDMode: ThreeDMode;
  status: InvoiceStatus;
  statusMessage?: string;
  razorpayPaymentId?: string;
  verifiedAt?: string;
  isExisting?: boolean;
  isTestMode?: boolean;
  packageId?: string | null;
  packageName?: string | null;
  bookingId?: string | null;
  client?: InvoiceClientDetails;
  taxConfigured?: boolean;
  taxStatus?: string;
  taxNote?: string;
  taxAmount?: number | null;
}

/** Everything created in this browser tab's checkout session. */
export interface CheckoutReceipts {
  packageOrder: CheckoutInvoice | null;
  planningFeeOrder: PlanningFeeOrderRecord | null;
}

export interface RazorpaySuccessResponse {
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  razorpay_signature?: string;
}

export const DEFAULT_PAYMENT_MODELS: PaymentModelOption[] = [
  {
    id: "30_50_20",
    label: "30-50-20",
    description: "30% at booking, 50% before production, 20% on completion",
    tranches: [
      { key: "booking_30", ratio: 0.3, percent: 30, label: "30% Booking Deposit", stage: "Booking" },
      { key: "production_50", ratio: 0.5, percent: 50, label: "50% Production Payment", stage: "Production" },
      { key: "final_20", ratio: 0.2, percent: 20, label: "20% Completion Balance", stage: "Completion" },
    ],
  },
  {
    id: "80_20",
    label: "80-20",
    description: "80% at booking, 20% on completion",
    tranches: [
      { key: "booking_80", ratio: 0.8, percent: 80, label: "80% Booking Payment", stage: "Booking" },
      { key: "final_20", ratio: 0.2, percent: 20, label: "20% Completion Balance", stage: "Completion" },
    ],
  },
  {
    id: "50_50",
    label: "50-50",
    description: "50% at booking, 50% on completion",
    tranches: [
      { key: "booking_50", ratio: 0.5, percent: 50, label: "50% Booking Payment", stage: "Booking" },
      { key: "final_50", ratio: 0.5, percent: 50, label: "50% Completion Balance", stage: "Completion" },
    ],
  },
  {
    id: "full_100",
    label: "100% at once",
    description: "Full amount paid once at checkout",
    tranches: [{ key: "full", ratio: 1, percent: 100, label: "100% Full Payment", stage: "Full payment" }],
  },
];

function toText(value: unknown, fallback = ""): string {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return fallback;
}

function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value.replace(/[₹,\s]/g, ""));
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function normalizeThreeDMode(value: unknown): ThreeDMode {
  return value === "optional" || value === "included" ? value : "none";
}

export function formatInr(value: unknown): string {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return "—";
  const hasPaise = Math.abs(num % 1) > 0.004;
  return `₹${num.toLocaleString("en-IN", {
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function parseEventValueInput(raw: string): number | null {
  const cleaned = String(raw || "").replace(/[₹,\s]/g, "");
  if (!cleaned) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function tierShortLabel(tier?: string | null): string {
  const key = String(tier || "").toLowerCase();
  if (key === "tier_1") return "Tier 1";
  if (key === "tier_2") return "Tier 2";
  if (key === "tier_3") return "Tier 3";
  return tier ? String(tier) : "Planning fee tier";
}

export function tierBandLabel(tier?: string | null): string {
  const key = String(tier || "").toLowerCase();
  if (key === "tier_1") return "Event value under ₹2,00,000";
  if (key === "tier_2") return "Event value ₹2,00,000 – under ₹5,00,000";
  if (key === "tier_3") return "Event value ₹5,00,000 and above";
  return "";
}

export function threeDModeLabel(mode?: string | null): string {
  const key = String(mode || "").toLowerCase();
  if (key === "included") return "3D mode: included";
  if (key === "optional") return "3D mode: optional";
  if (key === "none") return "3D mode: none";
  return "3D mode: not specified";
}

export function paymentModelLabel(
  modelId: string | null | undefined,
  models: PaymentModelOption[] = []
): string {
  const found = models.find((model) => model.id === modelId);
  if (found) return found.label;
  switch (modelId) {
    case "80_20":
      return "80-20";
    case "30_50_20":
      return "30-50-20";
    case "50_50":
      return "50-50";
    case "full_100":
      return "100% at once";
    default:
      return modelId ? String(modelId) : "Payment plan";
  }
}

function normalizePaymentModel(raw: any): PaymentModelOption | null {
  if (!raw || typeof raw !== "object") return null;
  const id = toText(raw.id);
  if (!id) return null;
  const tranchesRaw = Array.isArray(raw.tranches) ? raw.tranches : [];
  const tranches: PaymentTrancheOption[] = tranchesRaw
    .map((tranche: any) => {
      const key = toText(tranche?.key);
      if (!key) return null;
      const ratio = toNumber(tranche?.ratio);
      return {
        key,
        ratio,
        percent: Math.round(toNumber(tranche?.percent, ratio * 100)),
        label: toText(tranche?.label, key),
        stage: tranche?.stage ? String(tranche.stage) : undefined,
      };
    })
    .filter((tranche: PaymentTrancheOption | null): tranche is PaymentTrancheOption => Boolean(tranche));
  return {
    id,
    label: toText(raw.label, id),
    description: toText(raw.description),
    tranches,
  };
}

export function normalizeCheckoutPackage(raw: any): CheckoutPackage | null {
  if (!raw || typeof raw !== "object") return null;
  const id = toText(raw.id ?? raw.packageId);
  if (!id) return null;
  const price = toNumber(raw.price);
  const discount = toNumber(raw.discount);
  const effectiveRaw = Number(raw.effectivePrice);
  const effectivePrice =
    Number.isFinite(effectiveRaw) && effectiveRaw > 0
      ? effectiveRaw
      : Math.max(0, price - discount);
  const inclusionsRaw = Array.isArray(raw.inclusions)
    ? raw.inclusions
    : Array.isArray(raw.benefits)
      ? raw.benefits
      : [];
  const planningFeeRaw = Number(raw.planningFee);
  return {
    id,
    name: toText(raw.name, "Event package"),
    description: toText(raw.description ?? raw.summary),
    summary: toText(raw.summary),
    price,
    discount,
    effectivePrice,
    servicesCount: Math.round(toNumber(raw.servicesCount)),
    inclusions: inclusionsRaw.map(String).filter(Boolean),
    official: raw.official === true,
    planningFee: Number.isFinite(planningFeeRaw) ? planningFeeRaw : undefined,
    planningTier: raw.planningTier ? String(raw.planningTier) : undefined,
    threeDMode: raw.threeDMode ? normalizeThreeDMode(raw.threeDMode) : undefined,
  };
}

export function normalizeCheckoutQuote(raw: any): CheckoutQuote {
  const pkg = normalizeCheckoutPackage(raw?.package);
  if (!pkg) throw new Error("Checkout quote did not include a valid package.");
  const packagePrice = toNumber(raw?.packagePrice, pkg.effectivePrice);
  const planningFee = toNumber(raw?.planningFee);
  const planningTier = toText(raw?.planningTier, pkg.planningTier || "tier_1");
  const scheduleRaw = raw?.paymentSchedule && typeof raw.paymentSchedule === "object" ? raw.paymentSchedule : {};
  const milestonesRaw = Array.isArray(scheduleRaw.milestones) ? scheduleRaw.milestones : [];
  const milestones: QuoteMilestone[] = milestonesRaw
    .map((milestone: any) => {
      const key = toText(milestone?.key);
      if (!key) return null;
      const ratio = toNumber(milestone?.ratio);
      return {
        key,
        label: toText(milestone?.label, key),
        ratio,
        percent: Math.round(toNumber(milestone?.percent, ratio * 100)),
        amount: toNumber(milestone?.amount),
        status: toText(milestone?.status, "pending"),
      };
    })
    .filter((milestone: QuoteMilestone | null): milestone is QuoteMilestone => Boolean(milestone));
  const totalRaw = Number(raw?.totalPayable);
  const totalPayable =
    Number.isFinite(totalRaw) && totalRaw > 0 ? totalRaw : packagePrice + planningFee;
  const eventValueRaw = raw?.eventValue;
  const eventValue =
    eventValueRaw === null || eventValueRaw === undefined
      ? null
      : Number.isFinite(Number(eventValueRaw)) && Number(eventValueRaw) > 0
        ? Number(eventValueRaw)
        : null;
  return {
    package: pkg,
    packagePrice,
    currency: toText(raw?.currency, "INR"),
    planningFee,
    planningTier,
    planningTierLabel: raw?.planningTierLabel ? String(raw.planningTierLabel) : undefined,
    threeDMode: normalizeThreeDMode(raw?.threeDMode ?? pkg.threeDMode),
    eventValue,
    paymentModel: toText(raw?.paymentModel ?? scheduleRaw.model, DEFAULT_PAYMENT_MODEL),
    paymentSchedule: {
      model: toText(scheduleRaw.model ?? raw?.paymentModel, DEFAULT_PAYMENT_MODEL),
      total: toNumber(scheduleRaw.total, packagePrice),
      milestones,
      note: typeof scheduleRaw.note === "string" ? scheduleRaw.note : undefined,
    },
    totalPayable,
    planningFeeBilledSeparately: raw?.planningFeeBilledSeparately !== false,
  };
}

export async function fetchCheckoutPackages(): Promise<CheckoutPackage[]> {
  const res = await fetch("/api/checkout/packages", {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) {
    throw new Error(toText(data?.error ?? data?.message, "Could not load packages."));
  }
  const raw = Array.isArray(data.packages) ? data.packages : [];
  return raw
    .map(normalizeCheckoutPackage)
    .filter((pkg: CheckoutPackage | null): pkg is CheckoutPackage => Boolean(pkg));
}

/** Fallback used only if the public packages endpoint is unavailable on the live API. */
export async function fetchCatalogPackagesFallback(): Promise<CheckoutPackage[]> {
  const res = await fetch("/api/catalog?tab=all&limit=12", {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) {
    throw new Error(toText(data?.error ?? data?.message, "Could not load packages."));
  }
  const raw = Array.isArray(data.packages) ? data.packages : [];
  return raw
    .map(normalizeCheckoutPackage)
    .filter((pkg: CheckoutPackage | null): pkg is CheckoutPackage => Boolean(pkg && pkg.effectivePrice > 0));
}

export async function fetchPaymentModels(): Promise<PaymentModelsInfo> {
  const res = await fetch("/api/checkout/models", {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) {
    throw new Error(toText(data?.error ?? data?.message, "Could not load payment plans."));
  }
  const rawModels = Array.isArray(data.models) ? data.models : [];
  const models = rawModels
    .map(normalizePaymentModel)
    .filter((model: PaymentModelOption | null): model is PaymentModelOption => Boolean(model));
  const sorted = [...models].sort((a, b) => {
    const aIndex = PAYMENT_MODEL_ORDER.indexOf(a.id as PaymentModelKey);
    const bIndex = PAYMENT_MODEL_ORDER.indexOf(b.id as PaymentModelKey);
    return (aIndex === -1 ? 99 : aIndex) - (bIndex === -1 ? 99 : bIndex);
  });
  return {
    defaultPaymentModel: toText(data.defaultPaymentModel, DEFAULT_PAYMENT_MODEL),
    models: sorted.length > 0 ? sorted : DEFAULT_PAYMENT_MODELS,
    isTestMode: data.isTestMode === true,
    gatewayMode: data.gatewayMode ? String(data.gatewayMode) : undefined,
  };
}

export async function fetchCheckoutQuote(params: {
  packageId: string;
  eventValue?: number;
  paymentModel?: string;
}): Promise<CheckoutQuote> {
  const search = new URLSearchParams();
  search.set("packageId", params.packageId);
  if (typeof params.eventValue === "number" && Number.isFinite(params.eventValue) && params.eventValue > 0) {
    search.set("eventValue", String(Math.round(params.eventValue)));
  }
  if (params.paymentModel) search.set("paymentModel", params.paymentModel);
  const res = await fetch(`/api/checkout/checkout-quote?${search.toString()}`, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) {
    throw new Error(toText(data?.error ?? data?.message, "Could not load the checkout quote."));
  }
  return normalizeCheckoutQuote(data);
}

type RazorpayConstructor = new (options: Record<string, unknown>) => {
  open: () => void;
  on?: (event: string, handler: (payload: any) => void) => void;
};

export function getRazorpayConstructor(): RazorpayConstructor | null {
  if (typeof window === "undefined") return null;
  const ctor = (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay;
  return typeof ctor === "function" ? ctor : null;
}

let razorpayScriptPromise: Promise<boolean> | null = null;

export function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (getRazorpayConstructor()) return Promise.resolve(true);
  if (razorpayScriptPromise) return razorpayScriptPromise;
  razorpayScriptPromise = new Promise<boolean>((resolve) => {
    let settled = false;
    const script = document.createElement("script");
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      const loaded = ok && Boolean(getRazorpayConstructor());
      if (!loaded) razorpayScriptPromise = null;
      resolve(loaded);
    };
    const timer = window.setTimeout(() => finish(false), 12000);
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.dataset.eventalogyRazorpay = "true";
    script.onload = () => finish(true);
    script.onerror = () => finish(false);
    document.head.appendChild(script);
  });
  return razorpayScriptPromise;
}

export const INVOICE_STORAGE_KEY = "eventalogy:checkoutInvoice:v1";
export const RECEIPTS_STORAGE_KEY = "eventalogy:checkoutReceipts:v2";

export function emptyCheckoutReceipts(): CheckoutReceipts {
  return { packageOrder: null, planningFeeOrder: null };
}

export function loadCheckoutReceipts(): CheckoutReceipts {
  try {
    if (typeof window === "undefined") return emptyCheckoutReceipts();
    const raw = window.sessionStorage.getItem(RECEIPTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const receipts = emptyCheckoutReceipts();
      if (parsed && typeof parsed === "object") {
        if (parsed.packageOrder && typeof parsed.packageOrder === "object" && parsed.packageOrder.orderId) {
          receipts.packageOrder = parsed.packageOrder as CheckoutInvoice;
        }
        if (
          parsed.planningFeeOrder &&
          typeof parsed.planningFeeOrder === "object" &&
          (parsed.planningFeeOrder.orderId || parsed.planningFeeOrder.paymentId)
        ) {
          receipts.planningFeeOrder = parsed.planningFeeOrder as PlanningFeeOrderRecord;
        }
      }
      return receipts;
    }
    // Backward compatibility with the earlier v1 single-invoice session key.
    const legacyRaw = window.sessionStorage.getItem(INVOICE_STORAGE_KEY);
    if (!legacyRaw) return emptyCheckoutReceipts();
    const legacy = JSON.parse(legacyRaw);
    if (legacy && typeof legacy === "object" && legacy.orderId) {
      return { packageOrder: legacy as CheckoutInvoice, planningFeeOrder: null };
    }
    return emptyCheckoutReceipts();
  } catch {
    return emptyCheckoutReceipts();
  }
}

export function saveCheckoutReceipts(receipts: CheckoutReceipts): void {
  try {
    if (typeof window === "undefined") return;
    window.sessionStorage.setItem(RECEIPTS_STORAGE_KEY, JSON.stringify(receipts));
  } catch {
    // Storage can be blocked in private browsing; the inline invoice still works.
  }
}

/**
 * Backend order responses expose tax fields as `tax` object + `taxStatus` /
 * `taxNote`. Never invent a GST amount when the server reports not_configured.
 */
export function extractTaxInfo(raw: any): ExtractedTaxInfo {
  const tax = raw?.tax && typeof raw.tax === "object" ? raw.tax : {};
  const taxStatusRaw = tax.taxStatus ?? raw?.taxStatus;
  const taxNoteRaw = tax.taxNote ?? tax.note ?? raw?.taxNote;
  const gstRaw = tax.gstAmount;
  const taxAmount = typeof gstRaw === "number" && Number.isFinite(gstRaw) ? gstRaw : null;
  const taxStatus =
    typeof taxStatusRaw === "string" && taxStatusRaw.trim()
      ? taxStatusRaw.trim()
      : "not_configured";
  const configured =
    tax.configured === true ||
    (taxAmount !== null && taxStatus !== "not_configured");
  return {
    taxConfigured: configured,
    taxStatus,
    taxNote:
      typeof taxNoteRaw === "string" && taxNoteRaw.trim()
        ? taxNoteRaw.trim()
        : "GST/tax not configured",
    taxAmount,
  };
}

export function normalizeIsoDate(value: unknown, fallbackIso: string): string {
  if (typeof value === "string" && value.trim()) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }
  return fallbackIso;
}

export function buildInvoiceNumber(
  orderId: string,
  paymentId: string,
  date: Date = new Date()
): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const source = `${paymentId || orderId || "order"}`.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  const suffix = source.slice(-6) || "000000";
  return `EV-${year}${month}${day}-${suffix}`;
}
