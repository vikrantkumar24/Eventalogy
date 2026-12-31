/**
 * Vendor / Venue partner onboarding, approval, documents, leads and public
 * suggestions (Eventalogy V2 — 31 Dec 2026).
 *
 * Lifecycle: draft -> submitted -> under_review -> approved | rejected
 * (rejected partners can edit/resubmit). Draft catalog documents are never
 * public; public suggestions only return catalog records with
 * approvalStatus="approved" AND verified=true AND status="active".
 */

import { db } from "../config/firebase";
import {
  PlatformApiError,
  asRecord,
  cleanString,
  cleanStringArray,
  isAdminUser,
  isValidEmail,
  isValidPhone,
  normalizeEmail,
  platformError,
  stripUndefined,
} from "./platform_v2_common";

export type PartnerType = "vendor" | "venue";
export type PartnerOnboardingStatus =
  | "draft"
  | "submitted"
  | "under_review"
  | "approved"
  | "rejected";

export const PARTNER_ONBOARDING_COLLECTION = "partner_onboarding";
export const PARTNER_DOCUMENTS_COLLECTION = "partner_documents";
export const PARTNER_DOCUMENT_CHUNKS_COLLECTION = "partner_document_chunks";
export const PARTNER_LEADS_COLLECTION = "partner_leads";

export const PARTNER_DOCUMENT_TYPES = [
  "id_proof",
  "gst_certificate",
  "trade_licence",
  "fssai",
  "psara",
  "dgca",
  "vehicle_rc",
  "fire_permission",
  "portfolio",
  "other",
] as const;
export type PartnerDocumentType = (typeof PARTNER_DOCUMENT_TYPES)[number];

export const PARTNER_VERIFICATION_DOCUMENT_TYPES: PartnerDocumentType[] = [
  "id_proof",
  "gst_certificate",
  "trade_licence",
  "fssai",
  "psara",
  "dgca",
];

export const PARTNER_LEAD_TYPES = ["vendor", "venue"] as const;
export type PartnerLeadType = (typeof PARTNER_LEAD_TYPES)[number];

export const PARTNER_LEAD_STATUSES = [
  "new",
  "contacted",
  "interested",
  "onboarding",
  "onboarded",
  "not_interested",
] as const;
export type PartnerLeadStatus = (typeof PARTNER_LEAD_STATUSES)[number];

export const MAX_PARTNER_DOCUMENT_BYTES = 15 * 1024 * 1024; // 15 MB
const FIRESTORE_CHUNK_CHARS = 700_000; // ~700 KB base64 per Firestore doc (< 1 MiB limit)

export interface PartnerDocumentRecord {
  documentId: string;
  partnerId: string;
  type: PartnerDocumentType;
  name: string;
  mimeType: string;
  size: number;
  source: "upload" | "url" | "digilocker";
  storage: "gcs" | "firestore_chunks" | "url" | "metadata_only";
  url?: string;
  bucket?: string;
  objectPath?: string;
  chunkCount?: number;
  verified: boolean;
  verifiedSource?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PartnerOnboardingRecord {
  partnerId: string;
  uid: string;
  userId: string;
  partnerType: PartnerType;
  status: PartnerOnboardingStatus;
  approvalStatus: PartnerOnboardingStatus;
  businessName?: string;
  displayName?: string;
  ownerName?: string;
  email?: string;
  phonePrimary?: string;
  phoneSecondary?: string;
  phoneBackup?: string;
  whatsapp?: string;
  entityType?: "individual" | "company";
  cin?: string;
  pan?: string;
  gstin?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  categoryIds?: string[];
  subCategories?: string[];
  eventTypes?: string[];
  serviceCities?: string[];
  website?: string;
  socialLinks?: Record<string, any> | any[];
  yearsExperience?: number;
  bookingTerms?: string;
  cancellationPolicy?: string;
  catalogDocId?: string;
  catalogType?: PartnerType;
  verified?: boolean;
  rejectionReason?: string | null;
  submittedAt?: string;
  approvedAt?: string;
  approvedBy?: string;
  rejectedAt?: string;
  rejectedBy?: string;
  publishedAt?: string;
  digilocker?: Record<string, any>;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: any;
}

function nowIso(): string {
  return new Date().toISOString();
}

export function partnerCatalogDocId(type: PartnerType, uid: string): string {
  return `partner_${type}_${uid}`;
}

function normalizePartnerType(value: unknown): PartnerType {
  const t = cleanString(value, 20).toLowerCase();
  if (t !== "vendor" && t !== "venue") {
    throw platformError("partnerType must be 'vendor' or 'venue'.", 400, "INVALID_PARTNER_TYPE");
  }
  return t;
}

function normalizeEntityType(value: unknown): "individual" | "company" | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const v = cleanString(value, 20).toLowerCase();
  if (v !== "individual" && v !== "company") {
    throw platformError("entityType must be 'individual' or 'company'.", 400, "INVALID_ENTITY_TYPE");
  }
  return v;
}

