/**
 * DigiLocker integration for partner KYC documents (Eventalogy V2).
 *
 * Fail-closed: when DIGILOCKER_CLIENT_ID / DIGILOCKER_CLIENT_SECRET /
 * DIGILOCKER_REDIRECT_URI are missing, start/status report configured:false
 * (start returns HTTP 503). Documents/verification flags are only marked
 * verified from a real provider result — never assumed.
 */

import crypto from "crypto";
import { db } from "../config/firebase";
import { asRecord, cleanString, platformError, stripUndefined } from "./platform_v2_common";

const DIGILOCKER_STATES_COLLECTION = "partner_digilocker_states";
const DIGILOCKER_LINKS_COLLECTION = "partner_digilocker_links";
const PARTNER_DOCUMENTS_COLLECTION = "partner_documents";
const PARTNER_ONBOARDING_COLLECTION = "partner_onboarding";
const STATE_TTL_MS = 10 * 60 * 1000;

const DEFAULT_AUTH_URL = "https://api.digilocker.gov.in/public/oauth2/1/authorize";
const DEFAULT_TOKEN_URL = "https://api.digilocker.gov.in/public/oauth2/1/token";
const DEFAULT_USER_URL = "https://api.digilocker.gov.in/public/oauth2/1/user";
const DEFAULT_DOCS_URL = "https://api.digilocker.gov.in/public/oauth2/1/files";

export interface DigiLockerConfig {
  configured: boolean;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  authUrl: string;
  tokenUrl: string;
  userUrl: string;
  docsUrl: string;
}

function getDigiLockerConfig(): DigiLockerConfig {
  const clientId = cleanString(process.env.DIGILOCKER_CLIENT_ID, 300);
  const clientSecret = cleanString(process.env.DIGILOCKER_CLIENT_SECRET, 500);
  const redirectUri = cleanString(process.env.DIGILOCKER_REDIRECT_URI, 1000);
  return {
    configured: Boolean(clientId && clientSecret && redirectUri),
    clientId,
    clientSecret,
    redirectUri,
    authUrl: cleanString(process.env.DIGILOCKER_AUTH_URL, 1000) || DEFAULT_AUTH_URL,
    tokenUrl: cleanString(process.env.DIGILOCKER_TOKEN_URL, 1000) || DEFAULT_TOKEN_URL,
    userUrl: cleanString(process.env.DIGILOCKER_USER_URL, 1000) || DEFAULT_USER_URL,
    docsUrl: cleanString(process.env.DIGILOCKER_DOCS_URL, 1000) || DEFAULT_DOCS_URL,
  };
}

export interface DigiLockerStatus {
  configured: boolean;
  linked: boolean;
  verified: boolean;
  provider: "digilocker";
  linkedAt: string | null;
  providerUserId?: string | null;
  documents: Array<Record<string, any>>;
}

export class PartnerDigiLockerService {
  static getConfig(): DigiLockerConfig {
    return getDigiLockerConfig();
  }

  static async getStatus(uid: string): Promise<DigiLockerStatus> {
    const config = getDigiLockerConfig();
    let link: Record<string, any> = {};
    try {
      const linkSnap = await db.collection(DIGILOCKER_LINKS_COLLECTION).doc(uid).get();
      if (linkSnap.exists) link = asRecord(linkSnap.data());
    } catch {
      link = {};
    }
    if (!link.linked) {
      try {
        const partnerSnap = await db.collection(PARTNER_ONBOARDING_COLLECTION).doc(uid).get();
        if (partnerSnap.exists) {
          const dl = asRecord(asRecord(partnerSnap.data()).digilocker);
          if (dl.linked) link = dl;
        }
      } catch {
        // ignore
      }
    }
    let documents: Array<Record<string, any>> = Array.isArray(link.documents) ? link.documents : [];
    try {
      const docsSnap = await db
        .collection(PARTNER_DOCUMENTS_COLLECTION)
        .where("partnerId", "==", uid)
        .limit(100)
        .get();
      const linkedDocs = (docsSnap.docs || [])
        .map((d: any) => asRecord(typeof d.data === "function" ? d.data() : d.data))
        .filter((d: any) => d.source === "digilocker")
        .map((d: any) => ({
          documentId: d.documentId,
          type: d.type,
          name: d.name,
          mimeType: d.mimeType,
          size: d.size,
          verified: d.verified === true,
          source: "digilocker",
          createdAt: d.createdAt,
        }));
      if (linkedDocs.length > 0) documents = linkedDocs;
    } catch {
      // keep link.documents fallback
    }
    return {
      configured: config.configured,
      linked: link.linked === true,
      verified: link.verified === true,
      provider: "digilocker",
      linkedAt: link.linkedAt ? String(link.linkedAt) : null,
      providerUserId: link.providerUserId ?? null,
      documents,
    };
  }

