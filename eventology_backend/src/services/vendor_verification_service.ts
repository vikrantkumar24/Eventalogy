/**
 * Vendor 24-hour Verification + Deny-and-Swap service (first implementation — 31 Dec 2026).
 *
 * Flow:
 * 1. A verification request is created for a vendor (optionally linked to a
 *    workflow / event / RFQ package) with a strict 24-hour expiry.
 * 2. A coordinator/admin can verify or deny before expiry. Pending requests past
 *    expiresAt become "expired" when read or when expireOverdue() is called.
 * 3. Deny (or expiry) triggers automatic backup vendor recommendations,
 *    excluding the denied vendor, so the coordinator/user can swap immediately.
 * 4. Users can add a preferred vendor, which also creates a 24-hour verification
 *    request and records the preference for the user/workflow.
 */

import { randomUUID } from "crypto";
import { db } from "../config/firebase";

export type VendorVerificationStatus = "pending" | "verified" | "denied" | "expired";

export interface BackupVendorRecommendation {
  vendorId: string;
  name: string;
  category?: string;
  city?: string;
  rating?: number;
  verified?: boolean;
  score?: number;
  reason?: string;
}

export interface VendorVerificationRequest {
  requestId: string;
  vendorId: string;
  vendorName?: string;
  workflowId?: string;
  eventId?: string;
  packageId?: string;
  category?: string;
  city?: string;
  requestedBy: string;
  requestedByRole?: string;
  preferredByUser?: boolean;
  requestedAt: string;
  expiresAt: string;
  status: VendorVerificationStatus;
  decidedAt?: string;
  decidedBy?: string;
  decisionNote?: string;
  denyReason?: string;
  backupRecommendations: BackupVendorRecommendation[];
  swapTriggered?: boolean;
  updatedAt: string;
}

export interface CreateVerificationRequestParams {
  vendorId: string;
  requestedBy: string;
  requestedByRole?: string;
  workflowId?: string;
  eventId?: string;
  packageId?: string;
  vendorName?: string;
  category?: string;
  city?: string;
  preferredByUser?: boolean;
  now?: Date | string;
}

export interface DenyVerificationParams {
  reason?: string;
  /** Optional pre-resolved candidates (used by callers that already queried vendors). */
  backupCandidates?: BackupVendorRecommendation[];
  now?: Date | string;
}

export interface AddPreferredVendorParams {
  userId: string;
  vendorId: string;
  vendorName?: string;
  workflowId?: string;
  eventId?: string;
  packageId?: string;
  category?: string;
  city?: string;
  now?: Date | string;
}

export const VENDOR_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const REQUESTS_COLLECTION = "vendor_verification_requests";
const PREFERRED_VENDORS_COLLECTION = "user_preferred_vendors";
const MAX_BACKUP_RECOMMENDATIONS = 5;

function toIso(value?: Date | string): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" && value.trim()) {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return new Date().toISOString();
}

function asRecord(value: unknown): Record<string, any> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, any>)
    : {};
}

export class VendorVerificationService {
  private static readonly memoryRequests = new Map<string, VendorVerificationRequest>();
  private static readonly memoryPreferred = new Map<string, Record<string, any>>();

  private static shouldUseFirestore(): boolean {
    if (!db || typeof (db as any).collection !== "function") return false;
    const isRealFirestore = (db as any).constructor?.name === "Firestore";
    if (
      process.env.NODE_ENV === "test" &&
      !process.env.FIRESTORE_EMULATOR_HOST &&
      isRealFirestore
    ) {
      return false;
    }
    return true;
  }

  static clearMemoryStore(): void {
    this.memoryRequests.clear();
    this.memoryPreferred.clear();
  }

  private static clone<T>(value: T): T {
    return value == null ? value : JSON.parse(JSON.stringify(value));
  }

  private static isOverdue(request: VendorVerificationRequest, nowMs: number): boolean {
    const expiry = new Date(request.expiresAt).getTime();
    return request.status === "pending" && Number.isFinite(expiry) && nowMs > expiry;
  }

  private static async saveRequest(request: VendorVerificationRequest): Promise<void> {
    if (this.shouldUseFirestore()) {
      await db.collection(REQUESTS_COLLECTION).doc(request.requestId).set(request);
    } else {
      this.memoryRequests.set(request.requestId, this.clone(request));
    }
  }

  private static async readRequest(requestId: string): Promise<VendorVerificationRequest | null> {
    if (this.shouldUseFirestore()) {
      const snap = await db.collection(REQUESTS_COLLECTION).doc(requestId).get();
      if (!snap.exists) return null;
      return asRecord(snap.data()) as VendorVerificationRequest;
    }
    const found = this.memoryRequests.get(requestId);
    return found ? this.clone(found) : null;
  }

