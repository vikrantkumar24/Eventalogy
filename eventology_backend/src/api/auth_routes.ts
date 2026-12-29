import { Router, Request, Response } from "express";
import { createHash, randomBytes } from "crypto";
import { getAuth } from "firebase-admin/auth";
import { db } from "../config/firebase";
import { FieldValue } from "firebase-admin/firestore";
import { verifyFirebaseToken } from "../middleware/auth";

const router = Router();
const STUDIO_HANDOFF_CODES = "auth_studio_handoff_codes";
const STUDIO_HANDOFF_TTL_MS = 120_000;

function handoffHash(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

const MAX_TEXT = 500;

function cleanText(value: unknown, max = MAX_TEXT): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

function cleanNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function cleanStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

async function grantVendorClaims(uid: string, vendorId: string) {
  const userRecord = await getAuth().getUser(uid);
  const existingClaims = userRecord.customClaims || {};
  const nextRole = existingClaims.role === "admin" ? "admin" : "vendor";
  await getAuth().setCustomUserClaims(uid, {
    ...existingClaims,
    role: nextRole,
    vendorId,
  });
  await db.collection("users").doc(uid).set(
    {
      role: nextRole,
      vendorId,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );
}

/**
 * POST /api/auth/register-vendor
 *
 * Called during vendor signup. The client has already created a Firebase Auth
 * account. This endpoint:
 *   1. Verifies the Firebase ID token (ensures caller is authenticated)
 *   2. Validates required vendor fields
 *   3. Sets Firebase Custom Claim: { role: 'vendor', vendorId }
 *   4. Creates the Firestore vendor document (or heals claims for an existing one)
 *   5. Updates users/{uid} role field to 'vendor' (informational mirror)
 *   6. Returns vendorId
 *
 * SECURITY:
 *   - Caller must be authenticated (verifyFirebaseToken)
 *   - Role is set by the server - the client CANNOT self-assign 'vendor'
 *   - A user can only register ONE vendor account per UID
 *   - Protected fields (verified, status, rating, payoutStatus) are server-set only
 */
router.post("/register-vendor", verifyFirebaseToken, async (req: Request, res: Response) => {
  try {
    const uid = (req as any).user.uid;
    const body = (req.body || {}) as Record<string, unknown>;
    const businessName = cleanText(body.businessName, 200);
    const ownerName = cleanText(body.ownerName, 200);
    const categoryIds = cleanStringArray(body.categoryIds);

    if (!businessName || businessName.length < 2) {
      return res.status(400).json({ error: "Business name is required (at least 2 characters)." });
    }
    if (!ownerName || ownerName.length < 2) {
      return res.status(400).json({ error: "Owner name is required (at least 2 characters)." });
    }
    if (categoryIds.length === 0) {
      return res.status(400).json({ error: "Choose at least one service category." });
    }

    const existingSnap = await db
      .collection("vendors")
      .where("userId", "==", uid)
      .limit(1)
      .get();

    if (!existingSnap.empty) {
      const existingId = existingSnap.docs[0].id;
      await grantVendorClaims(uid, existingId);
      return res.status(200).json({
        success: true,
        vendorId: existingId,
        existing: true,
        message: "Vendor account already exists and permissions are active.",
      });
    }

    const vendorRef = db.collection("vendors").doc();
    const vendorId = vendorRef.id;

    const vendorData: Record<string, unknown> = {
      vendorId,
      userId: uid,
      businessName,
      ownerName,
      tradeName: cleanText(body.tradeName, 200) ?? businessName,
      legalEntityName: cleanText(body.legalEntityName, 200),
      entityType: cleanText(body.entityType, 80),
      phone: cleanText(body.phone, 40),
      opsEmergencyPhone: cleanText(body.opsEmergencyPhone, 40),
      email: cleanText(body.email, 200),
      locationId: cleanText(body.locationId, 120),
      categoryIds,
      serviceIds: cleanStringArray(body.serviceIds),
      gstNumber: cleanText(body.gstNumber, 40),
      panNumber: cleanText(body.panNumber, 40),
      description: cleanText(body.description, 1500),
      status: "pending",
      verified: false,
      rating: null,
      pricingModel: null,
      portfolioImages: [],
      // Business/commercial details submitted in the partner application
      bankAccountHolder: cleanText(body.bankAccountHolder, 200),
      bankName: cleanText(body.bankName, 200),
      accountNumber: cleanText(body.accountNumber, 80),
      ifscCode: cleanText(body.ifscCode, 40),
      accountType: cleanText(body.accountType, 40),
      payoutStatus: "pending_verification",
      insurancePolicyNumber: cleanText(body.insurancePolicyNumber, 120),
      cancellationPolicy: cleanText(body.cancellationPolicy, 80),
      escrowTermsAccepted: body.escrowTermsAccepted === true,
      // Onboarding gate: availability must be configured explicitly before activation
      availabilityConfigured: false,
      availabilityUpdatedAt: null,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: null,
    };

    if (body.equipmentManifest && typeof body.equipmentManifest === "object" && !Array.isArray(body.equipmentManifest)) {
      const rawManifest = body.equipmentManifest as Record<string, unknown>;
      vendorData.equipmentManifest = {
        summary: cleanText(rawManifest.summary, 1500),
        categories: cleanStringArray(rawManifest.categories),
      };
    }

    const maxPower = cleanNumber(body.maxPowerDrawKva);
    if (maxPower !== null && maxPower >= 0) vendorData.maxPowerDrawKva = maxPower;
    const crewCount = cleanNumber(body.coreCrewHeadcount);
    if (crewCount !== null && crewCount >= 0) {
      vendorData.coreCrewHeadcount = Math.round(crewCount);
    }
    const setupLead = cleanNumber(body.setupLeadTimeHours);
    if (setupLead !== null && setupLead >= 0) vendorData.setupLeadTimeHours = setupLead;
    const strikeTime = cleanNumber(body.strikeTimeHours);
    if (strikeTime !== null && strikeTime >= 0) vendorData.strikeTimeHours = strikeTime;
    const baseDayRatePaise = cleanNumber(body.baseDayRatePaise);
    if (baseDayRatePaise !== null && baseDayRatePaise >= 0) {
      vendorData.baseDayRatePaise = Math.round(baseDayRatePaise);
    }
    const sparePolicy = cleanText(body.spareEquipmentPolicy, 1000);
    if (sparePolicy) vendorData.spareEquipmentPolicy = sparePolicy;

    await vendorRef.set(vendorData);
    await grantVendorClaims(uid, vendorId);

    return res.status(201).json({
      success: true,
      vendorId,
      availabilityConfigured: false,
      onboardingNextStep: "availability",
      message:
        "Vendor account created. Complete your availability setup (operating days, hours, and capacity) while your partner profile is pending review.",
    });
  } catch (err: any) {
    console.error("[register-vendor] Error:", err);
    return res.status(500).json({ error: "Failed to register vendor account" });
  }
});

/**
 * POST /api/auth/vendor-role
 *
 * Healing endpoint for vendor accounts created before server-side registration
 * was wired. Verifies the vendor owns a vendor document, then ensures the
 * custom claims (role: vendor, vendorId) are set.
 */
router.post("/vendor-role", verifyFirebaseToken, async (req: Request, res: Response) => {
  try {
    const uid = (req as any).user.uid;
    const existingSnap = await db
      .collection("vendors")
      .where("userId", "==", uid)
      .limit(1)
      .get();

    if (existingSnap.empty) {
      return res.status(404).json({ error: "No vendor profile found for this account." });
    }

    const vendorId = existingSnap.docs[0].id;
    await grantVendorClaims(uid, vendorId);
    return res.status(200).json({ success: true, vendorId });
  } catch (err: any) {
    console.error("[vendor-role] Error:", err);
    return res.status(500).json({ error: "Failed to update vendor permissions" });
  }
});

/**
 * POST /api/auth/studio-handoff
 *
 * Creates a short-lived, single-use code for opening the web 3D Studio in an
 * in-app browser (Android WebView). Only the authenticated app user receives it.
 */
router.post("/studio-handoff", verifyFirebaseToken, async (req: Request, res: Response) => {
  try {
    const uid = (req as any).user?.uid;
    if (!uid) return res.status(401).json({ error: "Sign in is required." });
    const code = randomBytes(24).toString("hex");
    const now = Date.now();
    await db.collection(STUDIO_HANDOFF_CODES).doc(handoffHash(code)).set({
      uid,
      createdAt: now,
      expiresAt: now + STUDIO_HANDOFF_TTL_MS,
    });
    return res.status(201).json({ code, expiresInSeconds: Math.floor(STUDIO_HANDOFF_TTL_MS / 1000) });
  } catch (err) {
    console.error("[studio-handoff] Error:", err);
    return res.status(500).json({ error: "Could not prepare Studio sign-in." });
  }
});

/**
 * POST /api/auth/studio-handoff/exchange
 *
 * Redeems a one-time code for a Firebase custom token. The code is deleted
 * inside a transaction so replay is impossible.
 */
router.post("/studio-handoff/exchange", async (req: Request, res: Response) => {
  const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
  if (!/^[a-f0-9]{48}$/.test(code)) {
    return res.status(400).json({ error: "Invalid sign-in code." });
  }
  try {
    const ref = db.collection(STUDIO_HANDOFF_CODES).doc(handoffHash(code));
    const uid = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return "";
      const data = snap.data() as any;
      tx.delete(ref);
      if (!data?.uid || typeof data?.expiresAt !== "number" || data.expiresAt < Date.now()) {
        return "";
      }
      return String(data.uid);
    });
    if (!uid) {
      return res.status(401).json({
        error: "This sign-in link is invalid, expired or was already used. Go back to the app and try again.",
      });
    }
    const userRecord = await getAuth().getUser(uid);
    const customToken = await getAuth().createCustomToken(uid, userRecord.customClaims || {});
    return res.json({ customToken, uid });
  } catch (err: any) {
    const status = typeof err?.status === "number" ? err.status : 500;
    if (status >= 500) console.error("[studio-handoff/exchange] Error:", err);
    return res.status(status).json({
      error: status < 500 ? err.message : "Could not complete Studio sign-in.",
    });
  }
});

export default router;
