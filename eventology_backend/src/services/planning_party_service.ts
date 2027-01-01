/**
 * Family / group party co-planning (Eventalogy V2 — 31 Dec 2026).
 *
 * In-app only: parties share a design through authenticated endpoints, never a
 * public link. Roles: owner, editor (can edit plan), viewer (read-only).
 * Invite codes are unique 8-character alphanumeric codes.
 */

import crypto from "crypto";
import { db } from "../config/firebase";
import { DesignService, redactDesignPreviewShare } from "./design/design_service";
import {
  PAID_PARTY_MAX_MEMBERS,
  UNPAID_PARTY_MAX_MEMBERS,
  resolvePlanningPartyEntitlement,
} from "./planning_party_entitlement";
import {
  asRecord,
  cleanString,
  platformError,
  stripUndefined,
} from "./platform_v2_common";

export const PLANNING_PARTIES_COLLECTION = "planning_parties";

export type PlanningPartyRole = "owner" | "editor" | "viewer";
export type PlanningPartyStatus = "open" | "locked" | "completed";

/** One paid event plan includes up to 6 collaborators (owner + 5). */
export const MAX_PARTY_MEMBERS = PAID_PARTY_MAX_MEMBERS;
/** Unpaid parties are limited to 2 collaborators (owner + 1). */
export const UNPAID_MAX_PARTY_MEMBERS = UNPAID_PARTY_MAX_MEMBERS;

export interface PlanningPartyMember {
  uid: string;
  name: string;
  email: string;
  role: PlanningPartyRole;
  joinedAt: string;
}