function normalizeOnboardingPayload(body: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  const stringFields: Array<[string, number]> = [
    ["businessName", 200],
    ["displayName", 200],
    ["ownerName", 200],
    ["email", 200],
    ["phonePrimary", 40],
    ["phoneSecondary", 40],
    ["phoneBackup", 40],
    ["whatsapp", 40],
    ["cin", 40],
    ["pan", 20],
    ["gstin", 30],
    ["address", 500],
    ["city", 120],
    ["state", 120],
    ["pincode", 12],
    ["website", 300],
    ["bookingTerms", 4000],
    ["cancellationPolicy", 4000],
  ];
  for (const [field, max] of stringFields) {
    if (body[field] !== undefined) {
      out[field] = cleanString(body[field], max);
    }
  }
  // Accept legacy/partner-app field aliases without changing the canonical shape.
  if (!out.ownerName) {
    const aliasOwner = cleanString(body.ownerName ?? body.fullName ?? body.contactPerson, 200);
    if (aliasOwner) out.ownerName = aliasOwner;
  }
  if (!out.phonePrimary) {
    const aliasPrimary = cleanString(body.phonePrimary ?? body.primaryPhone, 40);
    if (aliasPrimary) out.phonePrimary = aliasPrimary;
  }
  if (!out.phoneSecondary) {
    const aliasSecondary = cleanString(body.phoneSecondary ?? body.secondaryPhone, 40);
    if (aliasSecondary) out.phoneSecondary = aliasSecondary;
  }
  if (!out.phoneBackup) {
    const aliasBackup = cleanString(body.phoneBackup ?? body.backupPhone, 40);
    if (aliasBackup) out.phoneBackup = aliasBackup;
  }
  if (body.email !== undefined) out.email = normalizeEmail(body.email);
  if (body.entityType !== undefined) out.entityType = normalizeEntityType(body.entityType);
  if (body.yearsExperience !== undefined && body.yearsExperience !== null && body.yearsExperience !== "") {
    const years = Number(body.yearsExperience);
    if (Number.isFinite(years) && years >= 0) out.yearsExperience = Math.round(years);
  }
  for (const field of ["categoryIds", "subCategories", "eventTypes", "serviceCities"]) {
    if (body[field] !== undefined) out[field] = cleanStringArray(body[field], 100);
  }
  if (!Array.isArray(out.categoryIds) || out.categoryIds.length === 0) {
    const combined = [
      ...cleanStringArray(body.primaryCategoryId ? [body.primaryCategoryId] : [], 50),
      ...cleanStringArray(body.secondaryCategoryIds, 50),
    ];
    const unique = Array.from(new Set(combined));
    if (unique.length > 0) out.categoryIds = unique;
  }
  if ((!Array.isArray(out.subCategories) || out.subCategories.length === 0) && body.services !== undefined) {
    const services = cleanStringArray(
      Array.isArray(body.services)
        ? body.services.map((s: any) => (s && typeof s === "object" ? s.name ?? s.id ?? "" : s))
        : body.services,
      100
    );
    if (services.length > 0) out.subCategories = services;
  }
  if (body.keywords !== undefined) {
    out.keywords = cleanStringArray(body.keywords, 100);
  }
  if (body.socialLinks !== undefined) {
    out.socialLinks = body.socialLinks;
  }
  return out;
}

/**
 * Mandatory onboarding fields validated at submit time (VL-01 onboarding form).
 * Returns a list of field names that are missing or invalid.
 */
export function validateOnboardingMandatory(partner: Record<string, any>): string[] {
  const missing: string[] = [];
  normalizePartnerTypeSafe(partner.partnerType) || missing.push("partnerType");
  if (!cleanString(partner.businessName) || cleanString(partner.businessName).length < 2) {
    missing.push("businessName");
  }
  if (!cleanString(partner.ownerName) || cleanString(partner.ownerName).length < 2) {
    missing.push("ownerName");
  }
  if (!isValidEmail(cleanString(partner.email))) missing.push("email");
  if (!isValidPhone(partner.phonePrimary)) missing.push("phonePrimary");
  const entityType = cleanString(partner.entityType).toLowerCase();
  if (entityType !== "individual" && entityType !== "company") {
    missing.push("entityType");
  } else if (
    entityType === "company" &&
    !cleanString(partner.cin) &&
    !cleanString(partner.gstin) &&
    !cleanString(partner.pan)
  ) {
    // Companies must provide at least one registration identifier.
    missing.push("companyRegistration");
  }
  if (!cleanString(partner.address) || cleanString(partner.address).length < 5) {
    missing.push("address");
  }
  if (!cleanString(partner.city)) missing.push("city");
  if (!cleanString(partner.state)) missing.push("state");
  if (!/^\d{6}$/.test(cleanString(partner.pincode))) missing.push("pincode");
  if (!Array.isArray(partner.categoryIds) || cleanStringArray(partner.categoryIds).length === 0) {
    missing.push("categoryIds");
  }
  return missing;
}

function normalizePartnerTypeSafe(value: unknown): PartnerType | undefined {
  const t = cleanString(value, 20).toLowerCase();
  return t === "vendor" || t === "venue" ? t : undefined;
}

