/**
 * Canonical payment model definitions for Eventalogy checkout.
 *
 * Supported models: 80-20, 30-50-20, 50-50, 100% at once.
 * Legacy 25/50/25 tranche keys (deposit_25, pre_event_50, completion_25) remain
 * supported for bookings created before the four-model rollout.
 */

export type PaymentModelKey = "80_20" | "30_50_20" | "50_50" | "full_100";

export const LEGACY_PAYMENT_MODEL = "legacy_25_50_25" as const;
export type ResolvedPaymentModelKey = PaymentModelKey | typeof LEGACY_PAYMENT_MODEL;

export const DEFAULT_PAYMENT_MODEL: PaymentModelKey = "30_50_20";

export const PAYMENT_MODEL_KEYS: PaymentModelKey[] = [
  "80_20",
  "30_50_20",
  "50_50",
  "full_100",
];

export interface TrancheSpec {
  key: string;
  ratio: number;
  label: string;
  stageLabel: string;
}

export interface PaymentModelSpec {
  id: PaymentModelKey;
  label: string;
  description: string;
  tranches: TrancheSpec[];
}

export const PAYMENT_MODELS: PaymentModelSpec[] = [
  {
    id: "80_20",
    label: "80-20",
    description: "80% at booking, 20% on completion",
    tranches: [
      { key: "booking_80", ratio: 0.8, label: "80% Booking Payment", stageLabel: "Booking" },
      { key: "final_20", ratio: 0.2, label: "20% Completion Balance", stageLabel: "Completion" },
    ],
  },
  {
    id: "30_50_20",
    label: "30-50-20",
    description: "30% at booking, 50% before production, 20% on completion",
    tranches: [
      { key: "booking_30", ratio: 0.3, label: "30% Booking Deposit", stageLabel: "Booking" },
      { key: "production_50", ratio: 0.5, label: "50% Production Payment", stageLabel: "Production" },
      { key: "final_20", ratio: 0.2, label: "20% Completion Balance", stageLabel: "Completion" },
    ],
  },
  {
    id: "50_50",
    label: "50-50",
    description: "50% at booking, 50% on completion",
    tranches: [
      { key: "booking_50", ratio: 0.5, label: "50% Booking Payment", stageLabel: "Booking" },
      { key: "final_50", ratio: 0.5, label: "50% Completion Balance", stageLabel: "Completion" },
    ],
  },
  {
    id: "full_100",
    label: "100% at once",
    description: "Full amount paid once at checkout",
    tranches: [
      { key: "full", ratio: 1, label: "100% Full Payment", stageLabel: "Full payment" },
    ],
  },
];

export const LEGACY_TRANCHES: TrancheSpec[] = [
  { key: "deposit_25", ratio: 0.25, label: "25% Mobilization Deposit", stageLabel: "Booking" },
  { key: "pre_event_50", ratio: 0.5, label: "50% Pre-Event Payment", stageLabel: "Pre-event" },
  { key: "completion_25", ratio: 0.25, label: "25% Final Settlement", stageLabel: "Completion" },
];

export const PAYMENT_MODEL_SPECS: Record<PaymentModelKey, TrancheSpec[]> = PAYMENT_MODELS.reduce(
  (acc, model) => {
    acc[model.id] = model.tranches;
    return acc;
  },
  {} as Record<PaymentModelKey, TrancheSpec[]>
);

export const MODEL_REQUIRED_TRANCHES: Record<ResolvedPaymentModelKey, string[]> = {
  "80_20": PAYMENT_MODEL_SPECS["80_20"].map((t) => t.key),
  "30_50_20": PAYMENT_MODEL_SPECS["30_50_20"].map((t) => t.key),
  "50_50": PAYMENT_MODEL_SPECS["50_50"].map((t) => t.key),
  full_100: PAYMENT_MODEL_SPECS.full_100.map((t) => t.key),
  [LEGACY_PAYMENT_MODEL]: LEGACY_TRANCHES.map((t) => t.key),
};

export function isValidPaymentModel(value: unknown): value is PaymentModelKey {
  return typeof value === "string" && (PAYMENT_MODEL_KEYS as string[]).includes(value);
}

export function normalizeStoredPaymentModel(value: unknown): ResolvedPaymentModelKey | undefined {
  if (value === LEGACY_PAYMENT_MODEL) return LEGACY_PAYMENT_MODEL;
  if (isValidPaymentModel(value)) return value;
  return undefined;
}

export function isLegacyTrancheKey(key: unknown): boolean {
  return typeof key === "string" && LEGACY_TRANCHES.some((t) => t.key === key);
}

export function getTranchesForModel(model: ResolvedPaymentModelKey): TrancheSpec[] {
  if (model === LEGACY_PAYMENT_MODEL) return LEGACY_TRANCHES;
  return PAYMENT_MODEL_SPECS[model] || [];
}

export function findTrancheSpec(
  model: ResolvedPaymentModelKey,
  trancheKey: string
): TrancheSpec | undefined {
  return getTranchesForModel(model).find((t) => t.key === trancheKey);
}

export function getRequiredTrancheKeys(model: ResolvedPaymentModelKey): string[] {
  return MODEL_REQUIRED_TRANCHES[model] || [];
}

export function findModelsForTranche(trancheKey: string): ResolvedPaymentModelKey[] {
  if (isLegacyTrancheKey(trancheKey)) return [LEGACY_PAYMENT_MODEL];
  return PAYMENT_MODEL_KEYS.filter((model) =>
    PAYMENT_MODEL_SPECS[model].some((t) => t.key === trancheKey)
  );
}

/**
 * Infer which payment model a tranche key belongs to. Some keys (like final_20)
 * are shared across models, so a preferred/stored model and already-paid
 * milestones are used to disambiguate.
 */