  private static async queryRequestsByStatus(
    status: VendorVerificationStatus
  ): Promise<VendorVerificationRequest[]> {
    if (this.shouldUseFirestore()) {
      try {
        const snap = await db
          .collection(REQUESTS_COLLECTION)
          .where("status", "==", status)
          .limit(200)
          .get();
        return (snap.docs ?? []).map((d: any) => asRecord(d.data()) as VendorVerificationRequest);
      } catch {
        return [];
      }
    }
    return Array.from(this.memoryRequests.values())
      .filter((r) => r.status === status)
      .map((r) => this.clone(r));
  }

  private static normalizeBackupCandidate(raw: any): BackupVendorRecommendation | null {
    if (!raw || typeof raw !== "object") return null;
    const data = asRecord(raw);
    const vendorId = String(data.vendorId ?? data.id ?? raw.id ?? "").trim();
    if (!vendorId) return null;
    const rating = typeof data.rating === "number" && Number.isFinite(data.rating) ? data.rating : undefined;
    return {
      vendorId,
      name: String(data.businessName ?? data.name ?? data.vendorName ?? vendorId).trim(),
      ...(data.category || data.serviceCategory
        ? { category: String(data.category ?? data.serviceCategory) }
        : {}),
      ...(data.city ? { city: String(data.city) } : {}),
      ...(rating !== undefined ? { rating } : {}),
      ...(typeof data.verified === "boolean" ? { verified: data.verified } : {}),
      ...(typeof data.score === "number" && Number.isFinite(data.score) ? { score: data.score } : {}),
      ...(data.reason ? { reason: String(data.reason) } : {}),
    };
  }

  /**
   * Finds suitable backup vendors for a denied/expired request. Uses explicit
   * candidates when supplied, otherwise attempts an active-vendor lookup.
   */
  static async findBackupRecommendations(
    request: Pick<VendorVerificationRequest, "vendorId" | "category" | "city" | "workflowId">,
    explicitCandidates?: BackupVendorRecommendation[]
  ): Promise<BackupVendorRecommendation[]> {
    const normalizeList = (list: any[]): BackupVendorRecommendation[] => {
      const mapped = list
        .map((item) => this.normalizeBackupCandidate(item))
        .filter((v): v is BackupVendorRecommendation => Boolean(v))
        .filter((v) => v.vendorId !== request.vendorId);
      const seen = new Set<string>();
      const deduped: BackupVendorRecommendation[] = [];
      for (const v of mapped) {
        if (seen.has(v.vendorId)) continue;
        seen.add(v.vendorId);
        deduped.push(v);
      }
      return deduped
        .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.name.localeCompare(b.name))
        .slice(0, MAX_BACKUP_RECOMMENDATIONS);
    };

    if (Array.isArray(explicitCandidates) && explicitCandidates.length > 0) {
      return normalizeList(explicitCandidates);
    }