function buildCatalogDraftFields(partner: Record<string, any>): Record<string, any> {
  const partnerType = partner.partnerType as PartnerType;
  const displayName = cleanString(partner.displayName) || cleanString(partner.businessName);
  const common: Record<string, any> = {
    ownerName: cleanString(partner.ownerName),
    description: "",
    categoryIds: cleanStringArray(partner.categoryIds),
    subCategories: cleanStringArray(partner.subCategories),
    eventTypes: cleanStringArray(partner.eventTypes),
    serviceCities: cleanStringArray(partner.serviceCities),
    address: cleanString(partner.address),
    city: cleanString(partner.city),
    state: cleanString(partner.state),
    pincode: cleanString(partner.pincode),
    email: normalizeEmail(partner.email),
    phone: cleanString(partner.phonePrimary),
    contactPhone: cleanString(partner.phonePrimary),
    contactEmail: normalizeEmail(partner.email),
    website: cleanString(partner.website) || null,
    socialLinks: partner.socialLinks ?? null,
    yearsExperience: partner.yearsExperience ?? null,
    bookingTerms: cleanString(partner.bookingTerms) || null,
    cancellationPolicy: cleanString(partner.cancellationPolicy) || null,
    source: "partner_onboarding",
    approvalStatus: "draft",
    verified: false,
    status: "draft",
    profileComplete: false,
    qualityStatus: "partial",
  };
  if (partnerType === "vendor") {
    return {
      ...common,
      vendorId: partner.catalogDocId || partnerCatalogDocId("vendor", partner.uid),
      userId: partner.uid,
      businessName: cleanString(partner.businessName),
      name: displayName,
      displayName,
      portfolioImages: [],
      pricingModel: "custom",
    };
  }
  return {
    ...common,
    venueId: partner.catalogDocId || partnerCatalogDocId("venue", partner.uid),
    userId: partner.uid,
    ownerId: partner.uid,
    name: displayName,
    businessName: cleanString(partner.businessName),
    displayName,
    images: [],
    capacity: 0,
  };
}

function buildPublishedCatalogFields(
  partner: Record<string, any>,
  portfolioUrls: string[],
  publishedAt: string
): Record<string, any> {
  const partnerType = partner.partnerType as PartnerType;
  const displayName = cleanString(partner.displayName) || cleanString(partner.businessName);
  const base = buildCatalogDraftFields(partner);
  const common: Record<string, any> = {
    ...base,
    status: "active",
    approvalStatus: "approved",
    verified: true,
    publishedAt,
    profileComplete: true,
    qualityStatus: "complete",
    missingFields: [],
    launchRegion: cleanString(partner.launchRegion) || null,
  };
  if (partnerType === "vendor") {
    return {
      ...common,
      vendorId: partner.catalogDocId || partnerCatalogDocId("vendor", partner.uid),
      userId: partner.uid,
      businessName: cleanString(partner.businessName),
      name: displayName,
      displayName,
      portfolioImages: portfolioUrls,
      images: portfolioUrls,
    };
  }
  return {
    ...common,
    venueId: partner.catalogDocId || partnerCatalogDocId("venue", partner.uid),
    userId: partner.uid,
    ownerId: partner.uid,
    name: displayName,
    businessName: cleanString(partner.businessName),
    displayName,
    images: portfolioUrls,
    portfolioImages: portfolioUrls,
  };
}

function mapDocList(snap: any): Array<{ id: string; data: Record<string, any> }> {
  const docs = Array.isArray(snap?.docs) ? snap.docs : [];
  return docs.map((d: any) => {
    const data = asRecord(typeof d.data === "function" ? d.data() : d.data);
    return { id: String(d.id || data.id || ""), data };
  });
}

export class PartnerService {
  // ── Onboarding ──────────────────────────────────────────────────────────────