export function inferModelForTranche(
  trancheKey: string,
  preferredModel?: unknown,
  paidMilestones: string[] = []
): ResolvedPaymentModelKey | undefined {
  const candidates = findModelsForTranche(trancheKey);
  if (candidates.length === 0) return undefined;
  if (candidates.length === 1) return candidates[0];

  const preferred = normalizeStoredPaymentModel(preferredModel);
  if (preferred && candidates.includes(preferred)) return preferred;

  const paid = new Set(paidMilestones.map(String));
  const hinted = candidates.find((model) =>
    getRequiredTrancheKeys(model).some((key) => key !== trancheKey && paid.has(key))
  );
  if (hinted) return hinted;

  if (candidates.includes(DEFAULT_PAYMENT_MODEL)) return DEFAULT_PAYMENT_MODEL;
  return candidates[0];
}

export interface PaymentSelectionInput {
  paymentModel?: unknown;
  milestoneTranche?: unknown;
  bookingPaymentModel?: unknown;
  paidMilestones?: string[];
}

export interface PaymentSelectionResult {
  ok: boolean;
  error?: string;
  /**
   * Resolved model. Undefined only for the backwards-compatible legacy API
   * call that omits both paymentModel and milestoneTranche on a plain booking
   * with no stored schedule: that call pays the full booking total at once.
   */
  model?: ResolvedPaymentModelKey;
  tranche?: TrancheSpec;
}

function pickNextUnpaidTranche(
  model: ResolvedPaymentModelKey,
  paidMilestones: string[]
): TrancheSpec | undefined {
  const paid = new Set(paidMilestones.map(String));
  const tranches = getTranchesForModel(model);
  return tranches.find((t) => !paid.has(t.key)) || tranches[tranches.length - 1];
}

export function resolveBookingPaymentSelection(
  input: PaymentSelectionInput
): PaymentSelectionResult {
  const rawModel =
    typeof input.paymentModel === "string" ? input.paymentModel.trim() : input.paymentModel;
  const explicitModelProvided = rawModel !== undefined && rawModel !== null && rawModel !== "";
  const rawTranche =
    typeof input.milestoneTranche === "string"
      ? input.milestoneTranche.trim()
      : input.milestoneTranche;
  const explicitTrancheProvided = rawTranche !== undefined && rawTranche !== null && rawTranche !== "";
  const paidMilestones = Array.isArray(input.paidMilestones)
    ? input.paidMilestones.map(String)
    : [];

  if (explicitModelProvided && !isValidPaymentModel(rawModel)) {
    return {
      ok: false,
      error: "Invalid paymentModel. Allowed values: 80_20, 30_50_20, 50_50, full_100.",
    };
  }

  if (explicitTrancheProvided && typeof rawTranche !== "string") {
    return { ok: false, error: "Invalid milestoneTranche." };
  }

  const explicitModel = explicitModelProvided ? (rawModel as PaymentModelKey) : undefined;
  const explicitTranche = explicitTrancheProvided ? String(rawTranche) : undefined;

  if (explicitModel) {
    if (explicitTranche) {
      const trancheSpec = findTrancheSpec(explicitModel, explicitTranche);
      if (!trancheSpec) {
        return {
          ok: false,
          error: `Invalid milestoneTranche '${explicitTranche}' for paymentModel '${explicitModel}'.`,
        };
      }
      return { ok: true, model: explicitModel, tranche: trancheSpec };
    }

    const trancheSpec = pickNextUnpaidTranche(explicitModel, paidMilestones);
    return { ok: true, model: explicitModel, tranche: trancheSpec };
  }

  if (explicitTranche) {
    if (isLegacyTrancheKey(explicitTranche)) {
      const trancheSpec = findTrancheSpec(LEGACY_PAYMENT_MODEL, explicitTranche);
      if (!trancheSpec) {
        return { ok: false, error: `Invalid milestoneTranche '${explicitTranche}'.` };
      }
      return { ok: true, model: LEGACY_PAYMENT_MODEL, tranche: trancheSpec };
    }

    const inferredModel = inferModelForTranche(
      explicitTranche,
      input.bookingPaymentModel,
      paidMilestones
    );
    if (!inferredModel || inferredModel === LEGACY_PAYMENT_MODEL) {
      return { ok: false, error: `Invalid milestoneTranche '${explicitTranche}'.` };
    }
    const trancheSpec = findTrancheSpec(inferredModel, explicitTranche);
    if (!trancheSpec) {
      return { ok: false, error: `Invalid milestoneTranche '${explicitTranche}'.` };
    }
    return { ok: true, model: inferredModel, tranche: trancheSpec };
  }

  // Neither paymentModel nor milestoneTranche was sent.
  const storedModel = normalizeStoredPaymentModel(input.bookingPaymentModel);
  if (storedModel) {
    const trancheSpec = pickNextUnpaidTranche(storedModel, paidMilestones);
    return { ok: true, model: storedModel, tranche: trancheSpec };
  }

  const legacyPaid = paidMilestones.some((key) => isLegacyTrancheKey(key));
  if (legacyPaid) {
    const trancheSpec = pickNextUnpaidTranche(LEGACY_PAYMENT_MODEL, paidMilestones);
    return { ok: true, model: LEGACY_PAYMENT_MODEL, tranche: trancheSpec };
  }

  // Backwards-compatible default for old API callers: pay the full booking total.
  return {
    ok: true,
    model: undefined,
    tranche: { key: "full", ratio: 1, label: "Full Booking Payment", stageLabel: "Full payment" },
  };
}

export function computeTrancheAmountInPaise(baseAmountInPaise: number, ratio: number): number {
  return Math.max(100, Math.round(baseAmountInPaise * ratio));
}
