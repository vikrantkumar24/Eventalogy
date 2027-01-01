/**
 * Work-order payment order creation (V3 — 1 Jan 2027).
 *
 * Payment timing gate: the client can pay a work order only after the vendor
 * accepts it (`accepted`) or an approved change updates it (`change_approved`).
 * The order amount is derived strictly from the accepted work order
 * (`acceptedQuoteTotal` + its client instalment schedule); the tier planning
 * fee is resolved from planning_fee_service and reported separately (billed to
 * the client separately, never deducted from the vendor's accepted quote).
 * `workOrderId` is stored on the payment order record + metadata.
 */

import { razorpayService } from "./razorpay_service";
import { getPlanningFee } from "./planning_fee_service";
import {
  isValidPaymentModel,
  normalizeStoredPaymentModel,
  resolveBookingPaymentSelection,
} from "./payment_models";
import {
  WorkOrderService,
  type WorkOrderRecord,
} from "./work_order_service";
import { cleanString, platformError } from "./platform_v2_common";

function roundMoney(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

export interface SelectedWorkOrderPayment {
  model: string | null;
  trancheKey: string | null;
  trancheLabel: string;
  amountInr: number;
}

function milestonePayableAmount(milestone: any, acceptedTotal: number, scheduleTotalRaw: unknown): number {
  const scheduleTotal = Number(scheduleTotalRaw);
  const consistent =
    !Number.isFinite(scheduleTotal) ||
    scheduleTotal <= 0 ||
    Math.abs(scheduleTotal - acceptedTotal) < 0.01;
  if (consistent) {
    const storedAmount = Number(milestone?.amount);
    if (Number.isFinite(storedAmount) && storedAmount > 0) return roundMoney(storedAmount);
  }
  const ratio = Number(milestone?.ratio);
  if (Number.isFinite(ratio) && ratio > 0) return roundMoney(acceptedTotal * ratio);
  const storedAmount = Number(milestone?.amount);
  if (Number.isFinite(storedAmount) && storedAmount > 0) return roundMoney(storedAmount);
  return 0;
}

/**
 * Pick the payable instalment from the accepted work order.
 * - Explicit paymentModel/milestoneTranche -> selected tranche of acceptedQuoteTotal.
 * - Otherwise -> next unpaid milestone in the stored paymentSchedule.
 * - No stored schedule -> full acceptedQuoteTotal.
 */
export function selectWorkOrderPayment(
  wo: WorkOrderRecord,
  options: { paymentModel?: unknown; milestoneTranche?: unknown } = {}
): SelectedWorkOrderPayment {
  const acceptedTotal = roundMoney(
    Number(wo.acceptedQuoteTotal) || Number(wo.quotedTotal) || 0
  );
  if (!(acceptedTotal > 0)) {
    throw platformError("Accepted work order has no payable total.", 409, "WORK_ORDER_NOT_PAYABLE");
  }
  const schedule = (wo.paymentSchedule || {}) as Record<string, any>;
  const scheduleModel = normalizeStoredPaymentModel(schedule.model);
  const milestones: Array<Record<string, any>> = Array.isArray(schedule.milestones)
    ? schedule.milestones.map((m: any) => ({ ...(m || {}) }))
    : [];
  const paidMilestones = milestones
    .filter((m) => String(m.status || "").toLowerCase() === "paid")
    .map((m) => String(m.key || ""));
  const findStored = (key: string) => milestones.find((m) => String(m.key || "") === key);
  const isPaid = (m: Record<string, any> | undefined) =>
    String(m?.status || "").toLowerCase() === "paid";

  const rawModel = typeof options.paymentModel === "string"
    ? options.paymentModel.trim()
    : options.paymentModel;
  const modelProvided = rawModel !== undefined && rawModel !== null && rawModel !== "";
  if (modelProvided && !isValidPaymentModel(rawModel)) {
    throw platformError(
      "Invalid paymentModel. Allowed values: 80_20, 30_50_20, 50_50, full_100.",
      400,
      "INVALID_PAYMENT_MODEL"
    );
  }
  const rawTranche = typeof options.milestoneTranche === "string"
    ? options.milestoneTranche.trim()
    : options.milestoneTranche;
  const trancheProvided = rawTranche !== undefined && rawTranche !== null && rawTranche !== "";
  if (trancheProvided && typeof rawTranche !== "string") {
    throw platformError("Invalid milestoneTranche.", 400, "INVALID_PAYMENT_SELECTION");
  }

  if (modelProvided) {
    const selection = resolveBookingPaymentSelection({
      paymentModel: String(rawModel),
      milestoneTranche: trancheProvided ? String(rawTranche) : undefined,
      bookingPaymentModel: scheduleModel,
      paidMilestones,
    });
    if (!selection.ok || !selection.tranche) {
      throw platformError(
        selection.error || "Invalid payment schedule selection.",
        400,
        "INVALID_PAYMENT_SELECTION"
      );
    }
    const stored = findStored(selection.tranche.key);
    if (stored && isPaid(stored)) {
      throw platformError(
        `Payment milestone '${selection.tranche.key}' is already paid.`,
        409,
        "WORK_ORDER_MILESTONE_PAID"
      );
    }
    const sameModel = Boolean(selection.model && scheduleModel && selection.model === scheduleModel);
    const amountInr = sameModel && stored
      ? milestonePayableAmount(stored, acceptedTotal, schedule.total)
      : roundMoney(acceptedTotal * selection.tranche.ratio);
    return {
      model: selection.model || String(rawModel),
      trancheKey: selection.tranche.key,
      trancheLabel: selection.tranche.label,
      amountInr,
    };
  }

  if (trancheProvided) {
    const key = String(rawTranche);
    const stored = findStored(key);
    if (stored) {
      if (isPaid(stored)) {
        throw platformError(
          `Payment milestone '${key}' is already paid.`,
          409,
          "WORK_ORDER_MILESTONE_PAID"
        );
      }
      return {
        model: scheduleModel || schedule.model || "30_50_20",
        trancheKey: key,
        trancheLabel: cleanString(stored.label, 120) || key,
        amountInr: milestonePayableAmount(stored, acceptedTotal, schedule.total),
      };
    }
    const selection = resolveBookingPaymentSelection({
      milestoneTranche: key,
      bookingPaymentModel: scheduleModel,
      paidMilestones,
    });
    if (!selection.ok || !selection.tranche) {
      throw platformError(
        selection.error || `Invalid milestoneTranche '${key}'.`,
        400,
        "INVALID_PAYMENT_SELECTION"
      );
    }
    return {
      model: selection.model || scheduleModel || null,
      trancheKey: selection.tranche.key,
      trancheLabel: selection.tranche.label,
      amountInr: roundMoney(acceptedTotal * selection.tranche.ratio),
    };
  }

  if (milestones.length > 0) {
    const next = milestones.find((m) => String(m.status || "").toLowerCase() !== "paid");
    if (!next) {
      throw platformError(
        "All payment milestones for this work order are already paid.",
        409,
        "WORK_ORDER_ALREADY_PAID"
      );
    }
    const amountInr = milestonePayableAmount(next, acceptedTotal, schedule.total);
    if (!(amountInr > 0)) {
      throw platformError(
        "Work order payment milestone has no payable amount.",
        409,
        "WORK_ORDER_NOT_PAYABLE"
      );
    }
    return {
      model: scheduleModel || schedule.model || null,
      trancheKey: String(next.key || "payment"),
      trancheLabel: cleanString(next.label, 120) || String(next.key || "Payment"),
      amountInr,
    };
  }

  // No stored schedule: the full accepted work-order total is payable.
  return {
    model: scheduleModel || "full_100",
    trancheKey: "full",
    trancheLabel: "100% Full Payment",
    amountInr: acceptedTotal,
  };
}

export interface WorkOrderPaymentOrderResult extends Record<string, any> {
  success: boolean;
  orderId: string;
  paymentId: string;
  amount: number;
  currency: string;
  isExisting?: boolean;
  workOrderId: string;
  paymentModel: string | null;
  milestoneTranche: string | null;
  acceptedQuoteTotal: number;
  planningFee: number;
  planningTier: string;
  threeDMode: string;
  planningFeeBilledSeparately: boolean;
}

/**
 * Create (or reuse an idempotent pending) Razorpay order for an accepted work
 * order. Rejects non-owners (403), missing work orders (404) and any status
 * other than `accepted` / `change_approved` (409 WORK_ORDER_NOT_ACCEPTED).
 */
export async function createWorkOrderPaymentOrder(
  user: { uid: string; role?: string },
  workOrderIdInput: string,
  body: Record<string, any> = {}
): Promise<WorkOrderPaymentOrderResult> {
  const workOrderId = cleanString(workOrderIdInput, 200);
  if (!workOrderId) {
    throw platformError("workOrderId is required.", 400, "WORK_ORDER_ID_REQUIRED");
  }
  const input = body && typeof body === "object" ? body : {};
  // Ownership + status gate (accepted / change_approved only).
  const wo = await WorkOrderService.getWorkOrderForPayment(user, workOrderId);
  const bodyEventId = cleanString(input.eventId, 200);
  if (bodyEventId && bodyEventId !== (wo.eventId || "")) {
    throw platformError("eventId does not match this work order.", 400, "WORK_ORDER_EVENT_MISMATCH");
  }
  const acceptedTotal = roundMoney(
    Number(wo.acceptedQuoteTotal) || Number(wo.quotedTotal) || 0
  );
  if (!(acceptedTotal > 0)) {
    throw platformError("Accepted work order has no payable total.", 409, "WORK_ORDER_NOT_PAYABLE");
  }

  const selected = selectWorkOrderPayment(wo, {
    paymentModel: input.paymentModel,
    milestoneTranche: input.milestoneTranche,
  });
  const amountInPaise = Math.round(selected.amountInr * 100);
  if (!Number.isFinite(amountInPaise) || amountInPaise < 100) {
    throw platformError("Payable amount must be at least ₹1.00.", 400, "INVALID_PAYABLE_AMOUNT");
  }

  const planning = await getPlanningFee(acceptedTotal);
  const shortId = wo.workOrderId.slice(0, 8);
  const purpose = `Work Order ${shortId} - ${selected.trancheLabel}`.slice(0, 120);
  const orderMetadata = {
    workOrderId: wo.workOrderId,
    ...(wo.eventId ? { eventId: wo.eventId } : {}),
    paymentModel: selected.model || undefined,
    milestoneTranche: selected.trancheKey || undefined,
    workOrderTotal: acceptedTotal,
    acceptedQuoteTotal: acceptedTotal,
    planningFee: planning.planningFee,
    planningTier: planning.tier,
    threeDMode: planning.threeDMode,
    planningFeeBilledSeparately: true,
  };

  const orderResult = await razorpayService.createOrder(
    user.uid,
    amountInPaise,
    purpose,
    orderMetadata
  );

  const scheduleMilestones = Array.isArray(wo.paymentSchedule?.milestones)
    ? wo.paymentSchedule!.milestones.map((m: any) => ({
        key: m.key,
        label: m.label,
        ratio: m.ratio,
        amount: m.amount,
        status: m.status,
      }))
    : [];

  return {
    success: true,
    ...orderResult,
    keyId: razorpayService.getPublicKeyId(),
    isTestMode: razorpayService.isUsingTestDouble(),
    workOrderId: wo.workOrderId,
    eventId: wo.eventId || null,
    paymentModel: selected.model,
    milestoneTranche: selected.trancheKey,
    acceptedQuoteTotal: acceptedTotal,
    paymentSchedule: {
      model: wo.paymentSchedule?.model || selected.model || "30_50_20",
      total: acceptedTotal,
      milestones: scheduleMilestones,
    },
    planningFee: planning.planningFee,
    planningTier: planning.tier,
    threeDMode: planning.threeDMode,
    planningFeeBilledSeparately: true,
  };
}