  static async registerPartner(
    user: { uid: string; email?: string; name?: string; displayName?: string },
    body: Record<string, any>
  ): Promise<{ partnerId: string; status: PartnerOnboardingStatus; partnerType: PartnerType }> {
    const uid = cleanString(user?.uid, 200);
    if (!uid) throw platformError("Authentication required.", 401, "UNAUTHENTICATED");
    const payload = normalizeOnboardingPayload(asRecord(body));
    const partnerTypeInput = asRecord(body).partnerType;
    const onboardingRef = db.collection(PARTNER_ONBOARDING_COLLECTION).doc(uid);
    const existingSnap = await onboardingRef.get();
    const existing = existingSnap.exists ? asRecord(existingSnap.data()) : null;

    let partnerType: PartnerType;
    if (partnerTypeInput === undefined || partnerTypeInput === null || partnerTypeInput === "") {
      if (existing?.partnerType) {
        partnerType = existing.partnerType as PartnerType;
      } else {
        throw platformError("partnerType is required ('vendor' or 'venue').", 400, "INVALID_PARTNER_TYPE");
      }
    } else {
      partnerType = normalizePartnerType(partnerTypeInput);
    }
    if (existing?.partnerType && existing.partnerType !== partnerType) {
      throw platformError(
        "partnerType cannot be changed after registration. Contact support to switch vendor/venue.",
        409,
        "PARTNER_TYPE_IMMUTABLE"
      );
    }

    const now = nowIso();
    const wasApproved = existing?.status === "approved";
    const nextStatus: PartnerOnboardingStatus = !existing
      ? "draft"
      : wasApproved
      ? "approved"
      : existing.status === "under_review"
      ? "under_review"
      : "draft";

    const catalogDocId = existing?.catalogDocId || partnerCatalogDocId(partnerType, uid);
    const merged: PartnerOnboardingRecord = {
      ...(existing || {}),
      ...payload,
      partnerId: uid,
      uid,
      userId: uid,
      partnerType,
      status: nextStatus,
      approvalStatus: nextStatus,
      catalogDocId,
      catalogType: partnerType,
      verified: wasApproved ? existing?.verified === true : false,
      rejectionReason: nextStatus === "draft" ? null : existing?.rejectionReason ?? null,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    if (!merged.email && user?.email) merged.email = normalizeEmail(user.email);
    if (!merged.ownerName && (user?.name || user?.displayName)) {
      merged.ownerName = cleanString(user.displayName || user.name, 200);
    }
    await onboardingRef.set(stripUndefined(merged));

    // Create/update the draft catalog record (never public until admin approval).
    if (!wasApproved) {
      const catalogRef = db
        .collection(partnerType === "vendor" ? "vendors" : "venues")
        .doc(catalogDocId);
      const catalogSnap = await catalogRef.get();
      const existingCatalog = catalogSnap.exists ? asRecord(catalogSnap.data()) : {};
      const draftFields = buildCatalogDraftFields(merged);
      await catalogRef.set(
        stripUndefined({
          ...existingCatalog,
          ...draftFields,
          approvalStatus: "draft",
          verified: false,
          status: "draft",
          createdAt: existingCatalog.createdAt || now,
          updatedAt: now,
        })
      );
    }

    return { partnerId: uid, status: nextStatus, partnerType };
  }

  static async getOnboarding(partnerId: string): Promise<PartnerOnboardingRecord | null> {
    const snap = await db.collection(PARTNER_ONBOARDING_COLLECTION).doc(partnerId).get();
    if (!snap.exists) return null;
    return { ...asRecord(snap.data()), partnerId: String(snap.data()?.partnerId || partnerId) } as PartnerOnboardingRecord;
  }

  static async getPartnerMe(uid: string): Promise<{
    partner: PartnerOnboardingRecord;
    documents: PartnerDocumentRecord[];
    inventory: any[];
  }> {
    const partner = await this.getOnboarding(uid);
    if (!partner) {
      throw platformError("Partner profile not found. Register first.", 404, "PARTNER_NOT_FOUND");
    }
    const [documents, inventory] = await Promise.all([
      this.listDocuments(uid),
      this.listInventory(uid),
    ]);
    return { partner, documents, inventory };
  }

  static async submitPartner(uid: string): Promise<{
    partnerId: string;
    status: PartnerOnboardingStatus;
    submittedAt: string;
  }> {
    const ref = db.collection(PARTNER_ONBOARDING_COLLECTION).doc(uid);
    const snap = await ref.get();
    if (!snap.exists) {
      throw platformError("Partner profile not found. Register first.", 404, "PARTNER_NOT_FOUND");
    }
    const partner = asRecord(snap.data());
    if (partner.status === "approved") {
      throw platformError("Partner is already approved.", 409, "PARTNER_ALREADY_APPROVED");
    }
    if (partner.status === "submitted" || partner.status === "under_review") {
      return {
        partnerId: uid,
        status: partner.status as PartnerOnboardingStatus,
        submittedAt: String(partner.submittedAt || nowIso()),
      };
    }
    const missingFields = validateOnboardingMandatory(partner);
    if (missingFields.length > 0) {
      throw new PlatformApiError(
        `Missing or invalid mandatory fields: ${missingFields.join(", ")}`,
        400,
        "PARTNER_VALIDATION_FAILED",
        { missingFields }
      );
    }
    const now = nowIso();
    await ref.update({
      status: "submitted",
      approvalStatus: "submitted",
      submittedAt: now,
      rejectionReason: null,
      updatedAt: now,
    });
    return { partnerId: uid, status: "submitted", submittedAt: now };
  }

  // ── Documents ───────────────────────────────────────────────────────────────

  static async listDocuments(partnerId: string): Promise<PartnerDocumentRecord[]> {
    const snap = await db
      .collection(PARTNER_DOCUMENTS_COLLECTION)
      .where("partnerId", "==", partnerId)
      .limit(200)
      .get();
    return mapDocList(snap)
      .map(({ id, data }) => ({ ...data, documentId: String(data.documentId || id) } as PartnerDocumentRecord))
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  }

  static async addDocument(
    uid: string,
    input: {
      type?: unknown;
      name?: unknown;
      mimeType?: unknown;
      size?: unknown;
      base64?: unknown;
      url?: unknown;
      buffer?: Buffer;
      originalName?: string;
    }
  ): Promise<{ document: PartnerDocumentRecord }> {
    const partner = await this.getOnboarding(uid);
    if (!partner) {
      throw platformError("Partner profile not found. Register first.", 404, "PARTNER_NOT_FOUND");
    }
    const type = cleanString(input.type, 40).toLowerCase() as PartnerDocumentType;
    if (!(PARTNER_DOCUMENT_TYPES as readonly string[]).includes(type)) {
      throw platformError(
        `Invalid document type. Allowed: ${PARTNER_DOCUMENT_TYPES.join(", ")}`,
        400,
        "INVALID_DOCUMENT_TYPE"
      );
    }

    let buffer: Buffer | null = null;
    if (input.buffer && Buffer.isBuffer(input.buffer)) {
      buffer = input.buffer;
    } else if (typeof input.base64 === "string" && input.base64.trim()) {
      const raw = input.base64.trim();
      const commaIdx = raw.startsWith("data:") ? raw.indexOf(",") : -1;
      const b64 = commaIdx >= 0 ? raw.slice(commaIdx + 1) : raw;
      try {
        buffer = Buffer.from(b64, "base64");
      } catch {
        throw platformError("Invalid base64 document content.", 400, "INVALID_DOCUMENT_CONTENT");
      }
      if (buffer.length === 0) {
        throw platformError("Document content is empty.", 400, "INVALID_DOCUMENT_CONTENT");
      }
    }

    if (buffer && buffer.length > MAX_PARTNER_DOCUMENT_BYTES) {
      throw platformError(
        `Document exceeds the ${Math.round(MAX_PARTNER_DOCUMENT_BYTES / (1024 * 1024))} MB size limit.`,
        413,
        "DOCUMENT_TOO_LARGE"
      );
    }

    const declaredSize = Number(input.size);
    if (declaredSize && Number.isFinite(declaredSize) && declaredSize > MAX_PARTNER_DOCUMENT_BYTES) {
      throw platformError(
        `Document exceeds the ${Math.round(MAX_PARTNER_DOCUMENT_BYTES / (1024 * 1024))} MB size limit.`,
        413,
        "DOCUMENT_TOO_LARGE"
      );
    }

    const url = cleanString(input.url, 2000);
    if (url) {
      let parsed: URL;
      try {
        parsed = new URL(url);
      } catch {
        throw platformError("Document url is not a valid URL.", 400, "INVALID_DOCUMENT_URL");
      }
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        throw platformError("Document url must use http or https.", 400, "INVALID_DOCUMENT_URL");
      }
    }

    if (!buffer && !url) {
      throw platformError(
        "Document requires file content (multipart file or base64) or a url.",
        400,
        "DOCUMENT_CONTENT_REQUIRED"
      );
    }

    const now = nowIso();
    const docRef = db.collection(PARTNER_DOCUMENTS_COLLECTION).doc();
    const documentId = String(docRef.id);
    const name = cleanString(input.name || input.originalName, 200) || `${type}${buffer ? "" : ".url"}`;
    const mimeType =
      cleanString(input.mimeType, 120) ||
      (buffer ? "application/octet-stream" : "text/uri-list");
    const size = buffer ? buffer.length : declaredSize > 0 ? Math.round(declaredSize) : 0;

    const record: PartnerDocumentRecord = {
      documentId,
      partnerId: uid,
      type,
      name,
      mimeType,
      size,
      source: "upload",
      storage: "metadata_only",
      verified: false,
      verifiedSource: null,
      createdAt: now,
      updatedAt: now,
    };

    if (buffer) {
      const bucketName = cleanString(process.env.PARTNER_UPLOAD_BUCKET, 200);
      let storedInGcs = false;
      if (bucketName) {
        try {
          const objectPath = `partners/${uid}/documents/${documentId}/${name.replace(/[^\w.\-]+/g, "_")}`;
          // Lazy require keeps unit tests fast and credential-free when GCS is not used.
          // eslint-disable-next-line @typescript-eslint/no-var-requires
          const { Storage } = require("@google-cloud/storage");
          const storage = new Storage();
          await storage
            .bucket(bucketName)
            .file(objectPath)
            .save(buffer, { resumable: false, contentType: mimeType });
          record.storage = "gcs";
          record.bucket = bucketName;
          record.objectPath = objectPath;
          storedInGcs = true;
        } catch (err: any) {
          console.warn("[PartnerService] GCS upload failed, falling back to Firestore chunks:", err?.message || err);
        }
      }
      if (!storedInGcs) {
        const base64 = buffer.toString("base64");
        const chunks: string[] = [];
        for (let i = 0; i < base64.length; i += FIRESTORE_CHUNK_CHARS) {
          chunks.push(base64.slice(i, i + FIRESTORE_CHUNK_CHARS));
        }
        if (chunks.length === 0) chunks.push("");
        for (let index = 0; index < chunks.length; index++) {
          await db
            .collection(PARTNER_DOCUMENT_CHUNKS_COLLECTION)
            .doc(`${documentId}_${index}`)
            .set({
              documentId,
              partnerId: uid,
              index,
              data: chunks[index],
              createdAt: now,
            });
        }
        record.storage = "firestore_chunks";
        record.chunkCount = chunks.length;
      }
    } else {
      record.storage = "url";
      record.url = url;
    }

    await docRef.set(stripUndefined(record));
    return { document: record };
  }