    if (this.shouldUseFirestore()) {
      try {
        const snap = await db
          .collection("vendors")
          .where("status", "==", "active")
          .limit(25)
          .get();
        const docs = (snap.docs ?? []).map((d: any) => ({ ...asRecord(d.data()), vendorId: d.id }));
        const categoryLower = String(request.category ?? "").trim().toLowerCase();
        const filtered = docs.filter((v: any) => {
          if (!categoryLower) return true;
          const cats = Array.isArray(v.categoryIds)
            ? v.categoryIds
            : Array.isArray(v.equipmentCategories)
            ? v.equipmentCategories
            : [];
          return cats.some((c: unknown) => String(c).toLowerCase().includes(categoryLower));
        });
        return normalizeList(filtered.length > 0 ? filtered : []);
      } catch {
        return [];
      }
    }
    return [];
  }

  /**
   * Creates a 24-hour vendor verification request. Returns an existing pending
   * request for the same vendor + workflow/package when it is still valid.
   */
  static async createVerificationRequest(
    params: CreateVerificationRequestParams
  ): Promise<VendorVerificationRequest> {
    const vendorId = String(params.vendorId ?? "").trim();
    if (!vendorId) throw new Error("vendorId is required.");
    const requestedBy = String(params.requestedBy ?? "").trim();
    if (!requestedBy) throw new Error("requestedBy is required.");

    const nowIso = toIso(params.now);
    const nowMs = new Date(nowIso).getTime();

    // Idempotency: return an active pending request for the same vendor/context.
    const pending = await this.queryRequestsByStatus("pending");
    for (const existing of pending) {
      if (
        existing.vendorId === vendorId &&
        (existing.workflowId ?? "") === (params.workflowId ?? "") &&
        (existing.packageId ?? "") === (params.packageId ?? "") &&
        !this.isOverdue(existing, nowMs)
      ) {
        return existing;
      }
    }

    const requestId = `vver_${randomUUID()}`;
    const expiresAt = new Date(nowMs + VENDOR_VERIFICATION_TTL_MS).toISOString();
    const record: VendorVerificationRequest = {
      requestId,
      vendorId,
      ...(params.vendorName ? { vendorName: String(params.vendorName).trim() } : {}),
      ...(params.workflowId ? { workflowId: String(params.workflowId) } : {}),
      ...(params.eventId ? { eventId: String(params.eventId) } : {}),
      ...(params.packageId ? { packageId: String(params.packageId) } : {}),
      ...(params.category ? { category: String(params.category) } : {}),
      ...(params.city ? { city: String(params.city) } : {}),
      requestedBy,
      ...(params.requestedByRole ? { requestedByRole: params.requestedByRole } : {}),
      ...(params.preferredByUser ? { preferredByUser: true } : {}),
      requestedAt: nowIso,
      expiresAt,
      status: "pending",
      backupRecommendations: [],
      updatedAt: nowIso,
    };
    await this.saveRequest(record);
    return record;
  }

  /** Marks a single pending request as expired if past its 24-hour window. */
  private static async refreshExpiry(
    request: VendorVerificationRequest,
    nowMs: number
  ): Promise<VendorVerificationRequest> {
    if (!this.isOverdue(request, nowMs)) return request;
    const nowIso = new Date(nowMs).toISOString();
    const backups = await this.findBackupRecommendations(request);
    const updated: VendorVerificationRequest = {
      ...request,
      status: "expired",
      decidedAt: nowIso,
      decidedBy: "system_auto_expiry",
      decisionNote: "Verification request expired after 24 hours.",
      backupRecommendations: backups,
      swapTriggered: true,
      updatedAt: nowIso,
    };
    await this.saveRequest(updated);
    return updated;
  }

  static async getRequest(
    requestId: string,
    now?: Date | string
  ): Promise<VendorVerificationRequest | null> {
    const request = await this.readRequest(requestId);
    if (!request) return null;
    const nowMs = new Date(toIso(now)).getTime();
    if (this.isOverdue(request, nowMs)) {
      return this.refreshExpiry(request, nowMs);
    }
    return request;
  }

  static async listPendingRequests(
    now?: Date | string
  ): Promise<VendorVerificationRequest[]> {
    const nowMs = new Date(toIso(now)).getTime();
    const pending = await this.queryRequestsByStatus("pending");
    const results: VendorVerificationRequest[] = [];
    for (const request of pending) {
      const refreshed = await this.refreshExpiry(request, nowMs);
      if (refreshed.status === "pending") results.push(refreshed);
    }
    return results;
  }

  /**
   * Lists every verification request addressed to a specific vendor
   * (pending, verified, denied and expired). Overdue pending requests are
   * auto-expired with backup recommendations before returning.
   */
  static async listRequestsForVendor(
    vendorId: string,
    now?: Date | string
  ): Promise<VendorVerificationRequest[]> {
    const id = String(vendorId ?? "").trim();
    if (!id) return [];
    const nowMs = new Date(toIso(now)).getTime();

    let requests: VendorVerificationRequest[] = [];
    if (this.shouldUseFirestore()) {
      try {
        const snap = await db
          .collection(REQUESTS_COLLECTION)
          .where("vendorId", "==", id)
          .limit(200)
          .get();
        requests = (snap.docs ?? []).map((d: any) =>
          asRecord(d.data()) as VendorVerificationRequest
        );
      } catch {
        requests = [];
      }
    } else {
      requests = Array.from(this.memoryRequests.values())
        .filter((r) => r.vendorId === id)
        .map((r) => this.clone(r));
    }

    const results: VendorVerificationRequest[] = [];
    for (const request of requests) {
      results.push(await this.refreshExpiry(request, nowMs));
    }
    results.sort((a, b) => {
      const aPending = a.status === "pending" ? 0 : 1;
      const bPending = b.status === "pending" ? 0 : 1;
      if (aPending !== bPending) return aPending - bPending;
      return String(b.requestedAt).localeCompare(String(a.requestedAt));
    });
    return results;
  }

  /** Expires all overdue pending requests and returns them (with backup recommendations). */
  static async expireOverdueRequests(
    now?: Date | string
  ): Promise<VendorVerificationRequest[]> {
    const nowMs = new Date(toIso(now)).getTime();
    const pending = await this.queryRequestsByStatus("pending");
    const expired: VendorVerificationRequest[] = [];
    for (const request of pending) {
      if (this.isOverdue(request, nowMs)) {
        const updated = await this.refreshExpiry(request, nowMs);
        expired.push(updated);
      }
    }
    return expired;
  }

  /** Admin/coordinator verifies a pending request and marks the vendor verified. */
  static async verifyRequest(
    requestId: string,
    adminUid: string,
    note?: string,
    now?: Date | string
  ): Promise<VendorVerificationRequest> {
    const nowIso = toIso(now);
    const request = await this.getRequest(requestId, nowIso);
    if (!request) throw new Error(`Verification request '${requestId}' not found.`);
    if (request.status === "expired") {
      throw new Error("Cannot verify an expired verification request. Create a new request.");
    }
    if (request.status !== "pending") {
      throw new Error(
        `Cannot verify request with status '${request.status}'. Only pending requests can be verified.`
      );
    }
    const updated: VendorVerificationRequest = {
      ...request,
      status: "verified",
      decidedAt: nowIso,
      decidedBy: adminUid,
      ...(note ? { decisionNote: String(note).trim().slice(0, 1000) } : {}),
      updatedAt: nowIso,
    };
    await this.saveRequest(updated);

    // Reflect verification on the vendor profile where available (best-effort).
    if (this.shouldUseFirestore()) {
      try {
        const vendorRef = db.collection("vendors").doc(request.vendorId);
        const vendorDoc = await vendorRef.get();
        if (vendorDoc.exists) {
          await vendorRef.update({
            verified: true,
            status: "active",
            payoutStatus: "verified",
            updatedAt: updated.updatedAt,
          });
        }
      } catch {
        // Vendor document update is best-effort; verification request is source of truth.
      }
    }
    return updated;
  }

  /**
   * Denies a pending request and automatically computes backup vendor
   * recommendations (the "swap" side of deny-and-swap).
   */
  static async denyRequest(
    requestId: string,
    adminUid: string,
    params: DenyVerificationParams = {}
  ): Promise<VendorVerificationRequest> {
    const nowIso = toIso(params.now);
    const request = await this.getRequest(requestId, nowIso);
    if (!request) throw new Error(`Verification request '${requestId}' not found.`);
    if (request.status !== "pending") {
      throw new Error(
        `Cannot deny request with status '${request.status}'. Only pending requests can be denied.`
      );
    }
    const backups = await this.findBackupRecommendations(request, params.backupCandidates);
    const reason = String(params.reason ?? "").trim().slice(0, 1000);
    const updated: VendorVerificationRequest = {
      ...request,
      status: "denied",
      decidedAt: nowIso,
      decidedBy: adminUid,
      ...(reason ? { denyReason: reason } : {}),
      backupRecommendations: backups,
      swapTriggered: true,
      updatedAt: nowIso,
    };
    await this.saveRequest(updated);
    return updated;
  }

  /**
   * Allows a user to add their preferred vendor. Creates a 24-hour verification
   * request and records the preference so matching agents can prioritise it.
   */
  static async addPreferredVendor(
    params: AddPreferredVendorParams
  ): Promise<{ preference: Record<string, any>; verificationRequest: VendorVerificationRequest }> {
    const userId = String(params.userId ?? "").trim();
    const vendorId = String(params.vendorId ?? "").trim();
    if (!userId) throw new Error("userId is required.");
    if (!vendorId) throw new Error("vendorId is required.");
    const nowIso = toIso(params.now);

    const verificationRequest = await this.createVerificationRequest({
      vendorId,
      vendorName: params.vendorName,
      requestedBy: userId,
      requestedByRole: "user",
      workflowId: params.workflowId,
      eventId: params.eventId,
      packageId: params.packageId,
      category: params.category,
      city: params.city,
      preferredByUser: true,
      now: nowIso,
    });

    const preference = {
      preferenceId: `${userId}_${vendorId}`,
      userId,
      vendorId,
      ...(params.vendorName ? { vendorName: String(params.vendorName).trim() } : {}),
      ...(params.workflowId ? { workflowId: String(params.workflowId) } : {}),
      ...(params.eventId ? { eventId: String(params.eventId) } : {}),
      verificationRequestId: verificationRequest.requestId,
      verificationStatus: verificationRequest.status,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    if (this.shouldUseFirestore()) {
      await db
        .collection(PREFERRED_VENDORS_COLLECTION)
        .doc(preference.preferenceId)
        .set(preference);
    } else {
      this.memoryPreferred.set(preference.preferenceId, this.clone(preference));
    }
    return { preference, verificationRequest };
  }

  static async listPreferredVendors(userId: string): Promise<Record<string, any>[]> {
    const uid = String(userId ?? "").trim();
    if (!uid) return [];
    if (this.shouldUseFirestore()) {
      try {
        const snap = await db
          .collection(PREFERRED_VENDORS_COLLECTION)
          .where("userId", "==", uid)
          .limit(50)
          .get();
        return (snap.docs ?? []).map((d: any) => asRecord(d.data()));
      } catch {
        return [];
      }
    }
    return Array.from(this.memoryPreferred.values()).filter((p) => p.userId === uid);
  }
}
