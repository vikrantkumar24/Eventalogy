/**
 * Planning party paid-plan entitlement resolver (V3 — 1 Jan 2027).
 *
 * One paid event plan includes up to 6 collaborators (owner + 5). Parties
 * without a paid/captured/confirmed payment are limited to 2 (owner + 1).
 *
 * Paid status is derived ONLY from server-side Firestore records (never from a
 * client-supplied flag):
 *   1. Linked event (`events/{eventId}`) paid flags/status.
 *   2. Event-linked `payments`, `bookings`, `payment_orders` records.
 *   3. Owner-linked `payments`, `bookings`, `payment_orders` records (matched
 *      by any of `userId`/`customerId`/`ownerId`/`uid`/`clientId`), which also
 *      covers legacy records that lack an eventId.
 *
 * Tolerant of legacy field shapes: `paymentStatus` / `status` / `paid` /
 * `captured` flags / `paidAt` / `paidMilestones` / `amountPaid` are all read.
 * Ownership is checked whenever a record carries owner fields, so attaching
 * another user's paid eventId cannot unlock a party.
 */

import { db } from "../config/firebase";
import { asRecord, cleanString } from "./platform_v2_common";

export const PAID_PARTY_MAX_MEMBERS = 6;
export const UNPAID_PARTY_MAX_MEMBERS = 2;

export type PartyEntitlementSource =
  | "event"
  | "payment"
  | "booking"
  | "payment_order"
  | "none";

export interface PartyEntitlementResult {
  planPaid: boolean;
  maxMembers: number;
  seatLimit: number;
  source: PartyEntitlementSource;
}

/** Payment/order statuses that mean money was actually captured or confirmed. */
const PAID_STATUSES = new Set([
  "paid",
  "captured",
  "confirmed",
  "completed",
  "complete",
  "success",
  "succeeded",
  "settled",
  "partial", // at least one captured instalment (booking/event paymentStatus)
]);

const NEGATIVE_STATUSES = new Set([
  "unpaid",
  "pending",
  "created",
  "failed",
  "cancelled",
  "canceled",
  "refunded",
  "expired",
  "void",
  "voided",
]);

const OWNER_FIELDS = ["userId", "customerId", "ownerId", "uid", "clientId"];

function normalizedStatus(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function positiveNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value.replace(/,/g, "").trim());
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

function ownersOf(data: Record<string, any>): string[] {
  const out: string[] = [];
  for (const field of OWNER_FIELDS) {
    const value = data?.[field];
    if (typeof value === "string" && value.trim()) out.push(value.trim());
  }
  return out;
}

function eventIdOf(data: Record<string, any>): string {
  return (
    cleanString(data?.eventId, 200) ||
    cleanString(data?.event?.id, 200) ||
    cleanString(data?.metadata?.eventId, 200)
  );
}

function hasPaidFlag(data: Record<string, any>, flags: string[]): boolean {
  return flags.some((flag) => data?.[flag] === true);
}

function hasPositivePaidAmount(data: Record<string, any>): boolean {
  const fields = [
    "amountPaid",
    "paidAmount",
    "amountPaidInPaise",
    "paidAmountInPaise",
    "capturedAmount",
  ];
  return fields.some((field) => positiveNumber(data?.[field]) > 0);
}

function hasPaidMilestones(data: Record<string, any>): boolean {
  return Array.isArray(data?.paidMilestones) && data.paidMilestones.length > 0;
}

function statusListPaid(data: Record<string, any>, fields: string[]): boolean {
  for (const field of fields) {
    const status = normalizedStatus(data?.[field]);
    if (!status || NEGATIVE_STATUSES.has(status)) continue;
    if (PAID_STATUSES.has(status)) return true;
  }
  return false;
}

export function paymentRecordLooksPaid(raw: unknown): boolean {
  const data = asRecord(raw);
  if (statusListPaid(data, ["status", "paymentStatus", "paymentState", "state"])) return true;
  if (hasPaidFlag(data, ["captured", "paid", "paymentCaptured", "paymentVerified", "success"])) {
    return true;
  }
  // A paidAt timestamp without a failed/refunded status is treated as captured.
  const status = normalizedStatus(data.status || data.paymentStatus);
  if (data.paidAt && !NEGATIVE_STATUSES.has(status)) return true;
  return false;
}

export function bookingRecordLooksPaid(raw: unknown): boolean {
  const data = asRecord(raw);
  // Booking lifecycle status "confirmed" does NOT imply payment; only explicit
  // payment fields/statuses or paid milestones count.
  if (statusListPaid(data, ["paymentStatus", "paymentState"])) return true;
  if (hasPaidFlag(data, ["paid", "isPaid", "paymentCaptured", "paymentVerified"])) return true;
  if (hasPositivePaidAmount(data) || hasPaidMilestones(data)) return true;
  const status = normalizedStatus(data.status);
  if (status === "paid") return true;
  return false;
}

export function eventRecordLooksPaid(raw: unknown): boolean {
  const data = asRecord(raw);
  if (statusListPaid(data, ["paymentStatus", "paymentState", "payment_status", "planStatus"])) {
    return true;
  }
  if (
    hasPaidFlag(data, [
      "paid",
      "isPaid",
      "planPaid",
      "paymentCaptured",
      "paymentVerified",
      "paymentConfirmed",
    ])
  ) {
    return true;
  }
  if (hasPositivePaidAmount(data) || hasPaidMilestones(data)) return true;
  return false;
}