  static async getDocumentForDownload(
    user: { uid: string; role?: string },
    documentId: string
  ): Promise<{
    document: PartnerDocumentRecord;
    buffer?: Buffer;
    url?: string;
  }> {
    const snap = await db.collection(PARTNER_DOCUMENTS_COLLECTION).doc(documentId).get();
    if (!snap.exists) {
      throw platformError("Document not found.", 404, "DOCUMENT_NOT_FOUND");
    }
    const document = {
      ...asRecord(snap.data()),
      documentId: String(snap.data()?.documentId || documentId),
    } as PartnerDocumentRecord;
    if (document.partnerId !== user.uid && !isAdminUser(user)) {
      throw platformError("You do not have access to this document.", 403, "DOCUMENT_FORBIDDEN");
    }
    if (document.storage === "url" && document.url) {
      return { document, url: document.url };
    }
    if (document.storage === "gcs" && document.bucket && document.objectPath) {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { Storage } = require("@google-cloud/storage");
      const storage = new Storage();
      const [contents] = await storage.bucket(document.bucket).file(document.objectPath).download();
      return { document, buffer: contents as Buffer };
    }
    if (document.storage === "firestore_chunks") {
      const chunksSnap = await db
        .collection(PARTNER_DOCUMENT_CHUNKS_COLLECTION)
        .where("documentId", "==", documentId)
        .limit(400)
        .get();
      const chunks = mapDocList(chunksSnap)
        .map(({ data }) => ({ index: Number(data.index) || 0, data: String(data.data || "") }))
        .sort((a, b) => a.index - b.index);
      const base64 = chunks.map((c) => c.data).join("");
      return { document, buffer: Buffer.from(base64, "base64") };
    }
    throw platformError("Document has no stored file content.", 404, "DOCUMENT_CONTENT_MISSING");
  }