  static async start(uid: string): Promise<{
    configured: true;
    url: string;
    state: string;
    expiresAt: string;
  }> {
    const config = getDigiLockerConfig();
    if (!config.configured) {
      throw platformError(
        "DigiLocker is not configured on this server (missing DIGILOCKER_CLIENT_ID, DIGILOCKER_CLIENT_SECRET or DIGILOCKER_REDIRECT_URI).",
        503,
        "DIGILOCKER_NOT_CONFIGURED",
        { configured: false }
      );
    }
    const state = crypto.randomBytes(24).toString("hex");
    const now = Date.now();
    const expiresAt = new Date(now + STATE_TTL_MS).toISOString();
    await db
      .collection(DIGILOCKER_STATES_COLLECTION)
      .doc(state)
      .set({ state, uid, createdAt: new Date(now).toISOString(), expiresAt });

    const params = new URLSearchParams({
      response_type: "code",
      client_id: config.clientId,
      redirect_uri: config.redirectUri,
      state,
      scope: "openid",
    });
    const separator = config.authUrl.includes("?") ? "&" : "?";
    return {
      configured: true,
      url: `${config.authUrl}${separator}${params.toString()}`,
      state,
      expiresAt,
    };
  }

  static async handleCallback(query: Record<string, any>): Promise<{
    configured: true;
    linked: true;
    verified: boolean;
    uid: string;
    documents: Array<Record<string, any>>;
    message: string;
  }> {
    const config = getDigiLockerConfig();
    if (!config.configured) {
      throw platformError(
        "DigiLocker is not configured on this server.",
        503,
        "DIGILOCKER_NOT_CONFIGURED",
        { configured: false }
      );
    }
    if (query.error) {
      throw platformError(
        `DigiLocker authorization was denied or failed: ${cleanString(query.error, 200)}`,
        400,
        "DIGILOCKER_DENIED"
      );
    }
    const code = cleanString(query.code, 4000);
    const state = cleanString(query.state, 200);
    if (!code || !state) {
      throw platformError("code and state are required.", 400, "DIGILOCKER_MISSING_PARAMS");
    }
    const stateRef = db.collection(DIGILOCKER_STATES_COLLECTION).doc(state);
    const stateSnap = await stateRef.get();
    if (!stateSnap.exists) {
      throw platformError("DigiLocker state is invalid or already used.", 400, "DIGILOCKER_INVALID_STATE");
    }
    const stateData = asRecord(stateSnap.data());
    const expiresMs = new Date(String(stateData.expiresAt || "")).getTime();
    if (!Number.isFinite(expiresMs) || Date.now() > expiresMs) {
      try {
        await stateRef.delete();
      } catch {
        // ignore
      }
      throw platformError("DigiLocker state has expired. Start the link again.", 400, "DIGILOCKER_STATE_EXPIRED");
    }
    const uid = cleanString(stateData.uid, 200);
    try {
      await stateRef.delete();
    } catch {
      // one-time use; ignore delete failure
    }

    // Exchange authorization code for an access token.
    const tokenRes = await fetch(config.tokenUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: config.redirectUri,
      }).toString(),
      signal: AbortSignal.timeout(15000),
    }).catch((err: any) => {
      throw platformError(
        `DigiLocker token request failed: ${err?.message || "network error"}`,
        502,
        "DIGILOCKER_TOKEN_EXCHANGE_FAILED"
      );
    });
    if (!tokenRes.ok) {
      throw platformError(
        `DigiLocker token exchange failed (HTTP ${tokenRes.status}).`,
        502,
        "DIGILOCKER_TOKEN_EXCHANGE_FAILED"
      );
    }
    const tokenJson = asRecord(await tokenRes.json().catch(() => ({})));
    const accessToken = cleanString(tokenJson.access_token, 4000);
    if (!accessToken) {
      throw platformError(
        "DigiLocker did not return an access token.",
        502,
        "DIGILOCKER_TOKEN_EXCHANGE_FAILED"
      );
    }

    // Fetch provider user profile + issued documents (best-effort for docs).
    let userJson: Record<string, any> = {};
    try {
      const userRes = await fetch(config.userUrl, {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
        signal: AbortSignal.timeout(15000),
      });
      if (userRes.ok) userJson = asRecord(await userRes.json().catch(() => ({})));
    } catch {
      userJson = {};
    }

    let docsRaw: any = null;
    try {
      const docsRes = await fetch(config.docsUrl, {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
        signal: AbortSignal.timeout(15000),
      });
      if (docsRes.ok) docsRaw = await docsRes.json().catch(() => null);
    } catch {
      docsRaw = null;
    }

    // Verified only when the provider explicitly returns verified: true.
    const verified = userJson.verified === true;
    const providerUserId = userJson.id || userJson.sub || userJson.digilocker_user_id || null;
    const docsList: any[] = Array.isArray(docsRaw)
      ? docsRaw
      : Array.isArray(docsRaw?.items)
      ? docsRaw.items
      : Array.isArray(docsRaw?.documents)
      ? docsRaw.documents
      : [];

    const now = new Date().toISOString();
    const linkedDocs: Array<Record<string, any>> = [];
    for (const rawDoc of docsList.slice(0, 50)) {
      const d = asRecord(rawDoc);
      const docTypeRaw = cleanString(d.type || d.documentType || d.doc_type, 60).toLowerCase();
      const type = /aadhaar|pan|dl|driving|passport|voter/.test(docTypeRaw) ? "id_proof" : "other";
      const docVerified = d.verified === true || verified;
      const docRef = db.collection(PARTNER_DOCUMENTS_COLLECTION).doc();
      const record = {
        documentId: String(docRef.id),
        partnerId: uid,
        type,
        name: cleanString(d.name || d.title || d.doc_name, 200) || "DigiLocker document",
        mimeType: cleanString(d.mimeType || d.mime_type, 120) || "application/octet-stream",
        size: Number(d.size) > 0 ? Math.round(Number(d.size)) : 0,
        source: "digilocker",
        storage: d.url ? "url" : "metadata_only",
        ...(d.url ? { url: cleanString(d.url, 2000) } : {}),
        providerDocumentId: cleanString(d.id || d.doc_id || d.uri, 300) || null,
        verified: docVerified,
        verifiedSource: docVerified ? "digilocker_provider" : null,
        createdAt: now,
        updatedAt: now,
      };
      await docRef.set(stripUndefined(record));
      linkedDocs.push(record);
    }

    const linkRecord = {
      uid,
      provider: "digilocker",
      linked: true,
      verified,
      linkedAt: now,
      providerUserId,
      documents: linkedDocs,
      updatedAt: now,
    };
    await db.collection(DIGILOCKER_LINKS_COLLECTION).doc(uid).set(stripUndefined(linkRecord));

    // Mirror onto onboarding doc when present (never marks the partner verified).
    try {
      const partnerRef = db.collection(PARTNER_ONBOARDING_COLLECTION).doc(uid);
      const partnerSnap = await partnerRef.get();
      if (partnerSnap.exists) {
        await partnerRef.update({
          digilocker: {
            linked: true,
            verified,
            linkedAt: now,
            provider: "digilocker",
            providerUserId,
            documentCount: linkedDocs.length,
          },
          updatedAt: now,
        });
      }
    } catch {
      // mirror is best-effort
    }

    return {
      configured: true,
      linked: true,
      verified,
      uid,
      documents: linkedDocs,
      message: verified
        ? "DigiLocker linked and provider-verified."
        : "DigiLocker linked. Provider did not return a verified result; manual admin document review still applies.",
    };
  }
}
