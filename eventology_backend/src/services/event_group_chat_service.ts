/**
 * Event Group Chat / Coordinator service (first implementation — 31 Dec 2026).
 *
 * One event-scoped room shared by:
 *   - host (the event customer/owner),
 *   - vendors (added to the room),
 *   - Eventalogy coordinator (admin/staff),
 *   - Stud (agent) + system messages.
 *
 * This is a backend data model + service. It does not call external LLMs; route
 * callers/agents can append "stud" messages via postStudMessage/postInternalMessage.
 */

import { randomUUID } from "crypto";
import { db } from "../config/firebase";

export type GroupChatParticipantRole = "host" | "vendor" | "coordinator" | "stud" | "system";
export type GroupChatSenderRole = GroupChatParticipantRole;

export interface GroupChatActor {
  uid?: string;
  role?: string;
  displayName?: string;
  vendorId?: string | null;
}

export interface GroupChatParticipant {
  participantId: string;
  role: GroupChatParticipantRole;
  displayName: string;
  userId?: string;
  vendorId?: string;
  addedAt: string;
  addedBy: string;
}

export interface EventGroupChatRoom {
  eventId: string;
  /** Response-only enrichment when the linked event document exists. */
  eventTitle?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  participants: GroupChatParticipant[];
}

export interface GroupChatMessage {
  messageId: string;
  eventId: string;
  senderRole: GroupChatSenderRole;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: string;
  metadata?: Record<string, any>;
}

export interface AddParticipantInput {
  role: "vendor" | "coordinator" | "host";
  userId?: string;
  vendorId?: string;
  displayName?: string;
}

export class GroupChatError extends Error {
  status: number;
  code: string;
  constructor(message: string, code: string, status = 400) {
    super(message);
    this.name = "GroupChatError";
    this.code = code;
    this.status = status;
  }
}

const ROOMS_COLLECTION = "event_group_chats";
const MESSAGES_COLLECTION = "event_group_chat_messages";
export const GROUP_CHAT_MAX_MESSAGE_LENGTH = 4000;

function asRecord(value: unknown): Record<string, any> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, any>)
    : {};
}