  // ── Admin review & approval ─────────────────────────────────────────────────

  static async listPartnersForAdmin(status?: string): Promise<PartnerOnboardingRecord[]> {
    const col = db.collection(PARTNER_ONBOARDING_COLLECTION);
    const snap = status
      ? await col.where("status", "==", status).limit(200).get()
      : await col.limit(200).get();
    return mapDocList(snap)
      .map(({ id, data }) => ({
        ...data,
        partnerId: String(data.partnerId || id),
      } as PartnerOnboardingRecord))
      .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
  }

  static async getPartnerDetailForAdmin(partnerId: string): Promise<{
    partner: PartnerOnboardingRecord;
    documents: PartnerDocumentRecord[];
    inventory: any[];
    catalogDoc: Record<string, any> | null;
  }> {
    const partner = await this.getOnboarding(partnerId);
    if (!partner) {
      throw platformError("Partner not found.", 404, "PARTNER_NOT_FOUND");
    }
    const [documents, inventory] = await Promise.all([
      this.listDocuments(partnerId),
      this.listInventory(partnerId),
    ]);
    let catalogDoc: Record<string, any> | null = null;
    const catalogDocId = partner.catalogDocId || partnerCatalogDocId(partner.partnerType, partnerId);
    const catalogSnap = await db
      .collection(partner.partnerType === "vendor" ? "vendors" : "venues")
      .doc(catalogDocId)
      .get();
    if (catalogSnap.exists) catalogDoc = asRecord(catalogSnap.data());
    return { partner, documents, inventory, catalogDoc };
  }

  static async approvePartner(
    adminUid: string,
    partnerId: string
  ): Promise<{
    partner: PartnerOnboardingRecord;
    catalogDocId: string;
    catalogType: PartnerType;
    alreadyApproved?: boolean;
  }> {
    const ref = db.collection(PARTNER_ONBOARDING_COLLECTION).doc(partnerId);
    const snap = await ref.get();
    if (!snap.exists) {
      throw platformError("Partner not found.", 404, "PARTNER_NOT_FOUND");
    }
    const partner = { ...asRecord(snap.data()), partnerId } as PartnerOnboardingRecord;
    if (partner.status === "approved") {
      return {
        partner,
        catalogDocId: partner.catalogDocId || partnerCatalogDocId(partner.partnerType, partnerId),
        catalogType: partner.partnerType,
        alreadyApproved: true,
      };
    }
    if (!["submitted", "under_review"].includes(String(partner.status))) {
      throw platformError(
        `Only submitted partners can be approved (current status: ${partner.status}).`,
        409,
        "PARTNER_NOT_SUBMITTED"
      );
    }

    const missingFields = validateOnboardingMandatory(partner);
    if (missingFields.length > 0) {
      throw new PlatformApiError(
        `Partner profile is incomplete: ${missingFields.join(", ")}`,
        409,
        "PARTNER_VALIDATION_FAILED",
        { missingFields }
      );
    }

    const documents = await this.listDocuments(partnerId);
    const hasVerificationDoc = documents.some(
      (d) =>
        (PARTNER_VERIFICATION_DOCUMENT_TYPES as string[]).includes(String(d.type)) &&
        (d.storage !== "metadata_only" || Boolean(d.url))
    );
    const digilockerVerified = asRecord(partner.digilocker).verified === true;
    if (!hasVerificationDoc && !digilockerVerified) {
      throw platformError(
        "Approval requires at least one verification document (id_proof, gst_certificate, trade_licence, etc.) or a DigiLocker-verified document.",
        409,
        "PARTNER_DOCUMENTS_REQUIRED"
      );
    }

    const now = nowIso();
    const catalogType = partner.partnerType;
    const catalogDocId = partner.catalogDocId || partnerCatalogDocId(catalogType, partnerId);
    const portfolioUrls = documents
      .filter((d) => d.type === "portfolio" && d.storage === "url" && d.url)
      .map((d) => String(d.url));
    const catalogFields = buildPublishedCatalogFields({ ...partner, catalogDocId }, portfolioUrls, now);

    const catalogRef = db
      .collection(catalogType === "vendor" ? "vendors" : "venues")
      .doc(catalogDocId);
    const existingCatalogSnap = await catalogRef.get();
    const existingCatalog = existingCatalogSnap.exists ? asRecord(existingCatalogSnap.data()) : {};
    await catalogRef.set(
      stripUndefined({
        ...existingCatalog,
        ...catalogFields,
        approvalStatus: "approved",
        verified: true,
        status: "active",
        publishedAt: now,
        createdAt: existingCatalog.createdAt || partner.createdAt || now,
        updatedAt: now,
      })
    );

    const updated: PartnerOnboardingRecord = {
      ...partner,
      status: "approved",
      approvalStatus: "approved",
      verified: true,
      rejectionReason: null,
      catalogDocId,
      catalogType,
      approvedAt: now,
      approvedBy: adminUid,
      publishedAt: now,
      updatedAt: now,
    };
    await ref.set(stripUndefined(updated));

    try {
      await db.collection("audit_logs").add({
        action: "approve_partner",
        targetId: partnerId,
        targetType: "partner_onboarding",
        adminId: adminUid,
        timestamp: now,
        details: { partnerType: catalogType, catalogDocId, digilockerVerified },
      });
    } catch {
      // Audit logging is best-effort and never blocks approval.
    }

    return { partner: updated, catalogDocId, catalogType };
  }