export function paymentOrderRecordLooksPaid(raw: unknown): boolean {
  const data = asRecord(raw);
  if (statusListPaid(data, ["status", "paymentStatus", "orderStatus", "state"])) return true;
  if (hasPaidFlag(data, ["captured", "paid", "paymentCaptured", "success"])) return true;
  const status = normalizedStatus(data.status || data.orderStatus || data.paymentStatus);
  if (data.paidAt && !NEGATIVE_STATUSES.has(status)) return true;
  return false;
}

function ownerMatches(data: Record<string, any>, ownerId: string): boolean {
  if (!ownerId) return true;
  const owners = ownersOf(data);
  if (owners.length === 0) return true; // legacy/tolerant shape
  return owners.some((owner) => owner === ownerId);
}

function recordMatchesParty(
  data: Record<string, any>,
  ownerId: string,
  eventId: string | null
): boolean {
  const owners = ownersOf(data);
  // Owner-linked match: a paid record belonging to the party owner unlocks the
  // plan (tolerant of records without eventId and legacy field names).
  if (ownerId && owners.some((owner) => owner === ownerId)) return true;
  // If the record explicitly belongs to a different owner, never count it.
  if (ownerId && owners.length > 0) return false;
  const recordEventId = eventIdOf(data);
  if (eventId && recordEventId && recordEventId === eventId) return true;
  return false;
}

function mapSnapDocs(snap: any): Array<Record<string, any>> {
  const docs = Array.isArray(snap?.docs) ? snap.docs : [];
  return docs.map((d: any) =>
    asRecord(typeof d?.data === "function" ? d.data() : d?.data)
  );
}

async function safeQueryDocs(
  collection: string,
  field: string,
  value: string,
  limit = 25
): Promise<Array<Record<string, any>>> {
  if (!value) return [];
  try {
    const snap = await db.collection(collection).where(field, "==", value).limit(limit).get();
    return mapSnapDocs(snap);
  } catch {
    return [];
  }
}

async function safeReadDoc(
  collection: string,
  docId: string
): Promise<Record<string, any> | null> {
  if (!docId) return null;
  try {
    const snap = await db.collection(collection).doc(docId).get();
    if (!snap?.exists) return null;
    return asRecord(typeof snap.data === "function" ? snap.data() : snap.data);
  } catch {
    return null;
  }
}

function entitlementFor(planPaid: boolean, source: PartyEntitlementSource): PartyEntitlementResult {
  const maxMembers = planPaid ? PAID_PARTY_MAX_MEMBERS : UNPAID_PARTY_MAX_MEMBERS;
  return {
    planPaid,
    maxMembers,
    seatLimit: maxMembers,
    source: planPaid ? source : "none",
  };
}

/**
 * Resolve paid-plan entitlement for a planning party from Firestore records.
 * Never throws on read failures — defaults to unpaid (2 seats).
 */
export async function resolvePlanningPartyEntitlement(input: {
  ownerId?: string | null;
  eventId?: string | null;
}): Promise<PartyEntitlementResult> {
  const ownerId = cleanString(input?.ownerId, 200);
  const eventId = cleanString(input?.eventId, 200) || null;
  if (!ownerId && !eventId) return entitlementFor(false, "none");

  try {
    // 1. Linked event document.
    if (eventId) {
      const event = await safeReadDoc("events", eventId);
      if (event && ownerMatches(event, ownerId) && eventRecordLooksPaid(event)) {
        return entitlementFor(true, "event");
      }
    }

    // 2. Event-linked payment, booking and payment-order records.
    if (eventId) {
      const payments = await safeQueryDocs("payments", "eventId", eventId);
      if (
        payments.some(
          (doc) => recordMatchesParty(doc, ownerId, eventId) && paymentRecordLooksPaid(doc)
        )
      ) {
        return entitlementFor(true, "payment");
      }

      const bookings = await safeQueryDocs("bookings", "eventId", eventId);
      if (
        bookings.some(
          (doc) => recordMatchesParty(doc, ownerId, eventId) && bookingRecordLooksPaid(doc)
        )
      ) {
        return entitlementFor(true, "booking");
      }

      const paymentOrders = await safeQueryDocs("payment_orders", "eventId", eventId);
      if (
        paymentOrders.some(
          (doc) => recordMatchesParty(doc, ownerId, eventId) && paymentOrderRecordLooksPaid(doc)
        )
      ) {
        return entitlementFor(true, "payment_order");
      }
    }

    // 3. Owner-linked records (covers records without eventId and legacy shapes).
    if (ownerId) {
      for (const field of ["userId", "customerId", "ownerId"]) {
        const payments = await safeQueryDocs("payments", field, ownerId);
        if (
          payments.some(
            (doc) => recordMatchesParty(doc, ownerId, eventId) && paymentRecordLooksPaid(doc)
          )
        ) {
          return entitlementFor(true, "payment");
        }
      }

      for (const field of ["customerId", "userId", "ownerId"]) {
        const bookings = await safeQueryDocs("bookings", field, ownerId);
        if (
          bookings.some(
            (doc) => recordMatchesParty(doc, ownerId, eventId) && bookingRecordLooksPaid(doc)
          )
        ) {
          return entitlementFor(true, "booking");
        }
      }

      for (const field of ["userId", "customerId", "ownerId"]) {
        const paymentOrders = await safeQueryDocs("payment_orders", field, ownerId);
        if (
          paymentOrders.some(
            (doc) => recordMatchesParty(doc, ownerId, eventId) && paymentOrderRecordLooksPaid(doc)
          )
        ) {
          return entitlementFor(true, "payment_order");
        }
      }
    }
  } catch {
    // Fail closed to unpaid tier on any unexpected read error.
  }

  return entitlementFor(false, "none");
}