export interface PlanningPartyRecord {
  partyId: string;
  code: string;
  ownerId: string;
  name: string;
  designId?: string | null;
  eventId?: string | null;
  status: PlanningPartyStatus;
  /** True when a paid/captured/confirmed payment is linked to the event/owner. */
  planPaid: boolean;
  maxMembers: number;
  seatLimit: number;
  members: PlanningPartyMember[];
  memberUids: string[];
  createdAt: string;
  updatedAt?: string;
  lockedAt?: string;
  finalizedAt?: string;
  finalizedBy?: string;
  [key: string]: any;
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateCodeCandidate(): string {
  const bytes = crypto.randomBytes(8);
  let out = "";
  for (let i = 0; i < 8; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

function memberName(user: any): string {
  return (
    cleanString(user?.name || user?.displayName, 200) ||
    cleanString(user?.email, 200) ||
    "Member"
  );
}

function memberEmail(user: any): string {
  return cleanString(user?.email, 200).toLowerCase();
}

function mapDocs(snap: any): Array<{ id: string; data: Record<string, any> }> {
  const docs = Array.isArray(snap?.docs) ? snap.docs : [];
  return docs.map((d: any) => ({
    id: String(d.id || ""),
    data: asRecord(typeof d.data === "function" ? d.data() : d.data),
  }));
}

function normalizeParty(id: string, data: Record<string, any>): PlanningPartyRecord {
  const members: PlanningPartyMember[] = Array.isArray(data.members)
    ? data.members.map((m: any) => ({
        uid: String(m.uid || ""),
        name: String(m.name || ""),
        email: String(m.email || ""),
        role: (m.role === "owner" || m.role === "editor" || m.role === "viewer"
          ? m.role
          : "viewer") as PlanningPartyRole,
        joinedAt: String(m.joinedAt || ""),
      }))
    : [];
  const status: PlanningPartyStatus =
    data.status === "locked" || data.status === "completed" ? data.status : "open";
  const planPaid = data.planPaid === true;
  const seatCap = planPaid ? PAID_PARTY_MAX_MEMBERS : UNPAID_PARTY_MAX_MEMBERS;
  const storedMax = Number(data.maxMembers);
  const maxMembers =
    Number.isFinite(storedMax) && storedMax > 0
      ? Math.min(seatCap, Math.max(1, Math.round(storedMax)))
      : seatCap;
  return {
    ...data,
    partyId: String(data.partyId || id),
    status,
    planPaid,
    maxMembers,
    seatLimit: maxMembers,
    members,
    memberUids: Array.from(new Set(members.map((m) => m.uid).filter(Boolean))),
  } as PlanningPartyRecord;
}

export class PlanningPartyService {
  private static async generateUniqueCode(): Promise<string> {
    for (let attempt = 0; attempt < 12; attempt++) {
      const code = generateCodeCandidate();
      const snap = await db
        .collection(PLANNING_PARTIES_COLLECTION)
        .where("code", "==", code)
        .limit(1)
        .get();
      if (!snap || snap.empty || (Array.isArray(snap.docs) && snap.docs.length === 0)) {
        return code;
      }
    }
    throw platformError("Could not allocate a unique party code.", 500, "PARTY_CODE_GENERATION_FAILED");
  }

  private static async readParty(partyId: string): Promise<PlanningPartyRecord> {
    const snap = await db.collection(PLANNING_PARTIES_COLLECTION).doc(partyId).get();
    if (!snap.exists) {
      throw platformError("Party not found.", 404, "PARTY_NOT_FOUND");
    }
    const data = asRecord(snap.data());
    return normalizeParty(partyId, { ...data, partyId: String(data.partyId || partyId) });
  }

  private static async saveParty(party: PlanningPartyRecord): Promise<PlanningPartyRecord> {
    const clean = stripUndefined({
      ...party,
      memberUids: Array.from(new Set((party.members || []).map((m) => m.uid).filter(Boolean))),
    });
    await db.collection(PLANNING_PARTIES_COLLECTION).doc(party.partyId).set(clean);
    return clean;
  }

  private static findMember(party: PlanningPartyRecord, uid: string): PlanningPartyMember | undefined {
    return (party.members || []).find((m) => m.uid === uid);
  }

  private static assertMember(
    party: PlanningPartyRecord,
    user: any,
    roles?: PlanningPartyRole[]
  ): PlanningPartyMember {
    const member = this.findMember(party, String(user?.uid || ""));
    if (!member) {
      throw platformError("You are not a member of this party.", 403, "PARTY_FORBIDDEN");
    }
    if (roles && !roles.includes(member.role)) {
      throw platformError(
        `This action requires party role: ${roles.join(" or ")}.`,
        403,
        "PARTY_ROLE_FORBIDDEN"
      );
    }
    return member;
  }

  /**
   * Re-evaluate paid-plan seat entitlement from linked event/payment records.
   * Persists planPaid/maxMembers/seatLimit only when they changed.
   */
  private static async refreshEntitlement(
    party: PlanningPartyRecord
  ): Promise<PlanningPartyRecord> {
    const entitlement = await resolvePlanningPartyEntitlement({
      ownerId: party.ownerId,
      eventId: party.eventId || null,
    });
    if (
      party.planPaid === entitlement.planPaid &&
      party.maxMembers === entitlement.maxMembers &&
      party.seatLimit === entitlement.seatLimit
    ) {
      return party;
    }
    const updated: PlanningPartyRecord = {
      ...party,
      planPaid: entitlement.planPaid,
      maxMembers: entitlement.maxMembers,
      seatLimit: entitlement.seatLimit,
      updatedAt: new Date().toISOString(),
    };
    return this.saveParty(updated);
  }

  /** Member-only loader used by party chat/AI endpoints. */
  static async requireMember(
    user: any,
    partyId: string
  ): Promise<{ party: PlanningPartyRecord; member: PlanningPartyMember }> {
    const party = await this.readParty(partyId);
    const member = this.assertMember(party, user);
    return { party, member };
  }

  static async createParty(
    user: any,
    body: Record<string, any>
  ): Promise<{ party: PlanningPartyRecord }> {
    const input = asRecord(body);
    const name = cleanString(input.name, 200);
    if (!name) {
      throw platformError("Party name is required.", 400, "PARTY_NAME_REQUIRED");
    }
    const uid = cleanString(user?.uid, 200);
    if (!uid) throw platformError("Authentication required.", 401, "UNAUTHENTICATED");
    const now = new Date().toISOString();
    const code = await this.generateUniqueCode();
    const designId = cleanString(input.designId, 200) || null;
    const eventId = cleanString(input.eventId, 200) || null;
    // Paid status is derived strictly from server-side payment/booking/event
    // records; any client-supplied planPaid flag is ignored.
    const entitlement = await resolvePlanningPartyEntitlement({ ownerId: uid, eventId });
    const ref = db.collection(PLANNING_PARTIES_COLLECTION).doc();
    const party: PlanningPartyRecord = {
      partyId: String(ref.id),
      code,
      ownerId: uid,
      name,
      designId,
      eventId,
      status: "open",
      planPaid: entitlement.planPaid,
      maxMembers: entitlement.maxMembers,
      seatLimit: entitlement.seatLimit,
      members: [
        {
          uid,
          name: memberName(user),
          email: memberEmail(user),
          role: "owner",
          joinedAt: now,
        },
      ],
      memberUids: [uid],
      createdAt: now,
      updatedAt: now,
    };
    await ref.set(stripUndefined(party));
    return { party };
  }

  static async listMine(user: any): Promise<PlanningPartyRecord[]> {
    const uid = cleanString(user?.uid, 200);
    if (!uid) return [];
    let snap: any;
    try {
      snap = await db
        .collection(PLANNING_PARTIES_COLLECTION)
        .where("memberUids", "array-contains", uid)
        .limit(100)
        .get();
    } catch {
      snap = await db.collection(PLANNING_PARTIES_COLLECTION).limit(100).get();
    }
    const normalized = mapDocs(snap)
      .map(({ id, data }) => normalizeParty(id, data))
      .filter((p) => p.memberUids.includes(uid));
    const refreshed: PlanningPartyRecord[] = [];
    for (const party of normalized) {
      refreshed.push(await this.refreshEntitlement(party));
    }
    return refreshed.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  }

  static async getParty(user: any, partyId: string): Promise<{ party: PlanningPartyRecord }> {
    const party = await this.readParty(partyId);
    this.assertMember(party, user);
    return { party: await this.refreshEntitlement(party) };
  }

  static async joinParty(
    user: any,
    body: Record<string, any>
  ): Promise<{ party: PlanningPartyRecord; alreadyMember: boolean }> {
    const input = asRecord(body);
    const rawCode = cleanString(input.code, 40).toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!/^[A-Z0-9]{8}$/.test(rawCode)) {
      throw platformError("Invite code must be 8 letters/numbers.", 400, "INVALID_PARTY_CODE");
    }
    let role: PlanningPartyRole = "editor";
    if (input.role !== undefined && input.role !== null && input.role !== "") {
      const requested = cleanString(input.role, 20).toLowerCase();
      if (requested !== "editor" && requested !== "viewer") {
        throw platformError("role must be 'editor' or 'viewer'.", 400, "INVALID_PARTY_ROLE");
      }
      role = requested;
    }
    const snap = await db
      .collection(PLANNING_PARTIES_COLLECTION)
      .where("code", "==", rawCode)
      .limit(1)
      .get();
    const docs = mapDocs(snap);
    if (docs.length === 0) {
      throw platformError("Invalid invite code.", 404, "PARTY_CODE_NOT_FOUND");
    }
    let party = normalizeParty(docs[0].id, docs[0].data);
    const uid = cleanString(user?.uid, 200);
    if (!uid) throw platformError("Authentication required.", 401, "UNAUTHENTICATED");
    if (party.status === "completed") {
      throw platformError("This event is completed. The party is read-only.", 409, "PARTY_COMPLETED");
    }
    if (party.status === "locked") {
      throw platformError("This party is locked and cannot accept new members.", 409, "PARTY_LOCKED");
    }
    // Re-evaluate paid-plan seats in case the linked event/payment changed.
    party = await this.refreshEntitlement(party);
    if (this.findMember(party, uid)) {
      return { party, alreadyMember: true };
    }
    if (party.members.length >= party.maxMembers) {
      const message = party.planPaid
        ? `This party is full. One paid event plan includes up to ${party.maxMembers} people.`
        : `This party is full. Unpaid parties include up to ${party.maxMembers} people (owner + 1). Upgrade to a paid event plan for up to ${MAX_PARTY_MEMBERS} collaborators.`;
      throw platformError(message, 409, "PARTY_FULL");
    }
    const now = new Date().toISOString();
    party.members.push({
      uid,
      name: memberName(user),
      email: memberEmail(user),
      role,
      joinedAt: now,
    });
    party.updatedAt = now;
    const saved = await this.saveParty(party);
    return { party: saved, alreadyMember: false };
  }

  static async updateMember(
    user: any,
    partyId: string,
    targetUid: string,
    body: Record<string, any>
  ): Promise<{ party: PlanningPartyRecord }> {
    const party = await this.readParty(partyId);
    this.assertMember(party, user, ["owner"]);
    const input = asRecord(body);
    const target = this.findMember(party, targetUid);
    if (!target) {
      throw platformError("Party member not found.", 404, "PARTY_MEMBER_NOT_FOUND");
    }
    if (target.role === "owner" || targetUid === party.ownerId) {
      throw platformError("The party owner cannot be removed or changed.", 400, "PARTY_OWNER_IMMUTABLE");
    }
    const now = new Date().toISOString();
    if (input.remove === true) {
      party.members = party.members.filter((m) => m.uid !== targetUid);
    } else {
      const role = cleanString(input.role, 20).toLowerCase();
      if (role !== "editor" && role !== "viewer") {
        throw platformError("role must be 'editor' or 'viewer'.", 400, "INVALID_PARTY_ROLE");
      }
      target.role = role;
    }
    party.updatedAt = now;
    const saved = await this.saveParty(party);
    return { party: saved };
  }

  static async lockParty(user: any, partyId: string): Promise<{ party: PlanningPartyRecord }> {
    const party = await this.readParty(partyId);
    this.assertMember(party, user, ["owner"]);
    if (party.status === "completed") {
      throw platformError("This event is completed. The party is read-only.", 409, "PARTY_COMPLETED");
    }
    if (party.status === "locked") {
      return { party };
    }
    const now = new Date().toISOString();
    party.status = "locked";
    party.lockedAt = now;
    party.updatedAt = now;
    const saved = await this.saveParty(party);
    return { party: saved };
  }

  static async finalizeParty(
    user: any,
    partyId: string
  ): Promise<{ party: PlanningPartyRecord; alreadyFinalized?: boolean }> {
    const party = await this.readParty(partyId);
    this.assertMember(party, user, ["owner"]);
    if (party.status === "completed") {
      throw platformError("This event is already completed.", 409, "PARTY_COMPLETED");
    }
    if (party.finalizedAt) {
      return { party, alreadyFinalized: true };
    }
    const now = new Date().toISOString();
    party.finalizedAt = now;
    party.finalizedBy = String(user.uid);
    party.status = "locked";
    party.lockedAt = party.lockedAt || now;
    party.updatedAt = now;
    const saved = await this.saveParty(party);
    return { party: saved };
  }

  /** Archive the party once the event is completed (owner only). */
  static async completeParty(user: any, partyId: string): Promise<{ party: PlanningPartyRecord }> {
    const party = await this.readParty(partyId);
    this.assertMember(party, user, ["owner"]);
    if (party.status === "completed") {
      return { party };
    }
    const now = new Date().toISOString();
    party.status = "completed";
    party.completedAt = now;
    party.updatedAt = now;
    const saved = await this.saveParty(party);
    return { party: saved };
  }

  static async getPartyDesign(user: any, partyId: string): Promise<{
    party: PlanningPartyRecord;
    design: Record<string, any>;
  }> {
    const party = await this.readParty(partyId);
    this.assertMember(party, user);
    if (!party.designId) {
      throw platformError("This party has no linked design.", 404, "PARTY_DESIGN_NOT_LINKED");
    }
    const design = await DesignService.getDesign(party.designId);
    if (!design) {
      throw platformError("Linked design was not found.", 404, "DESIGN_NOT_FOUND");
    }
    return {
      party,
      design: redactDesignPreviewShare(design as any) as Record<string, any>,
    };
  }

  static async revisePartyDesign(
    user: any,
    partyId: string,
    body: Record<string, any>
  ): Promise<{
    applied: boolean;
    design: Record<string, any> | null;
    historyEntryId?: string | null;
    previousEntryId?: string | null;
    reply?: string;
    party: PlanningPartyRecord;
  }> {
    const party = await this.readParty(partyId);
    this.assertMember(party, user, ["owner", "editor"]);
    if (party.status === "completed") {
      throw platformError("This event is completed. The party plan is read-only.", 409, "PARTY_COMPLETED");
    }
    if (party.status === "locked") {
      throw platformError("This party is locked; the plan can no longer be edited.", 409, "PARTY_LOCKED");
    }
    if (!party.designId) {
      throw platformError("This party has no linked design.", 404, "PARTY_DESIGN_NOT_LINKED");
    }
    const input = asRecord(body);
    const operations = input.operations;
    const prompt = cleanString(input.prompt, 1200);
    const expectedVersion =
      input.expectedVersion !== undefined && Number.isFinite(Number(input.expectedVersion))
        ? Number(input.expectedVersion)
        : undefined;
    const label = cleanString(input.label, 100) || undefined;

    // Reuse existing design revision service under the design owner's authority;
    // party role checks above gate who may call this.
    const designActor = { uid: party.ownerId, role: "user" as const };

    if (Array.isArray(operations)) {
      if (operations.length === 0) {
        throw platformError("operations must be a non-empty array.", 400, "INVALID_OPERATIONS");
      }
      if (operations.length > 500) {
        throw platformError("A single revision can contain at most 500 operations.", 400, "INVALID_OPERATIONS");
      }
      const result = await DesignService.reviseDesign(party.designId, designActor, operations as any, {
        expectedVersion,
        label: label || `Party edit: ${party.name}`,
      });
      party.updatedAt = new Date().toISOString();
      await this.saveParty(party);
      return {
        applied: true,
        design: redactDesignPreviewShare(result.design as any) as Record<string, any>,
        historyEntryId: result.historyEntryId,
        previousEntryId: result.previousEntryId ?? null,
        party,
      };
    }

    if (prompt) {
      // Optional natural-language edits reuse the existing design assistant service.
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { runDesignAssistant } = require("./design/design_chat_service");
      const result = await runDesignAssistant({
        designId: party.designId,
        user: designActor,
        message: prompt,
      });
      if (result && result.appliedOperations > 0 && result.design) {
        party.updatedAt = new Date().toISOString();
        await this.saveParty(party);
        return {
          applied: true,
          design: redactDesignPreviewShare(result.design as any) as Record<string, any>,
          reply: result.reply,
          party,
        };
      }
      if (result?.mode === "unavailable") {
        throw platformError(
          result.reply || "The AI design assistant is not available. Send explicit operations instead.",
          503,
          "DESIGN_PROMPT_UNAVAILABLE"
        );
      }
      return {
        applied: false,
        design: null,
        reply: result?.reply || "No plan changes were applied.",
        party,
      };
    }

    throw platformError(
      "Provide an operations array (or a prompt when the AI assistant is configured).",
      400,
      "REVISION_INPUT_REQUIRED"
    );
  }
}