  static async rejectPartner(
    adminUid: string,
    partnerId: string,
    reasonInput: unknown
  ): Promise<{ partner: PartnerOnboardingRecord }> {
    const reason = cleanString(reasonInput, 1000);
    if (!reason) {
      throw platformError("Rejection reason is required.", 400, "REJECTION_REASON_REQUIRED");
    }
    const ref = db.collection(PARTNER_ONBOARDING_COLLECTION).doc(partnerId);
    const snap = await ref.get();
    if (!snap.exists) {
      throw platformError("Partner not found.", 404, "PARTNER_NOT_FOUND");
    }
    const partner = { ...asRecord(snap.data()), partnerId } as PartnerOnboardingRecord;
    if (partner.status === "approved") {
      throw platformError(
        "Approved partners cannot be rejected through onboarding review. Suspend the public listing instead.",
        409,
        "PARTNER_ALREADY_APPROVED"
      );
    }
    const now = nowIso();
    const updated: PartnerOnboardingRecord = {
      ...partner,
      status: "rejected",
      approvalStatus: "rejected",
      verified: false,
      rejectionReason: reason,
      rejectedAt: now,
      rejectedBy: adminUid,
      updatedAt: now,
    };
    await ref.set(stripUndefined(updated));

    // Keep draft catalog record non-public and marked rejected (existing public records untouched).
    const catalogDocId = partner.catalogDocId || partnerCatalogDocId(partner.partnerType, partnerId);
    const catalogRef = db
      .collection(partner.partnerType === "vendor" ? "vendors" : "venues")
      .doc(catalogDocId);
    const catalogSnap = await catalogRef.get();
    if (catalogSnap.exists) {
      const existing = asRecord(catalogSnap.data());
      if (existing.status !== "active" || existing.approvalStatus !== "approved") {
        await catalogRef.set(
          stripUndefined({
            ...existing,
            approvalStatus: "rejected",
            verified: false,
            status: "draft",
            updatedAt: now,
          })
        );
      }
    }

    try {
      await db.collection("audit_logs").add({
        action: "reject_partner",
        targetId: partnerId,
        targetType: "partner_onboarding",
        adminId: adminUid,
        timestamp: now,
        details: { reason },
      });
    } catch {
      // best-effort audit
    }
    return { partner: updated };
  }

  // ── Partner inventory (CRUD delegated to PartnerInventoryService) ───────────

  static async listInventory(uid: string, categoryId?: string): Promise<any[]> {
    const { PartnerInventoryService } = await import("./partner_inventory_service");
    return PartnerInventoryService.list(uid, { categoryId });
  }

  // ── Partner leads ───────────────────────────────────────────────────────────

  static async createLead(
    user: { uid: string },
    body: Record<string, any>
  ): Promise<{ lead: Record<string, any> }> {
    const input = asRecord(body);
    const type = cleanString(input.type ?? input.partnerType, 20).toLowerCase();
    if (!(PARTNER_LEAD_TYPES as readonly string[]).includes(type)) {
      throw platformError("type must be 'vendor' or 'venue'.", 400, "INVALID_LEAD_TYPE");
    }
    const name = cleanString(input.name ?? input.businessName, 200);
    if (!name) throw platformError("name is required.", 400, "LEAD_NAME_REQUIRED");
    const phone = cleanString(input.phone ?? input.primaryPhone, 40);
    if (!isValidPhone(phone)) {
      throw platformError("A valid phone number is required.", 400, "LEAD_PHONE_REQUIRED");
    }
    const now = nowIso();
    const ref = db.collection(PARTNER_LEADS_COLLECTION).doc();
    const lead = {
      leadId: String(ref.id),
      type,
      name,
      category: cleanString(input.category, 200) || null,
      contactPerson: cleanString(input.contactPerson ?? input.contactName, 200) || null,
      phone,
      whatsapp: cleanString(input.whatsapp, 40) || null,
      city: cleanString(input.city, 120) || null,
      notes: cleanString(input.notes ?? input.note, 2000) || null,
      eventId: cleanString(input.eventId, 200) || null,
      userId: cleanString(user?.uid, 200),
      requestedUserId: cleanString(input.userId, 200) || null,
      status: "new" as PartnerLeadStatus,
      statusHistory: [] as Array<Record<string, any>>,
      createdAt: now,
      updatedAt: now,
    };
    await ref.set(stripUndefined(lead));
    return { lead };
  }

  static async listMyLeads(uid: string): Promise<Record<string, any>[]> {
    const snap = await db
      .collection(PARTNER_LEADS_COLLECTION)
      .where("userId", "==", uid)
      .limit(200)
      .get();
    return mapDocList(snap)
      .map(({ id, data }): Record<string, any> => ({ ...data, leadId: String(data.leadId || id) }))
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  }

  static async listLeadsForAdmin(status?: string): Promise<Record<string, any>[]> {
    const col = db.collection(PARTNER_LEADS_COLLECTION);
    const snap = status
      ? await col.where("status", "==", status).limit(200).get()
      : await col.limit(200).get();
    return mapDocList(snap)
      .map(({ id, data }): Record<string, any> => ({ ...data, leadId: String(data.leadId || id) }))
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  }