export class EventGroupChatService {
  private static readonly memoryRooms = new Map<string, EventGroupChatRoom>();
  private static readonly memoryMessages = new Map<string, GroupChatMessage>();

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
    this.memoryRooms.clear();
    this.memoryMessages.clear();
  }

  private static clone<T>(value: T): T {
    return value == null ? value : JSON.parse(JSON.stringify(value));
  }

  private static nowIso(): string {
    return new Date().toISOString();
  }

  private static async readRoom(eventId: string): Promise<EventGroupChatRoom | null> {
    if (this.shouldUseFirestore()) {
      const snap = await db.collection(ROOMS_COLLECTION).doc(eventId).get();
      if (!snap.exists) return null;
      return asRecord(snap.data()) as EventGroupChatRoom;
    }
    const room = this.memoryRooms.get(eventId);
    return room ? this.clone(room) : null;
  }

  private static async saveRoom(room: EventGroupChatRoom): Promise<void> {
    if (this.shouldUseFirestore()) {
      await db.collection(ROOMS_COLLECTION).doc(room.eventId).set(room);
    } else {
      this.memoryRooms.set(room.eventId, this.clone(room));
    }
  }

  private static async saveMessage(message: GroupChatMessage): Promise<void> {
    if (this.shouldUseFirestore()) {
      await db.collection(MESSAGES_COLLECTION).doc(message.messageId).set(message);
    } else {
      this.memoryMessages.set(message.messageId, this.clone(message));
    }
  }

  private static async readEvent(eventId: string): Promise<Record<string, any> | null> {
    if (this.shouldUseFirestore()) {
      try {
        const snap = await db.collection("events").doc(eventId).get();
        return snap.exists ? asRecord(snap.data()) : null;
      } catch {
        return null;
      }
    }
    return null;
  }

  private static isHostOrAdmin(room: EventGroupChatRoom, actor: GroupChatActor): boolean {
    if (actor.role === "admin") return true;
    return room.participants.some(
      (p) => p.role === "host" && Boolean(actor.uid) && p.userId === actor.uid
    );
  }

  private static findActorParticipant(
    room: EventGroupChatRoom,
    actor: GroupChatActor
  ): GroupChatParticipant | undefined {
    if (actor.role === "admin") {
      return room.participants.find((p) => p.role === "coordinator");
    }
    return room.participants.find((p) => {
      if (p.role === "stud" || p.role === "system") return false;
      if (actor.uid && p.userId === actor.uid) return true;
      if (actor.vendorId && p.vendorId === actor.vendorId) return true;
      return false;
    });
  }

  private static canAccessRoom(room: EventGroupChatRoom, actor: GroupChatActor): boolean {
    return this.isHostOrAdmin(room, actor) || Boolean(this.findActorParticipant(room, actor));
  }

  private static validateText(text: unknown): string {
    const cleaned = typeof text === "string" ? text.trim() : "";
    if (!cleaned) {
      throw new GroupChatError("Message text is required.", "GROUP_CHAT_TEXT_REQUIRED", 400);
    }
    if (cleaned.length > GROUP_CHAT_MAX_MESSAGE_LENGTH) {
      throw new GroupChatError(
        `Message text must be at most ${GROUP_CHAT_MAX_MESSAGE_LENGTH} characters.`,
        "GROUP_CHAT_TEXT_TOO_LONG",
        400
      );
    }
    return cleaned;
  }

  /**
   * Opens (creates if missing) the event group chat room. Only the event
   * owner/host or an admin can create it; default participants are host,
   * Eventalogy coordinator and Stud.
   */
  static async getOrCreateRoom(
    eventId: string,
    actor: GroupChatActor
  ): Promise<EventGroupChatRoom> {
    const id = String(eventId ?? "").trim();
    if (!id) throw new GroupChatError("eventId is required.", "GROUP_CHAT_EVENT_REQUIRED", 400);
    if (!actor?.uid) {
      throw new GroupChatError("Authenticated user required.", "GROUP_CHAT_AUTH_REQUIRED", 401);
    }

    const existing = await this.readRoom(id);
    if (existing) {
      if (!this.canAccessRoom(existing, actor)) {
        throw new GroupChatError(
          "You do not have access to this event group chat.",
          "GROUP_CHAT_FORBIDDEN",
          403
        );
      }
      return existing;
    }

    const eventDoc = await this.readEvent(id);
    if (!eventDoc) {
      throw new GroupChatError("Event was not found.", "GROUP_CHAT_EVENT_NOT_FOUND", 404);
    }
    const ownerId = String(eventDoc.customerId ?? eventDoc.userId ?? "").trim();
    if (actor.role !== "admin" && (!ownerId || ownerId !== actor.uid)) {
      throw new GroupChatError(
        "Only the event host or an admin can create this group chat.",
        "GROUP_CHAT_FORBIDDEN",
        403
      );
    }

    const now = this.nowIso();
    const hostUserId = ownerId || actor.uid;
    const hostName =
      actor.displayName?.trim() ||
      String(eventDoc.customerName ?? eventDoc.hostName ?? "Host").trim() ||
      "Host";
    const room: EventGroupChatRoom = {
      eventId: id,
      createdBy: actor.uid,
      createdAt: now,
      updatedAt: now,
      participants: [
        {
          participantId: `host_${hostUserId}`,
          role: "host",
          displayName: hostName,
          userId: hostUserId,
          addedAt: now,
          addedBy: actor.uid,
        },
        {
          participantId: "coordinator",
          role: "coordinator",
          displayName: "Eventalogy Coordinator",
          userId: "eventalogy_coordinator",
          addedAt: now,
          addedBy: actor.uid,
        },
        {
          participantId: "stud_agent",
          role: "stud",
          displayName: "Stud",
          userId: "stud_agent",
          addedAt: now,
          addedBy: "system",
        },
      ],
    };
    await this.saveRoom(room);
    return room;
  }

  /**
   * Lists event group chat rooms visible to the authenticated actor (host,
   * vendor participant, coordinator or admin). Most recently updated first.
   */
  static async listRoomsForActor(actor: GroupChatActor): Promise<EventGroupChatRoom[]> {
    if (!actor?.uid) {
      throw new GroupChatError(
        "Authenticated user required.",
        "GROUP_CHAT_AUTH_REQUIRED",
        401
      );
    }
    let rooms: EventGroupChatRoom[] = [];
    if (this.shouldUseFirestore()) {
      try {
        const snap = await db.collection(ROOMS_COLLECTION).limit(200).get();
        rooms = (snap.docs ?? []).map((d: any) => asRecord(d.data()) as EventGroupChatRoom);
      } catch {
        rooms = [];
      }
    } else {
      rooms = Array.from(this.memoryRooms.values()).map((r) => this.clone(r));
    }

    const visible = rooms.filter((room) => this.canAccessRoom(room, actor));
    const enriched: EventGroupChatRoom[] = [];
    for (const room of visible) {
      const eventDoc = await this.readEvent(room.eventId);
      const title = eventDoc?.title ?? eventDoc?.eventName ?? eventDoc?.name;
      enriched.push(
        this.clone({
          ...room,
          ...(title ? { eventTitle: String(title) } : {}),
        })
      );
    }
    enriched.sort((a, b) => {
      const byUpdated = String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
      return byUpdated !== 0 ? byUpdated : String(a.eventId).localeCompare(String(b.eventId));
    });
    return enriched;
  }

  /** Reads an existing room; throws 404/403 according to access rules. */
  static async getRoom(eventId: string, actor: GroupChatActor): Promise<EventGroupChatRoom> {
    const id = String(eventId ?? "").trim();
    if (!id) throw new GroupChatError("eventId is required.", "GROUP_CHAT_EVENT_REQUIRED", 400);
    const room = await this.readRoom(id);
    if (!room) {
      throw new GroupChatError("Event group chat was not found.", "GROUP_CHAT_NOT_FOUND", 404);
    }
    if (!actor?.uid || !this.canAccessRoom(room, actor)) {
      throw new GroupChatError(
        "You do not have access to this event group chat.",
        "GROUP_CHAT_FORBIDDEN",
        403
      );
    }
    return room;
  }

  /**
   * Adds a vendor/coordinator/host participant. Only the event host or admin
   * can add participants.
   */
  static async addParticipant(
    eventId: string,
    actor: GroupChatActor,
    input: AddParticipantInput
  ): Promise<EventGroupChatRoom> {
    const room = await this.getOrCreateRoom(eventId, actor);
    if (!this.isHostOrAdmin(room, actor)) {
      throw new GroupChatError(
        "Only the event host or an admin can add participants.",
        "GROUP_CHAT_FORBIDDEN",
        403
      );
    }
    const role = input?.role;
    if (role !== "vendor" && role !== "coordinator" && role !== "host") {
      throw new GroupChatError(
        "role must be 'vendor', 'coordinator' or 'host'.",
        "GROUP_CHAT_INVALID_ROLE",
        400
      );
    }
    const userId = typeof input.userId === "string" ? input.userId.trim() : undefined;
    const vendorId = typeof input.vendorId === "string" ? input.vendorId.trim() : undefined;
    if (role === "vendor" && !vendorId && !userId) {
      throw new GroupChatError(
        "vendor participants require vendorId or userId.",
        "GROUP_CHAT_PARTICIPANT_ID_REQUIRED",
        400
      );
    }
    if ((role === "host" || role === "coordinator") && !userId) {
      throw new GroupChatError(
        `${role} participants require userId.`,
        "GROUP_CHAT_PARTICIPANT_ID_REQUIRED",
        400
      );
    }
    const key = vendorId || userId || "unknown";
    const participantId = `${role}_${key}`;
    if (room.participants.some((p) => p.participantId === participantId)) {
      return room;
    }
    const now = this.nowIso();
    const displayName =
      (typeof input.displayName === "string" && input.displayName.trim()) ||
      (role === "vendor" ? vendorId || "Vendor" : role === "coordinator" ? "Eventalogy Coordinator" : "Host");
    room.participants.push({
      participantId,
      role,
      displayName,
      ...(userId ? { userId } : {}),
      ...(vendorId ? { vendorId } : {}),
      addedAt: now,
      addedBy: actor.uid || "system",
    });
    room.updatedAt = now;
    await this.saveRoom(room);
    return room;
  }

  /** Posts a message as the authenticated host/vendor/coordinator participant. */
  static async postMessage(
    eventId: string,
    actor: GroupChatActor,
    text: string,
    options: { metadata?: Record<string, any> } = {}
  ): Promise<GroupChatMessage> {
    const cleaned = this.validateText(text);
    const room = await this.getRoom(eventId, actor);
    const participant = this.findActorParticipant(room, actor);
    if (!participant) {
      throw new GroupChatError(
        "You are not a participant in this event group chat.",
        "GROUP_CHAT_FORBIDDEN",
        403
      );
    }
    const message: GroupChatMessage = {
      messageId: `msg_${randomUUID()}`,
      eventId: room.eventId,
      senderRole: participant.role,
      senderId: participant.userId || participant.vendorId || participant.participantId,
      senderName:
        participant.role === "coordinator" && actor.displayName?.trim()
          ? actor.displayName.trim()
          : participant.displayName,
      text: cleaned,
      createdAt: this.nowIso(),
      ...(options.metadata && typeof options.metadata === "object"
        ? { metadata: this.clone(options.metadata) }
        : {}),
    };
    await this.saveMessage(message);
    return message;
  }

  /**
   * Internal/system hook for Stud, coordinator or system messages (no user token).
   * Set createIfMissing=true to auto-create the room from the event document.
   */
  static async postInternalMessage(
    eventId: string,
    senderRole: "stud" | "coordinator" | "system",
    text: string,
    options: {
      senderId?: string;
      senderName?: string;
      metadata?: Record<string, any>;
      createIfMissing?: boolean;
      hostUserId?: string;
      hostName?: string;
    } = {}
  ): Promise<GroupChatMessage> {
    const cleaned = this.validateText(text);
    const id = String(eventId ?? "").trim();
    if (!id) throw new GroupChatError("eventId is required.", "GROUP_CHAT_EVENT_REQUIRED", 400);

    let room = await this.readRoom(id);
    if (!room) {
      if (!options.createIfMissing) {
        throw new GroupChatError("Event group chat was not found.", "GROUP_CHAT_NOT_FOUND", 404);
      }
      const eventDoc = await this.readEvent(id);
      const ownerId =
        options.hostUserId ||
        String(eventDoc?.customerId ?? eventDoc?.userId ?? "host").trim();
      const now = this.nowIso();
      room = {
        eventId: id,
        createdBy: senderRole,
        createdAt: now,
        updatedAt: now,
        participants: [
          {
            participantId: `host_${ownerId}`,
            role: "host",
            displayName: options.hostName || "Host",
            userId: ownerId,
            addedAt: now,
            addedBy: "system",
          },
          {
            participantId: "coordinator",
            role: "coordinator",
            displayName: "Eventalogy Coordinator",
            userId: "eventalogy_coordinator",
            addedAt: now,
            addedBy: "system",
          },
          {
            participantId: "stud_agent",
            role: "stud",
            displayName: "Stud",
            userId: "stud_agent",
            addedAt: now,
            addedBy: "system",
          },
        ],
      };
      await this.saveRoom(room);
    }

    const defaults =
      senderRole === "stud"
        ? { senderId: "stud_agent", senderName: "Stud" }
        : senderRole === "coordinator"
        ? { senderId: "eventalogy_coordinator", senderName: "Eventalogy Coordinator" }
        : { senderId: "system", senderName: "System" };

    const message: GroupChatMessage = {
      messageId: `msg_${randomUUID()}`,
      eventId: id,
      senderRole,
      senderId: options.senderId || defaults.senderId,
      senderName: options.senderName || defaults.senderName,
      text: cleaned,
      createdAt: this.nowIso(),
      ...(options.metadata && typeof options.metadata === "object"
        ? { metadata: this.clone(options.metadata) }
        : {}),
    };
    await this.saveMessage(message);
    return message;
  }

  static async postStudMessage(
    eventId: string,
    text: string,
    metadata?: Record<string, any>,
    options: { createIfMissing?: boolean; hostUserId?: string; hostName?: string } = {}
  ): Promise<GroupChatMessage> {
    return this.postInternalMessage(eventId, "stud", text, {
      ...options,
      metadata,
    });
  }

  static async postCoordinatorMessage(
    eventId: string,
    text: string,
    metadata?: Record<string, any>
  ): Promise<GroupChatMessage> {
    return this.postInternalMessage(eventId, "coordinator", text, { metadata });
  }

  /** Lists room messages in chronological order (last `limit`). */
  static async listMessages(
    eventId: string,
    actor: GroupChatActor,
    options: { limit?: number } = {}
  ): Promise<GroupChatMessage[]> {
    const room = await this.getRoom(eventId, actor);
    const limit = Math.max(1, Math.min(options.limit ?? 100, 200));
    let messages: GroupChatMessage[] = [];
    if (this.shouldUseFirestore()) {
      try {
        const snap = await db
          .collection(MESSAGES_COLLECTION)
          .where("eventId", "==", room.eventId)
          .limit(500)
          .get();
        messages = (snap.docs ?? []).map((d: any) => asRecord(d.data()) as GroupChatMessage);
      } catch {
        messages = [];
      }
    } else {
      messages = Array.from(this.memoryMessages.values())
        .filter((m) => m.eventId === room.eventId)
        .map((m) => this.clone(m));
    }
    messages.sort((a, b) => {
      const byTime = String(a.createdAt).localeCompare(String(b.createdAt));
      return byTime !== 0 ? byTime : String(a.messageId).localeCompare(String(b.messageId));
    });
    return messages.slice(-limit);
  }
}