  static async updateLeadForAdmin(
    adminUid: string,
    leadId: string,
    body: Record<string, any>
  ): Promise<{ lead: Record<string, any> }> {
    const input = asRecord(body);
    const status = cleanString(input.status, 40).toLowerCase();
    if (!(PARTNER_LEAD_STATUSES as readonly string[]).includes(status)) {
      throw platformError(
        `Invalid status. Allowed: ${PARTNER_LEAD_STATUSES.join(", ")}`,
        400,
        "INVALID_LEAD_STATUS"
      );
    }
    const ref = db.collection(PARTNER_LEADS_COLLECTION).doc(leadId);
    const snap = await ref.get();
    if (!snap.exists) {
      throw platformError("Lead not found.", 404, "LEAD_NOT_FOUND");
    }
    const existing = asRecord(snap.data());
    const now = nowIso();
    const note = cleanString(input.note, 2000);
    const history = Array.isArray(existing.statusHistory) ? [...existing.statusHistory] : [];
    history.push({
      status,
      ...(note ? { note } : {}),
      by: adminUid,
      at: now,
    });
    const updated = {
      ...existing,
      leadId: String(existing.leadId || leadId),
      status,
      statusHistory: history,
      ...(note ? { lastNote: note } : {}),
      updatedAt: now,
      updatedBy: adminUid,
    };
    await ref.set(stripUndefined(updated));
    return { lead: updated };
  }

  // ── Public suggestions (approved + verified + active only) ──────────────────

  static async listPublicSuggestions(params: {
    type?: string;
    city?: string;
    categoryId?: string;
    q?: string;
    minCapacity?: number;
    maxBudget?: number;
    limit?: number;
  }): Promise<{
    items: Array<{
      id: string;
      type: PartnerType;
      name: string;
      categoryIds: string[];
      city: string;
      capacity?: number;
      priceFrom?: number;
      image?: string;
      verified: true;
    }>;
  }> {
    const typeParam = cleanString(params.type, 20).toLowerCase();
    if (typeParam && typeParam !== "vendor" && typeParam !== "venue") {
      throw platformError("type must be 'vendor' or 'venue'.", 400, "INVALID_SUGGESTION_TYPE");
    }
    const collections: PartnerType[] = typeParam ? [typeParam as PartnerType] : ["vendor", "venue"];
    const limit = Math.min(50, Math.max(1, Number(params.limit) || 20));
    const cityFilter = cleanString(params.city, 120).toLowerCase();
    const categoryFilter = cleanString(params.categoryId, 120);
    const qFilter = cleanString(params.q, 200).toLowerCase();
    const minCapacity =
      params.minCapacity !== undefined && Number.isFinite(Number(params.minCapacity))
        ? Number(params.minCapacity)
        : undefined;
    const maxBudget =
      params.maxBudget !== undefined && Number.isFinite(Number(params.maxBudget))
        ? Number(params.maxBudget)
        : undefined;

    const rawItems: Array<{ id: string; type: PartnerType; data: Record<string, any> }> = [];
    for (const type of collections) {
      const colName = type === "vendor" ? "vendors" : "venues";
      let snap: any;
      try {
        snap = await db
          .collection(colName)
          .where("status", "==", "active")
          .where("approvalStatus", "==", "approved")
          .where("verified", "==", true)
          .limit(200)
          .get();
      } catch {
        // Fallback for environments without composite/merge index support: query by status only.
        snap = await db.collection(colName).where("status", "==", "active").limit(200).get();
      }
      for (const { id, data } of mapDocList(snap)) {
        // Hard guards: unapproved/scraped/unverified records must never appear.
        if (data.status !== "active") continue;
        if (data.approvalStatus !== "approved") continue;
        if (data.verified !== true) continue;
        rawItems.push({ id, type, data });
      }
    }

    const mapped = rawItems
      .map(({ id, type, data }) => {
        const categoryIds = cleanStringArray(data.categoryIds, 50);
        const name = cleanString(
          data.displayName ||
            (type === "vendor" ? data.businessName || data.name : data.name || data.businessName),
          200
        );
        const city = cleanString(data.city, 120);
        const capacity =
          type === "venue" && Number.isFinite(Number(data.capacity)) && Number(data.capacity) > 0
            ? Number(data.capacity)
            : undefined;
        const priceFrom =
          Number.isFinite(Number(data.priceFrom)) && Number(data.priceFrom) > 0
            ? Number(data.priceFrom)
            : undefined;
        const image =
          type === "vendor"
            ? (Array.isArray(data.portfolioImages) && data.portfolioImages[0]) ||
              (Array.isArray(data.images) && data.images[0]) ||
              undefined
            : (Array.isArray(data.images) && data.images[0]) ||
              (Array.isArray(data.portfolioImages) && data.portfolioImages[0]) ||
              undefined;
        return {
          id,
          type,
          name,
          categoryIds,
          city,
          ...(capacity !== undefined ? { capacity } : {}),
          ...(priceFrom !== undefined ? { priceFrom } : {}),
          ...(image ? { image: String(image) } : {}),
          verified: true as const,
        };
      })
      .filter((item) => {
        if (!item.name) return false;
        if (cityFilter && !item.city.toLowerCase().includes(cityFilter)) return false;
        if (categoryFilter && !item.categoryIds.includes(categoryFilter)) return false;
        if (minCapacity !== undefined) {
          if (item.type !== "venue" || typeof item.capacity !== "number" || item.capacity < minCapacity) {
            return false;
          }
        }
        if (maxBudget !== undefined) {
          if (typeof item.priceFrom === "number" && item.priceFrom > maxBudget) return false;
        }
        if (qFilter) {
          const hay = `${item.name} ${item.city} ${item.categoryIds.join(" ")}`.toLowerCase();
          if (!hay.includes(qFilter)) return false;
        }
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, limit);

    return { items: mapped };
  }
}
